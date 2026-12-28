import { supabase, lang, langId, esc, t, rulesHtml, header, me, languageName } from './common.js'

header()
const main = document.getElementById('app')

async function init() {
  const [who, name, rooms] = await Promise.all([
    me(), languageName(),
    supabase.from('chat_rooms').select('*').in('language_id', ['*', langId]).order('sort').order('created_at')
  ])
  if (rooms.error) throw rooms.error
  const list = rooms.data.map(r => `<a class="bz-room" href="chat.html?id=${encodeURIComponent(langId)}&room=${r.id}">
    <span><strong>${esc(r['title_' + lang])}</strong><small>${esc(r['desc_' + lang])}</small></span><i>›</i></a>`).join('')

  const top = who.member
    ? `<button class="bz-btn bz-btn--yellow" id="read" aria-expanded="false">${t.read}</button><div id="rules" hidden>${rulesHtml()}</div>`
    : `<div id="rules">${rulesHtml().replace(/<\/div>$/, who.user
        ? `<button class="bz-btn" id="ok">${t.ok}</button></div>`
        : `<a class="bz-btn" href="../auth/login.html">${t.signin}</a></div>`)}</div>`

  main.innerHTML = `<a class="bz-back" href="../language.html?id=${encodeURIComponent(langId)}">← ${esc(name)}</a>
    <h1>${t.title}</h1><p class="bz-sub">${t.sub}</p>${top}
    <div class="${who.member ? '' : 'bz-locked'}"${who.member ? '' : ' inert'}>${list}</div>
    ${who.member ? `<button class="bz-btn bz-btn--ask" id="ask">${t.ask}</button>
      <form id="askForm" hidden><textarea rows="3" maxlength="300" required minlength="3" placeholder="${t.askPh}"></textarea><button class="bz-btn">${t.askSend}</button></form>
      <div id="askMsg"></div>` : ''}`

  const $ = id => document.getElementById(id)
  if ($('read')) $('read').onclick = () => { const r = $('rules'); r.hidden = !r.hidden; $('read').setAttribute('aria-expanded', !r.hidden) }
  if ($('ok')) $('ok').onclick = async () => {
    const { error } = await supabase.from('chat_members').insert({ user_id: who.user.id })
    if (error && error.code !== '23505') return alert(t.err)
    init()
  }
  if ($('ask')) $('ask').onclick = () => { $('askForm').hidden = false; $('ask').hidden = true; $('askForm').querySelector('textarea').focus() }
  if ($('askForm')) $('askForm').onsubmit = async e => {
    e.preventDefault()
    const body = e.target.querySelector('textarea').value.trim()
    if (body.length < 3) return
    const { error } = await supabase.from('chat_requests').insert({ language_id: langId, body })
    $('askMsg').innerHTML = error ? `<p class="bz-err">${t.err}</p>` : `<p class="bz-note">${t.asked}</p>`
    if (!error) e.target.hidden = true
  }
}

init().catch(e => { console.warn(e); main.innerHTML = `<p class="bz-err">${t.err}</p>` }).finally(() => window.LHReady && window.LHReady())
