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
        proverb: { book_id: bookId, chapter, num, text_local: text, tr_en: cell(r[2]), expl_en: cell(r[3]), tr_sw: cell(r[4]), page: cell(r[6]), picture: cell(r[12]) },
        admin: { tr_ru: cell(r[5]), tags: cell(r[7]), check_note: cell(r[13]), use_note: cell(r[14]), question: cell(r[15]) }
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

// The simple template for any other book: one tab, one entry per row.
export const TEMPLATE = ['chapter', 'text', 'translation_sw', 'translation_en', 'explanation_sw', 'explanation_en', 'page']
export const isSimple = values => TEMPLATE.slice(0, 2).every((h, i) => String(values[0]?.[i] ?? '').trim().toLowerCase() === h)

export function parseSimple(values, bookId) {
  const last = new Map(), rows = []
  for (const r of values.slice(1)) {
    const text = cell(r[1])
    if (!text) continue
    const chapter = Number(r[0]) || 1, num = (last.get(chapter) || 0) + 1
    last.set(chapter, num)
    rows.push({ proverb: { book_id: bookId, chapter, num, text_local: text, tr_sw: cell(r[2]), tr_en: cell(r[3]), expl_sw: cell(r[4]), expl_en: cell(r[5]), page: cell(r[6]) }, admin: {} })
  }
  return rows
}
