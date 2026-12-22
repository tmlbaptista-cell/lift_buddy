/* GRAPHS from logged workouts: totals per week or month, and progress on one exercise.
   Tap a bar or a point to read it. One series per graph, so the title says what it shows and no legend is needed. */
'use strict';

var TREND_METRICS = [['kg', 'Weight', 'Peso'], ['sets', 'Sets', 'Séries'], ['n', 'Workouts', 'Treinos']];
function trendDate(t, opt) { return new Date(t).toLocaleDateString(lang() === 'pt' ? 'pt-PT' : 'en-GB', opt); }
function trendVal(v, met) { return met === 'kg' ? ironNum(v) + ' kg' : ironNum(v) + ' ' + (met === 'sets' ? L(v === 1 ? 'set' : 'sets', v === 1 ? 'série' : 'séries') : L(v === 1 ? 'workout' : 'workouts', v === 1 ? 'treino' : 'treinos')); }

/* The last n weeks or months, oldest first, added up in one pass. */
function trendBuckets(unit, n) {
  var t = new Date(), out = [], i, k;
  for (i = n - 1; i >= 0; i--) out.push({ start: unit === 'm' ? new Date(t.getFullYear(), t.getMonth() - i, 1).getTime() : addDays(weekStart(), -7 * i), kg: 0, sets: 0, n: 0 });
  S.sessions.forEach(function (s) {
    var at = new Date(s.date).getTime(); k = n - 1;
    while (k >= 0 && at < out[k].start) k--;
    if (k >= 0) { out[k].kg += sessionVolume(s); out[k].sets += sessionSets(s); out[k].n++; }
  });
  return out;
}
function trendBody(full) {
  if (!S.sessions.length) return '<p class="muted small">' + L('Finish a workout and your totals show up here.', 'Termina um treino e os totais aparecem aqui.') + '</p>';
  var unit = full && ui.trUnit === 'm' ? 'm' : 'w', n = full ? 12 : 8, met = ui.trMet || 'kg', b = trendBuckets(unit, n), cur = n - 1;
  var first = new Date(S.sessions[0].date).getTime(), has = b.filter(function (x, i) { return i < cur && (i + 1 >= n || b[i + 1].start > first); });
  var max = Math.max.apply(null, b.map(function (x) { return x[met]; })) || 1, avg = has.length ? sumOf(has, function (x) { return x[met]; }) / has.length : 0;
  var sel = ui.trSel != null && ui.trSel < n ? ui.trSel : b[cur][met] ? cur : Math.max(0, cur - 1), x = b[sel], prev = b[sel - 1];
  var name = function (i) {
    if (i === cur) return unit === 'm' ? L('This month', 'Este mês') : L('This week', 'Esta semana');
    return unit === 'm' ? trendDate(b[i].start, { month: 'long', year: 'numeric' }) : trendDate(b[i].start, { day: 'numeric', month: 'short' }) + ' – ' + trendDate(addDays(b[i].start, 6), { day: 'numeric', month: 'short' });
  };
  var note = '';
  if (sel === cur) note = L('so far', 'até agora');
  else if (prev && prev[met]) { var pc = Math.round((x[met] - prev[met]) / prev[met] * 100); note = (pc > 0 ? '+' : pc < 0 ? '−' : '±') + Math.abs(pc) + '% ' + (unit === 'm' ? L('vs. the month before', 'face ao mês anterior') : L('vs. the week before', 'face à semana anterior')); }
  var pick = function (act, list, on) { return '<div class="tabs" role="radiogroup">' + list.map(function (m) { return '<button class="btn2 sm ' + (m[0] === on ? 'on' : '') + '" role="radio" aria-checked="' + (m[0] === on) + '" data-act="' + act + '" data-v="' + m[0] + '">' + L(m[1], m[2]) + '</button>'; }).join('') + '</div>'; };

  var h = '';
  if (full) {
    var kgAll = sumOf(S.sessions, sessionVolume);
    h += '<div class="gstats"><div><b class="num">' + ironNum(S.sessions.length) + '</b><span>' + L('workouts', 'treinos') + '</span></div><div><b class="num">' + ironNum(sumOf(S.sessions, sessionSets)) + '</b><span>' + L('sets', 'séries') + '</span></div><div><b class="num">' + (kgAll >= 10000 ? (Math.round(kgAll / 100) / 10).toLocaleString(lang() === 'pt' ? 'pt-PT' : 'en-US') + '\u00a0t' : ironNum(kgAll) + ' kg') + '</b><span>' + L('lifted', 'levantados') + '</span></div></div>' +
      '<p class="small muted">' + L('All time, since ', 'Desde ') + trendDate(first, { day: 'numeric', month: 'long', year: 'numeric' }) + '</p>';
  }
  h += pick('trMet', TREND_METRICS, met) + (full ? pick('trUnit', [['w', '12 weeks', '12 semanas'], ['m', '12 months', '12 meses']], unit) : '');
  h += '<div class="tread" role="status"><b class="num">' + trendVal(x[met], met) + '</b><span class="small">' + name(sel) + (note ? ' · ' + note : '') + '</span></div>';
  h += '<div class="tplot" role="radiogroup" aria-label="' + L('Totals over time', 'Totais ao longo do tempo') + '">' + (avg ? '<i class="tavg" style="bottom:' + (20 + avg / max * 112).toFixed(1) + 'px" aria-hidden="true"></i>' : '') + b.map(function (q, i) {
    var lab = unit === 'm' ? trendDate(q.start, { month: 'short' }).replace('.', '').slice(0, 3) : new Date(q.start).getDate() + '/' + (new Date(q.start).getMonth() + 1);
    var show = unit === 'm' || !full || ((cur - i) % 3 === 0 && Math.abs(i - sel) !== 1) || i === sel;   // the picked bar's date needs room
    return '<button class="' + (i === sel ? 'on' : '') + '" role="radio" aria-checked="' + (i === sel) + '" aria-label="' + name(i) + ': ' + trendVal(q[met], met) + '" data-act="trSel" data-v="' + i + '"><i style="height:' + (q[met] ? Math.max(2, q[met] / max * 112) : 0).toFixed(1) + 'px"></i><span' + (show ? '' : ' class="off"') + '>' + lab + '</span></button>';
  }).join('') + '</div>';
  if (avg) h += '<p class="small tkey"><i aria-hidden="true"></i>' + (unit === 'm' ? L('Monthly average: ', 'Média mensal: ') : L('Weekly average: ', 'Média semanal: ')) +
    (met === 'n' ? String(Math.round(avg * 10) / 10).replace('.', lang() === 'pt' ? ',' : '.') + L(' workouts', ' treinos') : trendVal(Math.round(avg), met)) + '</p>';
  return h;
}

/* One exercise over its last sessions. Estimated one-rep max, so 60 × 10 counts for more than 60 × 8. */
function liftIds() {
  var c = {}; S.sessions.forEach(function (s) { s.entries.forEach(function (e) { if (S.exercises[e.ex]) c[e.ex] = (c[e.ex] || 0) + 1; }); });
  return Object.keys(c).sort(function (a, b) { return c[b] - c[a] || exName(a).localeCompare(exName(b)); });
}
function liftBody() {
  var ids = liftIds();
  if (!ids.length) return '<p class="muted small">' + L('Log an exercise twice to see its progress.', 'Regista um exercício duas vezes para veres o progresso.') + '</p>';
  var id = ids.indexOf(ui.liftEx) >= 0 ? ui.liftEx : ids[0], pts = [];
  for (var i = S.sessions.length - 1; i >= 0 && pts.length < 12; i--) {
    var en = S.sessions[i].entries.filter(function (e) { return e.ex === id; })[0], bs = en && bestSet(en);
    if (bs) pts.unshift({ at: new Date(S.sessions[i].date).getTime(), v: bs.v, set: bs });
  }
  var body = !pts.some(function (q) { return q.set.kg; });   // bodyweight only: count reps
  if (!body) pts = pts.filter(function (q) { return q.set.kg; });
  var n = pts.length, sel = ui.liftSel != null && ui.liftSel < n ? ui.liftSel : n - 1, p = pts[sel], f = pts[0];
  var fmt = function (v) { return body ? v + ' reps' : String(Math.round(v * 2) / 2).replace('.', lang() === 'pt' ? ',' : '.') + ' kg'; };
  var h = '<label class="field">' + L('Exercise', 'Exercício') + '<select class="input" data-in="liftEx">' + ids.slice().sort(function (a, b) { return exName(a).localeCompare(exName(b)); }).map(function (k) { return '<option value="' + esc(k) + '"' + (k === id ? ' selected' : '') + '>' + esc(exName(k)) + '</option>'; }).join('') + '</select></label>';
  var diff = p.v - f.v, ch = sel ? (diff > 0 ? '+' : diff < 0 ? '−' : '±') + fmt(Math.abs(diff)) + ' ' + L('since ', 'desde ') + trendDate(f.at, { day: 'numeric', month: 'short' }) : '';
  h += '<div class="tread" role="status"><b class="num">' + fmt(p.v) + '</b><span class="small">' + (body ? L('best set', 'melhor série') : L('estimated 1-rep max', '1RM estimado')) + ' · ' + trendDate(p.at, { day: 'numeric', month: 'short' }) + (body ? '' : ' · ' + setText(p.set)) + (ch ? '<br>' + ch : '') + '</span></div>';
  if (n < 2) return h + '<p class="small muted">' + L('One more session and the line starts.', 'Mais uma sessão e a linha começa.') + '</p>';
  var lo = Math.min.apply(null, pts.map(function (q) { return q.v; })), hi = Math.max.apply(null, pts.map(function (q) { return q.v; }));
  if (hi - lo < 1) { hi += 1; lo = Math.max(0, lo - 1); }
  var X = function (k) { return (k + 0.5) / n * 320; }, Y = function (v) { return 108 - (v - lo) / (hi - lo) * 88; };
  h += '<div class="lplot"><svg viewBox="0 0 320 124" aria-hidden="true"><path class="lgrid" d="M0 ' + Y(hi) + 'H320M0 ' + Y(lo) + 'H320"/><path class="lsel" d="M' + X(sel).toFixed(1) + ' 8V120"/><path class="lline" d="' + pts.map(function (q, k) { return (k ? 'L' : 'M') + X(k).toFixed(1) + ' ' + Y(q.v).toFixed(1); }).join('') + '"/>' +
    pts.map(function (q, k) { return '<circle class="' + (k === sel ? 'on' : '') + '" cx="' + X(k).toFixed(1) + '" cy="' + Y(q.v).toFixed(1) + '" r="' + (k === sel ? 6.5 : 4) + '"/>'; }).join('') + '</svg>' +
    '<div class="lhit" role="radiogroup" aria-label="' + esc(exName(id)) + '">' + pts.map(function (q, k) { return '<button role="radio" aria-checked="' + (k === sel) + '" aria-label="' + trendDate(q.at, { day: 'numeric', month: 'short' }) + ': ' + fmt(q.v) + '" data-act="liftSel" data-v="' + k + '"></button>'; }).join('') + '</div></div>';
  return h + '<div class="row small muted num"><span class="grow">' + trendDate(f.at, { day: 'numeric', month: 'short' }) + '</span><span>' + fmt(lo) + ' – ' + fmt(hi) + '</span><span class="grow" style="text-align:right">' + trendDate(pts[n - 1].at, { day: 'numeric', month: 'short' }) + '</span></div>';
}
