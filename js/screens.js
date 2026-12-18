/* IPTV RYC — écrans (1/2) : listes, ajout, préparation, accueil, direct, films & séries */
var Screens = (function () {
  var esc = U.esc;
  var S = {};
  S.adultUnlocked = false;

  /* ================= Outils communs ================= */
  var H = {
    ok: function (t) { return ['ok', 'OK', t]; },
    back: function (t) { return ['back', 'Retour', t]; },
    c: function (color, t) { return [color, '', t]; },
    arrows: function (a, t) { return ['arrows', a, t]; }
  };
  S.H = H;

  function remainTxt(p) {
    if (!p || !p.d) return '';
    var m = Math.max(1, Math.round((p.d - p.t) / 60));
    return (m >= 60 ? Math.floor(m / 60) + ' h ' + U.pad(m % 60) : m) + ' min restantes';
  }
  S.remainTxt = remainTxt;

  function posterHTML(it, zone, idx, opts) {
    opts = opts || {};
    var pos = (it.kind === 'movie' || it.kind === 'episode') ? Store.getPos(it.kind, it.id) : null;
    var pc = pos && pos.d ? Math.min(100, pos.t / pos.d * 100) : 0;
    var rating = it.rating && Number(it.rating) > 0 ? '<span class="badge">' + I('starf', 18) + Number(it.rating).toFixed(1).replace('.', ',') + '</span>' : '';
    var style = U.img(it.icon);
    return '<div class="poster focusable' + (opts.wide ? ' wide' : '') + '" data-zone="' + zone + '" data-i="' + idx + '">' +
      '<div class="img" style="' + style + '">' + (style ? '' : esc(it.name)) + rating + '</div>' +
      (pc ? '<div class="pbar"><div style="width:' + pc + '%"></div></div>' : '') +
      '<div class="cap">' + esc(opts.label || it.name) + '</div></div>';
  }
  S.posterHTML = posterHTML;

  function catHTML(c, active, zone) {
    return '<div class="cat focusable' + (active ? ' active remember' : '') + '" data-zone="' + (zone || 'cats') + '" data-cat="' + esc(c.id) + '">' +
      I(c.icon || catIcon(c.name), 30) + '<span class="name">' + esc(c.name) + '</span>' + (c.count != null ? '<span class="count">' + U.num(c.count) + '</span>' : '') + '</div>';
  }
  S.catHTML = catHTML;

  // Affichage progressif des longues listes
  function Progressive(host, items, html, chunk) {
    var shown = 0;
    function more() {
      if (shown >= items.length) return false;
      var end = Math.min(items.length, shown + chunk), out = '';
      for (var i = shown; i < end; i++) out += html(items[i], i);
      host.insertAdjacentHTML('beforeend', out);
      shown = end; return true;
    }
    more();
    return { ensure: function (i) { while (i > shown - chunk / 2 && more()) {} } };
  }
  S.Progressive = Progressive;

  function needAdultPin(name) {
    if (S.adultUnlocked || !Api.isAdult(name)) return Promise.resolve(true);
    return App.askPin('Catégorie protégée').then(function (v) {
      if (v === Store.settings().pin) { S.adultUnlocked = true; return true; }
      if (v !== null) U.toast('Code incorrect');
      return false;
    });
  }
  S.needAdultPin = needAdultPin;

  function refreshCurrent() { var s = App.screen(); if (s && s.refresh) s.refresh(); }
  S.refreshCurrent = refreshCurrent;

  function openItem(it, list, index) {
    if (it.kind === 'live') Player.open(it, { list: list || [it], index: index || 0, onClose: refreshCurrent });
    else if (it.kind === 'movie') App.push(S.movieDetail(it));
    else if (it.kind === 'series') App.push(S.seriesDetail(it));
    else if (it.kind === 'episode') playEpisode(it);
  }
  S.openItem = openItem;

  function playEpisode(it) {
    if (!it.seriesId) { Player.open(it, { seriesName: it.seriesName, onClose: refreshCurrent }); return; }
    U.loading(true);
    Api.seriesInfo(it.seriesId).then(function (info) {
      U.loading(false);
      var all = []; info.seasons.forEach(function (s) { all = all.concat(s.episodes); });
      var idx = 0; all.forEach(function (e, i) { if (String(e.id) === String(it.id)) idx = i; });
      var p = Store.getPos('episode', it.id);
      Player.open(all[idx] || it, { list: all.length ? all : [it], index: idx, seriesName: info.name || it.seriesName, startAt: p ? p.t : 0, onClose: refreshCurrent });
    }, function () { U.loading(false); Player.open(it, { onClose: refreshCurrent }); });
  }

  /* ================= Mes listes ================= */
  S.lists = function () {
    var node;
    function card(p, i) {
      var m = Store.meta(p.id) || {}, act = p.id === Store.activeId();
      var srv = p.type === 'm3u' ? (p.url || '').replace(/^https?:\/\//, '').slice(0, 40) + '…' : Api.normServer(p.server).replace(/^https?:\/\//, '');
      var dl = U.daysLeft(m.exp), expired = dl !== null && dl < 0;
      var state = !m.updatedAt ? '<span class="pill warn">' + I('clock', 26) + 'À télécharger</span>' :
        (expired ? '<span class="pill bad">' + I('x', 26) + 'Expirée</span>' : '<span class="pill ok">' + I('check', 26) + 'Active</span>');
      return '<div class="lcard" data-card="' + i + '"><div class="lc-top"><div class="lc-ico">' + I(i % 2 ? 'live' : 'home', 86) + '</div>' +
        '<div><div class="lc-name">' + esc(p.name) + '</div><div class="lc-type">' + (p.type === 'm3u' ? 'Lien M3U' : 'Codes Xtream') + '</div><div class="lc-srv">Serveur : ' + esc(srv) + '</div></div>' +
        '<div class="lc-state">' + state + '</div></div>' +
        '<div class="lc-counts"><div>' + I('monitor', 52) + '<div class="v">' + (m.updatedAt ? U.num(m.live) : '—') + '</div><div class="l">chaînes</div></div>' +
        '<div>' + I('film', 52) + '<div class="v">' + (m.updatedAt ? U.num(m.movie) : '—') + '</div><div class="l">films</div></div>' +
        '<div>' + I('series', 52) + '<div class="v">' + (m.updatedAt ? U.num(m.series) : '—') + '</div><div class="l">séries</div></div></div>' +
        '<div class="lc-row"><span class="pill">' + I('calendar', 30) + (m.exp ? 'Expire le ' + U.dateFr(m.exp) : 'Expiration inconnue') + '</span>' +
        '<span class="pill">' + I('refresh', 30) + '<span>Mise à jour :<br>' + U.ago(m.updatedAt) + '</span></span></div>' +
        '<div class="lc-btns"><span class="btn primary focusable' + (act ? ' autofocus' : '') + '" data-zone="lb' + i + '" data-act="open" data-i="' + i + '">' + I('play', 30) + 'Ouvrir</span>' +
        '<span class="btn focusable" data-zone="lb' + i + '" data-act="refresh" data-i="' + i + '">' + I('refresh', 30) + 'Actualiser</span>' +
        '<span class="btn focusable" data-zone="lb' + i + '" data-act="edit" data-i="' + i + '">' + I('edit', 30) + 'Modifier</span></div></div>';
    }
    function draw() {
      var l = Store.playlists();
      node.innerHTML = '<div class="lists scroller" id="lw">' + l.map(card).join('') +
        '<div class="addcard focusable" data-zone="add" data-act="add"><div class="box">' + I('plus', 100) + '</div><div class="t">Ajouter une liste</div></div></div>';
      Nav.first();
    }
    function pl(i) { return Store.playlists()[Number(i)]; }
    return {
      name: 'lists', crumb: 'Mes listes',
      hints: [H.ok('= Ouvrir'), H.c('red', '= Supprimer'), H.c('green', '= Actualiser'), H.back('= Retour')],
      render: function (n) { node = n; draw(); },
      onShow: function () { draw(); },
      onFocus: function (el) {
        U.$all('.lcard', node).forEach(function (c) { c.classList.remove('sel'); });
        var i = el.getAttribute('data-i');
        if (i !== null) { var c = node.querySelector('.lcard[data-card="' + i + '"]'); if (c) c.classList.add('sel'); }
        var w = U.$('#lw', node), box = el.closest('.lcard') || el;
        if (box.offsetLeft + box.offsetWidth > w.scrollLeft + w.clientWidth) w.scrollLeft = box.offsetLeft + box.offsetWidth - w.clientWidth + 48;
        if (box.offsetLeft < w.scrollLeft) w.scrollLeft = Math.max(0, box.offsetLeft - 48);
      },
      onEnter: function (el) {
        var a = el.getAttribute('data-act'), p = pl(el.getAttribute('data-i'));
        if (a === 'add') App.push(S.addList({}));
        if (a === 'open') { S.adultUnlocked = false; App.openList(p, false); }
        if (a === 'refresh') { Store.setActive(p.id); Api.use(p); App.push(S.prep(p, {})); }
        if (a === 'edit') App.push(S.addList({ edit: p }));
      },
      onKey: function (k, el) {
        var i = el && el.getAttribute('data-i');
        if (i === null || i === undefined) return false;
        var p = pl(i);
        if (k === 'green') { Store.setActive(p.id); Api.use(p); App.push(S.prep(p, {})); return true; }
        if (k === 'red') {
          App.confirm('Supprimer « ' + p.name + ' » ?', 'La liste, ses favoris et son historique seront effacés de la télé.',
            [{ label: 'Supprimer', cls: 'danger', value: true }, { label: 'Annuler', cls: 'primary', value: false, autofocus: true }]).then(function (ok) {
              if (!ok) return;
              Store.removePlaylist(p.id);
              if (!Store.playlists().length) App.resetTo(S.addList({ first: true })); else draw();
            });
          return true;
        }
        return false;
      },
      onBack: function () { if (App.screen() && !Api.hasData()) { App.exit(); return true; } return false; }
    };
  };

  /* ================= Ajouter / modifier une liste ================= */
  S.addList = function (opts) {
    opts = opts || {};
    var edit = opts.edit || null, node, showPass = false, result = null;
    var mode = edit ? edit.type : 'xtream';
    var v = { name: edit ? edit.name : (opts.first ? 'Maison' : ''), server: edit ? edit.server || '' : '', user: edit ? edit.user || '' : '', pass: edit ? edit.pass || '' : '', url: edit ? edit.url || '' : '' };
    var FIELDS = {
      xtream: [['name', 'live', 'Nom de la liste', 'Maison'], ['server', 'server', 'Adresse du serveur', 'http://exemple.com:8080'], ['user', 'user', 'Nom d\'utilisateur', 'ton identifiant'], ['pass', 'lock', 'Mot de passe', 'ton mot de passe']],
      m3u: [['name', 'live', 'Nom de la liste', 'Maison'], ['url', 'server', 'Lien M3U complet', 'http://exemple.com/get.php?username=…']]
    };
    function shown(f) {
      var val = v[f[0]] || '';
      if (f[0] === 'pass' && !showPass) val = val.replace(/./g, '•');
      if (f[0] === 'url' && val.length > 52) val = '…' + val.slice(-52);
      return val ? esc(val) : '<span class="ph">' + esc(f[3]) + '</span>';
    }
    function draw(focusSel) {
      var res = '';
      if (result) res = '<div class="fresult ' + result.cls + '">' + (result.cls === 'run' ? '<div class="spinner" style="width:40px;height:40px;border-width:6px"></div>' : I(result.cls === 'ok' ? 'check' : 'x', 40)) + '<div>' + result.html + '</div></div>';
      node.innerHTML = '<div class="addform"><div class="left"><h2>' + (edit ? 'Modifier la liste' : (opts.first ? 'Bienvenue ! Ajoute ta liste' : 'Ajouter une liste')) + '</h2>' +
        '<div class="seg"><div class="opt focusable' + (mode === 'xtream' ? ' active' : '') + '" data-zone="seg" data-mode="xtream">Codes Xtream</div>' +
        '<div class="opt focusable' + (mode === 'm3u' ? ' active' : '') + '" data-zone="seg" data-mode="m3u">Lien M3U</div></div>' +
        FIELDS[mode].map(function (f) {
          return '<div class="frow">' + I(f[1], 52) + '<span class="vsep"></span><div class="fbody"><label>' + esc(f[2]) + '</label>' +
            '<div class="field focusable" data-zone="form" data-f="' + f[0] + '"><span class="val">' + shown(f) + '</span>' +
            (f[0] === 'pass' ? '<span class="eye">' + I('eye', 26) + (showPass ? 'Masquer' : 'Afficher') + '</span>' : '') + '</div></div></div>';
        }).join('') +
        '<div class="fbtns"><span class="btn outline focusable" data-zone="btns" data-act="test">Tester la connexion</span>' +
        '<span class="btn primary focusable" data-zone="btns" data-act="save">Enregistrer et télécharger</span>' +
        (opts.first ? '' : '<span class="btn focusable" data-zone="btns" data-act="cancel">Annuler</span>') + '</div>' + res + '</div>' +
        '<div class="helpcard"><h3>' + I('info', 40) + 'Où trouver ces infos ?</h3><div class="msg"><h4>Message du fournisseur</h4>' +
        (mode === 'xtream'
          ? map('c1', v.server || 'http://exemple.com:8080', 'Adresse du serveur') + map('c2', v.user || 'identifiant', 'Nom d\'utilisateur') + map('c3', v.pass ? '••••••••' : '••••••••', 'Mot de passe')
          : map('c1', v.url ? '…' + v.url.slice(-24) : 'http://…/get.php?…', 'Lien M3U')) +
        '</div><div class="tip">Sur un champ, appuie sur <b>OK</b> pour écrire. Les chiffres de la télécommande marchent aussi. ' +
        'Tu peux coller un lien M3U complet dans « Adresse du serveur » : identifiant et mot de passe seront repris automatiquement.</div></div></div>';
      Nav.first(focusSel || (opts.first ? '[data-f="server"]' : '[data-f="name"]'));
    }
    function map(c, a, b) { return '<div class="maprow ' + c + '"><span class="a">' + esc(a) + '</span><span class="arr">→</span><span class="b">' + esc(b) + '</span></div>'; }
    function build() {
      var p = { id: edit ? edit.id : null, type: mode, name: (v.name || 'Ma liste').trim() };
      if (mode === 'xtream') {
        var srv = v.server.trim(), m = srv.match(/[?&]username=([^&]+).*?[?&]password=([^&]+)/i);
        p.server = Api.normServer(srv);
        p.user = m ? decodeURIComponent(m[1]) : v.user.trim();
        p.pass = m ? decodeURIComponent(m[2]) : v.pass.trim();
        if (m) { v.user = p.user; v.pass = p.pass; v.server = p.server; }
        if (!p.server || !p.user || !p.pass) { U.toast('Remplis l\'adresse du serveur, le nom d\'utilisateur et le mot de passe'); return null; }
      } else {
        p.url = v.url.trim();
        if (!/^https?:\/\//i.test(p.url)) { U.toast('Le lien M3U doit commencer par http:// ou https://'); return null; }
      }
      return p;
    }
    function test(then) {
      var p = build(); if (!p) return;
      result = { cls: 'run', html: 'Vérification en cours…' }; draw('[data-act="test"]');
      Api.test(p).then(function (r) {
        if (r.m3u) result = { cls: 'ok', html: 'Connexion réussie — liste M3U valide (' + U.num(r.count) + ' éléments)' };
        else { var ui = r.user_info; result = { cls: 'ok', html: 'Connexion réussie — compte ' + (ui.status === 'Active' ? 'actif' : esc(ui.status)) + ' jusqu\'au ' + U.dateFr(ui.exp_date) + ' — ' + esc(ui.max_connections || '?') + ' connexion(s) autorisée(s)' }; }
        draw(then ? '[data-act="save"]' : '[data-act="test"]');
        if (then) then(p);
      }, function (e) {
        result = { cls: 'bad', html: esc(e.message) + '.<br>' + (e.code === 'auth' ? 'Vérifie le nom d\'utilisateur et le mot de passe, ou demande à ton fournisseur si ta ligne est activée.' :
          e.code === 'net' ? 'Vérifie l\'adresse et le port du serveur (ex. :8080).' : 'Vérifie les informations saisies.') };
        draw('[data-act="' + (then ? 'save' : 'test') + '"]');
        if (then) App.confirm('Connexion refusée', esc(e.message) + '.<br>Tu peux corriger, ou enregistrer quand même puis lancer le Diagnostic.',
          [{ label: 'Corriger', cls: 'primary', value: false, autofocus: true }, { label: 'Enregistrer quand même', value: true }]).then(function (ok) { if (ok) save(p, true); });
      });
    }
    function save(p, force) {
      if (!force) { test(function (pp) { save(pp, true); }); return; }
      p = Store.addPlaylist(p);
      Api.use(p);
      App.resetTo(S.prep(p, { startup: true }));
    }
    return {
      name: 'add', crumb: edit ? 'Modifier la liste' : 'Ajouter une liste',
      hints: [H.ok('= Écrire / valider'), H.back(opts.first ? '= Quitter' : '= Retour')],
      render: function (n) { node = n; draw(); },
      onEnter: function (el) {
        var md = el.getAttribute('data-mode');
        if (md) { if (md !== mode) { mode = md; result = null; draw('[data-mode="' + md + '"]'); } return; }
        var f = el.getAttribute('data-f');
        if (f) {
          var order = FIELDS[mode].map(function (x) { return x[0]; });
          Kb.open({ field: el, value: v[f], secret: f === 'pass',
            onInput: function (val) { v[f] = val; var def = FIELDS[mode].filter(function (x) { return x[0] === f; })[0]; el.querySelector('.val').innerHTML = shown(def); },
            onDone: function () { result = null; var nx = order[order.indexOf(f) + 1]; draw(nx ? '[data-f="' + nx + '"]' : '[data-act="save"]'); } });
          return;
        }
        var a = el.getAttribute('data-act');
        if (a === 'test') test();
        if (a === 'save') { var p = build(); if (p) save(p, false); }
        if (a === 'cancel') App.pop();
      },
      onKey: function (k, el) {
        var f = el && el.getAttribute('data-f');
        if (f === 'pass' && (k === 'right' || k === 'yellow')) { showPass = !showPass; draw('[data-f="pass"]'); return true; }
        if (f && /^\d$/.test(k)) { v[f] = (v[f] || '') + k; draw('[data-f="' + f + '"]'); return true; }
        if (f && k === 'red') { v[f] = (v[f] || '').slice(0, -1); draw('[data-f="' + f + '"]'); return true; }
        return false;
      },
      onBack: function () { if (opts.first) { App.exit(); return true; } return false; }
    };
  };

  /* ================= Préparation (téléchargement) de la liste ================= */
  S.prep = function (pl, opts) {
    opts = opts || {};
    var node, cancel = {}, done = false;
    var STEPS = [['server', 'server', 'Connexion au serveur'], ['account', 'user', 'Vérification de l\'abonnement'], ['live', 'live', 'Chaînes en direct'],
      ['movie', 'film', 'Films'], ['series', 'series', 'Séries'], ['epg', 'guide', 'Guide TV']];
    var state = {};
    function row(s) {
      var x = state[s[0]] || { st: 'wait' }, txt = s[2], extra = '';
      if (x.st === 'wait') txt += ' — en attente';
      if (x.st === 'run') { txt = x.info && x.info.text ? x.info.text : s[2] + ' — chargement…'; extra = '<div class="bar' + (!x.info || x.info.pc < 0 || x.info.pc === undefined ? ' indet' : '') + '"><div style="width:' + (x.info && x.info.pc > 0 ? x.info.pc : 0) + '%"></div></div>'; }
      if (x.st === 'ok' && x.info && x.info.count != null) txt += ' — ' + U.num(x.info.count);
      if (x.st === 'ok' && x.info && x.info.text) txt = x.info.text;
      var st = x.st === 'ok' ? I('check', 32) : x.st === 'bad' ? I('x', 32) : x.st === 'wait' ? I('clock', 46) : '';
      return '<div class="pstep ' + x.st + '">' + I(s[1], 54) + '<span class="vsep"></span><span class="t">' + esc(txt) + '</span>' + extra + (st ? '<span class="st">' + st + '</span>' : '') + '</div>';
    }
    function draw(err) {
      node.innerHTML = '<div class="prep"><img src="img/logo-big.png" style="height:150px" alt=""><h2>Préparation de ta liste « ' + esc(pl.name) + ' »</h2>' +
        '<div class="steps" id="steps">' + STEPS.map(row).join('') + '</div>' +
        (err ? '<div class="err"><b>' + esc(err.title) + '</b><br>' + err.text + '</div><div style="margin-top:22px">' +
          '<span class="btn primary focusable autofocus" data-act="retry">' + I('refresh', 30) + 'Réessayer</span>' +
          '<span class="btn focusable" data-act="edit">' + I('edit', 30) + 'Modifier la liste</span>' +
          '<span class="btn focusable" data-act="diag">' + I('pulse', 30) + 'Diagnostic</span>' +
          (err.canOld ? '<span class="btn focusable" data-act="old">Continuer avec l\'ancienne version</span>' : '') + '</div>'
          : '<div class="note">La première fois peut prendre une minute.<br>Les fois suivantes, c\'est instantané.</div><span class="btn outline focusable autofocus" data-act="cancel" style="padding:18px 120px;font-size:34px">Annuler</span>') + '</div>';
      Nav.first();
    }
    function step(key, st, info) {
      state[key] = { st: st, info: info };
      var box = U.$('#steps', node);
      if (box) box.innerHTML = STEPS.map(row).join('');
    }
    function run() {
      state = {}; cancel = {}; done = false; draw();
      Api.use(pl);
      Api.sync(step, cancel).then(function () {
        done = true;
        U.toast('Liste « ' + pl.name + ' » prête ✓');
        App.enterHome(opts.startup);
      }, function (e) {
        if (e.cancel) return;
        STEPS.forEach(function (s) { if (state[s[0]] && state[s[0]].st === 'run') state[s[0]].st = 'bad'; });
        var hasOld = !!Store.meta(pl.id);
        var t = e.code === 'auth' ? 'Identifiants refusés' : e.code === 'net' ? 'Le serveur ne répond pas' : 'Le téléchargement a échoué';
        var txt = e.code === 'auth' ? 'Le serveur refuse ton nom d\'utilisateur ou ton mot de passe. Vérifie-les, ou demande à ton fournisseur si ta ligne est bien activée.'
          : e.code === 'net' ? 'Vérifie l\'adresse du serveur (et le port), ta connexion Internet, puis réessaie. Le Diagnostic t\'aidera à trouver la cause.'
          : esc(e.message) + '. Réessaie dans un instant.';
        Api.load().then(function (has) { draw({ title: t, text: txt, canOld: has && hasOld }); });
      });
    }
    function abort() {
      cancel.stop = true; try { cancel.xhr && cancel.xhr.abort(); } catch (e) {}
    }
    return {
      name: 'prep', crumb: 'Préparation de la liste', hints: [H.ok('= Choisir'), H.back('= Annuler')],
      render: function (n) { node = n; run(); },
      onLeave: function () { if (!done) abort(); },
      onEnter: function (el) {
        var a = el.getAttribute('data-act');
        if (a === 'retry') run();
        if (a === 'edit') App.replace(S.addList({ edit: pl }));
        if (a === 'diag') App.push(S.diag());
        if (a === 'old') { Api.load().then(function () { App.enterHome(false); }); }
        if (a === 'cancel') this.onBack();
      },
      onBack: function () {
        abort();
        Api.load().then(function (has) {
          if (has) App.enterHome(false);
          else if (Store.playlists().length > 1) App.resetTo(S.lists());
          else App.resetTo(S.addList({ edit: pl }));
        });
        return true;
      }
    };
  };

  /* ================= Accueil ================= */
  S.home = function () {
    var node, rowItems = [];
    function draw(keepSel) {
      var m = Store.meta() || {}, acc = Api.getAccount(), ui = acc && acc.user_info;
      var exp = ui ? ui.exp_date : m.exp, status = ui ? ui.status : m.status, dl = U.daysLeft(exp);
      var maxc = ui ? ui.max_connections : m.max;
      var pills = '';
      if (status) pills += status === 'Active' && !(dl !== null && dl < 0) ? '<span class="pill ok">' + I('check', 30) + 'Compte actif</span>' : '<span class="pill bad">' + I('x', 30) + 'Compte ' + esc(status) + '</span>';
      else pills += '<span class="pill">' + I('list', 30) + esc(Store.active().name) + '</span>';
      if (exp) pills += '<span class="pill' + (dl !== null && dl < 7 ? ' warn' : '') + '">' + I('calendar', 30) + 'Expire le ' + U.dateFr(exp) + (dl !== null && dl < 15 ? ' (' + dl + ' j)' : '') + '</span>';
      if (maxc) pills += '<span class="pill">' + I('user', 30) + (ui ? esc(ui.active_cons || 0) + ' connexion(s) en cours sur ' + esc(maxc) : esc(maxc) + ' connexion(s) autorisée(s)') + '</span>';
      if (Store.playlists().length > 1) pills += '<span class="pill">' + I('list', 30) + esc(Store.active().name) + '</span>';

      var last = Store.lastChannel();
      var resume = Store.history().filter(function (h) { return (h.kind === 'movie' || h.kind === 'episode') && Store.getPos(h.kind, h.id); }).slice(0, 6);
      var rowTitle = 'Reprendre la lecture';
      rowItems = resume;
      if (!resume.length) { rowTitle = 'Films ajoutés récemment'; rowItems = Api.vodIn('__new').slice(0, 6); }
      node.innerHTML = '<div class="home"><div class="home-pills">' + pills + '</div>' +
        '<div class="home-grid">' +
        '<div class="tile big focusable" data-zone="t1" data-go="live">' + I('monitor', 84) + '<span class="vbar"></span><div><div class="t-title">TV en direct</div><div class="t-sub">' +
          (last ? 'Dernière chaîne regardée :<br><b>' + esc(last.name) + '</b>' : U.num(Api.counts().live) + ' chaînes') + '</div></div></div>' +
        tile('movie', 'film', 'Films') + tile('series', 'series', 'Séries') + tile('favs', 'heart', 'Favoris') + '</div>' +
        '<div class="home-grid2">' + tile('recent', 'history', 'Récemment regardés', 1) + tile('search', 'search', 'Recherche', 1) + tile('diag', 'pulse', 'Diagnostic', 1) + tile('settings', 'settings', 'Paramètres', 1) + '</div>' +
        (rowItems.length ? '<div class="home-h">' + rowTitle + '</div><div class="resume-row">' + rowItems.map(function (h, i) {
          var p = Store.getPos(h.kind, h.id), pc = p && p.d ? p.t / p.d * 100 : 0;
          var lbl = p ? remainTxt(p) : h.name;
          return '<div class="rcard focusable" data-zone="row" data-r="' + i + '"><div class="rimg" style="' + U.img(h.icon) + '">' + (h.icon ? '' : esc(h.kind === 'episode' && h.seriesName ? h.seriesName : h.name)) + '</div>' +
            (p ? '<div class="rbar"><div style="width:' + pc + '%"></div></div>' : '') + '<div class="rtxt"><b>' + esc(h.kind === 'episode' && h.seriesName ? h.seriesName + ' · S' + h.season : h.name) + '</b>' + (p ? '<br>' + esc(lbl) : '') + '</div></div>';
        }).join('') + '</div>' : '') + '</div>';
      if (!keepSel) Nav.first('[data-go="live"]');
    }
    function tile(go, icon, title, small) {
      return '<div class="tile focusable' + (small ? ' small' : '') + '" data-zone="t' + (small ? 2 : 1) + '" data-go="' + go + '">' + I(icon, small ? 60 : 70) + '<div class="t-title">' + esc(title) + '</div></div>';
    }
    return {
      name: 'home', tab: 'home',
      hints: [H.c('red', 'Rouge : Actualiser'), H.c('green', 'Vert : Favoris'), H.c('yellow', 'Jaune : Mes listes'), H.c('blue', 'Bleu : Aide')],
      render: function (n) { node = n; draw(); },
      onShow: function () { var f = Nav.get(); var sel = f && (f.getAttribute('data-go') || f.getAttribute('data-r')); draw(true); Nav.first(sel ? '[data-go="' + sel + '"]' : null); },
      refresh: function () { draw(true); if (!Nav.get()) Nav.first(); },
      onEnter: function (el) {
        var r = el.getAttribute('data-r');
        if (r !== null) { var h = rowItems[Number(r)]; if (h.kind === 'movie') App.push(S.movieDetail(h)); else playEpisode(h); return; }
        var g = el.getAttribute('data-go');
        if (g === 'favs') App.push(S.favorites());
        else if (g === 'recent') App.push(S.recent());
        else if (g === 'diag') App.push(S.diag());
        else App.goTab(g);
      },
      onKey: function (k) {
        if (k === 'red') { var p = Store.active(); App.push(S.prep(p, {})); return true; }
        if (k === 'green') { App.push(S.favorites()); return true; }
        if (k === 'yellow') { App.push(S.lists()); return true; }
        return false;
      }
    };
  };

  /* ================= TV en direct ================= */
  S.live = function () {
    var node, cats = [], items = [], prog = null, curCat = null, epgT, catTimer, playingId = null;
    var specials = [{ id: '__fav', name: 'Favoris', icon: 'star' }, { id: '*', name: 'Toutes les chaînes', icon: 'monitor' }, { id: '__recent', name: 'Récentes', icon: 'history' }];
    function chanHTML(it, i) {
      var fav = Store.isFav('live', it.id);
      return '<div class="chan focusable' + (String(playingId) === String(it.id) ? ' playing' : '') + '" data-zone="list" data-i="' + i + '">' +
        '<div class="num">' + esc(it.num || i + 1) + '</div><span class="vbar"></span><div class="lg" style="' + U.img(it.icon) + '"></div>' +
        '<div class="nm">' + esc(it.name) + '</div><span class="fav' + (fav ? ' on' : '') + '">' + I(fav ? 'starf' : 'star', 30) + '</span></div>';
    }
    function loadCat(id, focusList) {
      curCat = id;
      U.$all('.cat', node).forEach(function (e) { e.classList.toggle('active', e.getAttribute('data-cat') === id); });
      var host = U.$('#ll', node);
      if (id === '__fav') items = Store.favList('live');
      else if (id === '__recent') items = Store.history().filter(function (h) { return h.kind === 'live'; });
      else items = Api.liveIn(id);
      host.innerHTML = ''; host.scrollTop = 0;
      if (!items.length) { host.innerHTML = '<div class="empty">' + (id === '__fav' ? 'Aucun favori.<br>Appuie sur la touche <b style="color:#c99a00">jaune</b> sur une chaîne pour l\'ajouter.' : 'Aucune chaîne ici.') + '</div>'; info(null); return; }
      prog = Progressive(host, items, chanHTML, 80);
      if (focusList) Nav.focus(host.querySelector('.chan')); else info(items[0]);
    }
    function info(it) {
      var box = U.$('#li', node);
      if (!it) { box.innerHTML = ''; return; }
      var cat = null; cats.forEach(function (c) { if (c.id === String(it.cat)) cat = c; });
      box.innerHTML = '<div class="info-logo" style="' + U.img(it.icon) + '"></div><div class="info-title">' + esc(it.name) + '</div>' +
        '<div class="info-sub">Chaîne ' + esc(it.num || '') + (cat ? ' · ' + esc(cat.name) : '') + (Store.isFav('live', it.id) ? ' · ★ Favori' : '') + '</div><div id="epg"></div>';
      clearTimeout(epgT);
      epgT = setTimeout(function () {
        Api.shortEpg(it.id).then(function (list) {
          var e = U.$('#epg', node); if (!e) return;
          if (!list.length) { e.innerHTML = '<div class="epgbox"><span class="tag">Guide TV</span><div class="tm" style="margin-top:12px">Pas d\'information de programme pour cette chaîne.</div></div>'; return; }
          var n = list[0], now = Date.now() / 1000, pc = Math.max(0, Math.min(100, (now - n.start) / (n.end - n.start) * 100)), nx = list[1];
          e.innerHTML = '<div class="epgbox"><span class="tag">En ce moment</span><div class="ttl">' + esc(n.title) + '</div><div class="tm">' + U.hm(new Date(n.start * 1000)) + ' – ' + U.hm(new Date(n.end * 1000)) + '</div>' +
            '<div class="epgbar"><div style="width:' + pc + '%"></div></div>' + (n.desc ? '<div class="desc">' + esc(n.desc) + '</div>' : '') + '</div>' +
            (nx ? '<div class="epgbox"><span class="tag">À suivre</span><div class="tm" style="margin-top:10px">' + U.hm(new Date(nx.start * 1000)) + ' – ' + U.hm(new Date(nx.end * 1000)) + '</div><div class="ttl" style="margin-top:2px">' + esc(nx.title) + '</div>' +
              (nx.desc ? '<div class="desc" style="max-height:62px">' + esc(nx.desc) + '</div>' : '') + '</div>' : '');
        });
      }, 300);
    }
    function play(i) {
      playingId = items[i].id;
      Player.open(items[i], { list: items, index: i, onClose: function (last) {
        playingId = last ? last.id : null;
        var k = -1; items.forEach(function (x, j) { if (last && String(x.id) === String(last.id)) k = j; });
        refresh(); if (k > -1) { prog.ensure(k); var e = node.querySelector('.chan[data-i="' + k + '"]'); if (e) Nav.focus(e); }
      } });
    }
    function refresh() {
      var f = Nav.get(), i = f && f.classList.contains('chan') ? f.getAttribute('data-i') : null;
      U.$all('.chan', node).forEach(function (el) { var j = Number(el.getAttribute('data-i')); el.outerHTML = chanHTML(items[j], j); });
      if (i !== null) { var el = node.querySelector('.chan[data-i="' + i + '"]'); if (el) Nav.focus(el, true); }
    }
    return {
      name: 'live', tab: 'live',
      hints: [H.ok('= Regarder'), H.c('yellow', '= Favori'), ['arrows', 'CH', '= page'], H.back('= Accueil')],
      render: function (n) {
        node = n;
        node.innerHTML = '<div class="cols"><div class="col-cats panel"><div class="scroller" id="lc"></div></div>' +
          '<div class="col-list panel"><div class="scroller" id="ll"></div></div><div class="col-info panel" id="li"></div></div>';
        cats = Api.liveCats();
        var counts = Api.counts();
        var sp = specials.map(function (s) { var c = { id: s.id, name: s.name, icon: s.icon }; if (s.id === '*') c.count = counts.live; if (s.id === '__fav') c.count = Store.favList('live').length; return c; });
        curCat = Store.favList('live').length ? '__fav' : '*';
        U.$('#lc', node).innerHTML = sp.concat(cats).map(function (c) { return catHTML(c, c.id === curCat); }).join('');
        loadCat(curCat, true);
        var last = Store.lastChannel();
        if (last) { var i = -1; items.forEach(function (x, k) { if (String(x.id) === String(last.id)) i = k; }); if (i > -1) { prog.ensure(i); Nav.focus(node.querySelector('.chan[data-i="' + i + '"]')); } }
      },
      refresh: refresh,
      onFocus: function (el) {
        if (el.classList.contains('cat')) {
          var id = el.getAttribute('data-cat');
          clearTimeout(catTimer);
          if (id !== curCat) catTimer = setTimeout(function () { needAdultPin(el.textContent).then(function (ok) { if (ok) loadCat(id, false); }); }, 400);
        } else if (el.classList.contains('chan')) {
          var i = Number(el.getAttribute('data-i')); prog.ensure(i); info(items[i]);
        }
      },
      onEnter: function (el) {
        if (el.classList.contains('cat')) {
          var id = el.getAttribute('data-cat');
          needAdultPin(el.textContent).then(function (ok) { if (!ok) return; if (id !== curCat) loadCat(id, true); else { var f = node.querySelector('.chan'); if (f) Nav.focus(f); } });
          return;
        }
        if (el.classList.contains('chan')) play(Number(el.getAttribute('data-i')));
      },
      onKey: function (k, el) {
        if (k === 'yellow' && el && el.classList.contains('chan')) {
          var it = items[Number(el.getAttribute('data-i'))];
          var on = Store.toggleFav({ kind: 'live', id: it.id, name: it.name, icon: it.icon, num: it.num, url: it.url, cat: it.cat, epgId: it.epgId });
          U.toast(on ? '★ ' + it.name + ' ajoutée aux favoris' : it.name + ' retirée des favoris');
          refresh(); info(it);
          return true;
        }
        if ((k === 'chup' || k === 'chdown') && el && el.classList.contains('chan')) {
          var i2 = Math.max(0, Math.min(items.length - 1, Number(el.getAttribute('data-i')) + (k === 'chup' ? -10 : 10)));
          prog.ensure(i2); Nav.focus(node.querySelector('.chan[data-i="' + i2 + '"]')); return true;
        }
        if (/^\d$/.test(k)) { // aller directement à un numéro de chaîne
          var n = Number(k); for (var j = 0; j < items.length; j++) if (Number(items[j].num) === n) { prog.ensure(j); Nav.focus(node.querySelector('.chan[data-i="' + j + '"]')); break; }
          return true;
        }
        return false;
      }
    };
  };

  /* ================= Films & séries ================= */
  S.catalog = function (kind) {
    var isMovie = kind === 'movie';
    var node, cats = [], items = [], prog = null, curCat = null, catTimer;
    var SORTS = [['provider', 'Ordre du fournisseur'], ['recent', 'Les plus récents'], ['az', 'De A à Z']];
    function specials() {
      var s = [{ id: '__new', name: 'Ajoutés récemment', icon: 'clock' }, { id: '__fav', name: 'Favoris', icon: 'star' }];
      if (isMovie) s.push({ id: '__resume', name: 'En cours', icon: 'playo' });
      s.push({ id: '*', name: isMovie ? 'Tous les films' : 'Toutes les séries', icon: isMovie ? 'film' : 'series', count: Api.counts()[isMovie ? 'movie' : 'series'] });
      return s;
    }
    function list(id) {
      if (id === '__fav') return Store.favList(kind);
      if (id === '__resume') return Store.history().filter(function (h) { return h.kind === 'movie' && Store.getPos('movie', h.id); });
      return isMovie ? Api.vodIn(id) : Api.seriesIn(id);
    }
    function loadCat(id, focusGrid) {
      curCat = id;
      U.$all('.cat', node).forEach(function (e) { e.classList.toggle('active', e.getAttribute('data-cat') === id); });
      var host = U.$('#cg', node), title = (specials().concat(cats).filter(function (c) { return c.id === id; })[0] || {}).name || '';
      items = list(id);
      var sortName = SORTS.filter(function (s) { return s[0] === Store.settings().sort; })[0][1];
      host.innerHTML = '<div class="grid-head"><span class="h">' + esc(title) + '</span><span class="vsep"></span><span class="n">' + U.num(items.length) + (isMovie ? ' films' : ' séries') + '</span>' +
        (id !== '__new' ? '<span class="sortbtn"><span class="key"></span>Trier : ' + esc(sortName) + '</span>' : '') + '</div><div class="grid-wrap scroller" id="gw"><div class="grid" id="gg"></div></div>';
      if (!items.length) { U.$('#gw', node).innerHTML = '<div class="empty">' + (id === '__fav' ? 'Aucun favori pour l\'instant.<br>Ouvre ' + (isMovie ? 'un film' : 'une série') + ' et choisis « Ajouter aux favoris ».' : 'Rien ici pour le moment.') + '</div>'; return; }
      prog = Progressive(U.$('#gg', node), items, function (it, i) { return posterHTML(it, 'grid', i); }, 48);
      if (focusGrid) Nav.focus(node.querySelector('.poster'));
    }
    return {
      name: kind, tab: kind,
      hints: [H.ok('= Ouvrir'), H.c('yellow', '= Trier'), H.c('blue', '= Aide'), H.back('= Accueil')],
      render: function (n) {
        node = n;
        node.innerHTML = '<div class="cols"><div class="col-cats panel withhead"><div class="head">' + I(isMovie ? 'film' : 'series', 48) + (isMovie ? 'Films' : 'Séries') + '</div><div class="scroller" id="cc"></div></div><div class="col-grid" id="cg"></div></div>';
        cats = isMovie ? Api.vodCats() : Api.seriesCats();
        curCat = '__new';
        U.$('#cc', node).innerHTML = specials().concat(cats).map(function (x) { return catHTML(x, x.id === curCat); }).join('');
        loadCat(curCat, true);
      },
      onShow: function () {
        U.$all('.poster', node).forEach(function (el) { var i = Number(el.getAttribute('data-i')); if (items[i]) el.outerHTML = posterHTML(items[i], 'grid', i); });
        if (curCat === '__fav') loadCat('__fav', false);
      },
      onFocus: function (el) {
        if (el.classList.contains('cat')) {
          var id = el.getAttribute('data-cat');
          clearTimeout(catTimer);
          if (id !== curCat) catTimer = setTimeout(function () { needAdultPin(el.textContent).then(function (ok) { if (ok) loadCat(id, false); }); }, 400);
        } else if (el.classList.contains('poster') && prog) prog.ensure(Number(el.getAttribute('data-i')) + 12);
      },
      onEnter: function (el) {
        if (el.classList.contains('cat')) {
          var id = el.getAttribute('data-cat');
          needAdultPin(el.textContent).then(function (ok) { if (!ok) return; if (id !== curCat) loadCat(id, true); else { var f = node.querySelector('.poster'); if (f) Nav.focus(f); } });
          return;
        }
        if (el.classList.contains('poster')) openItem(items[Number(el.getAttribute('data-i'))]);
      },
      onKey: function (k) {
        if (k === 'yellow') {
          App.choose('Trier', SORTS.map(function (s) { return { label: s[1], value: s[0] }; }), Store.settings().sort).then(function (v) {
            if (v) { Store.setSetting('sort', v); loadCat(curCat, false); var c = node.querySelector('.cat[data-cat="' + curCat + '"]'); if (c) Nav.focus(c, true); }
          });
          return true;
        }
        return false;
      }
    };
  };

  return S;
})();
