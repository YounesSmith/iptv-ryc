/* IPTV RYC — clavier AZERTY intégré (pensé pour taper des adresses de serveur à la télécommande) */
var Kb = (function () {
  var ctx = null, shift = false, host = null;
  var ROWS = [
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
    ['a', 'z', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
    ['q', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'm'],
    ['{shift}', 'w', 'x', 'c', 'v', 'b', 'n', '{bk}'],
    ['http://', '.com', ':', '/', '.', '-', '_', '@', '{sp}', '{done}']
  ];
  function label(k) {
    if (k === '{shift}') return I('shift', 30) + (shift ? '&nbsp;MAJ' : '');
    if (k === '{bk}') return I('backspace', 32);
    if (k === '{sp}') return 'Espace';
    if (k === '{done}') return 'Terminé';
    return U.esc(shift && k.length === 1 ? k.toUpperCase() : k);
  }
  function cls(k) {
    if (k === '{done}') return 'done';
    if (k === '{sp}') return 'wide';
    if (k === '{shift}') return shift ? 'on' : '';
    if (k.length > 1 || /[0-9:\/.\-_@]/.test(k)) return 'small';
    return '';
  }
  function draw(focusKey) {
    host.innerHTML = ROWS.map(function (r) {
      return '<div class="kbrow">' + r.map(function (k) {
        return '<div class="kkey focusable ' + cls(k) + '" data-zone="kb" data-k="' + U.esc(k) + '">' + label(k) + '</div>';
      }).join('') + '</div>';
    }).join('');
    Nav.first(focusKey ? '[data-k="' + focusKey.replace(/"/g, '') + '"]' : '[data-k="a"]');
  }
  // opts : { field (élément .field), value, onInput(v), onDone(v), secret }
  function open(opts) {
    ctx = opts; shift = false;
    host = document.createElement('div'); host.id = 'kb';
    U.$('#screen').appendChild(host);
    if (ctx.field) ctx.field.classList.add('editing');
    Nav.setRoot(host);
    draw();
  }
  function close(done) {
    if (!ctx) return;
    var c = ctx; ctx = null;
    if (host && host.parentNode) host.parentNode.removeChild(host);
    host = null;
    Nav.setRoot(null);
    if (c.field) { c.field.classList.remove('editing'); Nav.focus(c.field, true); }
    if (done && c.onDone) c.onDone(c.value);
  }
  function type(k) {
    var v = ctx.value || '';
    if (k === '{shift}') { shift = !shift; draw('{shift}'); return; }
    if (k === '{bk}') v = v.slice(0, -1);
    else if (k === '{sp}') v += ' ';
    else if (k === '{done}') { close(true); return; }
    else v += (shift && k.length === 1 ? k.toUpperCase() : k);
    ctx.value = v;
    if (ctx.onInput) ctx.onInput(v);
  }
  function key(k) {
    if (!ctx) return false;
    if (k === 'back') { close(false); return true; }
    if (k === 'enter') { var el = Nav.get(); if (el) type(el.getAttribute('data-k')); return true; }
    if (/^\d$/.test(k)) { ctx.value = (ctx.value || '') + k; if (ctx.onInput) ctx.onInput(ctx.value); return true; }
    if (['up', 'down', 'left', 'right'].indexOf(k) > -1) { Nav.move(k); return true; }
    if (k === 'red') { type('{bk}'); return true; }
    return true;
  }
  function typeChar(c) { if (!ctx) return; ctx.value = (ctx.value || '') + c; if (ctx.onInput) ctx.onInput(ctx.value); }
  function isOpen() { return !!ctx; }
  return { open: open, close: close, key: key, isOpen: isOpen, typeChar: typeChar };
})();
