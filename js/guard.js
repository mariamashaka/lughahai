// Lugha Hai: safety net for a page that does not load.
// The page calls LHReady() when its main content is on screen.
// An error before that: reset the saved view settings and reload once.
// Still not ready: show a message with a "try again" button.
// Login, drafts and game progress are never touched.
(function () {
  var WAIT = 10000, TRIED = 'lh_guard_tried'
  var ready = false, timer = null, box = null

  function resetView() {
    try {
      Object.keys(localStorage).forEach(function (k) {
        if (k === 'lh_lang' || k.indexOf('lh_zone_') === 0) localStorage.removeItem(k)
      })
    } catch (e) {}
  }

  function show() {
    if (ready || box) return
    if (!document.body) { document.addEventListener('DOMContentLoaded', show); return }
    box = document.createElement('div')
    box.id = 'lhGuard'
    box.setAttribute('role', 'alert')
    box.style.cssText = 'position:fixed;left:16px;right:16px;bottom:16px;z-index:9999;max-width:420px;margin:0 auto;padding:20px;text-align:center;background:#f7f3ec;color:#2d4a3e;border:2px solid #2d4a3e;border-radius:20px;box-shadow:0 8px 30px rgba(0,0,0,.25);font:16px/1.5 system-ui,sans-serif'
    var wa = 'https://wa.me/255756977282?text=' + encodeURIComponent('Lugha Hai: ukurasa haufunguki / page does not load: ' + location.href)
    box.innerHTML =
      '<div style="font-weight:700">Ukurasa haujafunguka.</div>' +
      '<div style="font-size:14px;margin-bottom:14px">The page did not load.</div>' +
      '<button type="button" style="background:#c4714a;color:#fff;border:0;border-radius:30px;padding:12px 26px;font:700 16px system-ui,sans-serif;cursor:pointer">Jaribu tena · Try again</button>' +
      '<div style="font-size:14px;margin-top:14px"><a href="' + wa + '" target="_blank" rel="noopener" style="color:#2d4a3e">Tuandikie WhatsApp · Write to us</a></div>'
    box.querySelector('button').onclick = function () { resetView(); location.reload() }
    document.body.appendChild(box)
  }

  function onError() {
    if (ready) return
    // a short pause: an error in a decoration must not reload a page that is about to be ready
    setTimeout(function () {
      if (ready) return
      try {
        if (!sessionStorage.getItem(TRIED)) {
          sessionStorage.setItem(TRIED, '1')
          resetView()
          location.reload()
          return
        }
      } catch (e) {}
      show()
    }, 1500)
  }

  window.addEventListener('error', onError)
  window.addEventListener('unhandledrejection', onError)
  timer = setTimeout(show, WAIT)

  window.LHReady = function () {
    ready = true
    clearTimeout(timer)
    if (box) { box.remove(); box = null }
    try { sessionStorage.removeItem(TRIED) } catch (e) {}
  }
})()
