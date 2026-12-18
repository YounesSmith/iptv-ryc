/* IPTV RYC — utilitaires */
var U = (function () {
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function b64(s) {
    if (!s) return '';
    try {
      var bin = atob(s);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      if (window.TextDecoder) return new TextDecoder('utf-8').decode(bytes);
      return decodeURIComponent(escape(bin));
    } catch (e) { return s; }
  }

  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function hm(d) {
    var h24 = true; try { h24 = Store.settings().clock24; } catch (e) {}
    if (h24) return pad(d.getHours()) + ':' + pad(d.getMinutes());
    var h = d.getHours() % 12 || 12; return h + ':' + pad(d.getMinutes()) + (d.getHours() < 12 ? ' am' : ' pm');
  }
  function num(n) { return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f'); }
  function ago(ts) {
    if (!ts) return 'jamais';
    var d = new Date(ts), now = new Date();
    var same = d.toDateString() === now.toDateString();
    var y = new Date(now.getTime() - 86400000).toDateString() === d.toDateString();
    return (same ? 'aujourd\'hui ' : (y ? 'hier ' : d.getDate() + '/' + pad(d.getMonth() + 1) + ' ')) + d.getHours() + ' h ' + pad(d.getMinutes());
  }
  function dur(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return (h ? h + ':' + pad(m) : m) + ':' + pad(s);
  }
  function dateFr(ts) {
    if (!ts) return 'illimité';
    var d = new Date(Number(ts) * 1000);
    var mois = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
    return d.getDate() + ' ' + mois[d.getMonth()] + ' ' + d.getFullYear();
  }
  function daysLeft(ts) {
    if (!ts) return null;
    return Math.ceil((Number(ts) * 1000 - Date.now()) / 86400000);
  }

  /* Requête HTTP (XHR : le plus fiable sur les télés Samsung) */
  function http(url, opts) {
    opts = opts || {};
    return new Promise(function (resolve, reject) {
      var x = new XMLHttpRequest();
      x.open('GET', url, true);
      x.timeout = opts.timeout || 25000;
      if (opts.type) x.responseType = opts.type;
      if (opts.onprogress) x.onprogress = function (e) { opts.onprogress(e.loaded, e.lengthComputable ? e.total : 0); };
      if (opts.xhr) opts.xhr(x);
      x.onload = function () {
        if (x.status >= 200 && x.status < 300) resolve(opts.type ? x.response : x.responseText);
        else { var e = new Error('HTTP ' + x.status); e.status = x.status; reject(e); }
      };
      x.onerror = function () { var e = new Error('Réseau'); e.status = 0; reject(e); };
      x.ontimeout = function () { var e = new Error('Délai dépassé'); e.status = -1; reject(e); };
      x.send();
    });
  }
  function json(url, opts) {
    return http(url, opts).then(function (t) {
      if (t === '' || t == null) { var e = new Error('Réponse vide'); e.empty = true; throw e; }
      try { return JSON.parse(t); } catch (err) { var e2 = new Error('Réponse illisible'); e2.raw = t; throw e2; }
    });
  }

  var toastTimer;
  function toast(msg, ms) {
    var t = $('#toast');
    t.textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.add('hidden'); }, ms || 3200);
  }
  var loaderCount = 0;
  function loading(on, text) {
    loaderCount = Math.max(0, loaderCount + (on ? 1 : -1));
    if (text) $('#loader-text').textContent = text;
    $('#loader').classList.toggle('hidden', loaderCount === 0);
    if (!loaderCount) $('#loader-text').textContent = 'Chargement…';
  }
  function loaderReset() { loaderCount = 0; $('#loader').classList.add('hidden'); }

  function norm(s) {
    s = String(s || '').toLowerCase();
    if (s.normalize) s = s.normalize('NFD').replace(/[̀-ͯ]/g, '');
    return s;
  }
  function debounce(fn, ms) {
    var t; return function () { var a = arguments, self = this; clearTimeout(t); t = setTimeout(function () { fn.apply(self, a); }, ms); };
  }
  function img(url) {
    if (!url || typeof url !== 'string' || url.length < 8) return '';
    return 'background-image:url(&quot;' + esc(url).replace(/\(/g, '%28').replace(/\)/g, '%29') + '&quot;)';
  }

  return { num: num, ago: ago, esc: esc, $: $, $all: $all, b64: b64, hm: hm, dur: dur, dateFr: dateFr, daysLeft: daysLeft, pad: pad,
    http: http, json: json, toast: toast, loading: loading, loaderReset: loaderReset, norm: norm, debounce: debounce, img: img };
})();
