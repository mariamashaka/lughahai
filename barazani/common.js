// Barazani / Community Chat: shared parts of the two chat pages.
import { supabase, getUser, getUserRoles } from '../js/supabase.js'
import { mountAccount } from '../js/account.js'
export { supabase }

export const lang = (() => { try { return localStorage.getItem('lh_lang') === 'en' ? 'en' : 'sw' } catch (e) { return 'sw' } })()
export const params = new URLSearchParams(location.search)
export const langId = params.get('id') || 'kikurya'
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]))

export const t = {
  sw: { title:'Barazani', sub:'Ongea na wengine', rt:'Kanuni za Barazani', ok:'Nakubali kanuni', read:'Kanuni, soma!', signin:'Ingia ili kushiriki',
    ask:'+ Omba gumzo jipya', askPh:'Unataka gumzo kuhusu nini?', askSend:'Tuma ombi', asked:'Ombi lako limetumwa. Asante!',
    rep:'Ripoti', repAsk:'Ripoti ujumbe huu kwa msimamizi?', reported:'Umeripoti', del:'Futa', delAsk:'Futa ujumbe huu?', block:'Zuia', blockAsk:'Mzuie mtu huyu asiandike tena?',
    ph:'Andika ujumbe…', send:'Tuma', empty:'Bado hakuna ujumbe. Anza wewe!', banned:'Msimamizi amekuzuia kuandika.', anon:'Mwanafunzi', err:'Haikufanikiwa. Jaribu tena.',
    rules:['Hapa tunasaidiana. Andika kwa uhuru, jaribu pia lugha unayojifunza: kuzungumza husaidia kujifunza.','Andika kuhusu mada ya gumzo husika.','Unaweza kuripoti ujumbe kwa msimamizi.','Hakuna lugha chafu, matusi wala mada za uchokozi. Anayetukana anaweza kuondolewa kwenye tovuti.','Usishiriki namba ya simu wala taarifa nyingine binafsi. Msimamizi atafuta ujumbe huo.','Unataka gumzo jipya? Tuma ombi kwa Msimamizi Mkuu.'] },
  en: { title:'Community Chat', sub:'Talk with others', rt:'Chat rules', ok:'I accept the rules', read:'Read the rules!', signin:'Sign in to join',
    ask:'+ Request a new chat', askPh:'What should the new chat be about?', askSend:'Send request', asked:'Your request is sent. Thank you!',
    rep:'Report', repAsk:'Report this message to the moderator?', reported:'Reported', del:'Delete', delAsk:'Delete this message?', block:'Block', blockAsk:'Stop this person from writing?',
    ph:'Write a message…', send:'Send', empty:'No messages yet. You can start!', banned:'The moderator has stopped you from writing.', anon:'Learner', err:'That did not work. Please try again.',
    rules:['We support each other here. Write freely, and try the language you are learning: talking helps you learn.','Keep to the topic of the chat.','You can report a message to the moderator.','No rude words, insults or provocative topics. People who insult others can be removed from the site.','Do not share phone numbers or other personal information. The moderator will delete such messages.','Want a new chat? Send a request to the admin.'] }
}[lang]

export const rulesHtml = () => `<div class="bz-rules"><b>${t.rt}</b><ol>${t.rules.map(r => `<li>${r}</li>`).join('')}</ol></div>`

// header: language switch and the account menu
export function header() {
  document.documentElement.lang = lang
  document.title = `${t.title} · Lugha Hai`
  for (const l of ['sw', 'en']) {
    const b = document.getElementById('btn-' + l)
    b.classList.toggle('active', l === lang)
    b.onclick = () => { try { localStorage.setItem('lh_lang', l) } catch (e) {} location.reload() }
  }
  mountAccount(document.getElementById('account'))
}

// who is here: signed in, rules accepted, admin, blocked
export async function me() {
  const user = await getUser()
  if (!user) return { user: null }
  const [roles, member, ban] = await Promise.all([
    getUserRoles(user.id),
    supabase.from('chat_members').select('user_id').eq('user_id', user.id).maybeSingle(),
    supabase.from('chat_bans').select('user_id').eq('user_id', user.id).maybeSingle()
  ])
  return { user, member: !!member.data, banned: !!ban.data, admin: roles.some(r => r.role === 'admin' && r.language_id === '*') }
}

export async function languageName() {
  try {
    const { languages } = await (await fetch('../data/languages.json')).json()
    return languages.find(l => l.id === langId)?.name || langId
  } catch (e) { return langId }
}
