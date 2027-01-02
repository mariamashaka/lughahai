// Builds a readable article (Swahili and English) from the answers of a culture form.
// Used by the game, the form preview and the moderator pages. An empty answer means no paragraph.
// languages (for the country) and the paragraphs shared by all languages of a country
const load = p => fetch(new URL(p, import.meta.url)).then(r => r.json()).catch(() => ({}))
const [LANGS, COMMON] = await Promise.all([load('../data/languages.json'), load('../data/culture/common-greetings.json')])
const langInfo = id => (LANGS.languages || []).find(l => l.id === id)

const v = x => String(x ?? '').trim()
const dot = s => /[.!?…]$/.test(s) ? s : s + '.'

const WHO = {
  sw: { m:'mwanaume', f:'mwanamke', any:'yeyote', guest:'mgeni', host:'mwenyeji', peer:'rika moja', up:'mdogo kwa mkubwa', down:'mkubwa kwa mdogo', morning:'asubuhi', day:'mchana', evening:'jioni', always:'wakati wowote' },
  en: { m:'a man', f:'a woman', any:'anyone', guest:'a guest', host:'a host', peer:'same age', up:'younger to older', down:'older to younger', morning:'morning', day:'afternoon', evening:'evening', always:'any time' }
}

const P = {
  sw: {
    title: L => 'Salamu za ' + L,
    named:'Jinsi wazazi wanavyoitwa', namedYes:'Hapa mzazi huitwa kwa jina la mtoto wake wa kwanza.', namedNo:'Hapa mzazi haitwi kwa jina la mtoto wake wa kwanza.',
    since:{ birth:'Anaitwa hivi tangu mtoto anapozaliwa.', marriage:'Anaitwa hivi tangu anapofunga ndoa.' }, sinceText: t => dot('Anaanza kuitwa hivi: ' + t),
    mother:'Kwa mama', father:'Kwa baba', say: w => 'Unasema: ' + w, thenHer:', kisha jina la mtoto wake wa kwanza.', thenHis:', kisha jina la mtoto wake wa kwanza.',
    firstNames:'Majina ya mtoto wa kwanza', boys: n => dot('Wavulana: ' + n), girls: n => dot('Wasichana: ' + n),
    unknown:'Usipojua jina la mtoto', unknownSay: n => dot('Kama hujui jina la mtoto wa kwanza, sema ' + n), example: s => dot('Mfano: ' + s),
    grandma:'Bibi', grandmaSay: w => dot('Kwa bibi unasema: ' + w), grandpa:'Babu', grandpaSay: w => dot('Kwa babu unasema: ' + w),
    other:'Salamu nyingine', reply:'Jibu', about:'Zaidi'
  },
  en: {
    title: L => L + ' greetings',
    named:'How parents are addressed', namedYes:'Here a parent is called by the name of their first child.', namedNo:'A parent is not called by the name of their first child here.',
    since:{ birth:'They are called this from the moment the child is born.', marriage:'They are called this from the moment they marry.' }, sinceText: t => dot('They start being called this: ' + t),
    mother:'To a mother', father:'To a father', say: w => 'You say: ' + w, thenHer:', then the name of her first child.', thenHis:', then the name of his first child.',
    firstNames:'Names of a first child', boys: n => dot('Boys: ' + n), girls: n => dot('Girls: ' + n),
    unknown:'If you do not know the child’s name', unknownSay: n => dot('If you do not know the name of the first child, say ' + n), example: s => dot('For example: ' + s),
    grandma:'Grandmother', grandmaSay: w => dot('To a grandmother you say: ' + w), grandpa:'Grandfather', grandpaSay: w => dot('To a grandfather you say: ' + w),
    other:'Other greetings', reply:'Reply', about:'More'
  }
}

function sections(d, names, l) {
  const t = P[l], out = [], add = (id, label, lines) => { const s = lines.filter(Boolean).join('\n'); if (s) out.push({ id, label, text: s }) }
  const named = v(d.named), since = v(d.since), first = named === 'yes'
  add('named', t.named, [
    first ? t.namedYes : named === 'no' ? t.namedNo : v(d.named_text),
    t.since[since] || (v(d.since_text) ? t.sinceText(v(d.since_text)) : '')
  ])
  if (v(d.mother)) add('mother', t.mother, [t.say(v(d.mother)) + (first ? t.thenHer : '.')])
  if (v(d.father)) add('father', t.father, [t.say(v(d.father)) + (first ? t.thenHis : '.')])
  if (first) add('names', t.firstNames, [v(names?.boys) && t.boys(v(names.boys)), v(names?.girls) && t.girls(v(names.girls))])
  const u = v(d.unknown)
  if (u) add('unknown', t.unknown, [t.unknownSay(u), v(d.mother) && t.example(v(d.mother) + ' ' + u)])
  if (v(d.grandma)) add('grandma', t.grandma, [t.grandmaSay(v(d.grandma))])
  if (v(d.grandpa)) add('grandpa', t.grandpa, [t.grandpaSay(v(d.grandpa))])
  add('other', t.other, (d.items || []).filter(r => v(r.greet)).map(r => {
    const who = [r.from && r.to ? WHO[l][r.from] + ' → ' + WHO[l][r.to] : '', WHO[l][r.age], WHO[l][r.when]].filter(Boolean).join(', ')
    const mean = m => v(m) ? ' (' + v(m) + ')' : ''
    return '• ' + (who ? who + ': ' : '') + '«' + v(r.greet) + '»' + mean(r.greet_meaning) +
      (v(r.reply) ? '. ' + t.reply + ': «' + v(r.reply) + '»' + mean(r.reply_meaning) : '') + (v(r.note) ? '. ' + v(r.note) : '')
  }))
  add('about', t.about, [v(d.about)])
  return out
}

// null when nothing was filled in
export function greetingArticle(data, names, languageId) {
  const sw = sections(data || {}, names, 'sw'), en = sections(data || {}, names, 'en')
  if (!sw.length) return null
  const name = langInfo(languageId)?.name || (languageId ? languageId.charAt(0).toUpperCase() + languageId.slice(1) : '')
  const out = sw.map((s, i) => ({ id: s.id, label: { sw: s.label, en: en[i].label }, text: { sw: s.text, en: en[i].text } }))
  for (const c of COMMON[langInfo(languageId)?.country] || []) {
    if (c.if && !Object.entries(c.if).every(([k, x]) => v(data[k]) === x)) continue
    const at = out.findIndex(s => s.id === c.after)
    out.splice(at < 0 ? out.length : at + 1, 0, { id: c.id, label: c.label, text: c.text })
  }
  return { title: { sw: P.sw.title(name), en: P.en.title(name) }, images: [], sections: out }
}
