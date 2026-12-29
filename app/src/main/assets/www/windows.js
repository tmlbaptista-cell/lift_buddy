/* WINDOWS: roll up, drag to reorder, remember both. Shared by every skin; a skin only decides how a window looks.
   A page builds each window with pane() and passes [[id, html], ...] to winList(); ids never change with the language.
   Saved as S.layout = { order: { page: [ids] }, min: { 'page:id': 1 rolled up, 0 open } }. */
'use strict';

var TODAY_WINS = {
  bumper: ['plan', 'summary', 'trend', 'exercises', 'calendar'],
  mates: ['plan', 'summary', 'trend', 'exercises', 'calendar'],
  kinetic: ['plan', 'summary', 'body', 'trend', 'exercises', 'calendar'],
  iron: ['status', 'plan', 'summary', 'trend', 'exercises', 'calendar'],
  gold: ['plan', 'summary', 'trend', 'exercises', 'load', 'calendar'],
  haiku: ['plan', 'summary', 'trend', 'exercises', 'load', 'calendar']
};
var WIN_ALL = ['status', 'plan', 'summary', 'body', 'trend', 'exercises', 'load', 'calendar'];   // Today in every skin
var STAT_WINS = ['trend', 'lift', 'load', 'muscles', 'calendar', 'bodyweight', 'changes', 'history'];
var SET_WINS = ['lang', 'look', 'training', 'exercises', 'ai', 'backup'];
function statWins() { return STAT_WINS.filter(function (id) { return skin() === 'iron' || (id !== 'load' && id !== 'calendar'); }); }

/* ---------- one window ----------
   key = 'page:id'. o.cls: extra classes. o.side: short text on the title. o.under: a second line below it. o.after: shown even when rolled up.
   o.fixed: can't be dragged. o.shut: starts rolled up. o.once: forget the state after this workout. o.act: another action for the title. */
function pane(key, title, body, o) {
  o = o || {};
  if (skin() === 'haiku' && key.indexOf('stats:') === 0) return { title: title, body: body };   // haiku.js draws these on its desktop
  var once = ui.once || {}, up = o.once ? (key in once ? once[key] : !!o.shut) : winRolled(key, o.shut);
  if (o.act) up = true;
  var nm = skin() === 'mates' ? title.toLowerCase().replace(/[^0-9a-zà-ÿ]+/g, '_').replace(/^_|_$/g, '') + '.exe' : title;
  nm = nm.replace(/_/g, '_\u200b');   // long file names break at an underscore
  return '<section class="' + (skin() === 'gold' || skin() === 'haiku' ? '' : 'card ') + 'win pane ' + (o.cls || '') + (up ? ' rolled' : '') + '" data-win="' + esc(key) + '"><div class="phead"><button class="ptab" data-wtab data-act="' + (o.act || (o.once ? 'winOnce' : 'winToggle')) + '" data-v="' + esc(key) + '"' + (o.ex ? ' data-ex="' + esc(o.ex) + '"' : '') + ' data-shut="' + (o.shut ? 1 : 0) + '" aria-expanded="' + !up + '" aria-label="' + esc(title + (o.side || o.under ? ', ' + (o.side || o.under) : '')) + '"' + (o.fixed ? '' : ' aria-description="' + L('Hold and drag to move', 'Prime e arrasta para mover') + '"') + '><i class="pbox" aria-hidden="true"></i><span>' + esc(nm) + (o.under ? '<em class="pside num">' + esc(o.under) + '</em>' : '') + '</span>' + (o.side ? '<em class="pside num">' + esc(o.side) + '</em>' : '') + (o.fixed ? '' : '<i class="pgrip" aria-hidden="true"></i>') + '</button>' + (o.extra || '') + '</div><div class="winbody">' + (up ? '' : typeof body === 'function' ? body() : body) + '</div>' + (o.after || '') + '</section>';
}

/* ---------- order and rolled-up state ---------- */
function winLayout() { var l = S.layout; if (!l || typeof l !== 'object') l = S.layout = {}; l.order = l.order || {}; l.min = l.min || {}; return l; }
/* A saved order applied to ids: what's gone is dropped, what's new lands next to the one it normally follows. */
function applyOrder(saved, ids) {
  var out = (saved || []).filter(function (id, i, a) { return ids.indexOf(id) >= 0 && a.indexOf(id) === i; });
  ids.forEach(function (id, i) { if (out.indexOf(id) < 0) out.splice(i ? out.indexOf(ids[i - 1]) + 1 : 0, 0, id); });
  return out;
}
function winOrder(page, ids) {
  if (page !== 'today') return applyOrder(winLayout().order[page], ids);
  return applyOrder(winLayout().order.today, WIN_ALL).filter(function (id) { return ids.indexOf(id) >= 0; });   // skins have different windows but share one order
}
/* wins = [[id, html], ...]. Plans and the workout keep their own order, so they arrive already sorted. */
function winList(page, wins) {
  var by = {}, ids = wins.map(function (w) { by[w[0]] = w[1]; return w[0]; });
  if (page !== 'plans' && page !== 'workout') ids = winOrder(page, ids);
  return '<div class="wlist" data-page="' + page + '">' + ids.map(function (id) { return by[id]; }).join('') + '</div>';
}
function winRolled(key, shut) { var v = winLayout().min[key]; return v == null ? !!shut : !!v; }
/* Moves one window to position `to` among the ids on screen. */
function winMove(page, id, to, ids) {
  var o = ids.filter(function (x) { return x !== id; }); to = Math.max(0, Math.min(o.length, to)); o.splice(to, 0, id);
  if (page === 'plans') { var p = S.plans[Math.min(ui.planTab, S.plans.length - 1)]; p.items.sort(function (a, b) { return o.indexOf(a.ex) - o.indexOf(b.ex); }); }
  else if (page === 'workout') { if (S.draft) S.draft.order = o; }
  else {
    // Keep the places of windows this skin doesn't show.
    var all = page === 'today' ? applyOrder(winLayout().order.today, WIN_ALL).filter(function (x) { return x !== id; }) : null;
    if (all) { all.splice(to ? all.indexOf(o[to - 1]) + 1 : o[1] ? all.indexOf(o[1]) : 0, 0, id); o = all; }
    winLayout().order[page] = o;
  }
  save();
}
/* Today's exercises in the order they were dragged into; the plan itself doesn't change. */
function workoutItems(p, d) {
  var items = p.items.filter(function (it) { return d.ex[it.ex]; });
  return applyOrder(d.order, items.map(function (it) { return it.ex; })).map(function (id) { return itemOf(p, id); });
}

/* ---------- drag ----------
   Grab the grip lines, or press and hold the title. While dragging, every window shows only its title,
   so a long page becomes a short list you can sort with one thumb. */
var winDrag = null;
var WIN_HOLD = 330, WIN_SLOP = 7;

function winBuzz(ms) { try { if (window.NativeHttp && window.NativeHttp.vibrate) window.NativeHttp.vibrate(ms); else if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} }

function winIds(list) { return [].map.call(list.children, function (x) { return x.getAttribute('data-win').split(':')[1]; }); }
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
    var y = d.tops[to] - window.scrollY, page = d.list.getAttribute('data-page'), id = d.el.getAttribute('data-win').split(':')[1], ids = winIds(d.list);
    winDrag = null;
    if (to !== d.from) winMove(page, id, to, ids);
    render();
    // The windows open again: keep the one just dropped where the finger left it.
    var n = document.querySelector('[data-win="' + page + ':' + id + '"]');
    if (n) { window.scrollBy(0, n.getBoundingClientRect().top - Math.max(64, Math.min(window.innerHeight - 200, y))); n.classList.add('dropped'); }
  }, still ? 0 : 130);
}
document.addEventListener('pointerdown', function (ev) {
  if (winDrag || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
  var tab = ev.target.closest('[data-wtab]'), list = tab && tab.closest('.wlist'); if (!list || list.children.length < 2) return;
  winDrag = { id: ev.pointerId, tab: tab, el: tab.closest('[data-win]'), list: list, x: ev.clientX, y: ev.clientY, x0: ev.clientX, y0: ev.clientY, grip: !!ev.target.closest('.pgrip'), on: false };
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
  var k = el.getAttribute('data-win').split(':'), ids = winIds(el.parentNode);
  winMove(k[0], k[1], ids.indexOf(k[1]) + (ev.key === 'ArrowUp' ? -1 : 1), ids); render();
  var n = document.querySelector('[data-win="' + k.join(':') + '"] [data-wtab]'); if (n) n.focus();
});
/* After each render: stop the page from scrolling under a drag. Listeners sit on the titles only, so normal scrolling stays smooth. */
function winBind() {
  [].forEach.call(document.querySelectorAll('.wlist [data-wtab]'), function (t) {
    t.addEventListener('touchmove', function (ev) { if (winDrag && winDrag.on && ev.cancelable) ev.preventDefault(); }, { passive: false });
  });
}

/* ---------- Settings › Arrange windows: the same thing with buttons ---------- */
function winPages() {
  var t = function (a) { return L(a[0], a[1]); }, N = {
    status: ['Status', 'Estado'], plan: ['Today\'s plan', 'Plano de hoje'], summary: ['Summary', 'Resumo'], body: ['3D muscle model', 'Modelo 3D'], trend: ['Totals', 'Totais'], exercises: ['Exercises', 'Exercícios'], load: ['Load', 'Carga'], calendar: ['Calendar', 'Calendário'],
    lift: ['Exercise progress', 'Progresso por exercício'], muscles: ['Muscle volume', 'Volume muscular'], bodyweight: ['Bodyweight', 'Peso corporal'], changes: ['Recent changes', 'Alterações'], history: ['History', 'Histórico'],
    lang: ['Language', 'Idioma'], look: ['Look', 'Aspeto'], training: ['Training', 'Treino'], ai: ['AI coach', 'Treinador IA'], backup: ['Backup', 'Cópia de segurança'] };
  return { today: [T('today'), TODAY_WINS[skin()]], stats: [T('stats'), statWins()], settings: [L('Settings', 'Definições'), SET_WINS], name: function (id) { return t(N[id]); } };
}
function winArrangeSheet() {
  var P = winPages(), page = ui.arr || 'today', ids = winOrder(page, P[page][1]);
  return '<div class="row"><h2 class="grow">' + L('Arrange windows', 'Organizar janelas') + '</h2><button class="btn2 sm" data-act="close">' + L('Done', 'Feito') + '</button></div>' +
    '<p class="small muted">' + L('On any page you can also drag the lines on a title, or press and hold the title.', 'Em qualquer página também podes arrastar as linhas do título ou premir e segurar o título.') + '</p>' +
    '<div class="tabs" role="radiogroup">' + (skin() === 'haiku' ? ['today', 'settings'] : ['today', 'stats', 'settings']).map(function (k) { return '<button class="btn2 sm ' + (k === page ? 'on' : '') + '" role="radio" aria-checked="' + (k === page) + '" data-act="winPage" data-v="' + k + '">' + esc(P[k][0]) + '</button>'; }).join('') + '</div><ul class="list">' +
    ids.map(function (id, i) {
      var up = !winRolled(page + ':' + id), nm = esc(P.name(id));
      return '<li class="row"><b class="grow">' + nm + '</b><button class="btn2 sm" role="switch" aria-checked="' + up + '" aria-expanded="' + up + '" aria-label="' + nm + ': ' + L('open', 'aberta') + '" data-act="winToggle" data-v="' + page + ':' + id + '">' + (up ? L('Open', 'Aberta') : L('Rolled up', 'Recolhida')) + '</button>' +
        '<button class="btn2 icon" data-act="winStep" data-v="' + id + '" data-d="-1" aria-label="' + L('Move up: ', 'Subir: ') + nm + '"' + (i ? '' : ' disabled') + '>↑</button><button class="btn2 icon" data-act="winStep" data-v="' + id + '" data-d="1" aria-label="' + L('Move down: ', 'Descer: ') + nm + '"' + (i < ids.length - 1 ? '' : ' disabled') + '>↓</button></li>';
    }).join('') + '</ul><button class="btn2" data-act="winReset">' + L('Reset layout', 'Repor disposição') + '</button>';
}
