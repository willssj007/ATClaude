'use strict';
// Procedural pixel-art battle backgrounds (400x210, drawn at 2x).
(function () {
  const BW = 400, BH = 210, GROUND = 104;
  const cache = {};
  function seeded(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
  function grad(x, stops, y0, y1) {
    const g = x.createLinearGradient(0, y0, 0, y1);
    stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
    x.fillStyle = g; x.fillRect(0, y0, BW, y1 - y0);
  }
  function stars(x, r, n, maxY, colors = ['#ffffff', '#c8d8ff', '#ffe8c8']) {
    for (let i = 0; i < n; i++) { x.fillStyle = colors[Math.floor(r() * colors.length)]; const s = r() < 0.1 ? 2 : 1; x.fillRect(Math.floor(r() * BW), Math.floor(r() * maxY), s, s); }
  }
  function groundPlane(x, top, c1, c2, r, specks) {
    grad(x, [c1, c2], top, BH);
    for (let i = 0; i < specks; i++) { x.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.08)'; x.fillRect(Math.floor(r() * BW), top + Math.floor(r() * (BH - top)), 2 + Math.floor(r() * 4), 1); }
  }
  const T = {
    mansion(x, r) {
      grad(x, ['#070a24', '#1a1650', '#4a2a6a'], 0, GROUND);
      stars(x, r, 90, 70);
      x.fillStyle = '#f4f0d8'; x.beginPath(); x.arc(330, 30, 12, 0, 7); x.fill(); x.fillStyle = '#1a1650'; x.beginPath(); x.arc(325, 27, 11, 0, 7); x.fill();
      // trees back
      x.fillStyle = '#10132a';
      for (let i = 0; i < 14; i++) { const tx = i * 30 + Math.floor(r() * 10); x.beginPath(); x.arc(tx, GROUND - 6, 16 + r() * 8, 0, 7); x.fill(); }
      // mansion
      x.fillStyle = '#1c1830'; x.fillRect(120, 40, 160, 64); x.fillRect(150, 22, 100, 20); x.fillRect(190, 8, 20, 16);
      x.beginPath(); x.moveTo(110, 42); x.lineTo(200, 14); x.lineTo(290, 42); x.fill();
      x.fillStyle = '#2a2444'; x.fillRect(120, 40, 160, 2);
      for (let row = 0; row < 3; row++) for (let c = 0; c < 9; c++) {
        x.fillStyle = r() < 0.6 ? '#ffd86a' : '#3a3460';
        x.fillRect(128 + c * 17, 50 + row * 16, 6, 8);
      }
      x.fillStyle = '#ffd86a'; x.fillRect(195, 86, 10, 18);
      groundPlane(x, GROUND, '#2a5a2a', '#173a1a', r, 260);
      x.fillStyle = '#5a5040'; x.beginPath(); x.moveTo(190, GROUND); x.lineTo(210, GROUND); x.lineTo(240, BH); x.lineTo(160, BH); x.fill();
    },
    ruins(x, r) {
      grad(x, ['#2a1030', '#a03a2a', '#f0a040'], 0, GROUND);
      for (let i = 0; i < 12; i++) {
        const bx = i * 36 + Math.floor(r() * 10), bh = 30 + Math.floor(r() * 50), bw = 22 + Math.floor(r() * 16);
        x.fillStyle = i % 2 ? '#2a1a24' : '#3a2230'; x.fillRect(bx, GROUND - bh, bw, bh);
        x.fillStyle = '#1a0e16';
        for (let k = 0; k < 4; k++) x.fillRect(bx + 3 + Math.floor(r() * (bw - 8)), GROUND - bh + Math.floor(r() * bh), 4, 5);
        x.fillStyle = '#f0a040'; x.fillRect(bx + Math.floor(bw / 2), GROUND - bh, 6, 6);
      }
      for (let i = 0; i < 30; i++) { x.fillStyle = 'rgba(40,20,30,0.35)'; x.beginPath(); x.arc(60 + r() * 300, 20 + r() * 40, 6 + r() * 10, 0, 7); x.fill(); }
      groundPlane(x, GROUND, '#5a4a44', '#2a2224', r, 300);
      for (let i = 0; i < 8; i++) { x.fillStyle = '#3a2e2c'; x.fillRect(Math.floor(r() * BW), GROUND + 10 + Math.floor(r() * 90), 8 + Math.floor(r() * 10), 4); }
    },
    lab(x, r) {
      grad(x, ['#1a2430', '#2a3a48'], 0, GROUND);
      for (let i = 0; i < 10; i++) { x.fillStyle = i % 2 ? '#22303e' : '#26364a'; x.fillRect(i * 40, 0, 40, GROUND); x.fillStyle = '#121a24'; x.fillRect(i * 40, 0, 2, GROUND); }
      x.fillStyle = '#4a5a6a'; x.fillRect(0, 18, BW, 6); x.fillRect(0, 30, BW, 3);
      for (let i = 0; i < 5; i++) {
        const tx = 30 + i * 80; x.fillStyle = '#0e1a14'; x.fillRect(tx, 40, 22, 60);
        x.fillStyle = '#2aff8a44'; x.fillRect(tx + 2, 48, 18, 50); x.fillStyle = '#8affc8'; x.fillRect(tx + 2, 48, 18, 2);
        x.fillStyle = '#4a5a6a'; x.fillRect(tx - 2, 38, 26, 4); x.fillRect(tx - 2, 98, 26, 4);
        x.fillStyle = '#ff3030'; x.fillRect(tx + 9, 30, 4, 3);
      }
      groundPlane(x, GROUND, '#3a4450', '#1a2028', r, 80);
      x.fillStyle = '#2a323c'; for (let i = 0; i < 20; i++) x.fillRect(i * 20, GROUND, 1, BH - GROUND);
      for (let j = 0; j < 6; j++) x.fillRect(0, GROUND + j * 18, BW, 1);
    },
    hellfire(x, r) {
      grad(x, ['#1a0408', '#4a0a14', '#2a0610'], 0, GROUND);
      for (let i = 0; i < 8; i++) { const cx = i * 54 + 10; x.fillStyle = '#6a0e1a'; x.fillRect(cx, 0, 26, GROUND); x.fillStyle = '#8a1a24'; for (let k = 0; k < 5; k++) x.fillRect(cx + k * 5, 0, 2, GROUND); x.fillStyle = '#d4a42a'; x.fillRect(cx - 2, 0, 30, 4); }
      for (let i = 0; i < 3; i++) {
        const cx = 80 + i * 120; x.fillStyle = '#d4a42a'; x.fillRect(cx, 0, 2, 20); x.fillRect(cx - 14, 20, 30, 3);
        for (let k = 0; k < 5; k++) { x.fillStyle = '#ffe28a'; x.fillRect(cx - 12 + k * 7, 15, 2, 5); x.fillStyle = 'rgba(255,220,120,0.15)'; x.beginPath(); x.arc(cx - 11 + k * 7, 15, 8, 0, 7); x.fill(); }
      }
      for (let j = 0; j < 7; j++) for (let i = 0; i < 20; i++) { x.fillStyle = (i + j) % 2 ? '#e8e0d0' : '#1a1418'; x.fillRect(i * 20, GROUND + j * 16, 20, 16); }
      x.fillStyle = 'rgba(40,0,10,0.35)'; x.fillRect(0, GROUND, BW, BH - GROUND);
    },
    space(x, r) {
      x.fillStyle = '#04040c'; x.fillRect(0, 0, BW, GROUND);
      stars(x, r, 160, GROUND);
      x.fillStyle = '#2a5ad8'; x.beginPath(); x.arc(70, 40, 28, 0, 7); x.fill();
      x.fillStyle = '#3ab04a'; x.fillRect(55, 28, 14, 10); x.fillRect(70, 45, 12, 8); x.fillStyle = '#ffffff55'; x.fillRect(50, 20, 30, 3);
      x.fillStyle = '#5a5a6a'; x.fillRect(240, 30, 120, 50); x.fillStyle = '#7a1a24'; x.fillRect(240, 30, 120, 6);
      x.fillStyle = '#3a3a4a'; for (let i = 0; i < 6; i++) x.fillRect(248 + i * 18, 44, 10, 26);
      x.fillStyle = '#c8a8ff'; for (let i = 0; i < 6; i++) x.fillRect(250 + i * 18, 46, 6, 4);
      groundPlane(x, GROUND, '#5a5460', '#2a2630', r, 200);
      for (let i = 0; i < 10; i++) { x.fillStyle = '#3a3440'; x.beginPath(); x.ellipse(r() * BW, GROUND + 12 + r() * 90, 10 + r() * 12, 3 + r() * 3, 0, 0, 7); x.fill(); }
    },
    apocalypse(x, r) {
      grad(x, ['#1a0404', '#7a1408', '#e05a1a'], 0, GROUND);
      x.fillStyle = '#ffd86a'; x.beginPath(); x.arc(300, 60, 18, 0, 7); x.fill();
      for (let i = 0; i < 4; i++) { const px = 30 + i * 100, ph = 40 + r() * 30; x.fillStyle = i % 2 ? '#2a0a08' : '#3a1008'; x.beginPath(); x.moveTo(px, GROUND); x.lineTo(px + ph * 0.9, GROUND - ph); x.lineTo(px + ph * 1.8, GROUND); x.fill(); }
      for (let i = 0; i < 40; i++) { x.fillStyle = 'rgba(255,200,150,0.5)'; x.fillRect(Math.floor(r() * BW), Math.floor(r() * GROUND), 1, 1); }
      groundPlane(x, GROUND, '#4a2418', '#1a0a08', r, 200);
      x.strokeStyle = '#ff5a1a'; x.lineWidth = 1;
      for (let i = 0; i < 6; i++) { x.beginPath(); let cx = r() * BW, cy = GROUND + 10 + r() * 90; x.moveTo(cx, cy); for (let k = 0; k < 4; k++) { cx += 6 + r() * 10; cy += (r() - 0.5) * 8; x.lineTo(cx, cy); } x.stroke(); }
    },
    danger(x, r) {
      grad(x, ['#04101c', '#0a2440'], 0, GROUND);
      x.strokeStyle = '#1a6aaa'; x.lineWidth = 1;
      for (let i = 0; i <= 20; i++) { x.beginPath(); x.moveTo(i * 20 + 0.5, 0); x.lineTo(i * 20 + 0.5, GROUND); x.stroke(); }
      for (let j = 0; j <= 5; j++) { x.beginPath(); x.moveTo(0, j * 20 + 0.5); x.lineTo(BW, j * 20 + 0.5); x.stroke(); }
      grad(x, ['#0a2a4a', '#04101c'], GROUND, BH);
      x.strokeStyle = '#3aa0ff';
      for (let i = -10; i <= 30; i++) { x.beginPath(); x.moveTo(200 + (i - 10) * 6, GROUND); x.lineTo(200 + (i - 10) * 40, BH); x.stroke(); }
      for (let j = 0; j < 8; j++) { const y = GROUND + Math.pow(j / 8, 1.6) * (BH - GROUND); x.beginPath(); x.moveTo(0, y + 0.5); x.lineTo(BW, y + 0.5); x.stroke(); }
      for (let i = 0; i < 20; i++) { x.fillStyle = i % 2 ? '#ffd21a' : '#1a1a1a'; x.fillRect(i * 20, GROUND - 4, 20, 4); }
    },
    genelab(x, r) {
      grad(x, ['#04140c', '#0a2a1a'], 0, GROUND);
      for (let i = 0; i < 6; i++) {
        const tx = 20 + i * 66;
        x.fillStyle = '#0a1a10'; x.fillRect(tx, 20, 26, 80);
        x.fillStyle = 'rgba(90,255,140,0.25)'; x.fillRect(tx + 2, 24, 22, 74);
        for (let k = 0; k < 12; k++) { const a = k * 0.7; x.fillStyle = k % 2 ? '#8affc8' : '#ff5aa0'; x.fillRect(tx + 12 + Math.round(Math.sin(a) * 7), 28 + k * 6, 3, 2); x.fillRect(tx + 12 - Math.round(Math.sin(a) * 7), 28 + k * 6, 3, 2); }
        x.fillStyle = '#5a6a60'; x.fillRect(tx - 2, 16, 30, 5); x.fillRect(tx - 2, 98, 30, 5);
      }
      groundPlane(x, GROUND, '#1a3a2a', '#0a1a10', r, 120);
    },
    vault(x, r) {
      grad(x, ['#1a1404', '#3a2a08'], 0, GROUND);
      x.fillStyle = '#5a4a1a'; x.beginPath(); x.arc(200, 54, 44, 0, 7); x.fill();
      x.fillStyle = '#8a7a3a'; x.beginPath(); x.arc(200, 54, 36, 0, 7); x.fill();
      x.fillStyle = '#5a4a1a'; for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; x.fillRect(200 + Math.cos(a) * 26 - 3, 54 + Math.sin(a) * 26 - 3, 6, 6); }
      x.fillStyle = '#c8a42a'; x.beginPath(); x.arc(200, 54, 10, 0, 7); x.fill();
      for (let i = 0; i < 60; i++) { x.fillStyle = r() < 0.5 ? '#ffd84a' : '#c8a42a'; x.beginPath(); x.ellipse(r() * BW, GROUND - 2 - r() * 10, 4, 2, 0, 0, 7); x.fill(); }
      groundPlane(x, GROUND, '#4a3a14', '#1a1404', r, 140);
    },
  };
  G.bgCanvas = (name) => {
    if (cache[name]) return cache[name];
    const c = document.createElement('canvas'); c.width = BW; c.height = BH;
    const x = c.getContext('2d');
    (T[name] || T.danger)(x, seeded(name.length * 7919 + 13));
    cache[name] = c;
    return c;
  };
  G.BG_W = BW; G.BG_H = BH;
})();
