'use strict';
/* Crumple the page into a ball and throw it: away, at the glass, or off either side. */
const Toss = (() => {
  const $ = s => document.querySelector(s);
  const R = .2, G = 9.8, HAND = { y: .82, z: 1.4 }, GLASS = 2.75;
  let renderer, scene, camera, hud, hudCam, hudTex, hudCtx, paper, mat, shadow, arc, glow;
  let flat = [], ball = [], fold = [], size = { w: .8, h: 1.2 };
  let state = 'flat', t0 = 0, last = 0, on = false, kind = 'back', power = 0, crack = 0, shake = 0, score = 0, hit = false, raf = 0;
  const pos = new THREE.Vector3(), vel = new THREE.Vector3(), spin = new THREE.Vector3();
  let ac;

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
    bin = new THREE.Group();
    for (let i = 0; i < 22; i++) { const a = i / 22 * Math.PI * 2, bar = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, .8, 6), metal); bar.position.set(Math.cos(a) * .4, .4, Math.sin(a) * .4); bin.add(bar); }
    for (const [r, y, th] of [[.4, .8, .035], [.4, .42, .014], [.4, .03, .03]]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(r, th, 8, 40), metal); ring.rotation.x = Math.PI / 2; ring.position.y = y; bin.add(ring); }
    bin.position.set(0, 0, -3); bin.scale.set(BIN_R / .4, 1, BIN_R / .4); scene.add(bin);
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
  const BIN_R = .42, BIN_Y = .8, BIN_Z = -3;
  let bin, back = 0, pull = null, trail = [];
  // gx, gy: which way (screen, unit, y down). p: 0..1 how hard.
  function velocity(gx, gy, p) {
    const v = new THREE.Vector3();
    if (-gy >= Math.abs(gx) * .75) { // away, toward the bin
      const h = 2.6 + p * 3.9, yaw = Math.atan2(gx, -gy) * .6;
      v.set(Math.sin(yaw) * h, h, -Math.cos(yaw) * h);
      // a little help when the throw is nearly right
      const T = (v.y + Math.sqrt(v.y * v.y + 2 * G * (HAND.y - BIN_Y))) / G;
      const ex = v.x * T - bin.position.x, ez = HAND.z + v.z * T - BIN_Z, miss = Math.hypot(ex, ez);
      if (miss < .75) { const k = miss < .45 ? .9 : .45; v.x -= ex * k / T; v.z -= ez * k / T; }
    } else if (gy >= Math.abs(gx) * .75) { // at the glass
      const q = view(GLASS), T = .5 - p * .3, x = gx * q.side, y = q.mid + (q.top - q.mid) * .35 * (1 - p);
      v.set(x / T, (y - HAND.y) / T + G * T / 2, (GLASS - HAND.z) / T);
    } else { // off the side of the phone
      const s = 2 + p * 6; v.set(Math.sign(gx) * s, -gy * s * .8 + 2, -.3);
    }
    return v;
  }
  function toss(gx, gy, p) {
    if (state !== 'held') return;
    power = p; vel.copy(velocity(gx, gy, p)); spin.set(4 + Math.random() * 6, Math.random() * 6 - 3, Math.random() * 6 - 3);
    kind = vel.z > 1 ? 'front' : vel.z < -1 ? 'back' : 'side';
    state = 'air'; hit = false; back = 0; arc.visible = false; sound('swish', .3 + p * .6);
  }
  function smash() {
    const p = pos.clone().project(camera), x = (p.x + 1) * 512, y = (1 - p.y) * 512, hard = 1 + power * 9;
    const cv = $('#arena'), sx = 1024 / cv.clientWidth, sy = 1024 / cv.clientHeight, u = (sx + sy) / 2;
    hudCtx.clearRect(0, 0, 1024, 1024); hudCtx.save(); hudCtx.translate(x, y); hudCtx.scale(sx / u, sy / u);
    const ring = hudCtx.createRadialGradient(0, 0, 10, 0, 0, 60 + hard * 22); ring.addColorStop(0, '#ffffff40'); ring.addColorStop(1, '#ffffff00');
    hudCtx.fillStyle = ring; hudCtx.fillRect(-520, -520, 1040, 1040);
    if (hard >= 6) {
      hudCtx.lineCap = 'round';
      const n = 7 + Math.round(hard), rings = [[], [], []];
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
    if (kind === 'front' && !hit && pos.z >= GLASS) {
      pos.z = GLASS; hit = true; smash();
      vel.set((Math.random() - .5) * .5, .25 * vel.y * (vel.y > 0 ? 1 : 0), -vel.z * (.05 + power * .2)); // harder throw, bigger rebound
      paper.scale.set(1.3, 1.25, .5);
    }
    let floor = R * .9;
    if (hit && kind === 'front') floor = Math.max(floor, view(pos.z).bottom + R * .7); // it drops to the foot of the screen
    // the bin: in through the mouth, off the rim, or against its side
    const dx = pos.x - bin.position.x, dz = pos.z - BIN_Z, d = Math.hypot(dx, dz) || .001;
    if (paper.userData.in) { if (d > .2) { pos.x = bin.position.x + dx * .2 / d; pos.z = BIN_Z + dz * .2 / d; vel.x *= -.3; vel.z *= -.3; } }
    else if (prev.y >= BIN_Y && pos.y < BIN_Y && d < BIN_R + .1) {
      if (d < BIN_R) { paper.userData.in = true; vel.x *= .25; vel.z *= .25; scored(++score); }
      else { vel.set(dx / d * 1.3, Math.abs(vel.y) * .4, dz / d * 1.3); sound('thud', .3); }
    } else if (pos.y < BIN_Y && d < BIN_R + R * .7) { pos.x = bin.position.x + dx / d * (BIN_R + R * .7); pos.z = BIN_Z + dz / d * (BIN_R + R * .7); vel.x = dx / d; vel.z = dz / d; sound('thud', .25); }
    if (pos.z < -11.7) { pos.z = -11.7; vel.z *= -.35; }
    if (pos.y < floor) {
      pos.y = floor;
      if (vel.y < -1) sound('thud', Math.min(.4, -vel.y / 14));
      vel.y = vel.y < -.7 ? -vel.y * .36 : 0; vel.x *= .82; vel.z *= .82; spin.multiplyScalar(.75);
    }
    // out of the phone, or come to rest: straight back into the hand
    const q = view(pos.z), gone = kind === 'side' && (Math.abs(pos.x) > q.side + R * 1.5 || pos.y > q.top + 1);
    if (gone || (pos.y <= floor + .001 && vel.length() < .2)) {
      if (!paper.userData.in) scored(score = 0);
      state = 'done'; back = performance.now() + (gone ? 250 : 900);
    }
  }
  function scored(n) { const el = $('#score'); el.textContent = n || ''; if (n) sound('thud', .5); }

  /* ---------- state ---------- */
  function hold() {
    if (paper.userData.in) bin.position.x = (Math.random() - .5) * Math.min(1.8, view(BIN_Z).side * 1.1); // it moves after every basket
    state = 'held'; back = 0; pos.set(0, HAND.y, HAND.z); paper.scale.setScalar(1); paper.userData.in = false; paper.position.copy(pos); arc.visible = false;
  }
  function unfold() {
    state = 'flat'; back = 0; pull = null; score = 0; $('#score').textContent = ''; bin.position.x = 0; shape(0); paper.position.set(0, view(1.8).mid, 1.8); paper.rotation.set(0, 0, 0); paper.scale.setScalar(1);
    paper.userData.in = false; crack = 0; arc.visible = false; t0 = performance.now() + 700;
  }
  function frame(now) {
    if (!on) return;
    raf = requestAnimationFrame(frame);
    step(now);
  }
  function step(now) {
    const dt = Math.min(.05, Math.max(0, (now - last) / 1000)); last = now;
    if (state === 'flat' && now > t0) { state = 'crumple'; t0 = now; sound('crumple', .8); }
    if (state === 'crumple') {
      const k = Math.min(1, Math.max(0, now - t0) / 1100);
      shape(k);
      paper.position.lerpVectors(new THREE.Vector3(0, view(1.8).mid, 1.8), new THREE.Vector3(0, HAND.y, HAND.z), k * k * k);
      paper.rotation.set(k * .9, k * 2.2, Math.sin(k * 25) * .08 * (1 - k));
      if (k === 1) hold();
    }
    if (state === 'air') { fly(dt / 2); if (state === 'air') fly(dt / 2); }
    if (state !== 'flat' && state !== 'crumple') paper.position.copy(pos);
    if (state === 'air' && paper.scale.z < 1) paper.scale.lerp(new THREE.Vector3(1, 1, 1), dt * 7);
    if (back && now > back) hold();
    shadow.visible = state !== 'flat';
    shadow.position.set(paper.position.x, .004, paper.position.z);
    const high = Math.max(0, paper.position.y - R); shadow.scale.setScalar(R * 2.8 + high * .25); shadow.material.opacity = Math.max(.15, 1 - high / 2.5);
    const sx = (Math.random() - .5) * shake, sy = (Math.random() - .5) * shake; shake *= Math.exp(-dt * 9);
    camera.position.set(sx, 1.65 + sy, 4);
    crack = Math.max(0, crack - dt * (state === 'done' ? .3 : .08)); glow.material.opacity = Math.min(1, crack * 2);
    renderer.clear(); renderer.render(scene, camera); if (crack > 0) renderer.render(hud, hudCam);
  }

  /* ---------- hands: pull and let go, or just flick ---------- */
  // pull = drag and release while still; flick = release while moving
  function gesture(points) {
    const a = points[0], b = points[points.length - 1], recent = points.find(p => b.t - p.t < 110) || a;
    const ms = Math.max(16, b.t - recent.t), fx = b.x - recent.x, fy = b.y - recent.y, speed = Math.hypot(fx, fy) / ms;
    const unit = Math.min($('#arena').clientWidth, $('#arena').clientHeight) || 360;
    if (speed > .35 && Math.hypot(fx, fy) > 18) return { x: fx / Math.hypot(fx, fy), y: fy / Math.hypot(fx, fy), p: Math.min(1, Math.max(0, (speed * 360 / unit - .35) / 2.6)), flick: true };
    const dx = a.x - b.x, dy = a.y - b.y, len = Math.hypot(dx, dy);
    if (len < 30) return null;
    return { x: dx / len, y: dy / len, p: Math.min(1, (len - 30) / (unit * .6)) };
  }
  function aim(g) {
    arc.visible = !!g; if (!g) return;
    const v = velocity(g.x, g.y, g.p), T = v.z > 1 ? (GLASS - HAND.z) / v.z : .32; // only the start of the path: aiming is the game
    arc.children.forEach((d, i) => { const t = (i + 1) / 15 * T; d.position.set(v.x * t, HAND.y + v.y * t - G * t * t / 2, HAND.z + v.z * t); d.scale.setScalar(v.z > 1 ? .6 : 1); });
  }
  function wire() {
    const cv = $('#arena'), at = e => ({ x: e.clientX, y: e.clientY, t: performance.now() });
    cv.addEventListener('pointerdown', e => { if (state === 'done') hold(); if (state !== 'held') return; trail = [at(e)]; pull = e.pointerId; cv.setPointerCapture(e.pointerId); sound('swish', .02); });
    cv.addEventListener('pointermove', e => {
      if (pull !== e.pointerId || state !== 'held') return;
      trail.push(at(e)); if (trail.length > 60) trail.splice(1, 1);
      const a = trail[0], b = trail[trail.length - 1], k = .9 / cv.clientHeight; // the ball follows your finger
      pos.set(Math.max(-.4, Math.min(.4, (b.x - a.x) * k)), HAND.y + Math.max(-.3, Math.min(.3, (a.y - b.y) * k)), HAND.z); paper.position.copy(pos);
      const g = gesture(trail); aim(g && !g.flick ? g : null);
    });
    cv.addEventListener('pointerup', e => {
      if (pull !== e.pointerId) return; pull = null; trail.push(at(e));
      const g = gesture(trail); arc.visible = false; pos.set(0, HAND.y, HAND.z); paper.position.copy(pos);
      if (g) toss(g.x, g.y, g.p);
    });
    cv.addEventListener('pointercancel', () => { pull = null; arc.visible = false; if (state === 'held') hold(); });
  }

  return {
    open(source) {
      if (!renderer) { build(); wire(); }
      on = true; fit(); page(source); unfold(); last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
    },
    close() { on = false; cancelAnimationFrame(raf); $('#score').textContent = ''; },
    load(source) { if (on) { page(source); unfold(); } },
    reset() { if (on) unfold(); },
    step, toss, velocity, // for tests
    get state() { return state; }, get pos() { return pos; }
  };
})();
