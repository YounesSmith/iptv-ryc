/* IPTV RYC — accès au service : codes Xtream ou lien M3U, téléchargement et cache de la liste */
var Api = (function () {
  var pl = null;           // liste active
  var data = null;         // { liveCats, live, vodCats, vod, serCats, series }
  var account = null;      // infos du compte (Xtream)
  var net = {};            // cache réseau de la session (fiches, guide)

  var ADULT = /(adult|adulte|xxx|\+ ?18|18 ?\+|porn|erotic|érotique|for adults)/i;

  function normServer(s) {
    s = String(s || '').trim();
    if (!s) return '';
    if (!/^https?:\/\//i.test(s)) s = 'http://' + s;
    s = s.replace(/\/(player_api\.php|get\.php|panel_api\.php|xmltv\.php|c\/?).*$/i, '');
    return s.replace(/\/+$/, '');
  }
  function base() { return normServer(pl.server); }
  function enc(s) { return encodeURIComponent(s); }
  function apiUrl(action, extra, p) {
    p = p || pl;
    var u = normServer(p.server) + '/player_api.php?username=' + enc(p.user) + '&password=' + enc(p.pass);
    if (action) u += '&action=' + action;
    if (extra) for (var k in extra) u += '&' + k + '=' + enc(extra[k]);
    return u;
  }
  function use(p) { pl = p; data = null; account = null; net = {}; }
  function current() { return pl; }
  function isAdult(name) { return ADULT.test(name || ''); }
  function arr(v) { return Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.keys(v).map(function (k) { return v[k]; }) : []); }

  /* ---------- Vérification des codes (sans rien enregistrer) ---------- */
  function test(p) {
    if (p.type === 'm3u') {
      return U.http(p.url, { timeout: 60000 }).then(function (t) {
        if (t.indexOf('#EXT') === -1) { var e = new Error('Ce lien ne contient pas de liste M3U valide'); e.code = 'format'; throw e; }
        return { m3u: true, count: (t.match(/#EXTINF/g) || []).length };
      });
    }
    return U.json(apiUrl(null, null, p), { timeout: 20000 }).then(function (r) {
      if (!r || !r.user_info) { var e = new Error('Réponse inattendue du serveur'); e.code = 'format'; throw e; }
      if (String(r.user_info.auth) !== '1') { var e2 = new Error('Identifiants refusés par le serveur'); e2.code = 'auth'; throw e2; }
      return r;
    }, function (e) {
      if (e.empty) { var e3 = new Error('Identifiants refusés par le serveur (réponse vide)'); e3.code = 'auth'; throw e3; }
      if (e.status === 0 || e.status === -1) { var e4 = new Error('Le serveur ne répond pas'); e4.code = 'net'; throw e4; }
      throw e;
    });
  }
  function login() { return test(pl).then(function (r) { if (!r.m3u) account = r; return r; }); }
  function getAccount() { return account; }

  /* ---------- Normalisation ---------- */
  function nLive(s) {
    return { kind: 'live', id: s.stream_id, name: s.name || 'Sans nom', icon: s.stream_icon, num: s.num, cat: String(s.category_id), epgId: s.epg_channel_id, archive: s.tv_archive == 1, archiveDays: Number(s.tv_archive_duration || 0), added: Number(s.added || 0) };
  }
  function nVod(s) {
    return { kind: 'movie', id: s.stream_id, name: s.name || 'Sans nom', icon: s.stream_icon || s.cover, cat: String(s.category_id),
      ext: s.container_extension || 'mp4', rating: s.rating, added: Number(s.added || 0), year: s.year || '' };
  }
  function nSeries(s) {
    return { kind: 'series', id: s.series_id, name: s.name || 'Sans nom', icon: s.cover, cat: String(s.category_id), rating: s.rating, plot: s.plot,
      genre: s.genre, year: (s.releaseDate || s.release_date || '').slice(0, 4), added: Number(s.last_modified || 0) };
  }
  function nCats(list) { return arr(list).map(function (c) { return { id: String(c.category_id), name: c.category_name || 'Sans nom' }; }); }

  /* ---------- M3U ---------- */
  function attr(line, name) { var m = line.match(new RegExp(name + '="([^"]*)"', 'i')); return m ? m[1] : ''; }
  function parseM3u(text) {
    var lines = text.split(/\r?\n/), out = { live: [], movie: [], series: [] }, cur = null, n = 0;
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i].trim();
      if (!l) continue;
      if (l.indexOf('#EXTINF') === 0) {
        var comma = l.lastIndexOf(',');
        cur = { name: (comma > -1 ? l.slice(comma + 1).trim() : '') || attr(l, 'tvg-name') || 'Sans nom', icon: attr(l, 'tvg-logo'), cat: attr(l, 'group-title') || 'Autres', epgId: attr(l, 'tvg-id') };
      } else if (l.charAt(0) !== '#' && cur) {
        cur.url = l; cur.id = 'm' + (n++);
        var kind = /\/movie\//i.test(l) ? 'movie' : (/\/series\//i.test(l) ? 'series' : 'live');
        if (kind === 'live' && /\.(mp4|mkv|avi)(\?|$)/i.test(l)) kind = 'movie';
        cur.kind = kind === 'series' ? 'episode' : kind;
        cur.num = out[kind].length + 1;
        out[kind].push(cur); cur = null;
      }
    }
    return out;
  }
  function catsFrom(list) {
    var seen = {}, cats = [];
    list.forEach(function (it) { if (!seen[it.cat]) { seen[it.cat] = 1; cats.push({ id: it.cat, name: it.cat }); } });
    return cats;
  }

  /* ---------- Téléchargement complet de la liste ----------
     step(key, state, info) : key = server | account | live | movie | series | epg ; state = run | ok | bad | wait */
  function sync(step, cancel) {
    var id = pl.id, d = {};
    function stop() { if (cancel && cancel.stop) { var e = new Error('Annulé'); e.cancel = true; throw e; } }
    function prog(key, label) {
      return function (loaded, total) {
        if (total) step(key, 'run', { pc: Math.round(loaded / total * 100), text: label + ' — chargement… ' + Math.round(loaded / total * 100) + ' %' });
        else step(key, 'run', { pc: -1, text: label + ' — chargement… ' + (loaded / 1048576).toFixed(1).replace('.', ',') + ' Mo' });
      };
    }
    function xhrHook(x) { if (cancel) cancel.xhr = x; }

    if (pl.type === 'm3u') {
      step('server', 'run');
      return U.http(pl.url, { timeout: 180000, onprogress: prog('live', 'Liste M3U'), xhr: xhrHook }).then(function (t) {
        stop();
        if (t.indexOf('#EXT') === -1) { var e = new Error('Ce lien ne contient pas de liste M3U valide'); e.step = 'account'; throw e; }
        step('server', 'ok'); step('account', 'ok', { text: 'Vérification de la liste' });
        var m = parseM3u(t);
        d = { live: m.live, liveCats: catsFrom(m.live), vod: m.movie, vodCats: catsFrom(m.movie), series: [], serCats: [], m3uEpisodes: m.series };
        step('live', 'ok', { count: m.live.length }); step('movie', 'ok', { count: m.movie.length }); step('series', 'ok', { count: m.series.length });
        step('epg', 'ok', { text: 'Guide TV — non disponible avec un lien M3U' });
        return save(id, d, null);
      });
    }

    step('server', 'run');
    return test(pl).then(function (acc) {
      stop();
      account = acc;
      step('server', 'ok'); step('account', 'ok', { acc: acc });
      step('live', 'run');
      return Promise.all([U.json(apiUrl('get_live_categories')), U.json(apiUrl('get_live_streams'), { timeout: 180000, onprogress: prog('live', 'Chaînes en direct'), xhr: xhrHook })]);
    }).then(function (r) {
      stop();
      d.liveCats = nCats(r[0]); d.live = arr(r[1]).map(nLive);
      step('live', 'ok', { count: d.live.length });
      step('movie', 'run');
      return Promise.all([U.json(apiUrl('get_vod_categories')), U.json(apiUrl('get_vod_streams'), { timeout: 300000, onprogress: prog('movie', 'Films'), xhr: xhrHook })]);
    }).then(function (r) {
      stop();
      d.vodCats = nCats(r[0]); d.vod = arr(r[1]).map(nVod);
      step('movie', 'ok', { count: d.vod.length });
      step('series', 'run');
      return Promise.all([U.json(apiUrl('get_series_categories')), U.json(apiUrl('get_series'), { timeout: 300000, onprogress: prog('series', 'Séries'), xhr: xhrHook })]);
    }).then(function (r) {
      stop();
      d.serCats = nCats(r[0]); d.series = arr(r[1]).map(nSeries);
      step('series', 'ok', { count: d.series.length });
      step('epg', 'ok', { text: 'Guide TV — prêt (chargé chaîne par chaîne)' });
      return save(id, d, account);
    });
  }

  function save(id, d, acc) {
    data = d;
    var ui = acc && acc.user_info;
    Store.setMeta(id, { updatedAt: Date.now(), live: d.live.length, movie: d.vod.length, series: d.series.length,
      exp: ui ? ui.exp_date : null, status: ui ? ui.status : null, max: ui ? ui.max_connections : null });
    return Promise.all(['live', 'liveCats', 'vod', 'vodCats', 'series', 'serCats', 'm3uEpisodes'].map(function (k) { return DB.put(id + ':' + k, d[k] || []); }))
      .then(function () { return d; });
  }

  /* Chargement depuis le cache local (instantané) */
  function load() {
    var id = pl.id, keys = ['live', 'liveCats', 'vod', 'vodCats', 'series', 'serCats', 'm3uEpisodes'];
    return Promise.all(keys.map(function (k) { return DB.get(id + ':' + k); })).then(function (v) {
      if (!v[0]) return false;
      data = {}; keys.forEach(function (k, i) { data[k] = v[i] || []; });
      return true;
    });
  }
  function hasData() { return !!data; }
  function needsSync() {
    var m = Store.meta(pl.id), s = Store.settings();
    if (!m) return true;
    return s.autoRefresh && (Date.now() - m.updatedAt) > s.refreshEvery * 86400000;
  }

  /* ---------- Accès aux listes (depuis la mémoire) ---------- */
  function withCounts(cats, items) {
    var c = {}; items.forEach(function (s) { c[s.cat] = (c[s.cat] || 0) + 1; });
    var hide = Store.settings().hideAdult;
    return cats.filter(function (x) { return !(hide && isAdult(x.name)); }).map(function (x) { return { id: x.id, name: x.name, count: c[x.id] || 0 }; });
  }
  function visible(items, cats) {
    if (!Store.settings().hideAdult) return items;
    var bad = {}; cats.forEach(function (c) { if (isAdult(c.name)) bad[c.id] = 1; });
    return items.filter(function (s) { return !bad[s.cat]; });
  }
  function sortList(list) {
    var m = Store.settings().sort;
    if (m === 'az') return list.slice().sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'fr'); });
    if (m === 'recent') return list.slice().sort(function (a, b) { return (b.added || 0) - (a.added || 0); });
    return list;
  }
  function inCat(items, cats, catId) {
    if (catId === '*') return sortList(visible(items, cats));
    if (catId === '__new') return visible(items, cats).slice().sort(function (a, b) { return (b.added || 0) - (a.added || 0); }).slice(0, 300);
    return sortList(items.filter(function (s) { return s.cat === String(catId); }));
  }
  function liveCats() { return withCounts(data.liveCats, data.live); }
  function liveIn(c) { return inCat(data.live, data.liveCats, c); }
  function vodCats() { return withCounts(data.vodCats, data.vod); }
  function vodIn(c) { return inCat(data.vod, data.vodCats, c); }
  function seriesCats() { return withCounts(data.serCats, data.series); }
  function seriesIn(c) { return inCat(data.series, data.serCats, c); }
  function counts() { return data ? { live: visible(data.live, data.liveCats).length, movie: visible(data.vod, data.vodCats).length, series: visible(data.series, data.serCats).length } : null; }
  function all(kind) {
    if (!data) return [];
    if (kind === 'live') return visible(data.live, data.liveCats);
    if (kind === 'movie') return visible(data.vod, data.vodCats);
    return visible(data.series, data.serCats);
  }
  function findLive(id) { if (!data) return null; for (var i = 0; i < data.live.length; i++) if (String(data.live[i].id) === String(id)) return data.live[i]; return null; }

  /* ---------- Fiches détaillées ---------- */
  function cached(key, fn) {
    if (net[key]) return Promise.resolve(net[key]);
    return fn().then(function (v) { net[key] = v; return v; });
  }
  function vodInfo(id) {
    if (pl.type === 'm3u') return Promise.resolve({});
    return cached('vi.' + id, function () {
      return U.json(apiUrl('get_vod_info', { vod_id: id })).then(function (r) {
        var i = (r && r.info) || {}, m = (r && r.movie_data) || {};
        return { plot: i.plot || i.description || '', cast: i.cast || i.actors || '', director: i.director || '', genre: i.genre || '',
          year: (i.releasedate || i.release_date || '').slice(0, 4), duration: i.duration || '', durationSecs: Number(i.duration_secs || 0), rating: i.rating || '',
          cover: i.movie_image || i.cover_big || '', backdrop: (i.backdrop_path && i.backdrop_path[0]) || '', ext: m.container_extension };
      });
    });
  }
  function seriesInfo(id) {
    return cached('si.' + id, function () {
      return U.json(apiUrl('get_series_info', { series_id: id })).then(function (r) {
        var info = (r && r.info) || {}, eps = (r && r.episodes) || {}, seasons = [];
        Object.keys(eps).sort(function (a, b) { return Number(a) - Number(b); }).forEach(function (sn) {
          var list = arr(eps[sn]).map(function (e) {
            var ei = e.info || {};
            return { kind: 'episode', id: e.id, season: Number(sn), num: Number(e.episode_num || 0), name: e.title || ('Épisode ' + e.episode_num),
              ext: e.container_extension || 'mp4', plot: ei.plot || '', duration: ei.duration || '', durationSecs: Number(ei.duration_secs || 0), icon: ei.movie_image || '', seriesId: id };
          }).sort(function (a, b) { return a.num - b.num; });
          if (list.length) seasons.push({ num: Number(sn), episodes: list });
        });
        return { plot: info.plot || '', cast: info.cast || '', genre: info.genre || '', year: (info.releaseDate || info.release_date || '').slice(0, 4),
          rating: info.rating || '', cover: info.cover || '', name: info.name || '', seasons: seasons };
      });
    });
  }

  /* ---------- Guide TV ---------- */
  function epg(streamId, limit) {
    if (pl.type === 'm3u') return Promise.resolve([]);
    limit = limit || 4;
    var key = 'epg.' + streamId + '.' + limit, c = net[key];
    if (c && Date.now() - c.at < 300000) return Promise.resolve(c.list);
    var off = (Number(Store.settings().epgOffset) || 0) * 3600;
    return U.json(apiUrl('get_short_epg', { stream_id: streamId, limit: limit }), { timeout: 12000 }).then(function (r) {
      var list = arr(r && r.epg_listings).map(function (e) {
        var st = Number(e.start_timestamp) || Date.parse(String(e.start).replace(' ', 'T')) / 1000;
        var en = Number(e.stop_timestamp) || Date.parse(String(e.end || e.stop).replace(' ', 'T')) / 1000;
        return { title: U.b64(e.title), desc: U.b64(e.description), start: st + off, end: en + off };
      }).filter(function (e) { return e.end * 1000 > Date.now() && e.end > e.start; });
      net[key] = { at: Date.now(), list: list };
      return list;
    }).catch(function () { return []; });
  }
  function shortEpg(id) { return epg(id, 4); }

  /* ---------- Replay (rattrapage) : programmes passés d'une chaîne ---------- */
  function canReplay() { return !!pl && pl.type !== 'm3u'; }
  // Les chaînes européennes (France, Belgique, Suisse, Luxembourg) sont affichées à l'heure de Paris
  var EU_RE = /(^|[^a-z])(fr|fra|france|french|be|bel|belgique|belgium|suisse|swiss|lux|luxembourg)([^a-z]|$)/i;
  function replayTz(ch) {
    if (!ch || !data) return '';
    var c = (data.liveCats || []).filter(function (x) { return x.id === ch.cat; })[0];
    return (EU_RE.test(c ? c.name : '') || EU_RE.test(ch.name || '')) ? 'fr' : '';
  }
  function lastSunday(y, m) { var d = new Date(Date.UTC(y, m + 1, 0)); return Date.UTC(y, m, d.getUTCDate() - d.getUTCDay(), 1) / 1000; }
  function parisOffset(t) { // en secondes : +1 h l'hiver, +2 h l'été
    var y = new Date(t * 1000).getUTCFullYear();
    return (t >= lastSunday(y, 2) && t < lastSunday(y, 9)) ? 7200 : 3600;
  }
  function replayShift(ch, t) {
    if (replayTz(ch) !== 'fr') return 0;
    return parisOffset(t) + new Date(t * 1000).getTimezoneOffset() * 60;
  }
  function replayDays(ch) { return ch && ch.archive ? Math.max(1, Math.min(14, ch.archiveDays || 3)) : 0; }
  function archiveEpg(ch) {
    if (!canReplay() || !ch.archive) return Promise.resolve([]);
    var key = 'arch.' + ch.id, c = net[key];
    if (c && Date.now() - c.at < 300000) return Promise.resolve(c.list);
    var now = Date.now() / 1000;
    var oldest = now - replayDays(ch) * 86400;
    return U.json(apiUrl('get_simple_data_table', { stream_id: ch.id }), { timeout: 20000 }).then(function (r) {
      var list = arr(r && r.epg_listings).map(function (e) {
        var st = Number(e.start_timestamp) || Date.parse(String(e.start).replace(' ', 'T')) / 1000;
        var en = Number(e.stop_timestamp) || Date.parse(String(e.end || e.stop).replace(' ', 'T')) / 1000;
        // heure de début telle que le serveur la connaît (utilisée dans l'adresse du replay)
        var raw = String(e.start || '').replace('T', ' ');
        return { title: U.b64(e.title), desc: U.b64(e.description), start: st + replayShift(ch, st), end: en + replayShift(ch, en), utcStart: st, utcEnd: en, raw: raw,
          has: e.has_archive == 1 || e.has_archive === '1' || e.has_archive === true };
      }).filter(function (e) { return e.end > e.start && e.utcEnd < now && e.utcStart >= oldest; })
        .sort(function (a, b) { return a.start - b.start; });
      // certains serveurs n'indiquent pas has_archive : dans ce cas tout ce qui est dans la période de replay est disponible
      if (!list.some(function (e) { return e.has; })) list.forEach(function (e) { e.has = true; });
      net[key] = { at: Date.now(), list: list };
      return list;
    }).catch(function () { return []; });
  }
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function replayUrl(ch, prog) {
    var b = base(), u = enc(pl.user), p = enc(pl.pass);
    var dur = Math.max(1, Math.ceil((prog.utcEnd - prog.utcStart) / 60));
    var m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/.exec(prog.raw || ''), when;
    if (m) when = m[1] + '-' + m[2] + '-' + m[3] + ':' + m[4] + '-' + m[5];
    else { var d = new Date(prog.utcStart * 1000); when = d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) + ':' + two(d.getHours()) + '-' + two(d.getMinutes()); }
    return b + '/timeshift/' + u + '/' + p + '/' + dur + '/' + when + '/' + ch.id + '.ts';
  }
  function replayChannels() { return data ? visible(data.live, data.liveCats).filter(function (c) { return c.archive; }) : []; }

  /* ---------- Adresses de lecture ---------- */
  function streamUrl(item, fmt) {
    if (item.url) return item.url;
    var b = base(), u = enc(pl.user), p = enc(pl.pass);
    fmt = fmt || Store.settings().format;
    if (item.kind === 'live') return b + '/live/' + u + '/' + p + '/' + item.id + '.' + (fmt === 'm3u8' ? 'm3u8' : 'ts');
    if (item.kind === 'movie') return b + '/movie/' + u + '/' + p + '/' + item.id + '.' + (item.ext || 'mp4');
    if (item.kind === 'episode') return b + '/series/' + u + '/' + p + '/' + item.id + '.' + (item.ext || 'mp4');
    return '';
  }

  return { use: use, current: current, normServer: normServer, apiUrl: apiUrl, isAdult: isAdult, test: test, login: login, getAccount: getAccount,
    sync: sync, load: load, hasData: hasData, needsSync: needsSync, counts: counts, all: all, findLive: findLive,
    liveCats: liveCats, liveIn: liveIn, vodCats: vodCats, vodIn: vodIn, seriesCats: seriesCats, seriesIn: seriesIn,
    vodInfo: vodInfo, seriesInfo: seriesInfo, epg: epg, shortEpg: shortEpg, streamUrl: streamUrl,
    canReplay: canReplay, replayDays: replayDays, replayTz: replayTz, replayShift: replayShift, archiveEpg: archiveEpg, replayUrl: replayUrl, replayChannels: replayChannels };
})();
