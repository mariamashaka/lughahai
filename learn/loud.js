// Выравнивание громкости записей носителей: тихий голос усиливается, громкий чуть приглушается.
// LHLoud(url) → Promise с адресом выровненной копии в памяти; если не вышло, возвращает исходный адрес.
(function () {
  const TARGET = 0.16, MAX_GAIN = 12, MIN_GAIN = 0.5, KNEE = 0.8
  const cache = new Map()
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext

  // средний уровень по кускам, где человек говорит (паузы не считаются)
  function speechLevel(d, rate) {
    const n = Math.max(1, Math.round(rate * 0.02)), frames = []
    for (let i = 0; i < d.length; i += n) {
      let s = 0, e = Math.min(d.length, i + n)
      for (let k = i; k < e; k++) s += d[k] * d[k]
      frames.push(s / (e - i))
    }
    const top = frames.reduce((a, b) => Math.max(a, b), 0), voiced = frames.filter(f => f > top * 0.03)
    return voiced.length ? Math.sqrt(voiced.reduce((a, b) => a + b, 0) / voiced.length) : 0
  }

  function wav(d, rate) {
    const v = new DataView(new ArrayBuffer(44 + d.length * 2))
    const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)) }
    str(0, 'RIFF'); v.setUint32(4, 36 + d.length * 2, true); str(8, 'WAVE'); str(12, 'fmt ')
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true)
    str(36, 'data'); v.setUint32(40, d.length * 2, true)
    for (let i = 0; i < d.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, d[i])) * 32767, true)
    return new Blob([v], { type: 'audio/wav' })
  }

  async function level(url) {
    const res = await fetch(url)
    if (!res.ok) throw new Error(res.status)
    const buf = await res.arrayBuffer()
    const audio = await new Promise((ok, no) => { const p = new OAC(1, 1, 44100).decodeAudioData(buf, ok, no); if (p) p.then(ok, no) })
    const d = new Float32Array(audio.length)
    for (let c = 0; c < audio.numberOfChannels; c++) { const x = audio.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] += x[i] / audio.numberOfChannels }
    const rms = speechLevel(d, audio.sampleRate)
    if (!rms) return url
    const g = Math.max(MIN_GAIN, Math.min(MAX_GAIN, TARGET / rms))
    for (let i = 0; i < d.length; i++) {
      const y = d[i] * g, a = Math.abs(y)
      d[i] = a <= KNEE ? y : Math.sign(y) * (KNEE + (1 - KNEE) * Math.tanh((a - KNEE) / (1 - KNEE)))   // мягкий потолок, без треска
    }
    return URL.createObjectURL(wav(d, audio.sampleRate))
  }

  window.LHLoud = url => {
    if (!OAC || !/^(https?:|\/|\.)/.test(url)) return Promise.resolve(url)
    if (!cache.has(url)) cache.set(url, level(url).catch(e => { console.warn('loud', e); cache.delete(url); return url }))
    return cache.get(url)
  }
})()
