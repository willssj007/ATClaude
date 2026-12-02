'use strict';
// Procedural pixel-art sprites. Each mutant is described by a "look" spec (data-heroes.js) and painted
// pixel by pixel on a 48x48 grid, then shaded and outlined. Frames: idle0, idle1, attack, cast, hit.
(function () {
  const W = 48, H = 48, CX = 24;
  const HY0 = 6, HY1 = 23, T0 = 24, T1 = 35, L0 = 36, FY = 46;
  const HX0 = CX - 9, HX1 = CX + 8;
  const POSES = {
    idle0:  { bob: 0, lean: 0, front: 'down', back: 'down', legs: 'stand' },
    idle1:  { bob: 1, lean: 0, front: 'down', back: 'down', legs: 'stand' },
    attack: { bob: 0, lean: 2, front: 'forward', back: 'back', legs: 'stride' },
    cast:   { bob: 0, lean: 0, front: 'up', back: 'forward', legs: 'stand', glowHands: true },
    hit:    { bob: 0, lean: -2, front: 'out', back: 'back', legs: 'stand', eyesClosed: true },
  };

  class Buf {
    constructor() { this.p = new Array(W * H).fill(null); }
    set(x, y, c) { x = Math.round(x); y = Math.round(y); if (c && x >= 0 && y >= 0 && x < W && y < H) this.p[y * W + x] = c; }
    get(x, y) { return x >= 0 && y >= 0 && x < W && y < H ? this.p[y * W + x] : null; }
    rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); }
    rrect(x, y, w, h, r, c) {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const dx = i < r ? r - i - 0.5 : i >= w - r ? i - (w - r) + 0.5 : 0;
        const dy = j < r ? r - j - 0.5 : j >= h - r ? j - (h - r) + 0.5 : 0;
        if (dx * dx + dy * dy <= r * r + 0.5) this.set(x + i, y + j, c);
      }
    }
    ellipse(cx, cy, rx, ry, c) {
      for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
        for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
          const dx = (x - cx) / rx, dy = (y - cy) / ry;
          if (dx * dx + dy * dy <= 1.05) this.set(x, y, c);
        }
    }
    line(x0, y0, x1, y1, c, t = 1) {
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
      for (let i = 0; i <= n; i++) {
        const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n;
        const o = Math.floor((t - 1) / 2);
        this.rect(Math.round(x) - o, Math.round(y) - o, t, t, c);
      }
    }
    poly(pts, c) { // scanline fill
      let minY = Infinity, maxY = -Infinity;
      for (const p of pts) { minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); }
      for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
        const xs = [];
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i], b = pts[(i + 1) % pts.length];
          if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) xs.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
        }
        xs.sort((p, q) => p - q);
        for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.round(xs[k]); x <= Math.round(xs[k + 1]); x++) this.set(x, y, c);
      }
    }
  }

  const D = G.shade;

  function drawHumanoid(b, L, P) {
    const bulk = L.bulk || 0;
    const tw = [12, 14, 16, 18][bulk];
    const up = P.bob, lx = P.lean;
    const TX0 = CX - Math.floor(tw / 2) + lx, TX1 = TX0 + tw - 1;
    const hx0 = HX0 + lx, hx1 = HX1 + lx, hy0 = HY0 + up, hy1 = HY1 + up;
    const t0 = T0 + up, t1 = T1;
    const aw = bulk >= 1 ? 4 : 3;
    const skin = L.skin, suit = L.suit, sides = L.sides || suit;
    const arms = L.arms || suit, gloves = L.gloves || skin, legs = L.legs || suit, boots = L.boots || legs;
    const hair = L.hair || '#2a1a10';
    const eyeY = hy0 + 9, e1 = hx0 + 9, e2 = hx0 + 13;

    // ---------- behind ----------
    if (L.wings) {
      const wc = L.wingColor || '#f4f4fa';
      const pts = [[TX0 + 3, t0 + 1], [TX0 - 13, t0 - 16], [TX0 - 16, t0 - 4], [TX0 - 13, t0 + 6], [TX0 - 6, t0 + 12], [TX0 + 2, t0 + 8]];
      b.poly(pts, wc);
      const fl = D(wc, L.wings === 'metal' ? -0.35 : -0.2);
      for (let k = 0; k < 4; k++) b.line(TX0 - 2 - k * 3, t0 + 1 + k, TX0 - 10 - k * 2, t0 + 8 + k, fl);
      if (L.wings === 'metal') for (let k = 0; k < 5; k++) b.line(TX0 - 12 + k, t0 - 14 + k * 4, TX0 - 4, t0 - 4 + k * 3, fl);
    }
    if (L.cape) {
      const capeTop = t0 + 1;
      for (let y = capeTop; y <= FY - 1; y++) {
        const spread = Math.floor((y - capeTop) * 0.42);
        const x0 = TX0 - 1 - spread, x1 = TX1 - 3;
        for (let x = x0; x <= x1; x++) b.set(x, y, x <= x0 + 1 ? D(L.cape, -0.15) : L.cape);
        if (L.capeIn) b.set(x0 + 2, y, L.capeIn);
      }
    }
    if (L.coat || (L.extras || []).includes('labcoat')) {
      const cc = L.coat || '#f0f0f4';
      for (let y = t1 - 2; y <= FY - 2; y++) { const s = Math.floor((y - t1) * 0.4); b.rect(TX0 - 1 - s, y, tw - 1 + s, 1, y === FY - 2 ? D(cc, -0.2) : cc); }
    }
    if (L.tail) {
      b.line(TX0 + 1, t1 - 1, TX0 - 5, FY - 4, L.tail, 2);
      b.line(TX0 - 5, FY - 4, TX0 - 10, FY - 8, L.tail, 2);
      b.poly([[TX0 - 12, FY - 12], [TX0 - 8, FY - 10], [TX0 - 11, FY - 7]], L.tail);
    }
    const ex = L.extras || [];
    if (ex.includes('tank')) { b.rect(TX0 - 4, t0 + 1, 4, 10, '#8a8a9a'); b.rect(TX0 - 4, t0, 4, 1, '#5a5a6a'); }
    // long hair behind the body
    if (['long', 'longFront', 'flame'].includes(L.hairStyle) && !L.mask) {
      const hl = L.hairStyle === 'flame' ? FY - 14 : t0 + 9;
      b.rrect(hx0 - 1, hy0 + 2, 9, hl - hy0 - 2, 3, hair);
      b.rect(hx0 + 2, hy0 + 4, 10, 10, hair);
      if (L.hairStyle === 'flame') {
        for (let k = 0; k < 6; k++) b.poly([[hx0 - 1 - k, hy0 + 4 + k * 4], [hx0 - 6 - k * 1.5, hy0 + 1 + k * 4], [hx0 + 1, hy0 + 8 + k * 4]], k % 2 ? '#ffcf3a' : hair);
      }
    }
    if (L.hairStyle === 'ponytail' && !L.mask) b.line(hx0 + 1, hy0 + 6, hx0 - 4, hy0 + 16, hair, 3);
    if (L.mask === 'hood' && L.hairStyle === 'long') b.rrect(hx0 - 1, hy0 + 6, 7, 16, 2, hair);

    // ---------- back arm ----------
    const armDark = D(arms, -0.22), gloveDark = D(gloves, -0.22);
    const bs = [TX0 + 1, t0 + 1];
    const backEnd = { down: [TX0 - 1, t0 + 9], back: [TX0 - 6, t0 + 8], up: [TX0 - 2, t0 - 9], forward: [TX1 + 5, t0 + 3] }[P.back];
    b.line(bs[0], bs[1], backEnd[0], backEnd[1], armDark, aw);
    b.rect(backEnd[0] - 1, backEnd[1], aw, 3, gloveDark);

    // ---------- legs ----------
    if (L.chair) {
      b.rect(TX0 - 3, t1 - 1, tw + 8, 4, '#c8c8d4');
      b.rect(TX0 - 3, t1 + 3, tw + 8, 1, '#8a8a9a');
      b.rect(TX0 + 1, t1 + 4, tw, 3, '#9a9aaa');
      b.rect(TX0 + 3, t1 + 7, tw - 4, 2, '#7ac8ff');
      b.rect(TX1 - 1, t1 - 3, 6, 3, legs);
      b.rect(TX1 + 3, t1, 3, 6, legs);
      b.rect(TX1 + 3, t1 + 6, 4, 2, boots);
      b.rect(TX0 - 4, t0 + 2, 2, t1 - t0, '#c8c8d4'); // backrest
    } else {
      const lw = bulk >= 2 ? 5 : 4;
      const st = P.legs === 'stride' ? 2 : 0;
      const bl = CX - 1 - lw - st + Math.round(lx / 2), fl = CX + 1 + st + Math.round(lx / 2);
      const legRows = FY - L0 + 1;
      b.rect(bl, L0, lw, legRows - 4, D(legs, -0.18));
      b.rect(bl, FY - 3, lw, 4, D(boots, -0.18)); b.rect(bl + lw, FY - 1, 1, 2, D(boots, -0.18));
      b.rect(fl, L0, lw, legRows - 4, legs);
      b.rect(fl, FY - 3, lw, 4, boots); b.rect(fl + lw, FY - 1, 2, 2, boots);
    }

    // ---------- torso ----------
    const tBottom = L.chair ? t1 : t1 + 1;
    b.rrect(TX0, t0, tw, tBottom - t0 + 1, 2, suit);
    if (bulk === 3) b.ellipse(CX + 2 + lx, t0 + 8, tw / 2 + 1, 6, suit);
    // sides
    if (L.sides && L.sides !== suit) { b.rect(TX0, t0 + 1, 2, tBottom - t0, sides); b.rect(TX1 - 1, t0 + 1, 2, tBottom - t0, sides); }
    if (L.stripes) for (let k = 0; k < 3; k++) { b.line(TX0, t0 + 3 + k * 3, TX0 + 2, t0 + 2 + k * 3, L.stripes); b.line(TX1 - 2, t0 + 2 + k * 3, TX1, t0 + 3 + k * 3, L.stripes); }
    if (L.straps) { b.line(TX0 + 1, t0, TX1 - 2, tBottom - 2, L.straps, 2); b.line(TX1 - 1, t0, TX0 + 2, tBottom - 2, L.straps, 2); }
    if (L.emblem) {
      const ex0 = CX + 1 + lx, ey0 = t0 + 3;
      if (L.emblemShape === 'bird') { b.poly([[ex0 - 3, ey0], [ex0 + 4, ey0], [ex0 + 1, ey0 + 5]], L.emblem); b.rect(ex0, ey0 + 5, 2, 2, L.emblem); }
      else if (L.emblemShape === 'rings') { b.ellipse(ex0, ey0 + 2, 3, 3, L.emblem); b.ellipse(ex0, ey0 + 2, 1.6, 1.6, suit); b.set(ex0, ey0 + 2, L.emblem); }
      else if (L.emblemShape === 'x') { b.line(ex0 - 2, ey0, ex0 + 2, ey0 + 4, L.emblem); b.line(ex0 + 2, ey0, ex0 - 2, ey0 + 4, L.emblem); }
    }
    if (ex.includes('tie')) { b.rect(CX + 1 + lx, t0, 2, 1, '#e8e8f0'); b.rect(CX + 1 + lx, t0 + 1, 2, 6, '#b8202a'); }
    if (ex.includes('fur')) { b.rrect(TX0 - 1, t0 - 1, tw + 2, 4, 2, '#e8d8b0'); for (let x = TX0; x < TX1; x += 2) b.set(x, t0 + 3, '#e8d8b0'); }
    if (ex.includes('wingsuit')) b.poly([[TX1, t0 + 2], [TX1 + 4, t0 + 9], [TX1, t0 + 9]], sides);
    // trunks / belt
    if (L.trunks) b.rect(TX0, t1 - 1, tw, 3, L.trunks);
    if (L.belt) {
      b.rect(TX0, t1 - 2, tw, 2, L.belt);
      if (L.xbelt) { const bx = CX + 1 + lx; b.rect(bx - 1, t1 - 3, 4, 4, '#1a1a24'); b.set(bx, t1 - 2, '#ff3a2a'); b.set(bx + 1, t1 - 1, '#ff3a2a'); b.set(bx + 1, t1 - 2, '#e8e8f0'); b.set(bx, t1 - 1, '#e8e8f0'); }
    }
    if (ex.includes('sash')) { b.rect(TX0, t1 - 2, tw, 2, '#e02a3a'); b.line(TX0, t1 - 1, TX0 - 6, t1 + 6, '#e02a3a', 2); }

    // ---------- head ----------
    if (!['helmet', 'jugg', 'apoc'].includes(L.mask)) b.rect(CX - 1 + lx, t0 - 1, 4, 2, D(skin, -0.15)); // neck
    b.rrect(hx0, hy0, hx1 - hx0 + 1, hy1 - hy0 + 1, 5, skin);
    b.rect(hx0 + 5, eyeY + 1, 2, 3, D(skin, -0.12)); // ear
    if (ex.includes('ears')) b.poly([[hx0 + 4, eyeY + 3], [hx0 + 1, eyeY - 4], [hx0 + 7, eyeY + 1]], skin);
    if (ex.includes('metal')) { b.line(hx0 + 8, hy0 + 3, hx0 + 8, hy1 - 2, D(skin, -0.18)); b.line(hx0 + 3, eyeY + 5, hx1 - 2, eyeY + 5, D(skin, -0.12)); }

    // hair (top / front)
    const hs = L.hairStyle;
    if (hs !== 'bald' && L.mask !== 'helmet' && L.mask !== 'jugg' && L.mask !== 'apoc' && L.mask !== 'hood' && L.mask !== 'cowl' && L.mask !== 'visor') {
      if (hs === 'mohawk') { b.rect(hx0 + 4, hy0 - 3, 10, 4, hair); b.rect(hx0 + 2, hy0 - 1, 4, 5, hair); for (let k = 0; k < 4; k++) b.set(hx0 + 5 + k * 3, hy0 - 4, hair); }
      else {
        b.rrect(hx0 - 1, hy0 - 2, hx1 - hx0 + 3, 7, 3, hair);
        b.rect(hx0 - 1, hy0 + 2, 7, 7, hair); // back of head
        b.rect(hx1 - 6, hy0 + 4, 6, 1, hair); // fringe
        if (hs === 'spiky' || hs === 'wild') {
          const n = hs === 'wild' ? 6 : 4;
          for (let k = 0; k < n; k++) { const x = hx0 + 1 + k * 3; b.poly([[x, hy0 - 1], [x + 1 - (hs === 'wild' ? 3 : 1), hy0 - 5 - (k % 2)], [x + 3, hy0 - 1]], hair); }
          if (hs === 'wild') { b.poly([[hx0, hy0 + 2], [hx0 - 4, hy0 + 4], [hx0, hy0 + 7]], hair); b.poly([[hx0, hy0 + 6], [hx0 - 3, hy0 + 10], [hx0 + 2, hy0 + 10]], hair); }
        }
        if (hs === 'long' || hs === 'longFront' || hs === 'flame') { b.rect(hx1 - 3, hy0 + 2, 4, 9, hair); }
        if (hs === 'longFront') b.rect(hx1 - 8, hy0 + 3, 8, 3, hair);
        if (hs === 'bob') { b.rect(hx0 - 1, hy0 + 2, 6, 12, hair); b.rect(hx1 - 2, hy0 + 2, 3, 12, hair); b.rect(hx1 - 9, hy0 + 3, 9, 2, hair); }
        if (hs === 'slick') b.rect(hx0 - 1, hy0 + 2, 6, 11, hair);
        if (hs === 'ponytail') b.rect(hx1 - 7, hy0 + 3, 7, 2, hair);
        if (hs === 'flame') for (let k = 0; k < 4; k++) b.set(hx0 + 2 + k * 4, hy0 - 3, '#ffcf3a');
      }
    }
    if (ex.includes('streak')) b.rect(hx1 - 7, hy0 + 2, 3, 4, '#f4f4fa');

    // eyes
    const sclera = L.sclera || null, ec = L.eyes || '#1b1b2b';
    const drawEyes = (c1, c2) => {
      for (const x of [e1, e2]) {
        if (P.eyesClosed) { b.rect(x, eyeY + 1, 2, 1, D(skin, -0.55)); continue; }
        b.rect(x, eyeY, 2, 3, c1);
        if (c2) b.set(x + 1, eyeY, c2);
      }
    };

    // masks
    const m = L.mask, mc = L.maskColor, mc2 = L.maskColor2 || D(mc || '#000', -0.4);
    if (m === 'cowl') {
      b.rrect(hx0, hy0, hx1 - hx0 + 1, 13, 5, mc);
      b.poly([[hx0 + 1, hy0 + 3], [hx0 - 2, hy0 - 6], [hx0 + 6, hy0 + 1]], mc);
      b.poly([[hx0 + 9, hy0 + 1], [hx0 + 9, hy0 - 6], [hx0 + 14, hy0 + 2]], mc);
      b.rect(e1 - 1, eyeY - 1, e2 - e1 + 4, 5, mc2);
      if (P.eyesClosed) drawEyes(); else { b.rect(e1, eyeY, 2, 2, '#f4f4fa'); b.rect(e2, eyeY, 2, 2, '#f4f4fa'); }
      if (ex.includes('sideburns')) { b.rect(hx0 + 4, eyeY + 3, 3, 6, hair); b.rect(hx0 + 7, eyeY + 6, 2, 3, hair); }
    } else if (m === 'visor') {
      b.rrect(hx0, hy0, hx1 - hx0 + 1, 11, 5, mc);
      b.rect(hx0 + 1, hy0 + 2, 6, 12, mc);
      b.rect(e1 - 2, eyeY, hx1 - e1 + 4, 3, mc2);
      b.rect(e1 - 1, eyeY, hx1 - e1 + 2, 1, D(mc2, 0.45));
      b.rect(e1 - 3, eyeY - 1, 2, 5, '#ffd21a');
    } else if (m === 'helmet' || m === 'apoc') {
      b.rrect(hx0 - 1, hy0 - 2, hx1 - hx0 + 3, hy1 - hy0 + 1, 6, mc);
      b.rrect(hx0 + 8, eyeY - 2, hx1 - hx0 - 7, hy1 - eyeY + 2, 2, skin);
      b.rect(hx0 + 3, hy0 + 1, 2, hy1 - hy0 - 4, mc2);
      if (m === 'helmet') { b.poly([[hx0 + 2, hy0 + 6], [hx0 - 3, hy0 + 2], [hx0 - 1, hy0 + 11]], mc2); b.rect(hx0 + 6, hy0 - 2, 8, 2, D(mc, 0.2)); }
      else { b.rect(hx0, hy0 + 6, 2, 10, mc2); b.rect(hx0 - 2, hy0 + 9, 3, 6, '#6a6a7a'); b.rect(e1, eyeY + 5, 1, 4, D(skin, -0.4)); }
      drawEyes(sclera || ec, sclera ? null : '#ffffff');
    } else if (m === 'jugg') {
      b.rrect(hx0 - 3, hy0 - 4, hx1 - hx0 + 7, hy1 - hy0 + 6, 8, mc);
      b.rect(hx0 + 10, eyeY - 1, 7, 7, skin);
      b.rect(hx0 - 1, hy0 + 3, hx1 - hx0 + 3, 1, mc2);
      b.rect(hx0 + 7, hy0 - 3, 2, hy1 - hy0 + 3, mc2);
      drawEyes(ec, '#ffffff');
    } else if (m === 'hood') {
      b.rrect(hx0 - 1, hy0 - 2, hx1 - hx0 + 3, 8, 4, mc);
      b.rect(hx0 - 1, hy0 + 2, 9, hy1 - hy0, mc);
      if (L.hairStyle !== 'bald') b.rect(hx1 - 7, hy0 + 4, 7, 2, hair);
      drawEyes(sclera || ec, sclera ? null : '#ffffff');
    } else {
      drawEyes(sclera || ec, sclera ? null : '#ffffff');
    }
    if (!m || m === 'hood' || m === 'cowl') {
      // mouth
      b.rect(e2 - 1, eyeY + 6, 3, 1, D(skin, -0.35));
      if (ex.includes('fangs')) { b.set(e2 - 1, eyeY + 7, '#ffffff'); b.set(e2 + 1, eyeY + 7, '#ffffff'); }
    }
    if (ex.includes('lips')) b.rect(e2 - 1, eyeY + 6, 3, 1, '#3a5ad8');
    if (ex.includes('tiara')) { b.rect(hx0 + 6, hy0 + 4, hx1 - hx0 - 5, 1, '#ffd84a'); b.set(hx1 - 3, hy0 + 4, '#ff3a5a'); }
    if (ex.includes('diamond')) b.poly([[e1 + 2, hy0 + 2], [e1 + 4, hy0 + 4], [e1 + 2, hy0 + 6], [e1, hy0 + 4]], '#ff2a2a');
    if (ex.includes('shades')) b.rect(hx0 + 6, hy0 + 2, hx1 - hx0 - 4, 2, '#ff5aa0');
    if (ex.includes('glasses')) { b.rect(e1 - 1, eyeY - 1, 4, 1, '#1a1a1a'); b.rect(e2 - 1, eyeY - 1, 4, 1, '#1a1a1a'); }
    if (ex.includes('m-tattoo')) b.set(e2 + 2, eyeY - 1, '#d42a1e');
    if (L.eyeGlow && !P.eyesClosed) { b.set(e1 + 2, eyeY + 1, D(sclera || ec, 0.5)); b.set(e2 + 2, eyeY + 1, D(sclera || ec, 0.5)); }

    // ---------- front arm ----------
    const fs = [TX1 - 1, t0 + 1];
    const frontEnd = { down: [TX1 - 1, t0 + 9], forward: [TX1 + 9, t0 + 1], up: [TX1 + 4, t0 - 9], out: [TX1 + 5, t0 + 7] }[P.front];
    if (L.shoulders) b.rrect(fs[0] - 1, fs[1] - 2, aw + 2, 4, 1, L.shoulders);
    b.line(fs[0], fs[1], frontEnd[0], frontEnd[1], arms, aw);
    if (ex.includes('metal')) b.line(fs[0], fs[1] + 1, frontEnd[0], frontEnd[1] + 1, D(arms, -0.15));
    const hx = frontEnd[0], hy = frontEnd[1];
    const fist = P.front === 'forward' ? [hx, hy - 1, 3, aw + 1] : [hx, hy, aw, 3];
    b.rect(fist[0], fist[1], fist[2], fist[3], gloves);
    if (L.shoulders) b.rrect(fs[0] - 1, fs[1] - 2, aw + 1, 3, 1, L.shoulders);

    // weapon
    const dir = { down: [0, 1], forward: [1, 0], up: [0.5, -1], out: [0.7, 0.7] }[P.front];
    const tipX = fist[0] + (dir[0] > 0 ? fist[2] : 1), tipY = fist[1] + (dir[1] > 0 ? fist[3] : dir[1] < 0 ? 0 : 1);
    const w = L.weapon;
    if (w === 'claws' || w === 'talons') {
      const len = w === 'claws' ? (P.front === 'forward' ? 10 : 7) : 4;
      const nrm = Math.hypot(dir[0], dir[1]), dx = dir[0] / nrm, dy = dir[1] / nrm;
      const cxh = fist[0] + (fist[2] - 1) / 2, cyh = fist[1] + (fist[3] - 1) / 2;
      const sx0 = cxh + dx * (fist[2] / 2 + 0.5), sy0 = cyh + dy * (fist[3] / 2 + 0.5);
      for (let k = 0; k < 3; k++) {
        const o = (k - 1) * 1.6;
        const sx = sx0 - dy * o, sy = sy0 + dx * o;
        b.line(sx, sy, sx + dx * len, sy + dy * len, k === 1 ? '#f4f8ff' : '#b8c4d8');
      }
    } else if (w === 'psiblade') {
      b.line(tipX, tipY, tipX + dir[0] * 8, tipY + dir[1] * 8, '#ff6ad5', 2);
      b.line(tipX, tipY, tipX + dir[0] * 7, tipY + dir[1] * 7, '#ffe0f8');
    } else if (w === 'staff') {
      if (P.front === 'forward') b.line(hx - 6, hy + 1, hx + 12, hy, '#5a5a6a', 1);
      else b.line(hx + 1, hy - 18, hx + 1, hy + 10, '#5a5a6a', 1);
    } else if (w === 'gun' || w === 'flamer') {
      if (P.front === 'forward') { b.rect(hx, hy - 2, 9, 2, '#3a3a44'); b.rect(hx + 1, hy, 2, 2, '#3a3a44'); if (w === 'flamer') b.rect(hx + 9, hy - 2, 1, 2, '#ff8a1c'); }
      else { b.rect(hx + 1, hy - 3, 2, 8, '#3a3a44'); if (w === 'flamer') b.set(hx + 1, hy + 5, '#ff8a1c'); }
    }
  }

  function drawRobot(b, L, P) {
    const up = P.bob, lx = P.lean;
    const body = L.suit, acc = L.sides, eye = L.eyes;
    if (L.small) { // flying drone
      const cy = 24 + up * 2;
      b.poly([[CX - 14 + lx, cy - 2], [CX - 8 + lx, cy - 6], [CX - 8 + lx, cy + 2]], D(body, -0.2));
      b.poly([[CX + 14 + lx, cy - 2], [CX + 8 + lx, cy - 6], [CX + 8 + lx, cy + 2]], D(body, -0.2));
      b.ellipse(CX + lx, cy, 10, 9, body);
      b.ellipse(CX + 4 + lx, cy - 1, 4, 4, '#1a1a24');
      b.ellipse(CX + 5 + lx, cy - 1, 2, 2, P.eyesClosed ? '#5a1a1a' : eye);
      b.rect(CX - 6 + lx, cy + 6, 12, 2, acc);
      b.rect(CX - 3 + lx, cy + 10, 6, 2, '#7ac8ff');
      b.rect(CX - 2 + lx, cy + 12, 4, 2 + up, '#c8f0ff');
      return;
    }
    const st = P.legs === 'stride' ? 2 : 0;
    b.rect(CX - 9 - st, 33, 7, 13, D(body, -0.2)); b.rect(CX - 10 - st, 43, 9, 3, D(acc, -0.2));
    b.rect(CX + 2 + st, 33, 7, 13, body); b.rect(CX + 1 + st, 43, 10, 3, acc);
    const bx = lx, by = up;
    // back arm
    const backEnd = { down: [CX - 14 + bx, 30 + by], back: [CX - 18 + bx, 26 + by], forward: [CX + 10 + bx, 22 + by] }[P.back] || [CX - 14 + bx, 30 + by];
    b.line(CX - 9 + bx, 19 + by, backEnd[0], backEnd[1], D(body, -0.25), 5);
    b.rrect(CX - 12 + bx, 16 + by, 24, 18, 4, body);
    b.rrect(CX - 6 + bx, 19 + by, 14, 10, 3, acc);
    b.ellipse(CX + 1 + bx, 24 + by, 3, 3, '#ffe23a');
    b.rect(CX - 12 + bx, 31 + by, 24, 3, D(body, -0.3));
    // head
    b.rrect(CX - 8 + bx, 2 + by, 17, 15, 4, body);
    b.rrect(CX - 1 + bx, 5 + by, 10, 11, 2, acc);
    if (P.eyesClosed) b.rect(CX + 1 + bx, 9 + by, 7, 1, '#5a1a1a');
    else { b.rect(CX + 1 + bx, 8 + by, 3, 2, eye); b.rect(CX + 5 + bx, 8 + by, 3, 2, eye); }
    for (let k = 0; k < 3; k++) b.rect(CX + 2 + bx + k * 2, 12 + by, 1, 3, D(acc, -0.4));
    b.rect(CX - 10 + bx, 6 + by, 3, 6, D(body, -0.2));
    // front arm
    const fe = { down: [CX + 14 + bx, 31 + by], forward: [CX + 21 + bx, 19 + by], up: [CX + 16 + bx, 4 + by], out: [CX + 18 + bx, 28 + by] }[P.front];
    b.line(CX + 10 + bx, 19 + by, fe[0], fe[1], body, 5);
    b.rrect(fe[0] - 2, fe[1] - 2, 6, 6, 2, acc);
    b.rrect(CX + 7 + bx, 15 + by, 8, 7, 2, acc);
  }

  function postProcess(b) {
    const out = new Buf();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const c = b.get(x, y);
      if (!c) continue;
      let col = c;
      const upE = !b.get(x, y - 1), rightE = !b.get(x + 1, y), downE = !b.get(x, y + 1), leftE = !b.get(x - 1, y);
      if (upE || leftE) col = D(c, 0.22);
      else if (rightE || downE) col = D(c, -0.25);
      out.set(x, y, col);
    }
    // colored outline
    const res = new Buf();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const c = out.get(x, y);
      if (c) { res.set(x, y, c); continue; }
      const n = b.get(x - 1, y) || b.get(x + 1, y) || b.get(x, y - 1) || b.get(x, y + 1);
      if (n) res.set(x, y, G.mix(D(n, -0.75), '#0c0816', 0.5));
    }
    return res;
  }

  function toCanvas(b) {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(W, H);
    for (let i = 0; i < W * H; i++) {
      const col = b.p[i];
      if (!col) continue;
      const [r, g, bb] = G.hex2rgb(col);
      img.data[i * 4] = r; img.data[i * 4 + 1] = g; img.data[i * 4 + 2] = bb; img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  const cache = new Map();
  G.SPRITE_W = W; G.SPRITE_H = H;
  G.lookFor = (def, awakened) => (awakened && def.awakeLook ? Object.assign({}, def.look, def.awakeLook) : def.look);
  G.sprite = (heroId, awakened, pose = 'idle0') => {
    const key = heroId + (awakened ? '+' : '') + ':' + pose;
    let c = cache.get(key);
    if (c) return c;
    const def = G.HEROES[heroId];
    const L = G.lookFor(def, awakened);
    const b = new Buf();
    if (L.robot) drawRobot(b, L, POSES[pose]); else drawHumanoid(b, L, POSES[pose]);
    c = toCanvas(postProcess(b));
    cache.set(key, c);
    return c;
  };
  G.spriteAura = (heroId, awakened) => { const L = G.lookFor(G.HEROES[heroId], awakened); return L.aura || null; };

  // A small portrait <canvas> element for menus (full body, crisp)
  G.portrait = (heroId, awakened, scale = 2) => {
    const src = G.sprite(heroId, awakened, 'idle0');
    const c = document.createElement('canvas');
    c.width = W * scale; c.height = H * scale;
    c.className = 'portrait';
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(src, 0, 0, W * scale, H * scale);
    return c;
  };
  G.portraitURL = (() => {
    const urls = new Map();
    return (heroId, awakened) => {
      const k = heroId + (awakened ? '+' : '');
      if (!urls.has(k)) urls.set(k, G.portrait(heroId, awakened, 3).toDataURL());
      return urls.get(k);
    };
  })();
})();
