// What each person has earned: the same rules for Malipo and Uhasibu.
import { SPEAKER_PER_PHRASE, isPayable } from './speaker-pay.js'
export const CHECK_PER_PHRASE = 70      // moderator, checking one phrase

// returns { people: Map(speakerId -> card), groups: [{ who, kind, lang, topic, items: Map, at }] }
// qfiles: topicId -> moderator question file
export function computeWork({ spk, subs, resp, ans, mods, qfiles }) {
  const people = new Map(spk.map(s => [s.id, { ...s, lines: [] }]))
  const byUser = new Map(spk.filter(s => s.user_id).map(s => [s.user_id, s.id]))
  const subById = new Map(subs.map(s => [s.id, s]))
  const groups = new Map()
  const add = (who, key, info, item, at) => {
    if (!people.has(who)) return
    const k = who + '|' + key
    if (!groups.has(k)) groups.set(k, { who, ...info, items: new Map(), at: '' })
    const g = groups.get(k)
    g.items.set(item[0], item[1])
    if (at && at > g.at) g.at = at
  }
  const seen = new Set()                       // the same recording copied to another topic is paid once
  ;[...resp].sort((a, b) => a.updated_at.localeCompare(b.updated_at)).forEach(r => {
    const s = subById.get(r.submission_id)
    if (!s || !isPayable(r)) return
    const who = s.speaker_id || byUser.get(s.user_id)
    if (seen.has(who + r.audio_url)) return
    seen.add(who + r.audio_url)
    add(who, `p|${s.language_id}|${s.topic_id}`, { kind:'phrases', lang: s.language_id, topic: s.topic_id }, [r.audio_url, SPEAKER_PER_PHRASE], r.updated_at)
  })
  ans.forEach(a => {
    if (a.question_id === '*' || !a.finished || a.choice === 'unsure') return
    const q = (qfiles[a.topic_id]?.questions || []).find(x => x.id === a.question_id)
    if (!q) return
    add(a.speaker_id || byUser.get(a.moderator_id), `q|${a.language_id}|${a.topic_id}`, { kind:'questions', lang: a.language_id, topic: a.topic_id }, [a.question_id, q.pay_tzs || 0], a.updated_at)
  })
  // a check is paid once, and only if the latest "done / reopened" marker says done
  const done = new Map()
  mods.filter(m => !m.decided_by_admin && m.finished !== null)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .forEach(m => done.set([m.speaker_id || byUser.get(m.moderator_id), m.submission_id, m.phrase_id].join('|'), m))
  done.forEach(m => {
    const s = subById.get(m.submission_id)
    if (s && m.finished) add(m.speaker_id || byUser.get(m.moderator_id), `c|${s.language_id}|${s.topic_id}`, { kind:'checks', lang: s.language_id, topic: s.topic_id }, [s.id + m.phrase_id, CHECK_PER_PHRASE], m.created_at)
  })
  return { people, groups: [...groups.values()] }
}
