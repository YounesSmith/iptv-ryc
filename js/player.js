/* IPTV RYC — lecteur vidéo (AVPlay Samsung ; repli HTML5 pour les essais sur ordinateur) */
var Player = (function () {
  var av = (window.webapis && webapis.avplay) ? webapis.avplay : null;
  var video = null, st = null;
  var hideTimer, progTimer, saveTimer, startTimer, numBuf = '', numTimer, sleepTimer, sleepAt = 0;
  var opts = { open: false, audio: [], text: [], audioSel: 0, textSel: -1 };

  function el(id) { return document.getElementById(id); }
  function isOpen() { return !!st; }
  function isLive() { return st && st.item.kind === 'live'; }

  /* ---------- Bandeaux ---------- */
  function showUI(stay) {
    el('player-ui').classList.remove('fade');
    clearTimeout(hideTimer);
    if (!stay && !opts.open) hideTimer = setTimeout(function () { el('player-ui').classList.add('fade'); }, Store.settings().infoDelay * 1000);
  }
  function status(msg) { el('p-status').innerHTML = msg || ''; }

  function help() {
    var s = '<span class="dot">•</span>';
    if (isLive()) return '◀ ▶ infos ' + s + ' <span class="k">OK</span> options ' + s + ' ▲▼ chaîne précédente / suivante ' + s + ' <span class="k">Retour</span> quitter';
    return '◀ ▶ déplacer ' + s + ' <span class="k">0-9</span> aller à la minute ' + s + ' <span class="k b">Bleu</span> +3 min ' + s + ' <span class="k">OK</span> pause ' + s + ' ▼ options ' + s + ' <span class="k">Retour</span> quitter';
  }

  function fillUI() {
    var it = st.item, live = isLive();
    el('p-title').textContent = live ? (it.epgTitle || it.name) : it.name;
    var sub = '';
    if (it.kind === 'episode') sub = 'Saison ' + it.season + ' · Épisode ' + it.num;
    else if (it.kind === 'movie') sub = it.year ? String(it.year) : '';
    else if (it.kind === 'replay') sub = 'REPLAY · ' + (it.sub || '');
    el('p-sub').textContent = sub;
    if (it.kind === 'episode' && st.seriesName) el('p-title').textContent = st.seriesName;
    el('p-prog').style.visibility = live ? 'hidden' : 'visible';
    el('p-help').innerHTML = help();
    var lv = el('p-live');
    if (live) {
      lv.classList.remove('hidden');
      lv.innerHTML = '<span class="tag">' + I('signal', 22) + 'TV EN DIRECT</span><div class="lrow"><div class="chn">Ch.<span>' + U.esc(it.num || st.index + 1) + '</span></div>' +
        '<div style="flex:1;min-width:0"><div class="lname">' + U.esc(it.name) + '</div><div class="lprog">' + I('play', 20) + 'En cours : <span id="pl-now">…</span></div>' +
        '<div class="lprog" style="background:#f3f6fd">' + I('chevr', 20) + 'À suivre : <span id="pl-next">…</span></div></div></div>';
      el('p-title').textContent = it.name;
      Api.shortEpg(it.id).then(function (list) {
        if (!st || st.item !== it) return;
        var now = list[0], nx = list[1];
        if (el('pl-now')) el('pl-now').textContent = now ? now.title + ' (' + U.hm(new Date(now.start * 1000)) + ' – ' + U.hm(new Date(now.end * 1000)) + ')' : 'pas d\'information';
        if (el('pl-next')) el('pl-next').textContent = nx ? nx.title + ' (' + U.hm(new Date(nx.start * 1000)) + ')' : '—';
        if (now) { el('p-title').textContent = now.title; el('p-sub').textContent = U.hm(new Date(now.start * 1000)) + ' – ' + U.hm(new Date(now.end * 1000)); }
      });
    } else lv.classList.add('hidden');
  }

  function tick() {
    if (!st || isLive()) return;
    var t = curTime(), d = duration();
    if (d > 0) {
      marks(d);
      if (scrub) return;
      var pc = Math.min(100, t / d * 100);
      el('p-fill').style.width = pc + '%'; el('p-knob').style.left = pc + '%';
      el('p-cur').textContent = U.dur(t); el('p-dur').textContent = U.dur(d);
    }
  }

  /* ---------- Moteur ---------- */
  function curTime() { try { return av ? av.getCurrentTime() / 1000 : (video.currentTime || 0); } catch (e) { return 0; } }
  function duration() {
    var d = 0;
    try { d = av ? av.getDuration() / 1000 : (isFinite(video.duration) ? video.duration : 0); } catch (e) { d = 0; }
    if (!(d > 0) && st && st.item.durationSecs) d = st.item.durationSecs;
    return d > 0 ? d : 0;
  }

  function stopEngine() {
    clearTimeout(startTimer);
    if (av) { try { av.stop(); } catch (e) {} try { av.close(); } catch (e) {} }
    if (video) { try { video.pause(); video.removeAttribute('src'); video.load(); } catch (e) {} }
    el('p-subtitle').textContent = '';
  }

  function applyAspect() {
    if (!av) return;
    var a = Store.settings().aspect;
    try {
      if (a === 'full') { av.setDisplayRect(0, 0, 1920, 1080); av.setDisplayMethod('PLAYER_DISPLAY_MODE_FULL_SCREEN'); }
      else if (a === '43') { av.setDisplayMethod('PLAYER_DISPLAY_MODE_FULL_SCREEN'); av.setDisplayRect(240, 0, 1440, 1080); }
      else if (a === '169') { av.setDisplayMethod('PLAYER_DISPLAY_MODE_FULL_SCREEN'); av.setDisplayRect(0, 0, 1920, 1080); }
      else { av.setDisplayRect(0, 0, 1920, 1080); av.setDisplayMethod('PLAYER_DISPLAY_MODE_LETTER_BOX'); }
    } catch (e) {}
  }

  function readTracks() {
    opts.audio = []; opts.text = [];
    if (!av) return;
    try {
      av.getTotalTrackInfo().forEach(function (t) {
        var lang = '';
        try { var x = JSON.parse(t.extra_info); lang = x.language || x.track_lang || ''; } catch (e) {}
        if (t.type === 'AUDIO') opts.audio.push({ index: t.index, lang: lang });
        if (t.type === 'TEXT') opts.text.push({ index: t.index, lang: lang });
      });
    } catch (e) {}
  }
  function langName(l, i) {
    var m = { fr: 'Français', fre: 'Français', fra: 'Français', en: 'English', eng: 'English', ar: 'العربية', ara: 'العربية', es: 'Español', spa: 'Español', it: 'Italiano', ita: 'Italiano', de: 'Deutsch', ger: 'Deutsch', deu: 'Deutsch', pt: 'Português', por: 'Português' };
    return m[String(l || '').toLowerCase()] || (l ? String(l).toUpperCase() : 'Piste ' + (i + 1));
  }

  function startEngine(url, startAt) {
    stopEngine();
    status('<div class="spinner" style="margin:0 auto 20px"></div>Ouverture…');
    st.started = false;
    startTimer = setTimeout(function () { if (st && !st.started) onFail('timeout'); }, 25000);
    var buf = { low: 2, normal: 4, high: 10 }[Store.settings().buffer] || 4;

    if (av) {
      try {
        av.open(url);
        applyAspect();
        try { av.setBufferingParam('PLAYER_BUFFER_FOR_PLAY', 'PLAYER_BUFFER_SIZE_IN_SECOND', buf); } catch (e) {}
        av.setListener({
          onbufferingstart: function () { if (st && st.started) status('Mise en mémoire…'); },
          onbufferingprogress: function (p) { if (st && st.started) status('Mise en mémoire… ' + p + ' %'); },
          onbufferingcomplete: function () { status(''); },
          oncurrentplaytime: function () { if (st && !st.started) { st.started = true; clearTimeout(startTimer); status(''); } },
          onstreamcompleted: function () { onEnded(); },
          onerror: function (e) { onFail(String(e)); },
          onsubtitlechange: function (dur, text) { el('p-subtitle').textContent = text || ''; setTimeout(function () { if (el('p-subtitle').textContent === text) el('p-subtitle').textContent = ''; }, Math.max(1500, Number(dur) || 3000)); },
          onevent: function () {}
        });
        av.prepareAsync(function () {
          if (!st) return;
          readTracks();
          try { av.setSilentSubtitle(true); } catch (e) {}
          opts.textSel = -1; opts.audioSel = 0;
          av.play();
          st.started = true; clearTimeout(startTimer); status('');
          if (startAt > 0) { try { av.seekTo(startAt * 1000, function () {}, function () {}); } catch (e) {} }
        }, function (err) { onFail(err && err.name ? err.name : String(err)); });
      } catch (e) { onFail(e && e.name ? e.name : String(e)); }
    } else {
      video = video || el('html5-player');
      video.onplaying = function () { if (st) { st.started = true; clearTimeout(startTimer); status(''); } };
      video.onwaiting = function () { if (st && st.started) status('Mise en mémoire…'); };
      video.onended = onEnded;
      video.onerror = function () { onFail('HTML5_' + (video.error ? video.error.code : '?')); };
      video.src = url;
      if (startAt > 0) video.currentTime = startAt;
      var p = video.play(); if (p && p.catch) p.catch(function () {});
    }
  }

  function onFail(code) {
    if (!st) return;
    clearTimeout(startTimer);
    var it = st.item;
    if (it.kind === 'live' && !it.url && !st.triedAlt && Store.settings().altFormat) {
      st.triedAlt = true;
      st.fmt = st.fmt === 'm3u8' ? 'ts' : 'm3u8';
      status('Nouvel essai en format ' + (st.fmt === 'm3u8' ? 'HLS' : 'TS') + '…');
      startEngine(Api.streamUrl(it, st.fmt), 0);
      return;
    }
    st.failed = true;
    status('<div style="font-size:42px;margin-bottom:14px">' + I('alert', 46) + '&nbsp; La vidéo ne démarre pas</div>' +
      '<div style="font-size:26px;font-weight:600;color:#d7deee">' +
      (code === 'timeout' ? 'Aucune image reçue après 25 secondes.' : 'Erreur du lecteur : ' + U.esc(code)) +
      '<br>Le serveur vidéo ne répond pas depuis cette connexion, ou ce contenu est hors service.<br>' +
      (isLive() ? 'Change de chaîne avec ▲ ▼, ou lance le <b>Diagnostic</b> depuis l\'accueil.' : 'Réessaie plus tard ou lance le <b>Diagnostic</b> depuis l\'accueil.') + '</div>');
    showUI(true);
  }

  function onEnded() {
    if (!st) return;
    savePos(true);
    if (st.item.kind === 'episode' && Store.settings().autoNext && st.list && st.index < st.list.length - 1) {
      U.toast('Épisode suivant…');
      go(st.index + 1, 0);
    } else close();
  }

  function savePos(ended) {
    if (!st || isLive() || !st.started) return;
    var t = curTime(), d = duration();
    if (d > 0) Store.setPos(st.item.kind, st.item.id, ended ? d : t, d);
  }

  /* ---------- Ouverture / fermeture ---------- */
  // o : { list, index, seriesName, startAt, onClose }
  function open(item, o) {
    o = o || {};
    st = { item: item, list: o.list || [item], index: o.index || 0, seriesName: o.seriesName, onClose: o.onClose };
    document.body.classList.add('playing');
    el('stage').classList.add('behind');
    el('player-ui').classList.remove('hidden');
    (av ? el('av-player') : el('html5-player')).classList.add('on');
    play(Store.settings().resume ? (o.startAt || 0) : 0);
    clearInterval(progTimer); progTimer = setInterval(tick, 1000);
    clearInterval(saveTimer); saveTimer = setInterval(function () { savePos(false); }, 10000);
  }

  function play(startAt) {
    var it = st.item;
    st.triedAlt = false; st.failed = false; st.fmt = Store.settings().format;
    closeOptions();
    fillUI(); showUI();
    Store.pushHistory({ kind: it.kind, id: it.id, name: it.name, icon: it.icon, num: it.num, ext: it.ext, url: it.url,
      season: it.season, seriesId: it.seriesId, seriesName: st.seriesName, cat: it.cat, epgId: it.epgId, year: it.year });
    if (it.kind === 'live') Store.setLastChannel({ id: it.id, name: it.name, icon: it.icon, num: it.num, url: it.url, cat: it.cat, kind: 'live' });
    startEngine(Api.streamUrl(it, st.fmt), startAt);
  }

  function go(index, startAt) {
    if (!st || !st.list.length) return;
    savePos(false);
    var n = st.list.length;
    st.index = ((index % n) + n) % n;
    st.item = st.list[st.index];
    if (startAt === undefined) { var p = Store.getPos(st.item.kind, st.item.id); startAt = p ? p.t : 0; }
    play(startAt);
  }

  function close() {
    if (!st) return;
    savePos(false);
    var cb = st.onClose, it = st.item;
    clearTimeout(scrubTimer); scrub = null; clearTimeout(numTimer); numBuf = ''; el('numzap').classList.add('hidden');
    if (el('p-target')) el('p-target').classList.add('hidden'); el('p-fill').parentNode.classList.remove('scrub');
    clearInterval(progTimer); clearInterval(saveTimer); clearTimeout(hideTimer);
    closeOptions();
    stopEngine();
    st = null;
    status('');
    document.body.classList.remove('playing');
    U.$all('#av-player, #html5-player').forEach(function (e) { e.classList.remove('on'); });
    el('player-ui').classList.add('hidden');
    el('stage').classList.remove('behind');
    Nav.clear();
    if (cb) cb(it);
  }

  function togglePause() {
    try {
      var paused = av ? av.getState() === 'PAUSED' : video.paused;
      if (paused) { av ? av.play() : video.play(); status(''); showUI(); }
      else { av ? av.pause() : video.pause(); status('❚❚&nbsp; Pause'); showUI(true); }
    } catch (e) {}
  }
  function seekTo(t) {
    var d = duration();
    t = Math.max(0, d ? Math.min(d - 5, t) : t);
    try { if (av) av.seekTo(Math.round(t * 1000), function () {}, function () {}); else video.currentTime = t; } catch (e) {}
    el('p-cur').textContent = U.dur(t);
    if (d) { el('p-fill').style.width = (t / d * 100) + '%'; el('p-knob').style.left = (t / d * 100) + '%'; }
    showUI();
  }
  function seek(delta) {
    if (!st || isLive()) return;
    seekTo(curTime() + delta);
  }

  /* Repères toutes les 10 minutes sur la barre */
  function marks(d) {
    var tr = el('p-fill') && el('p-fill').parentNode;
    if (!tr || tr.getAttribute('data-md') === String(Math.round(d))) return;
    tr.setAttribute('data-md', String(Math.round(d)));
    U.$all('.p-mark', tr).forEach(function (m) { m.parentNode.removeChild(m); });
    if (d < 1200 || d > 6 * 3600) return;
    for (var t = 600; t < d - 30; t += 600) {
      var m = document.createElement('span'); m.className = 'p-mark' + (t % 3600 === 0 ? ' h' : '');
      m.style.left = (t / d * 100) + '%'; tr.appendChild(m);
    }
  }

  /* Curseur : ◀ ▶ déplacent un repère sans couper la vidéo, OK saute, Retour annule */
  var scrub = null, scrubTimer;
  function scrubLabel(t) {
    var tr = el('p-fill').parentNode, lb = el('p-target');
    if (!lb) { lb = document.createElement('div'); lb.id = 'p-target'; tr.appendChild(lb); }
    var d = duration();
    lb.innerHTML = U.dur(t) + (d ? '<small> / ' + U.dur(d) + '</small>' : '');
    lb.style.left = (d ? t / d * 100 : 0) + '%';
    lb.classList.remove('hidden');
    tr.classList.add('scrub');
  }
  function scrubEnd(apply) {
    clearTimeout(scrubTimer);
    if (!scrub) return;
    var t = scrub.t; scrub = null;
    var lb = el('p-target'); if (lb) lb.classList.add('hidden');
    var tr = el('p-fill').parentNode; tr.classList.remove('scrub');
    if (apply) seekTo(t); else { tick(); showUI(); }
  }
  function scrubMove(dir) {
    if (!st || isLive()) return;
    var now = Date.now(), d = duration();
    if (!scrub) scrub = { t: curTime(), n: 0, last: 0 };
    scrub.n = now - scrub.last < 450 ? scrub.n + 1 : 0;
    scrub.last = now;
    var step = scrub.n < 5 ? 10 : scrub.n < 12 ? 30 : scrub.n < 24 ? 60 : 300;
    scrub.t = Math.max(0, scrub.t + dir * step);
    if (d) scrub.t = Math.min(d - 5, scrub.t);
    if (d) { el('p-fill').style.width = (scrub.t / d * 100) + '%'; el('p-knob').style.left = (scrub.t / d * 100) + '%'; }
    scrubLabel(scrub.t);
    showUI(true);
    clearTimeout(scrubTimer);
    scrubTimer = setTimeout(function () { scrubEnd(true); }, 2500);
  }

  /* Chiffres pendant un replay / film : aller à la minute tapée (45 = 45:00, 105 = 1:05:00) */
  function gotoDigit(dg) {
    numBuf = (numBuf + dg).slice(-4);
    var n = numBuf, h = 0, m = 0;
    if (n.length <= 2) m = Number(n); else { h = Number(n.slice(0, n.length - 2)); m = Number(n.slice(-2)); }
    var t = h * 3600 + m * 60, z = el('numzap');
    z.innerHTML = '<small style="font-size:34px;display:block;font-weight:700">Aller à</small>' + U.dur(t);
    z.classList.remove('hidden');
    clearTimeout(numTimer);
    numTimer = setTimeout(function () {
      z.classList.add('hidden'); numBuf = '';
      var d = duration();
      if (d && t >= d) { U.toast('La vidéo dure ' + U.dur(d)); return; }
      seekTo(t);
    }, 1600);
  }

  function zapDigit(d) {
    numBuf = (numBuf + d).slice(-4);
    var z = el('numzap'); z.textContent = numBuf; z.classList.remove('hidden');
    clearTimeout(numTimer);
    numTimer = setTimeout(function () {
      z.classList.add('hidden');
      var n = Number(numBuf); numBuf = '';
      for (var i = 0; i < st.list.length; i++) if (Number(st.list[i].num) === n) { go(i, 0); return; }
      U.toast('Chaîne ' + n + ' introuvable dans cette liste');
    }, 1500);
  }

  /* ---------- Options de lecture ---------- */
  var ASPECTS = [['auto', 'Automatique'], ['full', 'Plein écran'], ['169', '16:9'], ['43', '4:3']];
  var SLEEPS = [0, 15, 30, 60, 90, 120];
  function optRow(key, icon, title, valHTML) {
    return '<div class="popt focusable" data-zone="popt" data-o="' + key + '">' + I(icon, 46) + '<span class="vsep"></span><div><div class="ot">' + title + '</div>' + (valHTML ? '<div class="ov">' + valHTML + '</div>' : '') + '</div></div>';
  }
  function choices(list, sel) {
    return list.map(function (x, i) { return i === sel ? '<span class="sel">' + U.esc(x) + '</span>' : '<span>' + U.esc(x) + '</span>'; }).join(' / ');
  }
  function drawOptions(focusKey) {
    var s = Store.settings(), box = el('p-options'), it = st.item;
    var audioNames = opts.audio.length ? opts.audio.map(function (a, i) { return langName(a.lang, i); }) : ['Par défaut'];
    var textNames = ['Désactivés'].concat(opts.text.map(function (t, i) { return langName(t.lang, i); }));
    var ai = 0; ASPECTS.forEach(function (a, i) { if (a[0] === s.aspect) ai = i; });
    var left = sleepAt ? Math.max(1, Math.round((sleepAt - Date.now()) / 60000)) + ' min' : 'Désactivée';
    var fav = it.kind !== 'episode' && Store.isFav(it.kind, it.id);
    box.innerHTML = '<h2>Options de lecture</h2>' +
      optRow('audio', 'volume', 'Piste audio', choices(audioNames, opts.audio.length ? opts.audioSel : 0)) +
      optRow('text', 'subs', 'Sous-titres', choices(textNames, opts.textSel + 1)) +
      optRow('aspect', 'monitor', 'Format d\'image', U.esc(ASPECTS[ai][1])) +
      optRow('sleep', 'moon', 'Mise en veille', U.esc(left)) +
      (isLive() ? optRow('format', 'signal', 'Format du direct', st.fmt === 'm3u8' ? 'HLS' : 'TS') : '') +
      (it.kind !== 'episode' ? optRow('fav', fav ? 'starf' : 'star', fav ? 'Retirer des favoris' : 'Ajouter aux favoris', '') : '');
    Nav.first(focusKey ? '[data-o="' + focusKey + '"]' : null);
  }
  function openOptions() {
    opts.open = true;
    var box = el('p-options'); box.classList.remove('hidden'); el('p-live').style.visibility = 'hidden'; U.$('.p-help').style.visibility = 'hidden';
    Nav.setRoot(box);
    drawOptions();
    showUI(true);
  }
  function closeOptions() {
    if (!opts.open) return;
    opts.open = false;
    el('p-options').classList.add('hidden'); el('p-live').style.visibility = ''; U.$('.p-help').style.visibility = '';
    Nav.setRoot(null); Nav.clear();
    showUI();
  }
  function optEnter(k, dir) {
    var s = Store.settings(); dir = dir || 1;
    if (k === 'audio' && opts.audio.length > 1) {
      opts.audioSel = (opts.audioSel + dir + opts.audio.length) % opts.audio.length;
      try { av.setSelectTrack('AUDIO', opts.audio[opts.audioSel].index); } catch (e) {}
    }
    if (k === 'audio' && opts.audio.length <= 1) U.toast('Une seule piste audio pour ce contenu');
    if (k === 'text') {
      if (!opts.text.length) U.toast('Pas de sous-titres pour ce contenu');
      else {
        opts.textSel = ((opts.textSel + 1 + dir) % (opts.text.length + 1) + opts.text.length + 1) % (opts.text.length + 1) - 1;
        try {
          if (opts.textSel < 0) { av.setSilentSubtitle(true); el('p-subtitle').textContent = ''; }
          else { av.setSelectTrack('TEXT', opts.text[opts.textSel].index); av.setSilentSubtitle(false); }
        } catch (e) {}
      }
    }
    if (k === 'aspect') {
      var ai = 0; ASPECTS.forEach(function (a, i) { if (a[0] === s.aspect) ai = i; });
      Store.setSetting('aspect', ASPECTS[(ai + dir + ASPECTS.length) % ASPECTS.length][0]); applyAspect();
    }
    if (k === 'sleep') {
      var cur = sleepAt ? Math.round((sleepAt - Date.now()) / 60000) : 0, idx = 0;
      SLEEPS.forEach(function (m, i) { if (m <= cur + 1) idx = i; });
      var m2 = SLEEPS[(idx + dir + SLEEPS.length) % SLEEPS.length];
      clearTimeout(sleepTimer); sleepAt = 0;
      if (m2) { sleepAt = Date.now() + m2 * 60000; sleepTimer = setTimeout(function () { sleepAt = 0; close(); U.toast('Mise en veille : lecture arrêtée'); }, m2 * 60000); }
    }
    if (k === 'format') { st.fmt = st.fmt === 'm3u8' ? 'ts' : 'm3u8'; st.triedAlt = true; startEngine(Api.streamUrl(st.item, st.fmt), 0); }
    if (k === 'fav') {
      var it = st.item, on = Store.toggleFav({ kind: it.kind, id: it.id, name: it.name, icon: it.icon, num: it.num, ext: it.ext, url: it.url, cat: it.cat, year: it.year });
      U.toast(on ? '★ Ajouté aux favoris' : 'Retiré des favoris');
    }
    drawOptions(k);
  }

  /* ---------- Touches ---------- */
  function key(k) {
    if (!st) return false;
    var live = isLive();
    if (opts.open) {
      var f = Nav.get(), ok = f && f.getAttribute('data-o');
      if (k === 'back') closeOptions();
      else if (k === 'enter' || k === 'right') { if (ok) optEnter(ok, 1); }
      else if (k === 'left') { if (ok) optEnter(ok, -1); }
      else if (k === 'up' || k === 'down') Nav.move(k);
      return true;
    }
    switch (k) {
      case 'back': if (scrub) { scrubEnd(false); return true; } close(); return true;
      case 'stop': close(); return true;
      case 'enter': if (scrub) { scrubEnd(true); return true; } if (live) openOptions(); else togglePause(); return true;
      case 'playpause': case 'pause': if (!live) togglePause(); return true;
      case 'play': if (!live) { try { av ? av.play() : video.play(); status(''); } catch (e) {} } return true;
      case 'up': case 'chup': if (live) go(st.index + 1, 0); else showUI(); return true;
      case 'down': if (live) go(st.index - 1, 0); else openOptions(); return true;
      case 'chdown': if (live) go(st.index - 1, 0); return true;
      case 'left': if (live) showUI(); else scrubMove(-1); return true;
      case 'right': if (live) showUI(); else scrubMove(1); return true;
      case 'blue': if (!live) seek(180); return true;
      case 'rew': seek(-60); return true;
      case 'ff': seek(60); return true;
      case 'info': case 'green': openOptions(); return true;
      case 'yellow':
        var it = st.item;
        if (it.kind !== 'episode') { var on = Store.toggleFav({ kind: it.kind, id: it.id, name: it.name, icon: it.icon, num: it.num, ext: it.ext, url: it.url, cat: it.cat }); U.toast(on ? '★ Ajouté aux favoris' : 'Retiré des favoris'); }
        return true;
    }
    if (/^\d$/.test(k) && live) { zapDigit(k); return true; }
    if (/^\d$/.test(k) && !live) { gotoDigit(k); return true; }
    showUI();
    return true;
  }

  return { open: open, close: close, key: key, isOpen: isOpen };
})();
