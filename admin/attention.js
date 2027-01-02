// Needs attention: notes attached to book entries, one list per kind, with a "done" mark.
import { start, supabase, esc, lang } from '../js/admin-live.js'
import { fetchAll } from '../moderator/mod.js'
import { loadRedo, renderRedo } from './redo.js'

const KINDS = ['redo', 'ask', 'check', 'record', 'grammar']
let kind = new URLSearchParams(location.search).get('kind')
if (!KINDS.includes(kind)) kind = 'redo'
let showDone = false

const T = {
  sw: { title:'Inahitaji kushughulikiwa', redo:'Rekodi sauti upya', ask:'Uliza mzungumzaji', check:'Kagua maandishi', record:'Rekodi Mogabiri', gesase:'Maswali ya Gesase', answer:'Jibu lake', grammar:'Sarufi ya mchezo: haijakaguliwa na msimamizi', save:'Hifadhi', saved:'Imehifadhiwa', done:'Imekamilika', undo:'Rudisha', show:'Onyesha zilizokamilika', empty:'Hakuna kitu.' },
  en: { title:'Needs attention', redo:'Re-record audio', ask:'Ask a speaker', check:'Check the spelling', record:'Record in Mogabiri', gesase:'Questions for Gesase', answer:'His answer', grammar:'Game grammar: not checked by a moderator', save:'Save', saved:'Saved', done:'Done', undo:'Undo', show:'Show finished', empty:'Nothing here.' },
  ru: { title:'Требует внимания', redo:'Перезаписать аудио', ask:'Спросить носителя', check:'Проверить написание', record:'Записать в Могабири', gesase:'Вопросы Гесасе', answer:'Его ответ', grammar:'Грамматика игры: модератор не проверил', save:'Сохранить', saved:'Сохранено', done:'Сделано', undo:'Вернуть', show:'Показать сделанное', empty:'Здесь пусто.' }
}

const load = async () => {
  const [flags, notes, asks, redo] = await Promise.all([
    fetchAll(() => supabase.from('proverb_flags').select('id, kind, note, done, proverbs(id, book_id, chapter, num, page, text_local)').order('id')),
    fetchAll(() => supabase.from('reference_notes').select('id, language_id, card_code, body_sw, body_en, body_ru, checked').eq('section_id', 'game').order('id')),
    // mismatches between a moderator's answer and the speakers' phrases, to be settled by the admin (unpaid)
    fetchAll(() => supabase.from('reference_notes').select('id, language_id, card_code, title_sw, title_en, title_ru, body_sw, body_en, body_ru, answer, checked').eq('section_id', 'gesase').order('created_at').order('id')),
    loadRedo()
  ])
  const all = [...flags, ...notes.map(n => ({ ...n, kind: 'grammar', done: n.checked })), ...asks.map(n => ({ ...n, kind: 'gesase', done: n.checked })), ...redo.tasks.map(x => ({ id: 'redo' + x.id, kind: 'redo', done: x.done }))]
  all.redo = redo
  return all
}

start('attention', load, (flags, app) => {
  const t = T[lang]
  document.getElementById('title').textContent = t.title
  const list = flags.filter(f => f.kind === kind && (showDone || !f.done))
    .sort((a, b) => a.done - b.done || (a.proverbs && b.proverbs ? a.proverbs.chapter - b.proverbs.chapter || a.proverbs.num - b.proverbs.num : 0))
  const gesaseBox = f => `<div class="live-box" style="${f.done ? 'opacity:.6' : ''}">
      <p><b>${esc(f['title_' + lang])}</b> <span class="live-soft">${esc(f.language_id)} · ${esc(f.card_code)}</span></p>
      <p style="margin:8px 0">${esc(f['body_' + lang])}</p>
      ${lang === 'sw' ? '' : `<p style="margin:8px 0" class="live-soft">SW: ${esc(f.body_sw)}</p>`}
      <label class="live-soft">${t.answer}<textarea data-answer="${f.id}" rows="3" style="width:100%">${esc(f.answer || '')}</textarea></label>
      <button type="button" class="btn btn--secondary btn--sm" data-keep="${f.id}">${t.save}</button>
      <button type="button" class="btn btn--secondary btn--sm" data-close="${f.id}">${f.done ? t.undo : t.done}</button></div>`
  const gesase = flags.filter(f => f.kind === 'gesase' && (showDone || !f.done))
  app.innerHTML = `${gesase.length ? `<h2 class="sec">${t.gesase}</h2>${gesase.map(gesaseBox).join('')}` : ''}<div class="live-cards">${KINDS.map(k => `<a class="live-card${flags.some(f => f.kind === k && !f.done) ? ' todo' : ''}" href="?kind=${k}" style="${k === kind ? 'border:2px solid var(--terracotta)' : ''}"><b>${flags.filter(f => f.kind === k && !f.done).length}</b>${t[k]}</a>`).join('')}</div>
    <p style="margin:var(--space-md) 0"><label><input type="checkbox" id="showDone" ${showDone ? 'checked' : ''}> ${t.show}</label></p>
    ${kind === 'redo' ? '<div id="redoBox"></div>' : list.map(f => { if (f.kind === 'grammar') return `<div class="live-box" data-note="${f.id}" style="${f.done ? 'opacity:.6' : ''}">
      <p><b>${esc(f.language_id)}</b> <span class="live-soft">${esc(f.card_code)}</span></p>
      ${['sw', 'en', 'ru'].map(l => `<p style="margin:8px 0"><span class="live-soft">${l.toUpperCase()}</span><textarea data-l="${l}" rows="3" style="width:100%">${esc(f['body_' + l] || '')}</textarea></p>`).join('')}
      <button type="button" class="btn btn--secondary btn--sm" data-save="${f.id}">${t.save}</button>
      <button type="button" class="btn btn--secondary btn--sm" data-ok="${f.id}">${f.done ? t.undo : t.done}</button></div>`
      const p = f.proverbs; return `<div class="live-box" style="${f.done ? 'opacity:.6' : ''}">
      <p><a href="../contributor/book.html?id=${encodeURIComponent(p.book_id)}&p=${p.id}"><b>${esc(p.text_local)}</b></a><br>
      <span class="live-soft">${p.chapter}.${p.num} · ${esc(p.page)}</span></p>
      <p style="margin:8px 0">${esc(f.note)}</p>
      <button type="button" class="btn btn--secondary btn--sm" data-id="${f.id}">${f.done ? t.undo : t.done}</button></div>` }).join('') || `<div class="live-empty">${t.empty}</div>`}`
  if (kind === 'redo') renderRedo(flags.redo, document.getElementById('redoBox'), showDone, app.reload)
  document.getElementById('showDone').onchange = e => { showDone = e.target.checked; app.reload() }
  const saveNote = async (b, id, values) => {
    b.disabled = true
    const { error } = await supabase.from('reference_notes').update({ ...values, updated_at: new Date().toISOString() }).eq('id', id)
    if (error) { b.disabled = false; alert(error.message); return false }
    return true
  }
  const bodies = id => Object.fromEntries([...app.querySelectorAll(`[data-note="${id}"] textarea`)].map(x => ['body_' + x.dataset.l, x.value.trim() || null]))
  app.querySelectorAll('button[data-save]').forEach(b => b.onclick = async () => { if (await saveNote(b, b.dataset.save, bodies(b.dataset.save))) { alert(t.saved); await app.reload() } })
  app.querySelectorAll('button[data-ok]').forEach(b => b.onclick = async () => {
    const f = flags.find(x => x.id === b.dataset.ok)
    if (await saveNote(b, f.id, { ...bodies(f.id), checked: !f.done, ...(f.done ? {} : { hidden: false }) })) await app.reload()
  })
  const answerOf = id => app.querySelector(`[data-answer="${id}"]`).value.trim() || null
  app.querySelectorAll('button[data-keep]').forEach(b => b.onclick = async () => { if (await saveNote(b, b.dataset.keep, { answer: answerOf(b.dataset.keep) })) { alert(t.saved); await app.reload() } })
  app.querySelectorAll('button[data-close]').forEach(b => b.onclick = async () => {
    const f = flags.find(x => x.id === b.dataset.close)
    if (await saveNote(b, f.id, { answer: answerOf(f.id), checked: !f.done })) await app.reload()
  })
  app.querySelectorAll('button[data-id]').forEach(b => b.onclick = async () => {
    const f = flags.find(x => x.id === Number(b.dataset.id))
    b.disabled = true
    const { error } = await supabase.from('proverb_flags').update({ done: !f.done, done_at: f.done ? null : new Date().toISOString() }).eq('id', f.id)
    if (error) { b.disabled = false; alert(error.message); return }
    await app.reload()
  })
})
