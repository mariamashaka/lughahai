// Proverbs: a moderator says yes or no to each recording and each word-by-word breakdown.
// Two moderators saying yes make it "checked".
import { supabase, esc, lang, initLangSwitch, session, whoPicker, fetchAll } from './mod.js'

const T = {
  sw: { title:'Vitabu: kukagua', loading:'Inapakia…', denied:'Ukurasa huu ni wa wasimamizi.', back:'← Ukaguzi', ok:'Sawa', wrong:'Si sahihi', note:'Kuna nini? (si lazima)', save:'Tuma maoni', voice:'Sauti', words:'Uchambuzi wa maneno', todo:'Za kukagua', done:'Nilizokagua', empty:'Hakuna kitu.', err:'Haikuhifadhiwa. Jaribu tena.', preview:'Unatazama tu: huna nafasi ya msimamizi wa lugha hii.' },
  en: { title:'Books: review', loading:'Loading…', denied:'This page is for moderators.', back:'← Review', ok:'Correct', wrong:'Not correct', note:'What is wrong? (optional)', save:'Send remark', voice:'Recording', words:'Word-by-word', todo:'To check', done:'Checked by me', empty:'Nothing here.', err:'Not saved. Try again.', preview:'View only: you are not a moderator of this language.' }
}
const app = document.getElementById('app')
let S, items = [], mine = new Map(), tab = 'todo', asking = null

async function load() {
  const books = (await supabase.from('books').select('id, title').eq('language_id', S.language.id)).data || []
  const proverbs = []
  for (const b of books) proverbs.push(...await fetchAll(() => supabase.from('proverbs').select('id, book_id, chapter, num, text_local, tr_sw, tr_en').eq('book_id', b.id).order('id')))
  const byId = new Map(proverbs.map(p => [p.id, p]))
  const titles = new Map(books.map(b => [b.id, b.title]))
  const audio = await fetchAll(() => supabase.from('proverb_audio').select('id, proverb_id, user_id, audio_url').order('id'))
  const gloss = await fetchAll(() => supabase.from('proverb_gloss').select('id, proverb_id, user_id, units').eq('done', true).order('id'))
  items = [...audio.map(a => ({ ...a, key: 'a' + a.id, audio_id: a.id })), ...gloss.map(g => ({ ...g, key: 'g' + g.id, gloss_id: g.id }))]
    .filter(x => byId.has(x.proverb_id) && x.user_id !== S.user.id)
    .map(x => ({ ...x, p: byId.get(x.proverb_id), book: titles.get(byId.get(x.proverb_id).book_id) }))
    .sort((a, b) => a.p.chapter - b.p.chapter || a.p.num - b.p.num)
  const q = supabase.from('proverb_reviews').select('id, audio_id, gloss_id, verdict, note').eq('moderator_id', S.user.id)
  const { data, error } = await (S.who ? q.eq('speaker_id', S.who) : q.is('speaker_id', null))
  if (error) throw error
  mine = new Map((data || []).map(r => [r.audio_id ? 'a' + r.audio_id : 'g' + r.gloss_id, r]))
}

function render() {
  const t = T[lang]
  document.getElementById('title').textContent = t.title
  document.getElementById('back').textContent = t.back
  if (!S) { app.innerHTML = `<p class="muted">${t.loading}</p>`; return }
  if (S.denied) { app.innerHTML = `<div class="box box--warn">${t.denied}</div>`; return }
  if (!S.picked) { app.innerHTML = whoPicker(S); return }
  const list = items.filter(x => tab === 'done' ? mine.has(x.key) : !mine.has(x.key))
  app.innerHTML = whoPicker(S) + (S.canSave ? '' : `<div class="box box--warn">${t.preview}</div>`) +
    `<div class="tabs">${['todo', 'done'].map(k => `<button class="tab ${tab === k ? 'active' : ''}" data-tab="${k}">${t[k]} (${items.filter(x => k === 'done' ? mine.has(x.key) : !mine.has(x.key)).length})</button>`).join('')}</div>` +
    (list.map(x => { const r = mine.get(x.key); return `<div class="box">
      <div class="phrase__src">${esc(x.p.text_local)}<small>${esc((lang === 'sw' ? x.p.tr_sw : x.p.tr_en) || '')}</small></div>
      <div class="answer"><div class="answer__who">${x.audio_id ? t.voice : t.words} · ${esc(x.book)}</div>
        ${x.audio_id ? `<audio controls preload="none" src="${esc(x.audio_url)}" style="max-width:100%"></audio>`
          : x.units.map(u => `<div class="answer__text"><b>${esc(u.k)}</b> — ${esc(u.sw)}${u.sw && u.en ? ' / ' : ''}${esc(u.en)}${u.note_sw || u.note_en ? ` <span class="muted">(${esc([u.note_sw, u.note_en].filter(Boolean).join(' / '))})</span>` : ''}</div>`).join('')}
        <div class="row"><button class="v ${r?.verdict === 'ok' ? 'ok' : ''}" data-ok="${x.key}">✓ ${t.ok}</button>
          <button class="v ${r?.verdict === 'wrong' ? 'wrong' : ''}" data-wrong="${x.key}">✗ ${t.wrong}</button></div>
        ${asking === x.key ? `<label class="field">${t.note}<textarea id="note">${esc(r?.note)}</textarea></label><button class="tab active" data-send="${x.key}">${t.save}</button>` : r?.note ? `<p class="muted">${esc(r.note)}</p>` : ''}
      </div></div>` }).join('') || `<p class="muted">${t.empty}</p>`)
}

async function judge(key, verdict, note) {
  if (!S.canSave) return
  const x = items.find(i => i.key === key), old = mine.get(key)
  const q = old ? supabase.from('proverb_reviews').update({ verdict, note }).eq('id', old.id)
    : supabase.from('proverb_reviews').insert({ audio_id: x.audio_id || null, gloss_id: x.gloss_id || null, speaker_id: S.who, verdict, note })
  const { data, error } = await q.select('id, verdict, note').single()
  if (error) { console.warn(error); alert(T[lang].err); return }
  mine.set(key, data); asking = null; render()
}

app.addEventListener('click', e => {
  const b = e.target.closest('[data-tab],[data-ok],[data-wrong],[data-send]')
  if (!b) return
  if (b.dataset.tab) { tab = b.dataset.tab; render() }
  else if (b.dataset.ok) judge(b.dataset.ok, 'ok', null)
  else if (b.dataset.wrong) { asking = b.dataset.wrong; render() }
  else judge(b.dataset.send, 'wrong', document.getElementById('note').value.trim() || null)
})

initLangSwitch(render)
render()
try {
  const s = await session()
  if (s) { if (!s.denied && s.picked) { S = s; await load() } S = s; render() }
} catch (e) { console.warn(e); app.innerHTML = `<div class="box box--warn">${T[lang].err}</div>` }
