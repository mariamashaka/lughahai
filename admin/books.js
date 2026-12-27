// Books: load or reload the entries of a book from its spreadsheet file (.xlsx).
import { start, supabase, esc, lang } from '../js/admin-live.js'
import { parseBook, flagsFor } from './book-sheet.js'

const T = {
  sw: { title:'Vitabu', entries:'maingizo', open:'Fungua kitabu', load:'Pakia kutoka faili (.xlsx)', how:'Katika Majedwali ya Google: Faili → Pakua → Microsoft Excel. Kisha chagua faili hilo hapa. Kupakia tena husasisha maandishi; sauti na alama za «imekamilika» hubaki.', reading:'Inasoma…', saving:'Inahifadhi', done:'Imepakiwa', flags:'alama za kushughulikia', none:'Hakuna methali katika faili hili. Majina ya kurasa yaishie na namba ya sura.' },
  en: { title:'Books', entries:'entries', open:'Open the book', load:'Load from a file (.xlsx)', how:'In Google Sheets: File → Download → Microsoft Excel. Then choose that file here. Loading again updates the texts; audio and “done” marks stay.', reading:'Reading…', saving:'Saving', done:'Loaded', flags:'items need attention', none:'No proverbs in this file. Tab names must end with the chapter number.' },
  ru: { title:'Книги', entries:'записей', open:'Открыть книгу', load:'Загрузить из файла (.xlsx)', how:'В Google-таблице: Файл → Скачать → Microsoft Excel. Потом выбери этот файл здесь. Повторная загрузка обновит тексты; записи голоса и отметки «сделано» останутся.', reading:'Читаю…', saving:'Сохраняю', done:'Загружено', flags:'пометок в «Требует внимания»', none:'В этом файле нет пословиц. Названия вкладок должны заканчиваться номером главы.' }
}
let message = ''

async function load() {
  const { data: books, error } = await supabase.from('books').select('id, title, year, language_id')
  if (error) throw error
  for (const b of books) b.count = (await supabase.from('proverbs').select('id', { count: 'exact', head: true }).eq('book_id', b.id)).count || 0
  return books
}

async function importFile(file, bookId, status) {
  const t = T[lang]
  status.textContent = t.reading
  const XLSX = await import('https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs')
  const wb = XLSX.read(await file.arrayBuffer())
  const tabs = wb.SheetNames.map(n => [n, XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: false, defval: '' })])
  const rows = parseBook(tabs, bookId)
  if (!rows.length) throw new Error(t.none)
  let flags = 0
  for (let i = 0; i < rows.length; i += 100) {
    status.textContent = `${t.saving} ${i} / ${rows.length}`
    const part = rows.slice(i, i + 100)
    const saved = await supabase.from('proverbs').upsert(part.map(r => r.proverb), { onConflict: 'book_id,chapter,num' }).select('id, chapter, num')
    if (saved.error) throw saved.error
    const ids = new Map(saved.data.map(x => [x.chapter + '.' + x.num, x.id]))
    const idOf = r => ids.get(r.proverb.chapter + '.' + r.proverb.num)
    const a = await supabase.from('proverb_admin').upsert(part.map(r => ({ proverb_id: idOf(r), ...r.admin })))
    if (a.error) throw a.error
    const f = part.flatMap(r => flagsFor(r.admin).map(x => ({ proverb_id: idOf(r), ...x })))
    if (f.length) {
      const res = await supabase.from('proverb_flags').upsert(f, { onConflict: 'proverb_id,kind' })
      if (res.error) throw res.error
      flags += f.length
    }
  }
  return `${t.done}: ${rows.length} ${t.entries}, ${flags} ${t.flags}.`
}

start('books', load, (books, app) => {
  const t = T[lang]
  document.getElementById('title').textContent = t.title
  app.innerHTML = books.map(b => `<div class="live-box">
    <h2 class="sec" style="margin-top:0">${esc(b.title)} · ${b.year}</h2>
    <p><b>${b.count}</b> ${t.entries} · <a href="../contributor/book.html?id=${encodeURIComponent(b.id)}">${t.open}</a></p>
    <p class="live-soft">${t.how}</p>
    <label class="btn btn--terracotta" style="cursor:pointer">${t.load}<input type="file" accept=".xlsx" hidden data-book="${esc(b.id)}"></label>
    <p id="st-${esc(b.id)}"><b>${esc(message)}</b></p></div>`).join('')
  app.querySelectorAll('input[type=file]').forEach(input => input.onchange = async () => {
    const file = input.files[0]; if (!file) return
    const status = document.getElementById('st-' + input.dataset.book)
    try { message = await importFile(file, input.dataset.book, status); await app.reload() }
    catch (e) { console.warn(e); status.textContent = e.message || String(e); input.value = '' }
  })
})
