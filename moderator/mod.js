// Shared logic for the moderator area
import { supabase, getUser, getUserRoles } from '../js/supabase.js'
export { supabase }
import { sectionName } from '../contributor/culture-blocks.js'

export const RATE_PER_PHRASE = 70            // 7 000 TZS per 100 phrases, per checked speaker

export let lang = 'sw'
try { lang = localStorage.getItem('lh_lang') === 'en' ? 'en' : 'sw' } catch (e) {}

export function initLangSwitch(onChange) {
  const paint = () => {
    for (const l of ['sw', 'en']) document.getElementById('btn-' + l).classList.toggle('active', l === lang)
    document.documentElement.lang = lang
  }
  for (const l of ['sw', 'en']) document.getElementById('btn-' + l).onclick = () => {
    lang = l
    try { localStorage.setItem('lh_lang', l) } catch (e) {}
    paint(); onChange()
  }
  paint()
}

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]))

export async function fetchAll(build) {
  const out = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build().range(from, from + 999)
    if (error) throw error
    out.push(...data)
    if (data.length < 1000) return out
  }
}

// Who is here and which language. Returns null when the page must not be shown.
export async function session() {
  const user = await getUser()
  if (!user) { location.href = '../auth/login.html'; return null }
  const roles = await getUserRoles(user.id)
  const isAdmin = roles.some(r => r.role === 'admin' && r.language_id === '*')
  const mine = roles.filter(r => r.role === 'moderator').map(r => r.language_id)
  const all = (await (await fetch('../data/languages.json')).json()).languages
  const allowed = all.filter(l => isAdmin || mine.includes(l.id) || mine.includes('*'))
  if (!allowed.length) return { user, denied: true }
  const asked = new URLSearchParams(location.search).get('lang')
  const language = allowed.find(l => l.id === asked) || allowed.find(l => mine.includes(l.id)) || allowed[0]
  const canSave = mine.includes(language.id) || mine.includes('*')
  // helpees: people this user enters moderator work for. who: null = myself, else their speaker card id
  const { data: wards } = await supabase.from('speakers').select('id, full_name')
    .eq('assistant_user_id', user.id).contains('moderator_for', [language.id]).order('full_name')
  let was = null
  try { was = sessionStorage.getItem('lh_modfor_' + language.id) } catch (e) {}
  const helper = (wards || []).find(w => w.id === was) || null
  const picked = !wards?.length || was === 'self' || !!helper
  return { user, language, allowed, canSave, wards: wards || [], who: helper?.id || null, picked }
}

// "who is checking?" buttons, shown on top of every moderator page when there are helpees
export function whoPicker(S) {
  if (!S?.wards?.length) return ''
  const btn = (id, name) => `<button class="tab ${S.picked && (S.who || 'self') === id ? 'active' : ''}" data-who="${id}" data-wholang="${esc(S.language.id)}">${esc(name)}</button>`
  return `<div class="box box--hint"><b>${lang === 'sw' ? 'Unaingiza kwa niaba ya nani?' : 'Whose work are you entering?'}</b>
    <div class="tabs">${S.wards.map(w => btn(w.id, w.full_name)).join('')}${btn('self', lang === 'sw' ? 'Mimi mwenyewe' : 'Myself')}</div></div>`
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-wholang]')
  if (!b) return
  try { sessionStorage.setItem('lh_modfor_' + b.dataset.wholang, b.dataset.who) } catch (e) {}
  location.reload()
})

export async function loadTopics() {
  const index = await (await fetch('../data/index.json')).json()
  const list = Array.isArray(index) ? index : index.topics
  const loaded = await Promise.all(list.map(async entry => {
    try {
      const res = await fetch('../' + entry.path)
      if (!res.ok) return null
      const data = await res.json()
      const blocks = (data.blocks || [])
        .map(b => ({ ...b, phrases: (b.phrases || []).filter(p => !p.covered_by) }))
        .filter(b => b.phrases.length)
      return {
        id: entry.id,
        type: entry.role ? 'game' : data.type,
        role: entry.role || null,
        name: entry.name || data.name,
        blocks
      }
    } catch (e) { console.warn(entry.path, e); return null }
  }))
  return loaded.filter(Boolean)
}

// Everything speakers finished for one language, plus this moderator's marks.
export async function loadWork(languageId, userId, who = null) {
  const subs = await fetchAll(() => supabase.from('submissions')
    .select('id, topic_id, speaker_id').eq('language_id', languageId).order('id'))
  if (!subs.length) return { answers: [], marks: new Map() }
  const ids = subs.map(s => s.id)
  const byId = Object.fromEntries(subs.map(s => [s.id, s]))
  const responses = await fetchAll(() => supabase.from('phrase_responses')
    .select('id, submission_id, phrase_id, translation, audio_url, speaker_id, created_at')
    .in('submission_id', ids).eq('is_done', true).order('created_at').order('id'))
  const moderations = await fetchAll(() => {
    const q = supabase.from('moderations')
      .select('submission_id, phrase_id, target, verdict, error_note, correct_text, checked_value, finished, created_at')
      .in('submission_id', ids).eq('moderator_id', userId).eq('decided_by_admin', false)
    return (who ? q.eq('speaker_id', who) : q.is('speaker_id', null)).order('created_at').order('id')
  })

  const marks = new Map()                     // the latest mark wins
  for (const m of moderations) {
    if (!m.verdict) { marks.set(finKey(m.submission_id, m.phrase_id), m); continue }   // "done" / "reopened" marker
    for (const t of m.target === 'both' ? ['text', 'audio'] : [m.target]) {
      marks.set(markKey(m.submission_id, m.phrase_id, t), m)
    }
  }
  const order = []                            // stable "speaker 1, 2, 3" without names
  const answers = responses.map(r => {
    const s = byId[r.submission_id]
    const speaker = r.speaker_id || s.speaker_id || s.id
    if (!order.includes(speaker)) order.push(speaker)
    return { ...r, topic_id: s.topic_id, speaker, translation: (r.translation || '').trim() }
  }).filter(a => a.translation || a.audio_url)
  for (const a of answers) a.number = order.indexOf(a.speaker) + 1
  return { answers, marks }
}

export const finKey = (sub, phrase) => 'fin|' + sub + '|' + phrase
export const markKey = (sub, phrase, target) => sub + '|' + phrase + '|' + target

export const targetsOf = a => [a.translation && 'text', a.audio_url && 'audio'].filter(Boolean)

export const valueOf = (a, target) => target === 'text' ? a.translation : a.audio_url

// A mark counts only while the speaker has not changed what was checked.
export function liveMark(marks, a, target) {
  const m = marks.get(markKey(a.submission_id, a.phrase_id, target))
  if (!m || !m.verdict) return null
  if (m.checked_value != null && m.checked_value.trim() !== valueOf(a, target)) return null
  return m
}

export const isFinished = (marks, a) => marks.get(finKey(a.submission_id, a.phrase_id))?.finished === true

// "checked" (and paid) only when every part is marked AND the moderator pressed "Done"
export function answerState(marks, a) {
  const t = targetsOf(a)
  const n = t.filter(x => liveMark(marks, a, x)).length
  if (n === 0) return 'waiting'
  return n === t.length && isFinished(marks, a) ? 'checked' : 'started'
}
export const allMarked = (marks, a) => targetsOf(a).every(x => liveMark(marks, a, x))

export const money = n => n.toLocaleString('en-US') + ' TZS'

// ── When a topic is open for checking ────────────────────────────────
// Default: grammar and vocabulary after 3 speakers filled the whole topic, game after 1.
// The admin can open any topic earlier for one moderator (table moderator_open).
export const speakersNeeded = topic => topic.type === 'game' ? 1 : 3

export function completeSpeakers(topic, answers, lead) {
  const rows = (lead || []).slice().sort((a, b) => b.from_lesson - a.from_lesson)
  const leadFor = n => rows.find(x => x.from_lesson <= n)?.lead || 'anna'
  const need = topic.blocks
    .filter(b => !['anna', 'john'].includes(topic.role) || b.lesson == null || b.bound || leadFor(b.lesson) === topic.role)
    .flatMap(b => b.phrases.map(p => p.id))
  const have = new Map()
  for (const a of answers) {
    if (a.topic_id !== topic.id || !a.translation || !a.audio_url) continue
    if (!have.has(a.speaker)) have.set(a.speaker, new Set())
    have.get(a.speaker).add(a.phrase_id)
  }
  return need.length ? [...have.values()].filter(set => need.every(id => set.has(id))).length : 0
}

export async function guideLead(languageId) {
  const { data } = await supabase.rpc('get_guide_lead', { p_language: languageId })
  return data || []
}

// ids opened by hand for whoever is checking now (myself or a helpee)
export async function manualOpen(S) {
  const [{ data: rows }, own] = await Promise.all([
    supabase.from('moderator_open').select('topic_id, moderator_id, speaker_id').eq('language_id', S.language.id),
    S.who ? { data: [] } : supabase.from('speakers').select('id').eq('user_id', S.user.id)
  ])
  const cards = new Set((own.data || []).map(s => s.id))
  return new Set((rows || []).filter(r => S.who ? r.speaker_id === S.who : r.moderator_id === S.user.id || cards.has(r.speaker_id))
    .map(r => r.topic_id))
}

export async function referenceFilled(languageId, sectionId) {
  const { data } = await supabase.from('reference_fill').select('marks').eq('language_id', languageId).eq('section_id', sectionId)
  return !!data?.length && data.every(c => (c.marks || []).some(m => m === 'moderator' || m === 'ready'))
}

// ── Check lists beyond phrases ───────────────────────────────────────
// Each source below answers "what is waiting for this moderator" in one shape, so a new kind of
// material only needs one more entry here. A row: { id, name:{sw,en}, unit:{sw,en}, href|null,
// total, waiting, started, checked }. A row with no href has no check page yet.
async function referenceRows(languageId, S) {
  const sections = (await (await fetch('../data/reference/sections.json')).json()).sections
  const { data, error } = await supabase.from('reference_fill').select('section_id, marks').eq('language_id', languageId)
  if (error) throw error
  const opened = await manualOpen(S)
  let q = supabase.from('reference_checks').select('section_id').eq('language_id', languageId)
    .eq('moderator_id', S.user.id).eq('card_code', '*').eq('finished', true)
  q = S.who ? q.eq('speaker_id', S.who) : q.is('speaker_id', null)
  const done = new Set(((await q).data || []).map(r => r.section_id))
  return sections.map(s => {
    const cards = (data || []).filter(c => c.section_id === s.id)
    const filled = cards.length > 0 && cards.every(c => (c.marks || []).some(m => m === 'moderator' || m === 'ready'))
    const open = opened.has('ref:' + s.id) || filled
    const isDone = done.has(s.id)
    return { id: s.id, name: s.name, unit: { sw: 'kadi', en: 'cards' },
      href: open ? 'reference.html?lang=' + encodeURIComponent(languageId) + '&section=' + s.id : null, locked: !open,
      total: cards.length, waiting: open && !isDone ? cards.length : 0, started: 0, checked: isDone ? cards.length : 0, done: isDone }
  })
}

async function cultureRows(languageId, S) {
  const entries = await fetchAll(() => supabase.from('culture_entries').select('id, section, data').eq('language_id', languageId).neq('status', 'draft').order('id'))
  if (!entries.length) return []
  const reviews = await fetchAll(() => {
    const q = supabase.from('culture_reviews').select('entry_id, block').eq('moderator_id', S.user.id)
    return (S.who ? q.eq('speaker_id', S.who) : q.is('speaker_id', null)).order('id')
  })
  const mine = new Set(reviews.map(r => r.entry_id + '|' + r.block))
  const bySection = new Map()
  for (const e of entries) {
    if (!bySection.has(e.section)) bySection.set(e.section, { id: e.section, name: { sw: sectionName(e.section, 'sw'), en: sectionName(e.section, 'en') },
      unit: { sw: 'makala', en: 'articles' }, href: 'culture.html?lang=' + encodeURIComponent(languageId) + '&section=' + encodeURIComponent(e.section),
      total: 0, waiting: 0, started: 0, checked: 0 })
    const r = bySection.get(e.section)
    r.total++
    if (mine.has(e.id + '|overall')) r.checked++
    else if (reviews.some(x => x.entry_id === e.id)) r.started++
    else r.waiting++
  }
  return [...bySection.values()]
}

// Grammar questions: one row per topic that has a file in data/moderator-questions/
// Two groups: grammar questions that prepare the reference, and setup of the dictionary's grammar fields.
export const QUESTION_TOPICS = ['pronouns', 'sounds']
export const FIELD_SETUP_TOPICS = ['nouns', 'pronoun-features']
// Follow-up questions to one moderator, where an earlier answer differs from the speakers' phrases.
export const GESASE_TOPICS = ['gesase']
export const ALL_QUESTION_TOPICS = [...QUESTION_TOPICS, ...FIELD_SETUP_TOPICS, ...GESASE_TOPICS]

const questionRows = languageId => rowsFor(QUESTION_TOPICS, languageId)
const fieldSetupRows = languageId => rowsFor(FIELD_SETUP_TOPICS, languageId)

async function rowsFor(topics, languageId) {
  const user = await getUser()
  let who = null
  try { who = sessionStorage.getItem('lh_modfor_' + languageId) } catch (e) {}
  const base = supabase.from('moderator_answers')
    .select('topic_id, question_id, choice, finished').eq('language_id', languageId).eq('moderator_id', user.id)
  const { data, error } = await (who && who !== 'self' ? base.eq('speaker_id', who) : base.is('speaker_id', null))
  if (error) throw error
  const rows = []
  for (const id of topics) {
    const res = await fetch('../data/moderator-questions/' + id + '.json')
    if (!res.ok) continue
    const q = await res.json()
    const mine = (data || []).filter(a => a.topic_id === id)
    const answered = mine.filter(a => a.question_id !== '*' && a.finished).length
    const done = mine.some(a => a.question_id === '*' && a.finished)
    const total = q.questions.length
    rows.push({ id, name: q.name, unit: { sw: 'maswali', en: 'questions' },
      href: 'questions.html?lang=' + encodeURIComponent(languageId) + '&id=' + id,
      total, done, waiting: done ? 0 : total - answered, started: done ? 0 : answered, checked: done ? total : 0 })
  }
  return rows
}

// The dictionary has no data source yet: one closed card until there is one.
const dictionaryRows = async () => [{ id: 'dictionary', name: { sw: 'Kamusi', en: 'Dictionary' }, unit: { sw: 'maneno', en: 'words' },
  href: null, locked: true, total: 0, waiting: 0, started: 0, checked: 0 }]

// Proverbs from the books: recordings and word-by-word breakdowns waiting for my yes or no.
async function proverbRows(languageId, S) {
  const books = (await supabase.from('books').select('id').eq('language_id', languageId)).data || []
  if (!books.length) return []
  const count = async (table, only) => {
    let q = supabase.from(table).select('id, proverbs!inner(book_id)', { count: 'exact', head: true })
      .in('proverbs.book_id', books.map(b => b.id)).neq('user_id', S.user.id)
    if (only) q = q.eq('done', true)
    const { count: n, error } = await q
    if (error) throw error
    return n || 0
  }
  const total = await count('proverb_audio') + await count('proverb_gloss', true)
  const q = supabase.from('proverb_reviews').select('id', { count: 'exact', head: true }).eq('moderator_id', S.user.id)
  const checked = (await (S.who ? q.eq('speaker_id', S.who) : q.is('speaker_id', null))).count || 0
  return [{ id: 'proverbs', name: { sw: 'Vitabu: sauti na uchambuzi', en: 'Books: recordings and word-by-word' }, unit: { sw: 'vipande', en: 'items' },
    href: total ? 'proverbs.html?lang=' + encodeURIComponent(languageId) : null, locked: !total,
    total, waiting: Math.max(total - checked, 0), started: 0, checked: Math.min(checked, total) }]
}

// these questions are about Kikurya only
const gesaseRows = languageId => languageId === 'kikurya' ? rowsFor(GESASE_TOPICS, languageId) : []

export const EXTRA_GROUPS = [
  { key: 'gesase',     title: { sw: 'Maswali ya Gesase', en: 'Questions for Gesase', ru: 'Вопросы Гесасе' }, load: gesaseRows },
  { key: 'proverbs',   title: { sw: 'Vitabu', en: 'Books' }, load: proverbRows },
  { key: 'questions',  title: { sw: 'Maswali ya sarufi kwa kuandaa mwongozo', en: 'Grammar questions for preparing the reference', ru: 'Грамматические вопросы для подготовки справочника' }, load: questionRows },
  { key: 'fieldsetup', title: { sw: 'Mipangilio ya sehemu za sarufi za kamusi', en: 'Setting up the dictionary’s grammar fields', ru: 'Настройка грамматических полей словаря' }, load: fieldSetupRows },
  { key: 'reference',  title: { sw: 'Ukaguzi wa mwongozo uliokamilika', en: 'Checking the finished reference', ru: 'Проверка готового справочника' }, load: referenceRows },
  { key: 'dictionary', title: { sw: 'Kamusi', en: 'Dictionary' },                    load: dictionaryRows },
  { key: 'culture',    title: { sw: 'Utamaduni', en: 'Culture' },                    load: cultureRows }
]

export async function loadExtraGroups(languageId, S) {
  return Promise.all(EXTRA_GROUPS.map(async g => {
    try { return { key: g.key, title: g.title, rows: await g.load(languageId, S) } }
    catch (e) { console.warn(g.key, e); return { key: g.key, title: g.title, rows: [], failed: true } }
  }))
}
