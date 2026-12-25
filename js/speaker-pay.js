// How native speakers are paid for recording: one place for the admin page and the recording page.
export const SPEAKER_PER_PHRASE = 100                                   // TZS, exact, no rounding
export const UNPAID_SPEAKERS = ['a9683ec7-5361-4729-9cee-4137807e587f'] // Chacha records without pay
// A phrase counts when it has both the text and the voice. A copy of the same recording counts once.
export const isPayable = r => !!((r.translation || '').trim() && r.audio_url)
export const payableCount = rows => new Set(rows.filter(isPayable).map(r => r.audio_url)).size
