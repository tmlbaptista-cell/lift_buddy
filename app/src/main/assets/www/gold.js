/* GOLDTAB skin: a late-90s desktop on a phone. Yellow window tabs, bevelled controls, windows that roll up,
   and a load meter fed by this week's sets. Uses L() and the session helpers in iron.js. */
'use strict';

var GOLD_SETS = [['gold', 'Gold', 'Dourado', '#FFD21F'], ['leaf', 'Leaf', 'Folha', '#78D63C'], ['slate', 'Dark slate', 'Ardósia escura', '#2C3036'], ['berry', 'Blueberry', 'Mirtilo', '#5A9CF5']];
function goldSet() { var c = S.settings.goldSet; return GOLD_SETS.some(function (g) { return g[0] === c; }) ? c : 'gold'; }

/* The shared windows have file-style names: give them readable titles here. */
function goldTitle(t) {
  var m = /^challenge_(\d+)\.exe$/.exec(t);
  if (m) return L('Exercise ', 'Exercício ') + Number(m[1]);
  var n = { 'sets_per_muscle.exe': ['Muscle volume', 'Volume muscular'], 'lang.exe': ['Language', 'Idioma'], 'look.exe': ['Appearance', 'Aparência'], 'training.exe': ['Training', 'Treino'], 'exercises.exe': ['Exercise database', 'Base de dados de exercícios'], 'ai_coach.exe': ['AI coach', 'Treinador IA'], 'backup.exe': ['Backup', 'Cópia de segurança'] }[t];
  return n ? L(n[0], n[1]) : t;
}
/* Tapping the tab rolls the window up or down. key = 'page:id' makes it draggable inside a winList(). */
function goldOpen(title, extra, key) {
  var once = /^challenge_/.test(title), k = key || 'page:' + title.replace(/\.exe$/, '');
  var up = once ? !!(ui.rolled && ui.rolled[k]) : winRolled(k);   // a rolled-up exercise is for this workout only
  return '<section class="win gwin ' + (extra || '') + (up ? ' rolled' : '') + '" data-win="' + esc(k) + '"><button class="gtab" data-wtab data-act="' + (once ? 'winOnce' : 'winToggle') + '" data-v="' + esc(k) + '" aria-expanded="' + !up + '"' + (key ? ' aria-description="' + L('Hold and drag to move', 'Prime e arrasta para mover') + '"' : '') + '><i class="gbox" aria-hidden="true"></i><span>' + esc(goldTitle(title)) + '</span><i class="ggrip" aria-hidden="true"></i></button><div class="winbody">';
}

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

function vTodayGold() {
  var p = plan(S.next), resting = restingToday(), done = sessionsThisWeek(), per = S.settings.perWeek, load = goldLoad();
  var avg = Math.round(load.reduce(function (a, x) { return a + x.pct; }, 0) / load.length);
  var sets = p.items.reduce(function (a, it) { return a + it.setsMin; }, 0);
  var h = '<main class="screen"><header class="gbar"><b class="gbrand">' + IRON_BELL + '<span>Goldtab</span></b>' +
    '<a class="gmini" href="#stats" aria-label="' + L('Weekly sets, ' + avg + '% of target', 'Séries da semana, ' + avg + '% do alvo') + '"><span class="gmbars" aria-hidden="true">' + load.map(goldBar).join('') + '</span><span class="num">' + avg + '%</span></a>' +
    '<button class="btn2 icon" data-act="coach" aria-label="' + esc(T('coach')) + '">' + IC.spark + '</button><a class="btn2 icon" href="#settings" aria-label="Settings">' + IC.gear + '</a></header>';

  var w = goldOpen(L('Today: Plan ', 'Hoje: Plano ') + p.id, 'gmain', 'today:plan') +
    '<div class="tabs" role="radiogroup" aria-label="Plan for today">' + S.plans.map(function (q, i) { var on = q === p; return '<button class="btn2 sm ' + (on ? 'on' : '') + '" role="radio" aria-checked="' + on + '" data-act="pickPlan" data-i="' + i + '">' + esc(q.id + ' · ' + q.name) + '</button>'; }).join('') + '</div>' +
    '<div class="gwell"><h1>' + esc(resting ? L('Rest day', 'Dia de descanso') : p.name) + '</h1><p class="num small">' + p.items.length + L(' exercises · ', ' exercícios · ') + sets + '+ ' + L('sets', 'séries') + ' · ~' + planMinutes(p) + ' min</p></div>' +
    '<div class="gweek"><div class="row small"><b class="grow">' + esc(T('week')) + '</b><span class="num">' + done + ' / ' + per + '</span></div><div class="bar" role="progressbar" aria-label="' + esc(T('week')) + '" aria-valuenow="' + done + '" aria-valuemax="' + per + '"><i style="width:' + Math.min(100, Math.round(done / per * 100)) + '%"></i></div></div>';
  if (S.draft) w += '<a class="btn" href="#workout">' + L('Continue workout', 'Continuar treino') + '</a>';
  else if (resting) w += '<button class="btn" data-act="toggleRest">' + esc(T('undo')) + '</button>';
  else w += '<div class="row"><button class="btn2" style="min-height:52px" data-act="toggleRest">' + esc(T('notToday')) + '</button><button class="btn" data-act="start"' + (p.items.length ? '' : ' disabled') + '>' + esc(T('start')) + '</button></div>';
  w += winClose;
  h += winList('today', [
    ['plan', w],
    ['summary', goldOpen(L('Summary', 'Resumo'), '', 'today:summary') + vGlance(p) + winClose],
    ['exercises', goldOpen(L('Exercises', 'Exercícios'), '', 'today:exercises') + '<div class="gtable">' + exList(p, resting) + '</div>' + winClose],
    ['load', goldOpen(L('Weekly load', 'Carga semanal'), '', 'today:load') + '<div class="gcores">' + load.map(function (x) {
      return '<div role="img" aria-label="' + x.name + ' ' + x.pct + '%"><span class="gcore">' + goldBar(x) + '</span><b>' + x.name + '</b><span class="num">' + x.pct + '%</span></div>';
    }).join('') + '</div><p class="small muted">' + L('This week\'s sets, as a share of the weekly minimum.', 'Séries desta semana face ao mínimo semanal.') + '</p>' + winClose],
    ['calendar', goldOpen(L('Calendar', 'Calendário'), '', 'today:calendar') + ironCalendar() + winClose]
  ]);
  return h + '</main>' + nav('today');
}
/* Settings › Appearance: the colour sets. */
function goldPicker() {
  return '<b class="small">' + L('Colour set', 'Conjunto de cores') + '</b><div class="grid2" role="radiogroup" aria-label="' + L('Colour set', 'Conjunto de cores') + '">' + GOLD_SETS.map(function (g) {
    var on = g[0] === goldSet();
    return '<button class="btn2 gsw ' + (on ? 'on' : '') + '" role="radio" aria-checked="' + on + '" data-act="goldSet" data-v="' + g[0] + '"><i style="background:' + g[3] + '"></i>' + L(g[1], g[2]) + '</button>';
  }).join('') + '</div>';
}
