import { supabase, lang, langId, params, esc, t, header, me } from './common.js'
import { heroFace } from '../js/account.js'

header()
const main = document.getElementById('app')
const roomId = params.get('room')
const back = `index.html?id=${encodeURIComponent(langId)}`
const reported = new Set()
let who, last = ''

const face = m => `<span class="px-avatar px-avatar--art"><img src="${esc(heroFace(m) || '../assets/avatar/gepard.png')}" alt=""></span>`
const time = s => new Date(s).toLocaleString(lang === 'en' ? 'en-GB' : 'sw-TZ', { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' })

const msg = m => `<div class="bz-msg${m.mine ? ' bz-msg--me' : ''}" data-id="${m.id}">${face(m)}<div class="bz-bubble">
  <strong>${esc(m.name || t.anon)}</strong><p>${esc(m.body)}</p>
  <div class="bz-meta"><span>${time(m.created_at)}</span><span>
    ${who.admin ? `<button data-del>${t.del}</button>${m.mine ? '' : ` <button data-block="${esc(m.author)}">${t.block}</button>`}`
      : m.mine ? '' : reported.has(m.id) ? t.reported : `<button data-rep>${t.rep}</button>`}
  </span></div></div></div>`

async function load(force) {
  const { data, error } = await supabase.rpc('chat_feed', { p_room: roomId, p_language: langId })
  if (error) throw error
  const key = JSON.stringify(data)
  if (!force && key === last) return
  const bottom = !last || innerHeight + scrollY >= document.body.scrollHeight - 80
  last = key
  document.getElementById('list').innerHTML = data.length ? data.map(msg).join('') : `<p class="bz-note">${t.empty}</p>`
  if (bottom) window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' })
}

async function act(e) {
  const b = e.target.closest('button'); if (!b) return
  const id = Number(b.closest('.bz-msg').dataset.id)
  let error = null
  if ('rep' in b.dataset) {
    if (!confirm(t.repAsk)) return
    ;({ error } = await supabase.from('chat_reports').insert({ message_id: id }))
    if (!error || error.code === '23505') { reported.add(id); error = null }
  } else if ('del' in b.dataset) {
    if (!confirm(t.delAsk)) return
    ;({ error } = await supabase.from('chat_messages').delete().eq('id', id))
  } else if (b.dataset.block) {
    if (!confirm(t.blockAsk)) return
    ;({ error } = await supabase.from('chat_bans').insert({ user_id: b.dataset.block }))
    if (error?.code === '23505') error = null
  }
  if (error) return alert(t.err)
  load(true)
}

async function init() {
  who = await me()
  // the rules are accepted on the room list first
  if (!who.user || !who.member) { location.replace(back); return }
  const { data: room } = await supabase.from('chat_rooms').select('*').eq('id', roomId).in('language_id', ['*', langId]).maybeSingle()
  if (!room) { location.replace(back); return }
  main.innerHTML = `<a class="bz-back" href="${back}">← ${t.title}</a><h1>${esc(room['title_' + lang])}</h1>
    <p class="bz-sub">${esc(room['desc_' + lang])}</p><div id="list"></div><div id="err"></div>`
  document.getElementById('list').onclick = act
  if (who.banned) main.insertAdjacentHTML('beforeend', `<p class="bz-err">${t.banned}</p>`)
  else {
    document.body.insertAdjacentHTML('beforeend', `<div class="bz-send"><form id="send"><textarea rows="1" maxlength="1000" placeholder="${t.ph}" aria-label="${t.ph}"></textarea><button>${t.send}</button></form></div>`)
    const form = document.getElementById('send'), box = form.querySelector('textarea'), btn = form.querySelector('button')
    form.onsubmit = async e => {
      e.preventDefault()
      const body = box.value.trim()
      if (!body || btn.disabled) return
      btn.disabled = true
      const { error } = await supabase.from('chat_messages').insert({ room_id: roomId, language_id: langId, body })
      btn.disabled = false
      document.getElementById('err').innerHTML = error ? `<p class="bz-err">${t.err}</p>` : ''
      if (error) return
      box.value = ''
      await load(true)
      window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' })
    }
  }
  await load(true)
  // new messages: ask again every 8 seconds while the page is on screen
  setInterval(() => { if (document.visibilityState === 'visible') load().catch(() => {}) }, 8000)
}

init().catch(e => { console.warn(e); main.innerHTML = `<p class="bz-err">${t.err}</p>` }).finally(() => window.LHReady && window.LHReady())
