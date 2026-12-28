// A book kept in the culture section: chapters closed by default, one card per entry.
// Russian and the admin notes come from tables the database opens to the admin only.
import { supabase, getUser, getUserRoles } from '../js/supabase.js'
import { mountAccount } from '../js/account.js'
mountAccount(document.getElementById('account'))
import { sectionName } from './culture-blocks.js'

const CLOUD = 'diwfef3hg', PRESET = 'lughahai_audio'
const params = new URLSearchParams(location.search)
const BOOK = params.get('id') || 'ibireengio'
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]))
// search ignores the dots: "e" finds "ë"
const plain = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

const T = {
  sw: { back:'← Hadithi na misemo', info:'Taarifa za uchapishaji', search:'Tafuta methali…', page:'uk.', expl:'Maelezo ya kitabu (tafsiri yetu, si ya kitabu)', explEn:'Maelezo ya kitabu (Kiingereza)', ours:'tafsiri yetu, si ya kitabu',
    w:{ title:'Uchambuzi wa maneno', split:'Gawanya kwa maneno', resplit:'↺ Gawanya upya', add:'+ Ongeza neno', word:'Neno', merge:'Unganisha na neno lifuatalo', del:'Futa mstari', noteBtn:'+ maelezo', noteSw:'Maelezo kwa Kiswahili (si lazima)', noteEn:'Note in English (optional)', confirm:'Thibitisha uchambuzi ✓', edit:'✏️ Hariri', need:'Kila mstari unahitaji neno na maana (Kiswahili au English).', again:'Hii itafuta uchambuzi wa sasa. Endelea?', hint:'Kwa kila neno andika maana yake kwa Kiswahili na Kiingereza.', err:'Haukuhifadhiwa. Jaribu tena.' },
    checked:'✓ Imekaguliwa na wasimamizi wawili', waiting:'Bado haijakaguliwa', remark:'Msimamizi ana maoni', remove:'Futa sauti', removeQ:'Futa sauti hii?', who:'Anayesoma:', rec:'Rekodi sauti', stop:'Simamisha', up:'Inatuma…', saved:'Sauti imehifadhiwa', fail:'Haikufanikiwa. Jaribu tena.', nomic:'Kipaza sauti hakipatikani', me:'Mimi mwenyewe', reader:'Jina la msomaji (si lazima)', none:'Hakuna kilichopatikana', login:'Tafadhali ingia kwanza.', nobook:'Kitabu hakijapatikana.', empty:'Methali bado hazijapakiwa.',
    f:{ title:'Kitabu', author:'Mwandishi', copyright:'Haki', project:'Mradi', preface:'Dibaji', collectors:'Waliokusanya', language_check:'Ukaguzi wa lugha', illustrations:'Michoro', printer:'Mchapishaji', distribution:'Usambazaji' } },
  en: { back:'← Tales & proverbs', info:'Publication details', search:'Search proverbs…', page:'p.', expl:'Explanation from the book', explEn:'Explanation from the book', ours:'our translation, not from the book',
    w:{ title:'Word-by-word breakdown', split:'Split into words', resplit:'↺ Split again', add:'+ Add word', word:'Word', merge:'Merge with the next word', del:'Delete row', noteBtn:'+ note', noteSw:'Maelezo kwa Kiswahili (optional)', noteEn:'Note in English (optional)', confirm:'Confirm breakdown ✓', edit:'✏️ Edit', need:'Every row needs a word and a meaning (Kiswahili or English).', again:'This will erase the current breakdown. Continue?', hint:'For each word write its meaning in Kiswahili and in English.', err:'Not saved. Try again.' },
    checked:'✓ Checked by two moderators', waiting:'Not checked yet', remark:'A moderator has a remark', remove:'Delete recording', removeQ:'Delete this recording?', who:'Reader:', rec:'Record audio', stop:'Stop', up:'Uploading…', saved:'Audio saved', fail:'That did not work. Try again.', nomic:'No microphone', me:'Myself', reader:'Reader’s name (optional)', none:'Nothing found', login:'Please sign in first.', nobook:'Book not found.', empty:'The proverbs are not loaded yet.',
    f:{ title:'Book', author:'Author', copyright:'Copyright', project:'Project', preface:'Preface', collectors:'Collectors', language_check:'Language checking', illustrations:'Illustrations', printer:'Printer', distribution:'Distribution' } },
  ru: { back:'← Сказки и пословицы', info:'Издательские данные', search:'Искать пословицу…', page:'стр.', expl:'Объяснение из книги (наш перевод, не из книги)', explEn:'Объяснение из книги (по-английски)', ours:'наш перевод, не из книги',
    w:{ title:'Разбор по словам', split:'Разделить на слова', resplit:'↺ Разделить заново', add:'+ Добавить слово', word:'Слово', merge:'Склеить со следующим', del:'Удалить строку', noteBtn:'+ пояснение', noteSw:'Пояснение на суахили (не обязательно)', noteEn:'Пояснение на английском (не обязательно)', confirm:'Подтвердить разбор ✓', edit:'✏️ Изменить', need:'В каждой строке нужны слово и значение (суахили или английский).', again:'Текущий разбор сотрётся. Продолжить?', hint:'Напиши значение каждого слова на суахили и на английском.', err:'Не сохранилось. Попробуй ещё раз.' },
    checked:'✓ Проверено двумя модераторами', waiting:'Ещё не проверено', remark:'У модератора замечание', remove:'Удалить запись', removeQ:'Удалить эту запись?', who:'Читает:', rec:'Записать', stop:'Стоп', up:'Отправляю…', saved:'Запись сохранена', fail:'Не получилось. Попробуй ещё раз.', nomic:'Нет микрофона', me:'Я сама', reader:'Кто читает (не обязательно)', none:'Ничего не нашлось', login:'Сначала войди.', nobook:'Книга не найдена.', empty:'Пословицы ещё не загружены: Админка → Книги.',
    f:{ title:'Книга', author:'Автор', copyright:'Права', project:'Проект', preface:'Предисловие', collectors:'Собиратели', language_check:'Проверка языка', illustrations:'Рисунки', printer:'Типография', distribution:'Распространение' },
    ru:'Перевод', use:'Где в игре и культуре', q:'Спросить носителя', chk:'Проверить' }
}

let lang = 'sw'
try { lang = localStorage.getItem('lh_lang') === 'en' ? 'en' : 'sw' } catch (e) {}
let user, admin = false, canRecord = false, book, chapters = [], items = [], notes = new Map(), audio = new Map(), gloss = new Map(), checks = new Map(), speakers = []
const reader = new Map(), openNotes = new Set()
const AUDIO = 'id, proverb_id, user_id, audio_url, created_at', GLOSS = 'id, proverb_id, user_id, units, done, updated_at'
let query = '', tag = '', showInfo = false, rec = null, recFor = null
const open = new Set()
const t = () => T[lang]
const $ = id => document.getElementById(id)

async function init() {
  user = await getUser()
  if (!user) return void ($('main').innerHTML = `<div class="b-wait">${t().login} <a href="../auth/login.html">→</a></div>`)
  const roles = await getUserRoles(user.id)
  admin = roles.some(r => r.role === 'admin' && r.language_id === '*')
  try { if (admin && localStorage.getItem('lh_admin_lang') === 'ru') lang = 'ru' } catch (e) {}
  const [b, c, p, a, s] = await Promise.all([
    supabase.from('books').select('*').eq('id', BOOK).maybeSingle(),
    supabase.from('book_chapters').select('*').eq('book_id', BOOK).order('num'),
    supabase.from('proverbs').select('*').eq('book_id', BOOK).order('chapter').order('num').limit(2000),
    supabase.from('proverb_audio').select(AUDIO).order('created_at').limit(5000),
    supabase.from('speakers').select('id, full_name, language_ids').eq('assistant_user_id', user.id)
  ])
  if (!b.data) return void ($('main').innerHTML = `<div class="b-wait">${t().nobook}</div>`)
  book = b.data
  if (book.section && book.section !== 'tales') for (const l of ['sw', 'en', 'ru']) Object.assign(T[l], {
    back: '← ' + sectionName(book.section, l === 'sw' ? 'sw' : 'en'),
    search: { sw: 'Tafuta…', en: 'Search…', ru: 'Искать…' }[l], empty: { sw: 'Bado hakuna kitu.', en: 'Nothing loaded yet.', ru: 'Пока не загружено: Админка → Книги.' }[l] })
  chapters = c.data || []; items = p.data || []
  ;(a.data || []).forEach(x => (audio.get(x.proverb_id) || audio.set(x.proverb_id, []).get(x.proverb_id)).push(x))
  const [g, ck] = await Promise.all([
    supabase.from('proverb_gloss').select(GLOSS).order('updated_at').limit(5000),
    supabase.rpc('proverb_checks', { p_book: BOOK })
  ])
  ;(g.data || []).forEach(x => (gloss.get(x.proverb_id) || gloss.set(x.proverb_id, []).get(x.proverb_id)).push(x))
  ;(ck.data || []).forEach(x => checks.set(x.audio_id ? 'a' + x.audio_id : 'g' + x.gloss_id, x))
  canRecord = admin || roles.some(r => ['contributor', 'moderator'].includes(r.role) && r.language_id === book.language_id)
  speakers = (s.data || []).filter(x => String(x.language_ids || '').includes(book.language_id))
  if (admin) {
    const { data } = await supabase.from('proverb_admin').select('*').limit(2000)
    ;(data || []).forEach(x => notes.set(x.proverb_id, x))
  }
  const target = items.find(x => String(x.id) === params.get('p'))
  if (target) open.add(target.chapter)
  draw()
  if (target) document.getElementById('p' + target.id)?.scrollIntoView({ block: 'center' })
}

function head() {
  $('langs').innerHTML = (admin ? ['sw', 'en', 'ru'] : ['sw', 'en']).map(l => `<button type="button" data-lang="${l}" class="${l === lang ? 'active' : ''}">${l.toUpperCase()}</button>`).join('')
  $('head').innerHTML = `<a href="culture.html?section=${esc(book.section || 'tales')}&lang=${esc(book.language_id)}">${t().back}</a>
    <h1>${esc(book.title)}</h1><p>${[book['subtitle_' + lang], [book['countries_' + lang], book.year].filter(Boolean).join(' · ')].filter(Boolean).map(esc).join('<br>')}</p>`
  document.documentElement.lang = lang
}

const haystack = p => plain([p.text_local, p.tr_en, p.tr_sw, p.expl_en, p.expl_sw, ...(admin ? [notes.get(p.id)?.tr_ru, notes.get(p.id)?.expl_ru, notes.get(p.id)?.tags] : [])].join(' '))
const tagsOf = p => (admin ? notes.get(p.id)?.tags || '' : '').split(/\s+/).filter(Boolean)
const matches = () => items.filter(p => (!tag || tagsOf(p).includes(tag)) && (!query || haystack(p).includes(plain(query))))

function status(key) {
  const c = checks.get(key)
  if (c?.wrong) return `<span class="b-state b-state--no">${t().remark}${c.notes ? ': ' + esc(c.notes) : ''}</span>`
  return c?.ok >= 2 ? `<span class="b-state b-state--ok">${t().checked}</span>` : `<span class="b-state">${t().waiting}</span>`
}

function voicesOf(p) {
  return (audio.get(p.id) || []).map(a => `<div class="b-audio"><audio controls preload="none" src="${esc(a.audio_url)}"></audio>
    ${admin || a.user_id === user.id ? `<button type="button" class="b-btn b-btn--small" data-del="${a.id}" data-p="${p.id}" title="${t().remove}">🗑</button>` : ''}
    ${status('a' + a.id)}</div>`).join('')
}

// My own breakdown if I have one, otherwise a finished one (checked ones first).
function glossOf(p) {
  const all = gloss.get(p.id) || []
  return all.find(g => g.user_id === user.id) || all.filter(g => g.done).sort((a, b) => (checks.get('g' + b.id)?.ok || 0) - (checks.get('g' + a.id)?.ok || 0))[0]
}
const ready = units => units.length > 0 && units.every(u => u.k.trim() && (u.sw.trim() || u.en.trim()))

function glossBlock(p) {
  const g = glossOf(p), w = t().w
  if (!g) return canRecord ? `<div style="margin-top:10px"><button type="button" class="b-btn" data-w="split" data-p="${p.id}">${w.split}</button></div>` : ''
  const mine = admin || g.user_id === user.id
  if (g.done) return `<div class="b-gloss"><div class="b-gloss__head"><b>${w.title}</b>${mine && canRecord ? `<button type="button" class="b-btn b-btn--small" data-w="edit" data-p="${p.id}">${w.edit}</button>` : ''}</div>
    <div class="b-words">${g.units.map(u => `<div class="b-word"><b>${esc(u.k)}</b><span>${esc(u.sw)}</span><span class="b-soft">${esc(u.en)}</span>
      ${u.note_sw || u.note_en ? `<span class="b-soft">(${esc([u.note_sw, u.note_en].filter(Boolean).join(' / '))})</span>` : ''}</div>`).join('')}</div>
    ${status('g' + g.id)}</div>`
  if (!mine) return ''
  const field = (u, i, f, ph, cls = '') => `<input class="${cls}" value="${esc(u[f])}" placeholder="${esc(ph)}" data-p="${p.id}" data-i="${i}" data-f="${f}">`
  return `<div class="b-gloss"><b>${w.title}</b><div class="b-soft">${w.hint}</div>
    ${g.units.map((u, i) => {
      const note = u.note_sw || u.note_en || openNotes.has(p.id + '.' + i)
      return `<div class="b-row">${field(u, i, 'k', w.word, 'b-row__k')}${field(u, i, 'sw', 'Kiswahili')}${field(u, i, 'en', 'English')}
        ${note ? field(u, i, 'note_sw', w.noteSw, 'b-row__note') + field(u, i, 'note_en', w.noteEn, 'b-row__note') : ''}
        <div class="b-row__tools">${note ? '' : `<button type="button" data-w="note" data-p="${p.id}" data-i="${i}">${w.noteBtn}</button>`}
          ${i < g.units.length - 1 ? `<button type="button" title="${w.merge}" data-w="merge" data-p="${p.id}" data-i="${i}">⤵</button>` : ''}
          <button type="button" title="${w.del}" data-w="del" data-p="${p.id}" data-i="${i}">✕</button></div></div>`
    }).join('')}
    <div class="b-audio"><button type="button" class="b-btn b-btn--small" data-w="add" data-p="${p.id}">${w.add}</button>
      <button type="button" class="b-btn b-btn--small" data-w="resplit" data-p="${p.id}">${w.resplit}</button></div>
    <div class="b-audio"><button type="button" class="b-btn b-btn--terra" data-w="confirm" data-p="${p.id}" id="ok${p.id}" ${ready(g.units) ? '' : 'disabled'}>${w.confirm}</button>
      <span class="b-soft" id="need${p.id}" ${ready(g.units) ? 'hidden' : ''}>${w.need}</span></div></div>`
}

function card(p) {
  const n = admin ? notes.get(p.id) : null
  const tr = lang === 'sw' ? p.tr_sw : lang === 'ru' ? n?.tr_ru : p.tr_en
  const ownExpl = lang === 'sw' ? p.expl_sw : lang === 'ru' ? n?.expl_ru : ''
  const expl = ownExpl || p.expl_en, explTitle = lang !== 'en' && ownExpl ? t().expl : t().explEn
  const recording = recFor === p.id
  return `<div class="b-card" id="p${p.id}">
    <div class="b-card__k">${esc(p.text_local)}</div>
    ${tr ? `<div class="b-card__tr">${esc(tr)} ${lang !== 'en' ? `<span class="b-soft">(${t().ours})</span>` : ''}</div>` : ''}
    ${lang !== 'en' && p.tr_en ? `<div class="b-soft">${esc(p.tr_en)}</div>` : ''}
    ${expl ? `<div class="b-soft" style="margin-top:8px">${explTitle}</div><div class="b-card__ex">${esc(expl)}</div>` : ''}
    <div class="b-meta b-soft">${p.page ? `<span>${t().page} ${esc(p.page)}</span>` : ''}<span>${esc(n?.tags)}</span></div>
    ${n && (n.use_note || n.question || n.check_note) ? `<div class="b-admin">
      ${n.use_note ? `<div><b>${T.ru.use}:</b> ${esc(n.use_note)}</div>` : ''}
      ${n.question ? `<div><b>${T.ru.q}:</b> ${esc(n.question)}</div>` : ''}
      ${n.check_note ? `<div><b>${T.ru.chk}:</b> ${esc(n.check_note)}</div>` : ''}</div>` : ''}
    ${voicesOf(p)}
    ${canRecord ? `<div class="b-audio">
      ${speakers.length ? `<label class="b-soft">${t().who} <select data-reader="${p.id}"><option value="">${t().me}</option>${speakers.map(s => `<option value="${s.id}" ${reader.get(p.id) === s.id ? 'selected' : ''}>${esc(s.full_name)}</option>`).join('')}</select></label>` : `<input data-reader="${p.id}" value="${esc(reader.get(p.id))}" placeholder="${esc(t().reader)}">`}
      <button type="button" class="b-btn b-btn--rec ${recording ? 'on' : 'b-btn--terra'}" data-rec="${p.id}">🎙 ${recording ? t().stop : t().rec}</button><span class="b-soft" id="st${p.id}"></span></div>` : ''}
    ${glossBlock(p)}
  </div>`
}

const redraw = id => { const el = $('p' + id); if (el) el.outerHTML = card(items.find(x => x.id === id)) }

// ── word by word, as in the grammar phrases ──
const PUNCT = /^[\s.,!?;:"“”«»()\[\]…\-]+|[\s.,!?;:"“”«»()\[\]…\-]+$/g
const words = text => String(text || '').split(/\s+/).map(w => w.replace(PUNCT, '')).filter(Boolean)
const blank = k => ({ k, sw: '', en: '', note_sw: '', note_en: '' })
let saving = Promise.resolve()

// saves go one after another, so the first one creates the row and the next ones update it
function saveGloss(pid, g) {
  const speaker = reader.get(pid)
  saving = saving.then(async () => {
    const row = { units: g.units, done: g.done, updated_at: new Date().toISOString() }
    const q = g.id ? supabase.from('proverb_gloss').update(row).eq('id', g.id)
      : supabase.from('proverb_gloss').insert({ ...row, proverb_id: pid, speaker_id: speakers.some(s => s.id === speaker) ? speaker : null })
    const { data, error } = await q.select(GLOSS).single()
    if (error) { console.warn(error); alert(t().w.err); return }
    g.id = data.id
    checks.delete('g' + g.id)
  })
  return saving
}

async function wordAction(el) {
  const pid = Number(el.dataset.p), i = Number(el.dataset.i), act = el.dataset.w
  const p = items.find(x => x.id === pid)
  let g = glossOf(p)
  if (!g) {
    g = { proverb_id: pid, user_id: user.id, units: words(p.text_local).map(blank), done: false }
    gloss.set(pid, [...(gloss.get(pid) || []), g])
  } else if (act === 'resplit') {
    if (g.units.some(u => u.sw || u.en || u.note_sw || u.note_en) && !confirm(t().w.again)) return
    g.units = words(p.text_local).map(blank)
  } else if (act === 'add') g.units.push(blank(''))
  else if (act === 'del') g.units.splice(i, 1)
  else if (act === 'merge') {
    const a = g.units[i], b = g.units[i + 1], j = f => [a[f], b[f]].map(v => (v || '').trim()).filter(Boolean).join(' ')
    g.units.splice(i, 2, { k: j('k'), sw: j('sw'), en: j('en'), note_sw: j('note_sw'), note_en: j('note_en') })
  } else if (act === 'note') { openNotes.add(pid + '.' + i); return redraw(pid) }
  else if (act === 'confirm') { if (!ready(g.units)) return; g.done = true }
  else if (act === 'edit') g.done = false
  await saveGloss(pid, g)
  redraw(pid)
}

document.addEventListener('input', e => {
  const el = e.target
  if (el.dataset.reader) return void reader.set(Number(el.dataset.reader), el.value)
  if (!el.dataset.f) return
  const pid = Number(el.dataset.p), g = glossOf(items.find(x => x.id === pid))
  g.units[Number(el.dataset.i)][el.dataset.f] = el.value
  const ok = ready(g.units)
  $('ok' + pid).disabled = !ok; $('need' + pid).hidden = ok
})
document.addEventListener('change', e => {
  if (!e.target.dataset.f) return
  const pid = Number(e.target.dataset.p)
  saveGloss(pid, glossOf(items.find(x => x.id === pid)))
})

async function removeAudio(el) {
  if (!confirm(t().removeQ)) return
  const id = Number(el.dataset.del), pid = Number(el.dataset.p)
  const { error } = await supabase.from('proverb_audio').delete().eq('id', id)
  if (error) return alert(t().fail)
  audio.set(pid, (audio.get(pid) || []).filter(a => a.id !== id))
  redraw(pid)
}

function list() {
  const found = matches(), filtering = query || tag
  const by = new Map()
  found.forEach(p => (by.get(p.chapter) || by.set(p.chapter, []).get(p.chapter)).push(p))
  $('list').innerHTML = !items.length ? `<div class="b-wait">${t().empty}</div>` : chapters.filter(c => by.has(c.num)).map(c => {
    const isOpen = open.has(c.num) || (filtering && found.length <= 40)
    return `<details class="b-ch" data-ch="${c.num}" ${isOpen ? 'open' : ''}><summary>
      <span class="b-ch__t">${c.num}. ${esc(c['title_' + lang])}</span>
      <span class="b-ch__s">${esc(c.title_local)} · ${by.get(c.num).length}</span></summary>
      <div class="b-ch__body">${isOpen ? by.get(c.num).map(card).join('') : ''}</div></details>`
  }).join('') || `<div class="b-wait">${t().none}</div>`
  $('list').querySelectorAll('details').forEach(d => d.addEventListener('toggle', () => {
    const num = Number(d.dataset.ch), body = d.querySelector('.b-ch__body')
    if (d.open) { open.add(num); if (!body.innerHTML.trim()) body.innerHTML = by.get(num).map(card).join('') }
    else open.delete(num)
  }))
}

function draw() {
  head()
  const tags = [...new Set(items.flatMap(tagsOf))].sort()
  const info = Object.keys(t().f).filter(k => book.info?.[k]).map(k => `<dt>${t().f[k]}</dt><dd>${esc(book.info[k])}</dd>`).join('')
  $('main').innerHTML = `${info ? `<button type="button" class="b-btn" data-info>${t().info}</button>` : ''}
    ${showInfo ? `<dl class="b-info">${info}</dl>` : ''}
    <input class="b-search" id="q" type="search" placeholder="${esc(t().search)}" value="${esc(query)}">
    <div class="b-tags">${tags.map(x => `<button type="button" class="b-tag ${x === tag ? 'on' : ''}" data-tag="${esc(x)}">${esc(x)}</button>`).join('')}</div>
    <div id="list"></div>`
  $('q').addEventListener('input', e => { query = e.target.value; list() })
  list()
}

document.addEventListener('click', e => {
  const el = e.target.closest('[data-lang],[data-info],[data-tag],[data-rec],[data-del],[data-w]')
  if (!el) return
  if (el.dataset.lang) {
    lang = el.dataset.lang
    try { localStorage.setItem('lh_admin_lang', lang); if (lang !== 'ru') localStorage.setItem('lh_lang', lang) } catch (x) {}
    draw()
  } else if (el.hasAttribute('data-info')) { showInfo = !showInfo; draw() }
  else if (el.dataset.tag) { tag = tag === el.dataset.tag ? '' : el.dataset.tag; draw() }
  else if (el.dataset.del) removeAudio(el)
  else if (el.dataset.w) wordAction(el)
  else record(Number(el.dataset.rec), el)
})

async function record(id, button) {
  if (rec) { if (recFor === id) rec.stop(); return }
  let stream
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }) }
  catch (e) { $('st' + id).textContent = t().nomic; return }
  const chunks = []
  rec = new MediaRecorder(stream); recFor = id
  rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data) }
  rec.onstop = async () => {
    stream.getTracks().forEach(x => x.stop()); rec = null; recFor = null
    button.classList.remove('on'); button.classList.add('b-btn--terra'); button.textContent = '🎙 ' + t().rec
    const picked = reader.get(id) || ''
    const speaker = speakers.some(s => s.id === picked) ? picked : null
    const name = speaker ? speakers.find(s => s.id === speaker).full_name : (picked.trim() || null)
    $('st' + id).textContent = t().up
    try {
      const key = book.language_id + '_proverb_' + id + '_' + Date.now()
      const fd = new FormData(); fd.append('file', new Blob(chunks, { type: 'audio/webm' }), key + '.webm'); fd.append('upload_preset', PRESET); fd.append('public_id', 'lughahai/proverbs/' + key)
      const j = await (await fetch(`https://api.cloudinary.com/v1_1/${CLOUD}/video/upload`, { method: 'POST', body: fd })).json()
      if (!j.secure_url) throw new Error('upload')
      const { data, error } = await supabase.from('proverb_audio').insert({ proverb_id: id, speaker_id: speaker, reader_name: name, audio_url: j.secure_url }).select(AUDIO).single()
      if (error) throw error
      ;(audio.get(id) || audio.set(id, []).get(id)).push(data)
      redraw(id)
      $('st' + id).textContent = t().saved
    } catch (e) { console.warn(e); if ($('st' + id)) $('st' + id).textContent = t().fail }
  }
  rec.start()
  button.classList.add('on'); button.classList.remove('b-btn--terra'); button.textContent = '🎙 ' + t().stop
}

init()
