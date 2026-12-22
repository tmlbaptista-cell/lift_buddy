/* IRONHOUSE skin: Today, the training-load chart, the attendance calendar and the workout dial.
   Every number comes from logged sessions. L(en, pt) holds this skin's own text in both languages. */
'use strict';

function L(en, pt) { return lang() === 'pt' ? pt : en; }
function ironMuscles(list) { return list.map(function (m) { return lang() === 'pt' ? trText(m) : m; }).join(', '); }
function addDays(ts, n) { var d = new Date(ts); d.setDate(d.getDate() + n); return d.getTime(); }   // safe across clock changes
function ironNum(n) { return Math.round(n).toLocaleString(lang() === 'pt' ? 'pt-PT' : 'en-US'); }
function sessionVolume(s) { return s.entries.reduce(function (a, e) { return a + e.sets.reduce(function (b, x) { return b + (Number(x.kg) || 0) * (Number(x.reps) || 0); }, 0); }, 0); }
function sessionSets(s) { return s.entries.reduce(function (a, e) { return a + e.sets.length; }, 0); }
function sessionsBetween(a, b) { return S.sessions.filter(function (s) { var t = new Date(s.date).getTime(); return t >= a && t < b; }); }
function sumOf(list, fn) { return list.reduce(function (a, s) { return a + fn(s); }, 0); }
function planMinutes(p) {
  return Math.round(p.items.reduce(function (t, it) { return t + it.setsMin * (restFor(it, S.exercises[it.ex]) + 45); }, 0) / 60);
}

var IRON_ARROW = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 16L16 8M9 8h7v7"/></svg>';
var IRON_BELL = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 7v10M3 9.5v5M18 7v10M21 9.5v5M6 12h12"/></svg>';
var IRON_HEX = '<svg width="32" height="32" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l8.2 4.75v9.5L12 21.5l-8.2-4.75v-9.5z" fill="#1A1A1A"/><path d="M12 8v5" stroke="#F6CF5E" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="16.3" r="1.3" fill="#F6CF5E"/></svg>';

/* ---------- TODAY ---------- */
function ironAlert(p) {
  var title, body, act = 'data-act="coach"', label = L('Ask the coach', 'Perguntar ao treinador'), d = S.draft;
  var last = lastTrained(), now = Date.now(), H48 = 48 * 3600e3, sore = [], ready = 0;
  p.items.forEach(function (it) {
    var e = S.exercises[it.ex]; if (!e) return;
    e.primary.forEach(function (m) { if (last[m] && now - last[m] < H48 && sore.indexOf(m) < 0) { sore.push(m); ready = Math.max(ready, last[m] + H48 - now); } });
  });
  var left = S.settings.perWeek - sessionsThisWeek();
  if (d) {
    var ids = Object.keys(d.ex), n = ids.filter(function (k) { return d.ex[k].saved || d.ex[k].skipped; }).length;
    title = L('Workout still open', 'Treino em aberto');
    body = L('Plan ', 'Plano ') + esc(d.plan) + ': <mark>' + n + '/' + ids.length + '</mark> ' + L('exercises done.', 'exercícios feitos.');
    act = 'data-act="ironGo" data-v="#workout"'; label = L('Continue workout', 'Continuar treino');
  } else if (restingToday()) {
    title = L('Rest day', 'Dia de descanso'); body = L('Plan ', 'Plano ') + esc(p.id) + L(' waits for tomorrow.', ' fica para amanhã.');
  } else if (sore.length) {
    title = L('Still recovering', 'Ainda a recuperar');
    body = esc(ironMuscles(sore.slice(0, 3))) + (sore.length > 3 ? ' +' + (sore.length - 3) : '') + L(': trained in the last 48 h. Fully rested in ', ': treino nas últimas 48 h. Recuperação em ') + '<mark>' + Math.max(1, Math.ceil(ready / 3600e3)) + ' h</mark>';
  } else if (left <= 0) {
    title = L('Weekly goal hit', 'Objetivo cumprido'); body = '<mark>' + sessionsThisWeek() + '/' + S.settings.perWeek + '</mark> ' + L('workouts this week. Anything more is extra.', 'treinos esta semana. O resto é extra.');
  } else {
    title = L('Ready to train', 'Pronto a treinar');
    body = L('', left === 1 ? 'Falta ' : 'Faltam ') + '<mark>' + left + '</mark> ' + (left === 1 ? L('more workout', 'treino') : L('more workouts', 'treinos')) + L(' to hit this week\'s goal.', ' para o objetivo da semana.');
  }
  return '<section class="card ialert"><span class="ibadge">' + IRON_HEX + '</span><div class="grow"><h2>' + title + '</h2><p>' + body + '</p></div><button class="iround" ' + act + ' aria-label="' + label + '">' + IRON_ARROW + '</button></section>';
}

/* Seven weeks: % of the workout goal in the circles, the chosen metric in the chart. */
var IRON_METRICS = [['kg', 'Volume', 'Volume', '#F2655A'], ['sets', 'Sets', 'Séries', '#F6CF5E'], ['n', 'Workouts', 'Treinos', '#B9EDF6']];
function ironWeeks() {
  var ws = weekStart(), per = S.settings.perWeek, met = ui.ironMetric || 'kg', M = IRON_METRICS.filter(function (m) { return m[0] === met; })[0];
  var first = S.sessions.length ? weekStart(S.sessions[0].date) : ws, wk = [];
  for (var i = 6; i >= 0; i--) {
    var a = addDays(ws, -7 * i), list = sessionsBetween(a, addDays(a, 7));
    wk.push({ start: a, n: list.length, v: met === 'kg' ? sumOf(list, sessionVolume) : met === 'sets' ? sumOf(list, sessionSets) : list.length, before: a < first, now: i === 0 });
  }
  var show = wk.filter(function (w) { return !w.before; }), max = Math.max.apply(null, wk.map(function (w) { return w.v; })) || 1;
  var pts = []; wk.forEach(function (w, k) { if (!w.before) pts.push([(k + 0.5) / 7 * 350, 100 - w.v / max * 82]); });
  var full = pts.slice(0, -1), prevP = full[full.length - 1];   // the current week isn't over, so it gets a dotted line
  var line = full.map(function (q, k) { if (!k) return 'M' + q[0].toFixed(1) + ' ' + q[1].toFixed(1); var o = full[k - 1], mx = ((o[0] + q[0]) / 2).toFixed(1); return 'C' + mx + ' ' + o[1].toFixed(1) + ' ' + mx + ' ' + q[1].toFixed(1) + ' ' + q[0].toFixed(1) + ' ' + q[1].toFixed(1); }).join(' ');
  var lastP = pts[pts.length - 1], unit = met === 'kg' ? ' kg' : '';
  var h = '<section class="card ipurple stack" style="gap:14px"><div class="row"><h2 class="grow">' + L('Consistency', 'Consistência') + '</h2><span class="ipill">' + L('7 weeks', '7 semanas') + '</span></div>';
  h += '<div class="iweeks">' + wk.map(function (w) {
    var d = new Date(w.start), pc = Math.min(100, Math.round(w.n / per * 100));
    return '<div><span>' + (w.now ? L('Now', 'Agora') : d.getDate() + '/' + (d.getMonth() + 1)) + '</span><b class="' + (w.now ? 'now' : w.before ? 'none' : '') + '"' + (w.before ? ' aria-label="' + L('No data', 'Sem dados') + '"' : '') + '>' + (w.before ? '–' : pc + '%') + '</b></div>';
  }).join('') + '</div>';
  h += '<svg class="iarea" viewBox="0 0 350 112" role="img" aria-label="' + L(M[1] + ' per week, latest ', M[2] + ' por semana, última ') + ironNum(show[show.length - 1].v) + unit + '">';
  if (full.length > 1) h += '<path d="' + line + ' L' + prevP[0] + ' 112 L' + full[0][0] + ' 112 Z" fill="' + M[3] + '"/>';
  if (prevP) h += '<path d="M' + prevP[0] + ' ' + prevP[1].toFixed(1) + ' L' + lastP[0] + ' ' + lastP[1].toFixed(1) + '" stroke="#fff" stroke-width="2.5" stroke-dasharray="1 6" stroke-linecap="round"/>';
  h += '<path d="M' + lastP[0] + ' ' + lastP[1].toFixed(1) + 'V112" stroke="#1A1A1A" stroke-width="1.5" stroke-dasharray="2 4"/>' + pts.map(function (q) { return '<circle cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '" r="4.5" fill="#1A1A1A"/>'; }).join('') + '</svg>';
  h += '<div class="row" style="gap:6px" role="radiogroup" aria-label="' + L('Chart shows', 'O gráfico mostra') + '">' + IRON_METRICS.map(function (m) { var on = m[0] === met; return '<button class="ichip ' + (on ? 'on' : '') + '" role="radio" aria-checked="' + on + '" data-act="ironMetric" data-v="' + m[0] + '"><i style="background:' + m[3] + '"></i>' + L(m[1], m[2]) + '</button>'; }).join('') + '</div>';
  return h + '<p class="small">' + L('Circles: workouts done vs. your goal of ', 'Círculos: treinos feitos face ao objetivo de ') + per + L(' a week. This week: ', ' por semana. Esta semana: ') + ironNum(wk[6].v) + (met === 'kg' ? ' kg' : ' ' + L(met === 'sets' ? 'sets' : 'workouts', met === 'sets' ? 'séries' : 'treinos')) + '.</p></section>';
}
function vTodayIron() {
  var p = plan(S.next), resting = restingToday();
  var sets = p.items.reduce(function (a, it) { return a + it.setsMin; }, 0);
  var h = '<main class="screen"><div class="top"><span class="iavatar" aria-hidden="true">' + IRON_BELL + '</span><div class="grow"><h1 class="ihello">' + esc(T('appName')) + '</h1><span class="small muted">' + esc(new Date().toLocaleDateString(lang() === 'pt' ? 'pt-PT' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' })) + '</span></div>' +
    '<button class="btn2 icon iwhite" data-act="coach" aria-label="' + esc(T('coach')) + '">' + IC.spark + '</button><a class="btn2 icon iwhite" href="#settings" aria-label="Settings">' + IC.gear + '</a></div>';
  h += '<div class="tabs" role="radiogroup" aria-label="Plan for today">' + S.plans.map(function (q, i) { var on = q === p; return '<button class="btn2 ' + (on ? 'on' : '') + '" role="radio" aria-checked="' + on + '" data-act="pickPlan" data-i="' + i + '">' + esc(q.id + ' · ' + q.name) + '</button>'; }).join('') + '</div>';
  h += ironAlert(p);
  h += '<section class="card icoral stack" style="gap:14px"><div class="row ihead"><span class="itile">' + IRON_BELL + '</span><div class="grow"><span class="small">' + L('Plan ', 'Plano ') + esc(p.id) + '</span><h2 class="ibig">' + esc(p.name) + '</h2></div></div>' +
    '<div class="grid2"><div class="ibox"><h3>' + L('Est. time', 'Tempo est.') + '</h3><b>~' + planMinutes(p) + ' <small>min</small></b></div><div class="ibox"><h3>' + L('Sets', 'Séries') + '</h3><b>' + sets + ' <small>+</small></b></div></div>';
  if (S.draft) h += '<a class="btn" href="#workout">' + L('Continue workout', 'Continuar treino') + '</a>';
  else if (resting) h += '<button class="btn" data-act="toggleRest">' + esc(T('undo')) + '</button>';
  else h += '<div class="row"><button class="btn2" style="min-height:56px" data-act="toggleRest">' + esc(T('notToday')) + '</button><button class="btn" data-act="start"' + (p.items.length ? '' : ' disabled') + '>' + esc(T('start')) + '</button></div>';
  h += '</section>' + vGlance(p) + ironCalendar() + ironWeeks() + '<h2>' + L('Exercises', 'Exercícios') + '</h2>' + exList(p, resting);
  return h + '</main>' + nav('today');
}

/* ---------- STATS: training load + attendance ---------- */
function ironLoad() {
  var ws = weekStart(), now = Date.now(), today = (new Date().getDay() + 6) % 7, days = [], i;
  for (i = 0; i < 7; i++) days.push(sumOf(sessionsBetween(addDays(ws, i), addDays(ws, i + 1)), sessionVolume));
  var sel = ui.ironDay != null ? ui.ironDay : days.reduce(function (b, v, k) { return v > days[b] ? k : b; }, today), max = Math.max.apply(null, days) || 1;
  var cur = sessionsBetween(ws, Infinity), total = sumOf(cur, sessionVolume);
  // Fair comparison: last week up to the same weekday and time.
  var prev = sumOf(sessionsBetween(addDays(ws, -7), addDays(now, -7)), sessionVolume), pc = prev ? Math.round((total - prev) / prev * 100) : null;
  var best = null; cur.forEach(function (s) { s.entries.forEach(function (e) { e.sets.forEach(function (x) { if (!best || x.kg > best.kg || (x.kg === best.kg && x.reps > best.reps)) best = { kg: x.kg, reps: x.reps, ex: e.ex }; }); }); });
  var names = L('Mon Tue Wed Thu Fri Sat Sun', 'Seg Ter Qua Qui Sex Sáb Dom').split(' ');
  var h = '<section class="card icoral stack" style="gap:14px"><div class="row ihead"><span class="itile">' + IRON_BELL + '</span><h2 class="grow ibig">' + L('Training load', 'Carga de treino') + '</h2><span class="ipill">' + L('this week', 'semana') + '</span></div>';
  h += '<div class="ibars" role="radiogroup" aria-label="' + L('Volume by day', 'Volume por dia') + '">' + days.map(function (v, k) {
    var on = k === sel, ht = v ? Math.max(9, v / max * 80) : 0, val = v ? ironNum(v) + ' kg' : k > today ? L('Not yet', 'Por vir') : k === today ? L('No workout yet', 'Ainda sem treino') : L('No workout', 'Sem treino');
    return '<button class="' + (on ? 'on' : '') + '" role="radio" aria-checked="' + on + '" aria-label="' + names[k] + ': ' + val + '" data-act="ironDay" data-v="' + k + '"><span class="itrack"><i style="height:' + ht.toFixed(1) + '%"></i>' + (on ? '<em class="' + (k < 2 ? 'l' : k > 4 ? 'r' : '') + '" style="bottom:calc(' + ht.toFixed(1) + '% + 8px)">' + val + '</em>' : '') + '</span><span class="iday">' + names[k] + '</span></button>';
  }).join('') + '</div>';
  h += '<div class="grid2"><div class="ibox"><h3>' + L('Total volume', 'Volume total') + '</h3><b>' + ironNum(total) + ' <small>kg</small></b><span class="small">' + (pc == null ? L('No data for last week', 'Sem dados da semana passada') : '<mark>' + (pc > 0 ? '+' : pc < 0 ? '−' : '') + Math.abs(pc) + '%</mark> ' + L('vs. this point last week', 'face ao mesmo ponto da semana passada')) + '</span></div>' +
    '<div class="ibox"><h3>' + L('Top set', 'Melhor série') + '</h3><b>' + (best ? kg(best.kg) + ' <small>kg × ' + best.reps + '</small>' : '–') + '</b><span class="small">' + (best ? esc(exName(best.ex)) : L('No sets yet', 'Ainda sem séries')) + '</span></div></div></section>';
  return h;
}
function ironStreak() {
  var w = weekStart(), n = 0, has = {};
  S.sessions.forEach(function (s) { has[weekStart(s.date)] = 1; });
  if (!has[w]) w = addDays(w, -7);   // this week isn't over: it can't break the streak
  while (has[w]) { n++; w = addDays(w, -7); }
  return n;
}
function ironCalendar() {
  var off = ui.ironMonth || 0, t = new Date(), m = new Date(t.getFullYear(), t.getMonth() + off, 1), nDays = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate(), lead = (m.getDay() + 6) % 7;
  var trained = {}, today = dayKey(), count = 0, cells = '', loc = lang() === 'pt' ? 'pt-PT' : 'en-GB';
  sessionsBetween(m.getTime(), new Date(m.getFullYear(), m.getMonth() + 1, 1).getTime()).forEach(function (s) { trained[dayKey(s.date)] = 1; });
  for (var b = 0; b < lead; b++) cells += '<span class="e" aria-hidden="true"></span>';
  for (var d = 1; d <= nDays; d++) {
    var k = dayKey(new Date(m.getFullYear(), m.getMonth(), d)), tr = trained[k], rs = !tr && S.skips.indexOf(k) >= 0; if (tr) count++;
    cells += '<span role="listitem" class="' + (tr ? 'done' : rs ? 'rest' : '') + (k === today ? ' today' : '') + (k > today ? ' fut' : '') + '" aria-label="' + d + (k === today ? L(', today', ', hoje') : '') + (tr ? L(', trained', ', treino') : rs ? L(', rest day', ', descanso') : '') + '">' + d + '</span>';
  }
  var st = ironStreak(), dow = L('MTWTFSS', 'STQQSSD').split('');
  return '<section class="card icyan stack" style="gap:12px"><div class="row"><div class="grow"><h2 class="ibig">' + L('Attendance', 'Presenças') + '</h2><span class="small">' + esc(m.toLocaleDateString(loc, { month: 'long', year: 'numeric' })) + '</span></div>' +
    '<button class="iround" data-act="ironMonth" data-d="-1" aria-label="' + L('Previous month', 'Mês anterior') + '">' + IC.back + '</button><button class="iround" data-act="ironMonth" data-d="1" aria-label="' + L('Next month', 'Mês seguinte') + '"' + (off >= 0 ? ' disabled' : '') + '><span style="display:flex;transform:scaleX(-1)">' + IC.back + '</span></button></div>' +
    '<div class="icalh" aria-hidden="true">' + dow.map(function (x) { return '<span>' + x + '</span>'; }).join('') + '</div><div class="ical" role="list">' + cells + '</div>' +
    '<div class="row wrap" style="gap:6px"><span class="ichip dark">' + st + (st === 1 ? L('-week streak', ' semana seguida') : L('-week streak', ' semanas seguidas')) + '</span><span class="ichip on">' + count + (count === 1 ? L(' day trained', ' dia de treino') : L(' days trained', ' dias de treino')) + '</span><span class="ikey"><i class="rest"></i>' + L('rest day', 'descanso') + '</span></div></section>';
}

/* ---------- WORKOUT: the dial (one turn = 60 minutes) ---------- */
function ironClock() {
  var s = Math.max(0, Math.floor((Date.now() - S.draft.started) / 1000)), p2 = function (n) { return String(n).padStart(2, '0'); };
  return {
    text: (s >= 3600 ? Math.floor(s / 3600) + ':' : '') + p2(Math.floor(s / 60) % 60) + ':' + p2(s % 60),
    arc: (s >= 3600 ? 301.6 : s / 3600 * 301.6).toFixed(1) + ' 302', min: 'rotate(' + (s / 10 % 360) + ' 140 140)', sec: 'rotate(' + s % 60 * 6 + ' 140 140)',
    rest: ((ui.rest ? Math.max(0, Math.min(1, (ui.rest.end - Date.now()) / ui.rest.total)) : 0) * 452.4).toFixed(1) + ' 453'
  };
}
function ironTimer() {
  var c = ironClock(), tx = function (x, y, a, t) { return '<text x="' + x + '" y="' + y + '" text-anchor="' + a + '">' + t + '</text>'; };
  return '<section class="card isage"><div class="idial"><svg viewBox="0 0 280 280" role="img" aria-label="' + L('Workout timer', 'Cronómetro do treino') + '">' + tx(140, 16, 'middle', 0) + tx(276, 145, 'end', 15) + tx(140, 278, 'middle', 30) + tx(4, 145, 'start', 45) +
    '<circle cx="140" cy="140" r="112" fill="#fff"/><circle cx="140" cy="140" r="100" fill="none" stroke="#D3DCD6" stroke-width="16" stroke-dasharray=".8 4.436"/><path d="M140 28v22M252 140h-22M140 252v-22M28 140h22" stroke="#1A1A1A" stroke-width="2"/>' +
    '<circle id="iRest" cx="140" cy="140" r="72" fill="none" stroke="#6461EE" stroke-width="12" stroke-dasharray="' + c.rest + '" transform="rotate(-90 140 140)"/><circle cx="140" cy="140" r="48" fill="none" stroke="#C8D6CC" stroke-width="20"/><circle id="iArc" cx="140" cy="140" r="48" fill="none" stroke="#F2655A" stroke-width="20" stroke-dasharray="' + c.arc + '" transform="rotate(-90 140 140)"/>' +
    '<path id="iMin" d="M140 140V62" stroke="#1A1A1A" stroke-width="3.5" stroke-linecap="round" transform="' + c.min + '"/><path id="iSec" d="M140 162V46" stroke="#F2655A" stroke-width="2" stroke-linecap="round" transform="' + c.sec + '"/><circle cx="140" cy="140" r="5" fill="#1A1A1A"/></svg></div>' +
    '<div class="idinfo"><h2>' + L('Workout<br>timer', 'Tempo<br>de treino') + '</h2><b class="num" id="iText">' + c.text + '</b><span class="ichip on"><i style="background:#F2655A"></i>' + L('Elapsed', 'Decorrido') + '</span><span class="ichip on"><i style="background:#6461EE"></i>' + L('Rest left', 'Descanso') + '</span></div></section>';
}
setInterval(function () {
  var t = document.getElementById('iText'); if (!t || !S.draft) return;
  var c = ironClock(), set = function (id, a, v) { document.getElementById(id).setAttribute(a, v); };
  t.textContent = c.text; set('iArc', 'stroke-dasharray', c.arc); set('iRest', 'stroke-dasharray', c.rest); set('iMin', 'transform', c.min); set('iSec', 'transform', c.sec);
}, 1000);
