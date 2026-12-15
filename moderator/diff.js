// Highlights where one speaker's spelling differs from the others.
const esc = s => s.replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]))

// split into letters, each keeping its accent / stress marks
function units(text) {
  const out = []
  for (const ch of text.normalize('NFD')) {
    if (/\p{M}/u.test(ch) && out.length) { out[out.length - 1].marks += ch; out[out.length - 1].raw += ch }
    else out.push({ raw: ch, base: ch.toLowerCase().replace(/[’‘ʼ`]/, "'"), marks: '' })
  }
  return out
}
const ignored = u => /[.,!?;:"«»“”()…]/.test(u.base)

// longest common subsequence: which letters of a are found in b
function match(a, b) {
  const n = a.length, m = b.length
  const L = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
    L[i][j] = a[i].base === b[j].base ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1])
  const found = new Map()
  for (let i = 0, j = 0; i < n && j < m;) {
    if (a[i].base === b[j].base) { found.set(a[i], b[j]); i++; j++ }
    else if (L[i + 1][j] >= L[i][j + 1]) i++
    else j++
  }
  return found
}

export function diffHtml(text, others) {
  const mine = units(text)
  if (!others.length) return esc(text)
  const letters = mine.filter(u => !ignored(u))
  const results = others.map(o => match(letters, units(o).filter(u => !ignored(u))))
  let html = '', open = ''
  for (const u of mine) {
    let cls = ''
    if (!ignored(u)) {
      if (results.some(r => !r.has(u))) cls = 'diff'
      else if (results.some(r => r.get(u).marks !== u.marks)) cls = 'tone'
    }
    if (cls !== open) { html += (open ? '</span>' : '') + (cls ? `<span class="${cls}">` : ''); open = cls }
    html += esc(u.raw)
  }
  return (html + (open ? '</span>' : '')).normalize('NFC')
}
