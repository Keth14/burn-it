'use strict';
/* Matches and lighters, drawn here: no brands, just the shapes everyone knows.
   Each is painted with its flame tip at (0,0), the body hanging down. */
const Tools = (() => {
  const rr = (c, x, y, w, h, r) => { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); };
  // cylinder-style shading across the width
  const round = (c, x, w, stops) => { const g = c.createLinearGradient(x, 0, x + w, 0); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); return g; };
  const box = (c, x, y, w, h, r, stops) => { rr(c, x, y, w, h, r); c.fillStyle = round(c, x, w, stops); c.fill(); };

  function match(c, len, width, wood, head) {
    box(c, -width / 2, 8, width, len, 3, wood);
    const g = c.createLinearGradient(0, 14, 0, 70); g.addColorStop(0, '#120c0a'); g.addColorStop(.6, '#3a2014dd'); g.addColorStop(1, '#3a201400');
    box(c, -width / 2, 8, width, 62, 3, ['#0000', '#0000']); c.fillStyle = g; c.fill(); // scorched neck
    c.beginPath(); c.ellipse(0, 8, width * .82, width * 1.35, 0, 0, 7);
    const h = c.createRadialGradient(-4, 0, 1, 0, 8, width * 1.4); h.addColorStop(0, head[0]); h.addColorStop(1, head[1]); c.fillStyle = h; c.fill();
  }
  const steel = ['#54585e', '#f4f6f8', '#9aa0a8', '#d9dde2', '#3d4046'];

  const list = [
    { id: 'kitchen', name: 'Kitchen match', kind: 'match', flame: .8, paint: c => match(c, 250, 15, ['#8a6236', '#e8c692', '#a87b47'], ['#8c2a1c', '#1b0906']) },
    { id: 'long', name: 'Long match', kind: 'match', flame: .9, paint: c => match(c, 430, 17, ['#7d5a34', '#dcba85', '#97703f'], ['#2f5b3a', '#08150c']) },
    { id: 'wax', name: 'Wax match', kind: 'match', flame: .72, paint: c => match(c, 190, 13, ['#c9bfae', '#fffaf0', '#d8cdb8'], ['#d8d3c8', '#7c1f17']) },
    { id: 'pocket', name: 'Pocket lighter', kind: 'lighter', flame: 1, paint: c => {
      box(c, -16, 20, 74, 58, 8, steel);                                     // wind guard
      c.fillStyle = '#1b1c1f'; for (let i = 0; i < 4; i++) { rr(c, -4 + i * 15, 34, 7, 18, 3); c.fill(); }
      box(c, 62, 34, 40, 42, 14, ['#222428', '#8d9198', '#1a1b1e']);         // spark wheel
      c.strokeStyle = '#0e0f11'; c.lineWidth = 2; for (let y = 38; y < 74; y += 5) { c.beginPath(); c.moveTo(66, y); c.lineTo(98, y); c.stroke(); }
      box(c, -28, 74, 140, 258, 30, ['#7a1410', '#ff6a52', '#d3281d', '#e83b2b', '#6b0f0b']);
      box(c, -28, 74, 140, 20, 8, steel);
      c.fillStyle = '#ffffff38'; rr(c, -8, 112, 14, 196, 7); c.fill();
    } },
    { id: 'candle', name: 'Candle lighter', kind: 'lighter', flame: .95, paint: c => {
      box(c, -13, 6, 26, 250, 6, steel);                                     // long nozzle
      box(c, -16, 4, 32, 30, 5, ['#2b2d31', '#aeb3ba', '#25272b']);
      box(c, -34, 244, 68, 42, 10, ['#101114', '#4a4d55', '#0d0e10']);
      c.beginPath(); c.moveTo(-40, 278); c.bezierCurveTo(-58, 360, -36, 470, -26, 540); c.quadraticCurveTo(12, 568, 48, 536);
      c.bezierCurveTo(40, 440, 56, 360, 40, 278); c.closePath(); c.fillStyle = round(c, -50, 100, ['#111216', '#474b54', '#23252b', '#090a0c']); c.fill();
      c.strokeStyle = '#2f3238'; c.lineWidth = 13; c.beginPath(); c.moveTo(-42, 316); c.bezierCurveTo(-112, 330, -104, 452, -34, 462); c.stroke(); // guard loop
      box(c, -52, 344, 24, 62, 9, ['#8d1d12', '#ff5b3f', '#8d1d12']);        // trigger
    } },
    { id: 'flip', name: 'Flip-top', kind: 'lighter', flame: 1.1, paint: c => {
      box(c, -30, 24, 66, 92, 6, steel);                                     // chimney
      c.fillStyle = '#1a1b1e'; for (let y = 40; y < 104; y += 22) for (let x = -18; x < 26; x += 20) { c.beginPath(); c.arc(x, y, 5.5, 0, 7); c.fill(); }
      box(c, 32, 70, 30, 36, 12, ['#26282c', '#9ba0a7', '#1c1d20']);
      box(c, -46, 112, 134, 196, 14, ['#4b4e55', '#eef0f3', '#8b9099', '#c8ccd2', '#35373d']);
      c.save(); c.translate(90, 112); c.rotate(.62);                         // open lid
      box(c, 0, -74, 126, 78, 14, ['#4b4e55', '#e4e7ea', '#7d828b', '#2f3137']); c.restore();
      c.strokeStyle = '#ffffff30'; c.lineWidth = 1; for (let y = 124; y < 300; y += 4) { c.beginPath(); c.moveTo(-40, y); c.lineTo(82, y); c.stroke(); }
    } }
  ];
  for (const t of list) { // paint once
    const s = document.createElement('canvas'); s.width = 340; s.height = 620;
    const c = s.getContext('2d'); c.translate(140, 30); t.paint(c); t.sprite = s;
  }
  return {
    list,
    draw(ctx, t, x, y) { ctx.save(); ctx.translate(x, y); ctx.rotate(t.kind === 'match' ? -.55 : -.3); ctx.shadowColor = '#000a'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 12; ctx.drawImage(t.sprite, -140, -30); ctx.restore(); }
  };
})();
