/* Swole Mates — the app. Everything is stored on the phone (localStorage). */
'use strict';

var KEY = 'liftbuddy.v1';
var S;              // saved state
var ui = { sheet: null, coach: null, rest: null, toast: null, planTab: 0, libQ: '', addQ: '', addOpen: false, addM: null, exportText: '' };

/* ---------- state ---------- */
function freshState() {
  var ex = {};
  Object.keys(EXERCISES).forEach(function (id) {
    var e = EXERCISES[id];
    ex[id] = { name: e[0], primary: e[1], secondary: e[2], kind: e[3], repLo: e[4], repHi: e[5], startKg: e[6], step: e[7], tip: e[8], custom: false, equip: EQUIP_DEFAULT[id] || 'machine' };
  });
  var plans = PLANS.map(function (p) {
    return { id: p[0], name: p[1], items: p[2].map(function (it) {
      var e = ex[it[0]];
      return { ex: it[0], setsMin: it[1], setsMax: it[2], repLo: e.repLo, repHi: e.repHi, kg: e.startKg, tag: 'new' };
    }) };
  });
  return {
    v: 1, exercises: ex, plans: plans, next: 0, sessions: [], skips: [], bodyweight: [], changes: [], draft: null,
    settings: { skin: 'mates', motion: true, perWeek: 3, restCompound: 150, restIso: 90 }
  };
}
function load() {
  try { S = JSON.parse(localStorage.getItem(KEY)); } catch (e) { S = null; }
  if (!S || S.v !== 1) S = freshState();
  Object.keys(S.exercises).forEach(function (id) { var e = S.exercises[id]; if (!e.equip) e.equip = EQUIP_DEFAULT[id] || (e.kind === 'compound' ? 'barbell' : 'machine'); });
  // Skins that no longer exist fall back to Swole Mates 95.
  if (!SKINS.some(function (k) { return k[0] === S.settings.skin; })) S.settings.skin = 'mates';
  // Old builds saved a retired model name: move them to the current one.
  aiCfg();   // moves old Gemini-only settings into the multi-provider setup
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Could not save on this phone'); } }

/* For typing: one save shortly after the last letter, or at once when the app is left. */
function saveSoon() { clearTimeout(saveSoon._t); saveSoon._t = setTimeout(saveNow, 400); }
function saveNow() { if (saveSoon._t) { clearTimeout(saveSoon._t); saveSoon._t = 0; save(); } }
document.addEventListener('visibilitychange', function () { if (document.hidden) saveNow(); });
window.addEventListener('pagehide', saveNow);

/* ---------- helpers ---------- */
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function kg(n) { n = Math.round(Number(n) * 100) / 100; return String(n); }
function roundTo(x, step) { step = step || 2.5; return Math.max(0, Math.round(x / step) * step); }
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function dayKey(d) { d = d ? new Date(d) : new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function weekStart(d) { d = d ? new Date(d) : new Date(); d.setHours(0, 0, 0, 0); var wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd); return d.getTime(); }
function T(k, vars) {
  var P = lang() === 'pt' ? STR_PT : null;
  var s = (P && ((P[S.settings.skin] && P[S.settings.skin][k]) || P.classic[k])) || (STR[S.settings.skin] && STR[S.settings.skin][k]) || STR.classic[k] || k;
  if (vars) Object.keys(vars).forEach(function (v) { s = s.split('{' + v + '}').join(vars[v]); });
  return s;
}
function skin() { return S.settings.skin; }
function exName(id) { var e = S.exercises[id]; return e ? (e.custom ? e.name : ptName(e.name)) : id; }
function plan(i) { return S.plans[((i % S.plans.length) + S.plans.length) % S.plans.length]; }
function curPlan() { return S.draft ? S.plans.filter(function (p) { return p.id === S.draft.plan; })[0] || plan(S.next) : plan(S.next); }
function itemOf(p, exId) { return p.items.filter(function (it) { return it.ex === exId; })[0]; }
function lastEntry(exId, skip) {
  skip = skip || 0;
  for (var i = S.sessions.length - 1; i >= 0; i--) {
    var e = S.sessions[i].entries.filter(function (x) { return x.ex === exId; })[0];
    if (e) { if (skip === 0) return e; skip--; }
  }
  return null;
}
function sessionsThisWeek() { var ws = weekStart(); return S.sessions.filter(function (s) { return new Date(s.date).getTime() >= ws; }).length; }
function restingToday() { return S.skips.indexOf(dayKey()) >= 0; }
/* When it expires only the message is removed: a full render would close the keyboard. */
function toast(msg) { ui.toast = msg; render(); clearTimeout(toast._t); toast._t = setTimeout(function () { ui.toast = null; var t = document.querySelector('.toast'); if (t) t.remove(); }, 2600); }
function tagChip(it) {
  var e = S.exercises[it.ex] || { step: 2.5 };
  var m = { up: ['+' + kg(e.step) + ' kg', 'up'], reps: ['+1 rep', ''], hold: ['hold', ''], deload: ['lighter', 'down'], retry: ['retry', 'down'], coach: ['coach', 'hot'], 'new': ['new', ''] }[it.tag || 'new'];
  if (skin() === 'mates') m = { up: ['💘 +' + kg(e.step) + ' kg', 'hot'], reps: ['✨ +1 rep', 'up'], hold: ['💬 hold', ''], deload: ['💔 slow it down', 'down'], retry: ['🔁 retry', 'down'], coach: ['💌 coach', 'hot'], 'new': ['👋 new', ''] }[it.tag || 'new'];
  return '<span class="chip ' + m[1] + '">' + esc(m[0]) + '</span>';
}
function rx(it) {
  if (it.myo) return 'Myo ' + it.repLo + '–' + it.repHi + ' + ' + MYO_MINIS + '×3–5 · ' + kg(it.kg) + ' kg';
  var s = it.setsMin === it.setsMax ? it.setsMin : it.setsMin + '–' + it.setsMax; return s + ' × ' + it.repLo + '–' + it.repHi + ' · ' + kg(it.kg) + ' kg';
}

/* ---------- icons ---------- */
var IC = {
  today: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
  plans: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>',
  stats: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M5 20V11M12 20V5M19 20v-6"/></svg>',
  back: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  gear: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/></svg>',
  spark: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M18 6l-2.5 2.5M8.5 15.5L6 18"/></svg>'
};

function nav(on) {
  var items = [['today', 'today'], ['plans', 'plans'], ['stats', 'stats']];
  return '<nav class="nav" aria-label="Main">' + items.map(function (n) {
    return '<a href="#' + n[0] + '" class="' + (on === n[0] ? 'on' : '') + '"' + (on === n[0] ? ' aria-current="page"' : '') + '>' + IC[n[1]] + esc(T(n[1])) + '</a>';
  }).join('') + '</nav>';
}
function backBtn(href, label) { return '<a href="' + href + '" class="btn2 icon" aria-label="' + esc(label || 'Back') + '">' + IC.back + '</a>'; }

/* ---------- TODAY ---------- */
function vToday() {
  if (skin() === 'bumper') return vTodayBumper();
  if (skin() === 'kinetic') return vTodayKinetic();
  if (skin() === 'iron') return vTodayIron();
  if (skin() === 'gold' || skin() === 'haiku') return vTodayGold();
  var p = plan(S.next), resting = restingToday(), done = sessionsThisWeek(), per = S.settings.perWeek;
  var nextList = [1, 2].map(function (k) { var q = plan(S.next + k); return 'Plan ' + q.id + ' (' + q.name + ')'; }).filter(function (v, i, a) { return a.indexOf(v) === i; }).join(', then ');
  var h = '<main class="screen">';
    h += '<div class="top"><span class="brand"><i aria-hidden="true"></i>' + esc(T('appName')) + '</span><span class="vchip">EP.' + String(weekNo()).padStart(2, '0') + ' READY</span><span class="spacer"></span><button class="btn2 sm" data-act="coach">💌 Coach</button><a class="btn2 icon" href="#settings" aria-label="Settings">' + IC.gear + '</a></div>';
  // week progress
  var segs = ''; for (var k = 0; k < per; k++) segs += '<i class="' + (k < done ? 'on' : '') + '"></i>';
  var b = '<div class="row nowrap" style="gap:12px"><span class="vsmile" aria-hidden="true"><i></i><i></i></span><div class="grow">' +
    (resting ? '<p class="small" style="font-weight:700">No date tonight…</p><h1>Plan ' + esc(p.id) + ' will wait 🌙</h1>'
      : '<p class="small" style="font-weight:700">' + esc(T('kicker')) + '</p><h1>Plan ' + esc(p.id) + ': ' + esc(p.name) + ' <span style="color:#B8128F">♥</span></h1>') + '</div></div>';
  b += '<div class="tabs" role="radiogroup" aria-label="Plan for today">' + S.plans.map(function (q, i) {
    return '<button class="btn2 sm ' + (i === ((S.next % S.plans.length) + S.plans.length) % S.plans.length ? 'on' : '') + '" role="radio" aria-checked="' + (i === S.next) + '" data-act="pickPlan" data-i="' + i + '">' + esc(q.id + ' · ' + q.name) + '</button>';
  }).join('') + '</div>';
  if (S.draft) b += '<a class="btn" href="#workout">Continue workout ▸</a>';
  else if (resting) b += '<button class="btn2" style="min-height:56px" data-act="toggleRest">' + esc(T('undo')) + '</button>';
  else b += '<div class="row nowrap"><button class="btn2" style="min-height:56px" data-act="toggleRest">' + esc(T('notToday')) + '</button><button class="btn" style="flex:1.6" data-act="start"' + (p.items.length ? '' : ' disabled') + '>' + esc(T('start')) + '</button></div>';
  b += '<div class="row"><b class="small">' + esc(T('week')).toUpperCase() + '</b><span class="spacer"></span><b class="small">' + esc(T('weekOf', { n: done, t: per })).toUpperCase() + '</b></div><div class="vsegs" role="progressbar" aria-label="Dates this week" aria-valuenow="' + done + '" aria-valuemax="' + per + '">' + segs + '</div>' +
    '<p class="small">' + esc(T('nextUp', { list: nextList })) + '</p>';
  h += winList('today', [
    ['plan', pane('today:plan', L('Tonight', 'Hoje'), b, { cls: 'vcasc' })],
    ['summary', pane('today:summary', L('Summary', 'Resumo'), function () { return vGlance(p); })],
    ['trend', pane('today:trend', L('Totals', 'Totais'), function () { return trendBody(false); }, { side: L('8 weeks', '8 semanas') })],
    ['exercises', pane('today:exercises', L('Exercises', 'Exercícios'), function () { return exList(p, resting); })],
    ['calendar', pane('today:calendar', L('Calendar', 'Calendário'), ironCalendar)]
  ]);
  return h + '</main>' + nav('today');
}
function exList(p, resting) {
  return '<ul class="list" aria-label="Exercises" style="' + (resting ? 'opacity:.55' : '') + '">' + p.items.map(function (it) {
    var e = S.exercises[it.ex] || {};
    return '<li class="card exrow"><span class="av">' + esc((exName(it.ex) || '?').charAt(0)) + '</span><span class="grow stack" style="gap:2px;min-width:0"><b style="font-family:var(--display);font-size:16px">' + esc(e.name) + '</b><span class="small muted num">' + esc(rx(it)) + '</span><span>' + tagChip(it) + '</span></span>' + myoChip(it.ex, it.myo) + dotsBtn(it.ex) + '</li>';
  }).join('') + (p.items.length ? '' : '<li class="card muted">This plan is empty. Add exercises under Plans.</li>') + '</ul>';
}

/* ---------- TODAY: KINETIC skin ---------- */
function lastTrained() {
  var out = {};
  S.sessions.forEach(function (s) {
    var t = new Date(s.date).getTime(), hit = function (m) { if (!(out[m] >= t)) out[m] = t; };
    s.entries.forEach(function (en) { var e = S.exercises[en.ex]; if (e) { e.primary.forEach(hit); e.secondary.forEach(hit); } });
  });
  return out;
}
function atlasStatus() {
  var sets = setsPerMuscle(weekStart(), Infinity), last = lastTrained(), now = Date.now(), st = {}, info = {};
  Object.keys(ATLAS_GROUPS).forEach(function (k) {
    var g = ATLAS_GROUPS[k], n = 0, lo = 0, hi = 0, lt = 0;
    g.m.forEach(function (m) { n += sets[m] || 0; lo += MUSCLES[m][0]; hi += MUSCLES[m][2]; lt = Math.max(lt, last[m] || 0); });
    n /= g.m.length; lo /= g.m.length; hi /= g.m.length;
    var x = lt && now - lt < 48 * 3600e3 ? 'recovering' : n >= lo ? 'on' : n > 0 ? 'building' : 'rest';
    st[k] = x; info[k] = { sets: n, lo: lo, hi: hi, last: lt, status: x };
  });
  return { st: st, info: info };
}
var KIN_STATUS = { recovering: ['RECOVERING', '#B45309', 'Trained in the last 48 h'], on: ['ON TARGET', '#047857', 'Weekly sets in range'], building: ['BUILDING', '#0369A1', 'Some sets, below target'], rest: ['NOT TRAINED', 'var(--muted)', 'No sets this week'] };
var BOLT = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg>';
var KCHAT = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-5A8 8 0 1 1 21 12z"/></svg>';
function vTodayKinetic() {
  var p = plan(S.next), resting = restingToday(), done = sessionsThisWeek(), per = S.settings.perWeek;
  var a = atlasStatus(), sel = ui.atlasSel || 'chest', g = ATLAS_GROUPS[sel], inf = a.info[sel], ks = KIN_STATUS[inf.status];
  var mins = Math.round(p.items.reduce(function (t, it) { var e = S.exercises[it.ex] || {}; return t + it.setsMin * ((e.kind === 'compound' ? S.settings.restCompound : S.settings.restIso) + 45); }, 0) / 60);
  var muscles = []; p.items.forEach(function (it) { var e = S.exercises[it.ex]; if (e && muscles.indexOf(e.primary[0]) < 0) muscles.push(e.primary[0]); });
  var h = '<main class="screen">';
  h += '<div class="top"><span class="klogo">' + BOLT + '</span><b class="kbrand">KINETIC</b><span class="spacer"></span><span class="kpill num">WK ' + String(weekNo()).padStart(2, '0') + '</span>' +
    '<button class="btn2 sm kcoach" data-act="coach" aria-label="Ask the coach">' + KCHAT + 'Coach</button>' +
    '<button class="btn2 icon" data-act="oled" aria-label="' + (S.settings.oled ? 'Light mode' : 'OLED black mode') + '" aria-pressed="' + !!S.settings.oled + '">' + (S.settings.oled ? '☀' : '☾') + '</button><a class="btn2 icon" href="#settings" aria-label="Settings">' + IC.gear + '</a></div>';
  h += '<div><p class="kicker">' + esc(new Date().toLocaleDateString(locale(), { weekday: 'short', month: 'short', day: 'numeric' }).toUpperCase()) + ' · WEEK ' + weekNo() + '</p><h1>' + (resting ? 'Rest day. Recover well.' : 'Ready to lift.') + '</h1></div>';
  // 3D atlas
  var m = '<div class="row nowrap"><h2 class="grow" style="font-size:16px">' + esc(g.full) + '</h2><div class="kseg" role="radiogroup" aria-label="Camera">' +
    [['front', 'Front'], ['back', lang() === 'pt' ? 'Trás' : 'Back'], ['orbit', '360°']].map(function (v) { var on = (ui.atlasView || 'front') === v[0]; return '<button role="radio" aria-checked="' + on + '" class="' + (on ? 'on' : '') + '" data-act="atlasView" data-v="' + v[0] + '">' + v[1] + '</button>'; }).join('') + '</div></div>';
  var a3d = S.settings.atlas !== false;
  m += '<div class="kstage' + (a3d ? '' : ' flat') + '">' + (a3d ? '<div id="atlas" class="kgl"></div>' + (window.THREE ? '' : '<span class="kload small muted">Loading 3D model…</span>') : '') +
    '<div class="kread"><span class="kdot" style="background:' + (ATLAS_COLORS[inf.status] || '#94A3B8') + '"></span><span class="grow stack" style="gap:0"><b class="small">' + esc(ptAtlas(g.name)) + '</b><span class="num muted" style="font-size:11px">' + kg(Math.round(inf.sets * 10) / 10) + ' sets this week · target ' + Math.round(inf.lo) + '–' + Math.round(inf.hi) + '</span></span><span class="num" style="text-align:right"><b style="color:' + ks[1] + ';font-size:12px">' + ks[0] + '</b><br><span class="muted" style="font-size:11px">' + (inf.last ? ago(inf.last) : '—') + '</span></span></div></div>';
  m += '<div class="tabs" role="radiogroup" aria-label="Muscle">' + Object.keys(ATLAS_GROUPS).map(function (k) { var on = k === sel; return '<button class="btn2 sm ' + (on ? 'on' : '') + '" role="radio" aria-checked="' + on + '" data-act="atlasSel" data-v="' + k + '">' + esc(ptAtlas(ATLAS_GROUPS[k].name)) + '</button>'; }).join('') + '</div>';
  m += '<div class="row wrap small muted" style="gap:10px">' + ['recovering', 'on', 'building', 'rest'].map(function (x) { return '<span class="row" style="gap:4px"><i class="kdot" style="background:' + (ATLAS_COLORS[x] || '#94A3B8') + '"></i>' + esc(KIN_STATUS[x][2]) + '</span>'; }).join('') + '</div>';
  // hero
  var b = '<div class="row"><span class="kup"><i></i>' + (resting ? 'TOMORROW' : 'UP NEXT') + '</span><span class="spacer"></span><span class="kpill num">~' + mins + ' MIN</span></div>' +
    '<div><h2 style="font-size:22px">Plan ' + esc(p.id) + ' · ' + esc(p.name) + '</h2><p class="small muted" style="margin-top:2px">' + esc(muscles.join(' • ')) + '</p></div>';
  b += S.draft ? '<a class="btn" href="#workout">Continue session ▸</a>' : resting ? '<button class="btn" data-act="toggleRest">' + esc(T('undo')) + '</button>' : '<button class="btn" data-act="start"' + (p.items.length ? '' : ' disabled') + '>▶ ' + esc(T('start')) + '</button>';
  b += '<div class="row" style="justify-content:space-between">' + (!S.draft && !resting ? '<button class="link small" data-act="toggleRest">' + esc(T('notToday')) + '</button>' : '<span></span>') + '<button class="link small" data-act="coach">Ask the coach</button></div>';
  b += '<div class="tabs" role="radiogroup" aria-label="Plan for today">' + S.plans.map(function (q, i) { var on = i === S.next; return '<button class="btn2 sm ' + (on ? 'on' : '') + '" role="radio" aria-checked="' + on + '" data-act="pickPlan" data-i="' + i + '">' + esc(q.id + ' · ' + q.name) + '</button>'; }).join('') + '</div>';
  // weekly goal ring, then the calendar
  var C = 150.8, pct = Math.min(1, done / per);
  b += '<div class="row nowrap"><div class="grow"><span class="small muted" style="font-weight:600">' + esc(T('week')) + '</span><div class="row" style="gap:6px;align-items:baseline"><b style="font-family:var(--display);font-size:30px">' + done + '</b><span class="num muted small">/ ' + per + ' sessions</span></div></div>' +
    '<div style="position:relative;width:64px;height:64px"><svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="kring" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#00C896"/><stop offset="1" stop-color="#0EA5E9"/></linearGradient></defs><circle cx="32" cy="32" r="24" fill="none" stroke-width="5" stroke="var(--track)"/><circle cx="32" cy="32" r="24" fill="none" stroke-width="5" stroke-linecap="round" stroke="url(#kring)" stroke-dasharray="150.8" stroke-dashoffset="' + (C * (1 - pct)).toFixed(1) + '" transform="rotate(-90 32 32)"/></svg><b class="num" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:12px">' + Math.round(pct * 100) + '%</b></div></div>';
  h += winList('today', [
    ['plan', pane('today:plan', L('Today', 'Hoje'), b)],
    ['summary', pane('today:summary', L('Summary', 'Resumo'), function () { return vGlance(p); })],
    ['body', pane('today:body', L('Muscles', 'Músculos'), m)],
    ['trend', pane('today:trend', L('Totals', 'Totais'), function () { return trendBody(false); }, { side: L('8 weeks', '8 semanas') })],
    ['exercises', pane('today:exercises', L('Exercises', 'Exercícios'), function () { return exList(p, resting); })],
    ['calendar', pane('today:calendar', L('Calendar', 'Calendário'), ironCalendar)]
  ]);
  return h + '</main>' + nav('today');
}
function ago(t) { var d = Math.round((new Date(dayKey()).getTime() - new Date(dayKey(t)).getTime()) / 864e5); return d <= 0 ? 'trained today' : d === 1 ? 'yesterday' : d + 'd ago'; }
function mountAtlas() {
  var el = document.getElementById('atlas'); if (!el) return;
  loadAtlasLibs(function () {
    var el2 = document.getElementById('atlas'); if (!el2) return;
    var first = !Atlas.isReady();
    var ld = document.querySelector('.kload'); if (ld) ld.remove();
    Atlas.mount(el2, atlasStatus().st, ui.atlasSel || 'chest', function (k) { ui.atlasSel = k; render(); });
    if (first) Atlas.view(ui.atlasView || 'front');
  });
}

function weekNo() {
  if (!S.sessions.length) return 1;
  return Math.floor((weekStart() - weekStart(S.sessions[0].date)) / (7 * 864e5)) + 1;
}

/* ---------- WORKOUT ---------- */
var MYO_MINIS = 4, MYO_REST = 20;
/* Rebuilds the not-yet-ticked sets of one exercise: normal sets, or myo-reps (activation set + mini-sets). */
function buildSets(it, de) {
  var last = lastEntry(it.ex), done = de.sets.filter(function (s) { return s.done; });
  var open = de.sets.filter(function (s) { return !s.done; })[0];
  var kgv = open ? open.kg : (done.length ? done[done.length - 1].kg : it.kg);
  var out = done.slice(), target = de.myo ? 1 + MYO_MINIS : it.setsMin;
  for (var i = out.length; i < target; i++) {
    var ls = last && !last.myo && last.sets[i], kind = de.myo ? (i === 0 ? 'act' : 'mini') : 'n';
    var reps = kind === 'mini' ? 4 : kind === 'act' ? (last && last.sets[0] ? Math.max(it.repLo, Math.min(it.repHi, last.sets[0].reps)) : it.repLo) : (ls ? Math.max(it.repLo, Math.min(it.repHi, ls.reps)) : it.repLo);
    out.push({ kg: kgv, reps: reps, done: false, kind: kind });
  }
  de.sets = out;
}
function startWorkout() {
  var p = plan(S.next);
  var d = { plan: p.id, started: Date.now(), active: p.items.length ? p.items[0].ex : null, ex: {} };
  p.items.forEach(function (it) {
    var de = { sets: [], note: '', saved: false, skipped: false, myo: !!it.myo };
    buildSets(it, de); d.ex[it.ex] = de;
  });
  S.draft = d; save(); location.hash = '#workout';
}
function vWorkout() {
  var d = S.draft; if (!d) { location.hash = '#today'; return ''; }
  var p = curPlan(), items = workoutItems(p, d);
  var savedN = items.filter(function (it) { return d.ex[it.ex].saved || d.ex[it.ex].skipped; }).length;
  var pct = items.length ? Math.round(savedN / items.length * 100) : 0;
  var h = '<main class="screen nonav">';
  h += '<div class="top">' + backBtn('#today', 'Back to Today') + '<div class="bar grow" role="progressbar" aria-label="Exercises saved" aria-valuenow="' + savedN + '" aria-valuemax="' + items.length + '"><i style="width:' + pct + '%"></i></div><b class="num">' + savedN + '/' + items.length + '</b><button class="btn2" data-act="coach">' + IC.spark + ' ' + esc(T('coach')) + '</button></div>';
  h += bmWorkoutHero();
  if (skin() === 'iron') h += pane('workout:timer', L('Workout timer', 'Tempo de treino'), ironTimer, { cls: 'isage', fixed: true, once: true });
  h += winList('workout', items.map(function (it) {
    var de = d.ex[it.ex], e = S.exercises[it.ex] || {}, key = 'workout:' + it.ex, nm = exName(it.ex);
    if (de.saved || de.skipped) {
      var sum = de.sets.filter(function (s) { return s.done; }).map(function (s) { return kg(s.kg) + '×' + s.reps; }).join('  ');
      return [it.ex, pane(key, nm, de.skipped ? '<p class="small muted">' + L('Skipped today.', 'Saltado hoje.') + '</p>' : '<p class="num">' + esc(sum) + '</p>' + (de.note ? '<p class="small muted">' + esc(de.note) + '</p>' : ''),
        { once: true, shut: true, cls: 'wdone', under: de.skipped ? L('skipped', 'saltado') : '✓ ' + sum, extra: de.skipped ? '<button class="btn2 sm" data-act="unskip" data-ex="' + esc(it.ex) + '">undo</button>' : '' })];
    }
    if (d.active === it.ex) return [it.ex, pane(key, nm, activeCard(it, de, e), { once: true, cls: 'hot', after: restBar() })];
    var started = de.sets.filter(function (s) { return s.done; }).length;
    return [it.ex, pane(key, nm, '', { act: 'activate', ex: it.ex, under: (started ? started + ' ✓ · ' : '') + it.setsMin + '×' + it.repLo + '–' + it.repHi + ' · ' + kg(it.kg) + ' kg' })];
  }));
  var act = d.active && d.ex[d.active] && !d.ex[d.active].saved ? d.active : null;
  if (act) {
    var any = d.ex[act].sets.some(function (s) { return s.done; });
    h += '<button class="btn" data-act="saveEx"' + (any ? '' : ' disabled') + '>' + esc(T('saveEx', { ex: exName(act) })) + '</button>';
    h += '<div class="row" style="justify-content:space-between"><button class="link small" data-act="skipEx">Skip this exercise</button><button class="link small" data-act="finish">' + esc(T('finishEarly')) + '</button></div>';
  } else {
    h += '<button class="btn" data-act="finish">' + esc(T('finish')) + '</button>';
  }
  return h + '</main>';
}
function restFor(it, e) { return it && it.rest ? it.rest : (e && e.kind === 'compound' ? S.settings.restCompound : S.settings.restIso); }
function myoChip(exId, on) { return '<button class="mchip ' + (on ? 'on' : '') + '" role="switch" aria-checked="' + !!on + '" aria-label="Myo-reps for ' + esc(exName(exId)) + '" data-act="myoQuick" data-ex="' + esc(exId) + '">MYO</button>'; }
function dotsBtn(exId) { return '<button class="btn2 icon dots" aria-label="Options for ' + esc(exName(exId)) + '" data-act="exOpts" data-ex="' + esc(exId) + '">⋮</button>'; }
function restBar() {
  if (!ui.rest) return '';
  var left = Math.max(0, Math.ceil((ui.rest.end - Date.now()) / 1000));
  return '<div class="restbar" role="timer"><i class="rfill" id="restF" style="transform:scaleX(' + Math.max(0, Math.min(1, (ui.rest.end - Date.now()) / ui.rest.total)).toFixed(4) + ')"></i><span class="grow" style="font-weight:700">' + esc(T('restTitle')) + '</span><span class="t" id="restT">' + Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0') + '</span><button class="btn2 sm" data-act="restAdd">+30s</button><button class="btn2 sm" data-act="restSkip">Skip</button></div>';
}
/* What's inside the current exercise's window. */
function activeCard(it, de, e) {
  var last = lastEntry(it.ex), doneN = de.sets.filter(function (s) { return s.done; }).length;
  var curI = de.sets.findIndex(function (s) { return !s.done; });
  var status = doneN < it.setsMin ? T('setOf', { n: doneN + 1, min: it.setsMin }) : (doneN < it.setsMax ? T('oneMore', { n: doneN, max: it.setsMax }) : T('allDone'));
  if (de.myo) status = doneN === 0 ? 'Activation set: ' + it.repLo + '–' + it.repHi + ' reps, 1–2 short of failure.' : curI > 0 ? 'Mini-set ' + curI + ': 3–5 reps after ' + MYO_REST + ' s rest. Stop when you get fewer than 3.' : 'Myo-reps done. Save it.';
  var h = '<div class="row nowrap"><span class="grow stack" style="gap:2px">' + (skin() === 'mates' ? '<h2 style="font-size:22px">' + esc(e.name) + '</h2>' : '') + '<span class="small muted num">' + esc(rx(it)) + '</span></span><a class="btn2 icon" href="#how/' + esc(it.ex) + '" aria-label="How to do ' + esc(e.name) + '">?</a>' + dotsBtn(it.ex) + '</div>';
  h += '<div class="row"><span class="grow small muted">' + esc(it.tag === 'up' ? 'You hit the top of the range last time: weight went up.' : it.tag === 'deload' ? 'Lighter today. Build back up.' : last ? 'Last time: ' + last.sets.map(function (s) { return kg(s.kg) + '×' + s.reps; }).join(', ') : 'First time. Pick a weight you can do ' + it.repLo + '–' + it.repHi + ' clean reps with.') + '</span>' +
    '<button class="btn2 icon" data-act="kgStep" data-d="-1" aria-label="Lighter">−</button><button class="btn2 icon" data-act="kgStep" data-d="1" aria-label="Heavier">+</button></div>' +
    '<div class="row"><button class="myo ' + (de.myo ? 'on' : '') + '" role="switch" aria-checked="' + !!de.myo + '" data-act="myo"><span class="myok">' + (de.myo ? 'ON' : 'OFF') + '</span>Myo-reps</button><span class="small muted grow">' + (de.myo ? 'Activation set, then mini-sets with ' + MYO_REST + ' s rest.' : 'Turn on for a fast high-effort finish.') + '</span></div>';
  if (skin() === 'gold') h += goldSets(doneN, de.sets.length);
  if (skin() === 'haiku') h += hkLed();
  h += '<div class="sets"><div class="sethead" aria-hidden="true"><span>SET</span><span>LAST</span><span>KG</span><span>REPS</span><span></span></div>';
  de.sets.forEach(function (s, i) {
    var ls = last && last.sets[i];
    var lab = s.kind === 'act' ? 'A' : s.kind === 'mini' ? 'M' + i : String(i + 1), name = s.kind === 'act' ? 'activation set' : s.kind === 'mini' ? 'mini-set ' + i : 'set ' + (i + 1);
    h += '<div class="setrow ' + (i === curI ? 'cur' : '') + '"><b class="center num">' + lab + '</b><span class="small muted num">' + (ls && !last.myo ? esc(kg(ls.kg) + '×' + ls.reps) : last && last.myo && last.sets[i] ? esc(kg(last.sets[i].kg) + '×' + last.sets[i].reps) : '–') + '</span>' +
      (s.done ? '<span class="mini wv done num">' + esc(kg(s.kg)) + '</span><span class="mini wv done num">' + esc(s.reps) + '</span>'
        : '<button class="mini wv num" data-act="wheel" data-i="' + i + '" aria-label="Kg, ' + name + ': ' + esc(kg(s.kg)) + '. Tap to change">' + esc(kg(s.kg)) + '</button>' +
          '<button class="mini wv num" data-act="wheel" data-i="' + i + '" data-f="reps" aria-label="Reps, ' + name + ': ' + esc(s.reps) + '. Tap to change">' + esc(s.reps) + '</button>') +
      '<button class="tick ' + (s.done ? 'done' : '') + '" data-act="tick" data-i="' + i + '" aria-label="' + (s.done ? 'Undo set ' : 'Tick set ') + (i + 1) + '">✓</button></div>';
  });
  h += '</div><div class="row"><button class="btn2 sm" data-act="addSet">' + (de.myo ? '+ mini-set' : '+ set') + '</button>' + (de.sets.length > 1 && !de.sets[de.sets.length - 1].done ? '<button class="btn2 sm" data-act="rmSet">− set</button>' : '') + '</div>';
  h += '<div class="status" role="status">' + '' + esc(status) + '' + '</div>';
  h += '<input class="input" style="height:40px;font-size:14px" placeholder="Add a note (seat height, how it felt…)" aria-label="Note" data-in="note" value="' + esc(de.note) + '">';
  return h;
}
function tick(i) {
  var d = S.draft, de = d.ex[d.active], s = de.sets[i];
  if (!s) return;
  if (!s.done) {
    if (!(Number(s.reps) > 0)) { toast('Enter your reps first'); return; }
    s.done = true; s.kg = Number(s.kg) || 0; s.reps = Number(s.reps);
    for (var j = i + 1; j < de.sets.length; j++) if (!de.sets[j].done) { de.sets[j].kg = s.kg; break; }
    var e = S.exercises[d.active] || {};
    var pit = itemOf(curPlan(), d.active), secs = de.myo ? MYO_REST : restFor(pit, e);
    ui.rest = { end: Date.now() + secs * 1000, total: secs * 1000, buzzed: false };
    if (de.myo && s.kind === 'mini' && s.reps < 3) {
      de.sets = de.sets.filter(function (x) { return x.done; }); ui.rest = null;
      toast('Fewer than 3 reps: myo-reps done. Save it.');
    }
  } else { s.done = false; }
  save(); render();
}
function saveExercise() {
  var d = S.draft, exId = d.active, de = d.ex[exId], p = curPlan(), it = itemOf(p, exId), e = S.exercises[exId] || { step: 2.5 };
  var done = de.sets.filter(function (s) { return s.done; });
  if (!done.length || !it) return;
  var used = done[0].kg;
  var allTop = de.myo ? done[0].reps >= it.repHi : done.length >= it.setsMin && done.every(function (s) { return s.reps >= it.repHi && s.kg >= used; });
  var missed = de.myo ? done[0].reps < it.repLo : done.slice(0, it.setsMin).some(function (s) { return s.reps < it.repLo; });
  var prev = lastEntry(exId);
  de.saved = true; de.missed = missed;
  var before = it.kg;
  if (allTop) { setItem(it, used + e.step, 'up', before); }
  else if (missed && prev && prev.missed) {
    ui.sheet = { type: 'deload', ex: exId, used: used, lighter: roundTo(used * 0.875, e.step), pick: 0, before: before };
  } else if (missed) { setItem(it, used, 'hold', before); }
  else { setItem(it, used, 'reps', before); }
  ui.rest = null;
  ui.once = {};
  var nextIt = workoutItems(p, d).filter(function (x) { return d.ex[x.ex] && !d.ex[x.ex].saved && !d.ex[x.ex].skipped; })[0];
  d.active = nextIt ? nextIt.ex : null;
  save(); render(); window.scrollTo(0, 0);
}
function setItem(it, newKg, tag, before) {
  it.kg = newKg; it.tag = tag;
  if (before !== newKg || tag === 'deload') S.changes.unshift({ date: Date.now(), ex: it.ex, from: before, to: newKg, tag: tag });
  S.changes = S.changes.slice(0, 30);
}
function finishWorkout() {
  var d = S.draft, p = curPlan(), entries = [];
  p.items.forEach(function (it) {
    var de = d.ex[it.ex]; if (!de) return;
    var done = de.sets.filter(function (s) { return s.done; });
    if (!done.length) return;
    if (!de.saved) { d.active = it.ex; de.saved = true; it.kg = done[0].kg; }
    entries.push({ ex: it.ex, sets: done.map(function (s) { return { kg: s.kg, reps: s.reps }; }), note: de.note, missed: !!de.missed, myo: !!de.myo });
  });
  if (entries.length) {
    S.sessions.push({ id: uid(), date: Date.now(), plan: d.plan, entries: entries });
    var pi = S.plans.findIndex(function (q) { return q.id === d.plan; });
    S.next = (pi + 1) % S.plans.length;
  }
  S.draft = null; ui.rest = null; save();
  location.hash = '#today';
  toast(entries.length ? T('doneTitle') : 'Nothing logged, nothing saved');
}

/* ---------- STATS ---------- */
function setsPerMuscle(fromTs, toTs) {
  var out = {}; Object.keys(MUSCLES).forEach(function (m) { out[m] = 0; });
  S.sessions.forEach(function (s) {
    var t = new Date(s.date).getTime(); if (t < fromTs || t >= toTs) return;
    s.entries.forEach(function (en) {
      var e = S.exercises[en.ex]; if (!e) return; var n = en.myo ? 1 + (en.sets.length - 1) / 3 : en.sets.length;
      e.primary.forEach(function (m) { out[m] = (out[m] || 0) + n; });
      e.secondary.forEach(function (m) { out[m] = (out[m] || 0) + n / 2; });
    });
  });
  return out;
}
function vStats() {
  var ws = weekStart(), cur = setsPerMuscle(ws, Infinity), prev = setsPerMuscle(ws - 7 * 864e5, ws);
  var rows = Object.keys(MUSCLES).filter(function (m) { return cur[m] || prev[m]; }).sort(function (a, b) { return cur[b] - cur[a]; });
  var h = '<main class="screen"><div class="top"><div class="grow"><span class="pill">' + 'WEEK ' + weekNo() + '</span></div><a class="btn2 icon" href="#settings" aria-label="Settings">' + IC.gear + '</a></div>';
  h += '<h1>' + esc(T('statsTitle')) + '</h1>' + bmStatsHero();
  var w = [
    ['trend', pane('stats:trend', L('Totals', 'Totais'), function () { return trendBody(true); })],
    ['lift', pane('stats:lift', L('Exercise progress', 'Progresso por exercício'), liftBody)]
  ], b = '';
  if (skin() === 'iron') w.push(['load', pane('stats:load', L('Training load', 'Carga de treino'), ironLoad, { cls: 'icoral', side: L('this week', 'semana') })], ['calendar', pane('stats:calendar', L('Attendance', 'Presenças'), ironCalendar, { cls: 'icyan' })]);
  // sets per muscle
  if (!rows.length) b += '<p class="muted small">No sets logged this week yet. Finish a workout and they show up here.</p>';
  rows.forEach(function (m) {
    var c = cur[m], pv = prev[m], up = c >= pv;
    b += '<div style="display:grid;grid-template-columns:96px 1fr 34px 44px;gap:6px;align-items:center"><b class="small">' + esc(m) + '</b><div class="bar" style="height:12px"><i style="width:' + Math.min(100, c * 5) + '%"></i></div><b class="num" style="text-align:right">' + kg(c) + '</b><span class="small num" style="color:' + (up ? 'var(--muted)' : 'var(--bad)') + '">' + (up ? '▲' : '▼') + kg(pv) + '</span></div>';
  });
  b += '<span class="small muted">Main muscle = 1 set, helpers = ½. ▲▼ = last week.</span>';
  b += '<a class="btn2" href="#volume">Plan + optimize ›</a>';
  w.push(['muscles', pane('stats:muscles', T('setsWeek'), b)]);
  // bodyweight
  b = '';
  var bw = S.bodyweight.slice(-12), latest = bw[bw.length - 1];
  var side = bw.length > 1 ? (latest.kg <= bw[0].kg ? '▼ ' : '▲ ') + kg(Math.abs(latest.kg - bw[0].kg)) + ' kg' : '';
  if (bw.length) {
    var mn = Math.min.apply(null, bw.map(function (b) { return b.kg; })), mx = Math.max.apply(null, bw.map(function (b) { return b.kg; })), rg = (mx - mn) || 1;
    var pts = bw.map(function (b, i) { return (bw.length === 1 ? 100 : i / (bw.length - 1) * 196 + 2).toFixed(1) + ',' + (40 - (b.kg - mn) / rg * 34).toFixed(1); }).join(' ');
    b += '<div class="row" style="gap:12px"><span class="num" style="font-size:34px;font-weight:800;line-height:1;white-space:nowrap">' + kg(latest.kg) + '<span style="font-size:17px"> kg</span></span><svg class="bwline" viewBox="0 0 200 46" role="img" aria-label="Bodyweight over the last ' + bw.length + ' weigh-ins"><polyline points="' + pts + '" fill="none" stroke="var(--accent)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg></div>';
  }
  b += '<div class="row"><label class="grow"><span class="hidden">Today\'s bodyweight in kg</span><input class="input" id="bwIn" type="number" inputmode="decimal" step="0.1" placeholder="today (kg)…" aria-label="Today\'s bodyweight in kg"></label><button class="btn2" data-act="saveBw">Save</button></div>';
  w.push(['bodyweight', pane('stats:bodyweight', T('bw'), b, { side: side })]);
  // changes
  b = '';
  if (!S.changes.length) b += '<p class="muted small">Weight changes appear here after your workouts.</p>';
  S.changes.slice(0, 5).forEach(function (c) {
    var t = { up: ['Hit the top of the range: heavier next time', 'up'], deload: ['Taking it lighter for a bit', 'down'], retry: ['One more try at this weight', 'down'], hold: ['Missed reps: same weight', ''], reps: ['Same weight, more reps', ''], coach: ['Changed by the coach', 'hot'] }[c.tag] || ['', ''];
    b += '<div class="card row" style="padding:8px 12px"><span class="grow stack" style="gap:0"><b>' + esc(exName(c.ex)) + '</b><span class="small muted">' + esc(t[0]) + '</span></span><span class="chip ' + t[1] + ' num">' + kg(c.from) + '→' + kg(c.to) + '</span></div>';
  });
  w.push(['changes', pane('stats:changes', T('changes'), b)]);
  // history
  b = '';
  if (!S.sessions.length) b += '<p class="muted small">No workouts yet.</p>';
  S.sessions.slice(-8).reverse().forEach(function (s) {
    var n = s.entries.reduce(function (a, e) { return a + e.sets.length; }, 0);
    b += '<details class="card"><summary style="cursor:pointer;font-weight:800">' + esc(new Date(s.date).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' })) + ' · Plan ' + esc(s.plan) + ' · ' + n + ' sets</summary><div class="stack" style="margin-top:8px">' +
      s.entries.map(function (e) { return '<div class="small"><b>' + esc(exName(e.ex)) + '</b> <span class="num muted">' + esc(e.sets.map(function (x) { return kg(x.kg) + '×' + x.reps; }).join('  ')) + '</span>' + (e.note ? '<br><span class="muted">' + esc(e.note) + '</span>' : '') + '</div>'; }).join('') +
      '<button class="link small" data-act="delSession" data-id="' + s.id + '" style="align-self:flex-start;color:var(--bad)">Delete this workout</button></div></details>';
  });
  w.push(['history', pane('stats:history', L('History', 'Histórico'), b)]);
  if (skin() === 'haiku') return hkDesk(w.concat([['load', { body: hkPulse }], ['calendar', { body: ironCalendar }], ['records', { body: hkRecords }]]));
  return h + winList('stats', w) + '</main>' + nav('stats');
}

/* ---------- VOLUME ---------- */
function plannedPerMuscle() {
  var f = S.settings.perWeek / Math.max(1, S.plans.length), out = {};
  Object.keys(MUSCLES).forEach(function (m) { out[m] = 0; });
  S.plans.forEach(function (p) {
    p.items.forEach(function (it) {
      var e = S.exercises[it.ex]; if (!e) return; var n = (it.setsMin + it.setsMax) / 2 * f;
      e.primary.forEach(function (m) { out[m] = (out[m] || 0) + n; });
      e.secondary.forEach(function (m) { out[m] = (out[m] || 0) + n / 2; });
    });
  });
  return out;
}
function vVolume() {
  var v = plannedPerMuscle(), inRange = 0, low = [];
  Object.keys(MUSCLES).forEach(function (m) { var t = MUSCLES[m]; if (v[m] >= t[0] - 0.01 && v[m] <= t[2] + 0.01) inRange++; else if (v[m] < t[0]) low.push(m); });
  var h = '<main class="screen"><div class="top">' + backBtn('#stats') + '<h1 class="grow">Muscle volume</h1></div>';
  h += '<p class="small muted">Planned sets per week from your plans × ' + S.settings.perWeek + ' workouts a week. Target 10–20 (aim 12), less for traps, lower back and abs. Main muscle 1 set, helpers ½.</p>';
  h += '<div class="card row"><b class="grow">' + inRange + ' of ' + Object.keys(MUSCLES).length + ' muscles in range</b></div>';
  var w = [], b = '';
  if (low.length) {
    low.slice(0, 4).forEach(function (m) {
      var inPlans = {}; S.plans.forEach(function (p) { p.items.forEach(function (it) { inPlans[it.ex] = 1; }); });
      var cand = Object.keys(S.exercises).filter(function (id) { return S.exercises[id].primary.indexOf(m) >= 0 && !inPlans[id]; })[0];
      var target = bestPlanFor(m);
      b += '<div class="card stack" style="gap:4px"><b>' + esc(m) + ': ' + kg(Math.round(v[m] * 10) / 10) + ' of ' + MUSCLES[m][1] + ' sets a week</b>' +
        (cand ? '<span class="small muted">Add ' + esc(exName(cand)) + ' to Plan ' + esc(target.id) + ' (' + esc(target.name) + ').</span><button class="btn2 sm" style="align-self:flex-start" data-act="addSugg" data-ex="' + cand + '" data-plan="' + esc(target.id) + '">Add to Plan ' + esc(target.id) + '</button>'
          : '<span class="small muted">Add sets to exercises that train it under Plans.</span>') + '</div>';
    });
    w.push(['sugg', pane('volume:sugg', L('Suggestions', 'Sugestões'), b)]);
  }
  ['lower', 'upper'].forEach(function (g, gi) {
    b = '';
    Object.keys(MUSCLES).filter(function (m) { return (LOWER.indexOf(m) >= 0) === (gi === 0); }).forEach(function (m) {
      var t = MUSCLES[m], val = v[m], pc = function (x) { return Math.min(100, x / 24 * 100); };
      var col = val < t[0] ? 'var(--warn)' : val > t[2] ? 'var(--muted)' : 'var(--good)';
      b += '<div class="card" style="padding:8px 12px;box-shadow:none" role="img" aria-label="' + esc(m + ': ' + kg(Math.round(val * 10) / 10) + ' sets a week, target ' + t[0] + '–' + t[2]) + '"><div class="row"><b class="grow small">' + esc(m) + '</b><span class="num small">' + kg(Math.round(val * 10) / 10) + ' sets</span></div><div class="vbar" style="margin-top:4px"><span class="band" style="left:' + pc(t[0]) + '%;width:' + (pc(t[2]) - pc(t[0])) + '%"></span><span class="fill" style="width:' + pc(val) + '%;background:' + col + '"></span><span class="tick" style="left:' + pc(t[1]) + '%"></span></div></div>';
    });
    w.push([g, pane('volume:' + g, gi ? L('Upper body', 'Parte superior') : L('Lower body', 'Parte inferior'), b)]);
  });
  return h + winList('volume', w) + '</main>' + nav('stats');
}
function bestPlanFor(m) {
  var best = S.plans[0], score = -1;
  S.plans.forEach(function (p) {
    var sc = p.items.filter(function (it) { var e = S.exercises[it.ex]; return e && (e.primary.indexOf(m) >= 0 || e.secondary.indexOf(m) >= 0 || (LOWER.indexOf(m) >= 0) === (LOWER.indexOf(e.primary[0]) >= 0)); }).length - p.items.length * 0.1;
    if (sc > score) { score = sc; best = p; }
  });
  return best;
}
function addToPlan(p, exId, setsMin, setsMax, repLo, repHi, kgv) {
  var e = S.exercises[exId];
  p.items.push({ ex: exId, setsMin: setsMin || 2, setsMax: setsMax || 3, repLo: repLo || e.repLo, repHi: repHi || e.repHi, kg: kgv != null ? kgv : e.startKg, tag: 'new' });
}

/* ---------- PLANS ---------- */
function vPlans() {
  var i = Math.min(ui.planTab, S.plans.length - 1), p = S.plans[i];
  var h = '<main class="screen"><div class="top"><h1 class="grow">Plans</h1><button class="btn2 sm" data-act="importOpen">Paste a plan</button><a class="btn2 icon" href="#settings" aria-label="Settings">' + IC.gear + '</a></div>' + bmPlansHero(p, i);
  h += '<div class="tabs" role="tablist">' + S.plans.map(function (q, k) { return '<button class="btn2 sm ' + (k === i ? 'on' : '') + '" role="tab" aria-selected="' + (k === i) + '" data-act="planTab" data-i="' + k + '">' + esc(q.id + ' · ' + q.name) + (k === S.next ? ' ★' : '') + '</button>'; }).join('') + '<button class="btn2 sm" data-act="addPlan">+ plan</button></div>';
  if (!p) return h + '</main>' + nav('plans');
  h += pane('plans:details', L('Plan ', 'Plano ') + p.id, '<label class="field">Plan name<input class="input" data-in="planName" value="' + esc(p.name) + '"></label>' +
    '<p class="small muted">Rotation: ' + S.plans.map(function (q) { return q.id; }).join(' → ') + ' → repeat. ★ = next up.' + (i !== S.next ? ' <button class="link small" data-act="makeNext" data-i="' + i + '">Make Plan ' + esc(p.id) + ' next</button>' : '') + '</p>' +
    (S.plans.length > 1 ? '<button class="link small" style="color:var(--bad);align-self:flex-start" data-act="delPlan" data-i="' + i + '">Delete Plan ' + esc(p.id) + '</button>' : ''), { fixed: true });
  // One window per exercise. Dragging them changes the plan's order.
  h += winList('plans', p.items.map(function (it, k) {
    return [it.ex, pane('plans:' + it.ex, exName(it.ex), function () {
      return '<div class="grid4">' + [['setsMin', 'Sets min'], ['setsMax', 'Sets max'], ['repLo', 'Reps low'], ['repHi', 'Reps high']].map(function (f) {
        return '<label class="field small" style="font-size:11px">' + f[1] + '<input class="mini" type="number" inputmode="numeric" data-in="item" data-k="' + k + '" data-f="' + f[0] + '" value="' + it[f[0]] + '"></label>';
      }).join('') + '</div><label class="row small" style="font-weight:700;gap:8px"><input type="checkbox" data-in="itemMyo" data-k="' + k + '"' + (it.myo ? ' checked' : '') + '> Myo-reps (activation set + ' + MYO_MINIS + ' mini-sets)</label>' +
        '<div class="row nowrap" style="align-items:flex-end"><label class="field grow" style="font-size:11px">Next weight (kg)<input class="mini" style="text-align:left;padding:0 10px" type="number" inputmode="decimal" step="any" data-in="item" data-k="' + k + '" data-f="kg" value="' + kg(it.kg) + '"></label><button class="btn2 sm" style="min-height:40px" data-act="rmItem" data-k="' + k + '" aria-label="Remove ' + esc(exName(it.ex)) + '">' + L('Remove', 'Remover') + '</button></div>';
    }, winRolled('plans:' + it.ex) ? { side: it.setsMin + '×' + it.repLo + '–' + it.repHi } : {})];
  }));
  return h + addPanel(p) + '</main>' + nav('plans');
}

/* Add exercise: closed by default. Opens to muscle groups, each group opens to its exercises. */
function exMatches(id, q) { var e = S.exercises[id]; return (e.name + ' ' + exName(id) + ' ' + e.primary.concat(e.secondary).map(function (m) { return m + ' ' + (lang() === 'pt' ? trText(m) : ''); }).join(' ')).toLowerCase().indexOf(q.trim().toLowerCase()) >= 0; }
function exSorted() { return Object.keys(S.exercises).sort(function (a, b) { return exName(a).localeCompare(exName(b)); }); }
function addPanel(p) {
  if (!ui.addOpen) return '<button class="btn2" data-act="addToggle" aria-expanded="false">+ Add exercise</button>';
  var all = exSorted(), row = function (id) {
    return '<li class="row" style="min-height:48px"><span class="grow">' + esc(exName(id)) + '</span>' + (itemOf(p, id) ? '<span class="chip up">✓ In plan</span>' : '<button class="btn2 sm" data-act="addItem" data-ex="' + esc(id) + '" aria-label="Add ' + esc(exName(id)) + '">Add</button>') + '</li>';
  };
  var h = '<input class="input" type="search" placeholder="Search exercise or muscle…" aria-label="Search exercises" data-in="addQ" value="' + esc(ui.addQ) + '">';
  if (ui.addQ.trim()) {
    var hits = all.filter(function (id) { return exMatches(id, ui.addQ); });
    h += hits.length ? '<ul class="list" style="gap:0">' + hits.map(row).join('') + '</ul>' : '<p class="small muted">No exercise found.</p>';
  } else Object.keys(MUSCLES).forEach(function (m) {
    var ids = all.filter(function (id) { return S.exercises[id].primary[0] === m; }), on = ui.addM === m;
    if (!ids.length) return;
    h += '<button class="row rowbtn" style="min-height:48px;width:100%" data-act="addMuscle" data-v="' + esc(m) + '" aria-expanded="' + on + '"><b class="grow">' + esc(m) + '</b><span class="small muted num">' + ids.length + '</span><b aria-hidden="true">' + (on ? '▴' : '▾') + '</b></button>';
    if (on) h += '<ul class="list" style="gap:0;padding-left:14px">' + ids.map(row).join('') + '</ul>';
  });
  return pane('plans:add', L('Add exercise', 'Adicionar exercício'), h + '<a class="link small" style="padding:10px 0" href="#ex/new">Create a new exercise</a>', { fixed: true, once: true, extra: '<button class="btn2 sm" data-act="addToggle" aria-expanded="true">Close list</button>' });
}

/* ---------- EXERCISE DATABASE: opened from Settings ---------- */
function vLibrary() {
  var ids = exSorted().filter(function (id) { return exMatches(id, ui.libQ); });
  var h = '<main class="screen nonav"><div class="top">' + backBtn('#settings', 'Back to Settings') + '<h1 class="grow">Exercise database</h1><a class="btn2" href="#ex/new">+ New</a></div>';
  h += '<input class="input" type="search" placeholder="Search exercise or muscle…" aria-label="Search exercises" data-in="libQ" value="' + esc(ui.libQ) + '">';
  var rows = function (list) {
    return '<ul class="list">' + list.map(function (id) {
      var e = S.exercises[id];
      return '<li><a class="card exrow" style="color:inherit;text-decoration:none" href="#ex/' + esc(id) + '"><span class="av">' + esc(exName(id).charAt(0)) + '</span><span class="grow stack" style="gap:0"><b>' + esc(e.name) + '</b><span class="small muted">' + esc(e.primary.join(', ') + (e.secondary.length ? ' · ' + e.secondary.join(', ') : '')) + '</span></span><b aria-hidden="true">›</b></a></li>';
    }).join('') + '</ul>';
  };
  if (ui.libQ.trim()) return h + pane('library:found', L('Results', 'Resultados'), ids.length ? rows(ids) : '<p class="small muted">No exercise found.</p>', { fixed: true, once: true, side: String(ids.length) }) + '</main>';
  var w = [];
  Object.keys(MUSCLES).forEach(function (m) {
    var mine = ids.filter(function (id) { return S.exercises[id].primary[0] === m; }), key = m.toLowerCase().replace(/[^a-z]+/g, '_');
    if (mine.length) w.push([key, pane('library:' + key, lang() === 'pt' ? trText(m) : m, function () { return rows(mine); }, { shut: true, side: String(mine.length) })]);
  });
  return h + winList('library', w) + '</main>';
}
/* Read-only page for the workout screen: how to do it and the last sessions. */
function vHowTo(id) {
  var e = S.exercises[id]; if (!e) { location.hash = '#today'; return ''; }
  return '<main class="screen nonav"><div class="top">' + backBtn(S.draft ? '#workout' : '#today') + '<h1 class="grow">' + esc(e.name) + '</h1></div>' + bmHero('body', esc(ironMuscles(e.primary)), e.secondary.length ? L('Helped by ', 'Com ajuda de ') + esc(ironMuscles(e.secondary)) : '') + winList('exercise', [
    ['howto', pane('exercise:howto', L('How to', 'Como fazer'), '<p>' + esc(e.tip || 'No notes yet. Add them in Settings › Exercise database.') + '</p><p class="small muted">' + esc(e.primary.concat(e.secondary).join(', ')) + '</p>')],
    ['sessions', lastSessions(id)]
  ]) + '</main>';
}
function lastSessions(id) {
  var hist = []; for (var k = 0; k < 5; k++) { var le = lastEntry(id, k); if (le) hist.push(le); }
  return pane('exercise:sessions', L('Last sessions', 'Últimas sessões'), hist.length ? hist.map(function (x) { return '<div class="card small num" style="padding:8px 12px;box-shadow:none">' + esc(x.sets.map(function (s) { return kg(s.kg) + '×' + s.reps; }).join('  ')) + '</div>'; }).join('') : '<p class="small muted">Not trained yet.</p>');
}
function vExercise(id) {
  var isNew = id === 'new', e = isNew ? { name: '', primary: ['Chest'], secondary: [], kind: 'compound', repLo: 8, repHi: 12, startKg: 20, step: 2.5, tip: '', custom: true, equip: 'barbell' } : S.exercises[id];
  if (!e) { location.hash = '#library'; return ''; }
  var h = '<main class="screen nonav"><div class="top">' + backBtn(ui.exBack || '#library') + '<h1 class="grow">' + esc(isNew ? 'New exercise' : e.name) + '</h1></div>';
  var b = '<form class="stack" data-form="ex" data-id="' + esc(id) + '">';
  b += '<label class="field">Name<input class="input" name="name" required value="' + esc(e.name) + '"></label>';
  b += '<label class="field">Main muscle<select class="input" name="primary">' + Object.keys(MUSCLES).map(function (m) { return '<option value="' + esc(m) + '"' + (e.primary[0] === m ? ' selected' : '') + '>' + esc(m) + '</option>'; }).join('') + '</select></label>';
  b += '<fieldset style="border:0;padding:0;margin:0"><legend class="small" style="font-weight:800;margin-bottom:6px">Helper muscles (½ set)</legend><div class="row wrap">' + Object.keys(MUSCLES).map(function (m) { return '<label class="chip" style="gap:4px;font-weight:700"><input type="checkbox" name="sec" value="' + esc(m) + '"' + (e.secondary.indexOf(m) >= 0 ? ' checked' : '') + '>' + esc(m) + '</label>'; }).join('') + '</div></fieldset>';
  b += '<label class="field">Equipment<select class="input" name="equip">' + Object.keys(EQUIP).map(function (k) { return '<option value="' + k + '"' + (e.equip === k ? ' selected' : '') + '>' + esc(EQUIP[k][0]) + '</option>'; }).join('') + '</select></label>';
  b += '<label class="field">Type<select class="input" name="kind"><option value="compound"' + (e.kind === 'compound' ? ' selected' : '') + '>Compound (longer rest)</option><option value="iso"' + (e.kind === 'iso' ? ' selected' : '') + '>Isolation</option></select></label><label class="field">Weight step (kg)<input class="input" name="step" type="number" step="any" inputmode="decimal" value="' + kg(e.step) + '"></label>';
  b += '<div class="grid2"><label class="field">Reps low<input class="input" name="repLo" type="number" inputmode="numeric" value="' + e.repLo + '"></label><label class="field">Reps high<input class="input" name="repHi" type="number" inputmode="numeric" value="' + e.repHi + '"></label></div>';
  b += '<label class="field">How-to notes<textarea class="input" name="tip" rows="3">' + esc(e.tip) + '</textarea></label>';
  b += '<button class="btn" type="submit">' + (isNew ? 'ADD EXERCISE' : 'SAVE') + '</button></form>';
  if (isNew) return h + pane('exercise:new', L('Details', 'Detalhes'), b, { fixed: true, once: true }) + '</main>';
  var used = S.plans.some(function (p) { return itemOf(p, id); }), w = [];
  b += used ? '<p class="small muted">In a plan, so it can\'t be deleted. Remove it from your plans first.</p>' : '<button class="link small" style="color:var(--bad);align-self:flex-start" data-act="delEx" data-ex="' + esc(id) + '">Delete exercise</button>';
  if (e.tip) w.push(['howto', pane('exercise:howto', L('How to', 'Como fazer'), '<p>' + esc(e.tip) + '</p>')]);
  w.push(['details', pane('exercise:details', L('Details', 'Detalhes'), b)], ['sessions', lastSessions(id)]);
  return h + winList('exercise', w) + '</main>';
}

/* ---------- SETTINGS ---------- */
function vSettings() {
  var st = S.settings;
  var h = '<main class="screen nonav"><div class="top">' + backBtn('#today') + '<h1 class="grow">Settings</h1></div>';
  var w = [], cur, b;
  cur = 'lang'; b = '<div class="row" role="radiogroup" aria-label="Language">' + LANGS.map(function (l) {
    var on = lang() === l[0];
    return '<button class="btn2 grow ' + (on ? 'on' : '') + '" role="radio" aria-checked="' + on + '" data-act="setLang" data-v="' + l[0] + '" lang="' + l[0] + '">' + l[1] + '</button>';
  }).join('') + '</div><p class="small muted">The coach also answers in this language.</p>'; w.push([cur, b]);
  cur = 'look'; b = '<div class="skins" role="radiogroup" aria-label="Skin">' + SKINS.map(function (k) {
    return '<button class="skin ' + (st.skin === k[0] ? 'on' : '') + '" role="radio" aria-checked="' + (st.skin === k[0]) + '" data-act="skin" data-v="' + k[0] + '"><span class="sw" style="background:' + k[3] + '"></span><b class="small">' + esc(k[1]) + '</b><span class="small muted" style="font-size:11px">' + esc(k[2]) + '</span></button>';
  }).join('') + '</div>';
  if (st.skin === 'gold') b += goldPicker();
  if (st.skin === 'haiku') b += hkPicker();
  b += '<button class="btn2" data-act="winArrange">' + L('Arrange windows', 'Organizar janelas') + '</button>';
  b += '<div class="row"><span class="grow"><b>Animations</b><br><span class="small muted">Pops, the 3D model spin and other motion.</span></span><button class="btn2 ' + (st.motion ? 'on' : '') + '" role="switch" aria-checked="' + st.motion + '" data-act="motion">' + (st.motion ? 'ON' : 'OFF') + '</button></div>' +
    (st.skin === 'kinetic' || st.skin === 'bumper' ? '<div class="row"><span class="grow"><b>' + (st.skin === 'bumper' ? L('3D stage', 'Palco 3D') : '3D muscle model') + '</b><br><span class="small muted">Turn off for the smoothest scrolling on slower phones.<br>Model: “Male Body Muscular System – Anatomy Study” by Ruslan Gadzhiev, CC BY 4.0.</span></span><button class="btn2 ' + (st.atlas !== false ? 'on' : '') + '" role="switch" aria-checked="' + (st.atlas !== false) + '" data-act="atlasToggle">' + (st.atlas !== false ? 'ON' : 'OFF') + '</button></div>' : '') + (st.skin === 'kinetic' || st.skin === 'bumper' ? '<div class="row"><span class="grow"><b>OLED black</b><br><span class="small muted">Pure black for OLED screens. Also on the moon button on Today.</span></span><button class="btn2 ' + (st.oled ? 'on' : '') + '" role="switch" aria-checked="' + !!st.oled + '" data-act="oled">' + (st.oled ? 'ON' : 'OFF') + '</button></div>' : ''); w.push([cur, b]);
  cur = 'training'; b = '';
  b += stepper('Workouts per week', 'perWeek', st.perWeek, '');
  b += stepper('Rest, big lifts', 'restCompound', st.restCompound, 's');
  b += stepper('Rest, small lifts', 'restIso', st.restIso, 's'); w.push([cur, b]);
  cur = 'exercises'; b = '<p class="small muted">Edit names, muscles, equipment and how-to notes, or create and delete exercises.</p><a class="btn2" href="#library">Edit exercise database</a>'; w.push([cur, b]);
  var pv = aiProvider(), P = PROVIDERS[pv], key = aiKey(pv), lst = (aiCfg().lists[pv] || {}).list;
  cur = 'ai'; b = '<p class="small">Pick any provider and model. Paste that provider\'s API key; the app handles its address and request format. Everything else works without a key.</p>';
  b += '<div class="grid2"><button class="pickbtn" data-act="pickProvider" aria-label="Provider: ' + esc(P.name) + '. Tap to change"><span class="kicker">PROVIDER</span><b>' + esc(P.name) + '</b><span aria-hidden="true">▾</span></button>' +
    '<button class="pickbtn" data-act="pickModel" aria-label="Model: ' + esc(aiModel(pv) || 'none') + '. Tap to change"' + (key || pv === 'openrouter' ? '' : ' disabled') + '><span class="kicker">MODEL</span><b class="num">' + esc(aiModel(pv) || '—') + '</b><span aria-hidden="true">▾</span></button></div>';
  if (key) b += '<div class="status">Key saved (…' + esc(key.slice(-4)) + ')' + (lst ? ' · ' + lst.length + ' models' : '') + '</div>';
  b += '<label class="field">' + (key ? 'Replace ' : '') + esc(P.name) + ' API key<input class="input" id="keyIn" type="password" autocomplete="off" placeholder="' + esc(P.hint || 'paste key') + '"></label>';
  b += '<p class="small muted">Get a key: ' + esc(P.keyUrl) + '</p>';
  b += ui.keyTest && ui.keyTest.busy ? aiBusy('testCancel') : '<div class="row"><button class="btn2 grow" data-act="saveKey">Save</button><button class="btn2 grow" data-act="testKey">Test connection</button></div>';
  if (ui.keyTest && !ui.keyTest.busy) b += '<div class="status" role="status" style="' + (ui.keyTest.ok ? '' : 'background:var(--warn);color:var(--ink)') + '">' + (ui.keyTest.ok ? '✓ ' : '✕ ') + esc(ui.keyTest.msg) + '</div>';
  b += '<p class="small muted">When you ask the coach, your plans, recent sessions, notes and this week\'s sets go to ' + esc(P.name) + ' with your key. Nothing is sent otherwise.</p>';
  b += (key ? '<button class="link small" style="align-self:flex-start" data-act="rmKey">Remove ' + esc(P.name) + ' key</button>' : ''); w.push([cur, b]);
  cur = 'backup'; b = '<p class="small muted">Your data lives only on this phone. Copy a backup before uninstalling or switching phones. API keys are left out, so you will need to add them again.</p><div class="row"><button class="btn2 grow" data-act="export">Show backup</button><button class="btn2 grow" data-act="import">Restore</button></div>';
  if (ui.exportText) b += '<textarea class="input" id="exportBox" aria-label="Backup data" readonly>' + esc(ui.exportText) + '</textarea><button class="btn2" data-act="copyExport">Copy</button>';
  b += '<button class="link small" style="color:var(--bad);align-self:flex-start" data-act="reset">Erase everything</button>'; w.push([cur, b]);
  var names = { lang: L('Language', 'Idioma'), look: L('Look', 'Aspeto'), training: L('Training', 'Treino'), exercises: L('Exercise database', 'Base de dados de exercícios'), ai: L('AI coach', 'Treinador IA'), backup: L('Backup', 'Cópia de segurança') };
  return h + winList('settings', w.map(function (x) { return [x[0], pane('settings:' + x[0], names[x[0]], x[1])]; })) + '</main>';
}
function stepper(label, key, val, unit) {
  return '<div class="row"><b class="grow">' + esc(label) + '</b><button class="btn2 icon" data-act="step" data-k="' + key + '" data-d="-1" aria-label="Less">−</button><b class="num" style="min-width:52px;text-align:center">' + val + unit + '</b><button class="btn2 icon" data-act="step" data-k="' + key + '" data-d="1" aria-label="More">+</button></div>';
}

/* ---------- SHEETS: deload, coach, confirm ---------- */
function vSheet() {
  var sh = ui.sheet; if (!sh) return '';
  var h = '<div class="veil" data-act="veil"><div class="sheet" role="dialog" aria-modal="true" data-stop="1">';
  if (sh.type === 'deload') {
    var it = itemOf(curPlan(), sh.ex) || { repLo: 0, repHi: 0 };
    h += '<h2>' + esc(T('deloadTitle', { ex: exName(sh.ex) })) + '</h2>';
    h += '<p class="card flat">' + esc(T('deloadBody', { ex: exName(sh.ex), lo: it.repLo, hi: it.repHi, kg: kg(sh.used) })) + '</p><h3>' + esc(T('deloadQ')) + '</h3>';
    [[T('deloadA', { kg: kg(sh.lighter) }), T('deloadAsub')], [T('deloadB', { kg: kg(sh.used) }), T('deloadBsub')]].forEach(function (o, i) {
      h += '<button class="opt ' + (sh.pick === i ? 'on' : '') + '" role="radio" aria-checked="' + (sh.pick === i) + '" data-act="deloadPick" data-i="' + i + '"><span class="box">' + (sh.pick === i ? '✓' : '') + '</span><span class="grow stack" style="gap:0"><b>' + esc(o[0]) + '</b><span class="small muted">' + esc(o[1]) + '</span></span>' + (i === 0 ? '<span class="chip hot">COACH PICK</span>' : '') + '</button>';
    });
    h += '<button class="btn" data-act="deloadOk">' + esc(T('send')) + '</button>';
  } else if (sh.type === 'coach') {
    h += coachSheet();
  } else if (sh.type === 'pick') {
    h += '<div class="row"><h2 class="grow">' + esc(sh.title) + '</h2>' + (sh.refresh ? '<button class="btn2 sm" data-act="pickRefresh">Refresh list</button>' : '') + '</div>';
    h += '<div class="wheels"><div class="wcol" style="width:100%"><div class="wwrap"><div class="wheel" id="w_pick" data-wheel="pick" role="listbox" aria-label="' + esc(sh.title) + '" tabindex="0"><div class="wpad"></div>' +
      sh.list.map(function (o, i) { return '<div class="wi pk' + (i === sh.idx ? ' sel' : '') + '" role="option" aria-selected="' + (i === sh.idx) + '" data-act="wheelPick" data-w="pick" data-i="' + i + '">' + esc(o[1]) + '</div>'; }).join('') +
      '<div class="wpad"></div></div></div></div></div>';
    h += '<div class="row"><button class="btn2 grow" style="min-height:52px" data-act="close">Cancel</button><button class="btn" style="flex:1.5" data-act="pickDone">Use this</button></div>';
  } else if (sh.type === 'exopts') {
    h += exOptsSheet(sh);
  } else if (sh.type === 'wheel') {
    var de = S.draft.ex[S.draft.active], st = de.sets[sh.i], lbl = st.kind === 'act' ? 'Activation set' : st.kind === 'mini' ? 'Mini-set ' + sh.i : 'Set ' + (sh.i + 1);
    h += '<div class="row"><h2 class="grow">' + esc(lbl) + ' · ' + esc(exName(S.draft.active)) + '</h2></div><div class="wheels">' +
      wheelCol('kg', 'KG', sh.kgList, sh.kgIdx) + wheelCol('reps', 'REPS', sh.repList, sh.repIdx) + '</div>' +
      '<div class="row"><button class="btn2 grow" style="min-height:52px" data-act="wheelDone">Done</button><button class="btn" style="flex:1.5" data-act="wheelTick">Tick set ✓</button></div>';
  } else if (sh.type === 'arrange') {
    h += winArrangeSheet();
  } else if (sh.type === 'confirm') {
    h += '<h2>' + esc(sh.title) + '</h2><p>' + esc(sh.body) + '</p><div class="row"><button class="btn2 grow" data-act="close">Cancel</button><button class="btn2 grow on" data-act="confirmOk">' + esc(sh.ok) + '</button></div>';
  } else if (sh.type === 'import') {
    h += '<h2>Restore a backup</h2><p class="small muted">Paste the backup text. This replaces everything on this phone.</p><textarea class="input" id="importBox" aria-label="Backup text"></textarea><div class="row"><button class="btn2 grow" data-act="close">Cancel</button><button class="btn2 grow on" data-act="importOk">Restore</button></div>';
  }
  return h + '</div></div>';
}

function exOptsSheet(sh) {
  var p = sh.plan ? S.plans.filter(function (q) { return q.id === sh.plan; })[0] : curPlan(), it = p && itemOf(p, sh.ex), e = S.exercises[sh.ex];
  if (!it || !e) return '<p>Not in this plan any more.</p><button class="btn2" data-act="close">Close</button>';
  var de = S.draft && S.draft.plan === p.id && S.draft.ex[sh.ex], started = de && de.sets.some(function (x) { return x.done; });
  var st = function (label, key, val, unit, dec) { return '<div class="row"><b class="grow small">' + label + '</b><button class="btn2 icon" data-act="optStep" data-k="' + key + '" data-d="-1" aria-label="' + label + ' down">−</button><b class="num" style="min-width:64px;text-align:center">' + val + unit + '</b><button class="btn2 icon" data-act="optStep" data-k="' + key + '" data-d="1" aria-label="' + label + ' up">+</button></div>'; };
  var h = '<div class="row"><div class="grow"><span class="kicker">PLAN ' + esc(p.id) + ' · ' + esc(p.name.toUpperCase()) + '</span><h2>' + esc(e.name) + '</h2></div><button class="btn2 sm" data-act="close">Done</button></div>';
  h += '<span class="kicker">EQUIPMENT</span><div class="row wrap" role="radiogroup" aria-label="Equipment">' + Object.keys(EQUIP).map(function (k) { var on = e.equip === k; return '<button class="btn2 sm ' + (on ? 'on' : '') + '" role="radio" aria-checked="' + on + '" data-act="optEquip" data-v="' + k + '">' + esc(EQUIP[k][0]) + '</button>'; }).join('') + '</div>';
  h += st('Weight step', 'step', kg(e.step), ' kg') + '<p class="small muted" style="margin-top:-4px">' + esc((EQUIP[e.equip] || EQUIP.machine)[2]) + '. Used by − / +, the wheel and progression.</p>';
  h += '<div class="row"><span class="grow"><b>Myo-reps</b><br><span class="small muted">Activation set + up to ' + MYO_MINIS + ' mini-sets, ' + MYO_REST + ' s rest.</span></span><button class="myo ' + (it.myo ? 'on' : '') + '" role="switch" aria-checked="' + !!it.myo + '" data-act="optMyo"><span class="myok">' + (it.myo ? 'ON' : 'OFF') + '</span>Myo</button></div>';
  h += st('Sets (min)', 'setsMin', it.setsMin, '') + st('Sets (max)', 'setsMax', it.setsMax, '') + st('Reps (low)', 'repLo', it.repLo, '') + st('Reps (high)', 'repHi', it.repHi, '');
  h += st('Next weight', 'kg', kg(it.kg), ' kg') + st('Rest', 'rest', restFor(it, e), ' s' + (it.rest ? '' : ' (auto)'));
  h += '<div class="row"><label class="grow"><span class="hidden">Swap for</span><select class="input" id="swapSel" aria-label="Swap for another exercise"' + (started ? ' disabled' : '') + '>' + Object.keys(S.exercises).filter(function (id) { return id !== sh.ex && !itemOf(p, id); }).sort(function (a, b) { return exName(a).localeCompare(exName(b)); }).map(function (id) { return '<option value="' + esc(id) + '">' + esc(exName(id)) + '</option>'; }).join('') + '</select></label><button class="btn2" data-act="optSwap"' + (started ? ' disabled' : '') + '>Swap</button></div>';
  if (started) h += '<p class="small muted">Swap is off because you already logged sets for it today.</p>';
  h += '<p class="small muted">Changes save to Plan ' + esc(p.id) + ' right away' + (de ? ' and update today\'s workout' : '') + '.</p>';
  h += '<button class="link small" style="color:var(--bad);align-self:flex-start" data-act="optRemove">Remove from Plan ' + esc(p.id) + '</button>';
  return h;
}
/* Keeps today's workout in step with a plan change to one exercise. */
function syncDraft(it) {
  var d = S.draft; if (!d || !d.ex[it.ex]) return;
  var de = d.ex[it.ex]; if (de.saved) return;
  de.myo = !!it.myo; buildSets(it, de);
}
function wheelCol(key, label, list, idx) {
  return '<div class="wcol"><span class="kicker">' + label + '</span><div class="wwrap"><div class="wheel" id="w_' + key + '" data-wheel="' + key + '" role="listbox" aria-label="' + label + '" tabindex="0"><div class="wpad"></div>' +
    list.map(function (v, i) { return '<div class="wi' + (i === idx ? ' sel' : '') + '" role="option" aria-selected="' + (i === idx) + '" data-act="wheelPick" data-w="' + key + '" data-i="' + i + '">' + esc(key === 'kg' ? kg(v) : v) + '</div>'; }).join('') +
    '<div class="wpad"></div></div></div></div>';
}
function openWheel(i) {
  var de = S.draft.ex[S.draft.active], s = de.sets[i], e = S.exercises[S.draft.active] || { step: 2.5 }, st = e.step || 2.5;
  var cur = Number(s.kg) || 0, top = Math.max(100, cur * 2, (e.startKg || 0) * 2), kgList = [];
  for (var v = 0; v <= top + 1e-9; v = Math.round((v + st) * 100) / 100) kgList.push(v);
  if (kgList.indexOf(cur) < 0) { kgList.push(cur); kgList.sort(function (a, b) { return a - b; }); }
  var repList = []; for (var r = 1; r <= 50; r++) repList.push(r);
  var rv = Math.max(1, Math.min(50, Number(s.reps) || 1));
  ui.sheet = { type: 'wheel', i: i, kgList: kgList, repList: repList, kgIdx: kgList.indexOf(cur), repIdx: rv - 1 };
  render();
}
function openPick(title, list, idx, then, refresh) { ui.sheet = { type: 'pick', title: title, list: list, idx: Math.max(0, idx), then: then, refresh: !!refresh }; render(); }
function placeWheels() {
  var sh = ui.sheet; if (sh && sh.type === 'pick') { var pe = document.getElementById('w_pick'); if (pe) pe.scrollTop = sh.idx * 44; return; }
  if (!sh || sh.type !== 'wheel') return;
  [['kg', sh.kgIdx], ['reps', sh.repIdx]].forEach(function (w) { var el = document.getElementById('w_' + w[0]); if (el) el.scrollTop = w[1] * 44; });
}
function wheelScrolled(el) {
  var sh = ui.sheet;
  if (sh && sh.type === 'pick') {
    var pi = Math.max(0, Math.min(sh.list.length - 1, Math.round(el.scrollTop / 44)));
    if (pi === sh.idx) return; sh.idx = pi;
    var its = el.querySelectorAll('.wi'); for (var q = 0; q < its.length; q++) { its[q].classList.toggle('sel', q === pi); its[q].setAttribute('aria-selected', q === pi); }
    try { if (window.NativeHttp && window.NativeHttp.vibrate) window.NativeHttp.vibrate(6); } catch (e) {}
    return;
  }
  if (!sh || sh.type !== 'wheel') return;
  var key = el.getAttribute('data-wheel'), list = key === 'kg' ? sh.kgList : sh.repList;
  var idx = Math.max(0, Math.min(list.length - 1, Math.round(el.scrollTop / 44)));
  var prop = key === 'kg' ? 'kgIdx' : 'repIdx';
  if (sh[prop] === idx) return;
  sh[prop] = idx;
  var items = el.querySelectorAll('.wi');
  for (var k = 0; k < items.length; k++) { var on = k === idx; items[k].classList.toggle('sel', on); items[k].setAttribute('aria-selected', on); }
  var set = S.draft.ex[S.draft.active].sets[sh.i];
  if (key === 'kg') set.kg = list[idx]; else set.reps = list[idx];
  try { if (window.NativeHttp && window.NativeHttp.vibrate) window.NativeHttp.vibrate(6); } catch (e) {}
  clearTimeout(wheelScrolled._t); wheelScrolled._t = setTimeout(save, 300);
}
document.addEventListener('scroll', function (ev) { var t = ev.target; if (t && t.classList && t.classList.contains('wheel')) wheelScrolled(t); }, true);

/* ---------- COACH (Gemini) ---------- */
function openCoach() {
  ui.coach = ui.coach || { mode: S.draft ? 'today' : 'next', q: 0, text: '', loading: false, reply: null, err: '', applied: {} };
  if (!S.draft && ui.coach.mode === 'today') ui.coach.mode = 'next';
  ui.sheet = { type: 'coach' }; render();
}
function coachSheet() {
  var c = ui.coach, modes = COACH_MODES, m = modes.filter(function (x) { return x[0] === c.mode; })[0];
  var h = '<div class="row"><h2 class="grow">' + '' + esc(T('coach')) + '</h2><button class="btn2 sm" data-act="close">Close</button></div>';
  h += '<div class="row wrap" role="radiogroup" aria-label="What to review">' + modes.map(function (x) {
    var dis = x[0] === 'today' && !S.draft;
    return '<button class="btn2 sm ' + (c.mode === x[0] ? 'on' : '') + '" role="radio" aria-checked="' + (c.mode === x[0]) + '" data-act="coachMode" data-v="' + x[0] + '"' + (dis ? ' disabled title="Start a workout first"' : '') + '>' + esc(x[1]) + '</button>';
  }).join('') + '</div>';
  if (c.mode === 'import') return h + importSheet();
  h += '<div class="row wrap">' + m[2].map(function (q, i) { return '<button class="btn2 sm ' + (c.q === i && !c.text ? 'on' : '') + '" aria-pressed="' + (c.q === i && !c.text) + '" data-act="coachQ" data-i="' + i + '">' + esc(q) + '</button>'; }).join('') + '</div>';
  h += '<label class="field">Or ask in your own words<input class="input" id="coachText" placeholder="e.g. my left knee feels off" value="' + esc(c.text) + '"></label>';
  if (c.mode === 'plan') h += '<button class="link small" style="align-self:flex-start" data-act="importOpen">Got a whole program? Paste it and the app sets it all up →</button>';
  if (!aiKey()) {
    h += '<div class="status">The coach needs an AI provider and API key. Pick one in Settings (Gemini has a free tier).</div><a class="btn2" href="#settings" data-act="close">Open Settings</a>';
    return h;
  }
  h += '<p class="small muted">via ' + esc(aiLabel()) + '</p>';
  if (c.loading) h += aiBusy('coachCancel');
  else h += '<button class="btn" data-act="coachAsk">' + esc(T('ask')) + '</button>';
  if (c.err) h += '<div class="status" role="alert">' + esc(c.err) + '</div>';
  if (c.reply) {
    h += '<p style="font-weight:800">' + esc(c.reply.summary || '') + '</p>';
    (c.reply.suggestions || []).forEach(function (s, i) {
      var done = !!c.applied[i], b = COACH_BTN[c.replyMode] || COACH_BTN.next;
      h += '<div class="card stack" style="gap:6px"><b>' + esc(s.label || '') + '</b><span class="small muted">' + esc(s.reason || '') + '</span>' +
        (s.change && s.change.type && s.change.type !== 'none' ? '<button class="btn2 ' + (done ? 'on' : '') + '" data-act="coachApply" data-i="' + i + '"' + (done ? ' disabled' : '') + '>' + esc(done ? b[1] : b[0]) + '</button>' : '') + '</div>';
    });
  }
  return h;
}
function coachContext(mode) {
  // Compact text, not big JSON: shorter question = faster answer.
  var hist = function (id, n) { var a = []; for (var k = 0; k < n; k++) { var le = lastEntry(id, k); if (le) a.push(le.sets.map(function (s) { return kg(s.kg) + 'x' + s.reps; }).join(' ') + (le.note ? ' (' + le.note.slice(0, 60) + ')' : '')); } return a.join(' | ') || 'no history'; };
  var line = function (it) { return it.ex + ' "' + exName(it.ex) + '" ' + it.setsMin + '-' + it.setsMax + ' sets x ' + it.repLo + '-' + it.repHi + ' @' + kg(it.kg) + 'kg' + (it.myo ? ' myo' : ''); };
  var out = [];
  if (mode === 'today' && S.draft) {
    out.push('TODAY (plan ' + S.draft.plan + '):');
    Object.keys(S.draft.ex).forEach(function (id) { var de = S.draft.ex[id]; out.push('- ' + id + ' "' + exName(id) + '" ' + (de.saved ? 'saved' : de.skipped ? 'skipped' : 'to do') + ': ' + de.sets.map(function (x) { return kg(x.kg) + 'x' + x.reps + (x.done ? '✓' : ''); }).join(' ') + ' | last: ' + hist(id, 1)); });
  } else if (mode === 'next') {
    var p = plan(S.next); out.push('NEXT SESSION = plan ' + p.id + ' ' + p.name + ':');
    p.items.forEach(function (it) { out.push('- ' + line(it) + ' | last 3: ' + hist(it.ex, 3)); });
  } else {
    out.push(S.settings.perWeek + ' workouts/week, rotation ' + S.plans.map(function (p) { return p.id; }).join('>') + '.');
    S.plans.forEach(function (p) { out.push('PLAN ' + p.id + ' ' + p.name + ':'); p.items.forEach(function (it) { out.push('- ' + line(it)); }); });
    var v = plannedPerMuscle(); out.push('Planned weekly sets (target): ' + Object.keys(MUSCLES).map(function (m) { return m + ' ' + Math.round(v[m] * 10) / 10 + ' (' + MUSCLES[m][0] + '-' + MUSCLES[m][2] + ')'; }).join(', '));
    out.push('Other exercises available: ' + Object.keys(S.exercises).filter(function (id) { return !S.plans.some(function (p) { return itemOf(p, id); }); }).join(', '));
  }
  return out.join('\n');
}
function coachAsk() {
  var c = ui.coach, m = COACH_MODES.filter(function (x) { return x[0] === c.mode; })[0];
  var question = c.text || m[2][c.q] || '';
  var rules = {
    today: 'Only change TODAY\'s remaining workout (change types: weight, sets, skip). Do not change plans.',
    next: 'Set targets for the NEXT session of specific exercises (change types: weight, sets, reps). Base them on the last sessions.',
    plan: 'Change the PLANS themselves (change types: add, remove, swap, sets, reps). Keep weekly sets per muscle near targets.'
  }[c.mode];
  var prompt = 'You are a friendly, evidence-based strength coach inside a workout logging app. The lifter asks: "' + question + '".\n' +
    'Mode: ' + c.mode + '. ' + rules + '\n' +
    'If they mention pain, keep changes conservative and tell them to stop if it is sharp or does not ease and to get it checked by a professional.\n' +
    'Reply ONLY with JSON in this shape: {"summary": string (max 2 short sentences), "suggestions": [{"label": string (short, e.g. "Seated row: 50 → 45 kg"), "reason": string (one sentence), "change": {"type": "weight"|"sets"|"reps"|"skip"|"add"|"remove"|"swap"|"none", "plan": plan id, "exercise": exercise id from the data, "kg": number, "setsMin": number, "setsMax": number, "repLo": number, "repHi": number, "newExercise": exercise id or a new exercise name}}]}. At most 3 suggestions. Use exercise ids from the data.\n' +
    'Data:\n' + coachContext(c.mode);
  c.loading = true; c.err = ''; c.reply = null; c.applied = {}; c.replyMode = c.mode; render();
  var tok = ++ai.gen;
  aiAsk(prompt, true, function (err, out) {
    if (tok !== ai.gen) return;
    c.loading = false;
    if (err) { c.err = err; render(); return; }
    try { c.reply = JSON.parse(out.replace(/^```(json)?/i, '').replace(/```\s*$/, '').trim()); }
    catch (e) { c.err = 'The coach replied in a format the app couldn\'t read. Try again.'; }
    render();
  });
}

function findEx(ref) {
  if (!ref) return null;
  if (own(S.exercises, ref)) return ref;
  var r = String(ref).toLowerCase();
  return Object.keys(S.exercises).filter(function (id) { return S.exercises[id].name.toLowerCase() === r; })[0] || null;
}
function ensureEx(ref) {
  var id = findEx(ref); if (id) return id;
  if (!ref) return null;
  id = 'x' + uid();
  S.exercises[id] = { name: String(ref).slice(0, 40), primary: ['Chest'], secondary: [], kind: 'iso', repLo: 10, repHi: 15, startKg: 10, step: 2.5, tip: 'Added by the coach. Set its muscles in Settings › Exercise database.', custom: true };
  return id;
}
function coachApply(i) {
  var c = ui.coach, s = c.reply.suggestions[i], ch = cleanChange(s.change), ex = findEx(ch.exercise), ok = true;
  var plans = ch.plan ? S.plans.filter(function (p) { return p.id === ch.plan; }) : S.plans;
  if (!plans.length) plans = S.plans;
  if (c.replyMode === 'today' && S.draft) {
    var de = ex && S.draft.ex[ex];
    if (!de) ok = false;
    else if (ch.type === 'weight' && ch.kg != null) de.sets.forEach(function (st) { if (!st.done) st.kg = Number(ch.kg); });
    else if (ch.type === 'sets' && ch.setsMin) { var n = Number(ch.setsMin); while (de.sets.length < n) de.sets.push({ kg: de.sets[de.sets.length - 1].kg, reps: de.sets[de.sets.length - 1].reps, done: false }); while (de.sets.length > n && !de.sets[de.sets.length - 1].done) de.sets.pop(); }
    else if (ch.type === 'skip' || ch.type === 'remove') { de.skipped = true; if (S.draft.active === ex) { var nx = Object.keys(S.draft.ex).filter(function (k) { return !S.draft.ex[k].saved && !S.draft.ex[k].skipped; })[0]; S.draft.active = nx || null; } }
    else ok = false;
  } else if (ch.type === 'add') {
    var nid = ensureEx(ch.newExercise || ch.exercise), p = plans[0];
    if (nid && p) addToPlan(p, nid, ch.setsMin, ch.setsMax, ch.repLo, ch.repHi, ch.kg); else ok = false;
  } else if (ch.type === 'swap') {
    var sid = ensureEx(ch.newExercise); ok = false;
    plans.forEach(function (p) { p.items.forEach(function (it) { if (it.ex === ex && sid) { it.ex = sid; var e = S.exercises[sid]; it.repLo = ch.repLo || e.repLo; it.repHi = ch.repHi || e.repHi; it.kg = ch.kg != null ? Number(ch.kg) : e.startKg; it.tag = 'coach'; ok = true; } }); });
  } else if (ch.type === 'remove') {
    ok = false; plans.forEach(function (p) { var n = p.items.length; p.items = p.items.filter(function (it) { return it.ex !== ex; }); if (p.items.length < n) ok = true; });
  } else {
    ok = false;
    plans.forEach(function (p) { p.items.forEach(function (it) {
      if (it.ex !== ex) return; ok = true;
      if (ch.type === 'weight' && ch.kg != null) setItem(it, Number(ch.kg), 'coach', it.kg);
      if (ch.type === 'sets' || ch.setsMin) { if (ch.setsMin) it.setsMin = Number(ch.setsMin); if (ch.setsMax) it.setsMax = Math.max(it.setsMin, Number(ch.setsMax)); else it.setsMax = Math.max(it.setsMax, it.setsMin); }
      if (ch.type === 'reps' || ch.repLo) { if (ch.repLo) it.repLo = Number(ch.repLo); if (ch.repHi) it.repHi = Number(ch.repHi); }
      if (ch.kg != null && ch.type !== 'weight') it.kg = Number(ch.kg);
    }); });
  }
  if (!ok) { toast('Couldn\'t apply that one. Change it by hand under Plans.'); return; }
  c.applied[i] = true; save(); render();
}

/* ---------- network: native bridge on Android, fetch in a browser ---------- */
var _http = {}, _httpN = 0;
window.__nativeHttp = function (id, status, text) { var cb = _http[id]; delete _http[id]; if (cb) cb(status, text); };
function httpReq(method, url, headers, body, cb) {
  var id = 'h' + (++_httpN); _http[id] = cb;
  if (window.NativeHttp && window.NativeHttp.request) {
    window.NativeHttp.request(id, method, url, JSON.stringify(headers), body || '');
    return id;
  }
  setTimeout(function () { window.__nativeHttpStage(id, 'sent'); }, 0);
  fetch(url, { method: method, headers: headers, body: method === 'GET' ? undefined : body }).then(function (r) { return r.text().then(function (t) { window.__nativeHttp(id, r.status, t); }); }).catch(function () { window.__nativeHttp(id, 0, ''); });
  return id;
}
window.__nativeHttpStage = function (id, stage) {
  if (id !== ai.id) return;
  ai.stage = stage === 'sent' ? 'Gemini is thinking' : stage === 'answer' ? 'Reading the answer' : ai.stage;
  var el = document.getElementById('aiStage'); if (el) el.textContent = lang() === 'pt' ? trText(ai.stage) : ai.stage;
};
function httpPost(url, headers, body, cb) { httpReq('POST', url, headers, body, cb); }

/* ---------- render + events ---------- */
function decor() {
  if (skin() === 'kinetic' || skin() === 'iron' || skin() === 'gold' || skin() === 'haiku' || skin() === 'bumper') return '';
  if (skin() === 'mates') return '';   // VAPOR-OS: the grid desktop replaces the floating hearts
  if (skin() !== 'mates' || !S.settings.motion) return '';
  var h = '<div class="decor" aria-hidden="true">';
  for (var i = 0; i < 8; i++) h += '<span class="heart" style="left:' + ((i * 13 + 4) % 96) + '%;animation-delay:' + (i * 1.15) + 's;font-size:' + (14 + (i % 3) * 8) + 'px;' + (i % 3 === 1 ? 'color:#fff' : '') + '">♥</span>';
  return h + '</div>';
}
function render() {
  if ((winDrag && (winDrag.on || winDrag.done)) || (hkDrag && hkDrag.on)) return;   // mid-drag: the drop draws the page
  var route = (location.hash || '#today').slice(1).split('/');
  document.body.setAttribute('data-skin', skin());
  document.body.classList.toggle('still', !S.settings.motion);
  if (skin() === 'gold') document.body.setAttribute('data-gold', goldSet()); else document.body.removeAttribute('data-gold');
  if (skin() === 'haiku') document.body.setAttribute('data-haiku', hkSet()); else document.body.removeAttribute('data-haiku');
  document.body.classList.toggle('oled', (skin() === 'kinetic' || skin() === 'bumper') && !!S.settings.oled);
  var v = {
    today: vToday, workout: vWorkout, stats: vStats, volume: vVolume, plans: vPlans, library: vLibrary, settings: vSettings,
    ex: function () { return vExercise(route[1]); }, how: function () { return vHowTo(route[1]); }
  }[route[0]] || vToday;
  var focusId = document.activeElement && document.activeElement.id, focusIn = document.activeElement && document.activeElement.getAttribute('data-in'), focusI = document.activeElement && document.activeElement.getAttribute('data-i');
  var html = decor() + v() + vSheet() + (ui.toast ? '<div class="toast" role="status">' + esc(ui.toast) + '</div>' : '');
  var app = document.getElementById('app');
  // Keep scroll positions inside the open sheet and the plan/muscle rows.
  var oldSheet = app.querySelector('.sheet'), sheetKey = ui.sheet ? ui.sheet.type : '', keep = oldSheet && render._sheet === sheetKey ? oldSheet.scrollTop : 0;
  var tabsAt = render._route === route.join('/') ? [].map.call(app.querySelectorAll('.tabs'), function (t) { return t.scrollLeft; }) : [];
  render._sheet = sheetKey; render._route = route.join('/');
  var deskAt = hkScroll();
  app.innerHTML = html;
  hkUnscroll(deskAt);
  trDom(app);
  document.documentElement.lang = lang();
  if (focusId && document.getElementById(focusId)) { var el = document.getElementById(focusId); el.focus(); if (el.setSelectionRange && (el.type === 'text' || el.tagName === 'TEXTAREA')) el.setSelectionRange(el.value.length, el.value.length); }
  else if (focusIn === 'libQ' || focusIn === 'addQ') { var q = document.querySelector('[data-in="' + focusIn + '"]'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }
  else if (focusIn && focusI != null) { var f = document.querySelector('[data-in="' + focusIn + '"][data-i="' + focusI + '"]'); if (f) f.focus(); }
  placeWheels();
  if (keep) { var ns = app.querySelector('.sheet'); if (ns) ns.scrollTop = keep; }
  if (tabsAt.some(Boolean)) [].forEach.call(app.querySelectorAll('.tabs'), function (t, i) { if (tabsAt[i]) t.scrollLeft = tabsAt[i]; });
  winBind();
  if (skin() === 'kinetic') mountAtlas();
  bumperSync();
}

var ACT = {
  start: startWorkout,
  coach: openCoach,
  close: function () { ui.sheet = null; render(); },
  veil: function (el, ev) { if (ev.target === el && ui.sheet && ui.sheet.type !== 'deload') { ui.sheet = null; render(); } },
  toggleRest: function () { var k = dayKey(), i = S.skips.indexOf(k); if (i >= 0) S.skips.splice(i, 1); else S.skips.push(k); S.skips = S.skips.slice(-60); save(); render(); },
  pickPlan: function (el) { S.next = Number(el.dataset.i); ui.bmEx = ui.bmMus = null; save(); render(); },
  activate: function (el) { ui.once = {}; S.draft.active = el.dataset.ex; save(); render(); },
  tick: function (el) { tick(Number(el.dataset.i)); },
  wheel: function (el) { openWheel(Number(el.dataset.i)); },
  exOpts: function (el) { var p = S.draft ? curPlan() : plan(S.next); ui.sheet = { type: 'exopts', ex: el.dataset.ex, plan: p.id }; render(); },
  myoQuick: function (el) {
    var p = S.draft ? curPlan() : plan(S.next), it = itemOf(p, el.dataset.ex); if (!it) return;
    it.myo = !it.myo; syncDraft(it); save(); render();
  },
  optEquip: function (el) { var e = S.exercises[ui.sheet.ex]; e.equip = el.dataset.v; e.step = EQUIP[e.equip][1]; save(); render(); },
  optMyo: function () { var p = S.plans.filter(function (q) { return q.id === ui.sheet.plan; })[0], it = itemOf(p, ui.sheet.ex); it.myo = !it.myo; syncDraft(it); save(); render(); },
  optStep: function (el) {
    var p = S.plans.filter(function (q) { return q.id === ui.sheet.plan; })[0], it = itemOf(p, ui.sheet.ex), e = S.exercises[ui.sheet.ex], k = el.dataset.k, dd = Number(el.dataset.d);
    if (k === 'step') e.step = Math.max(0.25, Math.round((e.step + dd * 0.25) * 100) / 100);
    else if (k === 'kg') { it.kg = Math.max(0, roundTo(it.kg + dd * e.step, e.step)); if (S.draft && S.draft.ex[it.ex]) S.draft.ex[it.ex].sets.forEach(function (x) { if (!x.done) x.kg = it.kg; }); }
    else if (k === 'rest') it.rest = Math.max(15, Math.min(600, restFor(it, e) + dd * 15));
    else {
      it[k] = Math.max(1, it[k] + dd);
      if (it.setsMax < it.setsMin) it[k === 'setsMax' ? 'setsMin' : 'setsMax'] = it[k];
      if (it.repHi < it.repLo) it[k === 'repHi' ? 'repLo' : 'repHi'] = it[k];
      if (k === 'setsMin' || k === 'setsMax') syncDraft(it);
    }
    save(); render();
  },
  optSwap: function () {
    var to = (document.getElementById('swapSel') || {}).value; if (!to) return;
    var p = S.plans.filter(function (q) { return q.id === ui.sheet.plan; })[0], it = itemOf(p, ui.sheet.ex), from = it.ex, ne = S.exercises[to];
    it.ex = to; it.repLo = ne.repLo; it.repHi = ne.repHi; it.kg = ne.startKg; it.tag = 'new';
    var d = S.draft;
    if (d && d.ex[from]) { delete d.ex[from]; var de = { sets: [], note: '', saved: false, skipped: false, myo: !!it.myo }; buildSets(it, de); d.ex[to] = de; if (d.active === from) d.active = to; }
    ui.sheet.ex = to; save(); toast('Swapped in ' + ne.name); render();
  },
  optRemove: function () {
    var pid = ui.sheet.plan, ex = ui.sheet.ex;
    ui.sheet = { type: 'confirm', title: 'Remove ' + exName(ex) + '?', body: 'It comes out of Plan ' + pid + '. Logged sets stay in your history.', ok: 'Remove', then: function () {
      var p = S.plans.filter(function (q) { return q.id === pid; })[0]; p.items = p.items.filter(function (x) { return x.ex !== ex; });
      var d = S.draft;
      if (d && d.ex[ex]) { if (d.ex[ex].sets.some(function (x) { return x.done; })) d.ex[ex].skipped = true; else delete d.ex[ex]; if (d.active === ex) { var nx = p.items.filter(function (x) { return d.ex[x.ex] && !d.ex[x.ex].saved && !d.ex[x.ex].skipped; })[0]; d.active = nx ? nx.ex : null; } }
      save(); render();
    } }; render();
  },
  wheelPick: function (el) { var w = document.getElementById('w_' + el.dataset.w); if (w) w.scrollTo({ top: Number(el.dataset.i) * 44, behavior: 'smooth' }); },
  wheelDone: function () { ui.sheet = null; save(); render(); },
  wheelTick: function () { var i = ui.sheet.i; ui.sheet = null; tick(i); },
  myo: function () {
    var d = S.draft, de = d.ex[d.active], it = itemOf(curPlan(), d.active);
    de.myo = !de.myo; if (it) it.myo = de.myo;
    if (it) buildSets(it, de);
    save(); render();
  },
  addSet: function () { var de = S.draft.ex[S.draft.active], l = de.sets[de.sets.length - 1] || { kg: 0, reps: 8 }; de.sets.push({ kg: l.kg, reps: de.myo ? 4 : l.reps, done: false, kind: de.myo ? 'mini' : 'n' }); save(); render(); },
  rmSet: function () { var de = S.draft.ex[S.draft.active]; if (de.sets.length > 1 && !de.sets[de.sets.length - 1].done) de.sets.pop(); save(); render(); },
  kgStep: function (el) { var de = S.draft.ex[S.draft.active], st = (S.exercises[S.draft.active] || {}).step || 2.5; de.sets.forEach(function (s) { if (!s.done) s.kg = roundTo((Number(s.kg) || 0) + st * Number(el.dataset.d), st); }); save(); render(); },
  saveEx: saveExercise,
  skipEx: function () { var d = S.draft; d.ex[d.active].skipped = true; var nx = workoutItems(curPlan(), d).filter(function (x) { return d.ex[x.ex] && !d.ex[x.ex].saved && !d.ex[x.ex].skipped; })[0]; d.active = nx ? nx.ex : null; save(); render(); },
  unskip: function (el) { S.draft.ex[el.dataset.ex].skipped = false; S.draft.active = el.dataset.ex; save(); render(); },
  finish: function () {
    var d = S.draft, left = Object.keys(d.ex).filter(function (k) { return !d.ex[k].saved && !d.ex[k].skipped; }).length;
    if (left) { ui.sheet = { type: 'confirm', title: 'Finish now?', body: left + ' exercise' + (left > 1 ? 's are' : ' is') + ' not saved yet. Ticked sets still count.', ok: 'Finish', then: finishWorkout }; render(); }
    else finishWorkout();
  },
  confirmOk: function () { var f = ui.sheet.then; ui.sheet = null; f(); },
  restAdd: function () { if (ui.rest) { ui.rest.end += 30000; ui.rest.total = Math.max(ui.rest.total, ui.rest.end - Date.now()); } render(); },
  restSkip: function () { ui.rest = null; render(); },
  deloadPick: function (el) { ui.sheet.pick = Number(el.dataset.i); render(); },
  deloadOk: function () {
    var sh = ui.sheet, it = itemOf(curPlan(), sh.ex);
    if (it) setItem(it, sh.pick === 0 ? sh.lighter : sh.used, sh.pick === 0 ? 'deload' : 'retry', sh.before);
    S.draft.ex[sh.ex].missed = false; ui.sheet = null; save(); render();
  },
  saveBw: function () { var v = Number((document.getElementById('bwIn') || {}).value); if (!(v > 20 && v < 400)) { toast('Enter a weight in kg'); return; } var k = dayKey(); S.bodyweight = S.bodyweight.filter(function (b) { return b.day !== k; }); S.bodyweight.push({ day: k, date: Date.now(), kg: v }); save(); toast('Saved'); },
  delSession: function (el) { ui.sheet = { type: 'confirm', title: 'Delete this workout?', body: 'Its sets disappear from your stats. This can\'t be undone.', ok: 'Delete', then: function () { S.sessions = S.sessions.filter(function (s) { return s.id !== el.dataset.id; }); save(); render(); } }; render(); },
  addSugg: function (el) { var p = S.plans.filter(function (q) { return q.id === el.dataset.plan; })[0]; if (p) { addToPlan(p, el.dataset.ex); save(); toast('Added to Plan ' + p.id); } },
  planTab: function (el) { ui.planTab = Number(el.dataset.i); render(); },
  addPlan: function () { var ids = 'ABCDEFGHIJ', id = ids.split('').filter(function (c) { return !S.plans.some(function (p) { return p.id === c; }); })[0] || String(S.plans.length + 1); S.plans.push({ id: id, name: 'New plan', items: [] }); ui.planTab = S.plans.length - 1; save(); render(); },
  delPlan: function (el) { var i = Number(el.dataset.i); ui.sheet = { type: 'confirm', title: 'Delete Plan ' + S.plans[i].id + '?', body: 'Your logged workouts stay. The plan and its settings go.', ok: 'Delete', then: function () { S.plans.splice(i, 1); S.next = S.next % S.plans.length; ui.planTab = 0; save(); render(); } }; render(); },
  makeNext: function (el) { S.next = Number(el.dataset.i); save(); render(); },
  rmItem: function (el) { S.plans[ui.planTab].items.splice(Number(el.dataset.k), 1); save(); render(); },
  addToggle: function () { ui.addOpen = !ui.addOpen; ui.addQ = ''; ui.addM = null; render(); },
  addMuscle: function (el) { ui.addM = ui.addM === el.dataset.v ? null : el.dataset.v; render(); },
  addItem: function (el) { var p = S.plans[Math.min(ui.planTab, S.plans.length - 1)], id = el.dataset.ex; if (p && S.exercises[id] && !itemOf(p, id)) { addToPlan(p, id); save(); toast('Added to Plan ' + p.id); } },
  delEx: function (el) { delete S.exercises[el.dataset.ex]; save(); location.hash = '#library'; },
  skin: function (el) { S.settings.skin = el.dataset.v; save(); render(); },
  setLang: function (el) { S.settings.lang = el.dataset.v; save(); render(); },
  motion: function () { S.settings.motion = !S.settings.motion; save(); render(); },
  winToggle: function (el) {
    var k = el.dataset.v, shut = el.dataset.shut === '1', up = el.getAttribute('aria-expanded') === 'true', m = winLayout().min;
    if (up === shut) delete m[k]; else m[k] = up ? 1 : 0;   // only differences from the default are stored
    save(); render();
  },
  winOnce: function (el) { ui.once = ui.once || {}; ui.once[el.dataset.v] = el.getAttribute('aria-expanded') === 'true'; render(); },
  winArrange: function () { ui.sheet = { type: 'arrange' }; render(); },
  winPage: function (el) { ui.arr = el.dataset.v; render(); },
  winStep: function (el) { var pg = ui.arr || 'today', ids = winOrder(pg, winPages()[pg][1]); winMove(pg, el.dataset.v, ids.indexOf(el.dataset.v) + Number(el.dataset.d), ids); render(); },
  trMet: function (el) { ui.trMet = el.dataset.v; render(); },
  trUnit: function (el) { ui.trUnit = el.dataset.v; ui.trSel = null; render(); },
  trSel: function (el) { ui.trSel = Number(el.dataset.v); render(); },
  liftSel: function (el) { ui.liftSel = Number(el.dataset.v); render(); },
  winReset: function () { S.layout = {}; save(); render(); },
  goldSet: function (el) { S.settings.goldSet = el.dataset.v; save(); render(); },
  oled: function () { S.settings.oled = !S.settings.oled; save(); render(); },
  ironMetric: function (el) { ui.ironMetric = el.dataset.v; render(); },
  ironDay: function (el) { ui.ironDay = Number(el.dataset.v); render(); },
  ironMonth: function (el) { ui.ironMonth = Math.min(0, (ui.ironMonth || 0) + Number(el.dataset.d)); render(); },
  ironGo: function (el) { location.hash = el.dataset.v; },
  atlasToggle: function () { S.settings.atlas = S.settings.atlas === false; save(); render(); },
  atlasView: function (el) { ui.atlasView = el.dataset.v; if (window.Atlas && Atlas.isReady()) Atlas.view(ui.atlasView); render(); },
  atlasSel: function (el) {
    ui.atlasSel = el.dataset.v;
    var side = ATLAS_GROUPS[ui.atlasSel].side;
    if ((ui.atlasView || 'front') !== 'orbit' && side !== (ui.atlasView || 'front')) { ui.atlasView = side; if (window.Atlas && Atlas.isReady()) Atlas.view(side); }
    render();
  },
  step: function (el) {
    var k = el.dataset.k, d = Number(el.dataset.d), st = S.settings;
    if (k === 'perWeek') st.perWeek = Math.max(1, Math.min(7, st.perWeek + d));
    else st[k] = Math.max(30, Math.min(600, st[k] + d * 15));
    save(); render();
  },
  saveKey: function () { storeKeyInputs(); ui.keyTest = null; save(); toast('Saved'); render(); },
  testKey: function () {
    storeKeyInputs(); save();
    if (!aiKey()) { ui.keyTest = { ok: false, msg: 'Paste your ' + PROVIDERS[aiProvider()].name + ' API key first.' }; render(); return; }
    ui.keyTest = { busy: true }; render();
    var tok = ++ai.gen;
    aiAsk('Reply with the single word OK.', false, function (err) { if (tok !== ai.gen) return; ui.keyTest = err ? { ok: false, msg: err } : { ok: true, msg: 'Connected to ' + aiLabel() + '.' }; render(); });
  },
  rmKey: function () { delete aiCfg().keys[aiProvider()]; delete aiCfg().lists[aiProvider()]; ui.keyTest = null; save(); render(); },
  pickProvider: function () {
    var ids = Object.keys(PROVIDERS);
    openPick('AI provider', ids.map(function (id) { return [id, PROVIDERS[id].name + (aiKey(id) ? '  ✓' : '')]; }), ids.indexOf(aiProvider()), function (v) { aiCfg().provider = v; ui.keyTest = null; save(); render(); });
  },
  pickModel: function () {
    storeKeyInputs(); save();
    var pv = aiProvider(), cached = aiCfg().lists[pv];
    var show = function (list) { openPick(PROVIDERS[pv].name + ' model', list.map(function (m) { return [m, m]; }), Math.max(0, list.indexOf(aiModel(pv))), function (v) { aiCfg().models[pv] = v; ui.keyTest = null; save(); render(); }, true); };
    if (cached && Date.now() - cached.at < 864e5) { show(cached.list); return; }
    ui.keyTest = { busy: true }; render();
    var tok = ++ai.gen;
    aiListModels(pv, function (err, list) { if (tok !== ai.gen) return; ui.keyTest = err ? { ok: false, msg: err } : null; render(); if (!err) show(list); });
  },
  pickRefresh: function () { var pv = aiProvider(); delete aiCfg().lists[pv]; ui.sheet = null; ACT.pickModel(); },
  pickDone: function () { var sh = ui.sheet, v = sh.list[sh.idx]; ui.sheet = null; if (v) sh.then(v[0]); else render(); },
  'export': function () { ui.exportText = backupText(); render(); },
  copyExport: function () { var b = document.getElementById('exportBox'); if (!b) return; b.select(); try { if (navigator.clipboard) navigator.clipboard.writeText(b.value); else document.execCommand('copy'); toast('Copied'); } catch (e) { document.execCommand('copy'); toast('Copied'); } },
  'import': function () { ui.sheet = { type: 'import' }; render(); },
  importOk: function () { try { var d = cleanState(JSON.parse(document.getElementById('importBox').value)); if (!d) throw 0; d.settings.ai = aiCfg(); S = d; save(); ui.sheet = null; ui.exportText = ''; toast('Backup restored'); } catch (e) { toast('That doesn\'t look like a Swole Mates backup'); } },
  reset: function () { ui.sheet = { type: 'confirm', title: 'Erase everything?', body: 'All workouts, plans and settings on this phone are deleted. This can\'t be undone.', ok: 'Erase', then: function () { S = freshState(); save(); location.hash = '#today'; render(); } }; render(); },
  coachMode: function (el) { ui.coach.mode = el.dataset.v; ui.coach.q = 0; ui.coach.text = ''; ui.coach.reply = null; ui.coach.err = ''; render(); },
  coachQ: function (el) { ui.coach.q = Number(el.dataset.i); ui.coach.text = ''; render(); },
  coachCancel: function () { aiCancel(); ui.coach.loading = false; ui.coach.err = 'Cancelled.'; render(); },
  testCancel: function () { aiCancel(); ui.keyTest = { ok: false, msg: 'Cancelled after ' + Math.floor((Date.now() - ai.start) / 1000) + ' s while: ' + ai.stage + '.' }; render(); },
  coachAsk: function () { var t = document.getElementById('coachText'); ui.coach.text = t ? t.value.trim() : ''; coachAsk(); },
  coachApply: function (el) { coachApply(Number(el.dataset.i)); },
  importOpen: function () {
    ui.coach = ui.coach || { mode: 'import', q: 0, text: '', loading: false, reply: null, err: '', applied: {} };
    ui.coach.mode = 'import'; ui.coach.err = ''; ui.sheet = { type: 'coach' }; render();
  },
  importHow: function (el) { var t = document.getElementById('importText'); if (t) ui.coach.importText = t.value; ui.coach.importHow = el.dataset.v; ui.coach.importDone = false; render(); },
  importAsk: function () { var t = document.getElementById('importText'); if (t) ui.coach.importText = t.value; importAsk(); },
  importApply: function () { importApply(); }
};
Object.keys(HK_ACT).forEach(function (k) { ACT[k] = HK_ACT[k]; });
Object.keys(BM_ACT).forEach(function (k) { ACT[k] = BM_ACT[k]; });

document.addEventListener('click', function (ev) {
  var el = ev.target.closest('[data-act]');
  if (!el || el.disabled) return;
  var a = el.getAttribute('data-act');
  if (a === 'veil' && ev.target !== el) return;
  if (el.tagName === 'A' && a === 'close') { ui.sheet = null; return; }
  if (ACT[a]) { ev.preventDefault(); ACT[a](el, ev); }
});
document.addEventListener('input', function (ev) {
  var el = ev.target, k = el.getAttribute('data-in'); if (!k) return;
  if (k === 'kg' || k === 'reps') { var s = S.draft.ex[S.draft.active].sets[Number(el.dataset.i)]; s[k] = el.value === '' ? '' : Number(el.value); save(); return; }
  if (k === 'note') { S.draft.ex[S.draft.active].note = el.value; saveSoon(); return; }
  if (k === 'liftEx') { ui.liftEx = el.value; ui.liftSel = null; render(); return; }
  if (k === 'addQ') { ui.addQ = el.value; render(); return; }
  if (k === 'libQ') { ui.libQ = el.value; render(); return; }
  if (k === 'importText') { if (ui.coach) { ui.coach.importText = el.value; ui.coach.importDone = false; } return; }
  if (k === 'itemMyo') { S.plans[ui.planTab].items[Number(el.dataset.k)].myo = el.checked; save(); return; }
  if (k === 'planName') { S.plans[ui.planTab].name = el.value.slice(0, 24); save(); return; }
  if (k === 'item') {
    var it = S.plans[ui.planTab].items[Number(el.dataset.k)], f = el.dataset.f, v = Number(el.value);
    if (el.value === '' || isNaN(v)) return;
    it[f] = f === 'kg' ? v : Math.max(1, Math.round(v));
    if (it.setsMax < it.setsMin && f !== 'setsMax') it.setsMax = it.setsMin;
    if (it.repHi < it.repLo && f !== 'repHi') it.repHi = it.repLo;
    save();
  }
});
document.addEventListener('change', function (ev) { if (ev.target.getAttribute('data-in') === 'item') render(); });
document.addEventListener('submit', function (ev) {
  var f = ev.target; if (f.getAttribute('data-form') !== 'ex') return; ev.preventDefault();
  var id = f.getAttribute('data-id'), fd = new FormData(f), name = String(fd.get('name') || '').trim();
  if (!name) { toast('Give it a name'); return; }
  var isNew = id === 'new'; if (isNew) id = 'x' + uid();
  var old = S.exercises[id] || { startKg: 20, custom: true };
  var lo = Math.max(1, Number(fd.get('repLo')) || 8), hi = Math.max(lo, Number(fd.get('repHi')) || lo);
  var prim = String(fd.get('primary'));
  S.exercises[id] = { name: name.slice(0, 40), primary: [prim], secondary: fd.getAll('sec').map(String).filter(function (m) { return m !== prim; }), kind: fd.get('kind') === 'iso' ? 'iso' : 'compound', repLo: lo, repHi: hi, startKg: old.startKg, step: Number(fd.get('step')) || (EQUIP[fd.get('equip')] || EQUIP.machine)[1], tip: String(fd.get('tip') || ''), custom: old.custom, equip: EQUIP[fd.get('equip')] ? String(fd.get('equip')) : 'machine' };
  save(); toast('Saved');
  if (isNew) { ui[ui.exBack === '#plans' ? 'addQ' : 'libQ'] = S.exercises[id].name; location.replace(ui.exBack || '#library'); }   // back to the list, ready to add
});
window.addEventListener('hashchange', function (ev) {
  var from = (ev.oldURL.split('#')[1] || 'today'), to = location.hash.slice(1);
  if (to.indexOf('ex/') === 0 && (from === 'plans' || from === 'library')) ui.exBack = '#' + from;
  if (from === 'settings' && to === 'library') ui.libQ = '';
  if (from === 'plans' && to.indexOf('ex/') !== 0) { ui.addOpen = false; ui.addQ = ''; ui.addM = null; }
  ui.sheet = ui.sheet && ui.sheet.type === 'deload' ? ui.sheet : null; ui.exportText = ''; ui.trSel = ui.liftSel = null; render(); window.scrollTo(0, 0); });

// Android back button support (called from MainActivity)
window.__onBack = function () {
  if (ui.sheet && ui.sheet.type !== 'deload') { ui.sheet = null; render(); return true; }
  var r = (location.hash || '#today').slice(1);
  if (r && r !== 'today') { history.back(); return true; }
  return false;
};

// rest timer tick
setInterval(function () {
  if (!ui.rest) return;
  var left = Math.ceil((ui.rest.end - Date.now()) / 1000), el = document.getElementById('restT');
  if (left <= 0) {
    if (!ui.rest.buzzed) { ui.rest.buzzed = true; try { if (window.NativeHttp && window.NativeHttp.vibrate) window.NativeHttp.vibrate(400); else if (navigator.vibrate) navigator.vibrate([200, 100, 200]); } catch (e) {} }
    ui.rest = null; var rb = document.querySelector('.restbar'); if (rb) rb.remove(); return;
  }
  if (el) el.textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
  var fl = document.getElementById('restF'); if (fl) fl.style.transform = 'scaleX(' + Math.max(0, Math.min(1, (ui.rest.end - Date.now()) / ui.rest.total)).toFixed(4) + ')';
}, 500);

load();
// Set without a hashchange event, which would draw the first screen twice.
if (!location.hash) { try { history.replaceState(null, '', '#today'); } catch (e) { location.hash = '#today'; } }
render();
