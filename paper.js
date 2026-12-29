'use strict';
// What goes on the sheet: a made-up chat to start with, your screenshot, or your own words.
const Paper = (() => {
  const make = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  function grain(g, w, h, strength) {
    let seed = 5; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < w * h / 90; i++) { g.fillStyle = rnd() < .5 ? `rgba(90,60,30,${rnd() * strength})` : `rgba(255,255,255,${rnd() * strength})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); }
  }
  function wrap(g, text, max) {
    const lines = [];
    for (const para of text.split('\n')) {
      let line = '';
      for (let word of para.split(/\s+/)) {
        const test = line ? `${line} ${word}` : word;
        if (g.measureText(test).width <= max) { line = test; continue; }
        if (line) lines.push(line);
        line = '';
        for (const ch of word) { if (g.measureText(line + ch).width > max) { lines.push(line); line = ''; } line += ch; }
      }
      lines.push(line);
    }
    return lines;
  }
  function chat() {
    const c = make(720, 1180), g = c.getContext('2d');
    g.fillStyle = '#f4f1ec'; g.fillRect(0, 0, 720, 1180);
    g.fillStyle = '#e6e2da'; g.fillRect(0, 0, 720, 132);
    g.fillStyle = '#b9b2a6'; g.beginPath(); g.arc(78, 66, 36, 0, 7); g.fill();
    g.fillStyle = '#231f1c'; g.font = '600 38px system-ui, sans-serif'; g.textBaseline = 'middle'; g.fillText('them', 134, 68);
    const bubble = (text, y, mine) => {
      g.font = '34px system-ui, sans-serif';
      const lines = wrap(g, text, 440), w = Math.max(...lines.map(l => g.measureText(l).width)) + 56, h = lines.length * 46 + 36, x = mine ? 684 - w : 36;
      g.fillStyle = mine ? '#3f7df0' : '#e3dfd7'; g.beginPath(); g.roundRect(x, y, w, h, 30); g.fill();
      g.fillStyle = mine ? '#fff' : '#201c19'; lines.forEach((l, i) => g.fillText(l, x + 28, y + 41 + i * 46));
      return y + h + 22;
    };
    let y = 190;
    y = bubble('can we talk?', y, false);
    y = bubble('yeah, what happened', y, true);
    y = bubble('I’ve been thinking a lot lately', y, false);
    y = bubble('I think we should just be friends', y, false);
    y = bubble('oh.', y + 16, true);
    y = bubble('you deserve better anyway', y + 16, false);
    y = bubble('wait, can I call you?', y, true);
    g.fillStyle = '#8a837a'; g.font = '28px system-ui, sans-serif'; g.textAlign = 'right'; g.fillText('Seen 2:14 am', 684, y + 14);
    grain(g, 720, 1180, .07);
    return c;
  }
  function note(text) {
    const c = make(800, 1100), g = c.getContext('2d');
    g.fillStyle = '#efe6d2'; g.fillRect(0, 0, 800, 1100);
    g.strokeStyle = '#8aa0b855'; g.lineWidth = 2; for (let y = 160; y < 1080; y += 88) { g.beginPath(); g.moveTo(0, y); g.lineTo(800, y); g.stroke(); }
    g.strokeStyle = '#c4605055'; g.beginPath(); g.moveTo(92, 0); g.lineTo(92, 1100); g.stroke();
    let size = 76, lines;
    do { g.font = `italic ${size}px BISerif, Georgia, serif`; lines = wrap(g, text, 620); size -= 4; } while (lines.length * 88 > 900 && size > 36);
    g.fillStyle = '#2b1c15'; g.textBaseline = 'alphabetic';
    const top = Math.max(1, Math.floor((11 - lines.length) / 2));
    lines.slice(0, 11).forEach((l, i) => g.fillText(l, 120, 152 + (top + i) * 88));
    grain(g, 800, 1100, .14);
    return c;
  }
  async function photo(file) {
    const img = await createImageBitmap(file);
    const k = Math.min(1, 1024 / img.width, 2048 / img.height);
    const c = make(Math.max(2, Math.round(img.width * k)), Math.max(2, Math.round(img.height * k)));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); img.close();
    return c;
  }
  return { chat, note, photo };
})();
