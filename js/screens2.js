/* IPTV RYC — écrans (2/2) : fiches, favoris, recherche, guide TV, paramètres, diagnostic */
(function (S) {
  var esc = U.esc, H = S.H;

  function durTxt(d) {
    if (!d) return '';
    var m = String(d).match(/^(\d+):(\d+)(?::(\d+))?$/);
    var mins = m ? Number(m[1]) * 60 + Number(m[2]) : Number(d) || 0;
    if (!mins) return String(d);
    return mins >= 60 ? Math.floor(mins / 60) + ' h ' + U.pad(mins % 60) + ' min' : mins + ' min';
  }
  function minsTxt(d) { var m = String(d || '').match(/^(\d+):(\d+)/); return m ? (Number(m[1]) * 60 + Number(m[2])) + ' min' : ''; }
  function rate(r) { return r && Number(r) > 0 ? Number(r).toFixed(1).replace('.', ',') + ' / 10' : ''; }
  function pills(list) { return list.filter(function (x) { return x[1]; }).map(function (x) { return '<span class="pill">' + I(x[0], 30) + esc(x[1]) + '</span>'; }).join(''); }

  /* ================= Fiche film ================= */
  S.movieDetail = function (it) {
    var node, info = { loading: true };
    function draw(sel) {
      var pos = Store.getPos('movie', it.id), fav = Store.isFav('movie', it.id), cover = info.cover || it.icon;
      node.innerHTML = '<div class="detail"><div class="bgtint" style="' + U.img(cover) + '"></div><div class="left"><div class="cover" style="' + U.img(cover) + '"></div></div><div class="body">' +
        '<h1>' + esc(it.name) + '</h1><div class="meta">' + pills([['calendar', info.year || it.year], ['clock', durTxt(info.duration)], ['mask', info.genre], ['starf', rate(info.rating || it.rating)]]) + '</div>' +
        '<div class="plot">' + esc(info.plot || (info.loading ? 'Chargement du résumé…' : 'Pas de résumé disponible.')) + '</div>' +
        (info.cast ? '<div class="credit">' + I('users', 34) + '<b>Avec :</b> ' + esc(info.cast) + '</div>' : '') +
        (info.director ? '<div class="credit">' + I('film', 34) + '<b>Réalisé par :</b> ' + esc(info.director) + '</div>' : '') +
        '<div class="actions">' + (pos ? '<span class="btn primary focusable" data-zone="b" data-act="resume">' + I('play', 32) + 'Reprendre à ' + U.dur(pos.t) + '</span>' : '') +
        '<span class="btn ' + (pos ? '' : 'primary') + ' focusable" data-zone="b" data-act="play">' + I(pos ? 'playo' : 'play', 32) + (pos ? 'Lire depuis le début' : 'Lire le film') + '</span>' +
        '<span class="btn focusable" data-zone="b" data-act="fav">' + I(fav ? 'starf' : 'star', 32) + (fav ? 'Retirer des favoris' : 'Ajouter aux favoris') + '</span></div></div></div>';
      if (document.body.contains(node)) Nav.first(sel ? '[data-act="' + sel + '"]' : null);
    }
    function sel() { var f = Nav.get(); return f && f.getAttribute('data-act'); }
    return {
      name: 'movie', tab: 'movie', hints: [H.ok('= Choisir'), H.back('= Retour')],
      render: function (n) {
        node = n; draw();
        Api.vodInfo(it.id).then(function (i) { info = i; if (i.ext) it.ext = i.ext; draw(sel()); }, function () { info = {}; draw(sel()); });
      },
      onShow: function () { draw(); },
      onEnter: function (el) {
        var a = el.getAttribute('data-act'), pos = Store.getPos('movie', it.id);
        if (a === 'fav') { var on = Store.toggleFav({ kind: 'movie', id: it.id, name: it.name, icon: it.icon, ext: it.ext, rating: it.rating, url: it.url, year: it.year }); U.toast(on ? '★ Ajouté aux favoris' : 'Retiré des favoris'); draw('fav'); return; }
        var item = { kind: 'movie', id: it.id, name: it.name, icon: info.cover || it.icon, ext: it.ext, url: it.url, year: info.year || it.year };
        Player.open(item, { startAt: a === 'resume' && pos ? pos.t : 0, onClose: function () { draw(); } });
      }
    };
  };

  /* ================= Fiche série ================= */
  S.seriesDetail = function (it) {
    var node, info = null, season = 0;
    function flat() { var all = []; if (info) info.seasons.forEach(function (s) { all = all.concat(s.episodes); }); return all; }
    function nextUp() {
      if (!info || !info.seasons.length) return null;
      var all = flat(), h = Store.history().filter(function (x) { return x.kind === 'episode' && String(x.seriesId) === String(it.id); })[0];
      if (!h) return 0;
      var idx = 0; all.forEach(function (e, i) { if (String(e.id) === String(h.id)) idx = i; });
      if (!Store.getPos('episode', all[idx].id) && idx < all.length - 1) idx++;
      return idx;
    }
    function draw(focusSel) {
      var fav = Store.isFav('series', it.id), cover = (info && info.cover) || it.icon, nu = nextUp(), all = flat();
      var label = nu === null ? 'Lire l\'épisode' : (nu === 0 && !Store.history().some(function (x) { return String(x.seriesId) === String(it.id); }) ? 'Lire l\'épisode 1' : 'Continuer S' + all[nu].season + ' É' + all[nu].num);
      var seasonsHTML = '', epsHTML;
      if (info && info.seasons.length) {
        seasonsHTML = '<div class="seasons">' + info.seasons.map(function (s, i) {
          return '<span class="season focusable' + (i === season ? ' active remember' : '') + '" data-zone="seasons" data-s="' + i + '">Saison ' + s.num + '</span>';
        }).join('') + '</div>';
        epsHTML = '<div class="eps scroller">' + info.seasons[season].episodes.map(function (e, i) {
          var p = Store.getPos('episode', e.id), pc = p && p.d ? Math.round(p.t / p.d * 100) : 0;
          return '<div class="ep focusable" data-zone="eps" data-e="' + i + '"><span class="en">É' + e.num + '</span><span class="et">' + esc(e.name) + '</span>' +
            '<span class="ed">' + esc(minsTxt(e.duration)) + '</span>' + (pc ? '<span class="eprog"><div style="width:' + pc + '%"></div></span><span class="epc">' + pc + ' %</span>' : '<span style="width:228px"></span>') +
            '<span class="eplay">' + I('play', 22) + '</span></div>';
        }).join('') + '</div>';
      } else epsHTML = '<div class="empty">' + (info ? 'Aucun épisode disponible.' : 'Chargement des épisodes…') + '</div>';
      node.innerHTML = '<div class="detail series"><div class="bgtint" style="' + U.img(cover) + '"></div><div class="left"><div class="cover" style="' + U.img(cover) + '"></div>' +
        '<span class="btn primary focusable" data-zone="lb" data-act="cont">' + I('play', 30) + esc(label) + '</span>' +
        '<span class="btn focusable" data-zone="lb" data-act="fav">' + I(fav ? 'starf' : 'plus', 30) + (fav ? 'Dans mes favoris' : 'Ajouter aux favoris') + '</span></div>' +
        '<div class="body"><h1>' + esc((info && info.name) || it.name) + '</h1><div class="meta">' + pills([['calendar', (info && info.year) || it.year], ['layers', (info && info.genre) || it.genre], ['starf', rate((info && info.rating) || it.rating)]]) + '</div>' +
        '<div class="plot" style="max-height:126px;margin-bottom:16px">' + esc((info && info.plot) || it.plot || '') + '</div>' + seasonsHTML + epsHTML + '</div></div>';
      if (document.body.contains(node)) Nav.first(focusSel || '[data-act="cont"]');
    }
    function playIdx(idx) {
      var all = flat(), e = all[idx], p = Store.getPos('episode', e.id);
      Player.open(e, { list: all, index: idx, seriesName: (info && info.name) || it.name, startAt: p ? p.t : 0, onClose: function (last) {
        if (last) info.seasons.forEach(function (x, i) { if (x.num === last.season) season = i; });
        var k = -1; if (last) info.seasons[season].episodes.forEach(function (x, i) { if (String(x.id) === String(last.id)) k = i; });
        draw(k > -1 ? '[data-e="' + k + '"]' : null);
      } });
    }
    return {
      name: 'seriesDetail', tab: 'series', hints: [H.ok('= Choisir'), H.arrows('◀ ▶', '= Saisons'), H.back('= Retour')],
      render: function (n) {
        node = n; draw();
        Api.seriesInfo(it.id).then(function (i) {
          info = i;
          var nu = nextUp(); if (nu !== null && flat()[nu]) info.seasons.forEach(function (s, k) { if (s.num === flat()[nu].season) season = k; });
          draw();
        }, function (e) { info = { seasons: [] }; draw(); U.toast('Épisodes indisponibles : ' + e.message); });
      },
      onShow: function () { draw(); },
      onFocus: function (el) {
        var s = el.getAttribute('data-s');
        if (s !== null && Number(s) !== season) { season = Number(s); draw('[data-s="' + s + '"]'); }
      },
      onEnter: function (el) {
        var a = el.getAttribute('data-act');
        if (a === 'fav') { var on = Store.toggleFav({ kind: 'series', id: it.id, name: it.name, icon: it.icon, rating: it.rating, year: it.year }); U.toast(on ? '★ Ajoutée aux favoris' : 'Retirée des favoris'); draw('[data-act="fav"]'); return; }
        if (a === 'cont') { var nu = nextUp(); if (nu !== null) playIdx(nu); return; }
        if (el.getAttribute('data-s') !== null) { Nav.first('[data-e="0"]'); return; }
        var e = el.getAttribute('data-e');
        if (e !== null) { var off = 0; for (var i = 0; i < season; i++) off += info.seasons[i].episodes.length; playIdx(off + Number(e)); }
      }
    };
  };

  /* ================= Favoris / Récemment regardés ================= */
  function gridScreen(name, crumb, getList, emptyMsg) {
    var node, items = [];
    function draw() {
      items = getList();
      var html = '';
      [['live', 'Chaînes', 'live'], ['movie', 'Films', 'film'], ['series', 'Séries', 'series'], ['episode', 'Épisodes', 'series']].forEach(function (g) {
        var part = []; items.forEach(function (x, i) { if (x.kind === g[0]) part.push(i); });
        if (!part.length) return;
        html += '<div class="res-section">' + I(g[2], 36) + g[1] + ' (' + part.length + ')</div><div class="grid g7" style="margin-bottom:28px">' + part.map(function (i) {
          var x = items[i];
          if (x.kind === 'live') return S.posterHTML({ kind: 'live', name: x.name, icon: x.icon }, 'g' + g[0], i, { wide: true, label: (x.num ? x.num + ' · ' : '') + x.name });
          if (x.kind === 'episode') return S.posterHTML(x, 'g' + g[0], i, { label: (x.seriesName ? x.seriesName + ' · ' : '') + x.name });
          return S.posterHTML(x, 'g' + g[0], i);
        }).join('') + '</div>';
      });
      node.innerHTML = '<div class="search"><div class="res scroller" style="height:770px">' + (html || '<div class="empty">' + emptyMsg + '</div>') + '</div></div>';
      Nav.first();
    }
    return {
      name: name, crumb: crumb, hints: [H.ok('= Ouvrir'), H.c('yellow', name === 'favs' ? '= Retirer' : '= Favori'), H.back('= Retour')],
      render: function (n) { node = n; draw(); },
      refresh: function () { draw(); }, onShow: function () { draw(); },
      onEnter: function (el) {
        var it = items[Number(el.getAttribute('data-i'))];
        if (it.kind === 'live') { var lives = items.filter(function (x) { return x.kind === 'live'; }); S.openItem(it, lives, lives.indexOf(it)); } else S.openItem(it);
      },
      onKey: function (k, el) {
        if (k === 'yellow' && el && el.classList.contains('poster')) {
          var it = items[Number(el.getAttribute('data-i'))];
          if (it.kind === 'episode') return true;
          var on = Store.toggleFav({ kind: it.kind, id: it.id, name: it.name, icon: it.icon, num: it.num, ext: it.ext, url: it.url, cat: it.cat, rating: it.rating });
          U.toast(on ? '★ Ajouté aux favoris' : 'Retiré des favoris');
          if (name === 'favs') draw();
          return true;
        }
        return false;
      }
    };
  }
  S.favorites = function () { return gridScreen('favs', 'Favoris', function () { return Store.favList('live').concat(Store.favList('movie'), Store.favList('series')); }, 'Aucun favori pour l\'instant.<br>Touche jaune sur une chaîne, ou « Ajouter aux favoris » dans la fiche d\'un film ou d\'une série.'); };
  S.recent = function () { return gridScreen('recent', 'Récemment regardés', function () { return Store.history(); }, 'Tu n\'as encore rien regardé.'); };

  /* ================= Recherche ================= */
  S.search = function () {
    var node, q = '', results = [], pools = null, t;
    function prep() {
      if (pools) return pools;
      function p(list) { return list.map(function (x) { return { it: x, n: U.norm(x.name) }; }); }
      pools = { live: p(Api.all('live')), movie: p(Api.all('movie')), series: p(Api.all('series')) };
      return pools;
    }
    function run() {
      var host = U.$('#res', node);
      if (q.trim().length < 2) { host.innerHTML = '<div class="empty">' + I('search', 80) + '<br>Tape au moins 2 lettres.<br>La recherche se fait pendant que tu écris.</div>'; results = []; return; }
      var p = prep(), words = U.norm(q).trim().split(/\s+/);
      function match(x) { for (var i = 0; i < words.length; i++) if (x.n.indexOf(words[i]) === -1) return false; return true; }
      function find(pool, max) { var out = []; for (var i = 0; i < pool.length && out.length < max; i++) if (match(pool[i])) out.push(pool[i].it); return out; }
      var L = find(p.live, 14), M = find(p.movie, 21), Se = find(p.series, 14);
      results = []; var html = '';
      function section(title, icon, list, wide) {
        if (!list.length) return;
        html += '<div class="res-section">' + I(icon, 36) + title + ' (' + list.length + (list.length >= 14 ? '+' : '') + ')</div><div class="grid g7" style="margin-bottom:28px">';
        list.forEach(function (it) {
          var i = results.length; results.push({ it: it, group: wide ? L : null });
          html += S.posterHTML(it, 'r' + icon, i, wide ? { wide: true, label: (it.num ? it.num + ' · ' : '') + it.name } : null);
        });
        html += '</div>';
      }
      section('Chaînes', 'live', L, true); section('Films', 'film', M); section('Séries', 'series', Se);
      host.innerHTML = html || '<div class="empty">Aucun résultat pour « ' + esc(q) + ' ».</div>';
      host.scrollTop = 0;
    }
    function bar() { U.$('#qf .val', node).innerHTML = q ? esc(q) : '<span class="ph">Nom d\'une chaîne, d\'un film, d\'une série…</span>'; }
    return {
      name: 'search', tab: 'search', hints: [H.ok('= Écrire / ouvrir'), H.c('red', '= Effacer'), H.back('= Retour')],
      render: function (n) {
        node = n;
        node.innerHTML = '<div class="search"><div class="bar"><div class="field focusable autofocus" id="qf" data-zone="bar">' + I('search', 36) + '<span class="val"></span></div></div><div class="res scroller" id="res"></div></div>';
        bar(); run(); Nav.first();
      },
      onEnter: function (el) {
        if (el.id === 'qf') {
          Kb.open({ field: el, value: q, onInput: function (v) { q = v; bar(); clearTimeout(t); t = setTimeout(run, 350); },
            onDone: function () { run(); var f = node.querySelector('.poster'); if (f) Nav.focus(f); } });
          return;
        }
        var r = results[Number(el.getAttribute('data-i'))];
        if (r) { if (r.it.kind === 'live') S.openItem(r.it, r.group, r.group.indexOf(r.it)); else S.openItem(r.it); }
      },
      onKey: function (k) { if (k === 'red') { q = ''; bar(); run(); Nav.first('#qf'); return true; } return false; }
    };
  };

  /* ================= Guide TV (grille) ================= */
  S.guide = function () {
    var node, chans = [], catId, top = 0, row = 0, winStart, focusT, epgs = {};
    var ROWS = 5, PXMIN = 11.7, WIN = 120;
    function floor30(t) { var d = new Date(t * 1000); d.setMinutes(d.getMinutes() < 30 ? 0 : 30, 0, 0); return d.getTime() / 1000; }
    function px(t) { return Math.round((t - winStart) / 60 * PXMIN); }
    function pickCat() {
      if (Store.favList('live').length) return '__fav';
      var c = Api.liveCats(); return c.length ? c[0].id : '*';
    }
    function catName() { if (catId === '__fav') return 'Favoris'; if (catId === '*') return 'Toutes les chaînes'; var n = ''; Api.liveCats().forEach(function (c) { if (c.id === catId) n = c.name; }); return n; }
    function loadChans() { chans = catId === '__fav' ? Store.favList('live') : Api.liveIn(catId); top = 0; row = 0; }
    function blocks(ch) {
      var list = epgs[ch.id];
      if (!list) return null;
      var end = winStart + WIN * 60, out = list.filter(function (e) { return e.end > winStart && e.start < end; });
      return out;
    }
    function draw() {
      var now = Date.now() / 1000, end = winStart + WIN * 60;
      var ruler = '';
      for (var t = winStart; t <= end; t += 1800) ruler += '<span class="tk" style="left:' + px(t) + 'px">' + U.hm(new Date(t * 1000)) + '</span><span class="tick" style="left:' + (px(t) - 2) + 'px"></span>';
      var rows = '';
      for (var r = top; r < Math.min(chans.length, top + ROWS); r++) {
        var ch = chans[r], bl = blocks(ch), inner = '';
        if (bl === null) inner = '<div class="g-p none focusable" data-zone="g" data-r="' + r + '" data-s="' + winStart + '" data-e="' + end + '" style="left:0;width:' + px(end) + 'px"><div class="pt">Chargement…</div></div>';
        else if (!bl.length) inner = '<div class="g-p none focusable" data-zone="g" data-r="' + r + '" data-s="' + winStart + '" data-e="' + end + '" style="left:0;width:' + (px(end) - 4) + 'px"><div class="pt">Pas d\'information de programme</div></div>';
        else inner = bl.map(function (e) {
          var l = Math.max(0, px(e.start)), w = Math.min(px(end), px(e.end)) - l - 6;
          return '<div class="g-p focusable' + (e.start <= now && e.end > now ? ' now' : '') + '" data-zone="g" data-r="' + r + '" data-s="' + e.start + '" data-e="' + e.end + '" style="left:' + l + 'px;width:' + Math.max(40, w) + 'px">' +
            '<div class="pt">' + esc(e.title) + '</div><div class="pm">' + U.hm(new Date(e.start * 1000)) + ' – ' + U.hm(new Date(e.end * 1000)) + '</div></div>';
        }).join('');
        rows += '<div class="g-row"><div class="g-ch"><span class="num">' + esc(ch.num || r + 1) + '</span><span class="lg" style="' + U.img(ch.icon) + '"></span><span class="nm">' + esc(ch.name) + '</span>' + (ch.archive && Api.canReplay() ? '<span class="g-rp">' + I('history', 22) + '</span>' : '') + '</div><div class="g-progs">' + inner + '</div></div>';
      }
      var nowX = now >= winStart && now <= end ? px(now) : -1;
      node.innerHTML = '<div class="guide"><div class="g-top"><div class="g-cat"><div class="gt">Guide TV</div><div class="gc">' + I('list', 30) + esc(catName()) + ' · ' + U.num(chans.length) + ' chaînes</div>' +
        '<div class="gc"><span class="key"></span>Jaune : changer de catégorie</div></div><div class="g-prev" id="gprev"></div></div>' +
        '<div class="g-ruler">' + ruler + '<div class="line"></div>' + (nowX >= 0 ? '<span class="g-now" style="left:' + nowX + 'px;top:auto;bottom:-6px;height:0"><span class="lbl">Maintenant</span></span>' : '') + '</div>' +
        '<div class="g-rows" id="grows">' + (chans.length ? rows : '<div class="empty">Aucune chaîne dans cette catégorie.</div>') +
        (nowX >= 0 && chans.length ? '<div style="position:absolute;top:0;bottom:0;width:4px;background:#D62839;left:' + (390 + nowX) + 'px;z-index:6"></div>' : '') + '</div></div>';
      focusBlock();
      fetchVisible();
    }
    function focusBlock() {
      var cands = U.$all('.g-p[data-r="' + row + '"]', node), best = null;
      cands.forEach(function (b) { if (Number(b.getAttribute('data-s')) <= focusT && Number(b.getAttribute('data-e')) > focusT) best = b; });
      if (!best && cands.length) best = cands[0];
      if (best) { Nav.focus(best, true); preview(best); }
    }
    function preview(b) {
      var ch = chans[Number(b.getAttribute('data-r'))], s = Number(b.getAttribute('data-s')), e = Number(b.getAttribute('data-e'));
      var ep = (epgs[ch.id] || []).filter(function (x) { return x.start === s; })[0];
      U.$('#gprev', node).innerHTML = '<div class="pimg" style="' + U.img(ch.icon) + '"></div><div style="min-width:0;flex:1"><div class="pt">' + esc(ep ? ep.title : ch.name) + '</div>' +
        '<div class="ph">' + I('monitor', 34) + (ep ? U.hm(new Date(s * 1000)) + ' – ' + U.hm(new Date(e * 1000)) + ' · ' : '') + esc((ch.num ? ch.num + ' · ' : '') + ch.name) + '</div>' +
        '<div class="pd">' + esc(ep && ep.desc ? ep.desc : (ep ? '' : 'Appuie sur OK pour regarder la chaîne.')) + '</div></div>';
    }
    function fetchVisible() {
      for (var r = top; r < Math.min(chans.length, top + ROWS); r++) (function (ch) {
        if (epgs[ch.id]) return;
        Api.epg(ch.id, 14).then(function (list) { epgs[ch.id] = list; if (document.body.contains(node)) draw(); });
      })(chans[r]);
    }
    function shiftTime(dir) {
      var nw = winStart + dir * 1800, min = floor30(Date.now() / 1000) - 1800;
      if (nw < min) return;
      winStart = nw; focusT = dir > 0 ? Math.max(focusT, winStart) : Math.min(focusT, winStart + WIN * 60 - 60); draw();
    }
    return {
      name: 'guide', tab: 'guide', hints: [H.ok('= Regarder'), H.arrows('◀ ▶', '= Heures'), H.arrows('▲ ▼', '= Chaînes'), H.c('green', '= Replay'), H.c('yellow', '= Catégorie'), H.back('= Accueil')],
      onFocus: function (el) {
        if (el.classList.contains('g-p')) { var r = Number(el.getAttribute('data-r')); if (r !== row) { row = r; } preview(el); }
      },
      render: function (n) {
        node = n; winStart = floor30(Date.now() / 1000); focusT = Date.now() / 1000;
        catId = pickCat(); loadChans(); draw();
      },
      onKey: function (k, el) {
        var inGrid = el && el.classList.contains('g-p');
        if (k === 'yellow') {
          var opts = [{ label: 'Favoris', value: '__fav' }, { label: 'Toutes les chaînes', value: '*' }].concat(Api.liveCats().map(function (c) { return { label: c.name, sub: U.num(c.count) + ' chaînes', value: c.id }; }));
          App.choose('Catégorie du guide', opts, catId).then(function (v) { if (v) { catId = v; loadChans(); draw(); } });
          return true;
        }
        if (k === 'green' && inGrid) {
          var gch = chans[Number(el.getAttribute('data-r'))];
          if (gch && gch.archive && Api.canReplay()) App.push(S.replay(gch)); else U.toast('Pas de replay pour cette chaîne');
          return true;
        }
        if (!inGrid) return false;
        if (k === 'down' || k === 'up' || k === 'chup' || k === 'chdown') {
          var step = k === 'down' ? 1 : k === 'up' ? -1 : (k === 'chdown' ? ROWS : -ROWS);
          var nr = Math.max(0, Math.min(chans.length - 1, row + step));
          if (nr === row && k === 'up') { Nav.focus(U.$('.navtab.current'), true); return true; }
          row = nr; if (row < top) top = row; if (row >= top + ROWS) top = row - ROWS + 1;
          draw(); return true;
        }
        if (k === 'left' || k === 'right') {
          var s = Number(el.getAttribute('data-s')), e = Number(el.getAttribute('data-e'));
          var sib = U.$all('.g-p[data-r="' + row + '"]', node), idx = sib.indexOf(el), nb = sib[idx + (k === 'right' ? 1 : -1)];
          if (nb) { focusT = Number(nb.getAttribute('data-s')) + 1; if (focusT < winStart) focusT = winStart; Nav.focus(nb, true); preview(nb); }
          else shiftTime(k === 'right' ? 1 : -1);
          if (k === 'right' && !nb && e > winStart + WIN * 60) focusT = s + 1;
          return true;
        }
        if (k === 'enter') {
          var ch = chans[Number(el.getAttribute('data-r'))];
          Player.open(ch, { list: chans, index: chans.indexOf(ch), onClose: function () { draw(); } });
          return true;
        }
        return false;
      }
    };
  };


  /* ================= Replay (rattrapage des programmes passés) ================= */
  S.replay = function (startCh) {
    var node, chans = [], cur = null, progs = [], days = [], day = 0, prog = null, loadId = 0;
    var JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
    var MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
    function dayStart(t) { var d = new Date(t * 1000); d.setHours(0, 0, 0, 0); return d.getTime() / 1000; }
    function dayLabel(i, t) {
      if (i === 0) return 'Aujourd\'hui'; if (i === 1) return 'Hier';
      var d = new Date(t * 1000); return JOURS[d.getDay()].charAt(0).toUpperCase() + JOURS[d.getDay()].slice(1) + ' ' + d.getDate() + ' ' + MOIS[d.getMonth()];
    }
    function chanHTML(it, i) {
      return '<div class="chan rc focusable' + (cur && String(cur.id) === String(it.id) ? ' playing' : '') + '" data-zone="rc" data-i="' + i + '">' +
        '<div class="num">' + esc(it.num || i + 1) + '</div><span class="vbar"></span><div class="lg" style="' + U.img(it.icon) + '"></div>' +
        '<div class="nm">' + esc(it.name) + '</div><span class="rdays">' + Api.replayDays(it) + ' j</span></div>';
    }
    function drawDays() {
      var now = Date.now() / 1000, n = cur ? Api.replayDays(cur) : 0; days = [];
      now += Api.replayShift(cur, now);
      for (var i = 0; i <= n; i++) days.push(dayStart(now) - i * 86400);
      U.$('#rd', node).innerHTML = days.map(function (t, i) { return '<span class="rday focusable' + (i === day ? ' active' : '') + '" data-zone="rd" data-d="' + i + '">' + esc(dayLabel(i, t)) + '</span>'; }).join('');
    }
    function drawProgs(focus) {
      var host = U.$('#rp', node), from = days[day], to = from + 86400;
      host.scrollTop = 0;
      if (!cur) { host.innerHTML = ''; return; }
      if (progs === null) { host.innerHTML = '<div class="empty">Chargement des programmes…</div>'; return; }
      var list = progs.filter(function (e) { return e.start >= from && e.start < to; }).reverse();
      if (!list.length) { host.innerHTML = '<div class="empty">Aucun programme disponible en replay pour ce jour.</div>'; info(null); return; }
      host.innerHTML = list.map(function (e, i) {
        return '<div class="rprog focusable' + (e.has ? '' : ' off') + '" data-zone="rp" data-p="' + progs.indexOf(e) + '">' +
          '<span class="rt">' + U.hm(new Date(e.start * 1000)) + '</span><span class="rn">' + esc(e.title || 'Programme') + '</span>' +
          (e.has ? '<span class="rico">' + I('play', 26) + '</span>' : '') + '</div>';
      }).join('');
      if (focus) Nav.focus(host.querySelector('.rprog'));
    }
    function info(e) {
      var box = U.$('#ri', node);
      if (!cur) { box.innerHTML = ''; return; }
      var head = '<div class="info-logo" style="' + U.img(cur.icon) + '"></div><div class="info-title">' + esc(cur.name) + '</div>' +
        '<div class="info-sub">Replay disponible sur ' + Api.replayDays(cur) + ' jour' + (Api.replayDays(cur) > 1 ? 's' : '') +
        (Api.replayTz(cur) === 'fr' ? ' · heures de France' : '') + '</div>';
      if (!e) { box.innerHTML = head + '<div class="epgbox"><span class="tag">Replay</span><div class="tm" style="margin-top:12px">Choisis un jour puis un programme.</div></div>'; return; }
      var d = new Date(e.start * 1000);
      box.innerHTML = head + '<div class="epgbox"><span class="tag">' + (e.has ? 'Replay' : 'Non disponible') + '</span><div class="ttl">' + esc(e.title) + '</div>' +
        '<div class="tm">' + esc(JOURS[d.getDay()]) + ' ' + d.getDate() + ' ' + MOIS[d.getMonth()] + ' · ' + U.hm(d) + ' – ' + U.hm(new Date(e.end * 1000)) + ' · ' + Math.round((e.end - e.start) / 60) + ' min</div>' +
        (e.desc ? '<div class="desc">' + esc(e.desc) + '</div>' : '') + '</div>' +
        (e.has ? '<div class="note" style="margin-top:14px">' + I('play', 26) + ' OK pour regarder depuis le début</div>' : '');
    }
    function pickChan(i, focusProgs) {
      cur = chans[i]; day = 0; progs = null;
      U.$all('.chan', node).forEach(function (el) { el.classList.toggle('playing', Number(el.getAttribute('data-i')) === i); });
      drawDays(); drawProgs(false); info(null);
      var id = ++loadId;
      Api.archiveEpg(cur).then(function (list) {
        if (id !== loadId || !document.body.contains(node)) return;
        progs = list;
        // premier jour qui a des programmes
        for (var k = 0; k < days.length; k++) { var f = days[k]; if (list.some(function (e) { return e.start >= f && e.start < f + 86400; })) { day = k; break; } }
        drawDays(); drawProgs(focusProgs);
        if (!focusProgs) info(null);
      });
    }
    function play(e) {
      if (!e.has) { U.toast('Ce programme n\'est pas disponible en replay'); return; }
      var d = new Date(e.start * 1000);
      var item = { kind: 'replay', id: cur.id + '_' + e.utcStart, name: e.title || cur.name, icon: cur.icon, url: Api.replayUrl(cur, e),
        sub: cur.name + ' · ' + JOURS[d.getDay()] + ' ' + d.getDate() + ' ' + MOIS[d.getMonth()] + ' · ' + U.hm(d) + ' – ' + U.hm(new Date(e.end * 1000)),
        durationSecs: Math.round(e.end - e.start) };
      Player.open(item, { startAt: 0, onClose: function () {} });
    }
    return {
      name: 'replay', tab: 'replay',
      hints: [H.ok('= Regarder'), H.arrows('◀ ▶', '= Chaînes / jours / programmes'), H.back('= Accueil')],
      render: function (n) {
        node = n;
        chans = Api.replayChannels();
        if (!Api.canReplay()) { node.innerHTML = '<div class="empty" style="margin-top:200px">Le replay n\'est possible qu\'avec une liste ajoutée par codes Xtream.</div>'; return; }
        if (!chans.length) { node.innerHTML = '<div class="empty" style="margin-top:200px">Aucune chaîne de ta liste ne propose le replay.<br>Si ton fournisseur vient de l\'activer, actualise la liste (touche rouge sur l\'accueil).</div>'; return; }
        node.innerHTML = '<div class="cols"><div class="col-cats panel withhead"><div class="head"><span class="ic">' + I('history', 44) + '</span>Replay</div><div class="scroller" id="rcl"></div></div>' +
          '<div class="col-list panel"><div class="rdays-bar" id="rd"></div><div class="scroller rprogs" id="rp"></div></div><div class="col-info panel" id="ri"></div></div>';
        prog = S.Progressive(U.$('#rcl', node), chans, chanHTML, 80);
        var start = 0;
        if (startCh) chans.forEach(function (c, i) { if (String(c.id) === String(startCh.id)) start = i; });
        prog.ensure(start);
        Nav.focus(node.querySelector('.chan[data-i="' + start + '"]'));
        pickChan(start, !!startCh);
      },
      onFocus: function (el) {
        if (el.classList.contains('chan')) { var i = Number(el.getAttribute('data-i')); prog.ensure(i); if (!cur || String(chans[i].id) !== String(cur.id)) { clearTimeout(this._t); this._t = setTimeout(function () { pickChan(i, false); }, 350); } }
        else if (el.classList.contains('rday')) { var d = Number(el.getAttribute('data-d')); if (d !== day) { day = d; U.$all('.rday', node).forEach(function (x) { x.classList.toggle('active', Number(x.getAttribute('data-d')) === day); }); drawProgs(false); info(null); } }
        else if (el.classList.contains('rprog')) info(progs[Number(el.getAttribute('data-p'))]);
      },
      onKey: function (k, el) {
        if (!el || !el.classList.contains('rprog') || (k !== 'down' && k !== 'up')) return false;
        var items = U.$all('.rprog', node), idx = items.indexOf(el);
        if (k === 'down') {
          if (idx < items.length - 1) { Nav.focus(items[idx + 1]); return true; }
          // fin de la journée : on passe au jour précédent (programmes plus anciens)
          if (day < days.length - 1) { day++; drawDays(); drawProgs(true); var f = node.querySelector('.rprog'); if (f) info(progs[Number(f.getAttribute('data-p'))]); }
          return true;
        }
        if (idx > 0) { Nav.focus(items[idx - 1]); return true; }
        var dEl = node.querySelector('.rday[data-d="' + day + '"]'); if (dEl) Nav.focus(dEl);
        return true;
      },
      onEnter: function (el) {
        if (el.classList.contains('chan')) { var i = Number(el.getAttribute('data-i')); if (!cur || String(chans[i].id) !== String(cur.id)) pickChan(i, true); else { var f = node.querySelector('.rprog'); if (f) Nav.focus(f); } return; }
        if (el.classList.contains('rday')) { var f2 = node.querySelector('.rprog'); if (f2) Nav.focus(f2); return; }
        if (el.classList.contains('rprog')) play(progs[Number(el.getAttribute('data-p'))]);
      }
    };
  };

  /* ================= Paramètres ================= */
  S.settings = function (startSec) {
    var node, sec = startSec || 'general';
    var MENU = [['general', 'settings', 'Général'], ['lists', 'list', 'Mes listes'], ['player', 'playo', 'Lecteur vidéo'], ['guide', 'live', 'Guide TV'],
      ['parental', 'lock', 'Contrôle parental'], ['diag', 'pulse', 'Diagnostic'], ['about', 'info', 'À propos']];
    var REFRESH = [[0, 'Désactivée'], [1, 'Chaque jour'], [3, 'Tous les 3 jours'], [7, 'Chaque semaine']];
    function seg(opts, val) { return '<div class="segc">' + opts.map(function (o) { return '<div class="' + (o[0] === val ? 'on' : '') + '">' + esc(o[1]) + '</div>'; }).join('') + '</div>'; }
    function tg(on) { return '<div class="toggle' + (on ? ' on' : '') + '"></div>'; }
    function dd(txt) { return '<div class="dd">' + esc(txt) + I('chevd', 30) + '</div>'; }
    function rowH(k, title, sub, ctrl, type) { return '<div class="srow focusable" data-zone="sr" data-k="' + k + '" data-type="' + type + '"><div class="sl"><b>' + esc(title) + '</b><span>' + esc(sub) + '</span></div>' + ctrl + '</div>'; }
    var SEGS = {
      sort: [['provider', 'Ordre du fournisseur'], ['az', 'A à Z'], ['recent', 'Ajout récent']],
      startup: [['home', 'Accueil'], ['last', 'Dernière chaîne regardée']],
      format: [['ts', 'TS'], ['m3u8', 'HLS']],
      aspect: [['auto', 'Automatique'], ['full', 'Plein écran'], ['169', '16:9'], ['43', '4:3']],
      hideAdult: [[true, 'Masquées'], [false, 'Visibles avec code']]
    };
    function panel() {
      var s = Store.settings(), html = '', title = '';
      MENU.forEach(function (m) { if (m[0] === sec) title = m[2]; });
      if (sec === 'general') {
        var rf = REFRESH.filter(function (r) { return r[0] === (s.autoRefresh ? s.refreshEvery : 0); })[0] || REFRESH[1];
        html = rowH('lang', 'Langue', 'Choisir la langue de l\'interface.', dd('Français'), 'act') +
          rowH('clock24', 'Format de l\'heure', 'Régler l\'affichage de l\'horloge et du guide.', dd(s.clock24 ? '24 h' : '12 h'), 'dd') +
          rowH('sort', 'Tri des listes', 'Choisir l\'ordre d\'affichage des chaînes, films et séries.', seg(SEGS.sort, s.sort), 'seg') +
          rowH('refresh', 'Actualisation automatique des listes', 'Mettre à jour les listes à l\'ouverture.', '<div style="display:flex;gap:20px;align-items:center">' + dd(rf[1]) + tg(s.autoRefresh) + '</div>', 'dd') +
          rowH('startup', 'Ouvrir au démarrage', 'Choisir l\'écran affiché à l\'ouverture.', seg(SEGS.startup, s.startup), 'seg') +
          rowH('clear', 'Vider le cache et l\'historique', 'Supprimer l\'historique de lecture et les positions de reprise.', '<div class="sbtn">Vider</div>', 'act');
      } else if (sec === 'lists') {
        var pl = Store.active(), m = Store.meta() || {};
        html = rowH('manage', 'Gérer mes listes', 'Ouvrir, actualiser, modifier ou supprimer tes listes (' + Store.playlists().length + ').', '<div class="sbtn blue">Ouvrir</div>', 'act') +
          rowH('add', 'Ajouter une liste', 'Codes Xtream ou lien M3U.', '<div class="sbtn blue">Ajouter</div>', 'act') +
          rowH('sync', 'Actualiser « ' + (pl ? pl.name : '') + ' » maintenant', 'Dernière mise à jour : ' + U.ago(m.updatedAt) + '.', '<div class="sbtn blue">Actualiser</div>', 'act') +
          rowH('editcur', 'Modifier mes codes', 'Changer l\'adresse du serveur, l\'identifiant ou le mot de passe.', '<div class="sbtn blue">Modifier</div>', 'act');
      } else if (sec === 'player') {
        html = rowH('format', 'Format du direct', 'Choisir le format de diffusion par défaut.', seg(SEGS.format, s.format), 'seg') +
          rowH('altFormat', 'Essayer l\'autre format en cas d\'échec', 'Basculer si le direct ne démarre pas.', tg(s.altFormat), 'tg') +
          rowH('aspect', 'Format d\'image', 'Adapter l\'image à ton téléviseur.', seg(SEGS.aspect, s.aspect), 'seg') +
          rowH('buffer', 'Mémoire tampon', 'Plus élevée = moins de coupures, démarrage un peu plus lent.', dd({ low: 'Faible', normal: 'Normale', high: 'Élevée' }[s.buffer]), 'dd') +
          rowH('autoNext', 'Épisode suivant automatique', 'Enchaîner les épisodes d\'une série.', tg(s.autoNext), 'tg') +
          rowH('resume', 'Reprendre là où je me suis arrêté', 'Mémoriser la position de lecture.', tg(s.resume), 'tg') +
          rowH('infoDelay', 'Durée du bandeau d\'infos', 'Régler le temps d\'affichage à l\'écran.', dd(s.infoDelay + ' s'), 'dd');
      } else if (sec === 'guide') {
        var off = Number(s.epgOffset) || 0;
        html = rowH('epgOffset', 'Décalage horaire du guide', 'À régler si les horaires des programmes sont décalés.', dd((off > 0 ? '+' : '') + off + ' h'), 'dd') +
          rowH('clock24', 'Format de l\'heure', 'Utilisé aussi dans le guide.', dd(s.clock24 ? '24 h' : '12 h'), 'dd') +
          rowH('openguide', 'Ouvrir le Guide TV', 'Grille des programmes par chaîne.', '<div class="sbtn blue">Ouvrir</div>', 'act');
      } else if (sec === 'parental') {
        html = rowH('hideAdult', 'Catégories adultes', 'Masquées, ou visibles mais protégées par le code.', seg(SEGS.hideAdult, s.hideAdult), 'seg') +
          rowH('pin', 'Changer le code parental', 'Code par défaut : 0000.', '<div class="sbtn blue">Changer</div>', 'act') +
          rowH('lock', 'Verrouiller maintenant', 'Redemander le code pour les catégories protégées.', '<div class="sbtn blue">Verrouiller</div>', 'act');
      } else if (sec === 'diag') {
        html = rowH('rundiag', 'Lancer le diagnostic', 'Vérifie Internet, le serveur, tes codes, l\'abonnement et la réception de la vidéo.', '<div class="sbtn blue">Lancer</div>', 'act') +
          '<div class="card"><h3>Quand l\'utiliser ?</h3><p>Si les chaînes ne se lancent pas, si la liste ne se télécharge pas, ou si l\'abonnement semble ne plus fonctionner. Le diagnostic te dit en clair où se trouve le blocage.</p></div>';
      } else if (sec === 'about') {
        html = '<div class="about"><img src="img/logo-big.png" alt=""><br><b>IPTV RYC</b> — version 1.0<br>Lecteur IPTV pour téléviseurs Samsung (Tizen).<br>RYC Solutions inc.<br><br>' +
          'Cette application est un lecteur : elle ne fournit aucune chaîne ni aucun contenu. Tout vient de ta propre liste (codes Xtream ou lien M3U).</div>';
      }
      return '<h2>' + esc(title) + '</h2><div class="scroller">' + html + '</div>';
    }
    function draw(focusSel) {
      node.innerHTML = '<div class="settings"><div class="smenu panel">' + MENU.map(function (m) {
        return '<div class="sitem focusable' + (m[0] === sec ? ' active remember' : '') + '" data-zone="sm" data-sec="' + m[0] + '">' + I(m[1], 40) + m[2] + '</div>';
      }).join('') + '</div><div class="spanel panel" id="sp">' + panel() + '</div></div>';
      Nav.first(focusSel || '[data-sec="' + sec + '"]');
    }
    function redrawPanel(k) { U.$('#sp', node).innerHTML = panel(); var el = node.querySelector('[data-k="' + k + '"]'); if (el) Nav.focus(el, true); }
    function cycleSeg(k, dir) {
      var list = SEGS[k], cur = Store.settings()[k], i = 0;
      list.forEach(function (o, j) { if (o[0] === cur) i = j; });
      var nv = list[(i + dir + list.length) % list.length][0];
      if (k === 'hideAdult') {
        App.askPin('Code parental', 'Tape ton code pour modifier ce réglage.').then(function (v) {
          if (v === null) return; if (v !== Store.settings().pin) { U.toast('Code incorrect'); return; }
          Store.setSetting(k, nv); redrawPanel(k);
        });
        return;
      }
      Store.setSetting(k, nv); redrawPanel(k);
    }
    function pick(k, title, options, cur) { App.choose(title, options, cur).then(function (v) { if (v !== null && v !== undefined) Store.setSetting(k, v); redrawPanel(k); }); }
    function act(k, type) {
      var s = Store.settings();
      if (type === 'seg') { cycleSeg(k, 1); return; }
      if (type === 'tg') { Store.setSetting(k, !s[k]); redrawPanel(k); return; }
      if (k === 'clock24') pick('clock24', 'Format de l\'heure', [{ label: '24 h', sub: 'ex. 20:47', value: true }, { label: '12 h', sub: 'ex. 8:47 pm', value: false }], s.clock24);
      if (k === 'buffer') pick('buffer', 'Mémoire tampon', [{ label: 'Faible', sub: 'Démarrage rapide', value: 'low' }, { label: 'Normale', sub: 'Conseillé', value: 'normal' }, { label: 'Élevée', sub: 'Si l\'image saccade', value: 'high' }], s.buffer);
      if (k === 'infoDelay') pick('infoDelay', 'Durée du bandeau d\'infos', [3, 5, 8, 12].map(function (x) { return { label: x + ' secondes', value: x }; }), s.infoDelay);
      if (k === 'epgOffset') { var o = []; for (var h = -12; h <= 12; h++) o.push({ label: (h > 0 ? '+' : '') + h + ' h', value: h }); pick('epgOffset', 'Décalage horaire du guide', o, Number(s.epgOffset) || 0); }
      if (k === 'refresh') App.choose('Actualisation automatique', REFRESH.map(function (r) { return { label: r[1], value: r[0] }; }), s.autoRefresh ? s.refreshEvery : 0).then(function (v) {
        if (v === null || v === undefined) return redrawPanel(k);
        Store.setSetting('autoRefresh', v > 0); if (v > 0) Store.setSetting('refreshEvery', v); redrawPanel(k);
      });
      if (k === 'lang') U.toast('L\'application est en français.');
      if (k === 'clear') App.confirm('Vider l\'historique ?', 'Les « récemment regardés » et les positions de reprise seront effacés. Tes listes et tes favoris sont conservés.',
        [{ label: 'Vider', cls: 'danger', value: true }, { label: 'Annuler', cls: 'primary', value: false, autofocus: true }]).then(function (v) { if (v) { Store.clearHistory(); U.toast('Historique vidé ✓'); } });
      if (k === 'manage') App.push(S.lists());
      if (k === 'add') App.push(S.addList({}));
      if (k === 'sync') App.push(S.prep(Store.active(), {}));
      if (k === 'editcur') App.push(S.addList({ edit: Store.active() }));
      if (k === 'openguide') App.goTab('guide');
      if (k === 'rundiag') App.push(S.diag());
      if (k === 'lock') { S.adultUnlocked = false; U.toast('Catégories protégées verrouillées 🔒'); }
      if (k === 'pin') App.askPin('Code actuel').then(function (v) {
        if (v === null) return; if (v !== Store.settings().pin) { U.toast('Code incorrect'); return; }
        App.askPin('Nouveau code (4 chiffres)').then(function (n1) {
          if (!n1) return;
          App.askPin('Confirme le nouveau code').then(function (n2) { if (n1 === n2) { Store.setSetting('pin', n1); U.toast('Code parental modifié ✓'); } else U.toast('Les deux codes ne correspondent pas'); });
        });
      });
    }
    return {
      name: 'settings', tab: 'settings', hints: [H.ok('= Modifier'), H.arrows('◀ ▶', '= Changer'), H.back('= Accueil')],
      render: function (n) { node = n; draw(); },
      onShow: function () { var f = Nav.get(), k = f && f.getAttribute('data-k'); draw(k ? '[data-k="' + k + '"]' : null); },
      onFocus: function (el) {
        var s = el.getAttribute('data-sec');
        if (s && s !== sec) { sec = s; U.$all('.sitem', node).forEach(function (e) { e.classList.toggle('active', e.getAttribute('data-sec') === sec); }); U.$('#sp', node).innerHTML = panel(); }
      },
      onEnter: function (el) {
        if (el.getAttribute('data-sec')) { var f = node.querySelector('#sp .srow'); if (f) Nav.focus(f); else if (sec === 'about') U.toast('IPTV RYC 1.0'); return; }
        act(el.getAttribute('data-k'), el.getAttribute('data-type'));
      },
      onKey: function (k, el) {
        if (!el || !el.classList.contains('srow')) return false;
        var type = el.getAttribute('data-type');
        if ((k === 'left' || k === 'right') && type === 'seg') { cycleSeg(el.getAttribute('data-k'), k === 'right' ? 1 : -1); return true; }
        if (k === 'right' && type === 'tg') { act(el.getAttribute('data-k'), 'tg'); return true; }
        return false;
      }
    };
  };

  /* ================= Diagnostic ================= */
  S.diag = function () {
    var node, steps = [], running = false, verdict = null;
    function draw() {
      node.innerHTML = '<div class="diag"><div class="left scroller" style="height:770px"><h2>Diagnostic de la connexion</h2><p class="muted" style="font-size:24px;margin:4px 0 18px">On vérifie, étape par étape, où ça bloque.</p>' +
        steps.map(function (s) {
          var ic = { ok: I('check', 28), bad: I('x', 28), warn: I('alert', 26), run: '<div class="spinner" style="width:30px;height:30px;border-width:4px;border-color:rgba(255,255,255,.4);border-top-color:#fff"></div>', wait: I('clock', 26) }[s.state];
          return '<div class="dstep ' + s.state + '"><div class="st">' + ic + '</div><div><div class="dt">' + esc(s.title) + '</div>' + (s.detail ? '<div class="dd2">' + s.detail + '</div>' : '') + '</div></div>';
        }).join('') + (verdict ? '<div class="verdict ' + verdict.cls + '"><b>' + esc(verdict.title) + '</b>' + verdict.text + '</div>' : '') +
        '</div><div class="dright"><span class="btn primary focusable autofocus" data-act="run">' + I('refresh', 32) + (running ? 'Test en cours…' : 'Relancer le test') + '</span>' +
        '<div class="card"><h3>Comment lire le résultat</h3><p>Si le compte est actif mais que la vidéo n\'arrive pas, le blocage se situe entre ta connexion Internet et le serveur vidéo du fournisseur.</p>' +
        '<p>Pour savoir de quel côté : connecte la télé au partage de connexion de ton téléphone et relance le test. Si ça passe, le blocage vient de la connexion de la maison. Si ça ne passe nulle part, c\'est le serveur du fournisseur.</p></div></div></div>';
      if (verdict) { var lc = node.querySelector('.diag .left'); if (lc) lc.scrollTop = lc.scrollHeight; }
      if (document.body.contains(node)) Nav.first('[data-act="run"]');
    }
    function set(i, state, detail) { steps[i].state = state; if (detail !== undefined) steps[i].detail = detail; draw(); }
    function probe(url) {
      return new Promise(function (resolve) {
        var x = new XMLHttpRequest(), got = 0, t0 = Date.now(), done = false;
        function fin(r) { if (done) return; done = true; try { x.abort(); } catch (e) {} r.bytes = got; r.ms = Date.now() - t0; resolve(r); }
        x.open('GET', url, true); x.responseType = 'arraybuffer';
        x.onprogress = function (e) { got = e.loaded; if (got > 400000) fin({ ok: true, status: x.status }); };
        x.onreadystatechange = function () { if (x.readyState === 2 && x.status >= 400) fin({ ok: false, status: x.status }); };
        x.onload = function () { got = got || (x.response ? x.response.byteLength : 0); fin({ ok: x.status < 400 && got > 0, status: x.status }); };
        x.onerror = function () { fin({ ok: false, status: 0, net: true }); };
        setTimeout(function () { fin({ ok: got > 50000, status: x.status, slow: true }); }, 8000);
        x.send();
      });
    }
    function run() {
      if (running) return;
      var pl = Store.active(); if (!pl) { U.toast('Aucune liste enregistrée'); return; }
      running = true; verdict = null;
      steps = [{ title: 'Connexion Internet de la télé', state: 'wait' }, { title: 'Serveur IPTV joignable', state: 'wait' }, { title: 'Identifiants acceptés', state: 'wait' },
        { title: 'Abonnement et connexions', state: 'wait' }, { title: 'Réception de la vidéo (direct)', state: 'wait' }];
      draw();
      function end(v) { running = false; verdict = v; draw(); }
      set(0, 'run');
      var on = navigator.onLine !== false;
      try { if (window.webapis && webapis.network) on = webapis.network.isConnectedToGateway(); } catch (e) {}
      set(0, on ? 'ok' : 'bad', on ? 'La télé est connectée au réseau.' : 'La télé n\'est pas connectée. Vérifie le Wi-Fi ou le câble réseau.');
      if (!on) return end({ cls: 'bad', title: 'Pas de connexion Internet', text: 'Connecte la télé à Internet puis relance le test.' });
      var first = Api.hasData() ? Api.all('live')[0] : null;

      if (pl.type === 'm3u') {
        set(1, 'run');
        U.http(pl.url, { timeout: 60000 }).then(function (t) {
          var ok = t.indexOf('#EXT') > -1;
          set(1, 'ok', 'Le lien M3U répond.');
          set(2, ok ? 'ok' : 'bad', ok ? 'La liste est valide.' : 'Le lien répond mais ne contient pas de liste (codes refusés ou expirés).');
          set(3, 'warn', 'Un lien M3U ne donne pas d\'informations sur l\'abonnement.');
          if (!ok) return end({ cls: 'bad', title: 'Liste invalide', text: 'Demande à ton fournisseur un nouveau lien M3U ou des codes Xtream.' });
          video(false);
        }, function (e) {
          set(1, 'bad', 'Le lien ne répond pas (' + esc(e.message) + ').');
          end({ cls: 'bad', title: 'Le serveur ne répond pas', text: 'L\'adresse a peut-être changé, ou la connexion n\'atteint pas ce serveur. Demande l\'adresse à jour à ton fournisseur.' });
        });
        return;
      }
      var srv = Api.normServer(pl.server);
      set(1, 'run', esc(srv));
      U.http(srv + '/player_api.php', { timeout: 15000 }).then(function () { return true; }, function (e) { return e.status > 0 ? true : e; }).then(function (r) {
        if (r !== true) { set(1, 'bad', 'Aucune réponse de ' + esc(srv) + ' (' + esc(r.message) + ').'); return end({ cls: 'bad', title: 'Le serveur IPTV ne répond pas', text: 'Soit l\'adresse a changé (demande l\'adresse à jour et le port à ton fournisseur), soit la connexion n\'atteint pas ce serveur. Refais le test depuis un partage de connexion pour comparer.' }); }
        set(1, 'ok', esc(srv) + ' répond.');
        set(2, 'run');
        U.json(Api.apiUrl(null, null, pl), { timeout: 20000 }).then(function (acc) {
          var ui = acc && acc.user_info;
          if (!ui || String(ui.auth) !== '1') { set(2, 'bad', 'Le serveur refuse le nom d\'utilisateur ou le mot de passe.'); return end({ cls: 'bad', title: 'Identifiants refusés', text: 'Ta ligne n\'est pas active sur ce serveur. Demande à ton fournisseur de vérifier l\'activation, et les codes et l\'adresse à utiliser.' }); }
          set(2, 'ok', 'Utilisateur « ' + esc(ui.username || pl.user) + ' » reconnu.');
          var dl = U.daysLeft(ui.exp_date), maxc = Number(ui.max_connections || 0), act = Number(ui.active_cons || 0);
          var subOk = ui.status === 'Active' && (dl === null || dl >= 0), full = maxc > 0 && act >= maxc;
          set(3, !subOk ? 'bad' : (full ? 'warn' : 'ok'), 'Statut : <b>' + esc(ui.status) + '</b> · expire le <b>' + U.dateFr(ui.exp_date) + '</b>' + (dl !== null ? ' (' + dl + ' jours)' : '') +
            '<br>Connexions en cours : <b>' + act + ' / ' + (maxc || '?') + '</b>' + (full ? ' — limite atteinte : un autre appareil utilise peut-être ta ligne.' : '') +
            (ui.allowed_output_formats ? '<br>Formats autorisés : ' + esc([].concat(ui.allowed_output_formats).join(', ')) : ''));
          if (!subOk) return end({ cls: 'bad', title: 'Abonnement inactif ou expiré', text: 'Contacte ton fournisseur pour activer ou renouveler la ligne.' });
          if (first) video(full);
          else U.json(Api.apiUrl('get_live_streams', null, pl), { timeout: 60000 }).then(function (l) { var a = Array.isArray(l) ? l : []; first = a[0] ? { kind: 'live', id: a[0].stream_id, name: a[0].name } : null; video(full); }, function () { video(full); });
        }, function (e) {
          set(2, 'bad', e.empty ? 'Le serveur renvoie une page vide : identifiants refusés.' : 'Réponse illisible du serveur (' + esc(e.message) + ').');
          end({ cls: 'bad', title: 'Identifiants refusés', text: 'Ta ligne n\'est pas reconnue par ce serveur. Demande à ton fournisseur l\'adresse, le nom d\'utilisateur et le mot de passe à jour.' });
        });
      });
      function video(full) {
        if (!first) { set(4, 'warn', 'Aucune chaîne dans la liste.'); return end({ cls: 'warn', title: 'Liste vide', text: 'Le compte fonctionne mais le fournisseur ne propose aucune chaîne.' }); }
        set(4, 'run', 'Test sur « ' + esc(first.name) + ' »…');
        var fmt = Store.settings().format;
        Api.use(pl);
        probe(Api.streamUrl(first, fmt)).then(function (r) {
          if (r.ok || first.url) return r;
          var other = fmt === 'ts' ? 'm3u8' : 'ts';
          return probe(Api.streamUrl(first, other)).then(function (r2) { r2.alt = other; return r2.ok ? r2 : r; });
        }).then(function (r) {
          var kb = Math.round(r.bytes / 1024), sp = r.ms ? (r.bytes * 8 / r.ms / 1000).toFixed(1).replace('.', ',') : '0';
          if (r.ok) {
            set(4, 'ok', 'Vidéo reçue : ' + U.num(kb) + ' Ko en ' + (r.ms / 1000).toFixed(1).replace('.', ',') + ' s (≈ ' + sp + ' Mb/s).' + (r.alt ? ' Fonctionne en format ' + (r.alt === 'm3u8' ? 'HLS' : 'TS') + '.' : ''));
            if (r.alt) Store.setSetting('format', r.alt);
            end({ cls: 'ok', title: 'Tout fonctionne ✓', text: (r.alt ? 'Le format du direct a été réglé automatiquement sur ' + (r.alt === 'm3u8' ? 'HLS' : 'TS') + '. ' : '') + 'Si une chaîne précise ne marche pas, elle est sans doute hors service chez le fournisseur.' });
          } else if (r.status === 401 || r.status === 403 || r.status === 458 || r.status === 509 || full) {
            set(4, 'bad', 'Le serveur refuse d\'envoyer la vidéo (code ' + r.status + ').');
            end({ cls: 'bad', title: 'Lecture refusée par le fournisseur', text: 'Le compte est actif mais la vidéo est refusée : nombre de connexions dépassé, ligne liée à un autre appareil, ou restriction du fournisseur. Ferme les autres appareils et contacte ton fournisseur.' });
          } else {
            set(4, 'bad', r.net || r.status === 0 ? 'Aucune donnée vidéo reçue : la connexion au serveur vidéo a échoué.' : 'Réponse du serveur vidéo : code ' + r.status + ', ' + kb + ' Ko reçus.');
            end({ cls: 'bad', title: 'La vidéo n\'arrive pas jusqu\'à la télé', text: 'Le compte fonctionne, mais le flux vidéo ne passe pas. Soit la connexion n\'atteint pas le serveur vidéo, soit ce serveur est en panne chez le fournisseur. Compare avec un partage de connexion ; si rien ne passe, contacte ton fournisseur.' });
          }
        });
      }
    }
    return {
      name: 'diag', crumb: 'Diagnostic', hints: [H.ok('= Relancer'), H.back('= Retour')],
      render: function (n) { node = n; draw(); run(); },
      onEnter: function (el) { if (el.getAttribute('data-act') === 'run') run(); },
      onLeave: function () { running = false; }
    };
  };
})(Screens);
