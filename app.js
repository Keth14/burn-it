'use strict';
const $ = s => document.querySelector(s);
const cv = $('#stage'), ctx = cv.getContext('2d'), W = 1080, H = 1920, TAU = Math.PI * 2;
const say = (t, ms = 3200) => { $('#status').textContent = t; clearTimeout(say.t); if (ms) say.t = setTimeout(() => { $('#status').textContent = ''; }, ms); };
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

const engine = typeof Fire === 'undefined' ? null : Fire, problem = window.fireError || '';

/* ---------- sound ---------- */
let audio = null;
function initAudio() {
  if (audio) return audio.ac.resume();
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  const ac = new AC(), out = ac.createGain(), tap = ac.createMediaStreamDestination?.();
  out.connect(ac.destination); if (tap) out.connect(tap);
  const buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = buf.getChannelData(0);
  let low = 0;
  for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; low = (low + .02 * w) / 1.02; d[i] = low * 3.2; }
  const roar = ac.createBufferSource(), lp = ac.createBiquadFilter(), level = ac.createGain();
  roar.buffer = buf; roar.loop = true; lp.type = 'lowpass'; lp.frequency.value = 700; level.gain.value = 0;
  roar.connect(lp).connect(level).connect(out); roar.start();
  const white = ac.createBuffer(1, ac.sampleRate / 4, ac.sampleRate), wd = white.getChannelData(0);
  for (let i = 0; i < wd.length; i++) wd[i] = Math.random() * 2 - 1;
  audio = { ac, out, tap, level, white };
}
function crackle(strength) {
  const { ac, out, white } = audio, src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime + Math.random() * .03;
  src.buffer = white; f.type = 'bandpass'; f.frequency.value = 900 + Math.random() ** 2 * 5200; f.Q.value = 1.2;
  const len = .006 + Math.random() ** 3 * .07;
  g.gain.setValueAtTime(strength * (.15 + Math.random() ** 2 * .75), t); g.gain.exponentialRampToValueAtTime(.001, t + len);
  src.connect(f).connect(g).connect(out); src.start(t, Math.random() * .1, len + .02);
}
function hiss() { // the match
  if (!audio) return;
  const { ac, out, white } = audio, src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime;
  src.buffer = white; src.loop = true; f.type = 'highpass'; f.frequency.value = 2500;
  g.gain.setValueAtTime(.001, t); g.gain.exponentialRampToValueAtTime(.35, t + .04); g.gain.exponentialRampToValueAtTime(.001, t + .55);
  src.connect(f).connect(g).connect(out); src.start(t); src.stop(t + .6);
}

/* ---------- ash and embers ---------- */
let bits = [];
function spawn(dt, activity) {
  if (!activity) return;
  for (const s of engine.hotSpots(Math.min(9, Math.ceil(activity / 220)))) {
    if (Math.random() > dt * 14) continue;
    const ash = s.age > .9 && Math.random() < .55;
    bits.push({ ash, x: s.x * W, y: s.y * H, vx: (Math.random() - .5) * 90, vy: ash ? -30 - Math.random() * 120 : -160 - Math.random() * 380, life: 0, max: ash ? 2.4 + Math.random() * 2.6 : .7 + Math.random() * 1.5, r: ash ? 4 + Math.random() * 13 : 1.8 + Math.random() * 3.4, a: Math.random() * TAU, spin: (Math.random() - .5) * 6, shape: [0, 1, 2, 3, 4].map(() => .5 + Math.random() * .7) });
  }
  if (bits.length > 520) bits.splice(0, bits.length - 520);
}
function drawBits(dt, time) {
  bits = bits.filter(b => (b.life += dt) < b.max);
  for (const b of bits) {
    const sway = Math.sin(time * 2.2 + b.a) * (b.ash ? 70 : 130);
    b.vy += (b.ash ? 46 : 55) * dt; b.x += (b.vx + sway) * dt; b.y += b.vy * dt; b.a += b.spin * dt;
    const k = b.life / b.max;
    if (b.ash) { // a flake of paper, still glowing at first
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a); ctx.scale(1, .35 + .65 * Math.abs(Math.cos(b.a * 1.7)));
      ctx.globalAlpha = 1 - k * k; ctx.fillStyle = '#241e1f'; ctx.beginPath();
      b.shape.forEach((s, i) => { const a = i / 5 * TAU; ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * b.r * s, Math.sin(a) * b.r * s); });
      ctx.closePath(); ctx.fill();
      if (k < .3) { ctx.globalAlpha = 1 - k / .3; ctx.strokeStyle = '#ff7a1e'; ctx.lineWidth = 2; ctx.stroke(); }
      ctx.restore();
    } else {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 1 - k; ctx.strokeStyle = k < .4 ? '#ffd27a' : '#ff6a1a'; ctx.lineWidth = b.r * (1 - k * .5); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - (b.vx + sway) * .022, b.y - b.vy * .022); ctx.stroke(); ctx.restore();
    }
  }
}

/* ---------- touch ---------- */
let finger = null, started = 0, goneAt = 0, hinted = performance.now();
function point(e) {
  const r = cv.getBoundingClientRect(), k = Math.min(r.width / W, r.height / H);
  return { x: (e.clientX - r.left - (r.width - W * k) / 2) / k / W, y: (e.clientY - r.top - (r.height - H * k) / 2) / k / H };
}
function onSheet(p) { const q = engine.rect; return { u: (p.x - q.x) / q.w, v: (p.y - q.y) / q.h }; }
cv.addEventListener('pointerdown', e => {
  if (!engine || goneAt) return;
  finger = point(e); finger.since = performance.now(); cv.setPointerCapture(e.pointerId);
  const s = onSheet(tip(finger)); // a quick tap lights it too
  if (!goneAt && s.u >= 0 && s.u <= 1 && s.v >= 0 && s.v <= 1 && engine.touch(s.u, s.v, 1.4)) begin();
  try { initAudio(); hiss(); } catch (err) { console.warn(err); }
});
cv.addEventListener('pointermove', e => { if (finger) Object.assign(finger, point(e)); });
['pointerup', 'pointercancel'].forEach(n => cv.addEventListener(n, () => { finger = null; }));
cv.addEventListener('contextmenu', e => e.preventDefault());
$('#light').addEventListener('click', () => { try { initAudio(); hiss(); } catch {} if (engine.touch(.5, .93, 2)) begin(); });

/* ---------- recording: every burn is kept, saved only if asked ---------- */
let rec = null, film = null, lastFile = null;
function begin() {
  if (started) return;
  started = performance.now();
  const type = ['video/mp4;codecs=avc1.4d002a,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find(x => window.MediaRecorder && MediaRecorder.isTypeSupported(x));
  if (!type || !cv.captureStream) return;
  try {
    const stream = cv.captureStream(30); audio?.tap?.stream.getAudioTracks().forEach(t => stream.addTrack(t));
    const parts = [], r = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 10e6 });
    r.ondataavailable = e => parts.push(e.data);
    r.onstop = () => {
      if (r.dropped) return;
      const ext = type.startsWith('video/mp4') ? 'mp4' : 'webm';
      film = new File(parts, `burn-it.${ext}`, { type: `video/${ext}` });
      $('#save').hidden = false;
    };
    r.start(1000); rec = r;
    setTimeout(() => { if (rec === r) finish(); }, 90000);
  } catch (err) { console.warn(err); }
}
function finish() { if (rec?.state === 'recording') rec.stop(); rec = null; }
function fresh() {
  if (rec) { rec.dropped = true; rec.stop(); rec = null; }
  film = null; lastFile = null; started = 0; goneAt = 0; bits = []; finger = null; hinted = performance.now();
  $('#save').hidden = $('#share').hidden = true;
  $('#write').hidden = false; $('#file').parentElement.hidden = false;
}
function keep(file) {
  lastFile = file;
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
$('#save').addEventListener('click', () => {
  if (!film) return;
  keep(film); say(film.type === 'video/mp4' ? 'Video saved.' : 'Saved as WebM. Instagram may need MP4: use your screen recorder instead.', 5000);
  if (navigator.canShare?.({ files: [film] })) { $('#share').hidden = false; $('#save').hidden = true; }
});
$('#share').addEventListener('click', () => navigator.share({ files: [lastFile] }).catch(() => {}));

/* ---------- choosing what to burn ---------- */
function put(canvas) { fresh(); sheet = canvas; engine.load(canvas); Toss.load(canvas); }
$('#again').addEventListener('click', () => { fresh(); engine.reset(); Toss.reset(); });
$('#file').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try { if (f.size > 25e6) throw new Error('too big'); put(await Paper.photo(f)); }
  catch (err) { console.warn(err); say('That picture could not be opened. Try a screenshot or a JPG.'); }
});
document.querySelector('.btn').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#file').click(); } });
$('#write').addEventListener('click', () => { $('#pad').returnValue = ''; $('#pad').showModal(); $('#words').focus(); });
$('#pad').addEventListener('close', async () => {
  const text = $('#words').value.trim();
  if ($('#pad').returnValue !== 'yes' || !text) return;
  await Promise.race([document.fonts.load('italic 60px BISerif'), new Promise(r => setTimeout(r, 1200))]).catch(() => {});
  put(Paper.note(text)); $('#words').value = '';
});

/* ---------- matches and lighters ---------- */
let tool = Tools.list[3], sheet = null;
for (const t of Tools.list) {
  const b = document.createElement('button'), c = document.createElement('canvas');
  c.width = c.height = 132; const g = c.getContext('2d');
  if (t.kind === 'match') { g.translate(46, 30); g.rotate(-.7); g.scale(1.25, 1.25); } // show the head, not a hairline
  else { g.translate(t.id === 'flip' ? 52 : t.id === 'candle' ? 72 : 56, 8); g.scale(.21, .21); }
  g.drawImage(t.sprite, -140, -30);
  b.append(c, t.name); b.setAttribute('aria-pressed', t === tool);
  b.addEventListener('click', () => {
    tool = t; [...$('#tray').children].forEach(x => x.setAttribute('aria-pressed', x === b));
    try { initAudio(); hiss(); } catch {}
  });
  $('#tray').append(b);
}
// the finger holds the handle, the flame sits up and to the left of it
const tip = p => ({ x: p.x - 90 / W, y: p.y - 150 / H });

/* ---------- modes ---------- */
let mode = 'burn';
for (const b of document.querySelectorAll('[data-mode]')) b.addEventListener('click', () => {
  if (b.dataset.mode === mode) return;
  mode = b.dataset.mode; document.querySelectorAll('[data-mode]').forEach(x => x.setAttribute('aria-pressed', x === b));
  const toss = mode === 'toss';
  fresh(); finger = null; if (audio) audio.level.gain.value = 0;
  $('#stage').toggleAttribute('hidden', toss); $('#arena').hidden = !toss; $('#tray').hidden = toss; $('#play').hidden = !toss;
  if (toss) {
    try { Toss.open(sheet || (sheet = Paper.chat())); } catch (err) { console.warn(err); say('The 3D room could not start on this phone.', 0); }
  } else { Toss.close(); engine.reset(); last = performance.now(); }
});

/* ---------- frame ---------- */
let last = performance.now(), crackleDue = 0;
function words(s, y, size, alpha, colour = '#f4ece2') {
  if (alpha <= 0) return;
  ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = colour; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `italic ${size}px BISerif, Georgia, serif`; ctx.shadowColor = '#000'; ctx.shadowBlur = 24; ctx.fillText(s, W / 2, y); ctx.restore();
}
function frame(now) {
  if (mode !== 'burn') { last = now; return requestAnimationFrame(frame); }
  const dt = Math.min(.1, Math.max(0, (now - last) / 1000)), time = now / 1000; last = now;
  let flameAt = [0, 0, 0];
  if (finger && !goneAt) {
    const at = tip(finger);
    flameAt = [at.x, at.y, tool.flame];
    const { u, v } = onSheet(at);
    if (u >= 0 && u <= 1 && v >= 0 && v <= 1 && engine.touch(u, v, dt * 14)) begin(); // catches even while dragging
  } else if (!started && now - hinted > 900) { // a lit match waits at the foot of the page
    const q = engine.rect;
    flameAt = [q.x + q.w * .7, Math.min(.84, q.y + q.h + .012), tool.flame];
  }
  engine.step(dt);
  engine.draw(time, dt, flameAt);
  ctx.drawImage(engine.canvas, 0, 0, W, H);
  if (flameAt[2]) Tools.draw(ctx, tool, flameAt[0] * W, flameAt[1] * H);
  const activity = engine.burning;
  spawn(dt, activity); drawBits(dt, time);
  if (audio) {
    audio.level.gain.setTargetAtTime(Math.min(.7, activity / 2500) + (finger ? .08 : 0), audio.ac.currentTime, .15);
    crackleDue += dt * Math.min(38, activity / 90);
    while (crackleDue >= 1) { crackleDue -= 1; crackle(.5); }
  }
  words('Burn it.', 150, 92, started ? clamp(1 - (now - started) / 900) : 1);
  if (!goneAt && engine.done) { goneAt = now; finger = null; }
  if (goneAt) {
    const t = (now - goneAt) / 1000;
    words('Gone.', 900, 170, clamp((t - .7) / 1.2));
    words('You don’t have to read it again.', 1040, 54, clamp((t - 2.1) / 1.2), '#c9bcb0');
    if (t > 4.6) finish();
  }
  requestAnimationFrame(frame);
}

if (!engine) {
  $('#status').textContent = `This phone could not start the fire. ${problem || 'WebGL is not available.'} Try Chrome or Safari.`;
  document.querySelectorAll('#bar button, #bar .btn').forEach(b => { b.disabled = true; b.classList.add('off'); });
} else { sheet = Paper.chat(); engine.load(sheet); requestAnimationFrame(frame); }
