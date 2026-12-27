// A book kept in the culture section: chapters closed by default, one card per entry.
// Russian and the admin notes come from tables the database opens to the admin only.
import { supabase, getUser, getUserRoles } from '../js/supabase.js'
import { mountAccount } from '../js/account.js'
mountAccount(document.getElementById('account'))

const CLOUD = 'diwfef3hg', PRESET = 'lughahai_audio'
const params = new URLSearchParams(location.search)
const BOOK = params.get('id') || 'ibireengio'
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]))
// search ignores the dots: "e" finds "ë"
const plain = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

const T = {
  sw: { back:'← Hadithi na misemo', info:'Taarifa za uchapishaji', search:'Tafuta methali…', page:'uk.', expl:'Maelezo ya kitabu (Kiingereza)', rec:'Rekodi sauti', stop:'Simamisha', up:'Inatuma…', saved:'Sauti imehifadhiwa', fail:'Haikufanikiwa. Jaribu tena.', nomic:'Kipaza sauti hakipatikani', me:'Mimi mwenyewe', reader:'Jina la msomaji (si lazima)', none:'Hakuna kilichopatikana', login:'Tafadhali ingia kwanza.', nobook:'Kitabu hakijapatikana.', empty:'Methali bado hazijapakiwa.',
    f:{ title:'Kitabu', author:'Mwandishi', copyright:'Haki', project:'Mradi', preface:'Dibaji', collectors:'Waliokusanya', language_check:'Ukaguzi wa lugha', illustrations:'Michoro', printer:'Mchapishaji', distribution:'Usambazaji' } },
  en: { back:'← Tales & proverbs', info:'Publication details', search:'Search proverbs…', page:'p.', expl:'Explanation from the book', rec:'Record audio', stop:'Stop', up:'Uploading…', saved:'Audio saved', fail:'That did not work. Try again.', nomic:'No microphone', me:'Myself', reader:'Reader’s name (optional)', none:'Nothing found', login:'Please sign in first.', nobook:'Book not found.', empty:'The proverbs are not loaded yet.',
    f:{ title:'Book', author:'Author', copyright:'Copyright', project:'Project', preface:'Preface', collectors:'Collectors', language_check:'Language checking', illustrations:'Illustrations', printer:'Printer', distribution:'Distribution' } },
  ru: { back:'← Сказки и пословицы', info:'Издательские данные', search:'Искать пословицу…', page:'стр.', expl:'Объяснение из книги', rec:'Записать', stop:'Стоп', up:'Отправляю…', saved:'Запись сохранена', fail:'Не получилось. Попробуй ещё раз.', nomic:'Нет микрофона', me:'Я сама', reader:'Кто читает (не обязательно)', none:'Ничего не нашлось', login:'Сначала войди.', nobook:'Книга не найдена.', empty:'Пословицы ещё не загружены: Админка → Книги.',
    f:{ title:'Книга', author:'Автор', copyright:'Права', project:'Проект', preface:'Предисловие', collectors:'Собиратели', language_check:'Проверка языка', illustrations:'Рисунки', printer:'Типография', distribution:'Распространение' },
    ru:'Перевод', use:'Где в игре и культуре', q:'Спросить носителя', chk:'Проверить' }
}

let lang = 'sw'
try { lang = localStorage.getItem('lh_lang') === 'en' ? 'en' : 'sw' } catch (e) {}
let user, admin = false, canRecord = false, book, chapters = [], items = [], notes = new Map(), audio = new Map(), speakers = []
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
    supabase.from('proverb_audio').select('*').order('created_at').limit(5000),
    supabase.from('speakers').select('id, full_name, language_ids').eq('assistant_user_id', user.id)
  ])
  if (!b.data) return void ($('main').innerHTML = `<div class="b-wait">${t().nobook}</div>`)
  book = b.data; chapters = c.data || []; items = p.data || []
  ;(a.data || []).forEach(x => (audio.get(x.proverb_id) || audio.set(x.proverb_id, []).get(x.proverb_id)).push(x))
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
  $('head').innerHTML = `<a href="culture.html?section=tales&lang=${esc(book.language_id)}">${t().back}</a>
    <h1>${esc(book.title)}</h1><p>${esc(book['subtitle_' + lang])}<br>${esc(book['countries_' + lang])} · ${esc(book.year)}</p>`
  document.documentElement.lang = lang
}

const haystack = p => plain([p.text_local, p.tr_en, p.tr_sw, p.expl_en, p.tags, admin ? notes.get(p.id)?.tr_ru : ''].join(' '))
const matches = () => items.filter(p => (!tag || (p.tags || '').split(/\s+/).includes(tag)) && (!query || haystack(p).includes(plain(query))))

function card(p) {
  const n = admin ? notes.get(p.id) : null
  const tr = lang === 'sw' ? p.tr_sw : lang === 'ru' ? n?.tr_ru : p.tr_en
  const voices = (audio.get(p.id) || []).map(a => `<div class="b-audio"><audio controls preload="none" src="${esc(a.audio_url)}"></audio><span class="b-soft">${esc(a.reader_name)}</span></div>`).join('')
  const recording = recFor === p.id
  return `<div class="b-card" id="p${p.id}">
    <div class="b-card__k">${esc(p.text_local)}</div>
    ${tr ? `<div class="b-card__tr">${esc(tr)}</div>` : ''}
    ${lang !== 'en' && p.tr_en ? `<div class="b-soft">${esc(p.tr_en)}</div>` : ''}
    ${p.expl_en ? `<div class="b-soft" style="margin-top:8px">${t().expl}</div><div class="b-card__ex">${esc(p.expl_en)}</div>` : ''}
    <div class="b-meta b-soft"><span>${t().page} ${esc(p.page)}</span><span>${esc(p.tags)}</span></div>
    ${n && (n.use_note || n.question || n.check_note) ? `<div class="b-admin">
      ${n.use_note ? `<div><b>${T.ru.use}:</b> ${esc(n.use_note)}</div>` : ''}
      ${n.question ? `<div><b>${T.ru.q}:</b> ${esc(n.question)}</div>` : ''}
      ${n.check_note ? `<div><b>${T.ru.chk}:</b> ${esc(n.check_note)}</div>` : ''}</div>` : ''}
    ${voices}
    ${canRecord ? `<div class="b-audio">
      ${speakers.length ? `<select id="sp${p.id}"><option value="">${t().me}</option>${speakers.map(s => `<option value="${s.id}">${esc(s.full_name)}</option>`).join('')}</select>` : `<input id="rn${p.id}" placeholder="${esc(t().reader)}">`}
      <button type="button" class="b-btn b-btn--rec ${recording ? 'on' : 'b-btn--terra'}" data-rec="${p.id}">${recording ? t().stop : t().rec}</button><span class="b-soft" id="st${p.id}"></span></div>` : ''}
  </div>`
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
  const tags = [...new Set(items.flatMap(p => (p.tags || '').split(/\s+/).filter(Boolean)))].sort()
  const info = Object.keys(t().f).filter(k => book.info?.[k]).map(k => `<dt>${t().f[k]}</dt><dd>${esc(book.info[k])}</dd>`).join('')
  $('main').innerHTML = `<button type="button" class="b-btn" data-info>${t().info}</button>
    ${showInfo ? `<dl class="b-info">${info}</dl>` : ''}
    <input class="b-search" id="q" type="search" placeholder="${esc(t().search)}" value="${esc(query)}">
    <div class="b-tags">${tags.map(x => `<button type="button" class="b-tag ${x === tag ? 'on' : ''}" data-tag="${esc(x)}">${esc(x)}</button>`).join('')}</div>
    <div id="list"></div>`
  $('q').addEventListener('input', e => { query = e.target.value; list() })
  list()
}

document.addEventListener('click', e => {
  const el = e.target.closest('[data-lang],[data-info],[data-tag],[data-rec]')
  if (!el) return
  if (el.dataset.lang) {
    lang = el.dataset.lang
    try { localStorage.setItem('lh_admin_lang', lang); if (lang !== 'ru') localStorage.setItem('lh_lang', lang) } catch (x) {}
    draw()
  } else if (el.hasAttribute('data-info')) { showInfo = !showInfo; draw() }
  else if (el.dataset.tag) { tag = tag === el.dataset.tag ? '' : el.dataset.tag; draw() }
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
    button.classList.remove('on'); button.classList.add('b-btn--terra'); button.textContent = t().rec
    const speaker = $('sp' + id)?.value || null
    const name = speaker ? speakers.find(s => s.id === speaker)?.full_name : ($('rn' + id)?.value.trim() || null)
    $('st' + id).textContent = t().up
    try {
      const key = book.language_id + '_proverb_' + id + '_' + Date.now()
      const fd = new FormData(); fd.append('file', new Blob(chunks, { type: 'audio/webm' }), key + '.webm'); fd.append('upload_preset', PRESET); fd.append('public_id', 'lughahai/proverbs/' + key)
      const j = await (await fetch(`https://api.cloudinary.com/v1_1/${CLOUD}/video/upload`, { method: 'POST', body: fd })).json()
      if (!j.secure_url) throw new Error('upload')
      const { data, error } = await supabase.from('proverb_audio').insert({ proverb_id: id, speaker_id: speaker, reader_name: name, audio_url: j.secure_url }).select().single()
      if (error) throw error
      ;(audio.get(id) || audio.set(id, []).get(id)).push(data)
      $('p' + id).outerHTML = card(items.find(x => x.id === id))
      $('st' + id).textContent = t().saved
    } catch (e) { console.warn(e); if ($('st' + id)) $('st' + id).textContent = t().fail }
  }
  rec.start()
  button.classList.add('on'); button.classList.remove('b-btn--terra'); button.textContent = t().stop
}

init()
