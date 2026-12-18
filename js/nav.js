/* IPTV RYC — navigation à la télécommande (déplacement spatial du focus) */
var Nav = (function () {
  var current = null, override = null;

  function root() {
    var m = U.$('#modal');
    if (!m.classList.contains('hidden')) return m;
    if (override && document.body.contains(override)) return override;
    return U.$('#stage');
  }
  function setRoot(el) { override = el; }
  function all() { return U.$all('.focusable', root()).filter(function (e) { return e.offsetParent !== null || e.getClientRects().length; }); }

  function rect(e) {
    // position "logique" : on ignore le défilement des listes pour comparer dans la même colonne
    var r = e.getBoundingClientRect();
    return { l: r.left, t: r.top, r: r.right, b: r.bottom, cx: (r.left + r.right) / 2, cy: (r.top + r.bottom) / 2, w: r.width, h: r.height };
  }

  function focus(el, silent) {
    if (!el) return;
    if (current && current !== el) current.classList.remove('focused');
    current = el;
    el.classList.add('focused');
    if (el.tagName === 'INPUT') { /* le clavier s'ouvre avec OK, pas au simple survol */ }
    reveal(el);
    if (!silent && !override && App.screen() && App.screen().onFocus) App.screen().onFocus(el);
  }

  function reveal(el) {
    var sc = el.closest ? el.closest('.scroller') : null;
    if (!sc) return;
    var top = el.offsetTop, h = el.offsetHeight, view = sc.clientHeight;
    var p = el.offsetParent;
    while (p && p !== sc && sc.contains(p)) { top += p.offsetTop; p = p.offsetParent; }
    var margin = Math.min(160, view / 4);
    if (top - margin < sc.scrollTop) sc.scrollTop = Math.max(0, top - margin);
    else if (top + h + margin > sc.scrollTop + view) sc.scrollTop = top + h + margin - view;
  }

  function move(dir) {
    if (!current || !root().contains(current)) { first(); return true; }
    var c = rect(current), zone = current.getAttribute('data-zone');
    var cands = all().filter(function (e) { return e !== current; });
    function pick(list) {
      var best = null, bestScore = Infinity;
      list.forEach(function (e) {
        var r = rect(e), main, cross;
        if (dir === 'up') { if (r.cy >= c.cy - 2 || r.b > c.t + c.h * 0.6) return; main = c.t - r.b; cross = Math.abs(r.cx - c.cx); }
        else if (dir === 'down') { if (r.cy <= c.cy + 2 || r.t < c.b - c.h * 0.6) return; main = r.t - c.b; cross = Math.abs(r.cx - c.cx); }
        else if (dir === 'left') { if (r.cx >= c.cx - 2 || r.r > c.l + c.w * 0.6) return; main = c.l - r.r; cross = Math.abs(r.cy - c.cy); }
        else { if (r.cx <= c.cx + 2 || r.l < c.r - c.w * 0.6) return; main = r.l - c.r; cross = Math.abs(r.cy - c.cy); }
        // recouvrement sur l'axe secondaire = forte préférence
        var overlap = (dir === 'up' || dir === 'down') ? (r.l < c.r && r.r > c.l) : (r.t < c.b && r.b > c.t);
        if ((dir === 'left' || dir === 'right') && !overlap) return; // pas de saut en diagonale
        var score = Math.max(0, main) + cross * (overlap ? 0.3 : 2.5) + (overlap ? 0 : 400);
        if (score < bestScore) { bestScore = score; best = e; }
      });
      return best;
    }
    var target = null;
    if (zone && (dir === 'up' || dir === 'down')) target = pick(cands.filter(function (e) { return e.getAttribute('data-zone') === zone; }));
    if (!target && zone && (dir === 'left' || dir === 'right')) {
      // en changeant de colonne, on revient sur l'élément mémorisé de cette colonne
      var other = pick(cands.filter(function (e) { return e.getAttribute('data-zone') !== zone; }));
      if (other) {
        var oz = other.getAttribute('data-zone');
        var mem = oz && root().querySelector('.focusable.remember[data-zone="' + oz + '"]');
        target = mem || other;
      } else target = pick(cands.filter(function (e) { return e.getAttribute('data-zone') === zone; }));
    }
    if (!target) target = pick(cands);
    if (target) {
      if (zone) { U.$all('.focusable.remember[data-zone="' + zone + '"]', root()).forEach(function (e) { e.classList.remove('remember'); }); current.classList.add('remember'); }
      focus(target);
      return true;
    }
    return false;
  }

  function first(pref) {
    var r = root();
    if (r.id === 'stage') r = U.$('#screen');
    var el = (pref && (typeof pref === 'string' ? r.querySelector(pref) : pref)) || r.querySelector('.focusable.autofocus') || r.querySelector('.focusable') || root().querySelector('.focusable');
    if (el) focus(el);
  }
  function get() { return current && document.body.contains(current) ? current : null; }
  function clear() { if (current) current.classList.remove('focused'); current = null; }

  return { focus: focus, move: move, first: first, get: get, clear: clear, reveal: reveal, setRoot: setRoot, root: root };
})();
