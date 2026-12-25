// Admin home, languages and people: everything is read from the database and the data files.
import { supabase, getUser, getUserRoles } from './supabase.js'
import { fetchAll, esc, loadTopics, initLangSwitch, lang } from '../moderator/mod.js'
import { computeWork } from './pay-work.js'
import { UNPAID_SPEAKERS } from './speaker-pay.js'
export { supabase, esc, lang }

const T = {
  sw: { admin:'Msimamizi Mkuu', out:'Toka', site:'← Angalia tovuti', sOver:'MUHTASARI', sContent:'MAUDHUI', sData:'DATA',
    nHome:'Dashibodi', nAcc:'Uhasibu', nPay:'Malipo', nLang:'Lugha', nUsers:'Watumiaji', nSpk:'Wasemaji', nTop:'Mada na Bei', nMod:'Ukaguzi', nRef:'Mwongozo wa sarufi', nExp:'Hamisha data',
    loading:'Inapakia…', denied:'Ukurasa huu ni wa Msimamizi Mkuu tu.', err:'Hitilafu: ' },
  en: { admin:'Admin', out:'Sign out', site:'← View site', sOver:'OVERVIEW', sContent:'CONTENT', sData:'DATA',
    nHome:'Dashboard', nAcc:'Accounting', nPay:'Payments', nLang:'Languages', nUsers:'People', nSpk:'Speakers', nTop:'Topics & prices', nMod:'Moderation', nRef:'Grammar reference', nExp:'Export data',
    loading:'Loading…', denied:'This page is for the admin only.', err:'Error: ' }
}
const MENU = [['sOver'], ['index','nHome','📊'], ['accounting','nAcc','📋'], ['payments','nPay','💰'],
  ['sContent'], ['languages','nLang','🌍'], ['users','nUsers','👥'], ['speakers','nSpk','🎙️'], ['topics','nTop','📚'], ['moderation','nMod','✅'], ['reference','nRef','📖'],
  ['sData'], ['export','nExp','⬇️']]

function frame(page) {
  const s = T[lang]
  document.querySelectorAll('[data-s]').forEach(e => { e.textContent = s[e.dataset.s] })
  document.getElementById('menu').innerHTML = MENU.map(m => m.length === 1
    ? `<div class="admin-sidebar__section">${s[m[0]]}</div>`
    : `<a href="${m[0]}.html" class="admin-nav-link${m[0] === page ? ' active' : ''}"><span class="admin-nav-link__icon">${m[2]}</span><span>${s[m[1]]}</span></a>`
  ).join('') + `<div style="padding:var(--space-lg);"><a href="../index.html" style="color:var(--green-pale);">${s.site}</a></div>`
}

// load() fetches once, render(data) redraws on every language switch
export async function start(page, load, render) {
  const main = document.getElementById('app')
  let data
  const draw = () => { frame(page); if (data) render(data, main) }
  initLangSwitch(draw)
  draw()
  main.innerHTML = `<div class="live-empty">${T[lang].loading}</div>`
  try {
    const user = await getUser()
    if (!user) { location.href = '../auth/login.html'; return }
    const roles = await getUserRoles(user.id)
    if (!roles.some(r => r.role === 'admin' && r.language_id === '*')) { main.innerHTML = `<div class="live-empty">${T[lang].denied}</div>`; return }
    const reload = async () => { data = await load(); draw() }
    main.reload = reload
    await reload()
  } catch (e) {
    console.warn(e)
    main.innerHTML = `<div class="live-empty" style="color:#c62828">${T[lang].err}${esc(e.message || e)}</div>`
  }
}

const all = (table, cols) => fetchAll(() => supabase.from(table).select(cols).order('id'))
const json = async p => (await fetch('../' + p)).json()

export const loadPeople = () => Promise.all([
  all('profiles', 'id, full_name, phone, whatsapp, contact_email, residence, profession, gender, birth_date, created_at'),
  all('user_roles', 'id, user_id, language_id, role, status, note, created_at')
]).then(([profiles, roles]) => ({ profiles, roles }))

export async function loadAll() {
  const [{ languages }, topics, people, spk, subs, resp, ans, mods, notes, pays] = await Promise.all([
    json('data/languages.json'), loadTopics(), loadPeople(),
    all('speakers', 'id, full_name, user_id, language_ids'),
    all('submissions', 'id, user_id, language_id, topic_id, speaker_id'),
    all('phrase_responses', 'id, submission_id, phrase_id, translation, audio_url, updated_at'),
    all('moderator_answers', 'id, moderator_id, speaker_id, language_id, topic_id, question_id, choice, finished, updated_at'),
    all('moderations', 'id, submission_id, moderator_id, speaker_id, phrase_id, target, verdict, correct_text, checked_value, finished, decided_by_admin, created_at'),
    all('moderator_notes', 'id, language_id, resolved'),
    all('payments', 'id, speaker_id, amount_tzs, extra_tzs')
  ])

  // money: the same formula as the Malipo page
  const qfiles = {}
  await Promise.all([...new Set(ans.map(a => a.topic_id))].map(async id => {
    qfiles[id] = await json(`data/moderator-questions/${id}.json`).catch(() => ({}))
  }))
  const { groups } = computeWork({ spk, subs, resp, ans, mods, qfiles })
  let owed = 0, paid = 0
  spk.forEach(s => {
    const own = pays.filter(p => p.speaker_id === s.id)
    const got = own.reduce((n, p) => n + p.amount_tzs, 0)
    paid += got
    if (UNPAID_SPEAKERS.includes(s.id)) return
    const earned = groups.filter(g => g.who === s.id).reduce((n, g) => n + [...g.items.values()].reduce((a, b) => a + b, 0), 0)
    owed += Math.max(0, earned - (got - own.reduce((n, p) => n + (p.extra_tzs || 0), 0)))
  })

  const profile = new Map(people.profiles.map(p => [p.id, p]))
  const card = new Map(spk.map(s => [s.id, s]))
  const cardByUser = new Map(spk.filter(s => s.user_id).map(s => [s.user_id, s]))
  const subById = new Map(subs.map(s => [s.id, s]))
  const topicById = new Map(topics.map(t => [t.id, t]))
  const active = new Map(topics.map(t => [t.id, new Set(t.blocks.flatMap(b => b.phrases.map(p => p.id)))]))

  // who recorded what: language -> topic -> person -> phrases with text / with voice
  const rec = new Map()
  for (const r of resp) {
    const s = subById.get(r.submission_id)
    if (!s || !active.get(s.topic_id)?.has(r.phrase_id)) continue
    const text = !!(r.translation || '').trim(), audio = !!r.audio_url
    if (!text && !audio) continue
    const c = card.get(s.speaker_id) || cardByUser.get(s.user_id)
    const key = c ? c.id : 'u:' + s.user_id
    const name = c ? c.full_name : profile.get(s.user_id)?.full_name || '?'
    const L = rec.get(s.language_id) || rec.set(s.language_id, new Map()).get(s.language_id)
    const Tp = L.get(s.topic_id) || L.set(s.topic_id, new Map()).get(s.topic_id)
    const P = Tp.get(key) || Tp.set(key, { name, text: new Set(), audio: new Set(), both: new Set() }).get(key)
    if (text) P.text.add(r.phrase_id)
    if (audio) P.audio.add(r.phrase_id)
    if (text && audio) P.both.add(r.phrase_id)
  }

  const list = languages.filter(l => !l.hidden && l.status !== 'test').map(l => {
    const mine = rec.get(l.id) || new Map()
    const speakers = new Map(spk.filter(s => (s.language_ids || []).includes(l.id)).map(s => [s.id, s.full_name]))
    mine.forEach(t => t.forEach((p, k) => speakers.set(k, p.name)))
    const moderators = [...new Set(people.roles
      .filter(r => r.role === 'moderator' && r.status === 'approved' && r.language_id === l.id)
      .map(r => cardByUser.get(r.user_id)?.full_name || profile.get(r.user_id)?.full_name || '?'))]
    const phrases = [...mine.values()].reduce((n, t) => {
      const u = new Set(); t.forEach(p => p.both.forEach(x => u.add(x))); return n + u.size
    }, 0)
    return { ...l, rec: mine, people: [...speakers.values()], moderators, phrases }
  })

  // phrases a moderator rejected or corrected that the admin has not decided yet
  const decided = new Set()
  mods.filter(m => m.decided_by_admin).forEach(m => (m.target === 'both' ? ['text', 'audio'] : [m.target]).forEach(t => decided.add(m.submission_id + '|' + m.phrase_id + '|' + t)))
  const latest = new Map()
  mods.filter(m => !m.decided_by_admin && m.verdict).sort((a, b) => a.created_at.localeCompare(b.created_at))
    .forEach(m => latest.set([m.speaker_id || m.moderator_id, m.submission_id, m.phrase_id, m.target].join('|'), m))
  const disputed = new Map()
  latest.forEach(m => {
    const k = m.submission_id + '|' + m.phrase_id + '|' + m.target
    if ((m.verdict !== 'wrong' && !(m.correct_text || '').trim()) || decided.has(k)) return
    const l = subById.get(m.submission_id)?.language_id
    if (l) disputed.set(k, l)
  })

  return { languages: list, topics, topicById, active, speakers: spk, people, owed, paid,
    disputed: [...disputed.values()], notes: notes.filter(n => !n.resolved) }
}
