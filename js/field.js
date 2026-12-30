/* Turns a flat outline into a swollen surface.

   For every point of the poster it stores four numbers:
     u        how much the metal swells there (0 on the edge, height squared inside)
     ux, uy   the slope of u, which gives the direction the surface faces
     d        distance to the edge, positive inside the metal (up to a few units)
   A drop of liquid pulled tight by its own skin solves  lap(u) = -4 , so that is
   the equation solved here, coarse to fine, on the outline itself. */
const Field = (() => {
  const POSTER_W = 1500, POSTER_H = 2000;

  function coverage(path, w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.scale(w / POSTER_W, h / POSTER_H);
    g.fill(new Path2D(path), 'evenodd');
    const px = g.getImageData(0, 0, w, h).data;
    const a = new Float32Array(w * h);
    for (let i = 0; i < a.length; i++) a[i] = px[i * 4 + 3] / 255;
    return a;
  }

  // the outline as short straight steps, in cells
  function flatten(path, k) {
    const out = [], shapes = path.split('Z');
    for (const shape of shapes) {
      const v = shape.match(/-?[\d.]+/g);
      if (!v) continue;
      const p = v.map(n => n * k), pts = [p[0], p[1]];
      for (let i = 2; i < p.length; i += 6) {
        const x0 = p[i - 2], y0 = p[i - 1], x1 = p[i], y1 = p[i + 1], x2 = p[i + 2], y2 = p[i + 3], x3 = p[i + 4], y3 = p[i + 5];
        const len = Math.hypot(x1 - x0, y1 - y0) + Math.hypot(x2 - x1, y2 - y1) + Math.hypot(x3 - x2, y3 - y2);
        const n = Math.max(1, Math.ceil(len / 1.6));
        for (let j = 1; j <= n; j++) {
          const t = j / n, m = 1 - t, a = m * m * m, b = 3 * m * m * t, c = 3 * m * t * t, d = t * t * t;
          pts.push(a * x0 + b * x1 + c * x2 + d * x3, a * y0 + b * y1 + c * y2 + d * y3);
        }
      }
      out.push(pts);
    }
    return out;
  }

  /* Signed distance in cells, exact in a narrow band around the outline and flat
     beyond it: nothing further than REACH cells from the edge needs to know. */
  const REACH = 7;
  function* distance(path, a, w, h) {
    const n = w * h, d2 = new Float32Array(n).fill(REACH * REACH);
    for (const p of flatten(path, w / POSTER_W)) {
      for (let i = 0; i < p.length; i += 2) {
        if (i % 1200 === 0) yield;
        const j = (i + 2) % p.length, ax = p[i] - 0.5, ay = p[i + 1] - 0.5, ex = p[j] - 0.5 - ax, ey = p[j + 1] - 0.5 - ay;
        const ee = ex * ex + ey * ey || 1e-9;
        const x0 = Math.max(0, Math.ceil(Math.min(ax, ax + ex) - REACH)), x1 = Math.min(w - 1, Math.floor(Math.max(ax, ax + ex) + REACH));
        const y0 = Math.max(0, Math.ceil(Math.min(ay, ay + ey) - REACH)), y1 = Math.min(h - 1, Math.floor(Math.max(ay, ay + ey) + REACH));
        for (let y = y0; y <= y1; y++) for (let x = x0, o = y * w + x0; x <= x1; x++, o++) {
          const qx = x - ax, qy = y - ay;
          let t = (qx * ex + qy * ey) / ee; t = t < 0 ? 0 : t > 1 ? 1 : t;
          const rx = qx - ex * t, ry = qy - ey * t, r = rx * rx + ry * ry;
          if (r < d2[o]) d2[o] = r;
        }
      }
    }
    for (let i = 0; i < n; i++) d2[i] = a[i] > 0.5 ? Math.sqrt(d2[i]) : -Math.sqrt(d2[i]);
    return d2;
  }

  /* Metal laid down piece by piece, for words written on the spot. A piece is a blade
     (a line with a changing half width) or a closed outline. Where two pieces meet, the
     corner between them fills up as a liquid would fill it. */
  const FAR = 16;

  // one closed outline (a list of polygons) as distances in t. Returns the rows it touched
  function* stamp(shape, soft, bold, t, w, h, k, from, to) {
    let top = h, foot = -1, left = w, right = -1;
    const cross = new Map();
    for (const p of shape) for (let i = 0; i < p.length; i += 2) {
      const j = (i + 2) % p.length, ax = p[i] * k - 0.5, ay = p[i + 1] * k - 0.5, bx = p[j] * k - 0.5, by = p[j + 1] * k - 0.5, ex = bx - ax, ey = by - ay, ee = ex * ex + ey * ey;
      if (ee < 1e-9) continue;
      const x0 = Math.max(0, Math.ceil(Math.min(ax, bx) - FAR)), x1 = Math.min(w - 1, Math.floor(Math.max(ax, bx) + FAR));
      const y0 = Math.max(0, Math.ceil(Math.min(ay, by) - FAR)), y1 = Math.min(h - 1, Math.floor(Math.max(ay, by) + FAR));
      top = Math.min(top, y0); foot = Math.max(foot, y1); left = Math.min(left, x0); right = Math.max(right, x1);
      for (let y = y0; y <= y1; y++) for (let x = x0, o = y * w + x0; x <= x1; x++, o++) {
        const qx = x - ax, qy = y - ay;
        let g = (qx * ex + qy * ey) / ee; g = g < 0 ? 0 : g > 1 ? 1 : g;
        const v = -Math.hypot(qx - ex * g, qy - ey * g);
        if (v > t[o]) t[o] = v;
      }
      for (let y = Math.max(0, Math.ceil(Math.min(ay, by))); y < Math.max(ay, by) && y < h; y++) {
        if (!cross.has(y)) cross.set(y, []);
        cross.get(y).push([ax + ex * (y - ay) / ey, ey > 0 ? 1 : -1]);
      }
    }
    yield;
    for (const [y, list] of cross) {                       // inside is where the outline winds around
      list.sort((a, b) => a[0] - b[0]);
      for (let i = 0, turns = 0; i < list.length - 1; i++) {
        turns += list[i][1];
        if (turns) for (let x = Math.max(0, Math.ceil(list[i][0])); x < list[i + 1][0] && x < w; x++) t[y * w + x] = -t[y * w + x];
      }
    }
    yield;
    const n = Math.round(soft * k);
    if (n > 0) for (let turn = 0; turn < 2; turn++) {      // take the hard corners off
      const line = new Float32Array(Math.max(w, h));
      const run = (o, step, len) => {
        let sum = 0; for (let i = 0; i < len; i++) line[i] = t[o + i * step];
        for (let i = -n; i <= n; i++) sum += line[Math.min(len - 1, Math.max(0, i))];
        for (let i = 0; i < len; i++) { t[o + i * step] = sum / (2 * n + 1); sum += line[Math.min(len - 1, i + n + 1)] - line[Math.max(0, i - n)]; }
      };
      for (let y = top; y <= foot; y++) run(y * w + left, 1, right - left + 1);
      for (let x = left; x <= right; x++) run(top * w + x, w, foot - top + 1);
      yield;
    }
    for (let y = top; y <= foot; y++) {
      from[y] = left; to[y] = right;
      if (bold) for (let o = y * w + left, e = y * w + right; o <= e; o++) if (t[o] > -FAR) t[o] += bold * k;
    }
    return [top, foot];
  }

  function* forge(pieces, w, h) {
    const k = w / POSTER_W, d = new Float32Array(w * h).fill(-FAR), t = new Float32Array(w * h).fill(-FAR);
    const from = new Int32Array(h).fill(w), to = new Int32Array(h).fill(-1);
    let work = 0;
    for (const { line, shape, soft = 0, bold = 0, fill = 14 } of pieces) {
      let top = h, foot = -1;
      if (shape) [top, foot] = yield* stamp(shape, soft, bold, t, w, h, k, from, to);
      else for (let i = 0; i + 5 < line.length; i += 3) {
        const ax = line[i] * k - 0.5, ay = line[i + 1] * k - 0.5, ar = line[i + 2] * k, ex = line[i + 3] * k - 0.5 - ax, ey = line[i + 4] * k - 0.5 - ay, er = line[i + 5] * k - ar;
        const ee = ex * ex + ey * ey || 1e-9, reach = Math.max(ar, ar + er) + FAR, side = reach * Math.sqrt(ee);
        const x0 = Math.max(0, Math.ceil(Math.min(ax, ax + ex) - reach)), x1 = Math.min(w - 1, Math.floor(Math.max(ax, ax + ex) + reach));
        const y0 = Math.max(0, Math.ceil(Math.min(ay, ay + ey) - reach)), y1 = Math.min(h - 1, Math.floor(Math.max(ay, ay + ey) + reach));
        if (y0 < top) top = y0;
        if (y1 > foot) foot = y1;
        for (let y = y0; y <= y1; y++) {
          const qy = y - ay;
          let l = x0, r = x1;
          if (Math.abs(ey) > 1e-3) {                       // only the strip along the line
            const a = ax + (qy * ex - side) / ey, b = ax + (qy * ex + side) / ey;
            l = Math.max(l, Math.ceil(Math.min(a, b))); r = Math.min(r, Math.floor(Math.max(a, b)));
          }
          if (l > r) continue;
          if (l < from[y]) from[y] = l;
          if (r > to[y]) to[y] = r;
          for (let x = l, o = y * w + l; x <= r; x++, o++) {
            const qx = x - ax;
            let g = (qx * ex + qy * ey) / ee; g = g < 0 ? 0 : g > 1 ? 1 : g;
            const rx = qx - ex * g, ry = qy - ey * g, v = ar + er * g - Math.sqrt(rx * rx + ry * ry);
            if (v > t[o]) t[o] = v;
          }
          work += r - l;
        }
        if (work > 6e4) { work = 0; yield; }
      }
      const f = fill * k;
      for (let y = top; y <= foot; y++) {
        for (let o = y * w + from[y], e = y * w + to[y]; o <= e; o++) {
          const b = t[o];
          if (b <= -FAR) continue;
          const a = d[o], g = f - Math.abs(a - b);
          d[o] = a <= -FAR ? b : (a > b ? a : b) + (g > 0 ? g * g / (4 * f) : 0);
          t[o] = -FAR;
        }
        from[y] = w; to[y] = -1;
      }
    }
    return d;
  }

  function halve(d, w, h) {
    const W = w >> 1, H = h >> 1, o = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = 2 * y * w + 2 * x;
      o[y * W + x] = (d[i] + d[i + 1] + d[i + w] + d[i + w + 1]) / 8;
    }
    return { d: o, w: W, h: H };
  }

  // Gauss-Seidel with over-relaxation, only on cells that hold metal
  function* relax(u, d, w, h, rounds, omega) {
    const cells = [];
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (d[y * w + x] > 0) cells.push(y * w + x);
    const n = cells.length, at = Int32Array.from(cells), inv = new Float32Array(n);
    const ghost = (i, j) => { const t = Math.max(0.12, d[i] / (d[i] - d[j])); return (1 - t) / t; };
    for (let k = 0; k < n; k++) {
      const i = at[k];
      let c = 4;
      if (d[i - 1] <= 0) c += ghost(i, i - 1);
      if (d[i + 1] <= 0) c += ghost(i, i + 1);
      if (d[i - w] <= 0) c += ghost(i, i - w);
      if (d[i + w] <= 0) c += ghost(i, i + w);
      inv[k] = 1 / c;
    }
    for (let r = 0; r < rounds; r++) {
      if (w > 400 && r % 2 === 0) yield;
      for (let k = 0; k < n; k++) {
        const i = at[k];
        u[i] += omega * ((u[i - 1] + u[i + 1] + u[i - w] + u[i + w] + 4) * inv[k] - u[i]);
      }
    }
  }

  function* inflate(d, w, h) {
    const levels = [{ d, w, h }];
    while (levels.length < 4) { const l = levels[levels.length - 1]; levels.push(halve(l.d, l.w, l.h)); }
    let u = null, prev = null;
    for (let k = levels.length - 1; k >= 0; k--) {
      const l = levels[k], next = new Float32Array(l.w * l.h);
      if (u) {
        for (let y = 0; y < l.h; y++) for (let x = 0; x < l.w; x++) {
          const i = y * l.w + x;
          if (l.d[i] <= 0) continue;
          const fx = Math.min(prev.w - 1.001, Math.max(0, (x - 0.5) / 2)), fy = Math.min(prev.h - 1.001, Math.max(0, (y - 0.5) / 2));
          const x0 = fx | 0, y0 = fy | 0, tx = fx - x0, ty = fy - y0, j = y0 * prev.w + x0;
          next[i] = 4 * ((u[j] * (1 - tx) + u[j + 1] * tx) * (1 - ty) + (u[j + prev.w] * (1 - tx) + u[j + prev.w + 1] * tx) * ty);
        }
      }
      yield* relax(next, l.d, l.w, l.h, [14, 18, 26, 90][k], [1.45, 1.6, 1.65, 1.7][k]);
      u = next; prev = l;
    }
    return u;
  }

  /* The whole job, handed out in short slices so that the page never stalls:
     call next() until it is done. */
  function* grow(form, h) {
    const w = Math.round(h * 0.75), n = w * h, s = POSTER_W / w;
    let d;
    if (form.pieces) d = yield* forge(form.pieces, w, h);
    else { const a = coverage(form.path, w, h); yield; d = yield* distance(form.path, a, w, h); }
    yield;
    const u = yield* inflate(d, w, h); yield;
    // carry the slope on past the edge, so that the surface has no seam there
    const f = new Float32Array(n);
    for (let i = 0; i < n; i++) f[i] = d[i] > 0 ? u[i] : d[i] * 26 / s;
    yield;
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (d[i] > 0 || d[i] < -2) continue;
      let sum = 0, c = 0;
      for (const j of [i - 1, i + 1, i - w, i + w]) if (d[j] > 0) {
        const t = Math.max(0.2, d[j] / (d[j] - d[i]));
        sum -= u[j] * (1 - t) / t; c++;
      }
      if (c) f[i] = sum / c;
    }
    yield;
    const out = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { out[i * 4] = -4000; out[i * 4 + 3] = -200; }
    for (let y = 1; y < h - 1; y++) {
      if (y % 200 === 0) yield;
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x, o = i * 4;
        out[o] = f[i] * s * s;
        out[o + 3] = d[i] * s;
        if (form.pieces) {                                 // thin blades: a wider look, so that no cell shows
          const a = f[i - w - 1], b = f[i - w + 1], c = f[i + w - 1], e = f[i + w + 1];
          out[o + 1] = (b + e - a - c + 2 * (f[i + 1] - f[i - 1])) * 0.125 * s;
          out[o + 2] = (c + e - a - b + 2 * (f[i + w] - f[i - w])) * 0.125 * s;
        } else {
          out[o + 1] = (f[i + 1] - f[i - 1]) * 0.5 * s;
          out[o + 2] = (f[i + w] - f[i - w]) * 0.5 * s;
        }
      }
    }
    return { w, h, data: out, touch: thumb(d, w, h, s) };
  }

  // a small copy of the distances, for asking whether a finger is on metal
  function thumb(d, w, h, s) {
    const W = 150, H = 200, o = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) o[y * W + x] = d[((y + 0.5) * h / H | 0) * w + ((x + 0.5) * w / W | 0)] * s;
    return o;
  }
  const near = (touch, x, y) => x < 0 || y < 0 || x >= POSTER_W || y >= POSTER_H ? -99 : touch[(y / 10 | 0) * 150 + (x / 10 | 0)];

  return { grow, near, POSTER_W, POSTER_H };
})();
