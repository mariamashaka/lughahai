// Дедушка в плашке «поделись»: протягивает руки, берёт за руки, обнимает.
// Картинка (3 кадра) грузится только когда плашка подходит к экрану.
const FRAMES = 3, PAD = 6
const REACH = 22, HOLD = 16, HUG = 42   // длительность кадров в тактах по 90 мс

export function initHug(card) {
  const btn = card.querySelector('.share-card__pic'), canvas = btn.querySelector('canvas'), ctx = canvas.getContext('2d')
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  async function start() {
    const img = new Image()
    img.src = 'assets/team/hug.webp'
    await img.decode()
    const fw = img.width / FRAMES, fh = img.height
    let t = 0

    function draw() {
      const p = t % (REACH + HOLD + HUG)
      const frame = still ? 2 : p < REACH ? 0 : p < REACH + HOLD ? 1 : 2
      const lean = still ? 0 : Math.sin(t / 9) * (frame === 2 ? 4 : 2)
      const k = canvas.width / (fw + PAD * 2)
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      // ноги стоят на месте, верх наклоняется
      ctx.setTransform(k, 0, -k * lean / fh, k, k * (PAD + lean), k * PAD)
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(img, frame * fw, 0, fw, fh, 0, 0, fw, fh)
    }
    function fit() {
      canvas.width = Math.round(btn.clientWidth * (window.devicePixelRatio || 1))
      canvas.height = Math.round(canvas.width * (fh + PAD * 2) / (fw + PAD * 2))
      draw()
    }
    btn.hidden = false
    fit()
    window.addEventListener('resize', fit)
    if (still) return
    btn.addEventListener('click', () => { t = REACH + HOLD; draw() })   // нажали — сразу обнимает
    setInterval(() => { if (!document.hidden) { t++; draw() } }, 90)
  }

  const run = () => start().catch(e => console.warn('hug', e))
  if (!('IntersectionObserver' in window)) return run()
  const io = new IntersectionObserver(es => {
    if (es.some(e => e.isIntersecting)) { io.disconnect(); run() }
  }, { rootMargin: '300px' })
  io.observe(card)
}
