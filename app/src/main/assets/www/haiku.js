/* HAIKU NEXT skin: a modern BeOS desktop. Frosted windows with sliding yellow tabs, a Deskbar, three colour schemes,
   and a Stats page that is a real desktop: icons open windows you can move, resize, roll up, stack and tile.
   The desktop is saved in S.layout.desk, back to front:
   { t: [apps], a: front app, x, y, w, h, o: how far the tab is slid, s: 1 when rolled up } */
'use strict';

var HK_SETS = [['slate', 'Slate Glass', 'Ardósia', 'linear-gradient(135deg,#315A87 50%,#F8FAFD 50%)'], ['light', 'Classic Light', 'Clássico claro', 'linear-gradient(135deg,#3B6EA5 50%,#ECECEC 50%)'], ['midnight', 'Midnight Carbon', 'Carbono', 'linear-gradient(135deg,#0F172A 50%,#F59E0B 50%)']];
function hkSet() { var c = S.settings.haikuSet; return HK_SETS.some(function (g) { return g[0] === c; }) ? c : 'slate'; }
function hkPicker() {
  return '<b class="small">' + L('Colour scheme', 'Esquema de cores') + '</b><div class="stack" role="radiogroup" aria-label="' + L('Colour scheme', 'Esquema de cores') + '">' + HK_SETS.map(function (g) {
    var on = g[0] === hkSet();
    return '<button class="btn2 gsw ' + (on ? 'on' : '') + '" role="radio" aria-checked="' + on + '" data-act="hkSet" data-v="' + g[0] + '"><i style="background:' + g[3] + '"></i>' + L(g[1], g[2]) + '</button>';
  }).join('') + '</div>';
}

var HK_LEAF = '<svg viewBox="0 0 32 32" aria-hidden="true" stroke-width="1.5" stroke-linejoin="round"><path d="M7 25C5.5 17 10 8 22 6 21 15 16 22 7 25Z" fill="#5DB935" stroke="#1A5314"/><path d="M11 26C14 19 20 14 27 14 25 21 19 26 11 26Z" fill="#FBBF24" stroke="#925804"/><path d="M7 25C12 20 17 15 21 8" fill="none" stroke="#E4FFCC" stroke-width="1.2" stroke-linecap="round"/></svg>';
function hkClock() { return new Date().toLocaleTimeString(lang() === 'pt' ? 'pt-PT' : 'en-GB', { hour: '2-digit', minute: '2-digit' }); }
setInterval(function () { var c = document.querySelector('.hclock'); if (c) c.textContent = hkClock(); }, 15000);

/* ---------- the apps on the Stats desktop ---------- */
var HK_BASE = '<path d="M6 14l14-7 14 7v13l-14 7-14-7z" fill="#1E293B" stroke="#0F172A" stroke-width="1.6"/><path d="M6 14l14 7 14-7-14-7z" fill="#475569" stroke="#0F172A" stroke-width="1.3"/>';
var HK_APPS = {
  trend: ['Totals', 'Totais', '<path d="M5 24l6-3 6 3v8l-6 3-6-3z" fill="#2563EB"/><path d="M5 24l6 3 6-3-6-3z" fill="#93C5FD"/><path d="M14 17l6-3 6 3v14l-6 3-6-3z" fill="#2563EB"/><path d="M14 17l6 3 6-3-6-3z" fill="#93C5FD"/><path d="M23 9l6-3 6 3v19l-6 3-6-3z" fill="#F59E0B"/><path d="M23 9l6 3 6-3-6-3z" fill="#FDE68A"/><path d="M11 27v8M20 20v14M29 12v19" fill="none"/>', '#1E3A8A'],
  lift: ['Lifts', 'Força', HK_BASE + '<g stroke="#4C0519" stroke-width="1.2"><rect x="8" y="13" width="4.5" height="14" rx="1.5" fill="#E11D48"/><rect x="12.5" y="15" width="3" height="10" rx="1" fill="#FB7185"/><rect x="15.5" y="18.2" width="9" height="3.6" rx="1" fill="#FBBF24" stroke="#78350F"/><rect x="24.5" y="15" width="3" height="10" rx="1" fill="#FB7185"/><rect x="27.5" y="13" width="4.5" height="14" rx="1.5" fill="#E11D48"/></g>', '#4C0519'],
  load: ['Pulse', 'Pulso', '<rect x="6" y="7" width="28" height="26" rx="4" fill="#1E293B" stroke-width="1.8"/><rect x="9" y="10" width="22" height="15" rx="2" fill="#064E3B"/><path d="M10 18h4l2.5-5 3 9 2.5-7 2.5 3H30" fill="none" stroke="#34D399" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="29" r="1.6" fill="#FBBF24" stroke="none"/><circle cx="17" cy="29" r="1.6" fill="#34D399" stroke="none"/>', '#0F172A'],
  calendar: ['Calendar', 'Calendário', '<path d="M6 11l28-4v24L6 35z" fill="#FFFBEB"/><path d="M6 11l28-4v7L6 18z" fill="#E11D48"/><path d="M13 7v6M27 5v6" stroke-width="2.4" stroke-linecap="round"/><path d="M10 22l4-.600v4L10 26zM18 20.8l4-.600v4l-4 .600zM26 19.7l4-.600v4l-4 .600zM10 28.5l4-.600v3.5L10 32z" fill="#2563EB" stroke="none"/><path d="M18 27.3l4-.600v3.5l-4 .600z" fill="#F59E0B" stroke="none"/>', '#4C0519'],
  muscles: ['Muscles', 'Músculos', HK_BASE + '<path d="M11 24v5M15.5 20v11M24.5 20v11M29 23v6" stroke="#34D399" stroke-width="2.6" stroke-linecap="round"/><path d="M20 17v16" stroke="#FBBF24" stroke-width="2.6" stroke-linecap="round"/>', '#0F172A'],
  bodyweight: ['Weight', 'Peso', '<path d="M4 20l16-8 16 8v7l-16 8-16-8z" fill="#94A3B8"/><path d="M4 20l16 8 16-8-16-8z" fill="#F1F5F9"/><path d="M20 28v7" fill="none"/><path d="M20 14.5l7 3.5-4 2-7-3.5z" fill="#0F172A"/><path d="M20 18.5l2-2" stroke="#FBBF24" stroke-width="1.6"/>', '#334155'],
  records: ['Records', 'Recordes', '<path d="M12 8h16v8c0 6-4 9-8 9s-8-3-8-9z" fill="#FBBF24"/><path d="M12 11H7c0 6 2 8 6 8M28 11h5c0 6-2 8-6 8" fill="none" stroke-width="2"/><path d="M17 25h6v4h-6z" fill="#D97706"/><path d="M12 29h16v5H12z" fill="#1E293B"/><path d="M15.5 11v6" stroke="#FEF3C7" stroke-width="2" stroke-linecap="round"/>', '#78350F'],
  changes: ['Changes', 'Cargas', '<circle cx="20" cy="20" r="14" fill="#F59E0B" stroke-width="1.8"/><circle cx="20" cy="20" r="10" fill="#FEF3C7"/><path d="M16 26V14M12.5 17.5L16 14l3.5 3.5M24 14v12M20.5 22.5L24 26l3.5-3.5" fill="none" stroke-width="2.2" stroke-linecap="round"/>', '#78350F'],
  history: ['History', 'Histórico', '<path d="M9 6h16l6 6v22H9z" fill="#FFFBEB"/><path d="M25 6v6h6" fill="#FDE68A"/><path d="M13 17h13M13 22h13M13 27h7" fill="none" stroke-width="1.8" stroke-linecap="round"/><path d="M22 29l10-10 3 3-10 10-4 1z" fill="#F59E0B"/>', '#78350F']
};
var HK_IDS = ['trend', 'lift', 'load', 'calendar', 'records', 'muscles', 'bodyweight', 'changes', 'history'];
function hkName(id) { return L(HK_APPS[id][0], HK_APPS[id][1]); }
function hkIcon(id) { return '<svg viewBox="0 0 40 40" aria-hidden="true" stroke="' + HK_APPS[id][3] + '" stroke-width="1.5" stroke-linejoin="round" fill="none">' + HK_APPS[id][2] + '</svg>'; }

/* The same figure as the load meter on Today. */
function hkAvg() { var l = goldLoad(); return Math.round(l.reduce(function (a, x) { return a + x.pct; }, 0) / l.length); }
/* Pulse: this week's sets per muscle, against the weekly minimum. */
function hkPulse() {
  var c = setsPerMuscle(weekStart(), Infinity), all = Object.keys(MUSCLES), pc = all.map(function (m) { return Math.min(100, Math.round((c[m] || 0) / MUSCLES[m][0] * 100)); });
  var avg = hkAvg(), on = pc.filter(function (x) { return x >= 100; }).length;
  return '<div class="row"><span class="grow"><b>' + L('Weekly load', 'Carga semanal') + '</b><br><span class="small muted">' + on + ' / ' + all.length + L(' muscles on target', ' músculos no alvo') + '</span></span><b class="num hbig">' + avg + '%</b></div><div class="hcores">' +
    all.map(function (m, i) { return '<div role="img" aria-label="' + esc(m) + ' ' + pc[i] + '%"><b>' + esc(m) + '</b><span class="hcore"><i class="' + (pc[i] >= 100 ? 'full' : '') + '" style="width:' + pc[i] + '%"></i></span><span class="num">' + pc[i] + '%</span></div>'; }).join('') +
    '</div><p class="small muted">' + L('Sets this week, as a share of each muscle\'s weekly minimum.', 'Séries desta semana face ao mínimo semanal de cada músculo.') + '</p>';
}

/* Records: best estimated one-rep max per exercise. "New" = set in that exercise's latest session. */
function hkRecs() {
  var by = {};
  S.sessions.forEach(function (s) { s.entries.forEach(function (e) {
    var b = S.exercises[e.ex] && bestSet(e); if (!b || !b.kg) return;
    var r = by[e.ex] || (by[e.ex] = { ex: e.ex, best: 0, n: 0 });
    r.fresh = r.n > 0 && b.v > r.best + 1e-6; r.best = Math.max(r.best, b.v); r.last = b; r.n++;
  }); });
  return Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return (b.fresh ? 1 : 0) - (a.fresh ? 1 : 0) || b.best - a.best; });
}
function hkRecords() {
  var all = hkRecs(), f = ui.hkF || 'all', pl = S.plans.filter(function (p) { return 'p' + p.id === f; })[0];
  if (!all.length) return '<p class="muted small">' + L('Your records show up after your first workout with weights.', 'Os teus recordes aparecem depois do primeiro treino com pesos.') + '</p>';
  if (f !== 'pr' && !pl) f = 'all';
  var list = all.filter(function (r) { return f === 'all' || (f === 'pr' ? r.fresh : pl.items.some(function (i) { return i.ex === r.ex; })); });
  var chips = [['all', L('All', 'Todos')], ['pr', L('New', 'Novos')]].concat(S.plans.map(function (p) { return ['p' + p.id, p.name]; }));
  return '<div class="hfilter" role="radiogroup" aria-label="' + L('Show', 'Mostrar') + '">' + chips.map(function (c) { return '<button class="btn2 sm ' + (c[0] === f ? 'on' : '') + '" role="radio" aria-checked="' + (c[0] === f) + '" data-act="hkF" data-v="' + esc(c[0]) + '">' + esc(c[1]) + '</button>'; }).join('') + '</div>' +
    (list.length ? '<div class="hrecs">' + list.map(function (r) {
      return '<a href="#ex/' + encodeURIComponent(r.ex) + '"><span class="grow"><b>' + esc(exName(r.ex)) + '</b><span class="small muted num">' + L('last ', 'última ') + setText(r.last) + '</span></span><b class="num">' + kg(Math.round(r.best * 2) / 2) + ' kg</b><span class="hpr ' + (r.fresh ? 'new' : '') + '">' + (r.fresh ? L('New PR', 'Recorde') : L('Best', 'Melhor')) + '</span></a>';
    }).join('') + '</div><p class="small muted">' + L('Estimated 1-rep max.', '1RM estimado.') + '</p>' : '<p class="muted small">' + L('Nothing here yet.', 'Ainda nada aqui.') + '</p>');
}
/* The short figure a rolled-up window shows. */
function hkValue(id) {
  var n;
  if (id === 'trend') return ironNum(sumOf(sessionsBetween(weekStart(), Infinity), sessionVolume)) + ' kg';
  if (id === 'lift') { var i = liftIds(); return i.length ? exName(ui.liftEx && i.indexOf(ui.liftEx) >= 0 ? ui.liftEx : i[0]) : ''; }
  if (id === 'load') return hkAvg() + '%';
  if (id === 'calendar') { n = ironStreak(); return n + L(n === 1 ? ' week' : ' weeks', n === 1 ? ' semana' : ' semanas'); }
  if (id === 'records') { n = hkRecs().filter(function (r) { return r.fresh; }).length; return n + L(' new', n === 1 ? ' novo' : ' novos'); }
  if (id === 'muscles') return ironNum(sumOf(sessionsBetween(weekStart(), Infinity), sessionSets)) + L(' sets', ' séries');
  if (id === 'bodyweight') { var b = S.bodyweight[S.bodyweight.length - 1]; return b ? kg(b.kg) + ' kg' : '–'; }
  if (id === 'changes') return String(S.changes.length);
  return ironNum(S.sessions.length) + L(' workouts', ' treinos');
}

/* ---------- the desktop ---------- */
var HK_TAB = 40, HK_TOP = 66;
function hkArea() { var W = window.innerWidth, H = window.innerHeight - 66, wide = W >= 760; return { W: W, H: H, wide: wide, x: wide ? 116 : 12, y: wide ? 20 : HK_TOP, w: wide ? W - 116 - 312 : W - 24, h: wide ? H - 40 : H - HK_TOP - 176 }; }
function hkFrames() {
  var l = winLayout(), A = hkArea();
  if (!Array.isArray(l.desk)) {
    var h = Math.max(260, Math.min(470, A.h - 2 * (HK_TAB + 10)));
    l.desk = A.wide ? [hkFrame(['records', 'history'], A.x + 60, A.y + 380, 460, 340), hkFrame(['load'], A.x + 484, A.y + 36, Math.max(270, Math.min(420, A.w - 484)), 420), hkFrame(['trend'], A.x, A.y, 470, 440)]
      : [hkFrame(['bodyweight'], A.x, A.y + h + HK_TAB + 20, A.w, 260, 1), hkFrame(['load'], A.x, A.y + h + 10, A.w, 380, 1), hkFrame(['trend'], A.x, A.y, A.w, h)];
    if (!A.wide && A.h < 380) { l.desk = [l.desk[2]]; l.desk[0].h = Math.max(220, A.h); }   // short screen: one window, icons stay visible
  }
  l.desk.forEach(function (f) {   // a smaller screen, or a turned phone: bring everything back in reach
    f.w = Math.max(260, Math.min(A.W - 8, f.w)); f.h = Math.max(150, Math.min(A.H - 20, f.h));
    f.x = Math.max(80 - f.w, Math.min(A.W - 80, f.x)); f.y = Math.max(8, Math.min(A.H - HK_TAB, f.y));
  });
  return l.desk;
}
function hkFrame(t, x, y, w, h, s) { return { t: t, a: t[0], x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), o: 0, s: s ? 1 : 0 }; }
function hkFind(id) { return hkFrames().filter(function (f) { return f.t.indexOf(id) >= 0; })[0]; }
function hkRaise(f) { var d = hkFrames(), i = d.indexOf(f); if (i >= 0 && i < d.length - 1) { d.splice(i, 1); d.push(f); return true; } return false; }

function hkDeskbar(d) {
  var load = goldLoad(), A = hkArea(), n = d.reduce(function (a, f) { return a + f.t.length; }, 0), open = A.wide || ui.hkMenu;
  var h = '<div class="hbar"><div class="hbtop"><button class="hleaf" data-act="hkMenu" aria-expanded="' + !!ui.hkMenu + '">' + HK_LEAF + '<b>Lift Buddy</b><i class="hchev" aria-hidden="true"></i></button>' +
    '<span class="htray"><button class="hmini" data-act="hkOpen" data-v="load" aria-label="' + L('Open ', 'Abrir ') + hkName('load') + '">' + load.map(function (p) { return '<i style="height:' + Math.max(16, Math.min(100, p.pct)) + '%"></i>'; }).join('') + '</button><b class="num hclock">' + hkClock() + '</b></span>' +
    '<a class="hgear" href="#settings" aria-label="' + L('Settings', 'Definições') + '">' + IC.gear + '</a></div>';
  if (!open) return h + '</div>';
  h += '<div class="hbody2"><div class="row hrun"><b class="grow small">' + L('Open windows', 'Janelas abertas') + ' (' + n + ')</b><button class="btn2 sm" data-act="hkTile"' + (n ? '' : ' disabled') + '>' + (A.wide ? L('Tile', 'Lado a lado') : L('Tidy', 'Arrumar')) + '</button></div>' +
    d.slice().reverse().map(function (f) { return '<button class="hrow" data-act="hkOpen" data-v="' + f.a + '">' + hkIcon(f.a) + '<span class="grow">' + hkName(f.a) + '</span>' + (f.t.length > 1 ? '<i class="hcount">' + f.t.length + '</i>' : f.s ? '<span class="small muted">' + L('rolled up', 'recolhida') + '</span>' : '') + '</button>'; }).join('');
  if (ui.hkMenu) {
    var shut = HK_IDS.filter(function (id) { return !hkFind(id); });
    if (shut.length) h += '<b class="small hsec">' + L('Open', 'Abrir') + '</b>' + shut.map(function (id) { return '<button class="hrow" data-act="hkOpen" data-v="' + id + '">' + hkIcon(id) + '<span class="grow">' + hkName(id) + '</span></button>'; }).join('');
    h += '<b class="small hsec">' + L('Colour scheme', 'Esquema de cores') + '</b>' + HK_SETS.map(function (g) { var on = g[0] === hkSet(); return '<button class="hrow" role="radio" aria-checked="' + on + '" data-act="hkSet" data-v="' + g[0] + '"><i class="hsw" style="background:' + g[3] + '"></i><span class="grow">' + L(g[1], g[2]) + '</span>' + (on ? '<b aria-hidden="true">✓</b>' : '') + '</button>'; }).join('');
  }
  return h + '</div></div>';
}
function hkWindow(f, i, d, apps) {
  var many = f.t.length > 1, front = i === d.length - 1, pick = ui.hkPick === f.a;
  var B = function (act, id, label, svg) { return '<button class="hmark" data-act="' + act + '" data-v="' + id + '" aria-label="' + esc(label) + '"><svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round">' + svg + '</svg></button>'; };
  var tabs = f.t.map(function (id) {
    var on = id === f.a, nm = hkName(id);
    return '<div class="htab ' + (on ? 'on' : '') + '" data-hk="move">' + (on ? B('hkClose', id, L('Close ', 'Fechar ') + nm, '<rect x="1.5" y="1.5" width="13" height="13" rx="2" fill="var(--markbg)"/><path d="M5 5l6 6M11 5l-6 6"/>') : '') +
      (on && !f.s ? '<i class="hgrip" data-hk="slide" title="' + L('Slide the tab', 'Deslizar o separador') + '" aria-hidden="true"></i>' : '') +
      '<button class="hname" data-act="hkTab" data-v="' + id + '" aria-expanded="' + !f.s + '">' + hkIcon(id) + '<span>' + nm + '</span></button>' +
      (on && !f.s && many ? B('hkSplit', id, L('Move to its own window: ', 'Passar para janela própria: ') + nm, '<path d="M7 3H2v11h11V9M9.5 2H14v4.5M14 2L7.5 8.5"/>') : '') +
      (on && !f.s && !many && d.length > 1 ? B('hkStack', id, L('Stack with another window: ', 'Juntar a outra janela: ') + nm, '<path d="M8 1.5l6.5 3.5L8 8.5 1.5 5zM1.5 8L8 11.5 14.5 8M1.5 11L8 14.5 14.5 11"/>') : '') +
      (on ? B('hkShade', id, (f.s ? L('Open ', 'Abrir ') : L('Roll up ', 'Recolher ')) + nm, '<rect x="1.5" y="1.5" width="13" height="13" rx="2" fill="var(--markbg)"/>' + (f.s ? '<rect x="4.5" y="4.5" width="7" height="7"/>' : '<path d="M4.5 5.5h7"/>')) : '') + '</div>';
  }).join('');
  var a = apps[f.a], body = f.s ? '' : typeof a.body === 'function' ? a.body() : a.body;
  return '<section class="pane hwin' + (front ? ' front' : '') + (f.s ? ' hshut' : '') + '" data-hw="' + f.a + '" aria-label="' + hkName(f.a) + '" style="left:' + f.x + 'px;top:' + f.y + 'px;width:' + f.w + 'px;' + (f.s ? '' : 'height:' + f.h + 'px;') + 'z-index:' + (i + 1) + '">' +
    '<div class="htabs" style="margin-left:' + (f.s ? 0 : Math.min(f.o, Math.max(0, f.w - 200))) + 'px">' + tabs + (f.s ? '<button class="hval num" data-act="hkOpen" data-v="' + f.a + '">' + esc(hkValue(f.a)) + '</button>' : '') + '</div>' +
    (pick ? '<div class="hpick"><b class="small">' + L('Stack with:', 'Juntar a:') + '</b>' + d.filter(function (x) { return x !== f; }).reverse().map(function (x) { return '<button class="hrow" data-act="hkInto" data-v="' + x.a + '">' + hkIcon(x.a) + '<span>' + hkName(x.a) + '</span></button>'; }).join('') + '</div>' : '') +
    (f.s ? '' : '<div class="winbody hbody">' + body + '</div><i class="hsize" data-hk="size" aria-hidden="true"></i>') + '</section>';
}
/* wins = what vStats() built: [[id, { title, body }], ...] */
function hkDesk(wins) {
  var apps = {}, d; wins.forEach(function (w) { apps[w[0]] = w[1]; });
  d = hkFrames();
  if (!hkArea().wide) apps.trend.body = function () { return trendBody(false); };   // the short version fits a phone window
  return '<main class="hdesk"><h1 class="hidden">' + L('Stats', 'Estatísticas') + '</h1><div class="hicons">' + HK_IDS.map(function (id) {
    var f = hkFind(id), on = f && f === d[d.length - 1] && f.a === id;
    return '<button class="hicon ' + (on ? 'on' : f ? 'open' : '') + '" data-act="hkOpen" data-v="' + id + '"><i>' + hkIcon(id) + '</i><span>' + hkName(id) + '</span></button>';
  }).join('') + '</div>' + d.map(function (f, i) { return hkWindow(f, i, d, apps); }).join('') + hkDeskbar(d) + '</main>' + nav('stats');
}

/* ---------- actions ---------- */
function hkOpen(id) {
  var f = hkFind(id), A = hkArea(), d = hkFrames(); ui.hkMenu = false; ui.hkPick = null;
  if (f) { f.a = id; f.s = 0; hkRaise(f); f.y = Math.min(f.y, Math.max(A.y, A.H - f.h - 8)); }
  else {
    var n = d.length % 6, w = A.wide ? 420 : A.w - 16, h = Math.min(A.wide ? 400 : A.h - 20, { bodyweight: 290, changes: 300, load: 440, calendar: 440 }[id] || 400);
    d.push(hkFrame([id], A.x + (A.wide ? 30 + n * 40 : n * 8 % 24), A.y + 12 + n * (A.wide ? 34 : 26), w, h));
  }
  save(); render();
}
var HK_ACT = {
  hkSet: function (el) { S.settings.haikuSet = el.dataset.v; ui.hkMenu = false; save(); render(); },
  hkF: function (el) { ui.hkF = el.dataset.v; render(); },
  hkMenu: function () { ui.hkMenu = !ui.hkMenu; ui.hkPick = null; render(); },
  hkOpen: function (el) { hkOpen(el.dataset.v); },
  hkTab: function (el) {
    var id = el.dataset.v, f = hkFind(id), t = Date.now(), twice = hkTabAt.id === id && t - hkTabAt.t < 380; hkTabAt = { id: id, t: t };
    if (f.s || f.a !== id) return hkOpen(id);
    if (twice) { f.s = 1; hkTabAt = {}; }
    hkRaise(f); save(); render();
  },
  hkShade: function (el) { var f = hkFind(el.dataset.v); if (f.s) return hkOpen(f.a); f.s = 1; ui.hkPick = null; save(); render(); },
  hkClose: function (el) { var id = el.dataset.v, f = hkFind(id), d = hkFrames(); f.t = f.t.filter(function (x) { return x !== id; }); if (f.t.length) f.a = f.t[0]; else d.splice(d.indexOf(f), 1); ui.hkPick = null; save(); render(); },
  hkStack: function (el) { ui.hkPick = ui.hkPick === el.dataset.v ? null : el.dataset.v; hkRaise(hkFind(el.dataset.v)); render(); },
  hkInto: function (el) { hkMerge(hkFind(ui.hkPick), hkFind(el.dataset.v)); },
  hkSplit: function (el) {
    var id = el.dataset.v, f = hkFind(id), A = hkArea(), n = hkFrame([id], Math.min(A.W - 120, f.x + 14), Math.min(A.H - 200, f.y + 52), f.w, f.h);
    f.t = f.t.filter(function (x) { return x !== id; }); f.a = f.t[0]; hkFrames().push(n); save(); render();
  },
  hkTile: function () {
    var d = hkFrames().slice().reverse(), A = hkArea(), n = d.length, g = 14; ui.hkMenu = false;
    if (A.wide) { var c = n === 1 ? 1 : n < 5 ? 2 : 3, r = Math.ceil(n / c), w = (A.w - g * (c - 1)) / c, h = (A.h - g * (r - 1)) / r; d.forEach(function (f, i) { f.x = Math.round(A.x + i % c * (w + g)); f.y = Math.round(A.y + Math.floor(i / c) * (h + g)); f.w = Math.round(w); f.h = Math.round(h); f.o = 0; f.s = 0; }); }
    else {
      var row = HK_TAB + 8, top = Math.max(240, A.h - (n - 1) * row);
      d.forEach(function (f, i) { f.x = A.x; f.w = A.w; f.o = 0; f.s = i ? 1 : 0; f.y = i ? Math.min(A.y + top + 8 + (i - 1) * row, A.H - HK_TAB) : A.y; if (!i) f.h = top; });
    }
    save(); toast(A.wide ? L('Windows tiled', 'Janelas lado a lado') : L('Desktop tidied', 'Secretária arrumada'));
  }
};
var hkTabAt = {};
function hkMerge(a, b) {
  if (!a || !b || a === b) return;
  var d = hkFrames(); d.splice(d.indexOf(a), 1); b.t = b.t.concat(a.t); b.a = a.a; b.s = 0; b.o = 0; b.h = Math.max(b.h, 260); hkRaise(b); ui.hkPick = null;
  save(); toast(L('Windows stacked', 'Janelas juntas'));
}

/* ---------- moving, sliding and resizing: the window follows the finger directly, the page is drawn again on release ---------- */
var hkDrag = null, hkEnd = 0;
document.addEventListener('pointerdown', function (ev) {
  if (hkDrag || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
  var win = ev.target.closest('.hwin'); if (!win) return;
  var f = hkFind(win.getAttribute('data-hw')), grab = ev.target.closest('[data-hk]'); if (!f) return;
  if (hkRaise(f)) { [].forEach.call(document.querySelectorAll('.hwin'), function (w) { w.classList.toggle('front', w === win); w.style.zIndex = hkFrames().indexOf(hkFind(w.getAttribute('data-hw'))) + 1; }); saveSoon(); }
  if (!grab || ev.target.closest('.hmark')) return;
  hkDrag = { id: ev.pointerId, f: f, win: win, mode: grab.getAttribute('data-hk'), x: ev.clientX, y: ev.clientY, f0: { x: f.x, y: f.y, w: f.w, h: f.h, o: f.o }, on: false };
});
document.addEventListener('pointermove', function (ev) {
  var d = hkDrag; if (!d || ev.pointerId !== d.id) return;
  var dx = ev.clientX - d.x, dy = ev.clientY - d.y, f = d.f, A = hkArea(), s = d.win.style;
  if (!d.on) { if (Math.abs(dx) + Math.abs(dy) < 7) return; d.on = true; d.win.classList.add('moving'); }
  if (d.mode === 'move') {
    f.x = Math.round(Math.max(80 - f.w, Math.min(A.W - 80, d.f0.x + dx))); f.y = Math.round(Math.max(8, Math.min(A.H - HK_TAB, d.f0.y + dy))); s.left = f.x + 'px'; s.top = f.y + 'px';
    var over = null; [].forEach.call(document.querySelectorAll('.hwin:not(.moving) .htabs'), function (t) { var r = t.getBoundingClientRect(); if (ev.clientX > r.left && ev.clientX < r.right && ev.clientY > r.top && ev.clientY < r.bottom) over = t.parentNode; });
    if (over !== d.over) { if (d.over) d.over.classList.remove('hdrop'); if (over) over.classList.add('hdrop'); d.over = over; }
  } else if (d.mode === 'slide') { var t = d.win.querySelector('.htabs'); f.o = Math.round(Math.max(0, Math.min(f.w - t.offsetWidth, d.f0.o + dx))); t.style.marginLeft = f.o + 'px'; }
  else { f.w = Math.round(Math.max(260, Math.min(A.W - f.x, d.f0.w + dx))); f.h = Math.round(Math.max(150, Math.min(A.H - f.y, d.f0.h + dy))); s.width = f.w + 'px'; s.height = f.h + 'px'; }
});
function hkDrop(ev) {
  var d = hkDrag; if (!d || ev.pointerId !== d.id) return; hkDrag = null; if (!d.on) return;
  hkEnd = Date.now(); d.win.classList.remove('moving');
  if (d.over && ev.type === 'pointerup') return hkMerge(d.f, hkFind(d.over.getAttribute('data-hw')));
  save(); render();
}
document.addEventListener('pointerup', hkDrop); document.addEventListener('pointercancel', hkDrop);
document.addEventListener('click', function (ev) {
  if (Date.now() - hkEnd < 350 && ev.target.closest('.hwin')) { ev.preventDefault(); ev.stopPropagation(); return; }   // the click that ends a drag
  if ((ui.hkMenu && !ev.target.closest('.hbar')) || (ui.hkPick && !ev.target.closest('.hpick,.hmark'))) { ui.hkMenu = false; ui.hkPick = null; if (!ev.target.closest('[data-act],a')) render(); }
}, true);
window.addEventListener('resize', function () { if (document.querySelector('.hdesk') && !hkDrag && !(document.activeElement && document.activeElement.tagName === 'INPUT')) render(); });
/* Scrolled window contents stay where they were when the page is drawn again. */
function hkScroll() { var o = {}; [].forEach.call(document.querySelectorAll('.hwin'), function (w) { var b = w.querySelector('.hbody'); if (b && b.scrollTop) o[w.getAttribute('data-hw')] = b.scrollTop; }); return o; }
function hkUnscroll(o) { Object.keys(o).forEach(function (k) { var b = document.querySelector('.hwin[data-hw="' + k + '"] .hbody'); if (b) b.scrollTop = o[k]; }); }

/* Above the sets of the current exercise: a row of lights for the whole workout. */
function hkLed() {
  var dr = S.draft, n = 0, of = 0, vol = 0, h = '';
  Object.keys(dr.ex).forEach(function (k) { if (dr.ex[k].skipped) return; dr.ex[k].sets.forEach(function (x) { of++; if (x.done) { n++; vol += (Number(x.kg) || 0) * (Number(x.reps) || 0); } }); });
  for (var i = 0; i < 16; i++) h += '<i class="' + (n / of >= (i + 1) / 16 || (!i && n) ? (i > 11 ? 'r' : i > 7 ? 'a' : 'g') : '') + '"></i>';
  return '<div class="hled" role="img" aria-label="' + n + L(' of ', ' de ') + of + L(' sets', ' séries') + '"><div class="row small num"><span class="grow">' + n + ' / ' + of + L(' sets', ' séries') + '</span><span>' + ironNum(vol) + ' kg</span></div><div class="hleds">' + h + '</div></div>';
}
