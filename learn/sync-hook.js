// Runs first on every game page. Records when each game value (lh_*) was last changed on this device,
// so learn/sync.js can keep it in step with the player's account. Device-only settings are skipped.
(function () {
  var SKIP = { lh_lang: 1, lh_sfx: 1, lh_sync_ts: 1, lh_sync_last: 1 }
  var S = Storage.prototype, rawSet = S.setItem, rawRem = S.removeItem, rawGet = S.getItem
  var early = {}                              // keys written before the first pull (start-up defaults)
  window.__lhSync = { pulled: false, early: early, raw: { set: rawSet, rem: rawRem, get: rawGet } }
  function game(k) { return typeof k === 'string' && k.indexOf('lh_') === 0 && !SKIP[k] }
  function stamp(k) {
    try {
      var t = JSON.parse(rawGet.call(localStorage, 'lh_sync_ts') || '{}')
      t[k] = Date.now()
      rawSet.call(localStorage, 'lh_sync_ts', JSON.stringify(t))
      if (!window.__lhSync.pulled) early[k] = 1
      window.dispatchEvent(new Event('lh-dirty'))
    } catch (e) {}
  }
  S.setItem = function (k, v) { rawSet.call(this, k, v); if (this === localStorage && game(k)) stamp(k) }
  S.removeItem = function (k) { rawRem.call(this, k); if (this === localStorage && game(k)) stamp(k) }
})()
