// Keeps the player's game progress (localStorage lh_* values) in the database, per account.
// Signed out: nothing happens and the game works from the browser only, as before.
import { getUser, supabase } from '../js/supabase.js'

const H = window.__lhSync
const SKIP = new Set(['lh_lang', 'lh_sfx', 'lh_sync_ts', 'lh_sync_last', 'lh_player', 'lh_ui_ru'])
const GONE = '__del__'
const isGame = k => k.startsWith('lh_') && !SKIP.has(k)
const get = k => H.raw.get.call(localStorage, k)
const set = (k, v) => H.raw.set.call(localStorage, k, v)
const rem = k => H.raw.rem.call(localStorage, k)
const stamps = () => { try { return JSON.parse(get('lh_sync_ts') || '{}') } catch (e) { return {} } }
const saveStamps = t => set('lh_sync_ts', JSON.stringify(t))
const localKeys = () => { const out = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (isGame(k)) out.push(k) } return out }

let user = null
const pending = new Set()           // keys changed here and not yet saved

async function pull() {
  const { data, error } = await supabase.from('game_state').select('key, value, updated_at').eq('user_id', user.id)
  if (error) throw error
  const remote = new Map((data || []).map(r => [r.key, { value: r.value, ts: Date.parse(r.updated_at) }]))
  const T = stamps()
  const up = [], del = []
  let changed = false
  const apply = (k, r) => { set(k, r.value); T[k] = r.ts; changed = true }

  for (const k of new Set([...remote.keys(), ...localKeys(), ...Object.keys(T).filter(isGame)])) {
    const r = remote.get(k), l = get(k), t = T[k], early = !!H.early[k]
    if (r && r.value === GONE) {                            // wiped in the database: remove it here too
      if (l !== null && l !== GONE && !early && t > r.ts) up.push(k)   // played again after the wipe
      else { if (l !== null) { rem(k); changed = true } T[k] = r.ts }
    } else if (r) {
      if (l === null) { (t && !early && t > r.ts) ? del.push(k) : apply(k, r) }
      else if (l === r.value) T[k] = r.ts
      else if (early || !t || t < r.ts) apply(k, r)          // remote is newer, or local was only a start-up default / old unstamped data
      else up.push(k)
    } else if (l !== null) up.push(k)
    else delete T[k]
  }
  saveStamps(T)
  await push(up, del)
  return changed
}

async function push(upKeys, delKeys = []) {
  if (!user) return
  const T = stamps()
  const rows = upKeys.filter(k => get(k) !== null).map(k => ({ user_id: user.id, key: k, value: get(k), updated_at: new Date(T[k] || Date.now()).toISOString() }))
  if (rows.length) {
    const { error } = await supabase.from('game_state').upsert(rows, { onConflict: 'user_id,key' })
    if (error) console.warn('sync push', error.message)
  }
  for (const k of delKeys) await supabase.from('game_state').delete().eq('user_id', user.id).eq('key', k)
}

let timer = null
function schedule() {
  clearTimeout(timer)
  timer = setTimeout(flush, 2500)
}
async function flush() {
  if (!user || !H.pulled) return
  const T = stamps()
  const up = [], del = []
  for (const k of Object.keys(T).filter(isGame)) {
    if (get(k) !== null) up.push(k); else del.push(k)
  }
  // only what changed since the last flush
  const last = Number(get('lh_sync_last') || 0)
  const fresh = k => (T[k] || 0) > last
  const upF = up.filter(fresh), delF = del.filter(fresh)
  if (!upF.length && !delF.length) return
  await push(upF, delF)
  set('lh_sync_last', String(Date.now()))
}

async function start() {
  try { user = await getUser() } catch (e) { user = null }
  if (!user) { H.pulled = true; return }
  try {
    const changed = await pull()
    H.pulled = true
    set('lh_sync_last', String(Date.now()))
    if (changed) {
      const done = Number(sessionStorage.getItem('lh_sync_reload') || 0)
      if (Date.now() - done > 8000) { sessionStorage.setItem('lh_sync_reload', String(Date.now())); location.reload(); return }
    }
  } catch (e) { console.warn('sync pull', e.message || e); H.pulled = true }
  window.addEventListener('lh-dirty', schedule)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush() })
  window.addEventListener('pagehide', flush)
}
start()
