/* BUMPER skin, the 3D stage: one canvas behind the app that shows a muscle figure, the loaded equipment,
   the training weeks as stacks of iron, or the plans as plates. Needs Three.js r128 (vendor/three.min.js).
   It knows nothing about the app's data: bumper.js tells it what to show. Frames are drawn only while something moves. */
'use strict';

var PLATE_KG = [25, 20, 15, 10, 5, 2.5, 1.25];
var PLATE_CSS = { 25: '#D4202C', 20: '#1B4FD0', 15: '#F5C400', 10: '#12804A', 5: '#F1F1EE', 2.5: '#26272A', 1.25: '#A9ADB2' };
/* Plates for one side, biggest first. rest = what no plate can make up. */
function platesPerSide(total, bar) {
  var left = Math.round(((Number(total) || 0) - bar) / 2 * 1000) / 1000, out = [];
  PLATE_KG.forEach(function (p) { while (left >= p - 1e-6 && out.length < 12) { out.push(p); left = Math.round((left - p) * 1000) / 1000; } });
  return { list: out, rest: Math.max(0, Math.round(left * 2 * 100) / 100) };
}

var Stage3D = (function () {
  var FONT = 'Archivo, "Arial Black", sans-serif', RAD = Math.PI / 180;
  var host, renderer, scene, camera, key, floor, floorMat, ok = null;
  var W = 0, H = 0, inset = { top: 70, bottom: 0 }, still = false, shown = false, mode = '', raf = 0, dirty = true, last = 0, slow = 0, ratio = 2;
  var cam = { d: 10, el: 0.1, x: 0, y: 0, z: 0 }, aim = null, box = { w: 3, h: 3, x: 0, y: 0, z: 0, el: 0.1, fov: 26 };
  var groups = {}, spin = { yaw: 0, to: 0, v: 0, drag: false, idle: 0, t: 0 };
  var tweens = [], cb = {}, tint = null, night = false, glow = null, hemi, rims = [], envs = {};

  /* ---------- small helpers ---------- */
  function srgb(c) { return new THREE.Color(c).convertSRGBToLinear(); }
  function ease(t) { return 1 - Math.pow(1 - t, 3); }
  function back(t) { var s = 1.4; t -= 1; return t * t * ((s + 1) * t + s) + 1; }
  function inOut(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  /* Runs fn(0..1). A second tween with the same name replaces the first. */
  function tween(name, delay, dur, curve, fn, done) {
    tweens = tweens.filter(function (t) { return t.name !== name; });
    if (still) { fn(1); if (done) done(); dirty = true; wake(); return; }
    fn(0); tweens.push({ name: name, wait: delay, dur: dur, t: 0, curve: curve, fn: fn, done: done }); wake();
  }
  function drop(o) { if (o.parent) o.parent.remove(o); }
  function clear(g) { while (g.children.length) g.remove(g.children[0]); }

  /* ---------- materials, shared and cached ---------- */
  var mats = {}, geos = {}, texs = {};
  function mat(name, o) { return mats[name] || (mats[name] = new THREE.MeshStandardMaterial(o)); }
  function steel() { return mat('steel', { color: srgb('#D9DCE0'), metalness: 1, roughness: 0.2, envMapIntensity: 1.15 }); }
  function knurl() { return mat('knurl', { color: srgb('#B9BDC2'), metalness: 1, roughness: 0.42 }); }
  function black() { return mat('black', { color: srgb('#1D1E21'), metalness: 0.1, roughness: 0.48 }); }
  function rubber(c) { return mat('r' + c, { color: srgb(c), metalness: 0, roughness: 0.42, envMapIntensity: 0.8 }); }
  function ink(c) { var l = new THREE.Color(c); return 0.299 * l.r + 0.587 * l.g + 0.114 * l.b > 0.62 ? '#17181A' : '#FFFFFF'; }

  /* A solid turned on a lathe. pts = [radius, height]; every edge stays crisp. Axis ends up along x. */
  function turned(name, pts, seg) {
    if (geos[name]) return geos[name];
    var v = []; pts.forEach(function (p, i) { v.push(new THREE.Vector2(p[0], p[1])); if (i && i < pts.length - 1) v.push(new THREE.Vector2(p[0], p[1])); });
    var g = new THREE.LatheGeometry(v, seg || 72); g.rotateZ(-Math.PI / 2);
    return (geos[name] = g);
  }
  function rod(name, r, len, m, bev) {
    var b = bev || r * 0.18, h = len / 2;
    return new THREE.Mesh(turned('rod' + name, [[0, -h], [r - b, -h], [r, -h + b], [r, h - b], [r - b, h], [0, h]], 40), m);
  }
  function shadow(o) { o.traverse(function (m) { if (m.isMesh && !m.userData.flat) { m.castShadow = true; m.receiveShadow = true; } }); return o; }

  /* Lettering that runs around a plate. */
  function arcText(g, text, r, mid, size, flip) {
    g.font = '900 expanded ' + size + 'px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
    var w = text.split('').map(function (c) { return g.measureText(c).width + size * 0.05; }), sum = w.reduce(function (a, b) { return a + b; }, 0), a = -sum / 2 / r;
    text.split('').forEach(function (c, i) {
      a += w[i] / 2 / r; g.save();
      if (flip) { g.rotate(mid - a); g.translate(0, r); } else { g.rotate(mid + a); g.translate(0, -r); }
      g.fillText(c, 0, 0); g.restore(); a += w[i] / 2 / r;
    });
  }
  function texture(name, w, h, draw) {
    if (texs[name]) return texs[name];
    var c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    var t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; t.generateMipmaps = true;
    return (texs[name] = t);
  }
  function decal(name, w, h, geo, draw) {
    var m = mats['d' + name] || (mats['d' + name] = new THREE.MeshStandardMaterial({ map: texture(name, w, h, draw), transparent: true, roughness: 0.5, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2 }));
    var o = new THREE.Mesh(geo, m); o.userData.flat = true; o.receiveShadow = true; return o;
  }

  /* ---------- plates ----------
     Real proportions, 1 m = 4 units: bumpers are all 45 cm across and get thicker, change plates are small. */
  var K = 4, PSIZE = { 25: [0.225, 0.064], 20: [0.225, 0.054], 15: [0.225, 0.043], 10: [0.225, 0.034], 5: [0.115, 0.027], 2.5: [0.095, 0.02], 1.25: [0.08, 0.016] };
  function plateBody(R, t, colour, top, bottom) {
    var g = new THREE.Group(), h = t / 2, big = R > 0.6, d = big ? h * 0.36 : h * 0.24, id = R.toFixed(3) + '_' + t.toFixed(3), hub = big ? 0.25 : 0.17;
    var half = [[hub, h - d], [R * 0.73, h - d], [R * 0.765, h - d * 0.25], [R * 0.785, h], [R - 0.055, h], [R - 0.022, h - 0.012], [R - 0.005, h - 0.038], [R, h - 0.07 < 0 ? 0 : h - 0.07]];
    var pts = half.map(function (p) { return [p[0], -p[1]]; }).concat(half.slice().reverse());
    g.add(new THREE.Mesh(turned('pl' + id, pts, 96), colour === PLATE_CSS[1.25] ? steel() : rubber(colour)));
    g.add(new THREE.Mesh(turned('hub' + id, [[0.102, -h + d * 0.3], [hub * 0.92, -h + d * 0.3], [hub, -h + d * 0.7], [hub, h - d * 0.7], [hub * 0.92, h - d * 0.3], [0.102, h - d * 0.3], [0.102, -h + d * 0.3]], 48), steel()));
    var face = geos['face' + id] || (geos['face' + id] = new THREE.CircleGeometry(R * 0.73, 64));
    var name = 'pf' + colour + top + '|' + bottom + (big ? 'b' : 's'), c = ink(colour);
    [1, -1].forEach(function (s) {
      var f = decal(name, 1024, 1024, face, function (x) {
        x.translate(512, 512); x.fillStyle = c; x.strokeStyle = c;
        if (big) { x.globalAlpha = 0.9; x.lineWidth = 5; x.beginPath(); x.arc(0, 0, 484, 0, 7); x.stroke(); x.globalAlpha = 1; }
        arcText(x, top, big ? 352 : 385, 0, big ? 168 : 150, false); arcText(x, bottom, big ? 352 : 385, 0, big ? (bottom.length > 9 ? 88 : 112) : 110, true);
      });
      f.rotation.y = s * Math.PI / 2; f.position.x = s * (h - d + 0.0015); g.add(f);
    });
    return shadow(g);
  }
  function plate(kg) { var s = PSIZE[kg]; var g = plateBody(s[0] * K, s[1] * K, PLATE_CSS[kg], String(kg), 'KG'); g.userData = { kg: kg, t: s[1] * K }; return g; }

  /* ---------- set-up ---------- */
  function studio(dim) {
    // Soft boxes around a white room: what the steel reflects.
    var s = new THREE.Scene(), add = function (w, h, x, y, z, v) { var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(v, v, v), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
    s.add(new THREE.Mesh(new THREE.BoxGeometry(20, 20, 20), new THREE.MeshBasicMaterial({ color: dim ? new THREE.Color(0.012, 0.012, 0.014) : new THREE.Color(0.13, 0.13, 0.14), side: THREE.BackSide })));
    if (dim) { add(5, 1.6, 0, 9, 2, 6); add(1, 9, -9, 2, 2, 5); add(1, 9, 9, 2, -1, 5); add(6, 0.8, 0, 3, -9, 4); add(0.7, 6, 4, 1, 9, 1.6); }
    else {
    add(9, 5, 0, 9, 1, 5.2); add(3, 9, -9, 2, 3, 4); add(2, 9, 9, 1, -2, 3.4); add(8, 1.4, 0, 2, -9, 4); add(1.6, 7, 4, 1, 9, 3); add(14, 6, 0, -9.5, 0, 0.3);
    }
    var p = new THREE.PMREMGenerator(renderer), t = p.fromScene(s, 0.035).texture; p.dispose(); return t;
  }
  function init(el, callbacks) {
    if (ok !== null) return ok;
    host = el; cb = callbacks || {};
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch (e) { return (ok = false); }
    renderer.outputEncoding = THREE.sRGBEncoding; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.setClearColor(0, 0);
    ratio = Math.min(window.devicePixelRatio || 1, 2); renderer.setPixelRatio(ratio);
    var c = renderer.domElement; c.setAttribute('role', 'img'); el.appendChild(c);
    scene = new THREE.Scene(); scene.environment = envs.day = studio(false);
    camera = new THREE.PerspectiveCamera(26, 1, 0.1, 120);
    hemi = new THREE.HemisphereLight(0xffffff, 0x8f8a88, 0.3); scene.add(hemi);
    key = new THREE.DirectionalLight(0xffffff, 0.92); key.position.set(-3.5, 7, 5.5); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 5; key.shadow.normalBias = 0.025; key.shadow.bias = -0.0006;
    scene.add(key); scene.add(key.target);
    var rim = new THREE.DirectionalLight(0xffffff, 0.5); rim.position.set(5, 4, -5); scene.add(rim);
    // Only lit in the dark: an edge in the plan's colour, and a pool of light on the floor.
    var side = new THREE.DirectionalLight(0xffffff, 0); side.position.set(-6, 2.5, -4); scene.add(side); rims = [rim, side];
    glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0.5, map: texture('glow', 512, 512, function (x) {
      var d = x.createImageData(512, 512); for (var i = 0; i < 262144; i++) { var r = Math.hypot(i % 512 - 255.5, (i >> 9) - 255.5) / 255.5, v = Math.pow(Math.max(0, 1 - r), 2.2) * 255; d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = 255; d.data[i * 4 + 3] = v > 0 ? Math.max(0, v + Math.random() * 3 - 1.5) : 0; } x.putImageData(d, 0, 0);   // the grain hides banding on black
    }) }));
    glow.rotation.x = -Math.PI / 2; glow.visible = false; glow.renderOrder = -2; scene.add(glow);
    floorMat = new THREE.ShadowMaterial({ opacity: 0.3 }); floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), floorMat); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; floor.renderOrder = -1; scene.add(floor);
    ['body', 'gear', 'tower', 'plans'].forEach(function (k) { groups[k] = new THREE.Group(); groups[k].visible = false; scene.add(groups[k]); });
    c.addEventListener('webglcontextlost', function (e) { e.preventDefault(); });
    c.addEventListener('webglcontextrestored', function () { envs = {}; scene.environment = studio(night); envs[night ? 'night' : 'day'] = scene.environment; dirty = true; wake(); });
    document.addEventListener('visibilitychange', function () { last = 0; wake(); });
    pointer(c);
    return (ok = true);
  }

  /* ---------- touch: sideways turns the object, up and down still scrolls the page ---------- */
  function pointer(c) {
    var d = null, ray = new THREE.Raycaster(), p = new THREE.Vector2();
    c.style.touchAction = 'pan-y';
    function hit(e, list) {
      var r = c.getBoundingClientRect(); p.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
      ray.setFromCamera(p, camera); return ray.intersectObjects(list, true)[0];
    }
    c.addEventListener('pointerdown', function (e) { if (d) return; d = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, at: e.timeStamp }; spin.v = 0; });
    window.addEventListener('pointermove', function (e) {
      if (!d || e.pointerId !== d.id) return;
      var dx = e.clientX - d.x; d.x = e.clientX;
      if (!spin.drag && Math.abs(e.clientX - d.x0) < 6) return;
      if (!spin.drag) { spin.drag = true; try { c.setPointerCapture(d.id); } catch (x) {} }
      if (mode === 'plans') return;
      var turn = dx * 0.0085, lim = mode === 'tower' ? 0.55 : Infinity;
      spin.to = Math.max(-lim, Math.min(lim, spin.to + turn)); if (!(Math.abs(spin.to) < lim)) turn = 0;
      spin.v = turn; spin.t = 0; wake();
    });
    function end(e, off) {
      if (!d || e.pointerId !== d.id) return; var o = d, was = spin.drag; d = null; spin.drag = false;
      if (off) { spin.v = 0; return; }
      if (was) { if (mode === 'plans' && Math.abs(e.clientX - o.x0) > 30 && cb.swipe) cb.swipe(e.clientX < o.x0 ? 1 : -1); wake(); return; }
      if (Math.hypot(e.clientX - o.x0, e.clientY - o.y0) > 8) return;
      var h, m;
      if (mode === 'body' && fig) { h = hit(e, [fig.mesh]); m = h && h.face && fig.names[fig.group[h.face.a]]; if (cb.muscle) cb.muscle(m && m !== 'body' && fig.names.indexOf(m) > 0 ? m : null); }
      if (mode === 'tower' && tower.hits) { h = hit(e, tower.hits); if (h && cb.week) cb.week(h.object.userData.i); }
      if (mode === 'plans') { h = hit(e, plans.list); if (h) { m = h.object; while (m && m.userData.i == null) m = m.parent; if (m && cb.plan) cb.plan(m.userData.i); } }
      if (mode === 'gear') lift();
    }
    window.addEventListener('pointerup', function (e) { end(e, false); }); window.addEventListener('pointercancel', function (e) { end(e, true); });
  }

  /* ---------- camera ----------
     box is what must fit between the top bar and the text at the bottom, in world units. */
  function goal() {
    var use = Math.max(60, H - inset.top - inset.bottom), per = Math.max(box.h / use, box.w / Math.max(1, W - 24)), shift = (inset.top + use / 2 - H / 2) * per;
    return { d: per * H / 2 / Math.tan(box.fov * RAD / 2), el: box.el, x: box.x, y: box.y + shift, z: box.z, f: box.fov };
  }
  function frame(b, jump) {
    for (var k in b) box[k] = b[k];
    if (!W) return;
    aim = goal();
    if (jump || still) { for (k in aim) cam[k] = aim[k]; }
    wake();
  }
  function place() {
    if (camera.fov !== cam.f) { camera.fov = cam.f; camera.updateProjectionMatrix(); }
    camera.position.set(cam.x, cam.y + Math.sin(cam.el) * cam.d, cam.z + Math.cos(cam.el) * cam.d); camera.lookAt(cam.x, cam.y, cam.z);
  }
  function light(r, y) { glow.position.y = floor.position.y - 0.004; glow.scale.setScalar(r * 1.75); if (night) floorMat.opacity = 0.8; key.target.position.set(0, y, 0); key.position.set(-3.5, y + 7, 5.5); var s = key.shadow.camera; s.left = s.bottom = -r; s.right = s.top = r; s.near = 0.5; s.far = 24; s.updateProjectionMatrix(); }

  function wake() { if (!raf && ok && shown && !document.hidden) raf = requestAnimationFrame(step); }
  function step(now) {
    raf = 0; if (!shown || document.hidden || !W) { last = 0; return; }
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016, busy = false, i, t, a; last = now;
    for (i = 0; i < tweens.length; i++) {
      t = tweens[i]; if (t.dead) continue; t.t += dt; if (t.t < t.wait) continue;
      a = Math.min(1, (t.t - t.wait) / t.dur); t.fn(t.curve(a)); if (a >= 1) { t.dead = true; if (t.done) t.done(); }
    }
    tweens = tweens.filter(function (x) { return !x.dead; }); if (tweens.length) busy = true;
    if (aim) {
      var far = 0, f = 1 - Math.exp(-dt * 5.5);
      ['d', 'el', 'x', 'y', 'z', 'f'].forEach(function (k) { var g = aim[k] - cam[k]; cam[k] += g * f; far = Math.max(far, Math.abs(g)); });
      if (far < 0.002) { for (var k in aim) cam[k] = aim[k]; aim = null; } else busy = true;
    }
    if (!spin.drag && Math.abs(spin.v) > 0.0004) { spin.to += spin.v; spin.v *= Math.exp(-dt * 3.2); if (mode === 'tower') spin.to = Math.max(-0.55, Math.min(0.55, spin.to)); busy = true; }
    var gap = spin.to - spin.yaw; if (Math.abs(gap) > 0.0008) { spin.yaw += gap * (1 - Math.exp(-dt * (spin.drag ? 24 : 7))); busy = true; } else spin.yaw = spin.to;
    // A slow sway for the first seconds, then the picture rests and costs no battery.
    var sway = 0; if (!still && mode !== 'plans' && spin.t < 14) { spin.t += dt; var env = Math.min(1, spin.t / 2) * Math.min(1, (14 - spin.t) / 3); sway = Math.sin(spin.t * 0.75) * 0.13 * Math.max(0, env); if (!spin.drag) busy = true; }
    if (groups[mode]) groups[mode].rotation.y = spin.yaw + (mode === 'plans' ? 0 : sway);
    if (busy || dirty || spin.drag) { place(); renderer.render(scene, camera); dirty = false; }
    // Slow phone: draw fewer pixels rather than fewer frames.
    if (busy && dt > 0.034) { if (++slow > 24 && ratio > 1) { ratio = Math.max(1, ratio - 0.5); renderer.setPixelRatio(ratio); renderer.setSize(W, H); dirty = true; slow = 0; } } else slow = Math.max(0, slow - 1);
    if (busy) wake(); else last = 0;
  }

  function show(m, colour, yaw) {
    var fresh = mode !== m || !shown; shown = true; host.classList.add('live');
    if (fresh) {
      for (var k in groups) groups[k].visible = k === m;
      mode = m; var open = tweens; tweens = []; open.forEach(function (t) { t.fn(1); if (t.done) t.done(); });   // finish what was running, so nothing is left halfway
      spin.v = 0; spin.t = 0; last = 0;
      spin.to = yaw || 0; spin.yaw = spin.to;
    }
    if (tint !== colour) { tint = colour; dirty = true; }
    wake(); return fresh;
  }

  /* ---------- the figure ---------- */
  var fig = null, PLASTER = '#E4DFDA';
  function figure(src) {
    if (fig) return;
    var g = new THREE.BufferGeometry(); g.setAttribute('position', src.geo.attributes.position); g.setAttribute('normal', src.geo.attributes.normal); g.setIndex(src.geo.index);
    g.setAttribute('aG', new THREE.BufferAttribute(src.group, 1)); g.boundingSphere = src.geo.boundingSphere; g.boundingBox = src.geo.boundingBox;
    var cols = []; for (var i = 0; i < 16; i++) cols.push(srgb(PLASTER));
    var m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.34 }); mats.plaster = m;
    // One colour per muscle, looked up on the graphics chip, so changing them costs nothing.
    m.onBeforeCompile = function (s) {
      s.uniforms.uG = { value: cols };
      s.vertexShader = 'attribute float aG;uniform vec3 uG[16];varying vec3 vG;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvG=uG[int(aG+.5)];');
      s.fragmentShader = 'varying vec3 vG;\n' + s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb*=vG;');
    };
    // Where each muscle group sits, for the camera.
    var P = g.attributes.position.array, at = src.names.map(function () { return [9, -9]; });
    for (i = 0; i < src.group.length; i++) { var b = at[src.group[i]], y = P[i * 3 + 1]; if (y < b[0]) b[0] = y; if (y > b[1]) b[1] = y; }
    var mesh = new THREE.Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; groups.body.add(mesh);
    fig = { mesh: mesh, cols: cols, names: src.names, group: src.group, at: at, lit: '' };
  }
  /* o.main / o.help = muscle groups at full and half colour, o.back = seen from behind, o.near = close-up. */
  function body(o) {
    if (!fig) return;
    var fresh = show('body', o.colour), yaw = (o.back ? Math.PI : 0) + 0.32;
    // Turn the short way round from wherever a finger left it.
    if (fresh) { spin.to = yaw; spin.yaw = still ? yaw : yaw - 2.1; }
    else if (fig.view !== o.view) { var n = Math.round((spin.to - yaw) / (2 * Math.PI)); spin.to = yaw + n * 2 * Math.PI; if (spin.to - spin.yaw > Math.PI) spin.to -= 2 * Math.PI; if (spin.yaw - spin.to > Math.PI) spin.to += 2 * Math.PI; spin.v = 0; spin.t = 0; }
    fig.view = o.view;
    var lit = JSON.stringify([o.main, o.help, o.colour, night]);
    if (lit !== fig.lit) {
      fig.lit = lit; var base = srgb(night ? '#A7A29D' : PLASTER), hot = srgb(o.colour), from = fig.cols.map(function (c) { return c.clone(); });
      var to = fig.cols.map(function (c, i) { var id = fig.names[i], x = base.clone(); if (!i || !id) return x; return o.main.indexOf(id) >= 0 ? hot.clone() : o.help.indexOf(id) >= 0 ? x.lerp(hot, night ? 0.4 : 0.3) : x; });
      tween('lit', fresh ? 0.45 : 0, 0.6, ease, function (t) { fig.cols.forEach(function (c, i) { c.copy(from[i]).lerp(to[i], t); }); });
    }
    var lo = 9, hi = -9; fig.names.forEach(function (id, i) { if (i && o.main.indexOf(id) >= 0) { lo = Math.min(lo, fig.at[i][0]); hi = Math.max(hi, fig.at[i][1]); } });
    if (lo > hi) { lo = -2.24; hi = 2.51; }
    floor.position.y = -2.24; floorMat.opacity = 0.3; light(3.2, 0.1);
    var h, y;
    if (o.near) { h = Math.max(1.6, hi - lo + 0.55); y = (lo + hi) / 2; }
    else { var top = 2.62; lo = Math.min(lo - 0.25, top - 3.1); if (lo < -1.2) lo = -2.32; h = top - lo; y = (top + lo) / 2; }
    frame({ w: o.near ? 1.75 : 2.3, h: h, x: 0, y: y, z: 0, el: 0.05, fov: 22 }, fresh);
  }

  /* ---------- the equipment ---------- */
  var gear = { kind: '', kg: null, sides: [], parts: null };
  var SHAFT = 0.4 * K, SLEEVE = 0.36 * K;
  function roundBox(name, w, h, d, r) {
    if (geos[name]) return geos[name];
    var s = new THREE.Shape(), x = w / 2 - r, y = d / 2 - r; s.absarc(x, y, r, 0, Math.PI / 2); s.absarc(-x, y, r, Math.PI / 2, Math.PI); s.absarc(-x, -y, r, Math.PI, 1.5 * Math.PI); s.absarc(x, -y, r, 1.5 * Math.PI, 2 * Math.PI);
    var g = new THREE.ExtrudeGeometry(s, { depth: h - 0.02, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelOffset: -0.01, bevelSegments: 2, curveSegments: 8 });
    g.rotateX(-Math.PI / 2); g.translate(0, -h / 2 + 0.01, 0); return (geos[name] = g);
  }
  function barbell(g) {
    g.add(rod('shaft', 0.056, SHAFT * 2 + 0.1, steel()));
    [-0.62, 0.62].forEach(function (x) { var k = rod('grip', 0.0575, 0.95, knurl(), 0.002); k.position.x = x; g.add(k); });
    [-1, 1].forEach(function (s) {
      var c = rod('collar', 0.15, 0.13, steel()); c.position.x = s * (SHAFT + 0.02); g.add(c);
      var v = rod('sleeve', 0.099, SLEEVE, steel()); v.position.x = s * (SHAFT + 0.08 + SLEEVE / 2); g.add(v);
      var e = rod('cap', 0.07, 0.03, black()); e.position.x = s * (SHAFT + 0.09 + SLEEVE); g.add(e);
    });
    gear.sides = [];
  }
  /* Slides plates on and off so both sides match the list. Plates that stay don't move. */
  function load(list, first) {
    var g = gear.parts, keep = 0; while (keep < gear.sides.length && gear.sides[keep].kg === list[keep]) keep++;
    gear.sides.splice(keep).reverse().forEach(function (p, i) {
      p.both.forEach(function (o) {
        var x0 = o.position.x, s = x0 < 0 ? -1 : 1;
        tween('out' + o.id, i * 0.05, 0.32, inOut, function (t) { o.position.x = x0 + s * t * 1.9; o.scale.setScalar(Math.max(0.001, 1 - t * t * t)); }, function () { drop(o); });
      });
    });
    var x = SHAFT + 0.085; gear.sides.forEach(function (p) { x += p.t + 0.006; });
    list.slice(keep).forEach(function (kg, i) {
      var both = [-1, 1].map(function (s) {
        var o = plate(kg), end = s * (x + o.userData.t / 2); g.add(o);
        tween('in' + o.id, (first ? 0.35 : 0.12) + i * 0.11 + (s > 0 ? 0.04 : 0), 0.5, ease, function (t) { o.visible = t > 0 || still; o.position.x = end + s * (1 - t) * 2.6; o.rotation.x = (1 - t) * 3; });
        o.visible = still; return o;
      });
      gear.sides.push({ kg: kg, t: both[0].userData.t, both: both }); x += both[0].userData.t + 0.006;
    });
    [0, 1].forEach(function (k) {
      var s = k ? 1 : -1, c = gear.clips[k]; if (!list.length) { c.visible = false; return; }
      c.visible = true; var from = c.position.x || s * (x + 2), to = s * (x + 0.06);
      tween('clip' + k, first ? 0.5 + list.length * 0.11 : 0.1, 0.5, ease, function (t) { c.position.x = from + (to - from) * t; });
    });
    gear.big = list.some(function (p) { return p >= 10; }) ? 0.9 : list.length ? 0.46 : 0.15;
  }
  function barY() { return Math.max(0.15, gear.big || 0.15); }

  function dumbbell(g, kg, colour) {
    var r = 0.42 + 0.3 * Math.min(1, Math.cbrt((kg || 1) / 40)), w = 0.36 + 0.62 * Math.min(1, (kg || 1) / 36), id = r.toFixed(2) + w.toFixed(2), bev = 0.07;
    var bulge = []; for (var i = 0; i <= 14; i++) { var q = i / 14 * 2 - 1; bulge.push([0.105 + 0.028 * (1 - q * q), q * 0.62]); }
    g.add(new THREE.Mesh(turned('dbgrip', [[0, -0.62]].concat(bulge, [[0, 0.62]]), 40), knurl()));
    [-1, 1].forEach(function (s) {
      var h = w / 2, x = s * (0.6 + h);
      var hd = new THREE.Mesh(turned('dbh' + id, [[0, -h], [r - bev, -h], [r - bev * 0.3, -h + bev * 0.3], [r, -h + bev], [r, h - bev], [r - bev * 0.3, h - bev * 0.3], [r - bev, h], [0, h]], 72), black()); hd.position.x = x; g.add(hd);
      var ring = new THREE.Mesh(turned('dbr' + id, [[r + 0.004, -0.035], [r + 0.012, -0.03], [r + 0.012, 0.03], [r + 0.004, 0.035]], 72), rubber(colour)); ring.position.x = s * (0.6 + w * 0.5); g.add(ring);
      var col = rod('dbc', 0.17, 0.09, steel()); col.position.x = s * 0.575; g.add(col);
      var f = decal('db' + kg, 512, 512, geos['dbf' + id] || (geos['dbf' + id] = new THREE.CircleGeometry(r - bev, 48)), function (c) {
        c.translate(256, 256); c.fillStyle = '#fff'; c.strokeStyle = '#fff'; c.lineWidth = 6; c.beginPath(); c.arc(0, 0, 236, 0, 7); c.stroke();
        var t = String(kg), z = t.length > 3 ? 150 : t.length > 2 ? 190 : 250; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 ' + z + 'px ' + FONT; c.fillText(t, 0, -6); c.font = '800 56px ' + FONT; c.fillText('KG', 0, z * 0.5 + 34);
      });
      f.rotation.y = s * Math.PI / 2; f.position.x = s * (0.6 + w + 0.002); g.add(f);
    });
    g.userData.r = r; g.userData.len = 1.2 + w * 2;
  }
  /* The weight stack: slabs above the pin rise. It shows a share of the stack, not a machine's own numbers. */
  var SLABS = 10, SLAB_H = 0.17;
  function stack(g, colour) {
    var slab = roundBox('slab', 2.9, SLAB_H - 0.014, 0.95, 0.09); gear.slabs = []; gear.lift = new THREE.Group(); gear.rest = new THREE.Group(); g.add(gear.lift, gear.rest);
    for (var i = 0; i < SLABS; i++) {
      var s = new THREE.Group(); s.add(new THREE.Mesh(slab, black()));
      var hole = new THREE.Mesh(geos.hole || (geos.hole = new THREE.CircleGeometry(0.036, 20)), mat('hole', { color: srgb('#D5D8DC'), roughness: 0.5 })); hole.userData.flat = true; hole.position.set(0, 0, 0.487); s.add(hole);
      s.position.y = (SLABS - i - 0.5) * SLAB_H; gear.rest.add(s); gear.slabs.push(s);
    }
    var top = new THREE.Mesh(roundBox('slabtop', 1.7, 0.16, 0.6, 0.08), steel()); top.position.y = SLABS * SLAB_H + 0.08; gear.lift.add(top);
    // The frame ends at a beam, so the number behind it stays readable. The cable shortens as the stack rises.
    var beam = new THREE.Mesh(roundBox('beam', 3.1, 0.2, 0.42, 0.08), steel()); beam.position.y = 3.02; g.add(beam);
    gear.cable = rod('cable', 0.022, 1, black(), 0.001); gear.cable.rotation.z = Math.PI / 2; g.add(gear.cable);
    [-1.12, 1.12].forEach(function (x) { var r = rod('guide', 0.05, 2.96, steel(), 0.004); r.rotation.z = Math.PI / 2; r.position.set(x, 1.48, 0); g.add(r); });
    hoist(0);
    var pin = new THREE.Group(), k = rod('pin', 0.032, 0.5, steel()); k.rotation.y = Math.PI / 2; k.position.z = 0.5; pin.add(k);
    var ball = new THREE.Mesh(geos.ball || (geos.ball = new THREE.SphereGeometry(0.105, 32, 24)), rubber(colour)); ball.position.z = 0.8; pin.add(ball); gear.pin = pin; gear.lift.add(pin);
    gear.n = 0;
  }
  function hoist(y) { gear.lift.position.y = y; var a = SLABS * SLAB_H + 0.16 + y, l = 2.92 - a; gear.cable.scale.x = Math.max(0.01, l); gear.cable.position.y = a + l / 2; }
  function setPin(kg, max) {
    var n = kg > 0 ? Math.max(1, Math.min(SLABS, Math.round(kg / max * SLABS))) : 0, y0 = gear.pin.position.y || SLABS * SLAB_H, y1 = (SLABS - Math.max(1, n) + 0.5) * SLAB_H;
    gear.slabs.forEach(function (s, i) { (i < n ? gear.lift : gear.rest).add(s); });
    gear.n = n; tween('pin', 0.1, 0.45, inOut, function (t) { gear.pin.position.y = y0 + (y1 - y0) * t; gear.pin.position.z = Math.sin(t * Math.PI) * 0.35; });
    tween('hoist', 0.5, 0.5, back, function (t) { hoist(0.3 * t); });
  }
  var BELL = [[8, '#E88BB0'], [12, '#1B4FD0'], [16, '#F5C400'], [20, '#6A3FA0'], [24, '#12804A'], [28, '#EC6A1E'], [999, '#D4202C']];
  function kettlebell(g, kg) {
    var col = BELL.filter(function (b) { return kg <= b[0]; })[0][1], pts = [[0, -0.86], [0.5, -0.86]];
    for (var i = 0; i <= 28; i++) { var a = -58 + i / 28 * 148; pts.push([Math.max(0, Math.cos(a * RAD)), Math.sin(a * RAD)]); }
    var v = pts.map(function (p) { return new THREE.Vector2(p[0], p[1]); }), ball = new THREE.Mesh(geos.kb || (geos.kb = new THREE.LatheGeometry(v, 72)), rubber(col)); g.add(ball);
    var path = new THREE.CatmullRomCurve3([[-0.56, 0.7], [-0.72, 1.15], [-0.6, 1.62], [0, 1.76], [0.6, 1.62], [0.72, 1.15], [0.56, 0.7]].map(function (p) { return new THREE.Vector3(p[0], p[1], 0); }));
    g.add(new THREE.Mesh(geos.kbh || (geos.kbh = new THREE.TubeGeometry(path, 60, 0.145, 20)), steel()));
    var f = decal('kb' + kg, 512, 512, geos.kbf || (geos.kbf = new THREE.SphereGeometry(1.004, 40, 30, Math.PI / 2 - 0.62, 1.24, Math.PI / 2 - 0.62, 1.24)), function (c) {
      c.fillStyle = ink(col); c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 ' + (String(kg).length > 2 ? 190 : 270) + 'px ' + FONT; c.fillText(String(kg), 256, 240); c.font = '800 64px ' + FONT; c.fillText('KG', 256, 400);
    }); g.add(f);
  }
  function rings(g, kg) {
    var wood = mat('wood', { color: srgb('#D9A66A'), roughness: 0.5, metalness: 0 }), tape = mat('tape', { color: srgb('#202124'), roughness: 0.85 });
    [-0.95, 0.95].forEach(function (x) {
      var r = new THREE.Mesh(geos.ring || (geos.ring = new THREE.TorusGeometry(0.62, 0.105, 28, 80)), wood); r.position.set(x, 1.6, 0); r.rotation.y = 0.35 * (x < 0 ? 1 : -1); g.add(r);
      var s = new THREE.Mesh(geos.strap || (geos.strap = new THREE.BoxGeometry(0.11, 0.86, 0.03)), tape); s.position.set(x, 2.76, 0); g.add(s);
      var b = new THREE.Mesh(geos.strapb || (geos.strapb = new THREE.TorusGeometry(0.15, 0.03, 10, 30)), tape); b.position.set(x, 2.22, 0); b.rotation.y = Math.PI / 2; g.add(b);
    });
    var bar = rod('rig', 0.075, 3.5, steel()); bar.position.y = 3.2; g.add(bar);
    var list = platesPerSide(kg * 2, 0).list.slice(0, 4), z = 0.5;
    list.forEach(function (p, i) { var o = plate(p); o.rotation.y = -Math.PI / 2; z += o.userData.t / 2; o.position.set(0, PSIZE[p][0] * K, z); z += o.userData.t / 2 + 0.02; g.add(o); tween('hang' + i, 0.2 + i * 0.1, 0.5, ease, function (t) { o.position.x = (1 - t) * 3.4; o.rotation.z = (1 - t) * -3.6; }); });
  }
  function band(g, kg) {
    // A flat loop standing on its edge: four faces swept round, always upright.
    var w = 0.1 + Math.min(0.3, (kg || 1) * 0.013), N = 200, pos = [], idx = [], at = function (a, side, up) {
      var x = Math.cos(a) * 1.7, z = Math.sin(a) * 0.72 + Math.cos(a * 2) * 0.16, dx = -Math.sin(a) * 1.7, dz = Math.cos(a) * 0.72 - Math.sin(a * 2) * 0.32, l = Math.hypot(dx, dz);
      return [x + dz / l * side, w + 0.09 + Math.sin(a * 2 + 0.7) * 0.09 + up, z - dx / l * side];
    };
    var c = [[-0.03, -w], [-0.03, w], [0.03, w], [0.03, -w]];
    for (var f = 0; f < 4; f++) for (var i = 0; i <= N; i++) {
      var a = i / N * Math.PI * 2, p = c[f], q = c[(f + 1) % 4], k = pos.length / 3; pos.push.apply(pos, at(a, p[0], p[1]).concat(at(a, q[0], q[1])));
      if (i < N) idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
    var geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    var m = new THREE.Mesh(geo, mat('band' + colourFor(kg), { color: srgb(colourFor(kg)), roughness: 0.55, metalness: 0, side: THREE.DoubleSide })); g.add(m);
  }
  function colourFor(kg) { return (BELL.filter(function (b) { return kg <= b[0] * 1.2; })[0] || BELL[6])[1]; }
  /* o.kind = equipment, o.kg = weight, o.id = exercise, o.max = heaviest useful pin. */
  function equipment(o) {
    var fresh = show('gear', o.colour), kind = o.kind === 'smith' ? 'barbell' : o.kind === 'cable' || o.kind === 'machine' ? 'stack' : o.kind, same = !fresh && gear.night === night && gear.kind === kind && gear.id === o.id && gear.colour === o.colour;
    if (same && gear.kg === o.kg) { if (gear.reps !== o.reps) { if (o.reps > gear.reps) lift(); gear.reps = o.reps; } return; }
    var rebuild = !same || kind === 'dumbbell' || kind === 'kettlebell' || kind === 'bodyweight' || kind === 'band', g = groups.gear;
    if (rebuild) {
      tweens = tweens.filter(function (t) { return t.name === 'lit'; }); clear(g); gear.parts = new THREE.Group(); g.add(gear.parts); gear.clips = []; gear.big = 0;
      if (kind === 'barbell') { barbell(gear.parts); gear.clips = [0, 1].map(function () { var c = rod('clip', 0.15, 0.09, black()); gear.parts.add(c); return c; }); }
      else if (kind === 'stack') stack(gear.parts, o.colour);
      else (kind === 'dumbbell' ? dumbbell : kind === 'kettlebell' ? kettlebell : kind === 'band' ? band : rings)(gear.parts, o.kg, o.colour);
    }
    gear.kind = kind; gear.id = o.id; gear.kg = o.kg; gear.reps = o.reps; gear.colour = o.colour; gear.night = night;
    var p = gear.parts; floor.position.y = 0; floorMat.opacity = 0.34; light(4.6, 1);
    var yaw = 0, b;
    if (kind === 'barbell') { load(platesPerSide(o.kg, 20).list, rebuild); p.position.y = barY(); yaw = -0.98; b = { w: 5, h: 2.15, x: 0.22, y: Math.max(0.85, barY()), z: 0, el: 0.17, fov: 34 }; }
    else if (kind === 'stack') { setPin(o.kg, o.max); yaw = 0.42; b = { w: 3.7, h: 3.1, x: 0, y: 1.55, z: 0, el: 0.15, fov: 26 }; }
    else if (kind === 'dumbbell') { p.position.y = p.userData.r; yaw = -0.72; b = { w: 2.9, h: 1.62, x: 0, y: p.userData.r, z: 0, el: 0.24, fov: 28 }; }
    else if (kind === 'kettlebell') { p.position.y = 0.86; yaw = 0.14; b = { w: 2.8, h: 2.8, x: 0, y: 1.32, z: 0, el: 0.13, fov: 26 }; }
    else if (kind === 'band') { yaw = 0.3; b = { w: 3.9, h: 1.5, x: 0, y: 0.35, z: 0, el: 0.42, fov: 28 }; }
    else { yaw = 0.42; b = { w: 3.9, h: 3.3, x: 0, y: 1.62, z: 0, el: 0.07, fov: 28 }; }
    gear.y = p.position.y;
    if (!same) { spin.to = yaw; spin.yaw = still ? yaw : yaw + (kind === 'barbell' ? 0.55 : 0.9); spin.v = 0; spin.t = 0; }
    if (rebuild && !same && kind !== 'stack' && kind !== 'barbell') tween('rise', 0, 0.6, back, function (t) { p.scale.setScalar(0.72 + 0.28 * t); });
    frame(b, fresh);
  }
  /* One clean rep. */
  function lift() {
    if (mode !== 'gear' || still || !gear.parts) return;
    if (gear.kind === 'stack') { if (gear.n) tween('hoist', 0, 1.05, function (t) { return t; }, function (t) { hoist(0.3 + Math.sin(t * Math.PI) * 0.68); }); return; }
    var p = gear.parts, y = gear.y || 0, high = gear.kind === 'barbell' ? 0.55 : 0.6;
    tween('rep', 0, 0.95, function (t) { return t; }, function (t) {
      // Up, a pause, down, one small bounce.
      var a = t < 0.36 ? inOut(t / 0.36) : t < 0.46 ? 1 : t < 0.78 ? 1 - Math.pow((t - 0.46) / 0.32, 2) : Math.sin((t - 0.78) / 0.22 * Math.PI) * 0.09;
      p.position.y = y + a * high; p.rotation.z = Math.sin(t * Math.PI * 2) * 0.02 * (1 - t);
    });
  }

  /* ---------- weeks as stacks of iron ----------
     o.cols = [{ discs: [colour, ...] }], oldest first. */
  var tower = { key: '' }, DISC = 0.17;
  function weeks(o) {
    var fresh = show('tower', o.colour), g = groups.tower, n = o.cols.length, shape = JSON.stringify(o.cols), rebuilt = shape !== tower.key || fresh;
    var pos = function (i) { var u = (i - (n - 1) / 2); return [u * 0.74, u * 0.5]; };
    if (shape !== tower.key) {
      clear(g); tower.key = shape; tower.hits = []; tower.cells = [];
      o.cols.forEach(function (c, i) {
        c.discs.forEach(function (col, k) { tower.cells.push([i, k, col]); });
        var hb = new THREE.Mesh(geos.hit || (geos.hit = new THREE.BoxGeometry(0.74, 1, 0.8)), mat('hit', { visible: false })), h = Math.max(0.7, c.discs.length * DISC + 0.4), q = pos(i); hb.userData = { i: i, flat: true }; hb.scale.y = h; hb.position.set(q[0], h / 2, q[1]); g.add(hb); tower.hits.push(hb);
        var foot = new THREE.Mesh(geos.foot || (geos.foot = new THREE.CylinderGeometry(0.4, 0.4, 0.012, 48)), mat('foot', { color: srgb('#C9C9C5'), roughness: 0.8 })); foot.position.set(q[0], 0.006, q[1]); foot.receiveShadow = true; g.add(foot);
      });
      var geo = geos.disc; if (!geo) { var R = 0.38, h = DISC / 2 - 0.008; geo = turned('disc', [[0.07, -h + 0.02], [R * 0.72, -h + 0.02], [R * 0.76, -h], [R - 0.02, -h], [R, -h + 0.02], [R, h - 0.02], [R - 0.02, h], [R * 0.76, h], [R * 0.72, h - 0.02], [0.07, h - 0.02]], 56); geo.rotateZ(Math.PI / 2); geos.disc = geo; }
      if (tower.cells.length) { tower.mesh = new THREE.InstancedMesh(geo, mat('discs', { color: 0xf2f2f2, roughness: 0.5, metalness: 0, envMapIntensity: 0.55 }), tower.cells.length); tower.mesh.castShadow = tower.mesh.receiveShadow = true; tower.mesh.frustumCulled = false; g.add(tower.mesh); } else tower.mesh = null;
    }
    if (tower.mesh) {
      var paint = function () {
        var fade = srgb(o.colour);
        tower.cells.forEach(function (c, k) { var x = srgb(c[2]); if (c[0] !== o.sel) x.lerp(fade, night ? 0.62 : 0.3); tower.mesh.setColorAt(k, x); }); tower.mesh.instanceColor.needsUpdate = true; dirty = true; wake();
      }, m4 = new THREE.Matrix4(), put = function (time) {
        tower.cells.forEach(function (c, k) {
          var q = pos(c[0]), a = time == null ? 1 : Math.max(0, Math.min(1, (time * 1.9 - c[0] * 0.055 - c[1] * 0.045) / 0.45)), s = a > 0 ? 1 : 0.0001;
          m4.makeScale(s, s, s); m4.setPosition(q[0], (c[1] + 0.5) * DISC + (1 - ease(a)) * 3.2 + 0.012, q[1]); tower.mesh.setMatrixAt(k, m4);
        }); tower.mesh.instanceMatrix.needsUpdate = true;
      };
      if (rebuilt) tween('grow', 0.1, 1.25, function (t) { return t; }, function (t) { put(t >= 1 ? null : t); });
      paint();
    }
    floor.position.y = 0; floorMat.opacity = 0.2; light(6.6, 1);
    if (fresh) { spin.to = -0.3; spin.yaw = still ? -0.3 : -0.85; }
    frame({ w: 8.7, h: 5.7, x: 0, y: 1, z: 0, el: 0.42, fov: 24 }, fresh);
  }

  /* ---------- plans as plates ---------- */
  var plans = { list: [], key: '', at: null };
  function planPlates(o) {
    var fresh = show('plans', o.colour), g = groups.plans, name = JSON.stringify(o.items), n = o.items.length, R = 1.05;
    if (name !== plans.key) {
      clear(g); plans.key = name;
      plans.list = o.items.map(function (it, i) { var p = new THREE.Group(), b = plateBody(R, 0.3, it.colour, it.top, it.bottom); p.add(b); p.userData.i = i; p.body = b; g.add(p); return p; });
      plans.at = null;
    }
    var from = plans.at == null || fresh ? o.sel - (still ? 0 : 1.6) : plans.at, gap = o.sel - from;
    if (Math.abs(gap) > n / 2 && n > 2 && plans.at != null && !fresh) { from += gap > 0 ? n : -n; }   // go round the short way
    var put = function (at) {
      plans.at = at;
      plans.list.forEach(function (p, i) {
        var d = i - at; if (n > 2) { d = ((d % n) + n) % n; if (d > n / 2) d -= n; }
        var a = Math.abs(d); p.position.set(d * 1.62, R, -a * 1.5); p.rotation.y = -Math.PI / 2 + 0.42 - Math.max(-1, Math.min(1, d)) * 0.3; p.body.rotation.x = d * 1.62 / R; p.visible = a < 2.6;
      });
    };
    if (from !== o.sel) tween('roll', 0, fresh ? 1.1 : 0.75, inOut, function (t) { put(from + (o.sel - from) * t); }); else put(o.sel);
    if (still) put(o.sel);
    floor.position.y = 0; floorMat.opacity = 0.32; light(4.6, 0.8);
    frame({ w: 3.7, h: 2.25, x: 0, y: 1.02, z: 0, el: 0.13, fov: 28 }, fresh);
  }

  return {
    init: init, body: body, figure: figure, hasFigure: function () { return !!fig; }, equipment: equipment, weeks: weeks, plans: planPlates, lift: lift,
    size: function (w, h, top, bottom) {
      if (!ok || (w === W && h === H && top === inset.top && bottom === inset.bottom)) return;
      var same = w === W && h === H; W = w; H = h; inset = { top: top, bottom: bottom };
      if (!same) { renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }
      aim = goal(); for (var k in aim) cam[k] = aim[k]; aim = null; dirty = true; wake();
    },
    /* OLED: low light, coloured edges and a glow on the floor in place of a bright room. */
    dark: function (on, colour) {
      if (!ok) return;
      if (on !== night) {
        night = on; var k = on ? 'night' : 'day'; scene.environment = envs[k] || (envs[k] = studio(on));
        hemi.intensity = on ? 0.07 : 0.3; key.intensity = on ? 0.78 : 0.92; glow.visible = on;
        black().color.copy(srgb(on ? '#2C2D31' : '#1D1E21')); black().roughness = on ? 0.4 : 0.48; mat('foot', { color: srgb('#C9C9C5'), roughness: 0.8 }).color.copy(srgb(on ? '#2A2B2F' : '#C9C9C5'));
        if (mats.plaster) mats.plaster.envMapIntensity = on ? 0.5 : 0.34;
        dirty = true;
      }
      var c = srgb(colour || '#FFFFFF'); glow.material.color.copy(c);
      rims[0].color.copy(on ? c.clone().lerp(srgb('#FFFFFF'), 0.25) : srgb('#FFFFFF')); rims[0].intensity = on ? 1.7 : 0.5; rims[1].color.copy(rims[0].color); rims[1].intensity = on ? 1.1 : 0; dirty = true; wake();
    },
    still: function (v) { still = v; if (!v) return; spin.t = 99; spin.v = 0; var t = tweens; tweens = []; t.forEach(function (x) { x.fn(1); if (x.done) x.done(); }); },
    label: function (t) { if (renderer) renderer.domElement.setAttribute('aria-label', t); },
    pause: function () { shown = false; last = 0; if (host) host.classList.remove('live'); },
    resume: function () { if (!shown && mode) { shown = true; host.classList.add('live'); dirty = true; wake(); } },
    view: function () { return { mode: mode, drawing: !!raf, ratio: ratio, sides: gear.sides.map(function (s) { return s.kg; }), slabs: gear.n }; }
  };
})();
