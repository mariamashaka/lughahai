// Needs attention: notes attached to book entries, one list per kind, with a "done" mark.
import { start, supabase, esc, lang } from '../js/admin-live.js'
import { fetchAll } from '../moderator/mod.js'

const KINDS = ['ask', 'check', 'record']
let kind = new URLSearchParams(location.search).get('kind')
if (!KINDS.includes(kind)) kind = 'ask'
let showDone = false

const T = {
  sw: { title:'Inahitaji kushughulikiwa', ask:'Uliza mzungumzaji', check:'Kagua maandishi', record:'Rekodi Mogabiri', done:'Imekamilika', undo:'Rudisha', show:'Onyesha zilizokamilika', empty:'Hakuna kitu.' },
  en: { title:'Needs attention', ask:'Ask a speaker', check:'Check the spelling', record:'Record in Mogabiri', done:'Done', undo:'Undo', show:'Show finished', empty:'Nothing here.' },
  ru: { title:'Требует внимания', ask:'Спросить носителя', check:'Проверить написание', record:'Записать в Могабири', done:'Сделано', undo:'Вернуть', show:'Показать сделанное', empty:'Здесь пусто.' }
}

const load = () => fetchAll(() => supabase.from('proverb_flags')
  .select('id, kind, note, done, proverbs(id, book_id, chapter, num, page, text_local)').order('id'))

start('attention', load, (flags, app) => {
  const t = T[lang]
  document.getElementById('title').textContent = t.title
  const list = flags.filter(f => f.kind === kind && (showDone || !f.done))
    .sort((a, b) => a.done - b.done || a.proverbs.chapter - b.proverbs.chapter || a.proverbs.num - b.proverbs.num)
  app.innerHTML = `<div class="live-cards">${KINDS.map(k => `<a class="live-card${flags.some(f => f.kind === k && !f.done) ? ' todo' : ''}" href="?kind=${k}" style="${k === kind ? 'border:2px solid var(--terracotta)' : ''}"><b>${flags.filter(f => f.kind === k && !f.done).length}</b>${t[k]}</a>`).join('')}</div>
    <p style="margin:var(--space-md) 0"><label><input type="checkbox" id="showDone" ${showDone ? 'checked' : ''}> ${t.show}</label></p>
    ${list.map(f => { const p = f.proverbs; return `<div class="live-box" style="${f.done ? 'opacity:.6' : ''}">
      <p><a href="../contributor/book.html?id=${encodeURIComponent(p.book_id)}&p=${p.id}"><b>${esc(p.text_local)}</b></a><br>
      <span class="live-soft">${p.chapter}.${p.num} · ${esc(p.page)}</span></p>
      <p style="margin:8px 0">${esc(f.note)}</p>
      <button type="button" class="btn btn--secondary btn--sm" data-id="${f.id}">${f.done ? t.undo : t.done}</button></div>` }).join('') || `<div class="live-empty">${t.empty}</div>`}`
  document.getElementById('showDone').onchange = e => { showDone = e.target.checked; app.reload() }
  app.querySelectorAll('button[data-id]').forEach(b => b.onclick = async () => {
    const f = flags.find(x => x.id === Number(b.dataset.id))
    b.disabled = true
    const { error } = await supabase.from('proverb_flags').update({ done: !f.done, done_at: f.done ? null : new Date().toISOString() }).eq('id', f.id)
    if (error) { b.disabled = false; alert(error.message); return }
    await app.reload()
  })
})
