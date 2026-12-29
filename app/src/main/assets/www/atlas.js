/* KINETIC skin: 3D muscle atlas (Three.js r128), ported from the KINETIC design.
   Colors come from real data: sets logged this week and when each muscle was last trained. */
'use strict';

var ATLAS_GROUPS = {
  chest:      { name: 'Chest', full: 'Pectoralis Major', side: 'front', m: ['Chest'] },
  shoulders:  { name: 'Shoulders', full: 'Deltoids', side: 'front', m: ['Front delts', 'Side delts', 'Rear delts'] },
  biceps:     { name: 'Biceps', full: 'Biceps Brachii', side: 'front', m: ['Biceps'] },
  triceps:    { name: 'Triceps', full: 'Triceps Brachii', side: 'back', m: ['Triceps'] },
  core:       { name: 'Core', full: 'Rectus Abdominis & Obliques', side: 'front', m: ['Abs'] },
  quads:      { name: 'Quads', full: 'Quadriceps Femoris', side: 'front', m: ['Quads'] },
  traps:      { name: 'Traps', full: 'Trapezius', side: 'back', m: ['Traps'] },
  lats:       { name: 'Back', full: 'Lats & Upper Back', side: 'back', m: ['Lats', 'Upper back'] },
  erectors:   { name: 'Lower back', full: 'Spinal Erectors', side: 'back', m: ['Lower back'] },
  glutes:     { name: 'Glutes', full: 'Gluteus Maximus & Medius', side: 'back', m: ['Glutes'] },
  hamstrings: { name: 'Hamstrings', full: 'Hamstrings', side: 'back', m: ['Hamstrings'] },
  calves:     { name: 'Calves', full: 'Gastrocnemius & Soleus', side: 'back', m: ['Calves'] }
};
var ATLAS_COLORS = { recovering: '#F59E0B', on: '#00C896', building: '#0EA5E9', rest: null };

var Atlas = (function () {
  var scene, camera, renderer, controls, body, ready = false, auto = false, target = null, moving = false, dirty = true, visible = true, size = [0, 0];
  var raf = 0, step = null, painted = '';
  var status = {}, selected = 'chest', hovered = null, onPick = null;
  var BASE, BONE, mesh = null, vgroup = null, colors = null, GROUP_IDS = [];

  // Decodes the bundled model (vendor/atlas-model.js) into one mesh with a muscle group per vertex.
  function bytes(b64) { var s = atob(b64), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; }
  var geometry = null;
  function modelGeometry() {
    if (geometry) return geometry;   // Kinetic and Bumper share one copy
    var M = window.ATLAS_MODEL, n = M.n, q = new Uint16Array(bytes(M.pos)), nq = new Int8Array(bytes(M.nrm));
    var pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
    for (var i = 0; i < n * 3; i++) { var k = i % 3; pos[i] = M.lo[k] + q[i] / 65535 * (M.hi[k] - M.lo[k]); nor[i] = nq[i] / 127; }
    vgroup = new Uint8Array(bytes(M.grp)); GROUP_IDS = M.groups; colors = new Float32Array(n * 3);
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(bytes(M.idx)), 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    window.ATLAS_MODEL = null;   // free the text copy
    return (geometry = g);
  }

  /* Frames are requested only while something moves, so a still model costs no battery. */
  function wake() { if (!raf && step && visible && !document.hidden) raf = requestAnimationFrame(step); }
  function build() {
    BASE = new THREE.Color(0x9e3636); BONE = new THREE.Color(0xcfc4b8);
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100); camera.position.set(0, -0.05, 7.4);
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
    renderer.domElement.style.display = 'block'; renderer.domElement.style.touchAction = 'none';
    renderer.domElement.setAttribute('aria-label', '3D muscle model. Tap a muscle to see its sets this week.');
    renderer.domElement.setAttribute('role', 'img');
    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.target.set(0, -0.18, 0); controls.enableDamping = true; controls.dampingFactor = 0.06; controls.enablePan = false;
    controls.minDistance = 2.8; controls.maxDistance = 10; controls.maxPolarAngle = Math.PI * 0.85; controls.update();
    controls.addEventListener('start', function () { moving = false; auto = false; });

    scene.add(new THREE.AmbientLight(0xdbeafe, 0.65));
    var k = new THREE.DirectionalLight(0xffffff, 1.15); k.position.set(4, 7, 5); scene.add(k);
    var r = new THREE.DirectionalLight(0x38bdf8, 0.85); r.position.set(-5, 5, -5); scene.add(r);
    var b = new THREE.DirectionalLight(0xfde68a, 0.6); b.position.set(3, 2, -6); scene.add(b);
    scene.add(new THREE.HemisphereLight(0x38bdf8, 0x0f172a, 0.45));
    var ringMat = new THREE.MeshBasicMaterial({ color: 0x0ea5e9, side: THREE.DoubleSide, transparent: true, opacity: 0.38 });
    [[0.85, 0.92], [0.55, 0.57]].forEach(function (rr) { var ring = new THREE.Mesh(new THREE.RingGeometry(rr[0], rr[1], 64), ringMat); ring.rotation.x = -Math.PI / 2; ring.position.y = -2.24; scene.add(ring); });

    body = new THREE.Group(); scene.add(body);
    mesh = new THREE.Mesh(modelGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.05, side: THREE.DoubleSide }));
    body.add(mesh);

    var ray = new THREE.Raycaster(), ptr = new THREE.Vector2(), down = { x: 0, y: 0 }, el = renderer.domElement;
    function aim(e) { var r = el.getBoundingClientRect(); ptr.x = ((e.clientX - r.left) / r.width) * 2 - 1; ptr.y = -((e.clientY - r.top) / r.height) * 2 + 1; ray.setFromCamera(ptr, camera); var h = ray.intersectObject(mesh, false); if (!h.length || !h[0].face) return null; return GROUP_IDS[vgroup[h[0].face.a]] || null; }
    el.addEventListener('pointerdown', function (e) { down = { x: e.clientX, y: e.clientY }; });
    el.addEventListener('pointermove', function (e) { if (e.pointerType !== 'mouse') return; var h = aim(e); if (h !== hovered) { hovered = h; el.style.cursor = h ? 'pointer' : 'grab'; paint(); } });
    el.addEventListener('pointerup', function (e) { if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return; var h = aim(e); if (h && onPick) onPick(h); });

    // Off-screen (scrolled away) = no drawing at all.
    if (window.IntersectionObserver) new IntersectionObserver(function (es) { visible = es[0].isIntersecting; if (visible) { dirty = true; wake(); } }).observe(renderer.domElement);
    var center = new THREE.Vector3(0, -0.18, 0);
    document.addEventListener('visibilitychange', wake);
    controls.addEventListener('change', function () { dirty = true; wake(); });
    el.addEventListener('webglcontextrestored', function () { dirty = true; wake(); });
    var lastT = 0;
    step = function (now) {
      raf = 0;
      var dt = Math.min(0.05, Math.max(0, (now - lastT) / 1000)); lastT = now;
      if (!visible || document.hidden || !renderer.domElement.isConnected) return;
      if (moving && target) { camera.position.lerp(target, 0.12); controls.target.lerp(center, 0.12); dirty = true; if (camera.position.distanceTo(target) < 0.03) { camera.position.copy(target); moving = false; } }
      var spin = auto && !document.body.classList.contains('still');
      if (spin) { body.rotation.y += 0.48 * dt; dirty = true; }
      if (controls.update()) dirty = true;   // only true while dragging or easing out
      if (dirty) { renderer.render(scene, camera); dirty = false; if (moving || spin) wake(); }
    };
    ready = true;
  }

  // One color per muscle group, written into the vertex colors (one draw call for the whole body).
  function paint() {
    if (!mesh) return;
    var key = JSON.stringify([status, selected, hovered]); if (key === painted) return; painted = key;
    var tab = [BONE], c = new THREE.Color(), white = new THREE.Color(0xffffff);
    for (var gi = 1; gi < GROUP_IDS.length; gi++) {
      var id = GROUP_IDS[gi], col = ATLAS_COLORS[status[id] || 'rest'];
      if (id === selected || id === hovered) { c.set(col || '#94A3B8').lerp(white, id === selected ? 0.18 : 0.08); }
      else if (col) c.set(col).lerp(BASE, 0.35);
      else c.copy(BASE);
      tab.push(c.clone());
    }
    var lin = tab;
    for (var i = 0, n = vgroup.length; i < n; i++) { var t = lin[vgroup[i]] || lin[0]; colors[i * 3] = t.r; colors[i * 3 + 1] = t.g; colors[i * 3 + 2] = t.b; }
    mesh.geometry.attributes.color.needsUpdate = true;
    dirty = true; wake();
  }

  return {
    isReady: function () { return ready; },
    decoded: function () { return !!geometry; },
    source: function () { return { geo: modelGeometry(), group: vgroup, names: GROUP_IDS }; },
    mount: function (el, st, sel, pick) {
      if (!window.THREE || !el) return;
      if (!ready) build();
      status = st || {}; selected = sel; onPick = pick;
      if (renderer.domElement.parentNode !== el) el.appendChild(renderer.domElement);
      var w = el.clientWidth || 340, h = el.clientHeight || 300;
      if (w !== size[0] || h !== size[1]) { size = [w, h]; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }
      paint(); dirty = true; wake();
    },
    view: function (mode) {
      if (!ready) return;
      if (mode === 'orbit') { moving = false; auto = true; wake(); return; }
      auto = false; body.rotation.y = 0; target = new THREE.Vector3(0, -0.05, mode === 'back' ? -7.4 : 7.4); moving = true; wake();
    }
  };
})();

/* Loads a bundled script once. Everyone who asked while it was loading is called when it's there. */
var scriptWait = {};
function loadScript(src, have, cb) {
  if (have()) { cb(); return; }
  if (scriptWait[src]) { scriptWait[src].push(cb); return; }
  var q = scriptWait[src] = [cb], s = document.createElement('script'); s.src = src;
  s.onload = function () { delete scriptWait[src]; q.forEach(function (f) { f(); }); };
  s.onerror = function () { delete scriptWait[src]; s.remove(); };   // the next render tries again
  document.head.appendChild(s);
}
/* Loads Three.js only when a 3D skin needs it. */
function loadAtlasLibs(cb) {
  loadScript('vendor/three.min.js', function () { return !!window.THREE; }, function () {
    loadScript('vendor/OrbitControls.js', function () { return !!THREE.OrbitControls; }, function () {
      loadScript('vendor/atlas-model.js', function () { return !!window.ATLAS_MODEL || Atlas.decoded() || Atlas.isReady(); }, cb);
    });
  });
}
