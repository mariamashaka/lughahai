// How native speakers are paid for recording: one place for the admin page and the recording page.
export const SPEAKER_PER_PHRASE = 100                                   // TZS, exact, no rounding
export const UNPAID_SPEAKERS = [                                        // no money is owed
  'a9683ec7-5361-4729-9cee-4137807e587f',   // Chacha records without pay
  '557b86e0-d061-4c47-9380-59a102921801'    // Rahma: her sewing training was paid for instead
]
// A phrase counts when it has the text and the voice, and, if it has two words or more, the word-by-word breakdown.
// The breakdown rule applies to phrases first saved from GLOSS_FROM on; earlier work counts as before.
// A copy of the same recording counts once.
export const GLOSS_FROM = Date.parse('2026-12-26T00:00:00+03:00')
export const needsGloss = text => (text || '').split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length > 1
export const isPayable = r => !!((r.translation || '').trim() && r.audio_url &&
  (!needsGloss(r.translation) || Date.parse(r.created_at) < GLOSS_FROM || r.gloss_done))
// rows of phrase_responses get gloss_done from rows of phrase_gloss (submission_id, phrase_id, done)
export function markGloss(resp, gloss) {
  const done = new Set(gloss.filter(g => g.done).map(g => g.submission_id + '|' + g.phrase_id))
  resp.forEach(r => { r.gloss_done = done.has(r.submission_id + '|' + r.phrase_id) })
  return resp
}
export const payableCount = rows => new Set(rows.filter(isPayable).map(r => r.audio_url)).size
