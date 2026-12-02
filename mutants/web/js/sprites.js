'use strict';
// Procedural "16-bit arcade" pixel-art sprites with realistic proportions.
// Each body is a jointed skeleton (one per pose); limbs are tapered capsules shaded with a top-left light,
// the torso is a V-shaped shaded polygon, then everything gets a dark colored outline.
// Costumes are original designs from data-looks.js. Frames: idle0, idle1, attack, cast, hit.
(function () {
  const Z = 0.95; // design units -> output pixels
  const OX = 66, OY = 104, W = 136, H = 108; // output canvas size and feet anchor
  const LIGHT = [-0.62, -0.78];
  const FEM = new Set(['jean', 'storm', 'rogue', 'psylocke', 'emma', 'mystique', 'kitty', 'jubilee']);

  // ---------- skeleton poses (x to the right, y up is negative; origin = feet center) ----------
  // joints: hd (head center), nk (neck), sf/sb (front/back shoulder), ef/eb (elbows), hf/hb (hands),
  //         pf/pb (hips), kf/kb (knees), af/ab (ankles), tf/tb (toes), lean (torso lean in px at shoulders)
  const BASE = {
    idle0: { hd: [5, -86], sf: [14, -71], sb: [-9, -72], ef: [22, -57], eb: [-4, -56], hf: [28, -67], hb: [11, -75],
      pf: [7, -44], pb: [-6, -44], kf: [19, -25], kb: [-14, -24], af: [21, -5], ab: [-21, -5], tf: [31, -2], tb: [-12, -2] },
    idle1: { hd: [5, -84], sf: [14, -69], sb: [-9, -70], ef: [22, -55], eb: [-4, -54], hf: [28, -65], hb: [11, -73],
      pf: [7, -43], pb: [-6, -43], kf: [19, -24], kb: [-14, -23], af: [21, -5], ab: [-21, -5], tf: [31, -2], tb: [-12, -2] },
    attack: { hd: [15, -81], sf: [23, -68], sb: [0, -71], ef: [39, -68], eb: [-9, -59], hf: [53, -69], hb: [-6, -50],
      pf: [9, -42], pb: [-3, -43], kf: [27, -23], kb: [-18, -21], af: [33, -5], ab: [-29, -4], tf: [43, -2], tb: [-21, -2] },
    cast: { hd: [3, -86], sf: [13, -71], sb: [-9, -72], ef: [29, -70], eb: [14, -77], hf: [42, -75], hb: [33, -83],
      pf: [6, -44], pb: [-7, -44], kf: [18, -25], kb: [-15, -24], af: [21, -5], ab: [-22, -5], tf: [31, -2], tb: [-13, -2] },
    hit: { hd: [-8, -81], sf: [3, -68], sb: [-19, -68], ef: [14, -56], eb: [-27, -62], hf: [21, -65], hb: [-34, -72],
      pf: [1, -43], pb: [-10, -43], kf: [12, -25], kb: [-16, -24], af: [14, -5], ab: [-22, -5], tf: [23, -2], tb: [-14, -2] },
  };
  const CHAIR = { // seated on a hover chair
    hd: [2, -72], sf: [11, -59], sb: [-9, -60], ef: [20, -47], eb: [-4, -46], hf: [26, -54], hb: [9, -52],
    pf: [5, -37], pb: [-6, -37], kf: [22, -36], kb: [18, -36], af: [23, -19], ab: [19, -19], tf: [31, -18], tb: [27, -18],
  };

  // ---------- color tones ----------
  const toneCache = new Map();
  // hue-shifted ramps: shadows go cool (indigo), highlights go warm (cream), like hand-made 16-bit palettes
  const TONE = { '-3': 0.62, '-2': 0.44, '-1': 0.24, '1': 0.2, '2': 0.42, '3': 0.62 };
  function tone(c, t) {
    if (!c || !t) return c;
    t = Math.max(-3, Math.min(3, t));
    const k = c + t; let v = toneCache.get(k);
    if (!v) { v = t < 0 ? G.mix(G.shade(c, -TONE[t] * 0.55), '#1c1450', TONE[t] * 0.5) : G.mix(c, '#fff3d6', TONE[t]); toneCache.set(k, v); }
    return v;
  }
  // make costume colors punchier (lift dark values, boost saturation)
  function vivid(hex) {
    let [r, g, b] = G.hex2rgb(hex).map((v) => v / 255);
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let h = 0, sat = 0; const l = (mx + mn) / 2;
    if (mx !== mn) { const d = mx - mn; sat = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6; }
    const l2 = Math.min(0.97, 0.16 + l * 0.86), s2 = Math.min(1, sat * 1.25);
    const q = l2 < 0.5 ? l2 * (1 + s2) : l2 + s2 - l2 * s2, pp = 2 * l2 - q;
    const f = (t) => { t = (t + 1) % 1; return t < 1 / 6 ? pp + (q - pp) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? pp + (q - pp) * (2 / 3 - t) * 6 : pp; };
    return sat === 0 ? G.rgb2hex(l2 * 255, l2 * 255, l2 * 255) : G.rgb2hex(f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255);
  }
  const VIVID_KEYS = ['suit', 'chest', 'accent', 'arms', 'gloves', 'legs', 'boots', 'belt', 'cape', 'capeIn', 'coat', 'jacket', 'collar', 'shoulderPads', 'maskColor', 'maskColor2', 'hair', 'wingColor', 'tail', 'trim', 'emblemColor'];
  // Large clean shading clusters: the middle of a volume stays the base color, a lit rim on the top-left,
  // a shadow crescent on the bottom-right (instead of many thin bands).
  function lit(nx, ny, bias = 0) {
    const mag = Math.min(1, Math.hypot(nx, ny));
    const edge = mag < 0.3 ? 0 : mag > 0.85 ? 1 : (mag - 0.3) / 0.55;
    const v = -(nx * LIGHT[0] + ny * LIGHT[1]) * (0.35 + 0.65 * edge) + bias;
    return v > 0.78 ? 2 : v > 0.42 ? 1 : v < -0.62 ? -2 : v < -0.22 ? -1 : 0;
  }

  class Buf {
    constructor() { this.p = new Array(W * H).fill(null); this.g = new Int16Array(W * H).fill(-1); this.gid = 0; this.groups = {}; }
    // body-part groups: where a part overlaps one drawn earlier, the outline pass draws an inner contour
    grp(name) { if (!(name in this.groups)) this.groups[name] = Object.keys(this.groups).length; this.gid = this.groups[name]; }
    put(x, y, c) { x += OX; y += OY; if (c && x >= 0 && y >= 0 && x < W && y < H) { this.p[y * W + x] = c; this.g[y * W + x] = this.gid; } }
    set(x, y, c) { this.put(Math.round(x * Z), Math.round(y * Z), c); }
    rawGet(x, y) { return x >= 0 && y >= 0 && x < W && y < H ? this.p[y * W + x] : null; }
    // tapered capsule with volume shading (inputs in design units)
    cap(a, b, r0, r1, c, bias = 0, flat) {
      const ax = a[0] * Z, ay = a[1] * Z, bx = b[0] * Z, by = b[1] * Z; r0 *= Z; r1 *= Z;
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
      const Rm = Math.max(r0, r1);
      for (let y = Math.floor(Math.min(ay, by) - Rm - 1); y <= Math.ceil(Math.max(ay, by) + Rm + 1); y++)
        for (let x = Math.floor(Math.min(ax, bx) - Rm - 1); x <= Math.ceil(Math.max(ax, bx) + Rm + 1); x++) {
          const px = x + 0.5 - ax, py = y + 0.5 - ay;
          let t = (px * dx + py * dy) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
          const qx = px - dx * t, qy = py - dy * t, d = Math.hypot(qx, qy), r = r0 + (r1 - r0) * t;
          if (d > r) continue;
          this.put(x, y, flat ? c : tone(c, lit(qx / r, qy / r, bias)));
        }
    }
    ball(cx, cy, rx, ry, c, bias = 0, flat) {
      cx *= Z; cy *= Z; rx *= Z; ry *= Z;
      for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++)
        for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
          const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
          if (nx * nx + ny * ny > 1) continue;
          this.put(x, y, flat ? c : tone(c, lit(nx, ny, bias)));
        }
    }
    poly(pts, c, shade) {
      pts = pts.map((p) => [p[0] * Z, p[1] * Z]);
      let minY = Infinity, maxY = -Infinity;
      for (const p of pts) { minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); }
      for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
        const xs = [];
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i], b = pts[(i + 1) % pts.length];
          if ((a[1] <= y + 0.5 && b[1] > y + 0.5) || (b[1] <= y + 0.5 && a[1] > y + 0.5)) xs.push(a[0] + ((y + 0.5 - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
        }
        xs.sort((p, q) => p - q);
        for (let k = 0; k + 1 < xs.length; k += 2) {
          const x0 = Math.round(xs[k]), x1 = Math.round(xs[k + 1]) - 1;
          for (let x = x0; x <= x1; x++) this.put(x, y, shade ? tone(c, shade(x, y, x0, x1)) : c);
        }
      }
    }
    line(a, b, c, t = 1) {
      const ax = a[0] * Z, ay = a[1] * Z, bx = b[0] * Z, by = b[1] * Z;
      const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay), 1);
      for (let i = 0; i <= n; i++) {
        const x = ax + ((bx - ax) * i) / n, y = ay + ((by - ay) * i) / n;
        for (let j = 0; j < t; j++) for (let k = 0; k < t; k++) this.put(Math.round(x) - Math.floor(t / 2) + j, Math.round(y) - Math.floor(t / 2) + k, c);
      }
    }
  }
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
  // shading across a horizontal span (cylinder lit from the left)
  const spanShade = (bias = 0) => (x, y, x0, x1) => { const t = (x - x0) / Math.max(1, x1 - x0); return lit(t * 2 - 1, -0.2, bias); };

  // ---------- body ----------
  function drawHumanoid(b, L, pose, id) {
    const fem = FEM.has(id);
    const bulk = L.bulk || 0;
    const J = {};
    const src = L.chair ? CHAIR : BASE[pose];
    const sw = (fem ? 0.8 : 1) * (1 + bulk * 0.14); // shoulder width factor
    const lw = (fem ? 0.74 : 1) * (1 + bulk * 0.17);  // limb thickness factor
    for (const k in src) J[k] = src[k].slice();
    if (L.chair && pose !== 'idle0' && pose !== 'idle1') { const P = BASE[pose]; for (const k of ['ef', 'eb', 'hf', 'hb']) J[k] = [P[k][0] - 2, P[k][1] + 12]; J.hd = [P.hd[0] - 1, P.hd[1] + 13]; }
    if (L.chair && pose === 'idle1') for (const k of ['hd', 'sf', 'sb', 'ef', 'eb', 'hf', 'hb']) J[k][1] += 1;
    // widen shoulders / hips around the torso axis
    const mid = lerp(J.sf, J.sb, 0.5), hipMid = lerp(J.pf, J.pb, 0.5);
    J.sf = add(mid, [(J.sf[0] - mid[0]) * sw, (J.sf[1] - mid[1])]); J.sb = add(mid, [(J.sb[0] - mid[0]) * sw, (J.sb[1] - mid[1])]);
    const hw = fem ? 1.05 : 0.95 + bulk * 0.1;
    J.pf = add(hipMid, [(J.pf[0] - hipMid[0]) * hw, 0]); J.pb = add(hipMid, [(J.pb[0] - hipMid[0]) * hw, 0]);
    if (bulk >= 2) { for (const k of ['hd']) J[k][1] += 2; }

    const ex = L.extras || [];
    const skin = L.skin, suit = L.suit;
    const sleeve = L.bareArms ? skin : (L.arms || L.jacket || L.coat || suit);
    const glove = L.gloves || skin;
    const legC = L.legs || suit, bootC = L.boots || legC;
    const hair = L.hair || '#2a1a10';
    const R = { ua: [6.2 * lw, 5.0 * lw], fa: [5.6 * lw, 4.6 * lw], th: [8.2 * lw, 6.0 * lw], sh: [6.0 * lw, 4.6 * lw], hand: (fem ? 4.6 : 6.2) * (1 + bulk * 0.12), foot: 4.6 * lw };

    // ===== behind everything =====
    b.grp('back-fx');
    if (L.wings) {
      const wc = L.wingColor || '#f4f4fa', s = J.sb;
      const tip1 = add(s, [-30, -26]), tip2 = add(s, [-36, -4]), tip3 = add(s, [-24, 14]);
      b.poly([add(s, [2, 0]), tip1, add(s, [-26, -12]), tip2, add(s, [-30, 6]), tip3, add(s, [-6, 16])], wc, (x, y) => (y < s[1] - 14 ? 1 : x < s[0] - 22 ? -1 : 0));
      for (let k = 0; k < 6; k++) b.line(add(s, [-4 - k * 3, 2 + k * 2]), add(s, [-20 - k * 2, -10 + k * 5]), tone(wc, L.wings === 'metal' ? -2 : -1));
    }
    if (L.cape) {
      const s1 = add(J.sb, [-1, -1]), s2 = add(J.sf, [-4, -1]);
      const flow = pose === 'attack' ? -14 : pose === 'hit' ? 6 : 0;
      const bot = Math.min(-4, (L.chair ? -16 : -6));
      const pts = [s2, s1, add(s1, [-8 + flow * 0.4, 18]), [s1[0] - 16 + flow, bot - 6], [s1[0] - 10 + flow, bot], [s1[0] - 2 + flow * 0.5, bot - 3], [s2[0] - 2, bot + 1]];
      b.poly(pts, L.cape, (x, y, x0, x1) => { const t = (x - x0) / Math.max(1, x1 - x0); return t < 0.2 ? 1 : t > 0.7 ? -1 : 0; });
      if (L.capeIn) b.line(add(s1, [-2, 2]), [s1[0] - 14 + flow, bot - 5], L.capeIn, 2);
    }
    if (L.tail) { const t0 = J.pb; b.cap(t0, add(t0, [-12, 14]), 2.2, 1.8, L.tail); b.cap(add(t0, [-12, 14]), add(t0, [-22, 4]), 1.8, 1.4, L.tail); b.poly([add(t0, [-25, -1]), add(t0, [-19, 1]), add(t0, [-23, 7])], tone(L.tail, 1)); }
    if (ex.includes('tank')) b.cap(add(J.sb, [-4, 2]), add(J.sb, [-4, 16]), 3.4, 3.4, '#8a8a9a');
    const longHair = ['long', 'longFront', 'flame'].includes(L.hairStyle) && !['helm', 'dome', 'crown'].includes(L.mask);
    if (longHair) {
      const h = J.hd, len = L.hairStyle === 'flame' ? 34 : 22;
      b.poly([add(h, [-6, -6]), add(h, [2, -4]), add(h, [-1, 10]), add(h, [-7, len]), add(h, [-12, len - 6]), add(h, [-10, 2])], tone(hair, -1), spanShade());
      if (L.hairStyle === 'flame') for (let k = 0; k < 6; k++) b.poly([add(h, [-8 - k * 2, 2 + k * 5]), add(h, [-20 - k * 2, -4 + k * 5]), add(h, [-6 - k, 8 + k * 5])], k % 2 ? '#ffcf3a' : hair);
    }
    if (L.hairStyle === 'ponytail' && !L.mask) { b.cap(add(J.hd, [-5, -2]), add(J.hd, [-11, 14]), 2.6, 1.4, tone(hair, -1)); }
    if (L.coat) { // coat tails behind the legs
      const w0 = J.pb, w1 = J.pf;
      const fl = pose === 'attack' ? -8 : 0;
      b.poly([add(w0, [-2, -4]), add(w1, [1, -4]), add(w1, [3, 22]), [J.kb[0] - 8 + fl, J.kb[1] + 8], add(w0, [-8 + fl, 12])], tone(L.coat, -1), spanShade(-0.1));
    }

    // ===== back limbs (darker) =====
    const backArm = () => {
      b.grp('back-arm');
      b.cap(J.sb, J.eb, R.ua[0], R.ua[1], sleeve, -0.45);
      b.ball(J.sb[0], J.sb[1] + 1, R.ua[0] * 1.15, R.ua[0], sleeve, -0.5);
      b.cap(J.eb, J.hb, R.fa[0], R.fa[1], L.gauntlet ? glove : sleeve, -0.45);
      drawHand(b, J.eb, J.hb, R.hand, glove, pose === 'cast', -0.45);
    };
    const leg = (p, k, a, t, bias) => {
      if (L.chair) {
        b.cap(p, k, R.th[0], R.th[1], legC, bias); b.cap(k, a, R.sh[0], R.sh[1], legC, bias); b.cap(a, t, R.foot, R.foot * 0.9, bootC, bias);
        return;
      }
      b.cap(p, k, R.th[0], R.th[1], legC, bias);
      const th = lerp(p, k, 0.4); b.ball(th[0] + 1, th[1], R.th[0] * 0.95, R.th[0] * 1.15, legC, bias + 0.05);
      const bootTop = lerp(k, a, L.boots && L.boots !== legC ? 0.3 : 0.85);
      b.cap(k, bootTop, R.sh[0] * 1.05, R.sh[0], legC, bias);
      const calf = lerp(k, a, 0.32); b.ball(calf[0] - 1.5, calf[1], R.sh[0] * 1.1, R.sh[0] * 1.3, L.boots && L.boots !== legC ? bootC : legC, bias);
      b.cap(bootTop, a, R.sh[0] * 1.15, R.sh[1] * 1.15, bootC, bias);
      b.cap(a, t, R.foot * 1.1, R.foot * 0.85, bootC, bias);
      b.cap(add(a, [-2, 3]), add(t, [1, 1]), R.foot * 0.55, R.foot * 0.55, tone(bootC, -2), 0, true);
      if (L.armor || L.kneePads) b.ball(k[0] + 1, k[1], R.sh[0] + 0.6, R.sh[0], L.accent || tone(legC, 1), bias);
    };
    backArm();
    b.grp('chair');
    if (L.chair) drawChair(b, J);
    b.grp('back-leg');
    leg(J.pb, J.kb, J.ab, J.tb, -0.45);

    // ===== torso =====
    b.grp('torso');
    const sf = J.sf, sb = J.sb, pf = J.pf, pb = J.pb;
    const waistF = lerp(sf, pf, 0.72), waistB = lerp(sb, pb, 0.72);
    const taper = fem ? 4 : 5 - bulk * 1.5;
    const tPts = [add(sb, [-3, -3]), add(lerp(sb, sf, 0.5), [0, -4]), add(sf, [3, -3]), add(sf, [6, 4]), add(sf, [5, 12]), add(waistF, [-taper + 2, 0]), add(pf, [2, 2]), add(pb, [-2, 2]), add(waistB, [taper - 1, 0]), add(sb, [-6, 10])];
    b.poly(tPts, suit, spanShade(0.05));
    if (bulk >= 3) b.ball(lerp(waistF, waistB, 0.4)[0] + 3, waistF[1] + 2, 11, 9, suit, 0.1);
    // sculpted masses: pecs + abs (each with its own highlight, like hand-shaded 16-bit sprites)
    const pecF = add(lerp(sb, sf, 0.7), [0, 8]), pecB = add(lerp(sb, sf, 0.28), [0, 8]);
    if (fem) { b.ball(pecF[0], pecF[1], 5, 4.4, suit, 0.15); b.ball(pecB[0], pecB[1], 4, 3.8, suit, -0.2); }
    else if (!L.armor && bulk < 3) {
      b.ball(pecB[0], pecB[1], 7, 5.6, suit, -0.15); b.ball(pecF[0], pecF[1], 8.4, 6.2, suit, 0.1);
      const ab = lerp(lerp(sb, sf, 0.55), lerp(pb, pf, 0.55), 0.62);
      for (let r = 0; r < 3; r++) for (let k = 0; k < 2; k++) b.ball(ab[0] - 2.4 + k * 5, ab[1] - 4 + r * 4.6, 2.8, 2.3, suit, k ? -0.1 : 0.15);
    }
    // chest plate / panels
    const chestTop = lerp(sb, sf, 0.5);
    if (L.chest && L.chest !== suit) {
      b.poly([add(sb, [2, 1]), add(sf, [-1, 1]), add(lerp(sf, waistF, 0.45), [-1, 0]), add(lerp(chestTop, lerp(waistF, waistB, 0.5), 0.6), [0, 2]), add(lerp(sb, waistB, 0.45), [2, 0])], L.chest, spanShade(0.15));
    }
    if (L.accent && !L.jacket && !L.coat && L.accent !== suit) {
      b.poly([add(sf, [0, 3]), add(sf, [3, 3]), add(waistF, [1, 0]), add(waistF, [-2, 0])], tone(L.accent, -1));
      b.poly([add(sb, [-2, 3]), add(sb, [1, 3]), add(waistB, [1, 0]), add(waistB, [-2, 0])], tone(L.accent, -1));
    }

    if (L.armor) { const c = lerp(waistF, waistB, 0.5); for (let k = 0; k < 3; k++) b.line(add(c, [-5, -4 + k * 3]), add(c, [5, -4 + k * 3]), tone(suit, -2)); }
    if (L.trim) { const c0 = lerp(sb, sf, 0.55), c1 = lerp(pf, pb, 0.5); b.line(add(c0, [0, 9]), add(c1, [0, -3]), L.trim); }
    if (L.jacket || L.coat) {
      const jc = L.jacket || L.coat;
      b.poly([add(sf, [-4, -1]), add(sf, [2.5, -1]), add(sf, [2.5, 5]), add(waistF, [1, 0]), add(pf, [1.5, 2]), add(pf, [-2.5, 2]), add(waistF, [-4, 0])], jc, spanShade(0.1));
      b.poly([add(sb, [-1.5, -1]), add(sb, [4, -1]), add(waistB, [3, 0]), add(pb, [2, 2]), add(pb, [-1.5, 2]), add(waistB, [taper - 1, 0])], tone(jc, -1));
      b.poly([add(sf, [-4, -1]), add(sf, [-1, -1]), add(sf, [-4, 7])], tone(jc, 1)); // lapel
    }
    if (L.tie) { const c = lerp(sb, sf, 0.62); b.poly([add(c, [-1, 0]), add(c, [1, 0]), add(c, [1.5, 12]), add(c, [-0.5, 13])], L.tie); b.line(add(c, [-2, -1]), add(c, [2, -1]), '#ffffff'); }
    if (L.emblem) {
      const e = add(lerp(sb, sf, 0.6), [0, 6]), ec = L.emblemColor || L.accent || '#fff';
      if (L.emblem === 'chevron') { b.line(add(e, [-3, -1]), add(e, [0, 2]), ec, 2); b.line(add(e, [3, -1]), add(e, [0, 2]), ec, 2); }
      else if (L.emblem === 'hex') b.poly([add(e, [-3, 0]), add(e, [-1.5, -3]), add(e, [1.5, -3]), add(e, [3, 0]), add(e, [1.5, 3]), add(e, [-1.5, 3])], ec);
      else if (L.emblem === 'flame') b.poly([add(e, [0, -4]), add(e, [3, 1]), add(e, [0, 4]), add(e, [-2, 1])], ec);
      else if (L.emblem === 'bolt') b.poly([add(e, [1, -4]), add(e, [3, -4]), add(e, [1, 0]), add(e, [3, 0]), add(e, [-1, 5]), add(e, [0, 1]), add(e, [-2, 1])], ec);
      else if (L.emblem === 'core') { b.ball(e[0], e[1], 3, 3, ec); b.set(e[0] - 1, e[1] - 1, '#ffffff'); }
    }
    if (L.belt) {
      const y0 = pf[1] - 3;
      b.poly([add(pb, [-1.5, -3.5]), add(pf, [1.5, -3.5]), add(pf, [1.5, -0.5]), add(pb, [-1.5, -0.5])], L.belt, spanShade(0.1));
      if (L.buckle) b.ball(pf[0] - 2, y0 + 1, 2, 1.8, L.buckle, 0.2);
    }
    if (ex.includes('sash')) { b.line(add(pf, [0, -2]), add(pb, [-10, 12]), '#e02a3a', 2); }
    if (L.collar) b.cap(add(sb, [2, -2]), add(sf, [-1, -2]), 2.6, 2.6, L.collar, 0.1);
    if (L.fur) b.cap(add(sb, [0, -1]), add(sf, [0, -1]), 3.8, 3.8, L.collar || '#e8d8b0', 0.1);
    if (ex.includes('wingsuit')) b.poly([sf, J.ef, add(waistF, [1, 0])], tone(L.accent || suit, -1));

    // front leg
    b.grp('front-leg');
    leg(J.pf, J.kf, J.af, J.tf, 0);

    // ===== head =====
    b.grp('head');
    drawHead(b, L, J, pose, fem, ex, hair);

    // ===== front arm =====
    b.grp('front-upper-arm');
    b.cap(J.sf, J.ef, R.ua[0], R.ua[1], sleeve, 0.05);
    const bic = lerp(J.sf, J.ef, 0.55); b.ball(bic[0], bic[1], R.ua[0] * 1.02, R.ua[0] * 0.92, sleeve, 0.05);
    b.ball(J.sf[0], J.sf[1] + 1, R.ua[0] * 1.3, R.ua[0] * 1.12, sleeve, 0.1);
    if (L.shoulderPads) b.ball(J.sf[0], J.sf[1] - 0.5, R.ua[0] + 0.6, R.ua[0] - 0.8, L.shoulderPads, 0.1);
    b.grp('front-forearm');
    b.cap(J.ef, J.hf, R.fa[0], R.fa[1], L.bareArms && L.gloves && L.gloves !== skin ? L.gloves : sleeve, 0.05);
    const gl = lerp(J.ef, J.hf, 0.55);
    if (L.gloves && !L.bareArms) b.cap(gl, J.hf, R.fa[0] * 1.08, R.fa[1] * 1.1, glove, 0.05);
    b.grp('front-hand');
    drawHand(b, J.ef, J.hf, R.hand, glove, pose === 'cast', 0.1);
    b.grp('weapon');
    drawWeapon(b, L, J, pose);
  }

  // fist (with knuckle line) or open hand with splayed fingers for power poses
  function drawHand(b, e, hnd, r, c, open, bias) {
    let dx = hnd[0] - e[0], dy = hnd[1] - e[1]; const n = Math.hypot(dx, dy) || 1; dx /= n; dy /= n;
    const px = -dy, py = dx;
    if (open) {
      b.ball(hnd[0], hnd[1], r * 0.85, r * 0.8, c, bias);
      for (let k = -1.5; k <= 1.5; k++) {
        const base = [hnd[0] + dx * r * 0.5 + px * k * r * 0.38, hnd[1] + dy * r * 0.5 + py * k * r * 0.38];
        b.cap(base, [base[0] + dx * r * 0.95 + px * k * 0.6, base[1] + dy * r * 0.95 + py * k * 0.6], r * 0.24, r * 0.2, c, bias + 0.1);
      }
      b.cap([hnd[0] - px * r * 0.7, hnd[1] - py * r * 0.7], [hnd[0] - px * r * 0.9 + dx * r * 0.7, hnd[1] - py * r * 0.9 + dy * r * 0.7], r * 0.26, r * 0.22, c, bias);
      return;
    }
    b.ball(hnd[0], hnd[1], r, r * 0.92, c, bias);
    b.ball(hnd[0] - dx * r * 0.25 - px * r * 0.25, hnd[1] - dy * r * 0.25 - py * r * 0.25, r * 0.5, r * 0.42, c, bias + 0.55);
    const k0 = [hnd[0] + dx * r * 0.45 - px * r * 0.7, hnd[1] + dy * r * 0.45 - py * r * 0.7], k1 = [hnd[0] + dx * r * 0.45 + px * r * 0.7, hnd[1] + dy * r * 0.45 + py * r * 0.7];
    b.line(k0, k1, tone(c, -2));
  }

  function drawChair(b, J) {
    const c = [J.pb[0] + 4, J.pb[1] + 6];
    b.poly([add(c, [-12, -4]), add(c, [16, -4]), add(c, [14, 4]), add(c, [-10, 4])], '#c8ccd8', spanShade(0.1));
    b.poly([add(c, [-12, -26]), add(c, [-8, -26]), add(c, [-8, -4]), add(c, [-12, -4])], '#aab0c0', spanShade());
    b.poly([add(c, [-6, 4]), add(c, [12, 4]), add(c, [8, 12]), add(c, [-3, 12])], '#8a90a2', spanShade());
    b.ball(c[0] + 2, c[1] + 15, 8, 2.4, '#7ad8ff', 0, true); b.ball(c[0] + 2, c[1] + 15, 4, 1.2, '#e0faff', 0, true);
  }

  function drawHead(b, L, J, pose, fem, ex, hair) {
    const h = J.hd, skin = L.skin;
    const closed = pose === 'hit';
    const hr = 7.6, vr = 8.6;
    // neck
    b.cap(add(h, [-1, 5]), add(h, [-1.5, 11]), 3.2, 3.6, tone(skin, -1), 0, true);
    // head + jaw
    b.ball(h[0], h[1], hr, vr, skin, 0.1);
    b.poly([add(h, [-3, 2]), add(h, [6, 1]), add(h, [6.5, 4]), add(h, [3, 7.5]), add(h, [-2, 7])], skin, (x) => (x > h[0] + 4 ? -1 : 0));
    b.set(h[0] + 6, h[1] + 1, tone(skin, -1)); b.set(h[0] + 7, h[1] + 1, skin); // nose
    b.ball(h[0] - 2.5, h[1] + 1, 1.4, 2, tone(skin, -2), 0, true); // ear
    if (ex.includes('ears')) b.poly([add(h, [-3, 0]), add(h, [-7, -8]), add(h, [-1, -2])], tone(skin, -1));
    if (ex.includes('metal')) { b.line(add(h, [-1, -6]), add(h, [-1, 5]), tone(skin, -1)); }
    if (ex.includes('stubble')) for (let x = 0; x < 6; x += 2) b.set(h[0] + x, h[1] + 6, tone(skin, -2));
    const eye = add(h, [3, -1]);
    const drawEyes = () => {
      if (closed) { b.line(add(eye, [-1, 1]), add(eye, [2, 1]), '#1a1020'); return; }
      if (L.sclera) { b.line(eye, add(eye, [2, 0]), L.sclera, 2); if (L.eyeGlow) b.set(eye[0] + 2, eye[1], '#ffffff'); return; }
      const ec = L.eyes || '#2a2a3a';
      b.line(add(eye, [-1, -1]), add(eye, [2.5, -1]), '#1a1020');            // upper lid
      b.set(eye[0] - 1, eye[1], '#f4f4f4'); b.set(eye[0], eye[1], '#f4f4f4');
      b.set(eye[0] + 1, eye[1], ec); b.set(eye[0] + 1, eye[1] + 1, tone(ec, -1)); b.set(eye[0] + 2, eye[1], tone(ec, -1));
      b.set(eye[0] + 1, eye[1] - 0.2, L.eyeGlow ? G.shade(ec, 0.6) : tone(ec, 2));
      b.line(add(eye, [-2, -3]), add(eye, [2.5, fem ? -3.4 : -2.4]), tone(hair, -2), fem ? 1 : 2); // brow
      if (fem) { b.set(eye[0] + 3, eye[1] - 1, '#1a1020'); b.set(eye[0] - 2, eye[1] - 1, '#1a1020'); }
      b.line(add(h, [7, 0.5]), add(h, [6.2, 2.6]), tone(skin, -2));            // nose shadow
      b.line(add(h, [-1, 7.2]), add(h, [4, 8.2]), tone(skin, -2));             // jaw shadow
      b.set(h[0] + 1, h[1] + 3, tone(skin, 1)); b.set(h[0] + 2, h[1] + 3, tone(skin, 1)); // cheek light
    };
    const mouth = () => {
      b.line(add(h, [3, 4.5]), add(h, [5, 4.5]), tone(skin, -2));
      if (ex.includes('fangs')) b.set(h[0] + 4, h[1] + 5, '#ffffff');
      if (ex.includes('lips')) b.line(add(h, [3, 4.5]), add(h, [5, 4.5]), '#3a3a7a');
      if (fem) b.set(h[0] + 4, h[1] + 4.5, '#c85a6a');
    };
    // hair
    const hs = L.hairStyle;
    const helmet = ['helm', 'dome', 'crown'].includes(L.mask);
    if (!helmet && L.mask !== 'hood' && hs && hs !== 'bald') {
      if (hs === 'mohawk') b.poly([add(h, [-4, -5]), add(h, [-2, -12]), add(h, [4, -10]), add(h, [3, -5])], hair, spanShade());
      else {
        b.ball(h[0] - 0.8, h[1] - 4.6, hr + 1.2, vr - 3.6, hair, 0.1);
        b.poly([add(h, [-8, -3]), add(h, [-3, -4]), add(h, [-2.5, 3]), add(h, [-7, 4])], tone(hair, -1)); // back of head
        b.poly([add(h, [1, -6]), add(h, [7.5, -4]), add(h, [6, -1]), add(h, [3, -2])], hair, () => 0); // fringe
        if (hs === 'spiky' || hs === 'wild') {
          const n = hs === 'wild' ? 5 : 4;
          for (let k = 0; k < n; k++) { const bx = -5 + k * 3; b.poly([add(h, [bx, -7]), add(h, [bx - (hs === 'wild' ? 4 : 1.5), -13 - (k % 2) * 2]), add(h, [bx + 3, -8])], hair, () => (k % 2 ? 1 : 0)); }
          if (hs === 'wild') { b.poly([add(h, [-6, -3]), add(h, [-12, -1]), add(h, [-6, 1])], tone(hair, -1)); b.poly([add(h, [-6, 1]), add(h, [-11, 5]), add(h, [-5, 4])], tone(hair, -1)); }
        }
        if (hs === 'swept') b.poly([add(h, [-2, -8]), add(h, [8, -12]), add(h, [8, -5]), add(h, [1, -5])], hair, () => 1);
        if (hs === 'long' || hs === 'longFront' || hs === 'flame') b.poly([add(h, [-6, -2]), add(h, [-2, -2]), add(h, [-3, 9]), add(h, [-7, 9])], hair, spanShade());
        if (hs === 'longFront') b.poly([add(h, [1, -6]), add(h, [8, -3]), add(h, [7, 2]), add(h, [4, -2])], hair);
        if (hs === 'bob') b.poly([add(h, [-7, -3]), add(h, [-2, -3]), add(h, [-1, 6]), add(h, [-7, 6])], tone(hair, -1));
        if (hs === 'slick') b.poly([add(h, [-7, -3]), add(h, [-2, -3]), add(h, [-2, 5]), add(h, [-6, 5])], tone(hair, -1));
        b.line(add(h, [-4, -8.5]), add(h, [3, -9]), tone(hair, 2));
        for (let k = 0; k < 3; k++) b.line(add(h, [-5 + k * 3, -6]), add(h, [-6 + k * 3, -2]), tone(hair, -2));
      }
    }
    if (ex.includes('streak')) b.poly([add(h, [2, -7]), add(h, [5, -6]), add(h, [5, -1]), add(h, [3, -3])], '#f6f6fc');
    if (ex.includes('sideburns')) b.line(add(h, [-1, -1]), add(h, [-1, 4]), hair, 2);
    // headgear (original designs)
    const m = L.mask, mc = L.maskColor, mc2 = L.maskColor2 || tone(mc || '#444', -2);
    if (m === 'helm') {
      b.ball(h[0] - 0.5, h[1] - 1.5, hr + 1.2, vr + 0.4, mc, 0.1);
      b.poly([add(h, [2, -2]), add(h, [7, -2]), add(h, [7, 4]), add(h, [3, 7.5]), add(h, [1, 6])], skin, (x) => (x > h[0] + 5 ? -1 : 0));
      b.poly([add(h, [1, -4]), add(h, [9, -4]), add(h, [8, -2]), add(h, [1, -2])], mc2);
      b.line(add(h, [-5, -6]), add(h, [-5, 5]), mc2);
      b.line(add(h, [-3, -8]), add(h, [3, -8]), tone(mc, 2));
    } else if (m === 'dome') {
      b.ball(h[0] - 0.5, h[1] - 0.5, hr + 2.4, vr + 1.8, mc, 0.1);
      b.poly([add(h, [2, -2]), add(h, [8, -2]), add(h, [8, 5]), add(h, [2, 5])], skin);
      b.line(add(h, [-1, -9]), add(h, [-1, 7]), mc2, 2);
      b.line(add(h, [-8, -3]), add(h, [8, -3]), mc2);
    } else if (m === 'crown') {
      b.ball(h[0] - 0.5, h[1] - 2.5, hr + 1.2, vr - 1, mc, 0.15);
      b.poly([add(h, [-4, -4]), add(h, [-14, -12]), add(h, [-9, -2])], mc2);
      b.poly([add(h, [-2, -7]), add(h, [-7, -16]), add(h, [1, -8])], mc);
      b.line(add(h, [-5, -2]), add(h, [-5, 6]), mc2, 2);
      b.set(h[0], h[1] - 7, L.trim || '#ffcf5a');
    } else if (m === 'hood') {
      b.ball(h[0] - 1.5, h[1] - 1, hr + 1.4, vr + 0.8, mc, 0.1);
      b.poly([add(h, [1, -4]), add(h, [7.5, -3]), add(h, [7, 4]), add(h, [3, 7.5]), add(h, [0, 6])], skin, (x) => (x > h[0] + 5 ? -1 : 0));
      if (hs && hs !== 'bald') b.poly([add(h, [1, -5]), add(h, [7, -4]), add(h, [5, -2]), add(h, [1, -3])], hair);
    }
    drawEyes(); mouth();
    if (m === 'goggles') {
      b.line(add(h, [-6, -2]), add(h, [1, -1]), mc2, 2);
      b.poly([add(eye, [-2, -2]), add(eye, [5, -2]), add(eye, [5, 2]), add(eye, [-2, 2])], mc2);
      b.poly([add(eye, [-1, -1]), add(eye, [4.5, -1]), add(eye, [4.5, 1.5]), add(eye, [-1, 1.5])], mc, (x, y) => (y < eye[1] ? 2 : 0));
    } else if (m === 'mask') {
      b.poly([add(eye, [-3, -2]), add(eye, [5, -2]), add(eye, [5, 2]), add(eye, [-3, 2])], mc);
      b.set(eye[0] + 1, eye[1], '#f0f0f0'); b.set(eye[0] + 2, eye[1], '#f0f0f0');
    }
    if (ex.includes('tiara')) { b.line(add(h, [-3, -5]), add(h, [6, -4]), '#d8e4f4'); b.set(h[0] + 3, h[1] - 5, '#9ae0ff'); }
    if (ex.includes('gem')) b.poly([add(h, [3, -7]), add(h, [4.5, -5.5]), add(h, [3, -4]), add(h, [1.5, -5.5])], '#ff2a3a');
    if (ex.includes('shades')) b.line(add(h, [-3, -7]), add(h, [5, -6]), '#ff5aa0', 2);
    if (ex.includes('glasses') && !closed) { b.line(add(eye, [-1, -1]), add(eye, [3, -1]), '#1a1a1a'); b.line(add(eye, [-1, 1]), add(eye, [3, 1]), '#1a1a1a'); }
    if (ex.includes('tattoo')) b.line(add(eye, [3, -3]), add(eye, [3, 0]), '#d42a1e');
    if (ex.includes('freckles')) { b.set(h[0] + 3, h[1] + 2, tone(skin, -2)); b.set(h[0] + 5, h[1] + 2, tone(skin, -2)); }
  }

  function drawWeapon(b, L, J, pose) {
    const w = L.weapon; if (!w) return;
    const hf = J.hf;
    let dx = hf[0] - J.ef[0], dy = hf[1] - J.ef[1];
    const n = Math.hypot(dx, dy) || 1; dx /= n; dy /= n;
    const px = -dy, py = dx;
    if (w === 'claws' || w === 'talons') {
      const len = w === 'claws' ? 13 : 6;
      for (let k = -1; k <= 1; k++) {
        const s = [hf[0] + dx * 2 + px * k * 1.6, hf[1] + dy * 2 + py * k * 1.6];
        b.line(s, [s[0] + dx * len, s[1] + dy * len], k === 0 ? '#f4f8ff' : '#aab8cc');
      }
    } else if (w === 'psiblade') {
      const s = [hf[0] + dx * 2, hf[1] + dy * 2];
      b.cap(s, [s[0] + dx * 18, s[1] + dy * 18], 2, 0.8, '#ff5ad5', 0, true); b.line(s, [s[0] + dx * 16, s[1] + dy * 16], '#ffe0f8');
    } else if (w === 'staff') {
      b.cap([hf[0] - dx * 18 + px * 0, hf[1] - dy * 18], [hf[0] + dx * 22, hf[1] + dy * 22], 1.2, 1.2, '#7a7a8a', 0, true);
      if (pose === 'idle0' || pose === 'idle1' || pose === 'hit') { b.cap([hf[0], hf[1] - 26], [hf[0], hf[1] + 22], 1.2, 1.2, '#7a7a8a', 0, true); }
    } else if (w === 'gun' || w === 'flamer') {
      b.cap([hf[0] - dx * 3, hf[1] - dy * 3], [hf[0] + dx * 14, hf[1] + dy * 14], 2, 1.6, '#3a3a46');
      b.cap([hf[0], hf[1]], [hf[0] + px * 4, hf[1] + py * 4], 1.4, 1.4, '#2a2a34');
      if (w === 'flamer') b.ball(hf[0] + dx * 15, hf[1] + dy * 15, 1.8, 1.8, '#ff8a1c', 0, true);
    }
  }

  function drawRobot(b, L, pose) {
    const P = BASE[pose], bodyC = L.suit, acc = L.accent, glow = L.chest || L.eyes, eye = L.eyes;
    if (L.small) {
      const up = pose === 'idle1' ? 2 : 0, cy = -46 + up;
      b.poly([[-22, cy - 4], [-12, cy - 11], [-12, cy + 4]], tone(bodyC, -1)); b.poly([[22, cy - 4], [12, cy - 11], [12, cy + 4]], tone(bodyC, -1));
      b.ball(0, cy, 15, 13, bodyC, 0.1);
      b.ball(6, cy - 1, 6.5, 6.5, '#14161c', 0, true);
      b.ball(7, cy - 1, 3.5, 3.5, pose === 'hit' ? '#5a1a1a' : eye, 0.3); b.set(6, cy - 3, '#ffffff');
      b.line([-9, cy + 9], [9, cy + 9], acc, 2);
      b.ball(0, cy + 17, 5, 2, '#7ad8ff', 0, true); b.ball(0, cy + 21, 2.5, 3, '#c8f4ff', 0, true);
      return;
    }
    const k = 0.95; // big frame
    const J = {}; for (const key in P) J[key] = [P[key][0] * k, P[key][1] * k];
    J.hd[1] += 4; J.sf[0] += 3; J.sb[0] -= 3;
    const capR = (a, c, r0, r1, col, bias) => b.cap(J[a], J[c], r0, r1, col, bias);
    capR('sb', 'eb', 7, 6, tone(bodyC, -1), -0.4); capR('eb', 'hb', 6, 6, tone(bodyC, -1), -0.4); b.ball(J.hb[0], J.hb[1], 6, 6, tone(acc, -1));
    capR('pb', 'kb', 8, 7, tone(bodyC, -1), -0.4); capR('kb', 'ab', 7, 6.5, tone(bodyC, -1), -0.4); b.cap(J.ab, J.tb, 5, 4, tone(acc, -1));
    b.poly([add(J.sb, [-4, -4]), add(J.sf, [5, -4]), add(J.sf, [4, 10]), add(J.pf, [3, 0]), add(J.pb, [-3, 0]), add(J.sb, [-5, 10])], bodyC, spanShade(0.05));
    const c = lerp(J.sf, J.sb, 0.5);
    b.poly([add(c, [-9, 3]), add(c, [11, 3]), add(c, [8, 18]), add(c, [-7, 18])], acc, spanShade(0.1));
    b.ball(c[0] + 1, c[1] + 10, 4.5, 4.5, glow, 0.4); b.set(c[0], c[1] + 8, '#ffffff');
    capR('pf', 'kf', 8, 7, bodyC, 0); capR('kf', 'af', 7, 6.5, bodyC, 0); b.cap(J.af, J.tf, 5, 4, acc);
    const h = J.hd;
    b.poly([add(h, [-10, -10]), add(h, [8, -10]), add(h, [11, 2]), add(h, [8, 10]), add(h, [-9, 10])], bodyC, spanShade(0.1));
    b.poly([add(h, [1, -6]), add(h, [12, -6]), add(h, [12, 8]), add(h, [2, 8])], acc, spanShade(0.2));
    if (pose === 'hit') b.line(add(h, [3, -1]), add(h, [11, -1]), '#5a1a1a');
    else { b.line(add(h, [3, -2]), add(h, [11, -2]), eye, 2); b.set(h[0] + 4, h[1] - 3, '#ffffff'); }
    for (let i = 0; i < 4; i++) b.line(add(h, [4 + i * 2, 3]), add(h, [4 + i * 2, 6]), tone(acc, -2));
    b.line(add(h, [-6, -14]), add(h, [-6, -10]), glow, 2);
    capR('sf', 'ef', 7, 6, bodyC, 0); capR('ef', 'hf', 6, 6, bodyC, 0); b.ball(J.hf[0], J.hf[1], 6.5, 6.5, acc, 0.2);
    b.ball(J.sf[0], J.sf[1], 7, 6, acc, 0.2);
  }

  function outline(b) {
    const out = b.p.slice();
    const at = (x, y) => (x >= 0 && y >= 0 && x < W && y < H ? y * W + x : -1);
    // inner contours: a pixel of a front part touching a part drawn behind it gets darkened
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, c = b.p[i];
      if (!c) continue;
      const g = b.g[i];
      let edge = false;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const j = at(x + dx, y + dy);
        if (j >= 0 && b.p[j] && b.g[j] >= 0 && b.g[j] < g) { edge = true; break; }
      }
      if (edge) out[i] = G.mix(G.shade(c, -0.5), '#1a1048', 0.35);
    }
    // outer outline: softer on the lit (top / left) side
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (b.p[i]) continue;
      const r = b.rawGet(x + 1, y), d = b.rawGet(x, y + 1), l = b.rawGet(x - 1, y), u = b.rawGet(x, y - 1);
      const n = r || d || l || u;
      if (!n) continue;
      const litSide = (r || d) && !(l || u);
      out[i] = litSide ? G.mix(G.shade(n, -0.5), '#20164a', 0.45) : G.mix(G.shade(n, -0.74), '#140c3c', 0.55);
    }
    b.p = out;
    return b;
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
  // sprite geometry for the battle view: anchor at the feet, reference points in sprite pixels
  const dz = (x, y) => [OX + Math.round(x * Z), OY + Math.round(y * Z)];
  G.SPRITE = { W, H, AX: OX, AY: OY, crop: [...dz(-49, -104), Math.round(100 * Z), Math.round(106 * Z)], center: dz(4, -50), head: dz(8, -86), hand: dz(29, -67), top: dz(4, -100) };
  const lookCache = new Map();
  G.lookFor = (id, awakened) => {
    const key = id + (awakened ? '+' : '');
    if (lookCache.has(key)) return lookCache.get(key);
    const d = G.LOOKS[id] || { look: {} };
    const L = Object.assign({}, d.look, awakened && d.awake ? d.awake : {});
    for (const k of VIVID_KEYS) if (typeof L[k] === 'string') L[k] = vivid(L[k]);
    lookCache.set(key, L);
    return L;
  };
  G.sprite = (heroId, awakened, pose = 'idle0') => {
    const key = heroId + (awakened ? '+' : '') + ':' + pose;
    let c = cache.get(key);
    if (c) return c;
    const L = G.lookFor(heroId, awakened);
    const b = new Buf();
    if (L.robot) drawRobot(b, L, pose); else drawHumanoid(b, L, pose, heroId);
    c = toCanvas(outline(b));
    cache.set(key, c);
    return c;
  };
  G.spriteAura = (heroId, awakened) => G.lookFor(heroId, awakened).aura || null;
  // Portraits: full body (cards) or head-and-shoulders crop (badges, turn order)
  G.portraitURL = (() => {
    const urls = new Map();
    return (heroId, awakened, crop) => {
      const k = heroId + (awakened ? '+' : '') + (crop ? ':c' : '');
      if (!urls.has(k)) {
        const src = G.sprite(heroId, awakened, 'idle0');
        const c = document.createElement('canvas');
        const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false;
        const robot = G.lookFor(heroId, awakened).robot;
        if (crop) { c.width = c.height = 120; const L = G.lookFor(heroId, awakened); const s = Math.round((robot ? (L.small ? 42 : 58) : 34) * Z); const cy = robot ? (L.small ? -68 : -108) : -103; ctx.drawImage(src, OX + Math.round(5 * Z) - s / 2, OY + Math.round(cy * Z), s, s, 0, 0, 120, 120); }
        else { c.width = 180; c.height = 180; const [sx, sy, sw, sh] = G.SPRITE.crop; ctx.drawImage(src, sx, sy, sw, sh, 0, 0, 180, Math.round(180 * sh / sw)); }
        urls.set(k, c.toDataURL());
      }
      return urls.get(k);
    };
  })();
})();
