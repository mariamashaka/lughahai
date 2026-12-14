// Даниэль читает в плашке «Jifunze»: по кругу стоя и сидя, по нажатию машет.
// Кадры 72×96: спина на столбце BACK, ступни на строке FLOOR.
// Все кадры в одной картинке: загрузилась целиком, значит Даниэль есть; нет, страница живёт без него.
const SHEET = 'assets/heroes/daniel_book.png'
const FRAMES = ['read0','read1','read2','read3','read4','read5','sit0','sit1','sit2','sit3','sit4','sit5']
const W = 72, H = 96, FLOOR = 92

const LOOP = [
  ['read0', 1800], ['read1', 500], ['read2', 1800], ['read0', 1500], ['read1', 500], ['read0', 1600],
  ['read3', 700], ['read4', 900], ['read3', 500], ['read0', 1500],
  ['sit0', 220], ['sit1', 220],
  ['sit2', 1800], ['sit3', 500], ['sit4', 1800], ['sit2', 1500], ['sit3', 500], ['sit4', 1600],
  ['sit1', 220], ['sit0', 220],
]
const WAVE = [['read5', 450], ['sit5', 500], ['read5', 250], ['sit5', 900], ['read5', 700]]
const SEATED = { sit2: ['sit1', 'sit0'], sit3: ['sit1', 'sit0'], sit4: ['sit1', 'sit0'], sit1: ['sit0'] }

export function initDaniel(block, label) {
  const sheet = new Image()
  sheet.onload = () => start(block, label)
  sheet.src = SHEET
}

function start(block, label) {
  block.classList.add('has-daniel')

  const btn = document.createElement('button')
  btn.type = 'button'
  btn.className = 'daniel'
  btn.setAttribute('aria-label', label || 'Daniel')
  const img = document.createElement('span')
  img.style.backgroundImage = `url(${SHEET})`
  btn.appendChild(img)
  block.appendChild(btn)

  // целое число физических пикселей на пиксель рисунка
  function fit() {
    const dpr = window.devicePixelRatio || 1
    const k = dpr < 1.5 ? 2 : Math.max(2, Math.round(1.35 * dpr))
    const s = k / dpr
    img.style.width = W * s + 'px'
    img.style.height = H * s + 'px'
    img.style.backgroundSize = FRAMES.length * W * s + 'px ' + H * s + 'px'
    img.style.setProperty('--w', W * s + 'px')
    block.style.setProperty('--daniel-s', s + 'px')
    block.style.setProperty('--daniel-drop', (H - FLOOR) * s + 'px')
  }
  fit()
  window.addEventListener('resize', fit)

  let frame = 'read0', step = 0, queue = [], timer = null, waving = false
  const show = n => { frame = n; img.style.backgroundPosition = `calc(var(--w) * -${FRAMES.indexOf(n)}) 0` }
  show('read0')
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

  function tick() {
    let next = queue.shift()
    if (!next) {
      waving = false
      next = LOOP[step]
      step = (step + 1) % LOOP.length
    }
    show(next[0])
    timer = setTimeout(tick, next[1])
  }
  function wave() {
    if (waving) return
    waving = true
    clearTimeout(timer)
    queue = [...(SEATED[frame] || []).map(n => [n, 220]), ...WAVE]
    step = 0
    tick()
  }
  btn.addEventListener('click', wave)
  btn.addEventListener('mouseenter', wave)
  document.addEventListener('visibilitychange', () => {
    clearTimeout(timer)
    if (!document.hidden) tick()
  })
  tick()
}
