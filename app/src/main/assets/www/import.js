/* Swole Mates: paste a whole routine, get plans.
 *
 * Paste anything (a routine from a trainer, a note, a spreadsheet, another
 * app's export, in any language) and the AI turns it into plans: every
 * exercise matched to the library or created with its muscles and
 * equipment, plus sets, reps, weight, rest and myo-reps. You see a preview
 * first; one tap applies all of it.
 *
 * Pasting JSON in the same shape skips the AI entirely.
 */
'use strict';

var IMPORT_MAX_PLANS = 7;
var IMPORT_MAX_ITEMS = 16;

/* The prompt: what to extract, in what shape, mapped onto this app. */
function importPrompt(text, how) {
  var lib = Object.keys(S.exercises).map(function (id) {
    var e = S.exercises[id];
    return id + ' = ' + e.name + ' (' + e.primary.join('/') + ', ' + (e.equip || '') + ')';
  }).join('; ');
  var current = S.plans.map(function (p) {
    return p.id + ' "' + p.name + '": ' + p.items.map(function (it) { return exName(it.ex); }).join(', ');
  }).join(' | ');
  return 'You turn a lifter\'s pasted training program into structured plans for a workout-logging app.\n' +
    'The pasted text can be in any language (often Portuguese), any format (lists, tables, notes, another app\'s export).\n' +
    'Extract EVERY training day as a plan and EVERY exercise in it, in order. Do not drop, merge or invent exercises. ' +
    'Warm-ups and cardio are skipped (mention them in "notes").\n' +
    'Rules:\n' +
    '- "exercise": the id of a matching library exercise when it is the same movement (match by meaning across languages, e.g. "Puxada à frente" = pulldown, "Agachamento" = squat, "Supino" = bench press, "Elevação lateral" = lateral). Otherwise null and fill "new".\n' +
    '- "new" (only when exercise is null): {"name": the user\'s own name for it (max 40 chars), "primary": [1-2 muscles], "secondary": [0-3 muscles], "kind": "compound"|"iso", "equip": one of ' + Object.keys(EQUIP).join('|') + '}. Muscles must come from: ' + Object.keys(MUSCLES).join(', ') + '.\n' +
    '- Sets: "4x10" → setsMin 4, setsMax 4, repLo 10, repHi 10. "3-4 x 8-12" → 3,4,8,12. "3x12/10/8" → setsMin 3, setsMax 3, repLo 8, repHi 12. "AMRAP"/"to failure" → repLo 8, repHi 15. Missing → 3 sets, 8-12 reps (compound) or 10-15 (isolation).\n' +
    '- "kg": the working weight if given (convert lb to kg, round to 0.5), else null. "rest": seconds if given (e.g. "90s", "1:30", "2 min"), else null.\n' +
    '- "myo": true only when the text says myo-reps / rest-pause, and only for isolation exercises.\n' +
    '- "note": tempo, technique or cues from the text for that exercise (max 80 chars), else "".\n' +
    '- Plan "id": the day\'s letter or number if given (A, B, Day 1 → A…), else null. "name": a short name (max 24 chars), e.g. "Push", "Pernas", "Upper A".\n' +
    '- "perWeek": training days per week if stated, else null.\n' +
    'Library: ' + lib + '\n' +
    'Current plans (for context; the user chose to ' + (importHow(how) === 'replace' ? 'REPLACE them all' : 'add/update by plan letter') + '): ' + current + '\n' +
    'Reply ONLY with JSON: {"summary": string (one sentence, in the user\'s language), "perWeek": number|null, "notes": [string], ' +
    '"plans": [{"id": string|null, "name": string, "items": [{"exercise": string|null, "new": object|null, "setsMin": number, "setsMax": number, "repLo": number, "repHi": number, "kg": number|null, "rest": number|null, "myo": boolean, "note": string}]}]}\n' +
    'At most ' + IMPORT_MAX_PLANS + ' plans and ' + IMPORT_MAX_ITEMS + ' exercises per plan.\n' +
    'Pasted program:\n"""\n' + String(text).slice(0, 20000) + '\n"""';
}

/* "replace" unless the user picked "merge". */
function importHow(how) { return how === 'merge' ? 'merge' : 'replace'; }

function _int(v, lo, hi, d) { var n = Math.round(Number(v)); return isFinite(n) && n >= lo ? Math.min(hi, n) : d; }

/* Turn the model's (or pasted) JSON into a checked preview. Never touches S. */
function importNormalize(raw) {
  var out = { summary: String(raw.summary || '').slice(0, 300), perWeek: null, notes: [], plans: [], warnings: [] };
  if (raw.perWeek != null) { var pw = _int(raw.perWeek, 1, 7, null); if (pw) out.perWeek = pw; }
  (Array.isArray(raw.notes) ? raw.notes : []).slice(0, 8).forEach(function (n) { if (n) out.notes.push(String(n).slice(0, 160)); });
  var newByName = {};
  (Array.isArray(raw.plans) ? raw.plans : []).slice(0, IMPORT_MAX_PLANS).forEach(function (rp, pi) {
    var items = [];
    (Array.isArray(rp.items) ? rp.items : []).slice(0, IMPORT_MAX_ITEMS).forEach(function (ri) {
      if (!ri) return;
      var id = ri.exercise ? findEx(ri.exercise) : null, nw = null;
      if (!id) {
        var n = ri['new'] || {}, name = String(n.name || ri.name || ri.exercise || '').trim().slice(0, 40);
        if (!name) return;
        id = findEx(name);   // the library may already have it by name
        if (!id) {
          var key = name.toLowerCase();
          nw = newByName[key] || {
            name: name,
            primary: (Array.isArray(n.primary) ? n.primary : []).filter(function (m) { return typeof m === 'string' && own(MUSCLES, m); }).slice(0, 2),
            secondary: (Array.isArray(n.secondary) ? n.secondary : []).filter(function (m) { return typeof m === 'string' && own(MUSCLES, m); }).slice(0, 3),
            kind: n.kind === 'iso' ? 'iso' : 'compound',
            equip: own(EQUIP, n.equip) ? n.equip : (n.kind === 'iso' ? 'machine' : 'barbell')
          };
          if (!nw.primary.length) { nw.primary = ['Chest']; out.warnings.push('"' + name + '": muscles unknown, set them in Settings › Exercise database.'); }
          newByName[key] = nw;
        }
      }
      var iso = nw ? nw.kind === 'iso' : S.exercises[id].kind === 'iso';
      var lo = _int(ri.repLo, 1, 50, iso ? 10 : 8), hi = _int(ri.repHi, 1, 50, iso ? 15 : 12);
      if (hi < lo) { var t = lo; lo = hi; hi = t; }
      var smin = _int(ri.setsMin, 1, 10, 3), smax = Math.max(smin, _int(ri.setsMax, 1, 10, smin));
      var kgv = ri.kg == null || ri.kg === '' ? null : Number(ri.kg);
      items.push({
        ex: nw ? null : id, newEx: nw, name: nw ? nw.name : exName(id),
        setsMin: smin, setsMax: smax, repLo: lo, repHi: hi,
        kg: kgv != null && isFinite(kgv) && kgv >= 0 && kgv <= 1000 ? Math.round(kgv * 2) / 2 : null,
        rest: ri.rest == null ? null : _int(ri.rest, 15, 600, null),
        myo: !!ri.myo && iso,
        note: String(ri.note || '').slice(0, 80)
      });
    });
    if (!items.length) return;
    var letter = String(rp.id || '').trim().toUpperCase().replace(/^(DAY|DIA|TREINO)\s*/, '');
    if (/^[1-9]$/.test(letter)) letter = String.fromCharCode(64 + Number(letter));
    if (!/^[A-Z]$/.test(letter)) letter = null;
    out.plans.push({ id: letter, name: String(rp.name || ('Plan ' + (pi + 1))).trim().slice(0, 24), items: items });
  });
  // Unique letters, in order; fill the gaps.
  var used = {};
  out.plans.forEach(function (p) { if (p.id && !used[p.id]) used[p.id] = 1; else p.id = null; });
  out.plans.forEach(function (p) { if (!p.id) { for (var c = 65; c < 91; c++) { var L = String.fromCharCode(c); if (!used[L]) { p.id = L; used[L] = 1; break; } } } });
  return out;
}

/* Pasted JSON in the import shape skips the AI. */
function importDirect(text) {
  var t = String(text).trim();
  if (t.charAt(0) !== '{') return null;
  try { var j = JSON.parse(t); return Array.isArray(j.plans) ? j : null; } catch (e) { return null; }
}

function importAsk() {
  var c = ui.coach, text = (c.importText || '').trim();
  c.err = ''; c.preview = null; c.importDone = false;
  if (text.length < 10) { c.err = 'Paste your program first (days, exercises, sets and reps).'; render(); return; }
  var direct = importDirect(text);
  if (direct) { c.preview = importNormalize(direct); if (!c.preview.plans.length) c.err = 'No plans with exercises found in that JSON.'; render(); return; }
  if (!aiKey()) { c.err = 'Reading a pasted program needs an AI key. Add one in Settings (Gemini has a free tier).'; render(); return; }
  c.loading = true; render();
  var tok = ++ai.gen;
  aiAsk(importPrompt(text, c.importHow), true, function (err, out) {
    if (tok !== ai.gen) return;
    c.loading = false;
    if (err) { c.err = err; render(); return; }
    var raw = null;
    try { raw = JSON.parse(String(out).replace(/^```(json)?/i, '').replace(/```\s*$/, '').trim()); } catch (e) {}
    if (!raw) { c.err = 'The AI replied in a format the app couldn\'t read. Try again (or a different model in Settings).'; render(); return; }
    c.preview = importNormalize(raw);
    if (!c.preview.plans.length) c.err = 'Couldn\'t find any training days with exercises in that text.';
    render();
  }, { big: true });
}

/* Make it real: new exercises, then the plans. One tap, one save. */
function importApply() {
  var c = ui.coach, pv = c.preview; if (!pv || !pv.plans.length || c.importDone) return;
  var made = {}, nNew = 0;
  function exFor(item) {
    if (item.ex && S.exercises[item.ex]) return item.ex;
    var nw = item.newEx, key = nw.name.toLowerCase();
    if (made[key]) return made[key];
    var id = findEx(nw.name);
    if (!id) {
      id = 'x' + uid();
      var iso = nw.kind === 'iso';
      S.exercises[id] = {
        name: nw.name, primary: nw.primary, secondary: nw.secondary, kind: nw.kind,
        repLo: item.repLo, repHi: item.repHi, startKg: item.kg != null ? item.kg : (iso ? 10 : 20),
        step: EQUIP[nw.equip][1], tip: item.note || 'Added from your pasted program.', custom: true, equip: nw.equip
      };
      nNew++;
    }
    made[key] = id;
    return id;
  }
  var plans = pv.plans.map(function (p) {
    var seen = {};
    return { id: p.id, name: p.name, items: p.items.map(function (it) {
      var id = exFor(it), e = S.exercises[id];
      if (seen[id]) return null; seen[id] = 1;   // the same exercise twice in one plan: keep the first
      var row = { ex: id, setsMin: it.setsMin, setsMax: it.setsMax, repLo: it.repLo, repHi: it.repHi, kg: it.kg != null ? it.kg : e.startKg, tag: 'new' };
      if (it.rest) row.rest = it.rest;
      if (it.myo) row.myo = true;
      return row;
    }).filter(Boolean) };
  });
  if (importHow(c.importHow) === 'replace') {
    S.plans = plans.sort(function (a, b) { return a.id < b.id ? -1 : 1; });
    S.next = 0;
  } else {
    plans.forEach(function (np) {
      var old = S.plans.filter(function (p) { return p.id === np.id; })[0];
      if (old) { old.name = np.name; old.items = np.items; }
      else S.plans.push(np);
    });
    S.plans.sort(function (a, b) { return a.id < b.id ? -1 : 1; });
  }
  if (pv.perWeek) S.settings.perWeek = pv.perWeek;
  // A workout in progress keeps its own copy of the exercises; plans change for next time.
  ui.planTab = 0;
  c.importDone = true;
  save();
  toast(plans.length + ' plan' + (plans.length === 1 ? '' : 's') + ' saved' + (nNew ? ' · ' + nNew + ' new exercise' + (nNew === 1 ? '' : 's') : ''));
}

/* The sheet body for "Paste a plan". */
function importSheet() {
  var c = ui.coach;
  var h = '<p class="small">Paste your whole program: every day, exercise, sets × reps, weights, rest, notes. Any language or format. The AI turns it into plans and sets up each exercise; you check the preview, then one tap saves it all.</p>';
  h += '<label class="field">Your program<textarea class="input" id="importText" data-in="importText" rows="9" placeholder="Treino A – Peito/Ombro&#10;Supino 4x8-10 70kg 2min&#10;Elevação lateral 3x15 myo&#10;…&#10;&#10;Treino B – Pernas&#10;Agachamento 4x6 100kg">' + esc(c.importText || '') + '</textarea></label>';
  h += '<div class="row wrap" role="radiogroup" aria-label="What to do with your current plans">' +
    [['replace', 'Replace all my plans'], ['merge', 'Add / update by letter']].map(function (o) {
      var on = importHow(c.importHow) === o[0];
      return '<button class="btn2 sm ' + (on ? 'on' : '') + '" role="radio" aria-checked="' + on + '" data-act="importHow" data-v="' + o[0] + '">' + esc(o[1]) + '</button>';
    }).join('') + '</div>';
  if (c.loading) return h + aiBusy('coachCancel');
  h += '<button class="' + (c.preview && !c.importDone ? 'btn2' : 'btn') + '" data-act="importAsk">' + (c.importDone ? 'READ ANOTHER PROGRAM' : c.preview ? 'READ AGAIN' : 'READ MY PROGRAM') + '</button>';
  if (aiKey()) h += '<p class="small muted">via ' + esc(aiLabel()) + ' · nothing changes until you tap Apply</p>';
  if (c.err) h += '<div class="status" role="alert">' + esc(c.err) + '</div>';
  var pv = c.preview;
  if (pv && pv.plans.length) {
    var nNew = 0, nEx = 0;
    pv.plans.forEach(function (p) { p.items.forEach(function (it) { nEx++; if (it.newEx) nNew++; }); });
    h += '<p style="font-weight:800">' + esc(pv.summary || (pv.plans.length + ' plans, ' + nEx + ' exercises')) + '</p>';
    h += '<p class="small muted">' + pv.plans.length + ' plan' + (pv.plans.length === 1 ? '' : 's') + ' · ' + nEx + ' exercises · ' + nNew + ' new to your library' + (pv.perWeek ? ' · ' + pv.perWeek + ' days a week' : '') + '</p>';
    pv.plans.forEach(function (p) {
      h += '<div class="card stack" style="gap:4px"><b>Plan ' + esc(p.id) + ' · ' + esc(p.name) + '</b>' + p.items.map(function (it) {
        var sets = it.setsMin === it.setsMax ? it.setsMin : it.setsMin + '–' + it.setsMax, reps = it.repLo === it.repHi ? it.repLo : it.repLo + '–' + it.repHi;
        return '<div class="small"><span aria-label="' + (it.newEx ? 'new exercise' : 'from your library') + '">' + (it.newEx ? '＋ ' : '✓ ') + '</span><b>' + esc(it.name) + '</b> ' +
          esc(sets + '×' + reps + (it.kg != null ? ' @ ' + kg(it.kg) + ' kg' : '') + (it.rest ? ' · ' + it.rest + ' s rest' : '') + (it.myo ? ' · myo' : '')) +
          (it.newEx ? ' <span class="muted">(' + esc(it.newEx.primary.join(', ') + ' · ' + EQUIP[it.newEx.equip][0]) + ')</span>' : '') +
          (it.note ? '<br><span class="muted">' + esc(it.note) + '</span>' : '') + '</div>';
      }).join('') + '</div>';
    });
    pv.notes.concat(pv.warnings).forEach(function (n) { h += '<p class="small muted">• ' + esc(n) + '</p>'; });
    h += '<p class="small muted">✓ = from your library (keeps its history) · ＋ = new exercise, added to your database.' +
      (importHow(c.importHow) === 'replace' ? ' Your current plans will be replaced; workout history is kept.' : ' Plans with the same letter are replaced, others added.') + '</p>';
    h += c.importDone
      ? '<button class="btn2 on" disabled>APPLIED ✓</button><a class="btn2" href="#plans" data-act="close">See my plans</a>'
      : '<button class="btn" data-act="importApply">APPLY ALL</button>';
  }
  return h;
}
