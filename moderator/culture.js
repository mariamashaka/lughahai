// Culture articles: a moderator goes through an article block by block — agree, not right, or "we also say it another way".
// Two moderators agreeing make a block checked. Moderators do not see each other's marks.
import { supabase, esc, lang, initLangSwitch, session, whoPicker, fetchAll } from './mod.js'
import { blocksOf, kindName, sectionName, wordsHtml } from '../contributor/culture-blocks.js'

const T = {
  sw: { title:'Utamaduni: kukagua', loading:'Inapakia…', denied:'Ukurasa huu ni wa wasimamizi.', back:'← Ukaguzi', remind:'Mila zinaweza kutofautiana kati ya nyumba na nyumba, hilo ni kawaida. Weka «Si sahihi» tu kama kabila lako halifanyi hivyo kabisa.', ok:'Nakubali', wrong:'Si sahihi / si desturi yetu', variant:'Kuna namna nyingine', note:'Andika (ni lazima)', save:'Tuma', words:'Neno kwa neno', todo:'Za kukagua', done:'Nilizokagua', empty:'Hakuna kitu.', err:'Haikuhifadhiwa. Jaribu tena.', preview:'Unatazama tu: huna nafasi ya msimamizi wa lugha hii.', own:'Makala yako mwenyewe: huwezi kuikagua.', secret:'Si kwa wageni' },
  en: { title:'Culture: review', loading:'Loading…', denied:'This page is for moderators.', back:'← Review', remind:'Traditions differ from home to home, that is normal. Mark “Not right” only if your people do not do it this way at all.', ok:'Agree', wrong:'Not right / not our custom', variant:'There is another way', note:'Write it (required)', save:'Send', words:'Word by word', todo:'To check', done:'Checked by me', empty:'Nothing here.', err:'Not saved. Try again.', preview:'View only: you are not a moderator of this language.', own:'Your own article: you cannot check it.', secret:'Not for outsiders' }
}
const app = document.getElementById('app'), section = new URLSearchParams(location.search).get('section')
let S, items = [], mine = new Map(), tab = 'todo', asking = null
const open = new Set()

async function load() {
  const entries = await fetchAll(() => {
    let q = supabase.from('culture_entries').select('id, section, title, data, user_id').eq('language_id', S.language.id).neq('status', 'draft')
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
const isDone = e => blocks(e).every(b => mine.has(e.id + '|' + b.id))

function blockHtml(e, b, mayJudge) {
  const t = T[lang], key = e.id + '|' + b.id, r = mine.get(key), ask = asking?.key === key
  const btn = v => `<button class="v ${r?.verdict === v ? (v === 'ok' ? 'ok' : 'wrong') : ''}" data-v="${v}" data-key="${esc(key)}">${t[v]}</button>`
  return `<div class="cb-block"><h4>${esc(b.title)}</h4>${b.html}
    ${mayJudge ? `<div class="row">${btn('ok')}${btn('wrong')}${btn('variant')}</div>` : ''}
    ${ask ? `<label class="field">${t.note}<textarea id="note">${esc(asking.text)}</textarea></label><button class="tab active" data-send="${esc(key)}">${t.save}</button>` : r?.note ? `<p class="muted">${esc(r.note)}</p>` : ''}</div>`
}

function render() {
  const t = T[lang]
  document.getElementById('title').textContent = t.title + (section ? ' · ' + sectionName(section, lang) : '')
  document.getElementById('back').textContent = t.back
  if (!S) { app.innerHTML = `<p class="muted">${t.loading}</p>`; return }
  if (S.denied) { app.innerHTML = `<div class="box box--warn">${t.denied}</div>`; return }
  if (!S.picked) { app.innerHTML = whoPicker(S); return }
  const list = items.filter(e => (tab === 'done') === isDone(e))
  app.innerHTML = whoPicker(S) + (S.canSave ? '' : `<div class="box box--warn">${t.preview}</div>`) + `<div class="box box--hint">${t.remind}</div>
    <div class="tabs">${['todo', 'done'].map(k => `<button class="tab ${tab === k ? 'active' : ''}" data-tab="${k}">${t[k]} (${items.filter(e => (k === 'done') === isDone(e)).length})</button>`).join('')}</div>` +
    (list.map(e => {
      const own = e.user_id === S.user.id && !S.who
      return `<details class="box" data-e="${e.id}" ${open.has(e.id) ? 'open' : ''}><summary><b>${esc(e.title)}</b><br><span class="muted">${esc([kindName(e, lang), sectionName(e.section, lang)].filter(Boolean).join(' · '))}${e.data?.restricted === 'restricted' ? ' · ' + t.secret : ''}</span></summary>
        ${own ? `<p class="muted">${t.own}</p>` : ''}${blocks(e).map(b => blockHtml(e, b, S.canSave && !own)).join('')}</details>`
    }).join('') || `<p class="muted">${t.empty}</p>`)
  app.querySelectorAll('details[data-e]').forEach(d => d.addEventListener('toggle', () => d.open ? open.add(d.dataset.e) : open.delete(d.dataset.e)))
}

async function judge(key, verdict, note) {
  const [entry_id, block] = [key.slice(0, key.indexOf('|')), key.slice(key.indexOf('|') + 1)]
  const old = mine.get(key), row = { verdict, note, updated_at: new Date().toISOString() }
  const q = old ? supabase.from('culture_reviews').update(row).eq('id', old.id)
    : supabase.from('culture_reviews').insert({ ...row, entry_id, block, speaker_id: S.who })
  const { data, error } = await q.select('id, verdict, note').single()
  if (error) { console.warn(error); alert(T[lang].err); return }
  mine.set(key, data); asking = null; open.add(entry_id); render()
}

app.addEventListener('click', ev => {
  const b = ev.target.closest('[data-tab],[data-v],[data-send]')
  if (!b) return
  if (b.dataset.tab) { tab = b.dataset.tab; asking = null; render() }
  else if (b.dataset.v === 'ok') judge(b.dataset.key, 'ok', null)
  else if (b.dataset.v) { asking = { key: b.dataset.key, verdict: b.dataset.v, text: mine.get(b.dataset.key)?.note || '' }; render() }
  else { const note = document.getElementById('note').value.trim(); if (note) judge(b.dataset.send, asking.verdict, note); else document.getElementById('note').focus() }
})

initLangSwitch(render)
render()
try {
  const s = await session()
  if (s) { if (!s.denied && s.picked) { S = s; await load() } S = s; render() }
} catch (e) { console.warn(e); app.innerHTML = `<div class="box box--warn">${T[lang].err}</div>` }
