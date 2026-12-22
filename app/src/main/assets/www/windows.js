/* WINDOWS: roll up, drag to reorder, remember both. Shared by every skin; a skin only decides how a window looks.
   A page passes its windows as [[id, title, html], ...] to winList(); ids never change with the language.
   Saved as S.layout = { order: { page: [ids] }, min: { 'page:id': 1 } }. */
'use strict';

/* What can be arranged, in its starting order. */
var WIN_PAGES = {
  today: ['plan', 'summary', 'exercises', 'load', 'calendar']
};
function winLayout() { var l = S.layout; if (!l || typeof l !== 'object') l = S.layout = {}; l.order = l.order || {}; l.min = l.min || {}; return l; }
/* The saved order, minus windows that are gone, plus new ones next to the window they normally follow. */
function winOrder(page, ids) {
  var out = (winLayout().order[page] || []).filter(function (id, i, a) { return ids.indexOf(id) >= 0 && a.indexOf(id) === i; });
  ids.forEach(function (id, i) {
    if (out.indexOf(id) >= 0) return;
    var at = i ? out.indexOf(ids[i - 1]) + 1 : 0;
    out.splice(at, 0, id);
  });
  return out;
}
function winList(page, wins) {
  var by = {}; wins.forEach(function (w) { by[w[0]] = w[1]; });
  return '<div class="wlist" data-page="' + page + '">' + winOrder(page, wins.map(function (w) { return w[0]; })).map(function (id) { return by[id]; }).join('') + '</div>';
}
function winRolled(key) { return !!winLayout().min[key]; }
function winToggle(key) { var m = winLayout().min; if (m[key]) delete m[key]; else m[key] = 1; save(); render(); }
function winMove(page, id, to) {
  var o = winOrder(page, WIN_PAGES[page]), from = o.indexOf(id); if (from < 0) return;
  o.splice(from, 1); o.splice(Math.max(0, Math.min(o.length, to)), 0, id);
  winLayout().order[page] = o; save();
}
function winNames(page) {
  return { plan: L('Today\'s plan', 'Plano de hoje'), summary: L('Summary', 'Resumo'), exercises: L('Exercises', 'Exercícios'), load: L('Weekly load', 'Carga semanal'), calendar: L('Calendar', 'Calendário') };
}

/* ---------- drag ----------
   Grab the grip lines, or press and hold the title. While dragging, every window shows only its title,
   so a long page becomes a short list you can sort with one thumb. */
var winDrag = null;
var WIN_HOLD = 330, WIN_SLOP = 7;

function winBuzz(ms) { try { if (window.NativeHttp && window.NativeHttp.vibrate) window.NativeHttp.vibrate(ms); else if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} }

function winLift() {
  var d = winDrag; if (!d || d.on) return;
  clearTimeout(d.hold);
  if (!d.el.isConnected) { winDrag = null; return; }
  var before = d.tab.getBoundingClientRect().top, full = d.list.offsetHeight;
  d.list.style.minHeight = full + 'px';
  d.list.classList.add('sorting'); d.el.classList.add('lifted');
  // Rolling the others up moves this title: push the list down so it stays under the finger.
  var gone = before - d.tab.getBoundingClientRect().top;
  d.pad = Math.max(0, gone); d.list.style.paddingTop = d.pad + 'px';
  d.items = [].slice.call(d.list.children);
  d.tops = d.items.map(function (x) { return x.getBoundingClientRect().top + window.scrollY; });
  d.step = d.items.length > 1 ? d.tops[1] - d.tops[0] : 0;
  d.from = d.to = d.items.indexOf(d.el);
  d.grabY = d.y + window.scrollY; d.on = true;
  winBuzz(18);
  winPlace(); d.raf = requestAnimationFrame(winEdge);
}
function winPlace() {
  var d = winDrag, dy = d.y + window.scrollY - d.grabY, lo = d.tops[0] - d.tops[d.from], hi = d.tops[d.tops.length - 1] - d.tops[d.from];
  dy = Math.max(lo - 14, Math.min(hi + 14, dy));
  d.dy = dy; d.el.style.transform = 'translateY(' + dy + 'px)';
  var to = d.step ? Math.max(0, Math.min(d.items.length - 1, d.from + Math.round(dy / d.step))) : d.from;
  if (to === d.to) return;
  d.to = to; winBuzz(6);
  d.items.forEach(function (x, i) {
    if (x === d.el) return;
    var s = i > d.from && i <= to ? -d.step : i < d.from && i >= to ? d.step : 0;
    x.style.transform = s ? 'translateY(' + s + 'px)' : '';
  });
}
/* Near the top or bottom of the screen the page scrolls along. */
function winEdge() {
  var d = winDrag; if (!d || !d.on) return;
  var top = 90, bottom = window.innerHeight - 130, v = d.y < top ? (d.y - top) / 9 : d.y > bottom ? (d.y - bottom) / 9 : 0;
  if (v) {
    var first = d.tops[0] - 70, last = d.tops[d.tops.length - 1] + d.step + 110 - window.innerHeight;
    if ((v < 0 && window.scrollY > first) || (v > 0 && window.scrollY < last)) { window.scrollBy(0, Math.max(-12, Math.min(12, v))); winPlace(); }
  }
  d.raf = requestAnimationFrame(winEdge);
}
function winEnd(cancel) {
  var d = winDrag; if (!d) return;
  clearTimeout(d.hold);
  if (!d.on) { winDrag = null; return; }
  cancelAnimationFrame(d.raf); d.on = false; d.done = true;
  winEnd._at = Date.now();   // the click that follows a drag must not roll the window up
  var to = cancel ? d.from : d.to, still = document.body.classList.contains('still');
  if (cancel) d.items.forEach(function (x) { if (x !== d.el) x.style.transform = ''; });
  d.el.classList.add('settle'); d.el.style.transform = 'translateY(' + (d.tops[to] - d.tops[d.from]) + 'px)';
  setTimeout(function () {
    var y = d.tops[to] - window.scrollY, page = d.list.getAttribute('data-page'), id = d.el.getAttribute('data-win').split(':')[1];
    winDrag = null;
    if (to !== d.from) winMove(page, id, to);
    render();
    // The windows open again: keep the one just dropped where the finger left it.
    var n = document.querySelector('[data-win="' + page + ':' + id + '"]');
    if (n) { window.scrollBy(0, n.getBoundingClientRect().top - Math.max(64, Math.min(window.innerHeight - 200, y))); n.classList.add('dropped'); }
  }, still ? 0 : 130);
}
document.addEventListener('pointerdown', function (ev) {
  if (winDrag || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
  var tab = ev.target.closest('[data-wtab]'), list = tab && tab.closest('.wlist'); if (!list || list.children.length < 2) return;
  winDrag = { id: ev.pointerId, tab: tab, el: tab.closest('[data-win]'), list: list, x: ev.clientX, y: ev.clientY, x0: ev.clientX, y0: ev.clientY, grip: !!ev.target.closest('.ggrip'), on: false };
  winDrag.hold = setTimeout(winLift, WIN_HOLD);
});
document.addEventListener('pointermove', function (ev) {
  var d = winDrag; if (!d || d.done || ev.pointerId !== d.id) return;
  d.x = ev.clientX; d.y = ev.clientY;
  if (d.on) { winPlace(); return; }
  if (Math.abs(d.x - d.x0) + Math.abs(d.y - d.y0) < WIN_SLOP) return;
  if (d.grip) winLift(); else winEnd(true);   // moved before the hold ended: it's a scroll
});
document.addEventListener('pointerup', function (ev) { if (winDrag && ev.pointerId === winDrag.id && !winDrag.done) winEnd(false); });
document.addEventListener('pointercancel', function (ev) { if (winDrag && ev.pointerId === winDrag.id && !winDrag.done) winEnd(true); });
window.addEventListener('blur', function () { if (winDrag && winDrag.on) winEnd(true); });
document.addEventListener('contextmenu', function (ev) { if (winDrag || ev.target.closest('[data-wtab]')) ev.preventDefault(); });
document.addEventListener('click', function (ev) { if (Date.now() - (winEnd._at || 0) < 350 && ev.target.closest('[data-wtab]')) { ev.preventDefault(); ev.stopPropagation(); } }, true);
/* Keyboard: Alt + arrow on a focused title. */
document.addEventListener('keydown', function (ev) {
  if (!ev.altKey || (ev.key !== 'ArrowUp' && ev.key !== 'ArrowDown')) return;
  var tab = ev.target.closest && ev.target.closest('[data-wtab]'), el = tab && tab.closest('.wlist [data-win]'); if (!el) return;
  ev.preventDefault();
  var k = el.getAttribute('data-win').split(':');
  winMove(k[0], k[1], winOrder(k[0], WIN_PAGES[k[0]]).indexOf(k[1]) + (ev.key === 'ArrowUp' ? -1 : 1)); render();
  var n = document.querySelector('[data-win="' + k.join(':') + '"] [data-wtab]'); if (n) n.focus();
});
/* After each render: stop the page from scrolling under a drag. Listeners sit on the titles only, so normal scrolling stays smooth. */
function winBind() {
  [].forEach.call(document.querySelectorAll('.wlist [data-wtab]'), function (t) {
    t.addEventListener('touchmove', function (ev) { if (winDrag && winDrag.on && ev.cancelable) ev.preventDefault(); }, { passive: false });
  });
}

/* ---------- Settings › Arrange windows: the same thing with buttons ---------- */
function winArrangeSheet() {
  var page = 'today', names = winNames(page), o = winOrder(page, WIN_PAGES[page]);
  return '<div class="row"><h2 class="grow">' + L('Arrange windows', 'Organizar janelas') + '</h2><button class="btn2 sm" data-act="close">' + L('Done', 'Feito') + '</button></div>' +
    '<p class="small muted">' + L('On the page itself, drag the lines on a title, or press and hold the title.', 'Na própria página, arrasta as linhas do título ou prime e segura o título.') + '</p><h3>' + esc(T('today')) + '</h3><ul class="list">' +
    o.map(function (id, i) {
      var up = !winRolled(page + ':' + id), nm = esc(names[id]);
      return '<li class="row"><b class="grow">' + nm + '</b><button class="btn2 sm" role="switch" aria-checked="' + up + '" aria-label="' + nm + ': ' + L('open', 'aberta') + '" data-act="winToggle" data-v="' + page + ':' + id + '">' + (up ? L('Open', 'Aberta') : L('Rolled up', 'Recolhida')) + '</button>' +
        '<button class="btn2 icon" data-act="winStep" data-v="' + id + '" data-d="-1" aria-label="' + L('Move up: ', 'Subir: ') + nm + '"' + (i ? '' : ' disabled') + '>↑</button><button class="btn2 icon" data-act="winStep" data-v="' + id + '" data-d="1" aria-label="' + L('Move down: ', 'Descer: ') + nm + '"' + (i < o.length - 1 ? '' : ' disabled') + '>↓</button></li>';
    }).join('') + '</ul><button class="btn2" data-act="winReset">' + L('Reset layout', 'Repor disposição') + '</button>';
}
