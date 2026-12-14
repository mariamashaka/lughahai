// Команда сохранения языка: кто уже есть, кого зовём и сколько людей учат.
// Обращается к базе напрямую (без библиотеки), картинку грузит только нужную.
const SB_URL = 'https://geogbanccumdcaymhkdb.supabase.co'
const SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imdlb2diYW5jY3VtZGNheW1oa2RiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY0MDk4MjgsImV4cCI6MjA5MTk4NTgyOH0.BL1np5CpfddNE_S7x_bmHBqTHG-L7xn8PE5Jk3XIUx0'

// полная команда: 3 носителя и 2 модератора (5 героев)
const NEED = { speakers: 3, moderators: 2 }

const TEXT = {
  sw: { done: 'Timu imekamilika', moderators: 'Uwe msimamizi', speakers: 'Uwe mzungumzaji', learners: 'Wanaojifunza lugha', hello: 'Karibu!' },
  en: { done: 'The team is complete', moderators: 'Become a moderator', speakers: 'Become a native speaker', learners: 'Learning the language', hello: 'Welcome!' }
}

async function rpc(name, body) {
  const res = await fetch(SB_URL + '/rest/v1/rpc/' + name, {
    method: 'POST',
    headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  })
  if (!res.ok) throw new Error(name + ' ' + res.status)
  return res.status === 204 ? null : res.json()
}

// Ученик = телефон, на котором пройден хотя бы один урок этого языка. Отправляется один раз.
export async function registerLearner(langId) {
  try {
    if (localStorage.getItem('lh_sent_' + langId)) return
    const done = Object.keys(localStorage).some(k =>
      (k.startsWith('lh_done_') && k.endsWith('_' + langId) && localStorage.getItem(k) === '1') ||
      (k.startsWith('lh_progress_') && k.endsWith('_' + langId) && localStorage.getItem(k) === 'done'))
    if (!done) return
    let id = localStorage.getItem('lh_device')
    if (!id) {
      id = '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c =>
        (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16))
      localStorage.setItem('lh_device', id)
    }
    await rpc('register_learner', { p_language: langId, p_device: id })
    localStorage.setItem('lh_sent_' + langId, '1')
  } catch (e) { console.warn('learner', e) }
}

export async function initTeam(card, langId, startLang) {
  await registerLearner(langId)
  const status = await rpc('team_status', { p_language: langId })
  const full = status.speakers >= NEED.speakers && status.moderators >= NEED.moderators

  const img = new Image()
  img.src = full ? 'assets/team/team_all.png' : 'assets/team/team_beckon.png'
  await img.decode()

  const q = s => card.querySelector(s)
  const btn = q('.team-pic'), canvas = q('canvas'), ctx = canvas.getContext('2d')
  const frames = 2, fw = img.width / frames, fh = img.height
  const PAD = 8                          // запас для наклона и подпрыгивания
  btn.style.maxWidth = full ? '420px' : '190px'
  q('.team-bubble').hidden = full
  q('.team-done').hidden = !full

  let lang = startLang, t = 0, tap = 0
  function text() {
    const T = TEXT[lang] || TEXT.en
    q('.team-bubble').textContent = T.hello
    q('.team-done').textContent = T.done
    const need = q('.team-need')
    need.innerHTML = ''
    for (const key of ['moderators', 'speakers']) {
      if (status[key] >= NEED[key]) continue
      const chip = document.createElement('a')
      chip.href = 'join.html?id=' + encodeURIComponent(langId)
      chip.textContent = T[key]
      need.appendChild(chip)
    }
    q('.team-learners').textContent = status.learners ? T.learners + ': ' + status.learners : ''
  }

  function draw() {
    const up = full && tap > 0
    const lean = Math.sin(t / (up || tap ? 3 : 9)) * (up ? 4 : 3)
    const hop = up ? Math.abs(Math.sin(t / 3)) * 6 : 0
    const k = canvas.width / (fw + PAD * 2)
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    // ноги стоят на месте, верх наклоняется
    ctx.setTransform(k, 0, -k * lean / fh, k, k * (PAD + lean), k * (PAD - hop))
    ctx.imageSmoothingEnabled = false
    // пока команда неполная: два раза зовут рукой к себе, потом руки протянуты
    const beckon = !full && (tap > 0 ? t % 8 < 4 : t % 36 < 16 && t % 8 < 4)
    ctx.drawImage(img, up || beckon ? fw : 0, 0, fw, fh, 0, 0, fw, fh)
  }
  function fit() {
    const dpr = window.devicePixelRatio || 1
    canvas.width = Math.round(btn.clientWidth * dpr)
    canvas.height = Math.round(canvas.width * (fh + PAD * 2) / (fw + PAD * 2))
    draw()
  }

  card.hidden = false
  text()
  fit()
  window.addEventListener('resize', fit)
  btn.addEventListener('click', () => { tap = 36 })

  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    setInterval(() => {
      if (document.hidden) return
      t++
      if (tap) tap--
      draw()
    }, 90)
  }
  return { setLang(l) { lang = l; text() } }
}
