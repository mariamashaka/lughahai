// Shared logic for the moderator area
import { supabase, getUser, getUserRoles } from '../js/supabase.js'
export { supabase }

export const RATE_PER_PHRASE = 70            // 7 000 TZS per 100 phrases, per checked speaker

export let lang = 'sw'
try { lang = localStorage.getItem('lh_lang') === 'en' ? 'en' : 'sw' } catch (e) {}

export function initLangSwitch(onChange) {
  const paint = () => {
    for (const l of ['sw', 'en']) document.getElementById('btn-' + l).classList.toggle('active', l === lang)
    document.documentElement.lang = lang
    const me = document.getElementById('nav-profile')
    if (me) me.textContent = lang === 'sw' ? '👤 Wasifu' : '👤 Profile'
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
  return { user, language, allowed, canSave }
}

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
        name: entry.name || data.name,
        blocks
      }
    } catch (e) { console.warn(entry.path, e); return null }
  }))
  return loaded.filter(Boolean)
}

// Everything speakers finished for one language, plus this moderator's marks.
export async function loadWork(languageId, userId) {
  const subs = await fetchAll(() => supabase.from('submissions')
    .select('id, topic_id, speaker_id').eq('language_id', languageId).order('id'))
  if (!subs.length) return { answers: [], marks: new Map() }
  const ids = subs.map(s => s.id)
  const byId = Object.fromEntries(subs.map(s => [s.id, s]))
  const responses = await fetchAll(() => supabase.from('phrase_responses')
    .select('id, submission_id, phrase_id, translation, audio_url, speaker_id, created_at')
    .in('submission_id', ids).eq('is_done', true).order('created_at').order('id'))
  const moderations = await fetchAll(() => supabase.from('moderations')
    .select('submission_id, phrase_id, target, verdict, error_note, correct_text, checked_value, finished, created_at')
    .in('submission_id', ids).eq('moderator_id', userId).eq('decided_by_admin', false)
    .order('created_at').order('id'))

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
