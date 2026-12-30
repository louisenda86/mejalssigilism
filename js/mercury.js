/* Everything that moves: a skin that can be pulled, ripples that cross it, and
   beads that swell at the tips, let go and fall. All lengths are poster units. */
const Mercury = (() => {
  const NX = 75, NY = 100, GAP = 20, N = NX * NY, STEP = 1 / 240;

  // the skin: every knot can slide (x, y) and rise (z)
  const x = new Float32Array(N), y = new Float32Array(N), z = new Float32Array(N);
  const vx = new Float32Array(N), vy = new Float32Array(N), vz = new Float32Array(N);
  const skin = new Float32Array(N * 4);

  const PULL = 95, TENSION = 10500, DRAG = 3.2, THICK = 14;       // sideways: springs back, wobbles
  const SINK = 8, WAVE = 2300, CALM = 1.7, SMOOTH = 7;            // upright: ripples

  const hand = { on: false, x: 0, y: 0, px: 0, py: 0, most: 190, reach: 95 };
  const hover = { on: false, x: 0, y: 0, k: 0 };
  let still = true;

  function box(cx, cy, reach, each) {
    const i0 = Math.max(1, Math.ceil((cx - reach) / GAP - 0.5)), i1 = Math.min(NX - 2, Math.floor((cx + reach) / GAP - 0.5));
    const j0 = Math.max(1, Math.ceil((cy - reach) / GAP - 0.5)), j1 = Math.min(NY - 2, Math.floor((cy + reach) / GAP - 0.5));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = (i + 0.5) * GAP - cx, dy = (j + 0.5) * GAP - cy;
      each(j * NX + i, dx, dy, dx * dx + dy * dy);
    }
  }

  function tick() {
    for (let j = 1; j < NY - 1; j++) for (let i = 1, k = j * NX + 1; i < NX - 1; i++, k++) {
      const a = k - 1, b = k + 1, c = k - NX, d = k + NX;
      vx[k] += STEP * (TENSION * (x[a] + x[b] + x[c] + x[d] - 4 * x[k]) - PULL * x[k] - DRAG * vx[k] + THICK * (vx[a] + vx[b] + vx[c] + vx[d] - 4 * vx[k]));
      vy[k] += STEP * (TENSION * (y[a] + y[b] + y[c] + y[d] - 4 * y[k]) - PULL * y[k] - DRAG * vy[k] + THICK * (vy[a] + vy[b] + vy[c] + vy[d] - 4 * vy[k]));
      vz[k] += STEP * (WAVE * (z[a] + z[b] + z[c] + z[d] - 4 * z[k]) - SINK * z[k] - CALM * vz[k] + SMOOTH * (vz[a] + vz[b] + vz[c] + vz[d] - 4 * vz[k]));
    }
    if (hand.on) box(hand.x, hand.y, hand.reach * 2.4, (k, dx, dy, rr) => {
      const g = Math.exp(-rr / (2 * hand.reach * hand.reach));
      vx[k] += STEP * g * (4200 * (hand.px - x[k]) - 95 * vx[k]);
      vy[k] += STEP * g * (4200 * (hand.py - y[k]) - 95 * vy[k]);
      vz[k] += STEP * g * (500 * (-15 * g - z[k]) - 22 * vz[k]);
    });
    if (hover.k > 0.01) box(hover.x, hover.y, 230, (k, dx, dy, rr) => {
      const g = hover.k * Math.exp(-rr / 12800);
      vx[k] += STEP * g * 700 * (-dx * 0.10 - x[k]);
      vy[k] += STEP * g * 700 * (-dy * 0.10 - y[k]);
      vz[k] += STEP * g * (420 * (13 * g - z[k]) - 14 * vz[k]);
    });
    for (let k = 0; k < N; k++) { x[k] += vx[k] * STEP; y[k] += vy[k] * STEP; z[k] += vz[k] * STEP; }
  }

  let debt = 0;
  function move(dt) {
    hover.k += ((hover.on && !hand.on ? 1 : 0) - hover.k) * Math.min(1, dt * 7);
    if (still && !hand.on && hover.k < 0.01) return false;
    debt = Math.min(debt + dt, 0.05);
    while (debt >= STEP) { tick(); debt -= STEP; }
    let most = 0;
    for (let k = 0, o = 0; k < N; k++, o += 4) {
      skin[o] = x[k]; skin[o + 1] = y[k]; skin[o + 2] = z[k];
      const e = Math.abs(x[k]) + Math.abs(y[k]) + Math.abs(z[k]) + 0.05 * (Math.abs(vx[k]) + Math.abs(vy[k]) + Math.abs(vz[k]));
      if (e > most) most = e;
    }
    still = most < 0.04;
    return true;
  }

  // where a spot on the metal has gone
  function shift(px, py) {
    const i = Math.min(NX - 1, Math.max(0, px / GAP | 0)), k = Math.min(NY - 1, Math.max(0, py / GAP | 0)) * NX + i;
    return [x[k], y[k]];
  }

  // a knock: a ring runs out over the skin, and the metal is pushed aside for a moment
  function ripple(px, py, force, push = 0) {
    still = false;
    box(px, py, 190, (k, dx, dy, rr) => {
      const q = rr / 3600, g = Math.exp(-q);
      vz[k] += force * (1 - q) * g;
      vx[k] += push * dx / 60 * g; vy[k] += push * dy / 60 * g;
    });
  }
  function grab(px, py) { still = false; Object.assign(hand, { on: true, x: px, y: py, px: 0, py: 0, fromX: px, fromY: py }); }
  function pull(px, py) {
    const dx = px - hand.fromX, dy = py - hand.fromY, l = Math.hypot(dx, dy) || 1, k = hand.most * (1 - Math.exp(-l / hand.most)) / l;
    Object.assign(hand, { x: px, y: py, px: dx * k, py: dy * k });
  }
  function release() { hand.on = false; return Math.hypot(hand.px, hand.py); }

  /* Beads. hang: placed where the poster has them, for a moment. swell: growing at a
     tip. fall: let go. */
  const MOST = 16, beads = [], drops = new Float32Array(MOST * 4);
  let tips = [];
  const ease = t => t * t * (3 - 2 * t), any = (a, b) => a + Math.random() * (b - a);

  function hang(list, form, after, stay) {
    list.forEach(([px, py, r], i) => beads.push({ is: 'hang', form, i, x: px, y: py, r: 0, full: r, vx: 0, vy: 0, t: -after(py), stay: stay + i * 0.45 }));
  }
  function drip(list, after) { tips = list.map(([px, py, r]) => ({ x: px, y: py, r, wait: after + any(0.4, 6) })); }
  function shed(px, py, r, sx, sy) {
    if (beads.length < MOST) beads.push({ is: 'fall', x: px, y: py, r, full: r, vx: sx, vy: sy, t: 0 });
  }
  function letGo() { tips = []; for (const b of beads) if (b.is !== 'fall') { if (b.r < 2) b.r = b.full = 0; b.is = 'fall'; } }

  function rain(dt, floor) {
    for (const tip of tips) {
      tip.wait -= dt;
      if (tip.wait > 0 || beads.length > MOST - 5) continue;
      tip.wait = any(5, 11);
      beads.push({ is: 'swell', x: tip.x, y: tip.y, r: 0, full: tip.r * any(0.8, 1.08), vx: 0, vy: 0, t: 0, stay: any(1.6, 2.6), tip });
    }
    for (const b of beads) {
      b.t += dt;
      if (b.is === 'hang') {
        b.r = b.full * ease(Math.min(1, Math.max(0, b.t / 0.7)));
        if (b.t > b.stay) b.is = 'fall';
      } else if (b.is === 'swell') {
        const k = Math.min(1, b.t / b.stay), [sx, sy] = shift(b.tip.x, b.tip.y);
        b.r = b.full * (0.45 + 0.55 * ease(k));
        b.x = b.tip.x + sx; b.y = b.tip.y + sy - b.r * 0.4 + b.full * 1.1 * k * k;
        if (k === 1) { b.is = 'fall'; b.vy = 26; api.let(b.x); }
      } else {
        b.vy += 1150 * dt; b.vx *= 1 - 0.4 * dt;
        b.x += b.vx * dt; b.y += b.vy * dt;
      }
    }
    for (let i = beads.length; i--;) if (beads[i].y - 60 > floor || beads[i].full === 0) beads.splice(i, 1);
    beads.forEach((b, i) => { drops[i * 4] = b.x; drops[i * 4 + 1] = b.y; drops[i * 4 + 2] = Math.max(b.r, 0.01); drops[i * 4 + 3] = Math.min(0.8, Math.max(0, b.vy) / 1500); });
    return beads.length;
  }

  const bead = (form, i) => beads.find(b => b.form === form && b.i === i);

  function rest() {                                   // no motion wanted: beads stay where the poster has them
    x.fill(0); y.fill(0); z.fill(0); vx.fill(0); vy.fill(0); vz.fill(0); skin.fill(0);
    tips = []; beads.length = 0; hand.on = hover.on = false; hover.k = 0; still = true;
  }
  function place(list) {
    beads.length = 0;
    list.forEach(([px, py, r], i) => drops.set([px, py, r, 0], i * 4));
    return list.length;
  }

  // let: called with x when a bead lets go of a tip
  const api = { NX, NY, skin, drops, hand, hover, move, shift, ripple, grab, pull, release, hang, bead, drip, shed, letGo, rain, rest, place, any, let() {} };
  return api;
})();
