/* Checks everything that comes from outside the app before it is saved: restored backups and AI suggestions.
   Screens are built as HTML, so an unchecked value here could run as code and reach the saved API keys. */
'use strict';

function own(o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); }
function safeNum(v, lo, hi, d) { var n = v === '' || v == null || typeof v === 'object' ? NaN : Number(v); return isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; }
function safeInt(v, lo, hi, d) { var n = safeNum(v, lo, hi, null); return n == null ? d : Math.round(n); }
function safeText(v, max) { return v == null || typeof v === 'object' ? '' : String(v).slice(0, max); }
function safeId(v) { return (typeof v === 'string' || typeof v === 'number') && /^[A-Za-z0-9_-]{1,40}$/.test(v) && !(v in Object.prototype) ? String(v) : null; }
function safeList(v) { return Array.isArray(v) ? v : []; }
function safeDate(v) { var t = new Date(v).getTime(); return isFinite(t) && t > 0 ? t : null; }
var SAFE_TAGS = ['up', 'reps', 'hold', 'deload', 'retry', 'coach', 'new'];

/* An AI suggestion: keep text as text, turn numbers into sensible numbers, drop the rest. */
function cleanChange(ch) {
  ch = ch && typeof ch === 'object' ? ch : {};
  var out = { type: safeText(ch.type, 12), plan: safeText(ch.plan, 3), exercise: safeText(ch.exercise, 60), newExercise: safeText(ch.newExercise, 60) };
  [['setsMin', 1, 12], ['setsMax', 1, 12], ['repLo', 1, 50], ['repHi', 1, 50]].forEach(function (f) { var n = safeInt(ch[f[0]], f[1], f[2], null); if (n != null) out[f[0]] = n; });
  var k = safeNum(ch.kg, 0, 1000, null); if (k != null) out.kg = k;
  if (out.setsMin && out.setsMax && out.setsMax < out.setsMin) out.setsMax = out.setsMin;
  if (out.repLo && out.repHi && out.repHi < out.repLo) out.repHi = out.repLo;
  return out;
}

/* A restored backup, rebuilt field by field. API keys are never taken from it. Returns null if it isn't one. */
function cleanState(d) {
  if (!d || typeof d !== 'object' || d.v !== 1 || !Array.isArray(d.plans)) return null;
  var s = freshState(), st = d.settings || {}, ex = {};
  var muscles = function (v) { return safeList(v).filter(function (m) { return typeof m === 'string' && own(MUSCLES, m); }).slice(0, 8); };
  var src = d.exercises && typeof d.exercises === 'object' ? d.exercises : {};
  Object.keys(src).slice(0, 2000).forEach(function (id) {
    var e = src[id]; if (!safeId(id) || !e || typeof e !== 'object') return;
    var lo = safeInt(e.repLo, 1, 100, 8), eq = typeof e.equip === 'string' && own(EQUIP, e.equip) ? e.equip : 'machine', prim = muscles(e.primary);
    ex[id] = { name: safeText(e.name, 60) || id, primary: prim.length ? prim : ['Chest'], secondary: muscles(e.secondary), kind: e.kind === 'iso' ? 'iso' : 'compound', repLo: lo, repHi: Math.max(lo, safeInt(e.repHi, 1, 100, lo)),
      startKg: safeNum(e.startKg, 0, 1000, 10), step: safeNum(e.step, 0.25, 50, 2.5), tip: safeText(e.tip, 2000), custom: !!e.custom, equip: eq };
  });
  if (!Object.keys(ex).length) return null;
  s.exercises = ex;
  s.plans = d.plans.slice(0, 50).map(function (p) {
    if (!p || !safeId(p.id)) return null;
    return { id: safeId(p.id), name: safeText(p.name, 24), items: safeList(p.items).slice(0, 100).map(function (it) {
      if (!it || !safeId(it.ex) || !own(ex, it.ex)) return null;
      var smin = safeInt(it.setsMin, 1, 50, 2), lo = safeInt(it.repLo, 1, 100, 8);
      var o = { ex: String(it.ex), setsMin: smin, setsMax: Math.max(smin, safeInt(it.setsMax, 1, 50, smin)), repLo: lo, repHi: Math.max(lo, safeInt(it.repHi, 1, 100, lo)), kg: safeNum(it.kg, 0, 1000, 0), tag: SAFE_TAGS.indexOf(it.tag) >= 0 ? it.tag : 'new' };
      if (it.myo) o.myo = true;
      if (it.rest != null) o.rest = safeInt(it.rest, 15, 600, 90);
      return o;
    }).filter(Boolean) };
  }).filter(Boolean);
  if (!s.plans.length) return null;
  s.next = safeInt(d.next, 0, s.plans.length - 1, 0);
  var set = function (x) { return { kg: safeNum(x && x.kg, 0, 1000, 0), reps: safeInt(x && x.reps, 0, 1000, 0) }; };
  s.sessions = safeList(d.sessions).map(function (w) {
    var t = w && safeDate(w.date); if (!t) return null;
    return { id: safeId(w.id) || uid(), date: t, plan: safeId(w.plan) || 'A', entries: safeList(w.entries).map(function (en) {
      return en && safeId(en.ex) && safeList(en.sets).length ? { ex: String(en.ex), sets: en.sets.slice(0, 50).map(set), note: safeText(en.note, 500), missed: !!en.missed, myo: !!en.myo } : null;
    }).filter(Boolean) };
  }).filter(function (w) { return w && w.entries.length; }).sort(function (a, b) { return a.date - b.date; });
  var isDay = function (k) { return typeof k === 'string' && /^\d{4}-\d\d-\d\d$/.test(k); };
  s.skips = safeList(d.skips).filter(isDay).slice(-60);
  s.bodyweight = safeList(d.bodyweight).map(function (b) { var t = b && safeDate(b.date), k = safeNum(b && b.kg, 1, 500, null); return t && k ? { day: isDay(b.day) ? b.day : dayKey(t), date: t, kg: k } : null; }).filter(Boolean);
  s.changes = safeList(d.changes).slice(0, 30).map(function (c) { return c && safeId(c.ex) ? { date: safeDate(c.date) || Date.now(), ex: String(c.ex), from: safeNum(c.from, 0, 1000, 0), to: safeNum(c.to, 0, 1000, 0), tag: SAFE_TAGS.indexOf(c.tag) >= 0 ? c.tag : 'reps' } : null; }).filter(Boolean);
  // A workout in progress
  var dr = d.draft, dp = dr && typeof dr === 'object' && s.plans.filter(function (p) { return p.id === String(dr.plan); })[0];
  if (dp && dr.ex && typeof dr.ex === 'object') {
    var dx = {};
    Object.keys(dr.ex).forEach(function (id) {
      var de = dr.ex[id]; if (!own(ex, id) || !de || !safeList(de.sets).length) return;
      dx[id] = { sets: de.sets.slice(0, 50).map(function (x) { var o = set(x); o.done = !!(x && x.done); o.kind = x && (x.kind === 'act' || x.kind === 'mini') ? x.kind : 'n'; return o; }), note: safeText(de.note, 500), saved: !!de.saved, skipped: !!de.skipped, myo: !!de.myo, missed: !!de.missed };
    });
    if (Object.keys(dx).length) s.draft = { plan: dp.id, started: safeDate(dr.started) || Date.now(), active: typeof dr.active === 'string' && own(dx, dr.active) ? dr.active : null, ex: dx };
    if (s.draft && Array.isArray(dr.order)) s.draft.order = dr.order.filter(function (k) { return typeof k === 'string' && own(dx, k); });
  }
  // Window order and which ones are rolled up
  var ly = d.layout && typeof d.layout === 'object' ? d.layout : {}, okKey = function (k) { return typeof k === 'string' && /^[a-z0-9_]{1,30}(:[a-z0-9_]{1,40})?$/i.test(k) && !(k in Object.prototype); };
  s.layout = { order: {}, min: {} };
  Object.keys(ly.order || {}).slice(0, 30).forEach(function (p) { if (okKey(p)) s.layout.order[p] = safeList(ly.order[p]).filter(okKey).slice(0, 60); });
  Object.keys(ly.min || {}).slice(0, 200).forEach(function (k) { if (okKey(k)) s.layout.min[k] = ly.min[k] ? 1 : 0; });
  // The Stats desktop of the Haiku Next skin: each app at most once
  if (Array.isArray(ly.desk)) {
    var used = {}; s.layout.desk = [];
    ly.desk.slice(0, 20).forEach(function (f) {
      var t = f && typeof f === 'object' ? safeList(f.t).filter(function (k) { var ok = HK_IDS.indexOf(k) >= 0 && !used[k]; if (ok) used[k] = 1; return ok; }) : []; if (!t.length) return;
      s.layout.desk.push({ t: t, a: t.indexOf(f.a) >= 0 ? f.a : t[0], x: safeInt(f.x, -4000, 4000, 12), y: safeInt(f.y, 0, 4000, 66), w: safeInt(f.w, 260, 4000, 340), h: safeInt(f.h, 150, 4000, 360), o: safeInt(f.o, 0, 4000, 0), s: f.s ? 1 : 0 });
    });
  }
  var o = s.settings;
  o.skin = SKINS.some(function (k) { return k[0] === st.skin; }) ? st.skin : 'mates';
  o.motion = st.motion !== false; o.oled = !!st.oled; o.atlas = st.atlas !== false;
  if (HK_SETS.some(function (g) { return g[0] === st.haikuSet; })) o.haikuSet = st.haikuSet;
  if (GOLD_SETS.some(function (g) { return g[0] === st.goldSet; })) o.goldSet = st.goldSet;
  if (LANGS.some(function (l) { return l[0] === st.lang; })) o.lang = st.lang;
  o.perWeek = safeInt(st.perWeek, 1, 7, 3); o.restCompound = safeInt(st.restCompound, 15, 600, 150); o.restIso = safeInt(st.restIso, 15, 600, 90);
  return s;
}

/* Backup text without API keys: people send backups to themselves by mail or chat. */
function backupText() {
  var c = JSON.parse(JSON.stringify(S));
  delete c.settings.ai; delete c.settings.key; delete c.settings.model;
  return JSON.stringify(c);
}
