'use strict';
/* Crumple the page into a ball and throw it: away, at the glass, or off either side. */
const Toss = (() => {
  const $ = s => document.querySelector(s);
  const R = .2, G = 9.8, HAND = { y: 1.05, z: 1.4 }, GLASS = 2.75;
  let renderer, scene, camera, hud, hudCam, hudTex, hudCtx, paper, mat, shadow, arc, glow;
  let flat = [], ball = [], fold = [], size = { w: .8, h: 1.2 };
  let state = 'flat', t0 = 0, last = 0, on = false, dir = 'back', crack = 0, shake = 0, endAt = 0, score = 0, hit = false, raf = 0;
  const pos = new THREE.Vector3(), vel = new THREE.Vector3(), spin = new THREE.Vector3();
  let ac, rec, film;

  /* ---------- sound ---------- */
  function sound(kind, strength = 1) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      if (!ac) { ac = new AC(); ac.tap = ac.createMediaStreamDestination?.(); } ac.resume();
      const len = kind === 'crumple' ? 1.3 : kind === 'swish' ? .35 : .22, b = ac.createBuffer(1, ac.sampleRate * len | 0, ac.sampleRate), d = b.getChannelData(0);
      let low = 0, burst = 0;
      for (let i = 0; i < d.length; i++) {
        const w = Math.random() * 2 - 1, k = i / d.length;
        if (kind === 'crumple') { if (Math.random() < .0016) burst = .4 + Math.random(); burst *= .995; d[i] = w * burst * .7 * (1 - k * .6); }
        else if (kind === 'swish') d[i] = (low += (w - low) * (.03 + .2 * k)) * Math.sin(Math.PI * k) * .9;
        else d[i] = ((low += (w - low) * .06) * 3 + w * .25 * (1 - k) ** 6) * (1 - k) ** 3;
      }
      const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; g.gain.value = Math.min(1, strength);
      s.connect(g); g.connect(ac.destination); if (ac.tap) g.connect(ac.tap); s.start();
    } catch (e) { console.warn(e); }
  }

  /* ---------- the room ---------- */
  function texture(w, h, paint) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'));
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; return t;
  }
  function build() {
    renderer = new THREE.WebGLRenderer({ canvas: $('#arena'), antialias: true, preserveDrawingBuffer: true });
    renderer.outputEncoding = THREE.sRGBEncoding; renderer.autoClear = false;
    scene = new THREE.Scene(); scene.background = new THREE.Color('#0b080c'); scene.fog = new THREE.Fog('#0b080c', 8, 19);
    camera = new THREE.PerspectiveCamera(50, 1, .05, 60);
    scene.add(new THREE.HemisphereLight('#cfd6ff', '#3a281c', .72));
    const key = new THREE.DirectionalLight('#ffe2bd', .72); key.position.set(-2, 4, 3); scene.add(key);
    const lamp = new THREE.PointLight('#ff9a4d', .9, 9, 2); lamp.position.set(1.6, 2.4, -4); scene.add(lamp);
    const wood = texture(1024, 1024, c => {
      for (let x = 0; x < 1024; x += 128) {
        c.fillStyle = `hsl(24 34% ${17 + Math.random() * 7}%)`; c.fillRect(x, 0, 128, 1024);
        for (let i = 0; i < 90; i++) { c.fillStyle = `rgba(20,9,3,${Math.random() * .22})`; c.fillRect(x + Math.random() * 126, Math.random() * 1024, 1 + Math.random() * 2, 60 + Math.random() * 400); }
        c.fillStyle = '#0d0603'; c.fillRect(x, 0, 3, 1024); c.fillRect(x, Math.random() * 1000, 128, 3);
      }
    });
    wood.wrapS = wood.wrapT = THREE.RepeatWrapping; wood.repeat.set(5, 5);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.MeshStandardMaterial({ map: wood, roughness: .75 }));
    floor.rotation.x = -Math.PI / 2; floor.position.z = -6; scene.add(floor);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(30, 12), new THREE.MeshStandardMaterial({ color: '#2a2029', roughness: 1 }));
    wall.position.set(0, 6, -12); scene.add(wall);
    const metal = new THREE.MeshStandardMaterial({ color: '#8b9099', roughness: .4, metalness: .55, side: THREE.DoubleSide });
    const bin = new THREE.Group();
    for (let i = 0; i < 22; i++) { const a = i / 22 * Math.PI * 2, bar = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, .8, 6), metal); bar.position.set(Math.cos(a) * .4, .4, Math.sin(a) * .4); bin.add(bar); }
    for (const [r, y, th] of [[.4, .8, .035], [.4, .42, .014], [.4, .03, .03]]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(r, th, 8, 40), metal); ring.rotation.x = Math.PI / 2; ring.position.y = y; bin.add(ring); }
    bin.position.set(0, 0, -4.3); scene.add(bin);
    const soft = texture(128, 128, c => { const g = c.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, '#000c'); g.addColorStop(1, '#0000'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
    shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: soft, transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; scene.add(shadow);
    arc = new THREE.Group();
    for (let i = 0; i < 14; i++) arc.add(new THREE.Mesh(new THREE.SphereGeometry(.018, 8, 8), new THREE.MeshBasicMaterial({ color: '#ff8a3d', transparent: true, opacity: 1 - i / 16, fog: false })));
    scene.add(arc);
    hud = new THREE.Scene(); hudCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const c = document.createElement('canvas'); c.width = c.height = 1024; hudCtx = c.getContext('2d');
    hudTex = new THREE.CanvasTexture(c); hudTex.encoding = THREE.sRGBEncoding;
    glow = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: hudTex, transparent: true, depthTest: false }));
    hud.add(glow);
    addEventListener('resize', fit); new ResizeObserver(fit).observe($('#arena'));
  }
  function fit() {
    const cv = $('#arena'), w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
    const k = Math.min(devicePixelRatio || 1, 2);
    renderer.setPixelRatio(k); renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.position.set(0, 1.65, 4); camera.lookAt(0, 1.1, 0); camera.updateProjectionMatrix();
    if (paper) { renderer.clear(); renderer.render(scene, camera); if (crack > 0) renderer.render(hud, hudCam); } // never flash blank
  }
  // what the camera can see at depth z
  function view(z) {
    const d = camera.position.z - z, mid = 1.65 - d * .55 / 4, half = d * Math.tan(camera.fov * Math.PI / 360);
    return { bottom: mid - half, top: mid + half, side: half * camera.aspect, mid };
  }

  /* ---------- the page and the ball ---------- */
  function page(source) {
    if (paper) { scene.remove(paper); paper.geometry.dispose(); mat.map.dispose(); mat.dispose(); }
    const v = view(1.8), ratio = source.width / source.height;
    let h = (v.top - v.bottom) * .74, w = h * ratio;
    if (w > v.side * 1.7) { w = v.side * 1.7; h = w / ratio; }
    size = { w, h };
    const geo = new THREE.PlaneGeometry(w, h, 44, 60);
    const map = new THREE.CanvasTexture(source); map.encoding = THREE.sRGBEncoding; map.anisotropy = 8;
    mat = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, flatShading: true, roughness: .92, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: .12 });
    paper = new THREE.Mesh(geo, mat); paper.frustumCulled = false; scene.add(paper);
    const facets = Array.from({ length: 46 }, () => ({ n: new THREE.Vector3().randomDirection(), d: .72 + Math.random() * .5 }));
    const creases = Array.from({ length: 9 }, () => ({ a: Math.random() * 6.3, o: Math.random() - .5, s: Math.random() < .5 ? -1 : 1 }));
    const p = geo.attributes.position, uv = geo.attributes.uv; flat = []; ball = []; fold = [];
    for (let i = 0; i < p.count; i++) {
      const u = uv.getX(i), vv = uv.getY(i);
      flat.push(new THREE.Vector3(p.getX(i), p.getY(i), 0));
      const th = (u - .5) * Math.PI * 2, ph = (1 - vv) * Math.PI;
      const dirv = new THREE.Vector3(Math.sin(ph) * Math.sin(th), Math.cos(ph), Math.sin(ph) * Math.cos(th));
      let r = 1.3; for (const f of facets) { const k = dirv.dot(f.n); if (k > .05) r = Math.min(r, f.d / k); }
      r *= R * (1 + .025 * Math.sin(dirv.x * 7 + dirv.y * 5) * Math.sin(dirv.z * 6 - dirv.y * 8));
      ball.push(dirv.multiplyScalar(r));
      let z = 0; for (const c of creases) z += c.s * Math.abs(((u - .5) * Math.cos(c.a) + (vv - .5) * Math.sin(c.a)) - c.o);
      fold.push(z);
    }
  }
  function shape(k) { // 0 flat, 1 ball
    const p = paper.geometry.attributes.position, a = Math.sin(Math.PI * Math.min(1, k * 1.15)) * .12, e = k * k * (3 - 2 * k), tmp = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      tmp.copy(flat[i]).multiplyScalar(1 - .35 * Math.sin(Math.PI * k)).lerp(ball[i], e);
      p.setXYZ(i, tmp.x, tmp.y, tmp.z + fold[i] * a);
    }
    p.needsUpdate = true; paper.geometry.computeBoundingSphere();
  }

  /* ---------- throwing ---------- */
  const power = () => +$('#power').value, angle = () => +$('#angle').value * Math.PI / 180;
  function launch() {
    const s = 2.4 + power() * .82, a = angle(), v = new THREE.Vector3();
    if (dir === 'back') v.set(0, Math.sin(a) * s, -Math.cos(a) * s);
    else if (dir === 'left' || dir === 'right') v.set((dir === 'left' ? -1 : 1) * Math.cos(a) * s, Math.sin(a) * s, -.4);
    else { // at the glass: the angle picks how high it lands, the power how fast
      const q = view(GLASS), y = q.bottom + R + (q.top - q.bottom - 2 * R) * (.15 + .85 * +$('#angle').value / 75), T = .62 - power() * .038;
      v.set(0, (y - HAND.y) / T + G * T / 2, (GLASS - HAND.z) / T);
    }
    return v;
  }
  function aim() {
    const v = launch(), T = dir === 'front' ? (GLASS - HAND.z) / v.z : .45;
    arc.children.forEach((d, i) => { const t = (i + 1) / 15 * T; d.position.set(v.x * t, HAND.y + v.y * t - G * t * t / 2, HAND.z + v.z * t); d.scale.setScalar(dir === 'front' ? .6 : 1); });
  }
  function toss() {
    if (state !== 'held') return;
    vel.copy(launch()); spin.set(4 + Math.random() * 6, Math.random() * 6 - 3, Math.random() * 6 - 3);
    state = 'air'; hit = false; endAt = 0; arc.visible = false; ui(); sound('swish', .3 + power() / 14);
  }
  function say(text) { const s = $('#status'); s.textContent = text; clearTimeout(say.t); say.t = setTimeout(() => { s.textContent = ''; }, 2600); }

  function smash() {
    const p = pos.clone().project(camera), x = (p.x + 1) * 512, y = (1 - p.y) * 512, hard = power();
    const cv = $('#arena'), sx = 1024 / cv.clientWidth, sy = 1024 / cv.clientHeight, u = (sx + sy) / 2;
    hudCtx.clearRect(0, 0, 1024, 1024); hudCtx.save(); hudCtx.translate(x, y); hudCtx.scale(sx / u, sy / u);
    const ring = hudCtx.createRadialGradient(0, 0, 10, 0, 0, 60 + hard * 22); ring.addColorStop(0, '#ffffff40'); ring.addColorStop(1, '#ffffff00');
    hudCtx.fillStyle = ring; hudCtx.fillRect(-520, -520, 1040, 1040);
    if (hard >= 6) {
      hudCtx.lineCap = 'round';
      const n = 7 + hard, rings = [[], [], []];
      for (let i = 0; i < n; i++) {
        let a = i / n * 6.283 + Math.random() * .4, r = 24; hudCtx.beginPath(); hudCtx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        const end = 90 + Math.random() * hard * 55; let j = 0;
        while (r < end) { r += 25 + Math.random() * 60; a += (Math.random() - .5) * .25; hudCtx.lineTo(Math.cos(a) * r, Math.sin(a) * r); if (j < 3) rings[j++].push([Math.cos(a) * r, Math.sin(a) * r]); }
        hudCtx.strokeStyle = '#eef6ffd9'; hudCtx.lineWidth = 1 + Math.random() * 3; hudCtx.stroke();
      }
      hudCtx.strokeStyle = '#eef6ff80'; hudCtx.lineWidth = 1.4;
      rings.forEach(g => g.forEach((q, i) => { const m = g[(i + 1) % g.length]; if (m && Math.random() < .7) { hudCtx.beginPath(); hudCtx.moveTo(...q); hudCtx.lineTo(...m); hudCtx.stroke(); } }));
    }
    hudCtx.restore(); hudTex.needsUpdate = true; crack = 1; shake = .012 * hard;
    sound('thud', .4 + hard / 12); navigator.vibrate?.(20 + hard * 8);
  }

  function fly(dt) {
    const prev = pos.clone();
    vel.y -= G * dt; pos.addScaledVector(vel, dt);
    paper.rotation.x += spin.x * dt; paper.rotation.y += spin.y * dt; paper.rotation.z += spin.z * dt;
    if (dir === 'front' && !hit && pos.z >= GLASS) {
      pos.z = GLASS; hit = true; smash();
      vel.set((Math.random() - .5) * .5, .25 * vel.y * (vel.y > 0 ? 1 : 0), -vel.z * (.04 + power() * .022)); // harder throw, bigger rebound
      paper.scale.set(1.3, 1.25, .5);
    }
    let floor = R * .9;
    if (hit && dir === 'front') floor = Math.max(floor, view(pos.z).bottom + R * .7); // it drops to the foot of the screen
    // the bin: in through the mouth, or off the rim
    const dx = pos.x, dz = pos.z + 4.3, d = Math.hypot(dx, dz);
    if (prev.y >= .8 && pos.y < .8 && d < .36 && !paper.userData.in) { paper.userData.in = true; say(`In the bin. ${++score}`); sound('thud', .5); }
    else if (paper.userData.in) { if (d > .2) { pos.x *= .2 / d; pos.z = -4.3 + dz * .2 / d; vel.x *= -.3; vel.z *= -.3; } }
    else if (pos.y < .8 + R && d < .4 + R) { pos.x = dx / d * (.4 + R); pos.z = -4.3 + dz / d * (.4 + R); vel.x = dx / d * 1.2; vel.z = dz / d * 1.2; vel.y *= .4; sound('thud', .25); }
    if (pos.z < -11.7) { pos.z = -11.7; vel.z *= -.35; }
    if (pos.y < floor) {
      pos.y = floor;
      if (vel.y < -1) sound('thud', Math.min(.4, -vel.y / 14));
      vel.y = vel.y < -.7 ? -vel.y * .36 : 0; vel.x *= .82; vel.z *= .82; spin.multiplyScalar(.75);
    }
    const gone = Math.abs(pos.x) > view(pos.z).side + R * 1.5 && (dir === 'left' || dir === 'right');
    if (gone) { state = 'done'; say('Out of the phone.'); endAt = performance.now() + 900; ui(); }
    else if (pos.y <= floor + .001 && vel.length() < .2) { state = 'done'; endAt = performance.now() + 1400; ui(); }
  }

  /* ---------- film ---------- */
  function record() {
    drop();
    const cv = $('#arena'), type = ['video/mp4;codecs=avc1.4d002a,mp4a.40.2', 'video/mp4', 'video/webm'].find(x => window.MediaRecorder && MediaRecorder.isTypeSupported(x));
    if (!type || !cv.captureStream) return;
    try {
      const stream = cv.captureStream(30); ac?.tap?.stream.getAudioTracks().forEach(t => stream.addTrack(t));
      const parts = [], r = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8e6 });
      r.ondataavailable = e => parts.push(e.data);
      r.onstop = () => { if (r.dropped) return; const ext = type.includes('mp4') ? 'mp4' : 'webm'; film = new File(parts, `toss-it.${ext}`, { type: `video/${ext}` }); $('#keepToss').hidden = false; };
      r.start(500); rec = r;
    } catch (e) { console.warn(e); }
  }
  function stop() { if (rec?.state === 'recording') rec.stop(); rec = null; }
  function drop() { if (rec) { rec.dropped = true; stop(); } film = null; $('#keepToss').hidden = true; }

  /* ---------- state ---------- */
  function ui() {
    $('#crumple').hidden = state !== 'flat';
    $('#aim').hidden = state !== 'held';
    $('#retry').hidden = state !== 'done';
  }
  function hold() {
    state = 'held'; pos.set(0, HAND.y, HAND.z); paper.scale.setScalar(1); paper.userData.in = false;
    arc.visible = true; aim(); ui();
  }
  function unfold() {
    drop(); state = 'flat'; shape(0); paper.position.set(0, view(1.8).mid, 1.8); paper.rotation.set(0, 0, 0); paper.scale.setScalar(1);
    paper.userData.in = false; crack = 0; arc.visible = false; ui();
  }
  function frame(now) {
    if (!on) return;
    raf = requestAnimationFrame(frame);
    step(now);
  }
  function step(now) {
    const dt = Math.min(.05, Math.max(0, (now - last) / 1000)); last = now;
    if (state === 'crumple') {
      const k = Math.min(1, (now - t0) / 1400);
      shape(k);
      paper.position.lerpVectors(new THREE.Vector3(0, view(1.8).mid, 1.8), new THREE.Vector3(0, HAND.y, HAND.z), k * k * k);
      paper.rotation.set(k * .9, k * 2.2, Math.sin(k * 25) * .08 * (1 - k));
      if (k === 1) hold();
    }
    if (state === 'air') { fly(dt / 2); if (state === 'air') fly(dt / 2); }
    if (state !== 'flat' && state !== 'crumple') paper.position.copy(pos);
    if (state === 'air' && paper.scale.z < 1) paper.scale.lerp(new THREE.Vector3(1, 1, 1), dt * 7);
    if (endAt && now > endAt) { endAt = 0; stop(); }
    shadow.visible = state !== 'flat';
    shadow.position.set(paper.position.x, .004, paper.position.z);
    const high = Math.max(0, paper.position.y - R); shadow.scale.setScalar(R * 2.8 + high * .25); shadow.material.opacity = Math.max(.15, 1 - high / 2.5);
    const sx = (Math.random() - .5) * shake, sy = (Math.random() - .5) * shake; shake *= Math.exp(-dt * 9);
    camera.position.set(sx, 1.65 + sy, 4);
    crack = Math.max(0, crack - dt * (state === 'done' ? .3 : .08)); glow.material.opacity = Math.min(1, crack * 2);
    renderer.clear(); renderer.render(scene, camera); if (crack > 0) renderer.render(hud, hudCam);
  }

  /* ---------- controls ---------- */
  function wire() {
    $('#crumple').addEventListener('click', () => { if (state !== 'flat') return; sound('crumple', .8); record(); state = 'crumple'; t0 = performance.now(); ui(); });
    $('#throw').addEventListener('click', toss);
    $('#retry').addEventListener('click', () => { record(); crack = 0; hold(); });
    for (const b of document.querySelectorAll('[data-dir]')) b.addEventListener('click', () => pick(b.dataset.dir));
    for (const id of ['#power', '#angle']) $(id).addEventListener('input', () => { labels(); if (state === 'held') aim(); });
    $('#keepToss').addEventListener('click', () => { if (film) keep(film); });
    let from = null; // or just flick it
    const cv = $('#arena');
    cv.addEventListener('pointerdown', e => { from = { x: e.clientX, y: e.clientY, t: performance.now() }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointerup', e => {
      if (!from) return; const dx = e.clientX - from.x, dy = e.clientY - from.y, ms = Math.max(30, performance.now() - from.t), len = Math.hypot(dx, dy); from = null;
      if (state !== 'held' || len < 40 || ms > 700) return;
      pick(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'back' : 'front');
      $('#power').value = Math.max(1, Math.min(10, Math.round(len / ms * 4.5))); labels(); toss();
    });
    cv.addEventListener('pointercancel', () => { from = null; });
  }
  function pick(d) {
    dir = d; document.querySelectorAll('[data-dir]').forEach(b => b.setAttribute('aria-pressed', b.dataset.dir === d));
    if (state === 'held') aim();
  }
  function labels() { $('#powerOut').textContent = $('#power').value; $('#angleOut').textContent = $('#angle').value + '°'; }

  return {
    open(source) {
      if (!renderer) { build(); wire(); labels(); }
      on = true; fit(); page(source); unfold(); last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
    },
    close() { on = false; cancelAnimationFrame(raf); if (renderer) drop(); },
    load(source) { if (on) { page(source); unfold(); } },
    reset() { if (on) unfold(); },
    step, // for tests
    get state() { return state; }, get pos() { return pos; }
  };
})();
