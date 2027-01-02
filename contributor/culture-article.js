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
    title: L => 'Salamu za ' + L + ' kwa watu wazima kwa heshima',
    named:'Jinsi wazazi wanavyoitwa', namedYes:'Hapa mzazi huitwa kwa jina la mtoto wake wa kwanza.', namedNo:'Hapa mzazi haitwi kwa jina la mtoto wake wa kwanza.',
    since:{ birth:'Anaitwa hivi tangu mtoto anapozaliwa.', marriage:'Anaitwa hivi tangu anapofunga ndoa.' }, sinceText: t => dot('Anaanza kuitwa hivi: ' + t),
    mother:'Kwa mama', father:'Kwa baba', say: w => 'Unasema: ' + w, thenHer:', kisha jina la mtoto wake wa kwanza.', thenHis:', kisha jina la mtoto wake wa kwanza.',
    firstNames:'Majina ya mtoto wa kwanza', boys: n => dot('Wavulana: ' + n), girls: n => dot('Wasichana: ' + n),
    unknown:'Usipojua jina la mtoto', unknownSay: n => dot('Kama hujui jina la mtoto wa kwanza, sema ' + n), example: s => dot('Mfano: ' + s),
    grandma:'Bibi', grandmaSay: w => dot('Kwa bibi unasema: ' + w), grandpa:'Babu', grandpaSay: w => dot('Kwa babu unasema: ' + w),
    other:'Salamu nyingine', reply:'Jibu', about:'Zaidi'
  },
  en: {
    title: L => L + ' greetings of respect for adults',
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
  // the child's name shown in an example: the one written in the form, or the first of the first-child names
  const exName = (own, list) => v(own) || v(list).split(',')[0].trim()
  const t = P[l], out = [], add = (id, label, lines) => { const s = lines.filter(Boolean).join('\n'); if (s) out.push({ id, label, text: s }) }
  const named = v(d.named), since = v(d.since), first = named === 'yes'
  add('named', t.named, [
    first ? t.namedYes : named === 'no' ? t.namedNo : v(d.named_text),
    t.since[since] || (v(d.since_text) ? t.sinceText(v(d.since_text)) : '')
  ])
  const herEx = first && exName(d.mother_ex, names?.girls), hisEx = first && exName(d.father_ex, names?.boys)
  if (v(d.mother)) add('mother', t.mother, [t.say(v(d.mother)) + (first ? t.thenHer : '.'), herEx && t.example(v(d.mother) + ' ' + herEx)])
  if (v(d.father)) add('father', t.father, [t.say(v(d.father)) + (first ? t.thenHis : '.'), hisEx && t.example(v(d.father) + ' ' + hisEx)])
  if (first) add('names', t.firstNames, [v(names?.boys) && t.boys(v(names.boys)), v(names?.girls) && t.girls(v(names.girls))])
  const u = v(d.unknown)
  if (u) add('unknown', t.unknown, [t.unknownSay(u), (v(d.mother) || v(d.father)) && t.example([v(d.mother), v(d.father)].filter(Boolean).map(w => w + ' ' + u).join(', '))])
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
    // "append": a line added inside an existing paragraph; otherwise a paragraph of its own
    if (c.append) { const s = out.find(x => x.id === c.append); if (s) s.text = { sw: s.text.sw + '\n' + c.text.sw, en: s.text.en + '\n' + c.text.en }; continue }
    const at = out.findIndex(s => s.id === c.after)
    out.splice(at < 0 ? out.length : at + 1, 0, { id: c.id, label: c.label, text: c.text })
  }
  return { title: { sw: P.sw.title(name), en: P.en.title(name) }, images: [], sections: out }
}

const N = {
  sw: {
    title: L => 'Majina ya ' + L,
    who:'Nani anatoa jina', ceremony:'Sherehe ya kutoa jina', events:'Majina ya hali ya kuzaliwa', ancestor:'Majina ya wazee', change:'Siku hizi',
    eventYes:'Hapa majina hutolewa pia kutokana na hali ya kuzaliwa.', eventNo:'Hapa majina hayatolewi kutokana na hali ya kuzaliwa.',
    ancYes:'Mtoto anaweza kupewa jina la babu, bibi au mzee wa ukoo.', ancNo:'Hapa mtoto hapewi jina la babu, bibi au mzee wa ukoo.',
    firstNames:'Majina ya mtoto wa kwanza', otherNames:'Majina mengine ya watoto',
    gender:{ boy:'Jina la mvulana.', girl:'Jina la msichana.', both:'Jina la mvulana au msichana.' },
    meaning: x => dot('Maana: ' + x), first:'Mara nyingi hupewa mtoto wa kwanza.', sick:'Hupewa mtoto anayeumwa.', special: x => dot('Hupewa mtoto wa pekee: ' + x),
    when: x => dot('Hutolewa: ' + x), nameCer: x => dot('Desturi: ' + x), variants: x => dot('Pia huandikwa: ' + x), clan: x => dot('Ukoo au eneo: ' + x),
    use:{ common:'Linatumika sana leo.', some:'Wachache tu wanalitumia leo.', old:'Ni jina la zamani.' }
  },
  en: {
    title: L => L + ' names',
    who:'Who gives the name', ceremony:'The naming ceremony', events:'Names from the circumstances of birth', ancestor:'Names of ancestors', change:'Nowadays',
    eventYes:'Names are also given here after the circumstances of birth.', eventNo:'Names are not given after the circumstances of birth here.',
    ancYes:'A child may be named after a grandparent or an elder of the clan.', ancNo:'A child is not named after a grandparent or an elder of the clan here.',
    firstNames:'Names of a first child', otherNames:'Other names of children',
    gender:{ boy:'A boy’s name.', girl:'A girl’s name.', both:'A name for a boy or a girl.' },
    meaning: x => dot('Meaning: ' + x), first:'Often given to a first child.', sick:'Given to a sickly child.', special: x => dot('Given to a special child: ' + x),
    when: x => dot('Given: ' + x), nameCer: x => dot('Custom: ' + x), variants: x => dot('Also written: ' + x), clan: x => dot('Clan or area: ' + x),
    use:{ common:'Widely used today.', some:'Only a few people use it today.', old:'An old name.' }
  }
}

// the names of first children, taken from the cards of single names
export function firstNamesOf(list) {
  const pick = g => (list || []).filter(n => n.first === 'yes' && (n.gender === g || n.gender === 'both')).map(n => v(n.name_local)).filter(Boolean).join(', ')
  const boys = pick('boy'), girls = pick('girl')
  return boys || girls ? { boys, girls } : null
}

function nameSections(g, list, l) {
  const t = N[l], out = [], add = (id, label, lines, audio, group) => { const s = lines.filter(Boolean).join('\n'); if (s) out.push({ id, label, text: s, audio, group }) }
  add('who', t.who, [v(g.who)])
  add('ceremony', t.ceremony, [v(g.ceremony)])
  add('events', t.events, [g.by_event === 'yes' ? t.eventYes : g.by_event === 'no' ? t.eventNo : '', g.by_event !== 'no' && v(g.event_names)])
  add('ancestor', t.ancestor, [g.by_ancestor === 'yes' ? t.ancYes : g.by_ancestor === 'no' ? t.ancNo : '', g.by_ancestor !== 'no' && v(g.ancestor_text)])
  add('change', t.change, [v(g.change)])
  // first children first, then the rest; each group has its own heading
  const grouped = [...list.filter(n => n.first === 'yes'), ...list.filter(n => n.first !== 'yes')]
  grouped.forEach((n, i) => {
    if (!v(n.name_local)) return
    add('name' + i, v(n.name_local), [
      t.gender[n.gender],
      v(n.meaning) && t.meaning(v(n.meaning)),
      v(n.meaning_more) && dot(v(n.meaning_more)),
      n.first === 'yes' && list.length === 1 && t.first,
      n.special === 'sick' ? t.sick : n.special === 'other' && v(n.special_text) ? t.special(v(n.special_text)) : '',
      v(n.when_text) && t.when(v(n.when_text)),
      v(n.ceremony) && t.nameCer(v(n.ceremony)),
      v(n.variants) && t.variants(v(n.variants)),
      v(n.clan_of) && t.clan(v(n.clan_of)),
      t.use[n.use_now]
    ], v(n.audio_url), n.first === 'yes' ? 'firstNames' : 'otherNames')
  })
  return out
}

// general: answers of the "how names are given" form; list: one object per name
export function namesArticle(general, list, languageId) {
  const sw = nameSections(general || {}, list || [], 'sw'), en = nameSections(general || {}, list || [], 'en')
  if (!sw.length) return null
  const name = langInfo(languageId)?.name || (languageId ? languageId.charAt(0).toUpperCase() + languageId.slice(1) : '')
  return { title: { sw: N.sw.title(name), en: N.en.title(name) }, images: [],
    sections: sw.map((s, i) => ({ id: s.id, audio: s.audio, group: s.group && { sw: N.sw[s.group], en: N.en[s.group] }, label: { sw: s.label, en: en[i].label }, text: { sw: s.text, en: en[i].text } })) }
}
