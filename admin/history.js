// History: what a text was before somebody changed or deleted it, next to what it is now.
import { start, supabase, esc, lang } from '../js/admin-live.js'
import { fetchAll, loadTopics } from '../moderator/mod.js'

const T = {
  sw: { title:'Historia', empty:'Hakuna mabadiliko bado.', search:'Tafuta…', all:'Zote', was:'Ilikuwa', now:'Sasa', gone:'Imefutwa', same:'Imerudishwa kama ilivyokuwa', more:'Onyesha zaidi', only:'Historia ya makala moja', showAll:'Onyesha zote', hint:'Jina ni la aliyebadilisha. Inaanza tarehe 28 Desemba 2026.', g_phrase:'Sarufi na mchezo', g_culture:'Utamaduni', g_book:'Vitabu', g_mod:'Wasimamizi' },
  en: { title:'History', empty:'No changes yet.', search:'Search…', all:'All', was:'Was', now:'Now', gone:'Deleted', same:'Put back as it was', more:'Show more', only:'History of one article', showAll:'Show everything', hint:'The name is of the person who made the change. It starts on 28 December 2026.', g_phrase:'Grammar and game', g_culture:'Culture', g_book:'Books', g_mod:'Moderators' },
  ru: { title:'История', empty:'Изменений пока нет.', search:'Искать…', all:'Всё', was:'Было', now:'Сейчас', gone:'Удалено', same:'Вернули как было', more:'Показать ещё', only:'История одной статьи', showAll:'Показать всё', hint:'Имя — того, кто изменил. История ведётся с 28 декабря 2026.', g_phrase:'Грамматика и игра', g_culture:'Культура', g_book:'Книги', g_mod:'Модераторы' }
}
const GROUP = { phrase_responses:'phrase', phrase_gloss:'phrase', culture_entries:'culture', culture_gloss:'culture', proverbs:'book', proverb_admin:'book', proverb_gloss:'book', proverb_audio:'book',
  culture_reviews:'mod', proverb_reviews:'mod', moderations:'mod', moderator_answers:'mod', moderator_notes:'mod', reference_checks:'mod', reference_fill:'mod', reference_notes:'mod' }
const SKIP = new Set(['id', 'user_id', 'created_at', 'updated_at', 'created_by', 'moderator_id', 'speaker_id', 'submission_id', 'entry_id', 'proverb_id', 'language_id', 'book_id', 'phrase_id', 'topic_id', 'question_id', 'section_id', 'card_code', 'response_id'])
const LABEL = {
  sw: { translation:'tafsiri', audio_url:'sauti', units:'neno kwa neno', title:'jina', status:'hali', verdict:'uamuzi', note:'maelezo', text_local:'kwa lugha', correct_text:'sahihisho' },
  en: { translation:'translation', audio_url:'recording', units:'word by word', title:'title', status:'status', verdict:'verdict', note:'note', text_local:'original', correct_text:'correction' },
  ru: { name_local:'текст на языке', extra:'добавка носителя', block:'часть статьи', data:'содержание', translation:'перевод', audio_url:'запись', units:'разбор по словам', title:'название', status:'статус', verdict:'оценка', note:'заметка', text_local:'текст на языке', correct_text:'исправление', variant_text:'вариант', review_note:'пояснение админа', tr_sw:'перевод на суахили', tr_en:'перевод на английский', tr_ru:'перевод на русский', expl_en:'объяснение (англ.)', expl_sw:'объяснение (суахили)', expl_ru:'объяснение (рус.)', done:'готово', finished:'закончено', tags:'хэштеги' }
}
const keyOf = (table, r) => String(r.id ?? r.proverb_id ?? [r.language_id, r.section_id, r.card_code].join('|'))
const only = new URLSearchParams(location.search).get('entry')
let group = 'all', query = '', shown = 50

async function load() {
  const history = await fetchAll(() => supabase.from('content_history').select('*').order('id', { ascending: false }))
  // what each changed row looks like today
  const current = new Map()
  for (const table of new Set(history.map(h => h.table_name))) {
    const order = table === 'proverb_admin' ? 'proverb_id' : table === 'reference_fill' ? 'card_code' : 'id'
    const wanted = new Set(history.filter(h => h.table_name === table).map(h => h.row_key))
    const rows = await fetchAll(() => supabase.from(table).select('*').order(order))
    rows.forEach(r => { const k = keyOf(table, r); if (wanted.has(k)) current.set(table + k, r) })
  }
  const all = (t, c) => fetchAll(() => supabase.from(t).select(c).order('id'))
  const [subs, entries, proverbs, books, speakers, profiles, topics, languages] = await Promise.all([
    all('submissions', 'id, language_id'), all('culture_entries', 'id, language_id, title'), all('proverbs', 'id, book_id, text_local'),
    all('books', 'id, language_id, title'), all('speakers', 'id, full_name'), all('profiles', 'id, full_name'), loadTopics(),
    fetch('../data/languages.json').then(r => r.json())
  ])
  const by = list => new Map(list.map(x => [x.id, x]))
  return { history, current, sub: by(subs), entry: by(entries), proverb: by(proverbs), book: by(books), who: by([...profiles, ...speakers]),
    phrase: by(topics.flatMap(t => t.blocks.flatMap(b => b.phrases))), language: new Map(languages.languages.map(l => [l.id, l.name])) }
}

// which language and which phrase, proverb or article a row belongs to
function context(d, w) {
  const entry = d.entry.get(w.entry_id || (w.section && w.data ? w.id : null))
  const proverb = d.proverb.get(w.proverb_id || (w.text_local ? w.id : null))
  const phrase = d.phrase.get(w.phrase_id)
  const lid = w.language_id || entry?.language_id || d.sub.get(w.submission_id)?.language_id || d.book.get(proverb?.book_id)?.language_id
  const about = entry?.title || proverb?.text_local || phrase?.sw || phrase?.text_sw || phrase?.en || w.title || w.phrase_id || w.card_code || ''
  return { language: d.language.get(lid) || lid || '', about, entryId: entry?.id }
}

const show = v => {
  if (v === null || v === undefined || v === '') return '—'
  if (Array.isArray(v) && v.every(u => u && typeof u === 'object' && 'k' in u)) return v.map(u => `${u.k} = ${[u.sw, u.en].filter(Boolean).join(' / ')}`).join('; ')
  return typeof v === 'object' ? JSON.stringify(v) : String(v)
}
const value = v => /^https:\/\/\S+\.(webm|mp3|m4a|ogg|wav)$/i.test(v || '') ? `<audio controls preload="none" src="${esc(v)}" style="max-width:100%;height:36px"></audio>` : esc(show(v))
// data is compared field by field
const flat = r => { const out = { ...r }; if (out.data && typeof out.data === 'object') { Object.assign(out, out.data); delete out.data } return out }

function diff(d, h) {
  const t = T[lang], was = flat(h.was), row = d.current.get(h.table_name + h.row_key), now = row ? flat(row) : null
  const keys = [...new Set([...Object.keys(was), ...Object.keys(now || {})])].filter(k => !SKIP.has(k) &&
    (now ? JSON.stringify(was[k] ?? null) !== JSON.stringify(now[k] ?? null) : was[k] !== null && was[k] !== '' && was[k] !== false))
  const lines = keys.map(k => `<div class="cb-item"><span class="cb-label">${esc(LABEL[lang][k] || k)}</span><br>${t.was}: <b>${value(was[k])}</b>${now ? `<br>${t.now}: ${value(now[k])}` : ''}</div>`).join('')
  return (now ? '' : `<p style="color:#922b21">${t.gone}</p>`) + (lines || `<p class="live-soft">${t.same}</p>`)
}

start('history', load, (d, app) => {
  const t = T[lang]
  document.getElementById('title').textContent = t.title
  const items = d.history.map(h => ({ h, c: context(d, h.was) }))
    .filter(x => (group === 'all' || GROUP[x.h.table_name] === group) && (!only || x.c.entryId === only))
  app.innerHTML = `<p class="live-soft">${t.hint}</p>
    ${only ? `<p><b>${t.only}</b> · <a href="history.html">${t.showAll}</a></p>` : ''}
    <p>${['all', 'phrase', 'culture', 'book', 'mod'].map(g => `<button type="button" class="btn btn--sm ${g === group ? 'btn--primary' : 'btn--secondary'}" data-g="${g}" style="margin:0 6px 6px 0">${g === 'all' ? t.all : t['g_' + g]}</button>`).join('')}</p>
    <input id="q" type="search" placeholder="${t.search}" value="${esc(query)}" style="width:100%;max-width:420px;padding:8px">
    <div id="list"></div>`
  const list = () => {
    const q = query.toLowerCase()
    const found = items.filter(x => !q || (x.c.language + ' ' + x.c.about + ' ' + JSON.stringify(x.h.was)).toLowerCase().includes(q))
    document.getElementById('list').innerHTML = (found.slice(0, shown).map(({ h, c }) => `<div class="live-box" style="margin-top:var(--space-md)">
      <p><b>${esc(c.about)}</b><br><span class="live-soft">${esc([c.language, t['g_' + GROUP[h.table_name]], new Date(h.changed_at).toLocaleString('en-GB'), d.who.get(h.changed_by)?.full_name || '—'].filter(Boolean).join(' · '))}</span></p>
      ${diff(d, h)}</div>`).join('') || `<div class="live-empty">${t.empty}</div>`) +
      (found.length > shown ? `<p><button type="button" class="btn btn--secondary" id="more">${t.more}</button></p>` : '')
    const more = document.getElementById('more')
    if (more) more.onclick = () => { shown += 50; list() }
  }
  app.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { group = b.dataset.g; shown = 50; app.reload() })
  document.getElementById('q').oninput = e => { query = e.target.value; shown = 50; list() }
  list()
})
