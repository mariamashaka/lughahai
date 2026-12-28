// Account menu: one pixel avatar everywhere the person is signed in.
import { getUser, getUserRoles, signOut, supabase } from './supabase.js'

const ROOT = new URL('../', import.meta.url).href
const L = () => { try { return localStorage.getItem('lh_lang') === 'en' ? 'en' : 'sw' } catch (e) { return 'sw' } }
const T = {
  sw: { profile: 'Wasifu wangu', learn: 'Jifunze', speak: 'Mzungumzaji', review: 'Ukaguzi', admin: 'Msimamizi Mkuu', out: 'Toka', signin: 'Ingia', menu: 'Akaunti yangu' },
  en: { profile: 'My profile', learn: 'Learn', speak: 'Speaker', review: 'Review', admin: 'Admin', out: 'Sign out', signin: 'Sign in', menu: 'My account' }
}
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]))

export const initialsOf = name => (name || '?').trim().split(/\s+/).map(n => n[0]).join('').slice(0, 2).toUpperCase()
// Avatar: the game hero's face, else the cheetah (has not started playing yet). Photos are not shown for now.
// The face file is chosen in one place (heroFace): new hairstyles and clothes plug in here.
const LOOKS = ['dark', 'blond', 'black']   // same order as HERO_F in learn/
export function heroFace(p) {
  if (!p || (p.gender !== 'f' && p.gender !== 'm')) return null
  return `${ROOT}learn/assets/hero_${p.gender}_${LOOKS[p.look] || 'dark'}/face/smile.png`
}
// The hero as saved now: the account copy, unless this device has a newer one not yet sent.
export async function loadHero(userId) {
  try {
    const { data } = await supabase.from('game_state').select('value, updated_at').eq('user_id', userId).eq('key', 'lh_profile').maybeSingle()
    let value = data?.value
    const stamp = JSON.parse(localStorage.getItem('lh_sync_ts') || '{}').lh_profile
    if (data && stamp > Date.parse(data.updated_at)) value = localStorage.getItem('lh_profile')
    return heroFace(JSON.parse(value || 'null'))
  } catch (e) { return null }
}
export const avatarHtml = (profile, big) => {
  const src = profile?.hero || `${ROOT}assets/avatar/gepard.png`
  return `<span class="px-avatar${big ? ' px-avatar--lg' : ''} px-avatar--art"><img src="${esc(src)}" alt=""></span>`
}

let styled = false
function addStyle() {
  if (styled) return; styled = true
  const s = document.createElement('style')
  s.textContent = `.acct{position:relative;display:inline-flex;align-items:center}
  .acct__btn{background:none;border:0;padding:0;cursor:pointer;display:flex;align-items:center}
  .acct__menu{position:absolute;right:0;top:calc(100% + 8px);min-width:200px;background:var(--white);border:1px solid var(--cream-border);border-radius:var(--radius-md);box-shadow:0 8px 24px var(--shadow-deep);padding:6px;z-index:200}
  .acct__who{padding:8px 12px;font-size:.9rem;color:var(--text-soft);border-bottom:1px solid var(--cream-border);margin-bottom:4px;max-width:240px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .acct__menu a,.acct__menu button{display:block;width:100%;text-align:left;padding:9px 12px;border:0;background:none;border-radius:var(--radius-sm);font:inherit;font-size:.95rem;color:var(--text-dark);cursor:pointer;text-decoration:none}
  .acct__menu a,.acct__menu button{display:flex!important;align-items:center;gap:10px}
  .acct__menu a:hover,.acct__menu button:hover{background:var(--cream-dark)}`
  document.head.appendChild(s)
}

// el: container. Signed out: leaves existing content (e.g. a "Sign in" link) or adds one.
export async function mountAccount(el) {
  if (!el) return
  addStyle()
  const user = await getUser()
  const t = T[L()]
  if (!user) {
    if (!el.children.length) el.innerHTML = `<a href="${ROOT}auth/login.html" class="btn btn--ghost btn--sm">${t.signin}</a>`
    return
  }
  const [roles, { data: profile }, hero] = await Promise.all([
    getUserRoles(user.id),
    supabase.from('profiles').select('full_name').eq('id', user.id).maybeSingle(),
    loadHero(user.id)
  ])
  const has = r => roles.some(x => x.role === r)
  const ic = n => `<img src="${ROOT}assets/icons/${n}.png" class="ico" alt="">`
  const items = [`<a href="${ROOT}profile/index.html">${ic('profile')} ${t.profile}</a>`, `<a href="${ROOT}learn/index.html">${ic('learn')} ${t.learn}</a>`]
  if (has('contributor')) items.push(`<a href="${ROOT}contributor/index.html">${ic('contributor')} ${t.speak}</a>`)
  if (has('moderator')) items.push(`<a href="${ROOT}moderator/index.html">${ic('moderator')} ${t.review}</a>`)
  if (roles.some(r => r.role === 'admin' && r.language_id === '*')) items.push(`<a href="${ROOT}admin/index.html">${ic('admin')} ${t.admin}</a>`)
  el.className = (el.className + ' acct').trim()
  el.innerHTML = `<button class="acct__btn" aria-label="${t.menu}" title="${t.menu}">${avatarHtml({ ...profile, hero })}</button>
    <div class="acct__menu" hidden><div class="acct__who">${esc(profile?.full_name || user.email)}</div>${items.join('')}<button data-out>${ic('signout')} ${t.out}</button></div>`
  const menu = el.querySelector('.acct__menu')
  el.querySelector('.acct__btn').onclick = e => { e.stopPropagation(); menu.hidden = !menu.hidden }
  document.addEventListener('click', e => { if (!el.contains(e.target)) menu.hidden = true })
  const refresh = async () => {
    const img = el.querySelector('.acct__btn .px-avatar--art img')
    if (!img || document.visibilityState !== 'visible') return
    img.src = await loadHero(user.id) || `${ROOT}assets/avatar/gepard.png`
  }
  document.addEventListener('visibilitychange', refresh)
  window.addEventListener('pageshow', e => { if (e.persisted) refresh() })
  el.querySelector('[data-out]').onclick = async () => { await signOut(); location.href = ROOT + 'index.html' }
}
