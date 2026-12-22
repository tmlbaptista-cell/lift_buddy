/* TODAY AT A GLANCE (all skins): last workout in one line, one tip for next time, three numbers and the calendar.
   Worked out on the phone from logged sessions: no AI key needed. Uses L() and the session helpers in iron.js. */
'use strict';

function daysSince(ts) { return Math.round((new Date(dayKey()).getTime() - new Date(dayKey(ts)).getTime()) / 864e5); }
/* Estimated one-rep max of the best set, so 60x10 counts as better than 60x8. Bodyweight sets compare by reps. */
function bestSet(en) {
  return en.sets.reduce(function (b, x) {
    var k = Number(x.kg) || 0, r = Number(x.reps) || 0, v = k ? k * (1 + r / 30) : r;
    return !b || v > b.v ? { v: v, kg: k, reps: r } : b;
  }, null);
}
function setText(b) { return b.kg ? kg(b.kg) + ' kg × ' + b.reps : b.reps + ' reps'; }

function lastSummary() {
  var s = S.sessions[S.sessions.length - 1]; if (!s) return null;
  var up = 0, down = 0, n = 0, top = null;
  s.entries.forEach(function (en) {
    var pr = lastEntry(en.ex, 1), a = bestSet(en), b = pr && bestSet(pr);
    if (!a || !b || !!pr.myo !== !!en.myo || !a.kg !== !b.kg) return;   // only compare like with like
    n++;
    if (a.v > b.v) { up++; var g = b.v ? a.v / b.v : 1; if (!top || g > top.g) top = { g: g, ex: en.ex, set: a }; }
    else if (a.v < b.v) down++;
  });
  var d = daysSince(s.date), when = d <= 0 ? L('today', 'hoje') : d === 1 ? L('yesterday', 'ontem') : L(d + ' days ago', 'há ' + d + ' dias');
  var text = !n ? L(sessionSets(s) + ' sets logged. Next time you\'ll see how you compare.', sessionSets(s) + ' séries registadas. Para a próxima já dá para comparar.')
    : up ? L(up + ' of ' + n + (n === 1 ? ' lift' : ' lifts') + ' stronger than last time' + (down ? ', ' + down + ' down' : '') + '.', up + ' de ' + n + (n === 1 ? ' exercício' : ' exercícios') + ' acima da última vez' + (down ? ', ' + down + ' abaixo' : '') + '.')
    : down ? L(down + ' of ' + n + (n === 1 ? ' lift' : ' lifts') + ' below last time. It happens.', down + ' de ' + n + (n === 1 ? ' exercício' : ' exercícios') + ' abaixo da última vez. Acontece.')
    : L('Same level as last time.', 'Ao mesmo nível da última vez.');
  return { head: L('Last workout', 'Último treino') + ' · ' + L('Plan ', 'Plano ') + s.plan + ', ' + when, text: text, best: top ? L('Best: ', 'Melhor: ') + exName(top.ex) + ' ' + setText(top.set) : '' };
}

/* One tip: the first rule that applies. */
function todayTip(p) {
  var s = S.sessions[S.sessions.length - 1];
  if (!s) return { text: L('Log your first workout. Pick weights that leave 1–2 reps in the tank.', 'Regista o primeiro treino. Escolhe pesos que deixem 1–2 reps de reserva.') };
  var off = daysSince(s.date);
  if (off >= 10) return { text: L(off + ' days off. Go about 10% lighter today and build back up.', off + ' dias parado. Hoje usa cerca de 10% menos e volta a subir.') };
  if (skin() !== 'iron') {   // Ironhouse already says this in its alert card
    var last = lastTrained(), main = [];
    p.items.forEach(function (it) { var e = S.exercises[it.ex]; if (e && main.indexOf(e.primary[0]) < 0) main.push(e.primary[0]); });
    var sore = main.filter(function (m) { return last[m] && Date.now() - last[m] < 48 * 3600e3; });
    if (sore.length && sore.length * 2 >= main.length) return { text: L('Most of Plan ' + p.id + ' was trained in the last 48 h. Rest today or pick another plan.', 'Quase todo o Plano ' + p.id + ' foi treinado nas últimas 48 h. Descansa hoje ou escolhe outro plano.') };
  }
  var tagged = function (list) { return p.items.filter(function (it) { return S.exercises[it.ex] && list.indexOf(it.tag) >= 0; })[0]; }, it;
  if ((it = tagged(['hold', 'retry']))) return { text: L('Stay at ' + kg(it.kg) + ' kg on ' + exName(it.ex) + ' and get every set to ' + it.repLo + ' reps.', 'Mantém ' + kg(it.kg) + ' kg em ' + exName(it.ex) + ' e chega às ' + it.repLo + ' reps em todas as séries.') };
  if ((it = tagged(['up']))) return { text: L('Go up to ' + kg(it.kg) + ' kg on ' + exName(it.ex) + '. You earned it.', 'Sobe para ' + kg(it.kg) + ' kg em ' + exName(it.ex) + '. Mereceste.') };
  var pl = plannedPerMuscle(), low = Object.keys(MUSCLES).filter(function (m) { return pl[m] < MUSCLES[m][0]; }).sort(function (a, b) { return pl[a] / MUSCLES[a][0] - pl[b] / MUSCLES[b][0]; })[0];
  if (low) return { text: pl[low] < 1 ? L('Your plans don\'t train ' + low + ' yet. Aim for ' + MUSCLES[low][0] + ' sets a week.', 'Os teus planos ainda não treinam ' + trText(low) + '. Aponta para ' + MUSCLES[low][0] + ' séries por semana.') : L('Your plans give ' + low + ' about ' + Math.round(pl[low]) + ' sets a week. Aim for ' + MUSCLES[low][0] + '.', 'Os teus planos dão cerca de ' + Math.round(pl[low]) + ' séries por semana a ' + trText(low) + '. Aponta para ' + MUSCLES[low][0] + '.'), href: '#volume', label: L('Fix it', 'Ajustar') };
  return { text: L('Try for one more rep than last time on your first lift.', 'Tenta mais uma rep do que da última vez no primeiro exercício.') };
}

function vGlance(p) {
  var sum = lastSummary(), tip = todayTip(p), ws = weekStart(), cur = sessionsBetween(ws, Infinity), st = ironStreak();
  var tile = function (v, l) { return '<div><b class="num">' + v + '</b><span>' + l + '</span></div>'; };
  var h = '<section class="card glance" aria-label="' + L('At a glance', 'Resumo') + '">';
  if (sum) h += '<div class="gsum"><span class="small muted">' + esc(sum.head) + '</span><p><b>' + esc(sum.text) + '</b></p>' + (sum.best ? '<p class="small">' + esc(sum.best) + '</p>' : '') + '</div>';
  h += '<div class="gtip"><span class="grow"><b>' + L('Tip', 'Dica') + '</b> ' + esc(tip.text) + '</span>' + (tip.href ? '<a class="btn2 sm" href="' + tip.href + '">' + tip.label + '</a>' : '') + '</div>';
  if (sum) h += '<div class="gstats">' + tile(st, st === 1 ? L('week in a row', 'semana seguida') : L('weeks in a row', 'semanas seguidas')) + tile(sumOf(cur, sessionSets), L('sets this week', 'séries esta semana')) + tile(ironNum(sumOf(cur, sessionVolume)), L('kg this week', 'kg esta semana')) + '</div>';
  return h + '</section>';
}
