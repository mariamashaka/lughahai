// Culture articles: what each moderator said, where they differ, and the admin's final decision.
import { start, supabase, esc, lang } from '../js/admin-live.js'
import { fetchAll } from '../moderator/mod.js'
import { blocksOf, kindName, sectionName, wordsHtml } from '../contributor/culture-blocks.js'

const T = {
  sw: { title:'Utamaduni', empty:'Hakuna kitu.', words:'Neno kwa neno', none:'Bado hakuna msimamizi aliyekagua.', ok:'Nakubali', wrong:'Si sahihi', variant:'Namna nyingine', s_wait:'Inasubiri wasimamizi', s_agreed:'Wasimamizi wawili wamekubali', s_disputed:'Kuna utata', s_accepted:'Imekubaliwa', s_revision:'Imerudishwa', s_rejected:'Imekataliwa', s_published:'Imechapishwa', accept:'Kubali', revise:'Rudisha', reject:'Kataa', ask:'Maelezo kwa mwandishi:', secret:'Si kwa wageni', all:'Zote', by:'Ameandika' },
  en: { title:'Culture', empty:'Nothing here.', words:'Word by word', none:'No moderator has checked it yet.', ok:'Agrees', wrong:'Not right', variant:'Another way', s_wait:'Waiting for moderators', s_agreed:'Two moderators agree', s_disputed:'Disputed', s_accepted:'Accepted', s_revision:'Sent back', s_rejected:'Rejected', s_published:'Published', accept:'Accept', revise:'Send back', reject:'Reject', ask:'Note for the author:', secret:'Not for outsiders', all:'All', by:'Written by' },
  ru: { title:'Культура', empty:'Пока ничего.', words:'Разбор по словам', none:'Модераторы ещё не проверяли.', ok:'Согласен', wrong:'Неверно', variant:'Есть ещё вариант', s_wait:'Ждёт модераторов', s_agreed:'Два модератора согласны', s_disputed:'Спорное', s_accepted:'Принято', s_revision:'Возвращено на доработку', s_rejected:'Отклонено', s_published:'Опубликовано', accept:'Принять', revise:'На доработку', reject:'Отклонить', ask:'Пояснение автору:', secret:'Не для чужих', all:'Все', by:'Написал' }
}
let filter = 'all'
const open = new Set()
const text = l => l === 'ru' ? 'en' : l      // the articles themselves are labelled in Swahili or English

async function load() {
  const all = (t, c) => fetchAll(() => supabase.from(t).select(c).order('id'))
  const [entries, gloss, reviews, speakers, profiles, languages] = await Promise.all([
    fetchAll(() => supabase.from('culture_entries').select('*').neq('status', 'draft').order('created_at', { ascending: false }).order('id')),
    all('culture_gloss', 'id, entry_id, src, units, done'), all('culture_reviews', '*'),
    all('speakers', 'id, full_name'), all('profiles', 'id, full_name'),
    fetch('../data/languages.json').then(r => r.json())
  ])
  const who = new Map([...profiles, ...speakers].map(p => [p.id, p.full_name]))
  return { entries, gloss: gloss.filter(g => g.done), reviews, who, language: new Map(languages.languages.map(l => [l.id, l.name])) }
}

start('culture', load, (d, app) => {
  const t = T[lang]
  document.getElementById('title').textContent = t.title
  const rows = d.entries.map(e => {
    const blocks = [...blocksOf(e, text(lang)), ...d.gloss.filter(g => g.entry_id === e.id).map(g => ({ id: 'gloss:' + g.id, title: t.words + ': ' + g.src, html: wordsHtml(g.units) }))]
      .map(b => ({ ...b, marks: d.reviews.filter(r => r.entry_id === e.id && r.block === b.id) }))
    const disputed = blocks.some(b => b.marks.some(m => m.verdict !== 'ok'))
    const agreed = blocks.every(b => b.marks.filter(m => m.verdict === 'ok').length >= 2)
    const state = e.status !== 'submitted' && e.status !== 'in_review' ? e.status : disputed ? 'disputed' : agreed ? 'agreed' : 'wait'
    return { e, blocks, state }
  })
  const states = ['disputed', 'agreed', 'wait', 'accepted', 'revision', 'rejected', 'published']
  const list = rows.filter(r => filter === 'all' || r.state === filter)
  app.innerHTML = `<div class="live-cards">${['all', ...states].filter(s => s === 'all' || rows.some(r => r.state === s)).map(s => `<a class="live-card" href="#" data-f="${s}" style="${s === filter ? 'border:2px solid var(--terracotta)' : ''}"><b>${s === 'all' ? rows.length : rows.filter(r => r.state === s).length}</b>${s === 'all' ? t.all : t['s_' + s]}</a>`).join('')}</div>` +
    (list.map(({ e, blocks, state }) => `<details class="live-box" data-e="${e.id}" ${open.has(e.id) ? 'open' : ''} style="margin-top:var(--space-md)">
      <summary><b>${esc(e.title)}</b> — <b>${t['s_' + state] || state}</b><br><span class="live-soft">${esc([d.language.get(e.language_id), sectionName(e.section, text(lang)), kindName(e, text(lang))].filter(Boolean).join(' · '))} · ${t.by}: ${esc(d.who.get(e.speaker_id) || d.who.get(e.user_id) || '—')}${e.data?.restricted === 'restricted' ? ' · ' + t.secret : ''}</span></summary>
      ${blocks.map(b => `<div class="cb-block"><h4>${esc(b.title)}</h4>${b.html}
        ${b.marks.map(m => `<p style="margin:6px 0;color:${m.verdict === 'ok' ? 'var(--green-mid)' : '#922b21'}"><b>${esc(d.who.get(m.speaker_id || m.moderator_id) || '?')}: ${t[m.verdict]}</b>${m.note ? ' — ' + esc(m.note) : ''}</p>`).join('') || `<p class="live-soft">${t.none}</p>`}</div>`).join('')}
      ${e.review_note ? `<p class="live-soft">${esc(e.review_note)}</p>` : ''}
      <p style="margin-top:var(--space-md)">${[['accepted', 'accept', 'primary'], ['revision', 'revise', 'secondary'], ['rejected', 'reject', 'ghost']].map(([s, k, c]) => `<button type="button" class="btn btn--${c} btn--sm" data-set="${s}" data-id="${e.id}" style="margin-right:6px">${t[k]}</button>`).join('')}</p></details>`).join('') || `<div class="live-empty">${t.empty}</div>`)
  app.querySelectorAll('[data-f]').forEach(a => a.onclick = ev => { ev.preventDefault(); filter = a.dataset.f; app.reload() })
  app.querySelectorAll('details[data-e]').forEach(x => x.addEventListener('toggle', () => x.open ? open.add(x.dataset.e) : open.delete(x.dataset.e)))
  app.querySelectorAll('[data-set]').forEach(b => b.onclick = async () => {
    const status = b.dataset.set, row = { status }
    if (status !== 'accepted') { const note = prompt(t.ask); if (note === null) return; row.review_note = note.trim() }
    const { error } = await supabase.from('culture_entries').update(row).eq('id', b.dataset.id)
    if (error) return alert(error.message)
    await app.reload()
  })
})
