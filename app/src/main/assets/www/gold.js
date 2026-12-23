/* GOLDTAB skin: a late-90s desktop on a phone. Yellow window tabs, bevelled controls, windows that roll up,
   and a load meter fed by this week's sets. Uses L() and the session helpers in iron.js. */
'use strict';

var GOLD_SETS = [['gold', 'Gold', 'Dourado', '#FFE14D'], ['leaf', 'Leaf', 'Folha', '#72C738'], ['slate', 'Dark slate', 'Ardósia escura', '#2C3036'], ['berry', 'Blueberry', 'Mirtilo', '#5E9FF5']];
function goldSet() { var c = S.settings.goldSet; return GOLD_SETS.some(function (g) { return g[0] === c; }) ? c : 'gold'; }

/* This week's sets against the weekly minimum, by body part. */
var GOLD_PARTS = [['Chest', 'Peito', ['Chest']], ['Back', 'Costas', ['Lats', 'Upper back']], ['Should.', 'Ombros', ['Front delts', 'Side delts', 'Rear delts']], ['Arms', 'Braços', ['Biceps', 'Triceps']], ['Legs', 'Pernas', ['Quads', 'Hamstrings', 'Glutes', 'Calves']]];
function goldLoad() {
  var c = setsPerMuscle(weekStart(), Infinity);
  return GOLD_PARTS.map(function (g) {
    var sum = 0; g[2].forEach(function (m) { sum += Math.min(1, (c[m] || 0) / MUSCLES[m][0]); });
    return { name: L(g[0], g[1]), pct: Math.round(sum / g[2].length * 100) };
  });
}
function goldBar(p) { return '<i class="' + (p.pct >= 100 ? 'full' : '') + '" style="height:' + Math.max(5, p.pct) + '%"></i>'; }

var GOLD_CUBE = '<svg viewBox="0 0 24 24" aria-hidden="true" stroke="#141414" stroke-width="1.4" stroke-linejoin="round"><path fill="#FFE14D" d="M12 2l9 5-9 5-9-5z"/><path fill="#2B65AD" d="M3 7l9 5v10l-9-5z"/><path fill="#D93829" d="M21 7l-9 5v10l9-5z"/></svg>';

function vTodayGold() {
  var p = plan(S.next), resting = restingToday(), done = sessionsThisWeek(), per = S.settings.perWeek, load = goldLoad();
  var avg = Math.round(load.reduce(function (a, x) { return a + x.pct; }, 0) / load.length);
  var sets = p.items.reduce(function (a, it) { return a + it.setsMin; }, 0);
  var h = '<main class="screen"><header class="gbar"><b class="gbrand">' + (skin() === 'haiku' ? HK_LEAF : GOLD_CUBE) + '<span>Lift Buddy</span></b>' +
    '<a class="gmini" href="#stats" aria-label="' + L('Weekly sets, ' + avg + '% of target', 'Séries da semana, ' + avg + '% do alvo') + '"><span class="gmbars" aria-hidden="true">' + load.map(goldBar).join('') + '</span><span class="num">' + avg + '%</span></a>' +
    '<button class="btn2 icon" data-act="coach" aria-label="' + esc(T('coach')) + '">' + IC.spark + '</button><a class="btn2 icon" href="#settings" aria-label="Settings">' + IC.gear + '</a></header>';

  var w = '<div class="tabs" role="radiogroup" aria-label="Plan for today">' + S.plans.map(function (q, i) { var on = q === p; return '<button class="btn2 sm ' + (on ? 'on' : '') + '" role="radio" aria-checked="' + on + '" data-act="pickPlan" data-i="' + i + '">' + esc(q.id + ' · ' + q.name) + '</button>'; }).join('') + '</div>' +
    '<div class="gwell"><h1>' + esc(resting ? L('Rest day', 'Dia de descanso') : p.name) + '</h1><p class="num small">' + p.items.length + L(' exercises · ', ' exercícios · ') + sets + '+ ' + L('sets', 'séries') + ' · ~' + planMinutes(p) + ' min</p></div>' +
    '<div class="gweek"><div class="row small"><b class="grow">' + esc(T('week')) + '</b><span class="num">' + done + ' / ' + per + '</span></div><div class="bar" role="progressbar" aria-label="' + esc(T('week')) + '" aria-valuenow="' + done + '" aria-valuemax="' + per + '"><i style="width:' + Math.min(100, Math.round(done / per * 100)) + '%"></i></div></div>';
  if (S.draft) w += '<a class="btn" href="#workout">' + L('Continue workout', 'Continuar treino') + '</a>';
  else if (resting) w += '<button class="btn" data-act="toggleRest">' + esc(T('undo')) + '</button>';
  else w += '<div class="row nowrap"><button class="btn2" style="min-height:52px" data-act="toggleRest">' + esc(T('notToday')) + '</button><button class="btn" data-act="start"' + (p.items.length ? '' : ' disabled') + '>' + esc(T('start')) + '</button></div>';
  h += winList('today', [
    ['plan', pane('today:plan', L('Today: Plan ', 'Hoje: Plano ') + p.id, w)],
    ['summary', pane('today:summary', L('Summary', 'Resumo'), function () { return vGlance(p); })],
    ['trend', pane('today:trend', L('Totals', 'Totais'), function () { return trendBody(false); }, { side: L('8 weeks', '8 semanas') })],
    ['exercises', pane('today:exercises', L('Exercises', 'Exercícios'), function () { return '<div class="gtable">' + exList(p, resting) + '</div>'; })],
    ['load', pane('today:load', L('Weekly load', 'Carga semanal'), '<div class="gcores">' + load.map(function (x) {
      return '<div role="img" aria-label="' + x.name + ' ' + x.pct + '%"><span class="gcore">' + goldBar(x) + '</span><b>' + x.name + '</b><span class="num">' + x.pct + '%</span></div>';
    }).join('') + '</div><p class="small muted">' + L('This week\'s sets, as a share of the weekly minimum.', 'Séries desta semana face ao mínimo semanal.') + '</p>')],
    ['calendar', pane('today:calendar', L('Calendar', 'Calendário'), ironCalendar)]
  ]);
  return h + '</main>' + nav('today');
}
/* Above the sets of the current exercise. */
function goldSets(n, of) {
  var pct = of ? Math.round(n / of * 100) : 0, t = n + ' / ' + of + ' ' + L('sets', 'séries');
  return '<div class="gsets"><span class="small">' + t + ' (' + pct + '%)</span><div class="bar" role="progressbar" aria-label="' + t + '" aria-valuenow="' + n + '" aria-valuemax="' + of + '"><i style="width:' + pct + '%"></i></div></div>';
}
/* Settings › Appearance: the colour sets. */
function goldPicker() {
  return '<b class="small">' + L('Colour set', 'Conjunto de cores') + '</b><div class="grid2" role="radiogroup" aria-label="' + L('Colour set', 'Conjunto de cores') + '">' + GOLD_SETS.map(function (g) {
    var on = g[0] === goldSet();
    return '<button class="btn2 gsw ' + (on ? 'on' : '') + '" role="radio" aria-checked="' + on + '" data-act="goldSet" data-v="' + g[0] + '"><i style="background:' + g[3] + '"></i>' + L(g[1], g[2]) + '</button>';
  }).join('') + '</div>';
}
