/* Writes any word in blades of metal.

   A blade is a line whose thickness changes: [x, y, half width, x, y, half width, ...]
   in poster units. Letters are skeletons from alphabet.js, stretched over the sheet;
   every open end grows into a needle, strokes throw thorns, and mirrored flourishes
   hold the word. The same word, form and seed always give the same drawing. */
const Hand = (() => {
  const { PI, sin, cos, hypot, atan2, min, max, abs, sqrt, round, floor, pow } = Math;
  const mix = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => min(b, max(a, v)), ease = t => t * t * (3 - 2 * t);
  const LEFT = 87, RIGHT = 1431, TOP = 79, FOOT = 1769, MID = 759;

  function dice(text) {
    let h = 1779033703;
    for (const c of text) h = Math.imul(h ^ c.codePointAt(0), 3432918353), h = h << 13 | h >>> 19;
    const next = () => { h = h + 0x6D2B79F5 | 0; let t = Math.imul(h ^ h >>> 15, 1 | h); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    next.any = (a, b) => a + next() * (b - a);
    next.sign = () => next() < .5 ? -1 : 1;
    return next;
  }

  /* ---- lines */
  // a smooth line through a few points, as short steps
  function curve(p) {
    if (p.length === 2) p = [p[0], [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2], p[1]];
    const n = p.length, out = [p[0]];
    const at = i => i < 0 ? [2 * p[0][0] - p[1][0], 2 * p[0][1] - p[1][1]] : i >= n ? [2 * p[n - 1][0] - p[n - 2][0], 2 * p[n - 1][1] - p[n - 2][1]] : p[i];
    const k = (u, v) => sqrt(hypot(v[0] - u[0], v[1] - u[1])) || 1e-3;         // centripetal: no loops, no overshoot
    for (let i = 0; i < n - 1; i++) {
      const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
      const t1 = k(a, b), t2 = t1 + k(b, c), t3 = t2 + k(c, d), steps = max(3, round(hypot(c[0] - b[0], c[1] - b[1]) / 9));
      for (let j = 1; j <= steps; j++) {
        const t = mix(t1, t2, j / steps), q = [0, 0];
        for (let m = 0; m < 2; m++) {
          const A = mix(a[m], b[m], t / t1), B = mix(b[m], c[m], (t - t1) / (t2 - t1)), C = mix(c[m], d[m], (t - t2) / (t3 - t2));
          q[m] = mix(mix(A, B, t / t2), mix(B, C, (t - t1) / (t3 - t1)), (t - t1) / (t2 - t1));
        }
        out.push(q);
      }
    }
    return out;
  }
  // a free line from (x, y) towards angle a. It turns by `turn` on the way, mostly late when bend > 1
  function run(x, y, a, len, turn, bend = 1) {
    const n = max(5, round(len / 9)), out = [[x, y]], s = len / n;
    for (let i = 1; i <= n; i++) {
      const g = a + turn * pow((i - .5) / n, bend);
      x += cos(g) * s; y += sin(g) * s; out.push([x, y]);
    }
    return out;
  }
  const heading = (p, i) => { const a = p[max(0, i - 1)], b = p[min(p.length - 1, i + 1)]; return atan2(b[1] - a[1], b[0] - a[0]); };
  function lengths(p) { const s = [0]; for (let i = 1; i < p.length; i++) s.push(s[i - 1] + hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return s; }

  // drops the points that say nothing, so that the metal is quicker to build
  function trim(p) {
    const out = [p[0]];
    let turned = 0, gone = 0, last = p[0];
    for (let i = 1; i < p.length - 1; i++) {
      const a = heading(p, i) - heading(p, i - 1);
      turned += abs(atan2(sin(a), cos(a))); gone = hypot(p[i][0] - last[0], p[i][1] - last[1]);
      if (turned > .12 || gone > 46 || abs(p[i][2] - last[2]) > max(1.2, .1 * last[2])) { out.push(p[i]); last = p[i]; turned = 0; }
    }
    out.push(p[p.length - 1]);
    return out;
  }

  /* ---- a drawing in progress */
  function sheet(seed) {
    const r = dice(seed), pieces = [], tips = [], knots = [];
    const blade = (p, width, fill) => {                                       // width(t, i): half width along the line
      const s = lengths(p), L = s[s.length - 1] || 1;
      const q = trim(p.map((v, i) => [v[0], v[1], max(0, width(s[i] / L, i, s[i]))]));
      pieces.push({ line: Float32Array.from(q.flat()), fill });
      return q;
    };
    // a thorn that leaves a line sideways and runs out to nothing
    const thorn = (x, y, a, len, r0, turn, bend = 1.2, fill) => {
      const p = run(x, y, a, len, turn, bend);
      blade(p, t => r0 * pow(1 - t, 1.15) * (1 - .25 * sin(PI * t)), fill);
      knots.push([x, y]);
      return p[p.length - 1];
    };
    return { r, pieces, tips, knots, blade, thorn };
  }

  const count = w => [...w].length;
  // a text as one, two or three rows
  function lines(word) {
    const w = word.split(' ').filter(Boolean);
    const join = k => w.splice(k, 2, w[k] + ' ' + w[k + 1]);
    for (let k = 0; k < w.length; k++) {                                       // a single sign leans on its neighbour: ROCK / & ROLL
      if (count(w[k]) > 1 || w.length < 2) continue;
      const a = k ? count(w[k - 1]) : 99, b = k < w.length - 1 ? count(w[k + 1]) : 99;
      if (min(a, b) > 7) continue;
      join(b <= a ? k : k - 1); k = -1;
    }
    while (w.length > 3) {                                                     // the two shortest neighbours share a row
      let k = 0;
      for (let i = 1; i < w.length - 1; i++) if (count(w[i] + w[i + 1]) < count(w[k] + w[k + 1])) k = i;
      join(k);
    }
    for (let k = 0; k < w.length && w.length < 3; k++) if (count(w[k]) > 9 && !w[k].includes(' ')) { const c = [...w[k]], m = Math.ceil(c.length / 2); w.splice(k, 1, c.slice(0, m).join(''), c.slice(m).join('')); }
    return w;
  }

  // letters are pulled as tall as the row; an ornament keeps its shape: height against width
  const SHAPE = { '★': 1.25, '♥': 1.35, '☾': 1.7, '⋈': 1.15, '◉': 1.0, '†': 2.6 };
  // reads the skeletons and lays them out in a box: a list of strokes in poster units
  function letters(row, x0, x1, y0, y1, gap, most) {
    const cs = [...row].map(c => ALPHABET[c] || [40]);
    const wide = cs.reduce((n, c) => n + c[0], 0) + gap * (cs.length - 1);
    const sx = min((x1 - x0) / wide, most);
    let x = (x0 + x1) / 2 - wide * sx / 2;
    return cs.map(([w, ...strokes], i) => {
      const tall = min(y1 - y0, (SHAPE[row[i]] || 1e3) * w * sx), top = (y0 + y1 - tall) / 2, sy = tall / 100;
      const g = { x0: x, x1: x + w * sx, y0: top, y1: top + tall, sx, sy, i, n: cs.length, strokes: [], beads: [] };
      for (const s of strokes) {
        const v = s.split(' ');
        if (v[0] === 'b') { const [px, py, k] = v[1].split(',').map(Number); g.beads.push([x + px * sx, top + py * sy, k]); continue; }
        g.strokes.push({ weight: v[0], from: v[1], to: v[v.length - 1], p: v.slice(2, -1).map(q => { const [px, py] = q.split(',').map(Number); return [x + px * sx, top + py * sy]; }) });
      }
      x += (w + gap) * sx;
      return g;
    });
  }

  // the same, in several turns: each leg is [length, turn, bend]
  function legs(x, y, a, ...parts) {
    let out = [[x, y]];
    for (const [len, turn, bend = 1] of parts) {
      const q = run(...out[out.length - 1], a, len, turn, bend);
      a += turn; out = out.concat(q.slice(1));
    }
    return out;
  }
  const other = p => p.map(([x, y]) => [2 * MID - x, y]);                       // the mirror image
  const leaf = (peak, sharp = 1) => t => pow(sin(PI * pow(t, Math.log(.5) / Math.log(peak))), sharp);

  /* One stroke of a letter. o: half width, how far ends may grow up and down, thorns */
  function stroke(d, g, s, o) {
    const { r, blade, thorn } = d, pitch = min(g.x1 - g.x0, 280), mid = (g.y0 + g.y1) / 2, out = clamp(((g.x0 + g.x1) / 2 - MID) / 500, -1, 1);
    const w = o.half * { m: 1, t: o.thin, h: o.hair }[s.weight];
    let p = curve(s.p), grown = [0, 0];
    if (o.bow) {                                                               // straight strokes swing out into crescents
      const a = p[0], b = p[p.length - 1], l = hypot(b[0] - a[0], b[1] - a[1]) || 1, k = o.bow * pitch * ((a[0] + b[0]) / 2 < (g.x0 + g.x1) / 2 ? -1 : 1) * abs(b[1] - a[1]) / l;
      p = p.map((q, i) => [q[0] + k * sin(PI * i / (p.length - 1)), q[1]]);
    }
    const end = (from) => {
      const q = from ? p : p.slice().reverse(), m = q.length - 1, [x, y] = q[m], h = atan2(y - q[max(0, m - 3)][1], x - q[max(0, m - 3)][0]);
      if (abs(sin(h)) > .6) {                                                  // up or down: a needle
        const up = sin(h) < 0, free = up ? o.up : o.down, len = free * r.any(.35, 1);
        const want = (up ? -PI / 2 : PI / 2) + (up ? 1 : -1) * (out * .22 + r.any(-.05, .05));
        return run(x, y, h, len, o.turn * atan2(sin(want - h), cos(want - h)), .8);
      }
      const lift = y < mid ? -1 : 1, way = cos(h) > 0 ? 1 : -1;                 // sideways: a hook
      return run(x, y, h, pitch * r.any(.8, 1.2) * o.hook, way * lift * r.any(.7, 1.3), 1.3);
    };
    if (s.from === 'o') { const q = end(0).slice(1); grown[0] = q.length; p = q.reverse().concat(p); }
    if (s.to === 'o') { const q = end(1).slice(1); grown[1] = q.length; p = p.concat(q); }
    for (const [open, q] of [[s.from === 'o', p[0]], [s.to === 'o', p[p.length - 1]]]) if (!open) d.knots.push(q); else if (q[1] > g.y1) d.tips.push(q);
    const S = lengths(p), L = S[S.length - 1], h0 = S[grown[0]], h1 = L - S[S.length - 1 - grown[1]], wave = r.any(0, 6.3);
    blade(p, (t, i, at) => {
      const nib = mix(o.flat, 1, pow(abs(sin(heading(p, i) - o.pen)), 1.3));
      const a = s.from === 'o' ? pow(ease(clamp(at / (h0 + o.taper * L), 0, 1)), .8) : mix(o.join, 1, ease(clamp(at / (.3 * L), 0, 1)));
      const b = s.to === 'o' ? pow(ease(clamp((L - at) / (h1 + o.taper * L), 0, 1)), .8) : mix(o.join, 1, ease(clamp((L - at) / (.3 * L), 0, 1)));
      return w * nib * a * b * (1 + o.wave * sin(wave + t * 7));
    }, o.fill);
    if (s.weight !== 'm' || L < (g.y1 - g.y0) * .45) return;
    if (o.twin && pitch > 130 && r() < o.twin) {                                              // a thin blade runs along beside it
      const j = round(r.any(.16, .30) * (p.length - 1)), k = round(r.any(.58, .78) * (p.length - 1)), side = r.sign(), off = w * .8 + 15;
      blade(p.slice(j, k).map((q, i) => { const a = heading(p, i + j), f = off * ease(min(1, i / (k - j) * 3.2)) * side; return [q[0] - sin(a) * f, q[1] + cos(a) * f]; }), fang(w * .5, .8), o.fill);
    }
    for (let i = 0, n = floor(o.thorns + r()); i < n; i++) {
      const at = r.any(.2, .8), j = round(at * (p.length - 1)), side = r.sign();
      thorn(p[j][0], p[j][1], heading(p, j) + (at < .5 ? PI : 0) + side * .12, pitch * r.any(.5, 1) * o.thorn, w * .8, side * r.any(.6, 1.2), 1.1, o.fill);
    }
  }

  // stacks the lines of a text between y0 and y1 and writes them
  function text(d, word, y0, y1, o, x0 = LEFT, x1 = RIGHT) {
    const rows = lines(word), n = rows.length, room = n > 1 ? o.room * (y1 - y0) : 0, tall = (y1 - y0 - room * (n - 1)) / n;
    return rows.map((row, k) => {
      const a = y0 + k * (tall + room), b = a + tall, gs = letters(row, x0 + 70, x1 - 70, a, b, o.gap, tall / 62);
      for (const g of gs) {
        const packed = (g.x1 - g.x0) / g.sx / max(1, g.strokes.filter(s => s.weight === 'm').length);
        const q = { ...o, half: clamp(min(o.weight * g.sx * 85 * clamp(packed / 42, .66, 1), (o.fat + o.more * (n - 1)) * tall), min(o.least, .055 * tall), o.most), up: k ? room * .95 : o.up, down: k < n - 1 ? room * .95 : o.down };
        for (const s of g.strokes) stroke(d, g, s, q);
        for (const [x, y, k2] of g.beads) d.pieces.push({ line: Float32Array.of(x, y - q.half * .5, q.half * k2, x, y, q.half * k2), fill: 8 });
      }
      return gs;
    });
  }

  // a line and its mirror image
  const pair = (d, p, width, fill) => { d.blade(p, width, fill); d.blade(other(p), width, fill); return p; };
  const fang = (r, sharp = 1) => t => r * pow(1 - t, sharp);
  const claw = (r, peak = .3) => t => r * pow(leaf(peak)(t), .85);
  // thorns along a line, in mirrored pairs
  function barbs(d, p, list, fill = 14) {
    for (const [at, side, len, r, turn = .95] of list) { const j = round(at * (p.length - 1)); d.knots.push(p[j], other([p[j]])[0]); pair(d, run(...p[j], heading(p, j) + side * .14, len, side * turn, 1.15), fang(r, 1.1), fill); }
  }
  // a star of thin arms
  function star(d, x, y, size, arms, tilt, r, fill) {
    for (let i = 0; i < arms; i++) d.blade(run(x, y, tilt + i * 2 * PI / arms, size * (i % 2 && arms > 5 ? .5 : 1), 0), fang(r, 1.1), fill);
  }

  // what stands over a word, or over the head of a sigil
  function crown(d, y, k, kind) {
    const { r, blade } = d, v = (a, b) => r.any(a, b) * k;
    if (kind === 0) {                                                          // horns that close over the middle
      const p = pair(d, legs(MID, y, -r.any(.85, 1.1), [v(200, 260), r.any(.4, .65)], [v(260, 320), -r.any(1.2, 1.45)], [v(140, 190), -1.3, 1.2]), claw(24 * k, .28), 20);
      barbs(d, p, [[.35, 1, v(130, 190), 14 * k, 1.1], [.58, 1, v(90, 140), 11 * k, 1.1]]);
    } else if (kind === 1) {                                                   // a lyre: in, then out
      const p = pair(d, legs(MID, y, -r.any(.3, .5), [v(150, 200), -.5], [v(220, 270), -r.any(1.2, 1.5)], [v(210, 260), r.any(1.7, 2.1), 1.1]), claw(23 * k, .32), 20);
      barbs(d, p, [[.30, 1, v(120, 170), 13 * k, 1], [.72, -1, v(70, 100), 9 * k, 1]]);
      pair(d, legs(MID, y - 30 * k, -1.25, [v(130, 160), .5], [v(100, 130), -1.5]), claw(13 * k, .3), 16);
    } else if (kind === 2) {                                                   // a fan of fangs
      for (let i = 0; i < 4; i++) pair(d, legs(MID, y + i * 8, -1.32 + i * .34, [v(300, 330) - i * 26 * k, i % 2 ? .22 : -.12], [v(110, 150), (i % 2 ? 1 : -1) * r.any(.5, .9), 1.2]), fang((19 - i * 2) * k, .85), 18);
    } else {                                                                   // a crescent moon
      const R = v(170, 200), cy = y - R * 1.12, p = [];
      for (let i = 0; i <= 26; i++) { const a = PI / 2 - i / 26 * 2.72; p.push([MID + cos(a) * R, cy + sin(a) * R]); }
      pair(d, p, t => 26 * k * pow(cos(t * PI / 2), .8), 20);
      barbs(d, p, [[.22, -1, v(110, 150), 13 * k, 1], [.48, -1, v(90, 120), 11 * k, 1]]);
      star(d, MID, cy, 78 * k, 4, PI / 2, 12 * k, 16);
    }
  }
  // what hangs under it
  function tail(d, y, k, kind) {
    const { r, blade } = d, v = (a, b) => r.any(a, b) * k;
    if (kind === 0) {                                                          // an anchor
      const p = pair(d, legs(MID, y, r.any(-.05, .2), [v(200, 250), .35], [v(230, 270), r.any(1.2, 1.4)], [v(140, 180), .95]), claw(23 * k, .27), 18);
      barbs(d, p, [[.32, -1, v(120, 150), 13 * k, .9], [.56, -1, v(80, 110), 10 * k, .9]]);
      if (r() < .6) pair(d, legs(MID, y + 95 * k, .45, [v(110, 140), .3], [v(130, 160), 1.1]), claw(16 * k, .3), 16);
    } else if (kind === 1) {                                                   // a tail that parts and curls up
      const p = pair(d, legs(MID, y, r.any(.9, 1.1), [v(190, 230), .35], [v(240, 290), -r.any(1.7, 2.1), 1.1]), claw(22 * k, .3), 20);
      barbs(d, p, [[.34, 1, v(130, 170), 13 * k, .9], [.62, 1, v(80, 110), 10 * k, .8]]);
      pair(d, legs(MID, y + 20 * k, .05, [v(130, 170), -.3], [v(120, 150), -1.0]), claw(15 * k, .3), 16);
    } else {                                                                   // ribs, shorter and shorter
      for (let i = 0; i < 4; i++) pair(d, legs(MID, y + i * 66 * k, .02 + i * .2, [v(230, 260) - i * 48 * k, .3], [v(140, 165) - i * 20 * k, 1.25, 1.2]), t => (18 - i * 2.4) * k * pow(1 - t, .75) * (.5 + .5 * sin(PI * pow(t, .7))), 16);
    }
  }
  // the needle down the middle, with a few pairs of barbs
  function spine(d, y0, y1, w, peak, pairs) {
    d.blade(run(MID, y0, PI / 2, y1 - y0, 0), t => w * pow(leaf(peak)(t), .85), 22);
    for (const [y, len] of pairs) pair(d, run(MID, y, .85, len, -.95), fang(w * .42, 1.1), 16);
  }

  /* ---- 01 Gothic: blackletter, melted at the foot */
  // a written outline, stretched and set in place, as polygons
  function outline(path, x, y, kx, ky) {
    const out = []; let p = null, cx = 0, cy = 0;
    for (const [, c, v] of path.matchAll(/([MLQZ])([^MLQZ]*)/g)) {
      const n = v.trim().split(/ /).map(Number);
      if (c === 'M') { p = []; out.push(p); }
      if (c === 'Q') for (let i = 1; i < 6; i++) { const t = i / 6, m = 1 - t; p.push(x + kx * (m * m * cx + 2 * m * t * n[0] + t * t * n[2]), y + ky * (m * m * cy + 2 * m * t * n[1] + t * t * n[3])); }
      if (c !== 'Z') { [cx, cy] = n.slice(-2); p.push(x + kx * cx, y + ky * cy); }
    }
    return out;
  }
  // a thread that runs down and ends in a drop
  const drip = (d, x, y, len, r0, r1) => { d.blade(run(x, y, PI / 2, len, 0), t => r0 * pow(1 - min(1, t * 2.6), 2) + r1 * .38 + r1 * .62 * pow(ease(clamp((t - .62) / .3, 0, 1)), 1.4), 26); d.tips.push([x, y + len]); };

  function gothicForm(d, word) {
    const { r, pieces } = d, rows = lines(word), n = rows.length;
    const y0 = n === 1 ? 470 : 330, y1 = 1300, gap = n === 1 ? 0 : .24, tall = (y1 - y0) / (n + gap * (n - 1)), size = min(1, tall / 700), close = 26 * size;
    const ends = [], tops = [];                                                // the last sign of each row, and the last tall one
    rows.forEach((row, k) => {
      const cs = [...row.toLowerCase()].map((c, i, a) => { const u = i && a[i - 1] !== ' ' ? c : c.toUpperCase(); return G[u] || ALPHABET[u] ? u : null; });
      const size0 = c => !c ? 300 : G[c] ? G[c][0] : ALPHABET[c][0] * 8;
      const wide = cs.reduce((s, c) => s + size0(c), 0), kx = min((1200 + close * cs.length) / wide, tall / 800), ky = tall / 1000, base = y0 + tall + k * tall * (1 + gap);
      let x = MID - (wide * kx - close * cs.length) / 2 - 30;
      for (const c of cs) {
        if (!c) { x += 300 * kx; continue; }
        if (!G[c]) {                                                           // an ornament: drawn in blades
          const w = size0(c) * kx, g = letters(c, x + 14, x + w - 14, base - tall * .9, base, 0, 1e3)[0], o = { half: 34 * mix(.6, 1, size), thin: .62, hair: .4, flat: .6, pen: .2, taper: .3, join: .6, wave: .06, bow: 0, turn: 1.5, fill: 26 * size, up: 60, down: 70, hook: .2, thorns: 0, thorn: 0 };
          for (const s of g.strokes) stroke(d, g, s, o);
          for (const [bx, by, k2] of g.beads) pieces.push({ line: Float32Array.of(bx, by - 8, o.half * k2, bx, by, o.half * k2), fill: 8 });
          const pts = Float32Array.from(g.strokes.flatMap(s => s.p.flat()));
          tops[k] = ends[k] = { x0: x, x1: x + w, y0: g.y0 + 10, y1: base, shape: [pts] };
          x += w - close; continue;
        }
        const [advance, path, bold = 0] = G[c], shape = outline(path, x, base, kx, ky);
        pieces.push({ shape, soft: 7 * size, bold: bold * kx, fill: 30 * size });
        ends[k] = { x0: x, x1: x + advance * kx, y0: min(...shape.flatMap(p => p.filter((_, i) => i % 2))), y1: base, shape };
        if (!tops[k] || ends[k].y0 < base - .55 * tall) tops[k] = ends[k];
        x = ends[k].x1 - close;
        // points at the top grow, points at the foot run
        for (const p of shape) for (let i = 0; i < p.length; i += 2) {
          const [ax, ay, bx, by, cx, cy] = [-2, 0, 2].flatMap(o => [p[(i + o + p.length) % p.length], p[(i + o + 1 + p.length) % p.length]]);
          if (by < ay && by < cy && by < base - .86 * tall && r() < .7) d.thorn(bx + (ax + cx - 2 * bx) * .1, by + 26, -PI / 2 + r.any(-.2, .3), r.any(80, 170) * mix(.6, 1, size), 15 * mix(.6, 1, size), r.any(-.3, .4), 1, 26 * size);
          if (k === n - 1 && by > ay && by > cy && by > base - .1 * tall && r() < .8) {
            const at = [bx + (ax + cx - 2 * bx) * .15, by - 30];
            if (r() < .5) drip(d, ...at, r.any(110, 330), 22, r.any(13, 20));
            else d.thorn(...at, PI / 2 + r.any(-.15, .15), r.any(120, 230), 24, r.any(-.35, .35), 1, 26);
          }
        }
      }
    });
    // the last letter throws two tails, and the end of the first line carries a star
    const a = tops[0], z = ends[n - 1], x = (a.x0 + a.x1) / 2, sx = clamp(a.x1 - 20, 420, 1220), sy = a.y0 - (a.y0 < y0 + 90 ? 270 : 350);
    const edge = (hi, lo) => z.shape.flatMap(p => Array.from(p).map((v, i) => i % 2 ? null : [v, p[i + 1]]).filter(q => q && q[1] > z.y1 - hi * tall && q[1] < z.y1 - lo * tall)).reduce((m, q) => q[0] > m[0] ? q : m, [-1, 0]);
    for (const [hi, lo, h, len, w, turn] of [[.2, -.06, .05, 250, 20, -1.0], [.8, .5, .25, 190, 18, -1.1]]) { const [ex, ey] = edge(hi, lo); if (ex > 0) d.thorn(ex - 22, ey - 4, h, len, w, turn, 1.25, 30); }
    if (word.includes('★')) return;                                            // it brings its own
    star5(d, sx, sy, 168, 46, 13);
    d.blade(curve([[x, a.y0 + 40], [mix(x, sx, .35), mix(a.y0, sy, .42)], [sx - 12, sy + 158]]), t => mix(22, 5.5, pow(t, .5)), 30);
  }
  // the star of the posters: one arm points down, to whatever holds it
  function star5(d, x, y, size, r0, r1) {
    for (let i = 0; i < 5; i++) d.blade(run(x, y, PI / 2 + .07 + i * 2 * PI / 5, size * d.r.any(.92, 1.08), 0), t => mix(r0, r1, pow(t, .55)), r0 * .95);
    d.knots.push([x - size * .3, y - 4]);
  }

  /* ---- 02 Drip: tall soft capitals that run down the sheet */
  function dripForm(d, word) {
    const { r, blade } = d, rows = lines(word), n = rows.length;
    const y0 = n === 1 ? 260 : 230, y1 = n === 1 ? 1520 : 1540, room = n === 1 ? 0 : 78, tall = (y1 - y0 - room * (n - 1)) / n;
    let end = null;
    rows.forEach((row, k) => {
      const a = y0 + k * (tall + room), b = a + tall, gs = letters(row, LEFT + 60, RIGHT - 60, a, b, 26, tall / 78);
      gs.forEach((g, gi) => {
        const packed = (g.x1 - g.x0) / g.sx / max(1, g.strokes.filter(s => s.weight === 'm').length);
        const R = clamp(min(.205 * g.sx * 85 * clamp(packed / 44, .62, 1), tall * .075), 11, 58), lift = r.any(-.03, .02) * tall;
        g.lines = [];
        for (const s of g.strokes) {
          const p = curve(s.p.map(([x, y]) => [x, y + lift * (1 - (y - a) / tall)])); g.lines.push(p);
          const w = R * { m: 1, t: .66, h: .42 }[s.weight], wave = r.any(0, 6.3), m = p.length - 1;
          const up = p[0][1] < p[m][1], hi = up ? p[0] : p[m], lo = up ? p[m] : p[0], loOpen = up ? s.to === 'o' : s.from === 'o', hiOpen = up ? s.from === 'o' : s.to === 'o';
          blade(p, (t, i) => {
            const v = clamp((p[i][1] - a) / tall, 0, 1), flat = mix(.62, 1, pow(abs(sin(heading(p, i))), 1.2));
            return w * flat * mix(.62, 1.06, ease(v)) * (1 + .10 * sin(wave + t * 9) + .05 * sin(wave * 2 + t * 23));
          }, 30);
          if (s.weight === 'h') continue;
          const slope = abs(lo[1] - hi[1]) > .3 * tall;
          if (slope && hiOpen && hi[1] < a + .2 * tall && r() < .35 && k === 0) d.thorn(hi[0], hi[1] + 10, -PI / 2 + r.any(-.08, .12), r.any(90, 190), w * .62, r.any(-.2, .2), 1, 26);   // a spike
          if (slope && loOpen && lo[1] > b - .25 * tall && r() < (k === n - 1 ? .75 : .25)) drip(d, lo[0], lo[1] - w * .2, (k === n - 1 ? r.any(90, 250) : r.any(60, 90)), w * .82, r.any(11, 19));
          else if (!slope && r() < .5) { const q = p[round(r.any(.25, .75) * m)]; drip(d, q[0], q[1] + w * .3, r.any(50, 130) * (k === n - 1 ? 1 : .7), w * .6, r.any(9, 15)); }
        }
        for (const [x, y, k2] of g.beads) d.pieces.push({ line: Float32Array.of(x, y - R * .7, R * .9 * k2 * .6, x, y, R * k2 * .8), fill: 20 });
        // neighbours hold on to each other: a swoop along the foot, or a thread that sags
        if (gi && r() < .7) {
          const y = mix(a, b, r.any(.42, .82)), reach = (c, side) => c.lines.flat().filter(q => abs(q[1] - y) < 16).reduce((m, q) => side * q[0] > side * m ? q[0] : m, -side * 1e4);
          const x0 = reach(gs[gi - 1], 1), x1 = reach(g, -1), sag = r.any(24, 60);
          if (x1 - x0 > 20 && x1 - x0 < 150) blade(curve([[x0, y], [mix(x0, x1, .5), y + sag], [x1, y - r.any(-20, 40)]]), t => 3.2 + 13 * pow(abs(2 * t - 1), 2.4), 26);
        }
        if (k === 0 && (g.lines.length || !end)) end = g.lines.flat().reduce((m, q) => q[1] - q[0] * .5 < m[1] - m[0] * .5 ? q : m, [(g.x0 + g.x1) / 2, b - 40]);   // the highest tip of the last letter, rather on the right
      });
    });
    if (word.includes('★')) return;
    const [x, y] = end, sx = clamp(x + 60, 300, 1290), sy = y - 200;
    star5(d, sx, sy, 106, 27, 8.5);
    blade(curve([[x - 6, y + 26], [mix(x, sx, .4), y - 50], [sx - 7, sy + 98]]), t => mix(20, 5, sin(PI * min(1, t * 1.2) / 2)), 26);
  }

  /* ---- 03 Thorn: thin barbed blades, long needles */
  function thornForm(d, word) {
    const { r } = d;
    text(d, word, 350, 1330, { weight: .115, fat: .05, more: .011, least: 13, most: 40, thin: .62, hair: .4, flat: .5, pen: .2, taper: .3, join: .55, wave: .12, bow: 0, turn: 1.5, fill: 16, gap: 17, room: .13, up: 235, down: 150, hook: .5, thorns: 1.2, thorn: .75 });
    // one long mirrored blade under the word, with claws
    const p = pair(d, legs(MID, 1560, -r.any(.2, .3), [330, -.2], [300, .5], [170, -1.9, 1.3]), t => 15 * pow(1 - t, .7) * (.55 + .45 * sin(PI * t)), 16), n = r() < .5 ? 2 : 3;
    for (let i = 0; i < n; i++) { const [x, y] = p[round((.08 + i * .2) * (p.length - 1))]; pair(d, legs(x, y, .5 + i * .06, [180 - i * 34, .85], [86 - i * 10, .55]), fang(13.5 - i * 2, 1.1), 16); }
    spine(d, 1440, 1769, 17, .35, []);
  }

  /* ---- 04 Blade: heavy crescents that hook at the ends */
  function bladeForm(d, word) {
    const rows = text(d, word, 330, 1450, { weight: .26, fat: .062, more: .017, least: 17, most: 84, thin: .42, hair: .26, flat: .34, pen: .35, taper: .40, join: .30, wave: 0, bow: .10, turn: 3.4, fill: 9, gap: 42, room: .10, up: 230, down: 250, hook: .6, thorns: .5, thorn: .9, twin: .8 });
    if (!word.includes('★')) star(d, 1235, min(...rows[0].map(g => g.y0)) - 140, 170, 4, d.r.any(.1, .5), 22, 34);
  }

  /* ---- 05 Wing: the word held between a pair of wings and a tail */
  function wingForm(d, word) {
    const { r } = d, lift = r.any(-.08, .1), foot = 1160 + 120 * (lines(word).length - 1);
    text(d, word, 660, foot, { weight: .17, fat: .07, more: .012, least: 13, most: 52, thin: .6, hair: .4, flat: .5, pen: .2, taper: .34, join: .5, wave: .08, bow: .05, turn: 2, fill: 13, gap: 19, room: .16, up: 50, down: 70, hook: .4, thorns: .3, thorn: .6 }, LEFT + 40, RIGHT - 40);
    const edge = pair(d, legs(MID, 585, -.10 - lift, [330, -.38 + lift], [330, -.75], [170, -r.any(.3, .8)]), claw(30, .28), 18);
    for (const [at, a, len, turn, w] of [[.12, .30, 450, -.62, 19], [.27, .34, 410, -.80, 19], [.43, .40, 340, -.98, 17], [.60, .44, 250, -1.15, 14]]) {
      const j = round(at * (edge.length - 1)), f = pair(d, legs(...edge[j], heading(edge, j) + a, [len * .55, turn * .2], [len * r.any(.5, .62), turn, 1.2]), fang(w, .9), 16);
      barbs(d, f, [[r.any(.4, .55), 1, 70, w * .5]], 12);
    }
    crown(d, 565, .82, floor(r() * 4));
    tail(d, foot + 75, 1, floor(r() * 3));
    spine(d, 120, 600, 22, .7, []); spine(d, foot + 30, foot + 609, 26, .22, [[foot + 380, 90]]);
  }

  /* ---- 06 Sigil: the letters folded over one another, left and right */
  function sigilForm(d, word) {
    const { r, pieces } = d, cs = [...new Set(word.replace(/ /g, ''))].filter(c => ALPHABET[c].some(s => /^[mth] /.test(s))).slice(0, 6), n = max(1, cs.length);
    const o = { half: 18, thin: .7, hair: .45, flat: .55, pen: .2, taper: .34, join: .5, wave: .06, bow: .10, turn: 2.2, fill: 17, up: 150, down: 150, hook: .55, thorns: .4, thorn: .6 };
    const y0 = 420, y1 = 1330, tall = (y1 - y0) / (n * .62 + .38);
    cs.forEach((c, i) => {
      const f = n > 1 ? i / (n - 1) : .3, y = y0 + i * tall * .62, wide = mix(440, 250, f) * r.any(.9, 1.08), lean = mix(-.4, .45, f);
      const [w, ...strokes] = ALPHABET[c], sx = wide / w, sy = tall / 100;
      for (const s of strokes) {
        const v = s.split(' ');
        if (v[0] === 'b') continue;
        const p = v.slice(2, -1).map(q => { const [px, py] = q.split(',').map(Number), X = px * sx, Y = py * sy - tall / 2; return [MID + 16 + X * cos(lean) - Y * sin(lean) * .3, y + tall / 2 + X * sin(lean) + Y]; });
        const k = pieces.length;
        stroke(d, { x0: MID, x1: MID + wide, y0: y, y1: y + tall }, { weight: v[0], from: v[1], to: v[v.length - 1], p }, o);
        for (const { line, fill } of pieces.slice(k)) pieces.push({ line: line.map((q, a) => a % 3 ? q : 2 * MID - q), fill });
      }
    });
    if (n < 3) for (let i = 0; i < 2; i++) barbs(d, pair(d, legs(MID, 640 + i * 330, -.35 + i * .5, [260, .2], [240, (i ? 1 : -1) * r.any(.8, 1.2)]), claw(19, .3), 18), [[.45, i ? -1 : 1, 110, 10]]);
    crown(d, 440, 1, floor(r() * 4)); tail(d, 1260, 1, floor(r() * 3));
    spine(d, 150, 1769, 24, .42, r() < .5 ? [[1600, 70]] : []);
  }

  /* ---- what the light does with it */
  function finish(d, foot) {
    const { r, pieces } = d;
    // the drawing always fills the same box
    let a = 1e9, b = 1e9, c = -1e9, e = -1e9;
    const box = (x, y, r) => { a = min(a, x - r); c = max(c, x + r); b = min(b, y - r); e = max(e, y + r); };
    for (const { line: l, shape } of pieces) if (l) for (let i = 0; i < l.length; i += 3) box(l[i], l[i + 1], l[i + 2]); else for (const p of shape) for (let i = 0; i < p.length; i += 2) box(p[i], p[i + 1], 0);
    let kx = (RIGHT - LEFT) / (c - a), ky = (foot - TOP) / (e - b); const k = min(kx, ky); kx = min(kx, k * 1.14); ky = min(ky, k * 1.14);
    const X = x => MID + (x - (a + c) / 2) * kx, Y = y => (TOP + foot) / 2 + (y - (b + e) / 2) * ky, R = sqrt(kx * ky);
    for (const { line: l, shape } of pieces) if (l) for (let i = 0; i < l.length; i += 3) { l[i] = X(l[i]); l[i + 1] = Y(l[i + 1]); l[i + 2] *= R; } else for (const p of shape) for (let i = 0; i < p.length; i += 2) { p[i] = X(p[i]); p[i + 1] = Y(p[i + 1]); }
    const knots = d.knots.map(([x, y]) => [X(x), Y(y)]), tips = d.tips.map(([x, y]) => [X(x), Y(y)]);

    /* Level blades would only mirror the dark between the lamps, so the light is turned
       a little wherever metal lies level. */
    const W = 75, H = 100, glow = new Float32Array(W * H * 4), full = new Float32Array(W * H), wave = r.any(0, 6.3);
    const lay = (x, y, reach, put) => {
      const i0 = max(0, floor((x - 2 * reach) / 20)), i1 = min(W - 1, floor((x + 2 * reach) / 20)), j0 = max(0, floor((y - 2 * reach) / 20)), j1 = min(H - 1, floor((y + 2 * reach) / 20));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = i * 20 + 10 - x, dy = j * 20 + 10 - y; put(j * W + i, Math.exp(-(dx * dx + dy * dy) / (reach * reach))); }
    };
    const spots = [];
    for (const { shape } of pieces) if (shape) for (const p of shape) for (let i = 0; i < p.length; i += 6) spots.push([p[i], p[i + 1]]);
    for (const { line: l } of pieces) if (l) for (let i = 0; i + 5 < l.length; i += 3) {
      const dx = l[i + 3] - l[i], dy = l[i + 4] - l[i + 1], n = hypot(dx, dy), h = ease(clamp((abs(dx) / (n || 1) - .5) / .4, 0, 1)), x = l[i] + dx / 2, y = l[i + 1] + dy / 2;
      spots.push([x, y]);
      if (h < .05 || l[i + 2] < 2) continue;
      const q = sin(wave + x * .0052 + y * .003), v = .37 * Math.sign(q) * pow(abs(q), .35);
      lay(x, y, 44, (o, g) => { g *= h * n / 40; glow[o * 4] += g * v; full[o] += g; });
    }
    for (let o = 0; o < full.length; o++) glow[o * 4] /= full[o] + .3;
    for (let i = 0; i < 14; i++) { const [x, y] = spots[floor(r() * spots.length)], v = (i % 2 ? 1 : -1) * r.any(.5, 1); lay(x, y, r.any(70, 130), (o, g) => { glow[o * 4 + 1] += g * v; }); }

    // glints sit where blades meet: a few long ones, some small
    const glints = [], pick = (n, apart, ray, power) => {
      for (let i = 0, tries = 0; i < n && tries < 60 && knots.length; tries++) {
        const [x, y] = knots[floor(r() * knots.length)];
        if (glints.some(g => hypot(g[0] - x, g[1] - y) < apart)) continue;
        const warm = (x - MID) / 700 + r.any(-.7, .7) > 0 ? r.any(.8, 1) : r.any(0, .15);
        glints.push([x, y, r.any(...ray), r.any(...power), warm]); i++;
      }
    };
    pick(3, 380, [150, 196], [.95, 1.1]); pick(4, 210, [86, 118], [.65, .85]); pick(8, 90, [16, 48], [.3, .5]);

    // needles that point down let go of a bead now and then
    const drips = [];
    for (let i = 0; i < 40 && drips.length < 5 && tips.length; i++) { const [x, y] = tips[floor(r() * tips.length)]; if (!drips.some(q => abs(q[0] - x) < 90)) drips.push([x, y, r.any(9, 14)]); }
    const drops = [];
    for (let i = 0; i < 60 && drops.length < 4; i++) {
      const x = r.any(180, 1340), y = r.any(1420, 1750);
      if (spots.every(q => hypot(q[0] - x, q[1] - y) > 75) && drops.every(q => hypot(q[0] - x, q[1] - y) > 180)) drops.push([x, y, drops.length ? r.any(11, 17) : 21]);
    }
    return { pieces, drops, drips, glints, glow };
  }

  const FORMS = [gothicForm, dripForm, thornForm, bladeForm, wingForm, sigilForm];
  function write(word, form, seed) {
    const d = sheet(`${word}/${form}/${seed}`);
    FORMS[form](d, word);
    return finish(d, [2, 4, 5].includes(form) ? 1700 : FOOT);                  // a needle in the middle keeps clear of the label below
  }

  return { write };
})();
