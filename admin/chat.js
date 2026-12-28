// Admin: reported chat messages, requests for new rooms, the rooms themselves, blocked people.
import { start, supabase, esc, lang } from '../js/admin-live.js'

const T = {
  sw: { title:'Barazani', reports:'Ujumbe ulioripotiwa', requests:'Maombi ya gumzo jipya', rooms:'Vyumba', blocked:'Waliozuiwa', none:'hakuna', del:'Futa ujumbe', keep:'Acha ubaki', block:'Zuia', unblock:'Ruhusu tena', done:'Imeshughulikiwa', add:'Ongeza gumzo', remove:'Futa gumzo', all:'Lugha zote', tsw:'Jina (Kiswahili)', ten:'Jina (Kiingereza)', dsw:'Maelezo (Kiswahili)', den:'Maelezo (Kiingereza)', lng:'Lugha', sure:'Una uhakika?', sureRoom:'Futa gumzo hili pamoja na ujumbe wake wote?', times:'ripoti' },
  en: { title:'Community Chat', reports:'Reported messages', requests:'Requests for a new chat', rooms:'Chats', blocked:'Blocked people', none:'none', del:'Delete message', keep:'Keep it', block:'Block', unblock:'Unblock', done:'Done', add:'Add chat', remove:'Delete chat', all:'All languages', tsw:'Name (Swahili)', ten:'Name (English)', dsw:'Description (Swahili)', den:'Description (English)', lng:'Language', sure:'Are you sure?', sureRoom:'Delete this chat with all its messages?', times:'reports' },
  ru: { title:'Болталка', reports:'Жалобы на сообщения', requests:'Заявки на новый чат', rooms:'Чаты', blocked:'Заблокированные', none:'нет', del:'Удалить сообщение', keep:'Оставить', block:'Заблокировать', unblock:'Разблокировать', done:'Обработано', add:'Добавить чат', remove:'Удалить чат', all:'Все языки', tsw:'Название (суахили)', ten:'Название (английский)', dsw:'Описание (суахили)', den:'Описание (английский)', lng:'Язык', sure:'Точно?', sureRoom:'Удалить этот чат вместе со всеми сообщениями?', times:'жалоб' }
}
const ok = r => { if (r.error) throw r.error; return r.data }
let app

async function load() {
  const [reports, requests, rooms, bans, langs] = await Promise.all([
    supabase.rpc('chat_reported').then(ok),
    supabase.from('chat_requests').select('*').eq('done', false).order('id').then(ok),
    supabase.from('chat_rooms').select('*').order('sort').order('created_at').then(ok),
    supabase.from('chat_bans').select('user_id').then(ok),
    fetch('../data/languages.json').then(r => r.json())
  ])
  const ids = [...requests.map(r => r.user_id), ...bans.map(b => b.user_id)]
  const people = ids.length ? ok(await supabase.from('profiles').select('id, full_name').in('id', ids)) : []
  return { reports, requests, rooms, bans, languages: langs.languages, names: new Map(people.map(p => [p.id, p.full_name])) }
}

start('chat', load, (d, main) => {
  app = main
  const t = T[lang]
  document.getElementById('title').textContent = t.title
  const langName = id => id === '*' ? t.all : d.languages.find(l => l.id === id)?.name || id
  const who = id => esc(d.names.get(id) || '—')
  const box = (html) => `<div class="info-card" style="margin-bottom:12px;overflow-wrap:anywhere">${html}</div>`
  const btn = (label, a, v) => `<button type="button" class="btn btn--ghost btn--sm" data-a="${a}" data-v="${esc(v)}">${label}</button>`
  const none = `<div class="live-empty">${t.none}</div>`
  const input = (name, label, max, req) => `<label style="display:block;margin-bottom:8px">${label}<input name="${name}" maxlength="${max}" ${req ? 'required' : ''} style="display:block;width:100%;box-sizing:border-box;padding:10px"></label>`

  app.innerHTML = `<h2 class="sec">${t.reports}</h2>${d.reports.map(m => box(`<b>${esc(m.full_name || '—')}</b> · ${esc(langName(m.language_id))} · ${esc(m.title_en)} · ${m.reports} ${t.times}
      <p style="white-space:pre-wrap">${esc(m.body)}</p>${btn(t.del, 'delmsg', m.id)} ${btn(t.keep, 'keep', m.id)} ${m.blocked ? '' : btn(t.block, 'block', m.author)}`)).join('') || none}
    <h2 class="sec">${t.requests}</h2>${d.requests.map(r => box(`<b>${who(r.user_id)}</b> · ${esc(langName(r.language_id))}<p>${esc(r.body)}</p>${btn(t.done, 'done', r.id)}`)).join('') || none}
    <h2 class="sec">${t.rooms}</h2>${d.rooms.map(r => box(`<b>${esc(r.title_sw)} / ${esc(r.title_en)}</b> · ${esc(langName(r.language_id))}<p>${esc(r.desc_sw)}<br>${esc(r.desc_en)}</p>${btn(t.remove, 'delroom', r.id)}`)).join('') || none}
    <form id="add" class="info-card" style="margin-bottom:12px">
      <label style="display:block;margin-bottom:8px">${t.lng}<select name="language_id" style="display:block;width:100%;padding:10px"><option value="*">${t.all}</option>${d.languages.map(l => `<option value="${esc(l.id)}">${esc(l.name)}</option>`).join('')}</select></label>
      ${input('title_sw', t.tsw, 80, true)}${input('title_en', t.ten, 80, true)}${input('desc_sw', t.dsw, 200)}${input('desc_en', t.den, 200)}
      <button class="btn btn--primary btn--sm">${t.add}</button></form>
    <h2 class="sec">${t.blocked}</h2>${d.bans.map(b => box(`<b>${who(b.user_id)}</b> ${btn(t.unblock, 'unblock', b.user_id)}`)).join('') || none}`

  const run = async q => { const { error } = await q; if (error && error.code !== '23505') return alert(error.message); await app.reload() }
  app.onclick = e => {
    const b = e.target.closest('button[data-a]'); if (!b) return
    const { a, v } = b.dataset
    if (a === 'delmsg' && confirm(t.sure)) run(supabase.from('chat_messages').delete().eq('id', v))
    if (a === 'keep') run(supabase.from('chat_reports').delete().eq('message_id', v))
    if (a === 'block' && confirm(t.sure)) run(supabase.from('chat_bans').insert({ user_id: v }))
    if (a === 'unblock') run(supabase.from('chat_bans').delete().eq('user_id', v))
    if (a === 'done') run(supabase.from('chat_requests').update({ done: true }).eq('id', v))
    if (a === 'delroom' && confirm(t.sureRoom)) run(supabase.from('chat_rooms').delete().eq('id', v))
  }
  document.getElementById('add').onsubmit = e => {
    e.preventDefault()
    run(supabase.from('chat_rooms').insert(Object.fromEntries(new FormData(e.target))))
  }
})
