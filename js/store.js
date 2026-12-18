/* IPTV RYC — sauvegarde locale (listes, favoris, historique, reprise, réglages) */
var Store = (function () {
  var P = 'iptvryc.';
  function get(k, def) {
    try { var v = localStorage.getItem(P + k); return v == null ? def : JSON.parse(v); } catch (e) { return def; }
  }
  function set(k, v) {
    try { localStorage.setItem(P + k, JSON.stringify(v)); } catch (e) {
      // stockage plein : on allège l'historique et on réessaie
      try { localStorage.removeItem(P + 'hist.' + activeId()); localStorage.setItem(P + k, JSON.stringify(v)); } catch (e2) {}
    }
  }

  var DEFAULTS = {
    format: 'ts',          // ts | m3u8 : format du direct
    altFormat: true,       // essayer l'autre format en cas d'échec
    aspect: 'auto',        // auto | full | 169 | 43
    buffer: 'normal',      // low | normal | high
    autoNext: true,        // épisode suivant automatique
    resume: true,          // reprendre là où je me suis arrêté
    infoDelay: 5,          // secondes d'affichage du bandeau
    clock24: true,         // format de l'heure
    sort: 'provider',      // provider | az | recent
    autoRefresh: true,     // actualisation automatique des listes
    refreshEvery: 1,       // jours
    startup: 'home',       // home | last
    epgOffset: 0,          // décalage du guide en heures
    hideAdult: true,       // catégories adultes masquées
    pin: '0000'            // code parental
  };

  function settings() { var s = get('settings', {}); for (var k in DEFAULTS) if (!(k in s)) s[k] = DEFAULTS[k]; return s; }
  function setSetting(k, v) { var s = settings(); s[k] = v; set('settings', s); }

  function playlists() { return get('playlists', []); }
  function savePlaylists(l) { set('playlists', l); }
  function activeId() { return get('active', null); }
  function setActive(id) { set('active', id); }
  function active() {
    var id = activeId(), l = playlists();
    for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i];
    return l[0] || null;
  }
  function addPlaylist(p) {
    var l = playlists();
    p.id = p.id || ('pl' + Date.now());
    var found = false;
    for (var i = 0; i < l.length; i++) if (l[i].id === p.id) { l[i] = p; found = true; }
    if (!found) l.push(p);
    savePlaylists(l); setActive(p.id);
    return p;
  }
  function removePlaylist(id) {
    savePlaylists(playlists().filter(function (p) { return p.id !== id; }));
    DB.delPrefix(id + ':');
    ['fav.', 'hist.', 'pos.', 'meta.', 'last.'].forEach(function (k) { try { localStorage.removeItem(P + k + id); } catch (e) {} });
    if (activeId() === id) setActive(playlists()[0] ? playlists()[0].id : null);
  }

  // Favoris : { "live:123": {kind, id, name, icon, ...} }
  function favs() { return get('fav.' + activeId(), {}); }
  function isFav(kind, id) { return !!favs()[kind + ':' + id]; }
  function toggleFav(item) {
    var f = favs(), k = item.kind + ':' + item.id;
    if (f[k]) delete f[k]; else { item.addedAt = Date.now(); f[k] = item; }
    set('fav.' + activeId(), f);
    return !!f[k];
  }
  function favList(kind) {
    var f = favs(), out = [];
    for (var k in f) if (!kind || f[k].kind === kind) out.push(f[k]);
    return out.sort(function (a, b) { return (b.addedAt || 0) - (a.addedAt || 0); });
  }

  // Historique (récemment regardés)
  function history() { return get('hist.' + activeId(), []); }
  function pushHistory(item) {
    var h = history().filter(function (x) { return !(x.kind === item.kind && String(x.id) === String(item.id)); });
    item.at = Date.now();
    h.unshift(item);
    set('hist.' + activeId(), h.slice(0, 60));
  }
  function clearHistory() { set('hist.' + activeId(), []); set('pos.' + activeId(), {}); }

  // Reprise de lecture : { "movie:12": {t, d} }
  function positions() { return get('pos.' + activeId(), {}); }
  function getPos(kind, id) { return positions()[kind + ':' + id] || null; }
  function setPos(kind, id, t, d) {
    var p = positions(), k = kind + ':' + id;
    if (d && t > d - 90) delete p[k];            // fini : on efface
    else if (t > 30) p[k] = { t: Math.floor(t), d: Math.floor(d || 0), at: Date.now() };
    set('pos.' + activeId(), p);
  }

  function lastChannel() { return get('last.' + activeId(), null); }
  function setLastChannel(c) { set('last.' + activeId(), c); }

  // Infos de la liste téléchargée (compteurs, date de mise à jour)
  function meta(id) { return get('meta.' + (id || activeId()), null); }
  function setMeta(id, m) { set('meta.' + id, m); }

  return { meta: meta, setMeta: setMeta, settings: settings, setSetting: setSetting, playlists: playlists, active: active, activeId: activeId, setActive: setActive,
    addPlaylist: addPlaylist, removePlaylist: removePlaylist, isFav: isFav, toggleFav: toggleFav, favList: favList,
    history: history, pushHistory: pushHistory, clearHistory: clearHistory, getPos: getPos, setPos: setPos,
    lastChannel: lastChannel, setLastChannel: setLastChannel };
})();

/* Cache des listes (IndexedDB : peut contenir des dizaines de milliers de films) */
var DB = (function () {
  var db = null, mem = {};
  function open() {
    if (db) return Promise.resolve(db);
    return new Promise(function (res) {
      try {
        var r = indexedDB.open('iptvryc', 1);
        r.onupgradeneeded = function () { r.result.createObjectStore('kv'); };
        r.onsuccess = function () { db = r.result; res(db); };
        r.onerror = function () { res(null); };
      } catch (e) { res(null); }
    });
  }
  function tx(mode, fn) {
    return open().then(function (d) {
      if (!d) return null;
      return new Promise(function (res) {
        try { var t = d.transaction('kv', mode), st = t.objectStore('kv'), out = fn(st); t.oncomplete = function () { res(out && out.result); }; t.onerror = function () { res(null); }; }
        catch (e) { res(null); }
      });
    });
  }
  function get(k) {
    if (k in mem) return Promise.resolve(mem[k]);
    return tx('readonly', function (st) { return st.get(k); }).then(function (v) { if (v != null) mem[k] = v; return v; });
  }
  function put(k, v) { mem[k] = v; return tx('readwrite', function (st) { st.put(v, k); }); }
  function delPrefix(p) {
    for (var k in mem) if (k.indexOf(p) === 0) delete mem[k];
    return tx('readwrite', function (st) { st.delete(IDBKeyRange.bound(p, p + '\uffff')); });
  }
  function clearMem() { mem = {}; }
  return { get: get, put: put, delPrefix: delPrefix, clearMem: clearMem };
})();
