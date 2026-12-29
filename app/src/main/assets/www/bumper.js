/* BUMPER skin: a clean studio with one 3D object per page, drawn by bumper3d.js behind the app's windows.
   Today = the muscles you're about to train, Workout = your weight on the real equipment, Progress = weeks as stacks,
   Plans = one plate per plan. This file decides what the stage shows; every number comes from the saved data. */
'use strict';

/* Colours of competition plates: each plan keeps its own. g = ground, i = text on it, w = the big word, m = marks on white.
   d = the plan's colour on OLED black, di = text on that, dw = the big word on black. */
var BM_PAL = [
  { g: '#D81F2C', i: '#FFFFFF', w: '#A20D1A', m: '#D81F2C', d: '#E0222F', di: '#FFFFFF', dw: '#B3121E' }, { g: '#1D50D3', i: '#FFFFFF', w: '#1238A0', m: '#1D50D3', d: '#3868F2', di: '#FFFFFF', dw: '#1E48C4' }, { g: '#F7C80A', i: '#141414', w: '#DDA900', m: '#946A00', d: '#FFCF14', di: '#141414', dw: '#C79500' },
  { g: '#0F7A45', i: '#FFFFFF', w: '#085A31', m: '#0F7A45', d: '#1FB868', di: '#07170E', dw: '#0E7A43' }, { g: '#1B1C1F', i: '#FFFFFF', w: '#34363B', m: '#1B1C1F', d: '#ECECE8', di: '#141414', dw: '#77787C' }, { g: '#E8590C', i: '#141414', w: '#C24200', m: '#C24200', d: '#FF7426', di: '#141414', dw: '#B94700' }
];
var BM_PLAIN = { g: '#E9E9E6', i: '#141414', w: '#141414', m: '#1D50D3', d: '#3868F2', di: '#FFFFFF', dw: '#FFFFFF' };
function bmDark() { return !!S.settings.oled; }
/* c = the plan's own colour, ci = text on it; on OLED black the ground is always pure black. */
function bmLook(b) { return bmDark() ? { g: '#000000', i: '#FFFFFF', w: b.dw, m: b.d, c: b.d, ci: b.di } : { g: b.g, i: b.i, w: b.w, m: b.m, c: b.g, ci: b.i }; }
function bmPal(p) { if (!p) return bmLook(BM_PLAIN); var i = 'ABCDEFGHIJ'.indexOf(p.id); return bmLook(BM_PAL[(i < 0 ? S.plans.indexOf(p) : i) % BM_PAL.length]); }
var BM_MOON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg>';
var BM_SUN = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/><circle cx="12" cy="12" r="8"/></svg>';
function bmName(s) { return lang() === 'pt' ? trText(s) : s; }
function bmOn() { return S.settings.atlas !== false; }

/* Muscle groups of the figure hit by some exercises. */
function bmGroups(ids) {
  var main = [], help = [], of = function (m) { return Object.keys(ATLAS_GROUPS).filter(function (k) { return ATLAS_GROUPS[k].m.indexOf(m) >= 0; })[0]; };
  ids.forEach(function (id) { var e = S.exercises[id]; if (!e) return; e.primary.forEach(function (m) { var g = of(m); if (g && main.indexOf(g) < 0) main.push(g); }); });
  ids.forEach(function (id) { var e = S.exercises[id]; if (!e) return; e.secondary.forEach(function (m) { var g = of(m); if (g && main.indexOf(g) < 0 && help.indexOf(g) < 0) help.push(g); }); });
  var back = main.filter(function (g) { return ATLAS_GROUPS[g].side === 'back'; }).length;
  return { main: main, help: help, back: back * 2 > main.length || (back * 2 === main.length && back > 0 && ATLAS_GROUPS[main[0]].side === 'back') };
}

/* ---------- the open space on top of a page ---------- */
function bmHero(kind, head, sub, more) {
  if (skin() !== 'bumper') return '';
  return '<section class="bhero b' + kind + '" data-b="' + kind + '"><div class="bread" role="status">' + (head ? '<b>' + head + '</b>' : '') + (sub ? '<span>' + sub + '</span>' : '') + '</div>' + (more || '') + '</section>';
}
function bmDot(c) { return '<i class="bdot" style="background:' + c + '"></i>'; }

/* ---------- TODAY ---------- */
function vTodayBumper() {
  var p = plan(S.next), resting = restingToday(), done = sessionsThisWeek(), per = S.settings.perWeek, ex = p.items.some(function (it) { return it.ex === ui.bmEx; }) ? ui.bmEx : null;
  var sets = p.items.reduce(function (a, it) { return a + it.setsMin; }, 0), head, sub;
  if (ui.bmMus) {
    var g = ATLAS_GROUPS[ui.bmMus], inf = atlasStatus().info[ui.bmMus];
    head = esc(ptAtlas(g.name)); sub = kg(Math.round(inf.sets * 10) / 10) + L(' of ', ' de ') + Math.round(inf.lo) + L(' sets this week', ' séries esta semana') + (inf.last ? ' · ' + bmAgo(inf.last) : '');
  } else if (ex) { var it = itemOf(p, ex); head = esc(exName(ex)); sub = esc(rx(it)); }
  else {
    var names = bmGroups(p.items.map(function (q) { return q.ex; })).main.map(function (k) { return ptAtlas(ATLAS_GROUPS[k].name); });
    head = names.length ? esc(names.join(', ')) : L('Nothing in this plan yet', 'Este plano ainda está vazio');
    sub = p.items.length + (p.items.length === 1 ? L(' exercise', ' exercício') : L(' exercises', ' exercícios')) + ' · ' + sets + '+ ' + L('sets', 'séries') + ' · ~' + planMinutes(p) + ' min';
  }
  var chip = function (id, name) { var on = !ui.bmMus && (id || null) === ex; return '<button class="btn2 sm ' + (on ? 'on' : '') + '" role="radio" aria-checked="' + on + '" data-act="bmEx" data-v="' + esc(id) + '">' + esc(name) + '</button>'; };
  var h = '<main class="screen"><div class="top"><b class="bbrand">Lift Buddy</b><span class="spacer"></span><button class="btn2 icon" data-act="oled" aria-label="' + (bmDark() ? L('Colour mode', 'Modo a cores') : L('OLED black mode', 'Modo preto OLED')) + '" aria-pressed="' + bmDark() + '">' + (bmDark() ? BM_SUN : BM_MOON) + '</button><button class="btn2 icon" data-act="coach" aria-label="' + esc(T('coach')) + '">' + IC.spark + '</button><a class="btn2 icon" href="#settings" aria-label="Settings">' + IC.gear + '</a></div>';
  h += '<h1 class="bsr">' + esc(bmName(p.name)) + '</h1>';
  h += bmHero('body', head, sub, p.items.length ? '<div class="tabs" role="radiogroup" aria-label="' + L('Show on the figure', 'Mostrar na figura') + '">' + chip('', L('All', 'Todos')) + p.items.map(function (q) { return chip(q.ex, exName(q.ex)); }).join('') + '</div>' : '');

  var b = '<div class="bplans" role="radiogroup" aria-label="Plan for today">' + S.plans.map(function (q, i) {
    var on = q === p; return '<button role="radio" aria-checked="' + on + '" class="' + (on ? 'on' : '') + '" style="--c:' + bmPal(q).c + ';--ci:' + bmPal(q).ci + '" data-act="pickPlan" data-i="' + i + '"><i>' + esc(q.id) + '</i><span>' + esc(q.name) + '</span></button>';
  }).join('') + '</div>';
  if (S.draft) b += '<a class="btn" href="#workout">' + L('Continue workout', 'Continuar treino') + '</a>';
  else if (resting) b += '<button class="btn" data-act="toggleRest">' + esc(T('undo')) + '</button>';
  else b += '<div class="row nowrap"><button class="btn grow" data-act="start"' + (p.items.length ? '' : ' disabled') + '>' + esc(T('start')) + '</button><button class="btn2 brest" data-act="toggleRest">' + esc(T('notToday')) + '</button></div>';
  var segs = ''; for (var k = 0; k < per; k++) segs += '<i class="' + (k < done ? 'on' : '') + '"></i>';
  b += '<div class="bweek"><span class="small">' + esc(T('week')) + '</span><span class="bsegs" role="progressbar" aria-label="' + esc(T('week')) + '" aria-valuenow="' + done + '" aria-valuemax="' + per + '">' + segs + '</span><b class="num small">' + done + ' / ' + per + '</b></div>';
  h += winList('today', [
    ['plan', pane('today:plan', resting ? L('Rest day', 'Dia de descanso') : L('Today: Plan ', 'Hoje: Plano ') + p.id, b)],
    ['summary', pane('today:summary', L('Summary', 'Resumo'), function () { return vGlance(p); })],
    ['trend', pane('today:trend', L('Totals', 'Totais'), function () { return trendBody(false); }, { side: L('8 weeks', '8 semanas') })],
    ['exercises', pane('today:exercises', L('Exercises', 'Exercícios'), function () { return exList(p, resting); })],
    ['calendar', pane('today:calendar', L('Calendar', 'Calendário'), ironCalendar)]
  ]);
  return h + '</main>' + nav('today');
}
function bmAgo(t) { var d = daysSince(t); return d <= 0 ? L('trained today', 'treinado hoje') : d === 1 ? L('trained yesterday', 'treinado ontem') : L('trained ' + d + ' days ago', 'treinado há ' + d + ' dias'); }

/* ---------- WORKOUT ---------- */
/* The weight on the stage: the next open set, or the last one done. */
function bmLoad() {
  var d = S.draft, p = d && curPlan(), id = d && d.active; if (!id || !d.ex[id]) return null;
  var it = itemOf(p, id), de = d.ex[id], e = S.exercises[id] || {}, open = de.sets.filter(function (s) { return !s.done; })[0] || de.sets[de.sets.length - 1] || { kg: 0 };
  return { id: id, kind: e.equip || 'machine', kg: Number(open.kg) || 0, reps: de.sets.filter(function (s) { return s.done; }).length, max: Math.max(40, (Number(e.startKg) || 0) * 2, (it ? it.kg : 0) * 2) };
}
function bmWorkoutHero() {
  if (skin() !== 'bumper') return '';
  var w = bmLoad(); if (!w) return bmHero('gear', L('Every exercise is done.', 'Todos os exercícios estão feitos.'), L('Finish the workout to save it.', 'Termina o treino para o guardar.'));
  if (w.kind === 'barbell' || w.kind === 'smith') {
    if (w.kg < 20) return bmHero('gear', L('Lighter than a 20 kg bar', 'Mais leve do que uma barra de 20 kg'), L('Use a lighter bar.', 'Usa uma barra mais leve.'));
    var s = platesPerSide(w.kg, 20), row = s.list.map(function (p) { return '<i class="bplate" style="background:' + PLATE_CSS[p] + ';color:' + (p === 15 || p === 5 || p === 1.25 ? '#141414' : '#fff') + '">' + kg(p) + '</i>'; }).join('');
    return bmHero('gear', '', (s.list.length ? L('Each side', 'De cada lado') : L('Just the 20 kg bar', 'Só a barra de 20 kg')), (row ? '<div class="bside" role="img" aria-label="' + L('Plates on each side: ', 'Discos de cada lado: ') + s.list.map(kg).join(', ') + ' kg">' + row + '</div>' : '') +
      '<p class="bnote">' + (s.list.length ? L('on a 20 kg bar', 'numa barra de 20 kg') : '') + (s.rest ? ' · ' + kg(s.rest) + L(' kg can\'t be loaded', ' kg não dá para carregar') : '') + '</p>');
  }
  return bmHero('gear', esc((EQUIP[w.kind] || EQUIP.machine)[0]), w.kind === 'bodyweight' && !w.kg ? L('No added weight', 'Sem peso extra') : w.kind === 'dumbbell' ? L('in each hand', 'em cada mão') : '');
}

/* ---------- PROGRESS ---------- */
/* The same weeks or months as the graph below, split by plan. Up to 15 discs in the tallest stack. */
function bmWeeks() {
  var unit = ui.trUnit === 'm' ? 'm' : 'w', met = ui.trMet || 'kg', b = trendBuckets(unit, 12), cols = b.map(function (x) { return { v: x[met], by: {} }; });
  S.sessions.forEach(function (s) {
    var at = new Date(s.date).getTime(), k = 11; while (k >= 0 && at < b[k].start) k--; if (k < 0) return;
    cols[k].by[s.plan] = (cols[k].by[s.plan] || 0) + (met === 'kg' ? sessionVolume(s) : met === 'sets' ? sessionSets(s) : 1);
  });
  var max = Math.max.apply(null, cols.map(function (c) { return c.v; })) || 1, one = met === 'n' ? Math.max(1, max / 15) : max / 15;
  cols.forEach(function (c) {
    c.discs = []; var sum = 0, put = 0;
    Object.keys(c.by).sort().forEach(function (id) { sum += c.by[id]; var to = Math.max(put, Math.round(sum / one)), p = S.plans.filter(function (q) { return q.id === id; })[0]; while (put < to) { c.discs.push(p ? bmPal(p).c : '#8C8E92'); put++; } });
    if (c.v && !c.discs.length) c.discs.push('#8C8E92');
  });
  var sel = ui.trSel != null && ui.trSel < 12 ? ui.trSel : b[11][met] ? 11 : 10;
  return { cols: cols, sel: sel, unit: unit, met: met, b: b };
}
function bmStatsHero() {
  if (skin() !== 'bumper') return '';
  var w = bmWeeks(), x = w.b[w.sel], c = w.cols[w.sel], ids = Object.keys(c.by).sort();
  var head = w.unit === 'm' ? trendDate(x.start, { month: 'long', year: 'numeric' }) : L('Week of ', 'Semana de ') + trendDate(x.start, { day: 'numeric', month: 'short' });
  return bmHero('tower', esc(head), ids.length ? ids.map(function (id) { var p = S.plans.filter(function (q) { return q.id === id; })[0]; return bmDot(p ? bmPal(p).c : '#8C8E92') + esc(p ? bmName(p.name) : L('Plan ', 'Plano ') + id) + ' ' + trendVal(c.by[id], w.met); }).join('<i class="bgap"></i>') : L('No workouts logged', 'Sem treinos registados'));
}

/* ---------- PLANS ---------- */
function bmPlansHero(p, i) {
  if (skin() !== 'bumper' || !p) return '';
  var sets = p.items.reduce(function (a, it) { return a + it.setsMin; }, 0), next = i === ((S.next % S.plans.length) + S.plans.length) % S.plans.length;
  return bmHero('plans', next ? L('Up next', 'A seguir') : '', p.items.length + (p.items.length === 1 ? L(' exercise', ' exercício') : L(' exercises', ' exercícios')) + ' · ' + sets + '+ ' + L('sets', 'séries') + ' · ~' + planMinutes(p) + ' min');
}

/* ---------- stage: what to show for this page ---------- */
var bm = { el: null, word: null, route: '', key: '' };
function bmState() {
  var r = (location.hash || '#today').slice(1).split('/'), p = plan(S.next), w;
  if (r[0] === 'workout' && S.draft) {
    p = curPlan(); w = bmLoad();
    return { mode: 'gear', pal: bmPal(p), word: w ? (w.kind === 'bodyweight' ? (w.kg ? '+' + kg(w.kg) : 'BW') : kg(w.kg)) : L('Done', 'Feito'), gear: w, label: w ? exName(w.id) + ', ' + kg(w.kg) + ' kg' : '' };
  }
  if (r[0] === 'stats') { w = bmWeeks(); return { mode: 'tower', pal: bmLook(BM_PLAIN), word: ironNum(w.b[w.sel][w.met]), unit: w.met === 'kg' ? 'kg' : '', weeks: w, label: L('Training weeks as stacks. Tap a stack to read it.', 'Semanas de treino em pilhas. Toca numa pilha para a ler.') }; }
  if (r[0] === 'plans') { var i = Math.min(ui.planTab, S.plans.length - 1); p = S.plans[i]; return { mode: 'plans', pal: bmPal(p), word: p ? bmName(p.name) : '', sel: i, label: L('Your plans as plates. Swipe to switch.', 'Os teus planos em discos. Desliza para mudar.') }; }
  if (r[0] === 'how' && S.exercises[r[1]]) { p = S.draft ? curPlan() : p; return { mode: 'body', pal: bmPal(p), word: '', ids: [r[1]], near: true, view: 'how' + r[1], label: L('Muscles used', 'Músculos usados') }; }
  if (r[0] === 'today' || r[0] === '') {
    var ex = p.items.some(function (it) { return it.ex === ui.bmEx; }) ? ui.bmEx : null;
    return { mode: 'body', pal: bmPal(p), word: bmName(p.name), ids: ex ? [ex] : p.items.map(function (it) { return it.ex; }), near: !!ex, mus: ui.bmMus, view: p.id + ':' + (ui.bmMus || ex || ''), label: L('Muscles trained by this plan. Drag to turn, tap a muscle to see its sets.', 'Músculos treinados neste plano. Arrasta para rodar, toca num músculo para ver as séries.') };
  }
  return { mode: '', pal: bmLook(BM_PLAIN), word: '' };
}
/* The big word behind the object, as wide as the screen allows. While you rest it counts down. */
function bmWord(text, unit) {
  var k = text + '|' + (unit || '') + '|' + window.innerWidth + '|' + bm.h + '|' + bm.fonts; if (k === bm.key) return; bm.key = k;
  var w = bm.word; w.textContent = text; if (unit) { var u = document.createElement('small'); u.textContent = unit; w.appendChild(u); }
  if (!text) return;
  w.style.fontSize = '100px'; var room = Math.min(window.innerWidth, 620) - 32, r = document.createRange(), wide; r.selectNodeContents(w); wide = r.getBoundingClientRect().width || 1;
  w.style.fontSize = Math.max(34, Math.min(room / wide * 100, bm.h * 0.42, 210)).toFixed(1) + 'px';
}
function bmRest() { var s = Math.max(0, Math.ceil((ui.rest.end - Date.now()) / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
function bmBuild() {
  var el = document.createElement('div'); el.id = 'bstage'; el.innerHTML = '<div class="bword" aria-hidden="true"></div><div class="bgl"></div><div class="bfade" aria-hidden="true"></div>';
  document.body.insertBefore(el, document.getElementById('app')); bm.el = el; bm.word = el.firstChild;
  if (document.fonts && document.fonts.load) document.fonts.load('900 expanded 40px Archivo', '25 KG').then(function () { bm.fonts = 1; bumperSync(); }, function () { bm.fonts = 2; bumperSync(); }); else bm.fonts = 1;
}
/* Called after every render. */
function bumperSync() {
  var body = document.body;
  if (skin() !== 'bumper') { body.removeAttribute('data-b'); if (bm.el) { Stage3D.pause(); bm.el.style.display = 'none'; } return; }
  if (!bm.el) bmBuild();
  bm.el.style.display = '';
  var s = bmState(), P = s.pal, hero = document.querySelector('.bhero'), st = body.style;
  body.setAttribute('data-b', s.mode || 'none');
  st.setProperty('--ground', P.g); st.setProperty('--gink', P.i); st.setProperty('--word', P.w); st.setProperty('--mark', P.m); st.setProperty('--accent', P.m); st.setProperty('--pc', P.c); st.setProperty('--pci', P.ci);
  if (!s.mode || !hero) { bm.live = false; Stage3D.pause(); bm.key = ''; bm.word.textContent = ''; return; }
  bm.live = true;
  var bottom = hero.offsetTop + hero.offsetHeight, over = hero.offsetHeight - (hero.firstChild ? hero.firstChild.offsetTop - hero.offsetTop : 0), top = hero.offsetTop;
  bm.el.lastChild.style.height = Math.round(over + 56 + (s.mode === 'body' ? 90 : 14)) + 'px'; bm.el.lastChild.style.setProperty('--solid', (over + 50) + 'px');
  bm.h = bottom; bm.el.style.height = (bottom + 56) + 'px';
  bmWord(ui.rest && s.mode === 'gear' ? bmRest() : s.word, ui.rest ? '' : s.unit);
  bmScroll();
  if (!bmOn()) { Stage3D.pause(); return; }
  bmLibs(s.mode === 'body', function () { bmDraw(top, over + 56); });
}
function bmDraw(top, under) {
  if (skin() !== 'bumper' || !bmOn() || !bm.live || !bm.fonts) return;
  if (!Stage3D.init(bm.el.children[1], {
    muscle: function (m) { ui.bmMus = m && m !== ui.bmMus && (location.hash || '#today') === '#today' ? m : null; if ((location.hash || '#today') === '#today') { ui.bmEx = null; render(); } },
    week: function (i) { ui.trSel = i; render(); },
    plan: function (i) { if (i !== ui.planTab) { ui.planTab = i; render(); } },
    swipe: function (d) { var n = S.plans.length; ui.planTab = (Math.min(ui.planTab, n - 1) + d + n) % n; render(); }
  })) return;   // no WebGL on this phone: the page works without the picture
  var s = bmState(), P = s.pal, calm = !S.settings.motion || !!(window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches);
  Stage3D.dark(bmDark(), s.mode === 'tower' ? '#8E96A8' : P.c); Stage3D.still(calm); Stage3D.label(s.label);
  var word = s.word && s.mode !== 'body' ? bm.word.offsetHeight * (s.mode === 'gear' ? (s.gear && /cable|machine|bodyweight/.test(s.gear.kind) ? 0.8 : 0.5) : s.mode === 'tower' ? 0.55 : 0.3) : 0;
  Stage3D.size(window.innerWidth, bm.h + 56, top + word, s.mode === 'body' ? under + 10 : s.mode === 'gear' ? under + 28 : under + 8);
  if (s.mode === 'body') {
    if (!Stage3D.hasFigure()) { if (!Atlas.source) return; Stage3D.figure(Atlas.source()); }
    var g = s.mus ? { main: [s.mus], help: [], back: ATLAS_GROUPS[s.mus].side === 'back' } : bmGroups(s.ids);
    Stage3D.body({ main: g.main, help: g.help, back: g.back, near: s.near && g.main.length > 0, view: s.view + g.back, colour: P.c });
  } else if (s.mode === 'gear') { if (s.gear) Stage3D.equipment({ id: s.gear.id, kind: s.gear.kind, kg: s.gear.kg, reps: s.gear.reps, max: s.gear.max, colour: P.c }); }
  else if (s.mode === 'tower') Stage3D.weeks({ cols: s.weeks.cols.map(function (c) { return { discs: c.discs }; }), sel: s.weeks.sel, colour: P.g });
  else if (s.mode === 'plans') Stage3D.plans({ items: S.plans.map(function (p) { return { top: L('PLAN ', 'PLANO ') + p.id, bottom: bmName(p.name).toUpperCase().slice(0, 14), colour: bmPal(p).c }; }), sel: s.sel, colour: P.g });
  bmScroll();
}
/* Three.js first; the 5 MB figure only for the pages that show it. */
function bmLibs(figure, cb) {
  loadScript('vendor/three.min.js', function () { return !!window.THREE; }, function () {
    if (!figure || Stage3D.hasFigure() || Atlas.isReady()) { cb(); return; }
    loadScript('vendor/atlas-model.js', function () { return !!window.ATLAS_MODEL || Atlas.decoded(); }, cb);
  });
}
/* The stage slides away under the windows and stops drawing once it's covered. */
function bmScroll() {
  if (!bm.live || !bm.el) return;
  var y = Math.max(0, window.scrollY), t = Math.min(1, y / Math.max(1, bm.h * 0.9));
  bm.el.style.transform = 'translate3d(0,' + (-y * 0.5).toFixed(1) + 'px,0)'; bm.el.style.opacity = (1 - t * t).toFixed(3);
  if (t >= 1) Stage3D.pause(); else if (bmOn()) Stage3D.resume();
}
window.addEventListener('scroll', function () { if (bm.live && !bm.wait) { bm.wait = true; requestAnimationFrame(function () { bm.wait = false; if (skin() === 'bumper') bmScroll(); }); } }, { passive: true });
window.addEventListener('resize', function () { clearTimeout(bm.rs); bm.rs = setTimeout(function () { if (typeof S !== 'undefined' && S && skin() === 'bumper') bumperSync(); }, 80); });
setInterval(function () {
  if (typeof S === 'undefined' || !S || skin() !== 'bumper' || !bm.live || document.body.getAttribute('data-b') !== 'gear') return;
  if (ui.rest) { bm.resting = true; bmWord(bmRest()); } else if (bm.resting) { bm.resting = false; bmWord(bmState().word); }
}, 250);

var BM_ACT = { bmEx: function (el) { ui.bmMus = null; ui.bmEx = el.dataset.v || null; render(); } };
