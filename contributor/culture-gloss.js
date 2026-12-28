// Word by word under each tribal-language phrase of an article, filled in by its author.
import { supabase } from '../js/supabase.js'
import { esc, phrasesOf, wordsHtml } from './culture-blocks.js'

const T = {
  sw: { title:'Neno kwa neno', hint:'Andika maana chini ya kila neno. Maneno mawili yanayomaanisha kitu kimoja yaunganishe (⤵).', save_first:'Hifadhi kwanza, kisha utaweza kuchambua maneno.', split:'Chambua neno kwa neno', word:'Neno', sw:'Kiswahili', en:'English', note:'Maelezo (si lazima)', add:'+ Neno', again:'Gawanya upya', confirm:'Imekamilika', edit:'Sahihisha', need:'Kila neno linahitaji maana.', err:'Haikuhifadhiwa. Jaribu tena.' },
  en: { title:'Word by word', hint:'Write the meaning under each word. Join words that mean one thing together (⤵).', save_first:'Save first, then you can split the words.', split:'Split word by word', word:'Word', sw:'Kiswahili', en:'English', note:'Note (optional)', add:'+ Word', again:'Split again', confirm:'Done', edit:'Edit', need:'Every word needs a meaning.', err:'Not saved. Try again.' }
}
const PUNCT = /^[\s.,!?;:"“”«»()\[\]…\-]+|[\s.,!?;:"“”«»()\[\]…\-]+$/g
const words = s => s.split(/\s+/).map(w => w.replace(PUNCT, '')).filter(Boolean)
const blank = k => ({ k, sw:'', en:'', note_sw:'' })
const ready = u => u.length > 0 && u.every(x => x.k.trim() && (x.sw.trim() || x.en.trim()))

const cache = new Map()     // entry id -> Map(phrase -> row)
let box, entry, lang, saving = Promise.resolve()

export async function mountGloss(el, e, l) {
  if (!el) return
  box = el; entry = e; lang = l
  const list = phrasesOf(e)
  if (!list.length) return void (box.innerHTML = '')
  if (!e.id) return void (box.innerHTML = `<div class="c-card c-card--gold"><div class="c-card__title">${T[l].title}</div><div class="c-card__hint">${T[l].save_first}</div></div>`)
  if (!cache.has(e.id)) {
    const { data, error } = await supabase.from('culture_gloss').select('id, src, units, done').eq('entry_id', e.id)
    if (error) { console.warn(error); return }
    cache.set(e.id, new Map(data.map(r => [r.src, r])))
  }
  if (entry === e) draw()
}

function draw() {
  const t = T[lang], rows = cache.get(entry.id), list = phrasesOf(entry)
  box.innerHTML = `<div class="c-card c-card--gold"><div class="c-card__title">${t.title}</div><div class="c-card__hint">${t.hint}</div>${list.map((src, n) => {
    const g = rows.get(src)
    const head = `<div class="cb-block"><h4>${esc(src)}</h4>`
    if (!g) return `${head}<button type="button" class="c-add" data-cg="split" data-n="${n}">${t.split}</button></div>`
    if (g.done) return `${head}${wordsHtml(g.units)}<button type="button" class="btn btn--ghost btn--sm" data-cg="edit" data-n="${n}">${t.edit}</button></div>`
    return head + g.units.map((u, i) => `<div class="cg-row">${['k', 'sw', 'en', 'note_sw'].map(f => `<input class="c-in" data-cgf="${f}" data-n="${n}" data-i="${i}" value="${esc(u[f])}" placeholder="${esc(t[f === 'k' ? 'word' : f === 'note_sw' ? 'note' : f])}">`).join('')}
      <div class="cg-tools">${i < g.units.length - 1 ? `<button type="button" class="c-del" data-cg="merge" data-n="${n}" data-i="${i}">⤵</button>` : ''}<button type="button" class="c-del" data-cg="del" data-n="${n}" data-i="${i}">✕</button></div></div>`).join('') +
      `<button type="button" class="c-add" data-cg="add" data-n="${n}">${t.add}</button> <button type="button" class="c-add" data-cg="again" data-n="${n}">${t.again}</button>
      <div><button type="button" class="btn btn--primary" data-cg="confirm" data-n="${n}" id="cgok${n}" ${ready(g.units) ? '' : 'disabled'}>${t.confirm}</button> <span class="cb-label" id="cgneed${n}" ${ready(g.units) ? 'hidden' : ''}>${t.need}</span></div></div>`
  }).join('')}</div>`
}

// saves go one after another, so the first one creates the row and the next ones update it
function save(entryId, src, g) {
  saving = saving.then(async () => {
    const row = { units: g.units, done: g.done, updated_at: new Date().toISOString() }
    const q = g.id ? supabase.from('culture_gloss').update(row).eq('id', g.id) : supabase.from('culture_gloss').insert({ ...row, entry_id: entryId, src })
    const { data, error } = await q.select('id').single()
    if (error) { console.warn(error); alert(T[lang].err); return }
    g.id = data.id
  })
  return saving
}

document.addEventListener('click', async ev => {
  const b = ev.target.closest('[data-cg]')
  if (!b) return
  const src = phrasesOf(entry)[Number(b.dataset.n)], rows = cache.get(entry.id), i = Number(b.dataset.i), act = b.dataset.cg
  let g = rows.get(src)
  if (act === 'split') { g = { units: words(src).map(blank), done: false }; rows.set(src, g) }
  else if (act === 'again') { if (g.units.some(u => u.sw || u.en) && !confirm(T[lang].again + '?')) return; g.units = words(src).map(blank) }
  else if (act === 'add') g.units.push(blank(''))
  else if (act === 'del') g.units.splice(i, 1)
  else if (act === 'merge') {
    const a = g.units[i], c = g.units[i + 1], j = f => [a[f], c[f]].map(v => (v || '').trim()).filter(Boolean).join(' ')
    g.units.splice(i, 2, { k: j('k'), sw: j('sw'), en: j('en'), note_sw: j('note_sw') })
  } else if (act === 'confirm') { if (!ready(g.units)) return; g.done = true }
  else if (act === 'edit') g.done = false
  await save(entry.id, src, g)
  draw()
})
document.addEventListener('input', ev => {
  const el = ev.target
  if (!el.dataset.cgf) return
  const g = cache.get(entry.id).get(phrasesOf(entry)[Number(el.dataset.n)])
  g.units[Number(el.dataset.i)][el.dataset.cgf] = el.value
  const ok = ready(g.units)
  document.getElementById('cgok' + el.dataset.n).disabled = !ok
  document.getElementById('cgneed' + el.dataset.n).hidden = ok
})
document.addEventListener('change', ev => {
  if (!ev.target.dataset.cgf) return
  const src = phrasesOf(entry)[Number(ev.target.dataset.n)]
  save(entry.id, src, cache.get(entry.id).get(src))
})
