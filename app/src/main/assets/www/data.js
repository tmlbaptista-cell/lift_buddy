/* Swole Mates — starting data and per-skin wording. */
'use strict';

var MUSCLES = {
  'Quads': [10, 12, 20], 'Hamstrings': [10, 12, 20], 'Glutes': [10, 12, 20], 'Calves': [10, 12, 20],
  'Chest': [10, 12, 20], 'Lats': [10, 12, 20], 'Upper back': [10, 12, 20], 'Front delts': [6, 8, 16],
  'Side delts': [10, 12, 20], 'Rear delts': [10, 12, 20], 'Biceps': [10, 12, 20], 'Triceps': [10, 12, 20],
  'Traps': [6, 8, 16], 'Lower back': [4, 6, 10], 'Abs': [6, 8, 16]
};
var LOWER = ['Quads', 'Hamstrings', 'Glutes', 'Calves', 'Lower back'];

// id: [name, primary[], secondary[], kind, repLo, repHi, startKg, step, tip]
var EXERCISES = {
  bench:    ['Bench press', ['Chest'], ['Triceps', 'Front delts'], 'compound', 6, 8, 40, 2.5, 'Shoulder blades pinned back, feet planted. Lower to mid-chest, press up and slightly back.'],
  ohp:      ['Shoulder press', ['Front delts'], ['Triceps', 'Side delts'], 'compound', 8, 12, 20, 2.5, 'Brace your abs, press straight up, finish with biceps by your ears.'],
  lateral:  ['Lateral raise', ['Side delts'], [], 'iso', 12, 20, 7.5, 1.25, 'Lead with the elbows, stop at shoulder height, lower slowly.'],
  pushdown: ['Triceps pushdown', ['Triceps'], [], 'iso', 10, 15, 15, 2.5, 'Elbows glued to your sides. Squeeze at the bottom.'],
  crunch:   ['Cable crunch', ['Abs'], [], 'iso', 10, 15, 25, 2.5, 'Curl your ribs toward your hips; hips stay still.'],
  hipthrust:['Hip thrust', ['Glutes'], ['Hamstrings'], 'compound', 8, 12, 100, 5, 'Chin tucked, ribs down, drive through the heels and pause at the top.'],
  squat:    ['Back squat', ['Quads'], ['Glutes', 'Lower back'], 'compound', 6, 8, 80, 2.5, 'Brace, sit between your heels, knees track over toes, stand up tall.'],
  legcurl:  ['Leg curl', ['Hamstrings'], [], 'iso', 10, 15, 40, 2.5, 'Hips pressed into the pad. Control the way back.'],
  calf:     ['Calf raise', ['Calves'], [], 'iso', 12, 20, 60, 5, 'Full stretch at the bottom, pause, then all the way up.'],
  pulldown: ['Lat pulldown', ['Lats'], ['Biceps', 'Rear delts'], 'compound', 8, 12, 55, 2.5, 'Lean back slightly, pull elbows down to your ribs, chest up.'],
  row:      ['Seated row', ['Upper back'], ['Lats', 'Rear delts', 'Biceps'], 'compound', 8, 12, 50, 2.5, 'Tall chest, pull to the belly, squeeze the shoulder blades.'],
  rdl:      ['Romanian deadlift', ['Hamstrings'], ['Glutes', 'Lower back'], 'compound', 6, 10, 60, 2.5, 'Soft knees, push hips back, bar close to the legs, flat back.'],
  hammer:   ['Hammer curl', ['Biceps'], [], 'iso', 10, 15, 10, 1, 'Thumbs up, elbows still, no swinging.'],
  revfly:   ['Reverse fly', ['Rear delts'], ['Upper back'], 'iso', 12, 20, 7.5, 1.25, 'Slight bend in the elbows, sweep the arms wide and back.'],
  legpress: ['Leg press', ['Quads'], ['Glutes'], 'compound', 8, 12, 120, 5, 'Feet shoulder-width, lower until hips start to tuck, push through mid-foot.'],
  legext:   ['Leg extension', ['Quads'], [], 'iso', 10, 15, 40, 2.5, 'Pause at the top, lower under control.'],
  seatcalf: ['Seated calf raise', ['Calves'], [], 'iso', 12, 20, 30, 2.5, 'Long pause in the stretch.'],
  shrug:    ['Cable shrug', ['Traps'], [], 'iso', 10, 15, 30, 2.5, 'Shoulders straight up to the ears, hold a second.'],
  dips:     ['Dips', ['Chest'], ['Triceps', 'Front delts'], 'compound', 6, 12, 0, 2.5, 'Lean forward a little, go down until a stretch in the chest.'],
  incline:  ['Incline dumbbell press', ['Chest'], ['Front delts', 'Triceps'], 'compound', 8, 12, 20, 2, 'Bench at about 30°, lower to the upper chest.'],
  pullup:   ['Pull-up', ['Lats'], ['Biceps'], 'compound', 5, 10, 0, 2.5, 'Start from a dead hang, chest to the bar.'],
  facepull: ['Face pull', ['Rear delts'], ['Traps'], 'iso', 12, 20, 15, 2.5, 'Pull the rope to your forehead, elbows high.'],
  curl:     ['Cable curl', ['Biceps'], [], 'iso', 10, 15, 15, 2.5, 'Elbows still, squeeze at the top.'],
  skull:    ['Overhead triceps extension', ['Triceps'], [], 'iso', 10, 15, 15, 2.5, 'Elbows point forward, full stretch behind the head.']
};

// [id, name, [[ex, setsMin, setsMax], ...]]
var PLANS = [
  ['A', 'Push', [['bench', 3, 3], ['ohp', 2, 4], ['lateral', 2, 4], ['pushdown', 2, 3], ['crunch', 2, 3]]],
  ['B', 'Legs', [['hipthrust', 2, 4], ['squat', 3, 3], ['legcurl', 2, 3], ['calf', 3, 3]]],
  ['C', 'Pull', [['pulldown', 3, 4], ['row', 3, 4], ['rdl', 3, 3], ['hammer', 2, 3], ['revfly', 2, 3]]]
];

/* Wording per skin. {x} placeholders are filled in by T(). 'classic' is the neutral fallback wording, not a skin. */
var STR = {
  classic: {
    appName: 'Swole Mates', today: 'Today', plans: 'Plans', stats: 'Stats',
    line: 'Plan {id} today: {name}. Let\'s gooo!', restLine: 'Rest day. Plan {id} waits for tomorrow.',
    kicker: 'Up next', start: 'LET\'S GOOO', notToday: 'Not today', undo: 'Wait, I\'ll train (undo)',
    week: 'This week', weekOf: '{n} of {t} workouts', nextUp: 'After that: {list}',
    restTitle: 'Rest', saveEx: 'SAVE {ex}', finish: 'FINISH WORKOUT', finishEarly: 'Finish early',
    setOf: 'Set {n} of at least {min}.', oneMore: '{n} sets done. One more? Up to {max}.', allDone: 'All sets done. Save it!',
    deloadTitle: '{ex} is struggling', deloadBody: 'You missed {lo}–{hi} reps at {kg} kg two sessions in a row.',
    deloadQ: 'What now?', deloadA: 'Go lighter: {kg} kg', deloadAsub: '−12.5%, then climb back up', deloadB: 'One more try at {kg} kg', deloadBsub: 'Bad day? Repeat the same weight', send: 'CONFIRM',
    statsTitle: 'Progress', setsWeek: 'Sets per muscle this week', bw: 'Bodyweight', changes: 'Recent changes',
    coach: 'Coach', ask: 'ASK THE COACH', saved: 'Saved', doneTitle: 'Workout saved. Nice one!'
  },
  mates: {
    appName: 'SWOLE MATES 95', today: 'Today', plans: 'Plans', stats: 'Stats',
    line: 'Tonight\'s date is… Plan {id}: {name} ♥', restLine: 'No date tonight… Plan {id} will wait 🌙',
    kicker: 'Tonight\'s date is…', start: 'Go on the date ♥', notToday: 'Not tonight', undo: 'Wait, I changed my mind (undo)',
    week: 'This week', weekOf: '{n} of {t} dates', nextUp: 'NEXT WEEK ON… {list}',
    restTitle: 'Rest… let the tension build', saveEx: 'Save {ex} ♥', finish: 'END THE DATE ♥', finishEarly: 'Leave early',
    setOf: 'Don\'t leave yet! Set {n} of at least {min}.', oneMore: 'One more set? Still {n} of up to {max}.', allDone: 'Perfect chemistry. Save it ♥',
    deloadTitle: '💌 A late-night text from {ex}', deloadBody: '"We planned {lo}–{hi} reps at {kg} kg… twice it didn\'t happen. Can we take it slower?"',
    deloadQ: 'Your reply', deloadA: '"Okay, {kg} kg ♥"', deloadAsub: '−12.5%, then build back up together', deloadB: '"One more chance at {kg}"', deloadBsub: 'Bad day? Retry the same weight', send: 'SEND REPLY ♥',
    statsTitle: 'Chemistry report', setsWeek: 'Sets per muscle this week', bw: 'Bodyweight', changes: 'Who chose whom',
    coach: 'Coach', ask: 'ASK THE MATCHMAKER', saved: 'Saved', doneTitle: 'What a date. See you next episode ♥'
  },
  kinetic: {
    appName: 'KINETIC', today: 'Today', plans: 'Routines', stats: 'Progress',
    kicker: 'Up next', start: 'Start Session', notToday: 'Rest today', undo: 'Train today after all',
    week: 'Weekly goal', weekOf: '{n} / {t} sessions', nextUp: 'Then: {list}',
    restTitle: 'Liquid rest', saveEx: 'Save {ex}', finish: 'Finish session', finishEarly: 'Finish early',
    setOf: 'Set {n} of at least {min}.', oneMore: '{n} sets logged. One more? Up to {max}.', allDone: 'All sets logged. Save it.',
    deloadTitle: '{ex} has stalled', deloadBody: 'Below {lo}–{hi} reps at {kg} kg two sessions running.',
    deloadQ: 'Next session', deloadA: 'Reset to {kg} kg', deloadAsub: '−12.5%, then build back up', deloadB: 'Retry {kg} kg', deloadBsub: 'Off day? Same weight again', send: 'Confirm',
    statsTitle: 'Progress', setsWeek: 'Muscle volume split', bw: 'Bodyweight', changes: 'Load changes',
    coach: 'Coach', ask: 'Ask the coach', saved: 'Logged', doneTitle: 'Session logged.'
  },
  iron: {
    appName: 'Ironhouse', today: 'Today', plans: 'Plans', stats: 'Progress',
    kicker: 'Up next', start: 'Start workout', notToday: 'Rest today', undo: 'Train today after all',
    restTitle: 'Rest', saveEx: 'Save {ex}', finish: 'Finish workout', send: 'Confirm',
    ask: 'Ask the coach', doneTitle: 'Workout saved.'
  },
  gold: {
    appName: 'Goldtab', kicker: 'Up next', start: 'Start workout', notToday: 'Rest today', undo: 'Train today after all',
    restTitle: 'Rest', saveEx: 'Save {ex}', finish: 'Finish workout', send: 'Confirm', ask: 'Ask the coach', doneTitle: 'Workout saved.'
  }
};
STR.bumper = Object.assign({}, STR.gold, { appName: 'Bumper' });
STR.haiku = Object.assign({}, STR.gold, { appName: 'Haiku Next' });

var SKINS = [
  ['bumper', 'Bumper', '3D studio · real plates', 'radial-gradient(circle at 50% 50%,#C9CDD2 0 9%,#8E0F1A 9.5% 22%,#D81F2C 22.5% 45%,transparent 45.5%) 0 50%/40px 40px no-repeat,radial-gradient(circle at 50% 50%,#C9CDD2 0 9%,#1238A0 9.5% 22%,#1D50D3 22.5% 45%,transparent 45.5%) 50% 50%/40px 40px no-repeat,radial-gradient(circle at 50% 50%,#C9CDD2 0 9%,#DDA900 9.5% 22%,#F7C80A 22.5% 45%,transparent 45.5%) 100% 50%/40px 40px no-repeat,#E9E9E6'],
  ['mates', 'Swole Mates', 'vaporwave desktop', 'linear-gradient(125deg,#b5f5f5,#c6d4ff 50%,#e0c3fc)'],
  ['kinetic', 'Kinetic', 'frosted glass · 3D', 'radial-gradient(circle at 25% 30%,#A7F3D0,transparent 55%),radial-gradient(circle at 80% 70%,#BAE6FD,transparent 55%),#F5F7FB'],
  ['iron', 'Ironhouse', 'bold cards · charts', 'linear-gradient(90deg,#F2655A 0 25%,#6461EE 25% 50%,#B9EDF6 50% 75%,#F6CF5E 75%)'],
  ['gold', 'Goldtab', '90s desktop · 4 colours', 'linear-gradient(90deg,#FFD21F 0 58%,transparent 58%) top/100% 34% no-repeat,linear-gradient(#D8D8D8,#D8D8D8) bottom/100% 66% no-repeat,#336699'],
  ['haiku', 'Haiku Next', 'modern BeOS · 3 schemes', 'linear-gradient(180deg,#FFE15A,#F5B400) 0 0/52% 38% no-repeat,linear-gradient(#F8FAFD,#F8FAFD) 0 100%/100% 62% no-repeat,#315A87']
];

var COACH_MODES = [
  ['today', "Today's workout", ["I'm tired today", 'Only 20 min left', 'Something hurts', 'Felt too easy']],
  ['next', 'Next session', ["I've stalled", 'Recovering badly', 'Push me harder']],
  ['plan', 'My plan', ['Is my volume right?', 'Shorter sessions', 'Bring up my weak points']],
  ['import', 'Paste a plan', []]
];
var COACH_BTN = { today: ['USE TODAY', 'USING TODAY ✓'], next: ['SET AS TARGET', 'TARGET SET ✓'], plan: ['CHANGE PLAN', 'PLAN CHANGED ✓'] };

/* Equipment: sets the default weight step. 'plates' = smallest plate pair you can add. */
var EQUIP = {
  barbell:   ['Barbell / plates', 2.5, '1.25 kg plate each side'],
  dumbbell:  ['Dumbbells', 2, 'next dumbbell up'],
  cable:     ['Cable machine', 2.5, 'next pin on the stack'],
  machine:   ['Machine', 5, 'next pin / plate'],
  smith:     ['Smith machine', 2.5, '1.25 kg plate each side'],
  kettlebell:['Kettlebell', 4, 'next kettlebell'],
  bodyweight:['Bodyweight (+ added)', 2.5, 'added weight, belt or vest'],
  band:      ['Band', 1, 'next band']
};
var EQUIP_DEFAULT = { bench: 'barbell', ohp: 'dumbbell', lateral: 'dumbbell', pushdown: 'cable', crunch: 'cable', hipthrust: 'barbell', squat: 'barbell', legcurl: 'machine', calf: 'machine', pulldown: 'cable', row: 'cable', rdl: 'barbell', hammer: 'dumbbell', revfly: 'dumbbell', legpress: 'machine', legext: 'machine', seatcalf: 'machine', shrug: 'cable', dips: 'bodyweight', incline: 'dumbbell', pullup: 'bodyweight', facepull: 'cable', curl: 'cable', skull: 'cable' };
