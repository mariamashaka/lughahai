// Runs first on every game page.
// 1) Who is playing: the account owner, or a guest of this account. A guest's game values are stored
//    under lh_p.<guest id>.<name>, so the game pages keep using the plain lh_* names.
// 2) Records when each game value (lh_*) was last changed on this device,
//    so learn/sync.js can keep it in step with the player's account. Device-only settings are skipped.
(function () {
  var SKIP = { lh_lang: 1, lh_sfx: 1, lh_sync_ts: 1, lh_sync_last: 1, lh_player: 1, lh_ui_ru: 1 }
  // values that belong to one player (everything else is shared by the device)
  var OWN = /^lh_(profile$|done_|progress_|hud_|choices_|practice|errs_|review_|hudcmd_|hungerseen_|mapat$|lesson)/
  var S = Storage.prototype, rawSet = S.setItem, rawRem = S.removeItem, rawGet = S.getItem
  var early = {}                              // keys written before the first pull (start-up defaults)
  window.__lhSync = { pulled: false, early: early, raw: { set: rawSet, rem: rawRem, get: rawGet } }

  function raw(k) { try { return rawGet.call(localStorage, k) } catch (e) { return null } }
  function guest() { return raw('lh_player') || '' }              // '' = the account owner
  function prefix(id) { return id ? 'lh_p.' + id + '.' : '' }
  function real(store, k) { return store === localStorage && typeof k === 'string' && OWN.test(k) ? prefix(guest()) + k : k }
  function names() { var out = []; try { for (var i = 0; i < localStorage.length; i++) out.push(localStorage.key(i)) } catch (e) {} return out }
  function profile(key) { try { var p = JSON.parse(raw(key) || 'null'); return p && p.name ? p : null } catch (e) { return null } }

  window.LHPlayers = {
    current: guest,
    owner: function () { return profile('lh_profile') },
    // guests that already have a name and a look
    guests: function () {
      return names().map(function (k) { var m = /^lh_p\.([a-z0-9]+)\.lh_profile$/.exec(k); var p = m && profile(k); return p ? { id: m[1], profile: p } : null })
        .filter(Boolean).sort(function (a, b) { return a.id < b.id ? -1 : 1 })
    },
    newId: function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 5) },
    pick: function (id) {
      try { if (id) rawSet.call(localStorage, 'lh_player', id); else rawRem.call(localStorage, 'lh_player') } catch (e) {}
      try { sessionStorage.setItem('lh_picked', '1') } catch (e) {}
    },
    // a guest's values become '__del__', which learn/sync.js passes on to the account and other devices
    remove: function (id) {
      if (!id) return
      names().forEach(function (k) { if (k.indexOf(prefix(id)) === 0) localStorage.setItem(k, '__del__') })
      try { if (guest() === id) rawRem.call(localStorage, 'lh_player') } catch (e) {}
    },
    picked: function () { try { return sessionStorage.getItem('lh_picked') === '1' } catch (e) { return true } },
    // plain names of the current player's values
    keys: function () {
      var pre = prefix(guest())
      return names().map(function (k) { return k.indexOf(pre) === 0 ? k.slice(pre.length) : '' }).filter(function (k) { return OWN.test(k) })
    }
  }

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
  S.getItem = function (k) { return rawGet.call(this, real(this, k)) }
  S.setItem = function (k, v) { var r = real(this, k); rawSet.call(this, r, v); if (this === localStorage && game(r)) stamp(r) }
  S.removeItem = function (k) { var r = real(this, k); rawRem.call(this, r); if (this === localStorage && game(r)) stamp(r) }
})()
