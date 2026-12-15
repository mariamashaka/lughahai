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
export const avatarHtml = (profile, big) =>
  `<span class="px-avatar${big ? ' px-avatar--lg' : ''}">${profile?.photo_url ? `<img src="${esc(profile.photo_url)}" alt="">` : esc(initialsOf(profile?.full_name))}</span>`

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
  const [roles, { data: profile }] = await Promise.all([
    getUserRoles(user.id),
    supabase.from('profiles').select('full_name, photo_url').eq('id', user.id).maybeSingle()
  ])
  const has = r => roles.some(x => x.role === r)
  const ic = n => `<img src="${ROOT}assets/icons/${n}.png" class="ico" alt="">`
  const items = [`<a href="${ROOT}profile/index.html">${ic('profile')} ${t.profile}</a>`, `<a href="${ROOT}learn/index.html">${ic('learn')} ${t.learn}</a>`]
  if (has('contributor')) items.push(`<a href="${ROOT}contributor/index.html">${ic('contributor')} ${t.speak}</a>`)
  if (has('moderator')) items.push(`<a href="${ROOT}moderator/index.html">${ic('moderator')} ${t.review}</a>`)
  if (roles.some(r => r.role === 'admin' && r.language_id === '*')) items.push(`<a href="${ROOT}admin/index.html">${ic('admin')} ${t.admin}</a>`)
  el.className = (el.className + ' acct').trim()
  el.innerHTML = `<button class="acct__btn" aria-label="${t.menu}" title="${t.menu}">${avatarHtml(profile)}</button>
    <div class="acct__menu" hidden><div class="acct__who">${esc(profile?.full_name || user.email)}</div>${items.join('')}<button data-out>${ic('signout')} ${t.out}</button></div>`
  const menu = el.querySelector('.acct__menu')
  el.querySelector('.acct__btn').onclick = e => { e.stopPropagation(); menu.hidden = !menu.hidden }
  document.addEventListener('click', e => { if (!el.contains(e.target)) menu.hidden = true })
  el.querySelector('[data-out]').onclick = async () => { await signOut(); location.href = ROOT + 'index.html' }
}
