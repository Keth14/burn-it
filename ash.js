'use strict';
/* Ash: it forms on the burnt edge, clings and curls for a moment, breaks off,
   tumbles down and stays in a heap under the page. */
const Ash = (() => {
  const W = 1080, H = 1920, TAU = Math.PI * 2, BIN = 12;
  const pile = document.createElement('canvas'); pile.width = W; pile.height = H;
  const pc = pile.getContext('2d');
  // flakes painted once: ragged, grey with paler powdery patches
  const sprites = Array.from({ length: 28 }, (_, n) => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), pts = 9 + (n % 5);
    g.translate(32, 32); g.beginPath();
    for (let i = 0; i < pts; i++) { const a = i / pts * TAU, r = 12 + Math.random() * 18; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    g.closePath();
    const tone = 22 + Math.random() * 46; g.fillStyle = `rgb(${tone + 6},${tone + 2},${tone})`; g.fill(); g.clip();
    for (let i = 0; i < 34; i++) {
      const light = Math.random() < .45 ? 120 + Math.random() * 70 : 6 + Math.random() * 20;
      g.fillStyle = `rgba(${light},${light - 4},${light - 8},${.25 + Math.random() * .5})`;
      g.beginPath(); g.ellipse(Math.random() * 56 - 28, Math.random() * 56 - 28, 1 + Math.random() * 8, 1 + Math.random() * 3, Math.random() * TAU, 0, TAU); g.fill();
    }
    g.strokeStyle = '#b5ada588'; g.lineWidth = 2.5; g.stroke();
    return c;
  });
  let flakes = [], heap = [], floor = H * .93;
  function reset(sheet) {
    flakes = []; heap = new Float32Array(Math.ceil(W / BIN)); pc.clearRect(0, 0, W, H);
    floor = Math.min(.955, sheet.y + sheet.h + .075) * H;
  }
  function add(x, y) {
    if (flakes.length > 420) return;
    const big = Math.random() < .09;
    flakes.push({ x, y, s: big ? 52 + Math.random() * 40 : 14 + Math.random() * 28, img: sprites[Math.random() * sprites.length | 0],
      a: Math.random() * TAU, flip: Math.random() * TAU, spin: (Math.random() - .5) * 3, roll: 2 + Math.random() * 5,
      hang: .25 + Math.random() * (big ? 1.8 : 1), t: 0, vx: (Math.random() - .5) * 50, vy: 0, fall: big ? 190 : 260 + Math.random() * 130 });
  }
  function put(c, f, sq) {
    c.save(); c.translate(f.x, f.y); c.rotate(f.a); c.scale(1, sq); c.drawImage(f.img, -f.s / 2, -f.s / 2, f.s, f.s); c.restore();
  }
  function settle(f) {
    const i = Math.max(1, Math.min(heap.length - 2, f.x / BIN | 0));
    let at = i; // roll downhill so it heaps instead of stacking into towers
    if (heap[i - 1] < heap[at] - 3) at = i - 1;
    if (heap[i + 1] < heap[at] - 3) at = i + 1;
    f.x = at * BIN + Math.random() * BIN; f.y = floor - heap[at] + (Math.random() - .5) * 16; f.a = (Math.random() - .5) * .7;
    heap[at] += f.s * .17; heap[at - 1] += f.s * .05; heap[at + 1] += f.s * .05; put(pc, f, .42 + Math.random() * .2);
  }
  function draw(ctx, dt, time) {
    ctx.drawImage(pile, 0, 0);
    flakes = flakes.filter(f => {
      f.t += dt;
      let sq;
      if (f.t < f.hang) { // still holding on: darkens in, curls and trembles
        const k = f.t / f.hang; sq = 1 - .45 * k;
        f.y += dt * 6; f.a += Math.sin(time * 9 + f.flip) * dt * .5 * k;
        ctx.globalAlpha = Math.min(1, f.t * 5); put(ctx, f, sq);
        ctx.globalAlpha = (1 - k) * .8; ctx.fillStyle = '#ff7a1f'; ctx.fillRect(f.x - f.s * .25, f.y + f.s * .2, f.s * .5, 3); ctx.globalAlpha = 1;
        return true;
      }
      f.flip += f.roll * dt; f.a += f.spin * dt;
      f.vy = Math.min(f.fall, f.vy + 420 * dt);
      const lift = Math.cos(f.flip); // paper ash rocks and side-slips as it drops
      f.x += (f.vx + Math.sin(f.flip * .7) * 110) * dt; f.y += f.vy * (.55 + .45 * Math.abs(lift)) * dt;
      f.x = Math.max(20, Math.min(W - 20, f.x));
      if (f.y >= floor - heap[Math.min(heap.length - 1, f.x / BIN | 0)]) { settle(f); return false; }
      put(ctx, f, .18 + .82 * Math.abs(lift));
      return true;
    });
  }
  return { reset, add, draw, get falling() { return flakes.length; } };
})();
