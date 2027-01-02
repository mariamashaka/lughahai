// Turns a culture article into the blocks a moderator says yes or no to, and lists its phrases for word-by-word.
import { T, KINDS } from './culture-schema.js'
import { greetingArticle, namesArticle } from './culture-article.js'

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]))
const has = v => Array.isArray(v) ? v.some(has) : v && typeof v === 'object' ? Object.values(v).some(has) : !!String(v ?? '').trim()
const link = u => /^https:\/\//.test(u || '') ? u : ''
const SKIP = ['knowledge']
const WORDS = {
  sw: { video:'Video (YouTube)', photo:'Picha', sound:'Sauti', ing:'Viungo', steps:'Hatua', tools:'Vyombo', min:'dakika', other:'Maelezo mengine' },
  en: { video:'Video (YouTube)', photo:'Photo', sound:'Recording', ing:'Ingredients', steps:'Steps', tools:'Tools', min:'min', other:'Additional note' }
}

const text = s => `<div class="cb-text">${esc(s)}</div>`
const row = (label, html) => `<div class="cb-row">${label ? `<div class="cb-label">${esc(label)}</div>` : ''}${html}</div>`
const sound = u => link(u) ? `<audio controls preload="none" src="${esc(u)}" style="max-width:100%"></audio>` : ''
const media = (d, lang) => (link(d.photo_url) ? `<img src="${esc(d.photo_url)}" alt="${WORDS[lang].photo}" class="cb-photo">` : '') +
  (link(d.video_url) ? `<a href="${esc(d.video_url)}" target="_blank" rel="noopener">${WORDS[lang].video}</a>` : '')

function fieldRows(f, d, lang) {
  const t = k => T[lang][k] ?? k, label = f.l ? t(f.l) : ''
  if (f.showIf && !f.showIf(d)) return ''
  if (f.type === 'media') return media(d, lang)
  const v = d[f.k]
  if (SKIP.includes(f.k) || !has(v)) return ''
  if (f.type === 'audio') return row(label || WORDS[lang].sound, sound(v))
  if (f.type === 'select') { const o = f.opts.find(o => o[0] === v); return row(label, text(o ? t(o[1]) : v)) }
  if (f.type === 'list') return row(label, v.filter(has).map(r => `<div class="cb-item">${listRow(f, r, lang)}</div>`).join(''))
  return row(label, text(v))
}
const listRow = (f, r, lang) => f.cols.filter(c => has(r[c.k])).map(c => {
  const o = c.opts?.find(o => o[0] === r[c.k])
  return `<div><span class="cb-label">${esc(T[lang][c.l] ?? c.l)}:</span> ${esc(o ? (T[lang][o[1]] ?? o[1]) : r[c.k])}</div>`
}).join('')

function foodBlocks(d, lang) {
  const t = k => T[lang][k] ?? k, w = WORDS[lang]
  const f = (label, v) => has(v) ? row(label, text(v)) : ''
  return [
    ['title', t('s1'), f('', d.title_local) + f('Kiswahili', d.title_sw) + sound(d.audio_url)],
    ['history', t('s2'), f(t('f_history'), d.history) + f(t('f_occasion'), d.occasion)],
    ['ingredients', w.ing, f(t('f_servings'), d.servings) + (d.ingredients || []).filter(g => has(g.sw) || has(g.local)).map(g =>
      `<div class="cb-item">${esc([g.sw, g.local].filter(Boolean).join(' / '))} — ${esc(g.qty)} ${esc(g.unit)}${g.sub ? ` <span class="cb-label">(${esc(g.sub)})</span>` : ''}</div>`).join('') + f(w.tools, d.tools)],
    ['steps', w.steps, (d.steps || []).filter(s => has(s.text)).map((s, i) =>
      `<div class="cb-item"><b>${i + 1}.</b> ${esc(s.text)} <span class="cb-label">${esc([s.minutes && s.minutes + ' ' + w.min, s.heat, s.sign].filter(Boolean).join(' · '))}</span></div>`).join('')],
    ['serving', t('s5'), f('', d.serving)],
    ['media', t('s6'), media(d, lang)]
  ]
}

// [{ id, title, html }] — only what was actually filled in
export function blocksOf(entry, lang) {
  const d = entry.data || {}, t = k => T[lang][k] ?? k
  let out = []
  if (d.kind === 'game_note') out = (d.sections || []).map((x, i) => ['sections.' + i, x.label[lang] || x.label.sw, text(x.text[lang] || x.text.sw)])   // справка из игры: каждая часть отдельно
  else if (!d.kind) out = foodBlocks(d, lang)
  else if (d.kind === 'greetings') {
    // the moderator checks exactly the text that the game shows, one paragraph at a time
    const a = greetingArticle(d, d.first_names, entry.language_id)
    out = (a?.sections || []).map(x => [x.id, x.label[lang], text(x.text[lang])])
  } else if (d.kind === 'custom' || d.kind === 'name') {
    const a = namesArticle(d.kind === 'custom' ? d : null, d.kind === 'name' ? [d] : [], entry.language_id)
    out = (a?.sections || []).map(x => [x.id, x.label[lang], text(x.text[lang]) + (x.audio ? sound(x.audio) : '')])
  } else {
    const cards = (KINDS[d.kind]?.cards || []).filter(c => c.fields.some(f => fieldRows(f, d, lang)))
    // a short article has one card: then each of its fields is judged on its own
    out = cards.length <= 1
      ? (cards[0]?.fields || []).map(f => [f.k || f.type, f.l ? t(f.l) : f.type === 'audio' ? WORDS[lang].sound : WORDS[lang].photo, fieldRows(f, d, lang)])
      : cards.map(c => [c.n, T[lang][c.n] || t(c.fields.find(f => f.l)?.l || KINDS[d.kind].label), c.fields.map(f => fieldRows(f, d, lang)).join('')])
  }
  out.push(['extra', WORDS[lang].other, has(d.extra) ? text(d.extra) : ''])
  return out.filter(b => b[2]).map(([id, title, html]) => ({ id, title, html }))
}

export const kindName = (entry, lang) => entry.data?.kind === 'game_note' ? (lang === 'sw' ? 'Maelezo ya mchezo' : 'Game note') : entry.data?.kind ? (T[lang][KINDS[entry.data.kind]?.label] || entry.data.kind) : ''
export const sectionName = (section, lang) => T[lang]['sec_' + section] || section

// phrases in the tribal language that get a word-by-word breakdown: proverbs, sayings, greetings
export function phrasesOf(entry) {
  const d = entry.data || {}
  const list = ['proverb', 'idiom', 'riddle', 'blessing', 'taboo'].includes(d.kind) ? [d.name_local]
    : d.kind === 'greetings' ? [d.mother, d.father, d.grandma, d.grandpa, ...(d.items || []).flatMap(r => [r.greet, r.reply])] : []
  return [...new Set(list.map(s => String(s || '').trim()).filter(Boolean))]
}

export const wordsHtml = units => `<div class="cb-words">${(units || []).map(u => `<div class="cb-word"><b>${esc(u.k)}</b><span>${esc(u.sw)}</span><span class="cb-label">${esc(u.en)}</span>${u.note_sw || u.note_en ? `<span class="cb-label">(${esc([u.note_sw, u.note_en].filter(Boolean).join(' / '))})</span>` : ''}</div>`).join('')}</div>`

// Where an article stands with the moderators. A moderator has checked it once the overall verdict is sent.
export const reviewerOf = r => r.speaker_id || r.moderator_id
export function reviewState(entry, reviews) {
  if (entry.status !== 'submitted' && entry.status !== 'in_review') return entry.status
  const own = reviews.filter(r => r.entry_id === entry.id)
  const sent = own.filter(r => r.block === 'overall')
  const checked = new Set(sent.map(reviewerOf)).size
  if (checked < 2) return checked ? 'one' : 'none'
  return sent.every(r => r.verdict === 'ok') && own.every(r => r.block === 'overall') ? 'agreed' : 'remarks'
}
