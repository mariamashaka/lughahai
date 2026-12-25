// What the signed-in person has earned and been paid: the same rules as the admin payments page.
import { supabase, getUser } from './supabase.js'
import { computeWork } from './pay-work.js'
import { UNPAID_SPEAKERS, markGloss } from './speaker-pay.js'

// returns null when nobody is signed in
export async function loadMyPay() {
  const user = await getUser()
  if (!user) return null
  const must = ({ data, error }) => { if (error) throw error; return data }
  const all = async make => {
    const out = []
    for (let from = 0; ; from += 1000) {
      const part = must(await make().order('id').range(from, from + 999))
      out.push(...part)
      if (part.length < 1000) return out
    }
  }
  const card = must(await supabase.from('speakers').select('id').eq('user_id', user.id).limit(1))[0]?.id || null
  const who = card || 'self'
  const subCols = 'id, user_id, language_id, topic_id, speaker_id'
  const own = card ? `speaker_id.eq.${card},and(user_id.eq.${user.id},speaker_id.is.null)` : `and(user_id.eq.${user.id},speaker_id.is.null)`
  const subs = await all(() => supabase.from('submissions').select(subCols).or(own))
  const ids = subs.map(s => s.id)
  let resp = []
  if (ids.length) {
    resp = await all(() => supabase.from('phrase_responses').select('id, submission_id, phrase_id, translation, audio_url, created_at, updated_at').in('submission_id', ids))
    markGloss(resp, await all(() => supabase.from('phrase_gloss').select('id, submission_id, phrase_id, done').in('submission_id', ids)))
  }
  // the same person may also answer moderator questions or check phrases
  const mine = card ? `speaker_id.eq.${card},moderator_id.eq.${user.id}` : `moderator_id.eq.${user.id}`
  const ans = must(await supabase.from('moderator_answers').select('moderator_id, speaker_id, language_id, topic_id, question_id, choice, finished, updated_at').or(mine))
  const mods = must(await supabase.from('moderations').select('submission_id, moderator_id, speaker_id, phrase_id, finished, decided_by_admin, created_at').or(mine))
  const checked = mods.length ? must(await supabase.from('submissions').select(subCols).in('id', [...new Set(mods.map(m => m.submission_id))])) : []
  const qfiles = {}
  await Promise.all([...new Set(ans.map(a => a.topic_id))].map(async id => {
    qfiles[id] = await fetch(new URL(`../data/moderator-questions/${id}.json`, import.meta.url)).then(r => r.json()).catch(() => ({}))
  }))
  // everything found above belongs to this person
  const subById = new Map([...checked, ...subs.map(s => ({ ...s, speaker_id: who }))].map(s => [s.id, s]))
  const { groups } = computeWork({ spk: [{ id: who, user_id: user.id }], subs: [...subById.values()], resp,
    ans: ans.map(a => ({ ...a, speaker_id: who })), mods: mods.map(m => ({ ...m, speaker_id: who })), qfiles })
  const earned = groups.reduce((n, g) => n + [...g.items.values()].reduce((a, b) => a + b, 0), 0)
  const pays = card ? must(await supabase.from('payments').select('amount_tzs, extra_tzs').eq('speaker_id', card)) : []
  return { earned, paid: pays.reduce((n, p) => n + p.amount_tzs, 0), extra: pays.reduce((n, p) => n + (p.extra_tzs || 0), 0),
    free: !!card && UNPAID_SPEAKERS.includes(card) }
}
