// Culture articles: what each moderator said, where they differ, and the admin's final decision.
import { start, supabase, esc, lang } from '../js/admin-live.js'
import { fetchAll } from '../moderator/mod.js'
import { blocksOf, kindName, sectionName, wordsHtml, reviewState, reviewerOf } from '../contributor/culture-blocks.js'
import { isModerator } from '../js/person-kind.js'

const T = {
  sw: { title:'Utamaduni', empty:'Hakuna kitu.', words:'Neno kwa neno', none:'Bado hakuna msimamizi aliyetuma.', ok:'Imepita', fix:'Inahitaji marekebisho', wrong:'Haijapita', s_none:'Haijakaguliwa na wasimamizi', s_one:'Amekagua mmoja', s_agreed:'Wawili wamepitisha', s_remarks:'Wawili wamekagua, kuna maoni', s_accepted:'Umeikubali', s_revision:'Imerudishwa', s_rejected:'Umeikataa', s_published:'Imechapishwa', extra:'Nyongeza za wasemaji', hasExtra:'+ nyongeza ya msemaji', accept:'Kubali', revise:'Rudisha', reject:'Kataa', ask:'Maelezo kwa mwandishi:', secret:'Si kwa wageni', all:'Zote', by:'Ameandika', push:'Wa kusukuma', lang:'Lugha', mods:'Wasimamizi', waiting:'Zinawasubiri', history:'Historia', nomods:'hakuna' },
  en: { title:'Culture', empty:'Nothing here.', words:'Word by word', none:'No moderator has sent anything yet.', ok:'Passed', fix:'Needs editing', wrong:'Not passed', s_none:'Not checked by moderators', s_one:'One has checked', s_agreed:'Both passed it', s_remarks:'Both checked, there are remarks', s_accepted:'Accepted by you', s_revision:'Sent back', s_rejected:'Rejected by you', s_published:'Published', extra:'Speakers’ additions', hasExtra:'+ speaker’s addition', accept:'Accept', revise:'Send back', reject:'Reject', ask:'Note for the author:', secret:'Not for outsiders', all:'All', by:'Written by', push:'Who to remind', lang:'Language', mods:'Moderators', waiting:'Waiting for them', history:'History', nomods:'none' },
  ru: { title:'Культура', empty:'Пока ничего.', words:'Разбор по словам', none:'Модераторы ещё ничего не отправили.', ok:'Прошло', fix:'Нужна правка', wrong:'Не прошло', s_none:'Не проверено модераторами', s_one:'Проверил один', s_agreed:'Оба пропустили', s_remarks:'Оба проверили, есть замечания', s_accepted:'Ты приняла', s_revision:'Возвращено на доработку', s_rejected:'Не допущено тобой', s_published:'Опубликовано', extra:'Добавки носителей', hasExtra:'+ добавка носителя', accept:'Принять', revise:'На доработку', reject:'Не допустить', ask:'Пояснение автору:', secret:'Не для чужих', all:'Все', by:'Написал', push:'Кого поторопить', lang:'Язык', mods:'Модераторы', waiting:'Ждут их', history:'История', nomods:'нет' }
}
let filter = new URLSearchParams(location.search).get('state') || 'all'
const open = new Set()
const text = l => l === 'ru' ? 'en' : l      // the articles themselves are labelled in Swahili or English

async function load() {
  const all = (t, c) => fetchAll(() => supabase.from(t).select(c).order('id'))
  const [entries, gloss, reviews, speakers, profiles, roles, languages] = await Promise.all([
    fetchAll(() => supabase.from('culture_entries').select('*').neq('status', 'draft').order('created_at', { ascending: false }).order('id')),
    all('culture_gloss', 'id, entry_id, src, units, done'), all('culture_reviews', '*'),
    all('speakers', 'id, full_name, user_id, moderator_for'), all('profiles', 'id, full_name'),
    all('user_roles', 'id, user_id, language_id, role, status'),
    fetch('../data/languages.json').then(r => r.json())
  ])
  const who = new Map([...profiles, ...speakers].map(p => [p.id, p.full_name]))
  const moderators = id => [...new Set([
    ...speakers.filter(s => isModerator(s, id)).map(s => s.full_name),
    ...roles.filter(r => r.role === 'moderator' && r.status === 'approved' && r.language_id === id).map(r => who.get(r.user_id) || '?')])]
  return { entries, gloss: gloss.filter(g => g.done), reviews, who, moderators, language: new Map(languages.languages.map(l => [l.id, l.name])) }
}

start('culture', load, (d, app) => {
  const t = T[lang]
  document.getElementById('title').textContent = t.title
  const rows = d.entries.map(e => ({ e, state: reviewState(e, d.reviews), extra: !!(e.data?.extra || '').trim() }))
  const states = ['none', 'one', 'remarks', 'agreed', 'accepted', 'revision', 'rejected', 'published']
  const match = (r, f) => f === 'all' || (f === 'extra' ? r.extra : r.state === f)
  const list = rows.filter(r => match(r, filter))
  const label = f => f === 'all' ? t.all : f === 'extra' ? t.extra : t['s_' + f]
  // languages where articles still wait for a moderator
  const behind = new Map()
  rows.filter(r => r.state === 'none' || r.state === 'one').forEach(r => behind.set(r.e.language_id, (behind.get(r.e.language_id) || 0) + 1))

  const article = ({ e, state, extra }) => {
    const own = d.reviews.filter(r => r.entry_id === e.id)
    const name = r => esc(d.who.get(reviewerOf(r)) || '?')
    const blocks = [...blocksOf(e, text(lang)), ...d.gloss.filter(g => g.entry_id === e.id).map(g => ({ id: 'gloss:' + g.id, title: t.words + ': ' + g.src, html: wordsHtml(g.units) }))]
    const overall = own.filter(r => r.block === 'overall').map(r => `<p style="margin:6px 0;color:${r.verdict === 'ok' ? 'var(--green-mid)' : '#922b21'}"><b>${name(r)}: ${t[r.verdict]}</b>${r.note ? ' — ' + esc(r.note) : ''}</p>`).join('') || `<p class="live-soft">${t.none}</p>`
    return `<details class="live-box" data-e="${e.id}" ${open.has(e.id) ? 'open' : ''} style="margin-top:var(--space-md)">
      <summary><b>${esc(e.title)}</b> — <b>${t['s_' + state] || state}</b>${extra ? ` · <b style="color:var(--terracotta)">${t.hasExtra}</b>` : ''}<br><span class="live-soft">${esc([d.language.get(e.language_id), sectionName(e.section, text(lang)), kindName(e, text(lang))].filter(Boolean).join(' · '))} · ${t.by}: ${esc(d.who.get(e.speaker_id) || d.who.get(e.user_id) || '—')}${e.data?.restricted === 'restricted' ? ' · ' + t.secret : ''}</span></summary>
      ${overall}
      ${blocks.map(b => `<div class="cb-block"><h4>${esc(b.title)}</h4>${b.html}
        ${own.filter(r => r.block === b.id).map(r => `<p style="margin:6px 0;color:#922b21"><b>${name(r)}:</b> ${esc(r.note)}</p>`).join('')}</div>`).join('')}
      ${e.review_note ? `<p class="live-soft">${esc(e.review_note)}</p>` : ''}
      <p><a href="history.html?entry=${e.id}">🕘 ${t.history}</a></p>
      <p style="margin-top:var(--space-md)">${[['accepted', 'accept', 'primary'], ['revision', 'revise', 'secondary'], ['rejected', 'reject', 'ghost']].map(([s, k, c]) => `<button type="button" class="btn btn--${c} btn--sm" data-set="${s}" data-id="${e.id}" style="margin-right:6px">${t[k]}</button>`).join('')}</p></details>`
  }

  app.innerHTML = `<div class="live-cards">${['all', ...states, 'extra'].filter(f => f === 'all' || f === filter || rows.some(r => match(r, f))).map(f => `<a class="live-card" href="#" data-f="${f}" style="${f === filter ? 'border:2px solid var(--terracotta)' : ''}"><b>${rows.filter(r => match(r, f)).length}</b>${label(f)}</a>`).join('')}</div>
    ${behind.size ? `<h2 class="sec">${t.push}</h2><div class="live-box live-wrap"><table><tr><th>${t.lang}</th><th>${t.mods}</th><th>${t.waiting}</th></tr>
      ${[...behind].map(([id, n]) => `<tr><td>${esc(d.language.get(id) || id)}</td><td>${d.moderators(id).map(esc).join('<br>') || `<span class="live-soft">${t.nomods}</span>`}</td><td>${n}</td></tr>`).join('')}</table></div>` : ''}
    ${list.map(article).join('') || `<div class="live-empty">${t.empty}</div>`}`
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
