// Culture articles: a moderator writes notes under the parts, then says about the whole article
// passed / needs editing / not passed and sends it to the admin. A moderator never edits the article
// and does not see the other moderator's notes.
import { supabase, esc, lang, initLangSwitch, session, whoPicker, fetchAll } from './mod.js'
import { blocksOf, kindName, sectionName, wordsHtml } from '../contributor/culture-blocks.js'

const T = {
  sw: { title:'Utamaduni: kukagua', loading:'Inapakia…', denied:'Ukurasa huu ni wa wasimamizi.', back:'← Ukaguzi',
    guide:'<b>Angalia mambo mawili:</b><br>1. Maudhui: je, imeandikwa sawa? {what}<br>2. Lugha: majina na maneno ya kikabila yameandikwa sawa?<br>Usisahihishe makala: andika maelezo chini ya sehemu husika. Mwishoni chagua matokeo na utume kwa Msimamizi Mkuu.',
    remind:'Mila zinaweza kutofautiana kati ya nyumba na nyumba, hilo ni kawaida.',
    what_food:'Viungo, hatua, jinsi ya kupika.', what_greetings:'Nani anasalimia nani, na jibu lake.', what_tales:'Maneno yenyewe na maana yake.', what_other:'Ndivyo inavyofanyika katika kabila lako?',
    note:'Maelezo yako kuhusu sehemu hii (si lazima)', whole:'Kuhusu makala nzima', wholePh:'Mfano: hii si desturi ya kabila langu', ok:'Imepita', fix:'Inahitaji marekebisho', wrong:'Haijapita', need:'Andika kwanza nini si sawa.', sent:'Imetumwa kwa Msimamizi Mkuu', words:'Neno kwa neno', todo:'Za kukagua', done:'Nilizotuma', empty:'Hakuna kitu.', err:'Haikuhifadhiwa. Jaribu tena.', preview:'Unatazama tu: huna nafasi ya msimamizi wa lugha hii.', own:'Makala yako mwenyewe: huwezi kuikagua.', secret:'Si kwa wageni' },
  en: { title:'Culture: review', loading:'Loading…', denied:'This page is for moderators.', back:'← Review',
    guide:'<b>Check two things:</b><br>1. Content: is it right? {what}<br>2. Language: are the names and tribal words written correctly?<br>Do not correct the article: write a note under the part. At the end choose the result and send it to the admin.',
    remind:'Traditions differ from home to home, that is normal.',
    what_food:'Ingredients, steps, the way of cooking.', what_greetings:'Who greets whom, and the reply.', what_tales:'The words themselves and their meaning.', what_other:'Is that how your people do it?',
    note:'Your note on this part (optional)', whole:'About the whole article', wholePh:'For example: this is not a custom of my people', ok:'Passed', fix:'Needs editing', wrong:'Not passed', need:'First write what is wrong.', sent:'Sent to the admin', words:'Word by word', todo:'To check', done:'Sent by me', empty:'Nothing here.', err:'Not saved. Try again.', preview:'View only: you are not a moderator of this language.', own:'Your own article: you cannot check it.', secret:'Not for outsiders' }
}
const app = document.getElementById('app'), section = new URLSearchParams(location.search).get('section')
let S, items = [], mine = new Map(), tab = 'todo', saving = Promise.resolve()
const open = new Set(), drafts = new Map(), warn = new Set()

async function load() {
  const entries = await fetchAll(() => {
    let q = supabase.from('culture_entries').select('id, section, title, data, user_id, language_id').eq('language_id', S.language.id).neq('status', 'draft')
    if (section) q = q.eq('section', section)
    return q.order('created_at').order('id')
  })
  const gloss = await fetchAll(() => supabase.from('culture_gloss').select('id, entry_id, src, units').eq('done', true).order('id'))
  items = entries.map(e => ({ ...e, gloss: gloss.filter(g => g.entry_id === e.id) }))
  const rows = await fetchAll(() => {
    const q = supabase.from('culture_reviews').select('id, entry_id, block, verdict, note').eq('moderator_id', S.user.id)
    return (S.who ? q.eq('speaker_id', S.who) : q.is('speaker_id', null)).order('id')
  })
  mine = new Map(rows.map(r => [r.entry_id + '|' + r.block, r]))
}

const blocks = e => [...blocksOf(e, lang), ...e.gloss.map(g => ({ id: 'gloss:' + g.id, title: T[lang].words + ': ' + g.src, html: wordsHtml(g.units) }))]
const isDone = e => mine.has(e.id + '|overall')
const guide = e => {
  const t = T[lang], k = e.data?.kind
  const what = !k ? t.what_food : k === 'greetings' ? t.what_greetings : ['proverb', 'idiom', 'riddle', 'blessing', 'ngano', 'legend'].includes(k) ? t.what_tales : t.what_other
  return t.guide.replace('{what}', what)
}
const noteBox = (key, label, ph = '') => `<label class="field">${label}<textarea data-note="${esc(key)}" placeholder="${esc(ph)}">${esc(drafts.get(key) ?? mine.get(key)?.note ?? '')}</textarea></label>`

function articleHtml(e) {
  const t = T[lang], own = e.user_id === S.user.id && !S.who, judge = S.canSave && !own, over = mine.get(e.id + '|overall')
  const parts = blocks(e).map(b => `<div class="cb-block"><h4>${esc(b.title)}</h4>${b.html}${judge ? noteBox(e.id + '|' + b.id, t.note) : ''}</div>`).join('')
  if (!judge) return (own ? `<p class="muted">${t.own}</p>` : '') + parts
  return `<div class="box box--hint">${guide(e)}<br><span class="muted">${t.remind}</span></div>${parts}
    <div class="cb-block"><h4>${t.whole}</h4>${noteBox(e.id + '|overall', '', t.wholePh)}
      <div class="row">${['ok', 'fix', 'wrong'].map(v => `<button class="v ${over?.verdict === v ? (v === 'ok' ? 'ok' : 'wrong') : ''}" data-v="${v}" data-id="${e.id}">${t[v]}</button>`).join('')}</div>
      ${warn.has(e.id) ? `<p style="color:#922b21">${t.need}</p>` : ''}${over ? `<p class="muted">✓ ${t.sent}</p>` : ''}</div>`
}

function render() {
  const t = T[lang]
  document.getElementById('title').textContent = t.title + (section ? ' · ' + sectionName(section, lang) : '')
  document.getElementById('back').textContent = t.back
  if (!S) { app.innerHTML = `<p class="muted">${t.loading}</p>`; return }
  if (S.denied) { app.innerHTML = `<div class="box box--warn">${t.denied}</div>`; return }
  if (!S.picked) { app.innerHTML = whoPicker(S); return }
  const list = items.filter(e => (tab === 'done') === isDone(e))
  app.innerHTML = whoPicker(S) + (S.canSave ? '' : `<div class="box box--warn">${t.preview}</div>`) +
    `<div class="tabs">${['todo', 'done'].map(k => `<button class="tab ${tab === k ? 'active' : ''}" data-tab="${k}">${t[k]} (${items.filter(e => (k === 'done') === isDone(e)).length})</button>`).join('')}</div>` +
    (list.map(e => `<details class="box" data-e="${e.id}" ${open.has(e.id) ? 'open' : ''}><summary><b>${esc(e.title)}</b><br><span class="muted">${esc([kindName(e, lang), sectionName(e.section, lang)].filter(Boolean).join(' · '))}${e.data?.restricted === 'restricted' ? ' · ' + t.secret : ''}</span></summary>${articleHtml(e)}</details>`).join('') || `<p class="muted">${t.empty}</p>`)
  app.querySelectorAll('details[data-e]').forEach(d => d.addEventListener('toggle', () => d.open ? open.add(d.dataset.e) : open.delete(d.dataset.e)))
}

// one row per moderator, article and part; saves go one after another
function save(key, verdict, note) {
  const at = key.indexOf('|'), entry_id = key.slice(0, at), block = key.slice(at + 1)
  saving = saving.then(async () => {
    const old = mine.get(key)
    if (!note && block !== 'overall') {
      if (old) { const { error } = await supabase.from('culture_reviews').delete().eq('id', old.id); if (error) throw error; mine.delete(key) }
    } else {
      const row = { verdict, note: note || null, updated_at: new Date().toISOString() }
      const q = old ? supabase.from('culture_reviews').update(row).eq('id', old.id)
        : supabase.from('culture_reviews').insert({ ...row, entry_id, block, speaker_id: S.who })
      const { data, error } = await q.select('id, verdict, note').single()
      if (error) throw error
      mine.set(key, data)
    }
    drafts.delete(key)
  }).catch(e => { console.warn(e); alert(T[lang].err) })
  return saving
}

app.addEventListener('input', ev => { if (ev.target.dataset.note) drafts.set(ev.target.dataset.note, ev.target.value) })
// part notes are saved as soon as the field is left; the overall one goes with the verdict
app.addEventListener('change', ev => {
  const key = ev.target.dataset.note
  if (!key) return
  const note = ev.target.value.trim()
  if (!key.endsWith('|overall')) save(key, 'note', note)
  else if (mine.has(key)) save(key, mine.get(key).verdict, note)
})
app.addEventListener('click', async ev => {
  const b = ev.target.closest('[data-tab],[data-v]')
  if (!b) return
  if (b.dataset.tab) { tab = b.dataset.tab; return render() }
  const id = b.dataset.id, key = id + '|overall', verdict = b.dataset.v
  await saving
  const note = (drafts.get(key) ?? mine.get(key)?.note ?? '').trim()
  const anyNote = note || [...mine.keys()].some(k => k.startsWith(id + '|') && k !== key)
  open.add(id)
  if (verdict !== 'ok' && !anyNote) { warn.add(id); return render() }
  warn.delete(id)
  await save(key, verdict, note)
  render()
})

initLangSwitch(render)
render()
try {
  const s = await session()
  if (s) { if (!s.denied && s.picked) { S = s; await load() } S = s; render() }
} catch (e) { console.warn(e); app.innerHTML = `<div class="box box--warn">${T[lang].err}</div>` }
