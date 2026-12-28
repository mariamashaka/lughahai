// Books: load or reload the entries of a book from its spreadsheet file (.xlsx).
import { start, supabase, esc, lang } from '../js/admin-live.js'
import { parseBook, parseSimple, isSimple, flagsFor, TEMPLATE } from './book-sheet.js'
import { sectionName } from '../contributor/culture-blocks.js'

const SECTIONS = ['tales', 'food', 'songs', 'names', 'clans', 'lifestyle', 'dances', 'housing', 'beliefs', 'rituals']
let languages = []

const T = {
  sw: { add:'Ongeza kitabu', lang:'Lugha', section:'Sehemu', name:'Jina la kitabu', sub:'Maelezo mafupi (si lazima)', year:'Mwaka (si lazima)', create:'Unda kitabu', template:'Pakua kiolezo', simple:'Kiolezo: mstari mmoja ni ingizo moja. Safu: chapter (namba ya sura, si lazima), text, tafsiri, maelezo, page. Mistari mipya iongezwe mwishoni.', title:'Vitabu', who:'Nani alirekodi na kuchambua', voice:'sauti', words:'uchambuzi', nobody:'Bado hakuna.', entries:'maingizo', open:'Fungua kitabu', load:'Pakia kutoka faili (.xlsx)', how:'Katika Majedwali ya Google: Faili → Pakua → Microsoft Excel. Kisha chagua faili hilo hapa. Kupakia tena husasisha maandishi; sauti na alama za «imekamilika» hubaki.', reading:'Inasoma…', saving:'Inahifadhi', done:'Imepakiwa', flags:'alama za kushughulikia', none:'Hakuna methali katika faili hili. Majina ya kurasa yaishie na namba ya sura.' },
  en: { add:'Add a book', lang:'Language', section:'Section', name:'Book title', sub:'Short description (optional)', year:'Year (optional)', create:'Create the book', template:'Download the template', simple:'Template: one row is one entry. Columns: chapter (number, optional), text, translations, explanations, page. Add new rows at the end.', title:'Books', who:'Who recorded and split', voice:'recording', words:'breakdown', nobody:'Nothing yet.', entries:'entries', open:'Open the book', load:'Load from a file (.xlsx)', how:'In Google Sheets: File → Download → Microsoft Excel. Then choose that file here. Loading again updates the texts; audio and “done” marks stay.', reading:'Reading…', saving:'Saving', done:'Loaded', flags:'items need attention', none:'No proverbs in this file. Tab names must end with the chapter number.' },
  ru: { add:'Добавить книгу', lang:'Язык', section:'Раздел', name:'Название книги', sub:'Короткое описание (не обязательно)', year:'Год (не обязательно)', create:'Создать книгу', template:'Скачать шаблон', simple:'Шаблон: одна строка это одна запись. Столбцы: chapter (номер главы, можно пусто), text, переводы, объяснения, page. Новые строки добавляй в конец.', title:'Книги', who:'Кто записал и разобрал', voice:'запись', words:'разбор', nobody:'Пока ничего.', entries:'записей', open:'Открыть книгу', load:'Загрузить из файла (.xlsx)', how:'В Google-таблице: Файл → Скачать → Microsoft Excel. Потом выбери этот файл здесь. Повторная загрузка обновит тексты; записи голоса и отметки «сделано» останутся.', reading:'Читаю…', saving:'Сохраняю', done:'Загружено', flags:'пометок в «Требует внимания»', none:'В этом файле нет пословиц. Названия вкладок должны заканчиваться номером главы.' }
}
let message = ''

async function load() {
  const { data: books, error } = await supabase.from('books').select('id, title, year, language_id, section').order('created_at')
  if (error) throw error
  for (const b of books) {
    b.count = (await supabase.from('proverbs').select('id', { count: 'exact', head: true }).eq('book_id', b.id)).count || 0
    const who = await supabase.rpc('proverb_who', { p_book: b.id })
    if (who.error) throw who.error
    b.who = who.data || []
  }
  languages = (await (await fetch('../data/languages.json')).json()).languages.filter(l => !l.hidden)
  return books
}

async function importFile(file, bookId, status) {
  const t = T[lang]
  status.textContent = t.reading
  const XLSX = await import('https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs')
  const wb = XLSX.read(await file.arrayBuffer())
  const tabs = wb.SheetNames.map(n => [n, XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: false, defval: '' })])
  const simple = tabs.find(([, v]) => isSimple(v))
  const rows = simple ? parseSimple(simple[1], bookId) : parseBook(tabs, bookId)
  if (!rows.length) throw new Error(t.none)
  if (simple) {
    const nums = [...new Set(rows.map(r => r.proverb.chapter))]
    const one = nums.length === 1 ? (await supabase.from('books').select('title').eq('id', bookId).single()).data?.title : null
    const { error } = await supabase.from('book_chapters').upsert(nums.map(n => ({ book_id: bookId, num: n, title_sw: one || 'Sura ' + n, title_en: one || 'Chapter ' + n, title_ru: one || 'Глава ' + n })), { onConflict: 'book_id,num', ignoreDuplicates: true })
    if (error) throw error
  }
  let flags = 0
  for (let i = 0; i < rows.length; i += 100) {
    status.textContent = `${t.saving} ${i} / ${rows.length}`
    const part = rows.slice(i, i + 100)
    const saved = await supabase.from('proverbs').upsert(part.map(r => r.proverb), { onConflict: 'book_id,chapter,num' }).select('id, chapter, num')
    if (saved.error) throw saved.error
    const ids = new Map(saved.data.map(x => [x.chapter + '.' + x.num, x.id]))
    const idOf = r => ids.get(r.proverb.chapter + '.' + r.proverb.num)
    if (!simple) {
      const a = await supabase.from('proverb_admin').upsert(part.map(r => ({ proverb_id: idOf(r), ...r.admin })))
      if (a.error) throw a.error
    }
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
  const field = (id, label, html) => `<p><label>${label}<br>${html}</label></p>`
  const style = 'style="width:100%;max-width:420px;padding:8px"'
  app.innerHTML = `<details class="live-box"><summary><b>➕ ${t.add}</b></summary><form id="newBook">
    ${field('language', t.lang, `<select name="language" ${style}>${languages.map(l => `<option value="${esc(l.id)}">${esc(l.name)}</option>`).join('')}</select>`)}
    ${field('section', t.section, `<select name="section" ${style}>${SECTIONS.map(s => `<option value="${s}">${esc(sectionName(s, lang === 'sw' ? 'sw' : 'en'))}</option>`).join('')}</select>`)}
    ${field('title', t.name, `<input name="title" required ${style}>`)}${field('sub', t.sub, `<input name="sub" ${style}>`)}${field('year', t.year, `<input name="year" type="number" ${style}>`)}
    <button class="btn btn--terracotta">${t.create}</button></form></details>
    <p class="live-soft">${t.simple} <button type="button" id="template" class="btn btn--ghost btn--sm">${t.template}</button></p>` + books.map(b => `<div class="live-box">
    <h2 class="sec" style="margin-top:0">${esc(b.title)}${b.year ? ' · ' + b.year : ''}</h2>
    <p class="live-soft">${esc(languages.find(l => l.id === b.language_id)?.name || b.language_id)} · ${esc(sectionName(b.section, lang === 'sw' ? 'sw' : 'en'))}</p>
    <p><b>${b.count}</b> ${t.entries} · <a href="../contributor/book.html?id=${encodeURIComponent(b.id)}">${t.open}</a></p>
    <p class="live-soft">${t.how}</p>
    <label class="btn btn--terracotta" style="cursor:pointer">${t.load}<input type="file" accept=".xlsx,.csv" hidden data-book="${esc(b.id)}"></label>
    <p id="st-${esc(b.id)}"><b>${esc(message)}</b></p>
    <h3 style="margin-top:var(--space-lg)">${t.who} (${b.who.length})</h3>
    ${b.who.map(w => `<p style="border-top:1px solid var(--cream-border);padding-top:8px"><a href="../contributor/book.html?id=${encodeURIComponent(b.id)}&p=${w.proverb_id}"><b>${esc(w.text_local)}</b></a><br>
      <span class="live-soft">${w.chapter}.${w.num} · ${w.audio_id ? t.voice : t.words} · <b>${esc(w.who || '—')}</b>${w.account && w.account !== w.who ? ' (' + esc(w.account) + ')' : ''} · ${new Date(w.at).toLocaleDateString('en-GB')}</span></p>
      ${w.audio_url ? `<audio controls preload="none" src="${esc(w.audio_url)}" style="max-width:100%;height:36px"></audio>` : ''}`).join('') || `<p class="live-soft">${t.nobody}</p>`}</div>`).join('')
  document.getElementById('template').onclick = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob(['\ufeff' + TEMPLATE.join(',') + '\n'], { type: 'text/csv' }))
    a.download = 'lughahai-book-template.csv'; a.click()
  }
  document.getElementById('newBook').onsubmit = async e => {
    e.preventDefault()
    const f = new FormData(e.target), title = f.get('title').trim(), sub = f.get('sub').trim() || null
    if (!title) return
    const slug = title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || String(Date.now())
    const { error } = await supabase.from('books').insert({ id: f.get('language') + '-' + slug, language_id: f.get('language'), section: f.get('section'), title, subtitle_sw: sub, subtitle_en: sub, subtitle_ru: sub, year: Number(f.get('year')) || null })
    if (error) return alert(error.message)
    await app.reload()
  }
  app.querySelectorAll('input[type=file]').forEach(input => input.onchange = async () => {
    const file = input.files[0]; if (!file) return
    const status = document.getElementById('st-' + input.dataset.book)
    try { message = await importFile(file, input.dataset.book, status); await app.reload() }
    catch (e) { console.warn(e); status.textContent = e.message || String(e); input.value = '' }
  })
})
