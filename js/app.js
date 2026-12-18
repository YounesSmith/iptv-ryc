/* IPTV RYC — cœur de l'application : démarrage, onglets, pile d'écrans, touches, fenêtres */
var App = (function () {
  var stack = [];

  var KEYS = {
    37: 'left', 38: 'up', 39: 'right', 40: 'down', 13: 'enter', 10009: 'back', 27: 'back', 8: 'back',
    427: 'chup', 428: 'chdown', 33: 'chup', 34: 'chdown',
    10252: 'playpause', 415: 'play', 19: 'pause', 413: 'stop', 417: 'ff', 412: 'rew',
    403: 'red', 404: 'green', 405: 'yellow', 406: 'blue', 112: 'red', 113: 'green', 114: 'yellow', 115: 'blue', 457: 'info'
  };
  var TABS = [['home', 'Accueil', 'home'], ['live', 'Direct', 'live'], ['movie', 'Films', 'film'], ['series', 'Séries', 'series'],
    ['guide', 'Guide TV', 'guide'], ['replay', 'Replay', 'history'], ['search', 'Recherche', 'search'], ['settings', 'Paramètres', 'settings']];

  function screen() { return stack.length ? stack[stack.length - 1].screen : null; }

  /* ---------- Démarrage ---------- */
  function init() {
    if (window.innerWidth && Math.abs(window.innerWidth - 1920) > 20) document.body.style.zoom = window.innerWidth / 1920;
    registerKeys();
    document.addEventListener('keydown', onKey, true);
    U.$('#st-wifi').innerHTML = I('wifi', 30);
    U.$('#st-user').innerHTML = I('user', 30);
    clock(); setInterval(clock, 10000);

    var lists = Store.playlists();
    if (!lists.length) { push(Screens.addList({ first: true })); return; }
    if (lists.length > 1) { push(Screens.lists()); return; }
    openList(Store.active(), true);
  }

  /* Ouvre une liste : depuis le cache si possible, sinon téléchargement avec l'écran de préparation */
  function openList(pl, startup) {
    Store.setActive(pl.id);
    Api.use(pl);
    U.loading(true, 'Ouverture de « ' + pl.name + ' »…');
    Api.load().then(function (has) {
      U.loading(false);
      if (!has || Api.needsSync()) { resetTo(Screens.prep(pl, { startup: startup })); return; }
      enterHome(startup);
      Api.login().then(function () { var s = screen(); if (s && s.name === 'home' && s.refresh) s.refresh(); }, function () {});
    });
  }
  function enterHome(startup) {
    resetTo(Screens.home());
    var last = Store.lastChannel();
    if (startup && Store.settings().startup === 'last' && last) {
      var full = Api.findLive(last.id) || last;
      var list = Api.liveIn(full.cat || '*');
      var i = 0; list.forEach(function (x, k) { if (String(x.id) === String(full.id)) i = k; });
      Player.open(list[i] || full, { list: list.length ? list : [full], index: i });
    }
  }

  function registerKeys() {
    try {
      var keys = ['MediaPlayPause', 'MediaPlay', 'MediaPause', 'MediaStop', 'MediaFastForward', 'MediaRewind', 'ChannelUp', 'ChannelDown',
        'ColorF0Red', 'ColorF1Green', 'ColorF2Yellow', 'ColorF3Blue', 'Info', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
      if (tizen.tvinputdevice.registerKeyBatch) tizen.tvinputdevice.registerKeyBatch(keys);
      else keys.forEach(function (k) { try { tizen.tvinputdevice.registerKey(k); } catch (e) {} });
    } catch (e) { /* hors télé */ }
  }
  function clock() {
    U.$('#clock').textContent = U.hm(new Date());
    var on = navigator.onLine !== false;
    try { if (window.webapis && webapis.network) on = webapis.network.isConnectedToGateway(); } catch (e) {}
    U.$('#st-wifi').style.color = on ? '#1F4FD8' : '#D62839';
  }

  /* ---------- Barre du haut ---------- */
  function topbar(scr) {
    var tabs = U.$('#navtabs'), crumb = U.$('#crumb');
    if (scr.tab) {
      crumb.textContent = '';
      crumb.style.display = 'none';
      tabs.style.display = '';
      tabs.innerHTML = TABS.map(function (t) {
        return '<div class="navtab focusable' + (t[0] === scr.tab ? ' current' : '') + '" data-zone="nav" data-tab="' + t[0] + '">' + I(t[2], 30) + t[1] + '</div>';
      }).join('');
    } else {
      tabs.innerHTML = ''; tabs.style.display = 'none';
      crumb.style.display = ''; crumb.textContent = scr.crumb || '';
    }
  }
  function goTab(key) {
    var map = { home: Screens.home, live: Screens.live, movie: function () { return Screens.catalog('movie'); }, series: function () { return Screens.catalog('series'); },
      guide: Screens.guide, replay: Screens.replay, search: Screens.search, settings: Screens.settings };
    if (!Api.hasData() && key !== 'settings') { U.toast('Aucune liste chargée'); return; }
    resetTo(Screens.home());
    if (key !== 'home') push(map[key]());
  }

  /* ---------- Pile d'écrans ---------- */
  function mount(entry) {
    var host = U.$('#screen');
    host.innerHTML = '';
    host.appendChild(entry.node);
    topbar(entry.screen);
    hints(entry.screen.hints || []);
  }
  function hints(list) {
    U.$('#hints').innerHTML = list.map(function (h) {
      var label = h[1] || '';
      return '<span class="hint k-' + h[0] + '"><span class="key">' + label + '</span>' + U.esc(h[2]) + '</span>';
    }).join('');
  }
  function push(scr) {
    if (Kb.isOpen()) Kb.close(false);
    var cur = stack[stack.length - 1];
    if (cur) cur.focusEl = Nav.get();
    var node = document.createElement('div');
    node.className = 'screen-node';
    var entry = { screen: scr, node: node };
    stack.push(entry);
    mount(entry);
    Nav.clear();
    scr.render(node);
    if (!Nav.get()) Nav.first();
  }
  function pop() {
    if (stack.length <= 1) return false;
    var gone = stack.pop();
    if (gone.screen.onLeave) gone.screen.onLeave();
    var prev = stack[stack.length - 1];
    mount(prev);
    Nav.clear();
    if (prev.screen.onShow) prev.screen.onShow(prev.node);
    if (prev.focusEl && prev.node.contains(prev.focusEl)) Nav.focus(prev.focusEl, true); else Nav.first();
    return true;
  }
  function replace(scr) { if (stack.length) { var g = stack.pop(); if (g.screen.onLeave) g.screen.onLeave(); } push(scr); }
  function resetTo(scr) { stack.forEach(function (e) { if (e.screen.onLeave) e.screen.onLeave(); }); stack = []; push(scr); }

  /* ---------- Touches ---------- */
  function keyName(e) {
    var c = e.keyCode;
    if (c >= 48 && c <= 57) return String(c - 48);
    if (c >= 96 && c <= 105) return String(c - 96);
    return KEYS[c] || null;
  }

  function onKey(e) {
    // clavier physique (Bluetooth / ordinateur) pendant la saisie
    if (Kb.isOpen() && e.key && e.key.length === 1 && !/[0-9]/.test(e.key) && e.keyCode !== 13) {
      e.preventDefault(); Kb.typeChar && Kb.typeChar(e.key); return;
    }
    var k = keyName(e);
    if (!k) return;
    e.preventDefault();

    if (!U.$('#modal').classList.contains('hidden')) { modalKey(k); return; }
    if (Player.isOpen()) { Player.key(k); return; }
    if (Kb.isOpen()) { Kb.key(k); return; }

    var scr = screen(), el = Nav.get();
    if (el && el.getAttribute('data-zone') === 'nav') {
      if (k === 'enter') { goTab(el.getAttribute('data-tab')); return; }
      if (k === 'back') { Nav.first(); return; }
    }
    if (scr && scr.onKey && scr.onKey(k, el)) return;

    switch (k) {
      case 'up': case 'down': case 'left': case 'right':
        Nav.move(k); break;
      case 'enter':
        if (el && scr && scr.onEnter) scr.onEnter(el); break;
      case 'back':
        if (scr && scr.onBack && scr.onBack()) return;
        if (!pop()) askExit();
        break;
      case 'blue': if (scr && scr.tab && scr.name !== 'diag') push(Screens.diag()); break;
    }
  }

  function askExit() {
    confirm('Quitter IPTV RYC ?', '', [{ label: 'Quitter', cls: 'danger', value: true }, { label: 'Rester', cls: 'primary', value: false, autofocus: true }])
      .then(function (v) { if (v) exit(); });
  }
  function exit() { try { tizen.application.getCurrentApplication().exit(); } catch (e) { U.toast('Fermeture (hors télé)'); } }

  /* ---------- Fenêtres ---------- */
  var modalCtx = null;
  function openModal(html, ctx) {
    var m = U.$('#modal');
    ctx.prevFocus = Nav.get();
    modalCtx = ctx;
    m.innerHTML = '<div class="modal-box">' + html + '</div>';
    m.classList.remove('hidden');
    Nav.clear(); Nav.first();
  }
  function closeModal(val) {
    var ctx = modalCtx; modalCtx = null;
    var m = U.$('#modal'); m.classList.add('hidden'); m.innerHTML = '';
    Nav.clear();
    if (ctx && ctx.prevFocus && document.body.contains(ctx.prevFocus)) Nav.focus(ctx.prevFocus, true);
    else if (!Player.isOpen()) Nav.first();
    if (ctx && ctx.resolve) ctx.resolve(val);
  }
  function modalKey(k) {
    if (modalCtx && modalCtx.onKey && modalCtx.onKey(k)) return;
    var el = Nav.get();
    if (k === 'back') { closeModal(null); return; }
    if (k === 'enter' && el) {
      var v = el.getAttribute('data-value');
      closeModal(v === null ? null : JSON.parse(v));
      return;
    }
    if (['up', 'down', 'left', 'right'].indexOf(k) > -1) Nav.move(k);
  }
  function confirm(title, text, buttons) {
    return new Promise(function (resolve) {
      var html = '<h2>' + U.esc(title) + '</h2>' + (text ? '<p>' + text + '</p>' : '<div style="height:20px"></div>') +
        '<div>' + buttons.map(function (b) {
          return '<span class="btn focusable ' + (b.cls || '') + (b.autofocus ? ' autofocus' : '') + '" data-value=\'' + U.esc(JSON.stringify(b.value)) + '\'>' + U.esc(b.label) + '</span>';
        }).join('') + '</div>';
      openModal(html, { resolve: resolve });
    });
  }
  function choose(title, options, current) {
    return new Promise(function (resolve) {
      var html = '<h2>' + U.esc(title) + '</h2><div class="scroller" style="max-height:700px">' + options.map(function (o) {
        var sel = JSON.stringify(o.value) === JSON.stringify(current);
        return '<div class="mopt focusable' + (sel ? ' autofocus' : '') + '" data-zone="opts" data-value=\'' + U.esc(JSON.stringify(o.value)) + '\'>' +
          '<div><div>' + U.esc(o.label) + '</div>' + (o.sub ? '<div class="s">' + U.esc(o.sub) + '</div>' : '') + '</div>' + (sel ? I('check', 34) : '') + '</div>';
      }).join('') + '</div>';
      openModal(html, { resolve: resolve });
    });
  }
  function askPin(title, text) {
    return new Promise(function (resolve) {
      var val = '';
      function boxes() { var h = ''; for (var i = 0; i < 4; i++) h += '<div class="' + (i === val.length ? 'cur' : '') + '">' + (i < val.length ? '•' : '') + '</div>'; return h; }
      var html = '<h2>' + U.esc(title || 'Code parental') + '</h2><p>' + (text || 'Tape ton code à 4 chiffres avec les touches de la télécommande.') + '</p>' +
        '<div class="pinbox" id="pinbox">' + boxes() + '</div><span class="btn focusable autofocus" data-value="null">Annuler</span>';
      openModal(html, { resolve: resolve, onKey: function (k) {
        if (/^\d$/.test(k)) { val += k; U.$('#pinbox').innerHTML = boxes(); if (val.length === 4) setTimeout(function () { closeModal(val); }, 150); return true; }
        if (k === 'left' || k === 'red') { val = val.slice(0, -1); U.$('#pinbox').innerHTML = boxes(); return true; }
        return false;
      } });
    });
  }

  return { init: init, openList: openList, enterHome: enterHome, screen: screen, push: push, pop: pop, replace: replace, resetTo: resetTo, goTab: goTab,
    setHints: hints, confirm: confirm, choose: choose, askPin: askPin, closeModal: closeModal, exit: exit };
})();

if (!window.RYC_BOOT) window.addEventListener('load', function () { App.init(); });
