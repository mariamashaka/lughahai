// Reads a book spreadsheet: one tab per chapter ("Глава 7"), columns A–P as in the proverb sheet.
const cell = v => { const s = String(v ?? '').trim(); return s || null }

export function parseBook(tabs, bookId) {
  const rows = []
  for (const [name, values] of tabs) {
    const chapter = Number((name.match(/(\d+)\s*$/) || [])[1])
    if (!chapter) continue
    for (const r of values.slice(1)) {
      const num = Number(r[0]), text = cell(r[1])
      if (!num || !text) continue
      rows.push({
        proverb: { book_id: bookId, chapter, num, text_local: text, tr_en: cell(r[2]), expl_en: cell(r[3]), tr_sw: cell(r[4]), page: cell(r[6]), tags: cell(r[7]), interlinear_en: cell(r[8]), interlinear_sw: cell(r[9]), picture: cell(r[12]) },
        admin: { tr_ru: cell(r[5]), check_note: cell(r[13]), use_note: cell(r[14]), question: cell(r[15]) }
      })
    }
  }
  return rows
}

// What needs attention: something to record in the village, to ask a speaker, or to check.
export function flagsFor(a) {
  const out = new Map()
  const village = s => /МОГАБИРИ/i.test(s || '')
  if (a.question) out.set(village(a.question) ? 'record' : 'ask', a.question)
  if (a.use_note && village(a.use_note) && !out.has('record')) out.set('record', a.use_note)
  if (a.check_note) out.set('check', a.check_note)
  return [...out].map(([kind, note]) => ({ kind, note }))
}
