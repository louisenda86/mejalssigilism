/* The drawing: where the metal sits, what a finger does to it, and the loop that
   shows it all. What has been asked for stands in options.js. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const root = document.documentElement, stage = $('stage'), want = Options.want;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = t => t * t * (3 - 2 * t);
  let sheet = $('sheet');

  /* run is what can be seen: each change goes from one value to the next while t runs
     from 0 to 1. The sheet opens empty, so the first drawing pours in. */
  const run = {
    form: { from: null, to: null, t: 1, time: 2.7 },
    color: { from: 0, to: 0, t: 1, time: 1.2 },
    day: { from: 0, to: 0, t: 1, time: 1.15 },
  };
  const power = new Float32Array(6);                               // the visual effects, fading in and out

  /* ---- drawing */
  const GW = 75, GH = 100, glow = new Float32Array(GW * GH * 4), tints = new Float32Array(78);
  let gl, metal, paper, glint, post, quad, stars, starData, sheetTex, sheetBuf, skinTex, glowTex, blank, scene, dust, poured;

  function program(v, f) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s);
    }
    ['a', 'g', 'k'].forEach((n, i) => gl.bindAttribLocation(p, i, n));
    gl.linkProgram(p);
    return { p, u: null };
  }
  function use(q) {
    if (!q.u && !gl.getProgramParameter(q.p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(q.p) || 'link');
    gl.useProgram(q.p);
    if (!q.u) {
      q.u = {};
      for (let i = gl.getProgramParameter(q.p, gl.ACTIVE_UNIFORMS); i--;) { const n = gl.getActiveUniform(q.p, i).name; q.u[n.replace('[0]', '')] = gl.getUniformLocation(q.p, n); }
    }
    return q.u;
  }
  function texture(w, h, inner, type, data, filter, wrap = gl.CLAMP_TO_EDGE) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, inner, w, h, 0, gl.RGBA, type, data);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, filter);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, wrap);
    return t;
  }

  function setup() {
    gl = sheet.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) return false;
    paper = program(Shaders.quad, Shaders.paper);
    metal = program(Shaders.quad, Shaders.metal);
    glint = program(Shaders.glintV, Shaders.glintF);
    const corners = gl.createBuffer(), per = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const corner = vao => { gl.bindVertexArray(vao); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); return vao; };
    quad = corner(gl.createVertexArray()); stars = corner(gl.createVertexArray());
    gl.bindBuffer(gl.ARRAY_BUFFER, per);
    starData = new Float32Array(48 * 6);
    gl.bufferData(gl.ARRAY_BUFFER, starData.byteLength, gl.DYNAMIC_DRAW);
    [[1, 4, 0], [2, 2, 16]].forEach(([at, n, off]) => { gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, n, gl.FLOAT, false, 24, off); gl.vertexAttribDivisor(at, 1); });
    skinTex = texture(Mercury.NX, Mercury.NY, gl.RGBA16F, gl.FLOAT, Mercury.skin, gl.LINEAR);
    glowTex = texture(GW, GH, gl.RGBA16F, gl.FLOAT, glow, gl.LINEAR);
    blank = texture(1, 1, gl.RGBA16F, gl.FLOAT, new Float32Array([-4000, 0, 0, -200]), gl.NEAREST);
    sheetTex = scene = dust = post = poured = null; sheetBuf = gl.createFramebuffer();
    // nothing made for an earlier context is of use in this one
    shelf.length = 0; job = null; Object.assign(run.form, { from: null, to: null, t: 1 });
    asked = drawing();
    return true;
  }

  /* ---- drawings: one for every word, form and seed. Each is worked out once, in slices
     of a few milliseconds, and the last few are kept */
  const shelf = [];
  let job = null, asked = null;
  function drawing() {
    const { word, form, seed } = want;
    let i = shelf.findIndex(d => d.word === word && d.form === form && d.seed === seed);
    const d = i < 0 ? { word, form, seed, lay: null, tex: null, touch: null } : shelf.splice(i, 1)[0];
    shelf.push(d);
    let spare = 0;
    for (i = shelf.length - 2; i >= 0; i--) {
      const o = shelf[i];
      if (o === run.form.from || o === run.form.to || (o.tex && ++spare < 3)) continue;
      if (o.tex) gl.deleteTexture(o.tex);
      shelf.splice(i, 1);
    }
    return d;
  }
  // the poster's own two drawings are traced; every other one is written on the spot
  const layout0 = d => d.word === 'STELLA' && d.seed === 1 && LETTERS[d.form] || Hand.write(d.word, d.form, d.seed);
  function* make(d) {
    const l = layout0(d); yield;
    const f = yield* Field.grow(l, clamp(32 * Math.round(scale * ratio * 2000 * 0.96 / 32), 1024, 1408));
    d.glow = l.glow || broad(l); yield;
    d.glints = l.glints.map(([x, y, ray, k, warm]) => ({ x, y, ray, k, warm, bead: l.drops.findIndex(q => Math.hypot(q[0] - x, q[1] - y) < 30) }));
    d.tex = texture(f.w, f.h, gl.RGBA16F, gl.FLOAT, f.data, gl.LINEAR);
    d.touch = f.touch; d.lay = l;
  }
  function work(ms) {
    if (asked.tex) return;
    if (!job || job.d !== asked) job = { d: asked, it: make(asked) };
    const end = performance.now() + ms;
    do { if (job.it.next().done) { job = null; return; } } while (performance.now() < end);
  }

  // how sharp the picture is, without effects and with them: see pace()
  const gears = [0, 1].map(fresh => ({ quality: 1, times: [], before: 0, done: false, fresh })); let gear = gears[0];

  /* ---- layout: the wordmark fits the empty box the style sheet leaves for it */
  let W = 0, H = 0, ratio = 1, scale = 1, ox = 0, oy = 0, fitted = '';
  const room = () => { const b = stage.getBoundingClientRect(); return [sheet.clientWidth, sheet.clientHeight, b.left, b.top, b.width, b.height].join(); };
  function layout() {
    const b = stage.getBoundingClientRect();
    W = sheet.clientWidth; H = sheet.clientHeight; fitted = room();
    if (!W || !H) return;
    root.style.setProperty('--fit', parseFloat(getComputedStyle(document.body).fontSize) / 16);
    ratio = Math.max(0.75, Math.min(devicePixelRatio || 1, 2, Math.sqrt(5.5e6 / (W * H))) * gear.quality);
    scale = Math.max(0.02, Math.min(b.width / 1344, b.height / 1690));
    ox = b.left + b.width / 2 - 759 * scale;
    oy = b.top + (b.height - 1690 * scale) * 0.47 - 80 * scale;
    const w = Math.round(W * ratio), h = Math.round(H * ratio);
    sheet.width = w; sheet.height = h;
    Mercury.hand.most = clamp(62 / scale, 150, 230); Mercury.hand.reach = Mercury.hand.most * 0.5;
    if (!gl || lost) return;
    // print the paper once for this window
    if (sheetTex) gl.deleteTexture(sheetTex);
    sheetTex = texture(w, h, gl.RGBA8, gl.UNSIGNED_BYTE, null, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, sheetBuf);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sheetTex, 0);
    const u = use(paper);
    gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.bindVertexArray(quad);
    place(u, w, h);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  // resizing clears the canvas, so it is drawn again at once
  function refit() { if (room() !== fitted) again(); }
  function again() { layout(); if (looping) draw(); else still(); }
  function place(u, w, h) { gl.uniform2f(u.uRes, w, h); gl.uniform2f(u.uOff, ox * ratio, oy * ratio); gl.uniform1f(u.uScale, scale * ratio); }

  /* ---- light */
  const light = { x: 0, y: 0 }, finger = { x: 0, y: 0, seen: -99 };
  let clock = 0, awake = 0, drops = 0;
  const front = t => -260 + 3420 * (t * 0.5 + ease(t) * 0.5);      // same path as in the shader
  const now = r => r.from + (r.to - r.from) * ease(r.t);

  // broad light belongs to a drawing. It is smooth, so a coarse grid is enough
  function broad(l) {
    const o = new Float32Array(GW * GH * 4);
    [l.pools, l.tints, l.skies].forEach((list, c) => {
      for (const [x, y, reach, k] of list) for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
        const dx = (i + 0.5) * 20 - x, dy = (j + 0.5) * 20 - y;
        o[(j * GW + i) * 4 + c] += k * Math.exp(-(dx * dx + dy * dy) / (reach * reach));
      }
    });
    return o;
  }
  function pour() {
    const { from, to, t } = run.form;
    if (!to || (t === 1 && poured === to)) return;
    poured = t === 1 ? to : null;
    const p = t < 1 ? ease(clamp(t * 1.6 - 0.3, 0, 1)) : 1, a = from ? from.glow : to.glow, b = to.glow, q = from ? 1 - p : 0;
    for (let i = 0; i < glow.length; i++) glow[i] = a[i] * q + b[i] * p;
    gl.bindTexture(gl.TEXTURE_2D, glowTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, GW, GH, gl.RGBA, gl.FLOAT, glow);
  }

  function twinkle() {
    const night = 1 - now(run.day), { from, to, t } = run.form, f = front(t);
    let n = 0;
    if (night < 0.01) return 0;
    const add = (d, there) => d.glints.forEach((g, i) => {
      let [sx, sy] = Mercury.shift(g.x, g.y), k = g.k * night * there(g.y);
      if (looping) {
        k *= 0.88 + 0.12 * Math.sin(clock * (0.8 + 0.23 * (i % 5)) + i * 1.9) + 0.45 * Math.max(0, Math.sin(clock * 0.31 + i * 2.3)) ** 30;
        if (Mercury.hover.k > 0.01) k *= 1 + 0.5 * Mercury.hover.k * Math.exp(-((g.x - Mercury.hover.x) ** 2 + (g.y - Mercury.hover.y) ** 2) / 4e4);
        if (g.bead >= 0) { const b = Mercury.bead(d, g.bead); if (!b) return; sx = b.x - d.lay.drops[g.bead][0]; sy = b.y - d.lay.drops[g.bead][1]; k *= b.r / b.full; }
      }
      if (k > 0.01 && n < 48) starData.set([g.x + sx + light.x * 34, g.y + sy + light.y * 34, g.ray, k, g.warm, 0], n++ * 6);
    });
    if (t < 1 && from) add(from, y => clamp(1 - (f - y) / 260, 0, 1));
    if (to) add(to, y => t < 1 ? ease(clamp((f - y - 720) / 320, 0, 1)) : 1);
    return n;
  }

  const bind = list => { list.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); }); gl.activeTexture(gl.TEXTURE0); };
  function draw() {
    const w = sheet.width, h = sheet.height, { from, to, t } = run.form, melting = t < 1, c = COLORS[run.color.from], C = COLORS[run.color.to];
    const through = power.some(p => p > 0) && lens(w, h);
    pour();
    let u = use(metal);
    gl.bindFramebuffer(gl.FRAMEBUFFER, through ? scene.buf : null);
    gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.bindVertexArray(quad);
    const fresh = to ? to.tex : blank;
    bind([melting ? from ? from.tex : blank : fresh, fresh, skinTex, sheetTex, glowTex]);
    gl.uniform1i(u.uA, 0); gl.uniform1i(u.uB, 1); gl.uniform1i(u.uWob, 2); gl.uniform1i(u.uPaper, 3); gl.uniform1i(u.uGlow, 4);
    place(u, w, h);
    gl.uniform2f(u.uLight, light.x, light.y); gl.uniform2f(u.uShade, 20 - light.x * 70, 44 - light.y * 50);
    gl.uniform1f(u.uT, clock); gl.uniform1f(u.uGrain, Math.floor(clock * 14) % 61);
    tints.set(c.tint); tints.set(C.tint, 39); gl.uniform3fv(u.uTint, tints);
    gl.uniform2f(u.uDay, run.day.from, run.day.to); gl.uniform2f(u.uWash, run.day.t, run.color.t);
    gl.uniform2f(u.uMelt, (front(t) + 260) / 3420, melting ? 1 : 0);
    gl.uniform4fv(u.uDrop, Mercury.drops); gl.uniform1i(u.uDrops, drops);
    gl.uniform4f(u.uTouch, Mercury.hover.x, Mercury.hover.y, 120, 0.15 * Mercury.hover.k);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    const s = twinkle(), k = ease(run.color.t), tone = i => c.glint[i].map((v, n) => v + (C.glint[i][n] - v) * k);
    if (s) {
      u = use(glint);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR); gl.bindVertexArray(stars);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, starData.subarray(0, s * 6));
      place(u, w, h); gl.uniform3fv(u.uCool, tone(0)); gl.uniform3fv(u.uWarm, tone(1));
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, s);
    }
    if (!through) return;

    // the picture so far goes through the effects that are on
    u = use(post);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.disable(gl.BLEND); gl.bindVertexArray(quad);
    bind([scene.tex, dust]); gl.generateMipmap(gl.TEXTURE_2D);
    gl.uniform1i(u.uScene, 0); gl.uniform1i(u.uDust, 1);
    place(u, w, h);
    gl.uniform1f(u.uT, looping ? clock : 7.3); gl.uniform1f(u.uDay, now(run.day)); gl.uniform1f(u.uPixel, ratio);
    gl.uniform1fv(u.uFx, power.map(ease));
    gl.uniform3fv(u.uCool, tone(0)); gl.uniform3fv(u.uWarm, tone(1));
    const day = now(run.day), ground = q => q.ground[0].map((v, n) => v + (q.ground[1][n] - v) * day), g0 = ground(c), g1 = ground(C);
    gl.uniform3fv(u.uSheet, g0.map((v, n) => v + (g1[n] - v) * k));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  // a sheet to draw on first, with smaller and smaller copies for everything soft
  function lens(w, h) {
    if (post === false) return false;
    if (!post) post = program(Shaders.quad, Shaders.post);
    try { use(post); } catch (e) { console.warn('Stella: no effects.', e); return post = false; }
    if (!dust) {
      const n = new Uint8Array(256 * 256 * 4);
      for (let i = 0; i < n.length; i++) n[i] = Math.random() * 256;
      dust = texture(256, 256, gl.RGBA8, gl.UNSIGNED_BYTE, n, gl.LINEAR, gl.REPEAT);
    }
    if (scene && scene.w === w && scene.h === h) return true;
    if (scene) { gl.deleteTexture(scene.tex); gl.deleteFramebuffer(scene.buf); }
    const tex = texture(w, h, gl.RGBA8, gl.UNSIGNED_BYTE, null, gl.LINEAR), buf = gl.createFramebuffer();
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.bindFramebuffer(gl.FRAMEBUFFER, buf);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    scene = { tex, buf, w, h };
    return true;
  }

  /* ---- time */
  function advance(dt) {
    for (const kind of ['color', 'day']) {
      const r = run[kind];
      if (r.t < 1) r.t = Math.min(1, r.t + dt / r.time * (want[kind] === r.to ? 1 : 2.4));   // hurry when something newer is waiting
      if (r.t === 1) { r.from = r.to; if (want[kind] !== r.to) { r.to = want[kind]; r.t = 0; } }
    }
    const f = run.form;
    if (f.t < 1) {
      f.t = Math.min(1, f.t + dt / f.time * (asked === f.to ? 1 : 2.4));
      if (f.t === 1) root.classList.add('set');
    }
    if (f.t === 1) {
      f.from = f.to;
      if (asked !== f.to && asked.tex) {
        Object.assign(f, { to: asked, t: f.to ? 0.07 : 0.19, time: Options.isOpen() === 'word' ? 1.9 : 2.7 });
        Mercury.letGo();
        Mercury.hang(asked.lay.drops, asked, y => ((y + 760) / 3420 - f.t) * f.time, 2.1);
        Mercury.drip(asked.lay.drips, f.time + 1.4);
        Sound.melt(f.time * (1 - f.t), !f.from);
      }
    }
    for (let i = 0; i < 6; i++) power[i] = clamp(power[i] + (want.fx >> i & 1 ? dt : -dt) * 2.2, 0, 1);
    // while one form runs into the next it sheds a few beads
    if (f.t < 0.85 && f.from && Math.random() < dt * 7) {
      const y = front(f.t) - 60, x = Mercury.any(110, 1400);
      if (Field.near(f.from.touch, x, y) > 3) Mercury.shed(x, y, Mercury.any(5, 12), Mercury.any(-40, 40), Mercury.any(20, 160));
    }
    // the light leans towards the pointer, or drifts when it is left alone
    awake = Math.min(1, awake + (f.t === 1 ? dt / 5 : 0));
    const led = clock - finger.seen < 2.5, k = 1 - Math.exp(-dt * (led ? 3.4 : 1.1));
    const ax = led ? (finger.x / W - 0.5) * 0.40 : awake * (0.075 * Math.sin(clock * 0.37) + 0.035 * Math.sin(clock * 0.21 + 1));
    const ay = led ? (finger.y / H - 0.5) * 0.30 : awake * 0.07 * Math.sin(clock * 0.29 + 0.6);
    light.x += (ax - light.x) * k; light.y += (ay - light.y) * k;
  }

  let looping = false, last = 0, handle = 0, breath = 4, rested = false, lost = false;
  function frame(t) {
    handle = requestAnimationFrame(frame);
    const gap = t - last;
    if (gap < 9) return;
    last = t;
    const dt = Math.min(gap, 40) / 1000;
    clock += dt;
    work(26);
    if (!asked.tex && !run.form.to) { draw(); return; }            // bare paper until the first drawing is ready
    advance(dt);
    if ((breath -= dt) < 0) { breath = Mercury.any(3, 7); Mercury.ripple(Mercury.any(200, 1300), Mercury.any(300, 1300), 130); }
    if (Mercury.move(dt)) {
      gl.bindTexture(gl.TEXTURE_2D, skinTex);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, Mercury.NX, Mercury.NY, gl.RGBA, gl.FLOAT, Mercury.skin);
    }
    drops = Mercury.rain(dt, (H - oy) / scale);
    if (post === null && awake > 0.3) post = program(Shaders.quad, Shaders.post);     // get the effects ready while nothing happens
    draw();
    pace(gap);
  }

  // a slow graphics chip gets fewer pixels, unless that turns out not to help
  function pace(gap) {
    const g = gears[+power.some(p => p > 0)];
    if (g !== gear) {
      const was = gear.quality;
      if (g.fresh) g.quality = was;
      g.fresh = false; g.times.length = 0; gear = g;
      if (g.quality !== was) again();
      return;
    }
    if (g.done || gap > 400) return;
    g.times.push(gap);
    if (g.times.length < 50) return;
    const mid = g.times.sort((a, b) => a - b)[25];
    g.times.length = 0;
    if (g.before && mid > g.before * 0.93) { g.quality /= 0.8; g.done = true; again(); return; }
    if (mid < 21 || g.quality < 0.45) return;
    g.before = mid; g.quality *= 0.8; again();
  }

  // without motion: one finished picture per change
  function still() {
    if (lost) return;                                              // the graphics chip is away: begin again when it is back
    if (!gl) return plain();
    while (!asked.tex) work(1e4);
    Object.assign(run.form, { from: asked, to: asked, t: 1 });
    for (const kind of ['color', 'day']) Object.assign(run[kind], { from: want[kind], to: want[kind], t: 1 });
    for (let i = 0; i < 6; i++) power[i] = want.fx >> i & 1;
    Mercury.rest(); light.x = light.y = 0; clock = 0; rested = true;
    gl.bindTexture(gl.TEXTURE_2D, skinTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, Mercury.NX, Mercury.NY, gl.RGBA, gl.FLOAT, Mercury.skin);
    drops = Mercury.place(asked.lay.drops);
    draw();
  }

  // without WebGL 2: the bare outline in a simple metal
  function plain() {
    const g = sheet.getContext('2d'), r = ratio, c = COLORS[want.color], l = layout0(want), [ground, ink] = c.label[want.day];
    const a = g.createLinearGradient(0, 100, 0, 1750);
    (want.day ? ['#fff', '#fff', ink, '#bbb', '#fff', ink, '#fff'] : ['#fff', ...c.night.slice(1, 5), ...c.night.slice(1, 3)]).forEach((v, i) => a.addColorStop(i / 6, v));
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = ground; g.fillRect(0, 0, sheet.width, sheet.height);
    g.setTransform(scale * r, 0, 0, scale * r, ox * r, oy * r);
    const p = new Path2D(l.path || '');
    for (const { line, shape } of l.pieces || []) {
      for (const s of shape || []) { for (let i = 0; i < s.length; i += 2) p[i ? 'lineTo' : 'moveTo'](s[i], s[i + 1]); p.closePath(); }
      for (let i = 0; line && i < line.length; i += 3) {
        const [x, y, q, X, Y, Q] = line.slice(i, i + 6);
        p.moveTo(x + q, y); p.arc(x, y, q, 0, 6.2832);
        if (X === undefined) continue;
        const n = Math.hypot(X - x, Y - y) || 1, u = -(Y - y) / n, v = (X - x) / n;
        p.moveTo(x - u * q, y - v * q); p.lineTo(X - u * Q, Y - v * Q); p.lineTo(X + u * Q, Y + v * Q); p.lineTo(x + u * q, y + v * q); p.closePath();
      }
    }
    for (const [x, y, q] of l.drops) { p.moveTo(x + q, y); p.arc(x, y, q, 0, 6.2832); }
    g.strokeStyle = ink; g.lineWidth = 4; g.lineJoin = 'round'; if (!l.path) g.stroke(p);
    g.fillStyle = a; g.fill(p, l.path ? 'evenodd' : 'nonzero');
    if (l.path) { g.lineWidth = 2; g.stroke(p); }
  }

  /* ---- a finger on the metal */
  const poster = e => [(e.clientX - ox) / scale, (e.clientY - oy) / scale];
  let held = null;
  function spot(t, x, y) {                                         // the nearest metal, as fingers are not precise
    for (let r = 0; r < 70; r += 10) for (let a = 0; a < 6.28; a += r ? 0.5 : 7) {
      const p = [x + r * Math.cos(a), y + r * Math.sin(a)];
      if (Field.near(t, ...p) > 4) return p;
    }
    return null;
  }
  function follow(e) { finger.x = e.clientX; finger.y = e.clientY; finger.seen = clock; }

  function listen() {
    sheet.addEventListener('pointerdown', e => {
      if (!looping || held || e.button) return;
      const [x, y] = poster(e);
      held = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, vx: 0, vy: 0, lx: x, ly: y, lt: e.timeStamp };
      try { sheet.setPointerCapture(e.pointerId); } catch { /* already gone */ }
      follow(e); Mercury.grab(x, y); sheet.classList.add('pulled');
    });
    sheet.addEventListener('pointermove', e => {
      if (!looping || (held && held.id !== e.pointerId)) return;
      const [x, y] = poster(e);
      follow(e);
      if (held) {
        const dt = Math.max(1, e.timeStamp - held.lt) / 1000;
        held.vx += ((x - held.lx) / dt - held.vx) * 0.4; held.vy += ((y - held.ly) / dt - held.vy) * 0.4;
        Object.assign(held, { lx: x, ly: y, lt: e.timeStamp });
        Mercury.pull(x, y);
        Sound.pull(Math.hypot(Mercury.hand.px, Mercury.hand.py) / Mercury.hand.most, x / 1500, y / 2000);
      } else {
        Object.assign(Mercury.hover, { on: e.pointerType !== 'touch', x, y });
        const t = run.form.to && run.form.to.touch;
        sheet.classList.toggle('metal', !!t && Field.near(t, x, y) > -6);
      }
    });
    const drop = e => {
      if (!held || held.id !== e.pointerId) return;
      const [x, y] = poster(e), far = Math.hypot(e.clientX - held.x, e.clientY - held.y), stretch = Mercury.release(), t = run.form.to && run.form.to.touch;
      const on = far < 9 && t && spot(t, x, y), vx = clamp(held.vx * 0.3, -420, 420), vy = clamp(held.vy * 0.3, -620, 420);
      if (far < 9 && e.timeStamp - held.at < 450) {                // a tap: a ring runs out, a few beads jump
        Mercury.ripple(x, y, 1500, 900);
        if (on) for (let i = 0; i < 4; i++) Mercury.shed(on[0], on[1], Mercury.any(6, 15), Mercury.any(-300, 300), Mercury.any(-620, -260));
        Sound.tap(x / 1500, y / 2000, !!on);
        Options.close();
      } else if (stretch > 85) {                                   // a long pull lets go of some metal
        Mercury.ripple(x, y, 500, 200);
        for (let i = 0; i < (stretch > 125 ? 3 : 2); i++) Mercury.shed(x + Mercury.any(-14, 14), y + Mercury.any(-14, 14), Mercury.any(6, 14), vx + Mercury.any(-70, 70), vy + Mercury.any(-90, 40));
      }
      if (far >= 9) Sound.release(stretch / Mercury.hand.most, x / 1500, y / 2000); else Sound.let();
      held = null; sheet.classList.remove('pulled');
    };
    sheet.addEventListener('pointerup', drop);
    sheet.addEventListener('pointercancel', drop);
    sheet.addEventListener('pointerleave', () => { Mercury.hover.on = false; });
    sheet.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; stop(); });
    sheet.addEventListener('webglcontextrestored', () => { lost = false; if (setup()) { layout(); start(); } });
    sheet.addEventListener('click', () => { if (!looping) Options.close(); });
  }

  /* ---- something else is asked for */
  function heard(kind) {
    if (kind === 'sound') { Sound.set(want.sound); return; }
    if (kind === 'key') {
      Sound.key();
      if (looping) Mercury.ripple(Mercury.any(300, 1200), Mercury.any(300, 1200), 420, 120);
      return;
    }
    if (kind === 'open' || kind === 'fit') { if (kind === 'open') Sound.tick(); refit(); return; }
    if (kind === 'fx' || (!looping && ['word', 'form', 'seed'].includes(kind))) Sound.tick();
    if (kind === 'color' || kind === 'day') Sound.wash(want.day);
    if (gl && !lost) asked = drawing();
    if (!looping) still();
  }

  /* ---- begin */
  function stop() { looping = false; cancelAnimationFrame(handle); }
  function start() {
    stop();
    if (!gl || calm.matches) { root.classList.add('set'); still(); return; }
    if (rested) {                                                  // motion was switched back on: let it drip again
      const d = run.form.to;
      rested = false;
      if (d) { Mercury.hang(d.lay.drops, d, () => -0.7, 1.6); Mercury.drip(d.lay.drips, 2); }
    }
    looping = true; last = performance.now(); handle = requestAnimationFrame(frame);
  }
  function begin() {
    Options.begin(heard);
    Mercury.let = x => Sound.drip(x / 1500);
    for (const kind of ['color', 'day']) run[kind].from = run[kind].to = want[kind];
    let ok = false;
    try { ok = setup(); if (ok) { layout(); use(metal); use(glint); } } catch (e) { ok = false; console.warn('Stella: drawing the plain version.', e); }
    if (!ok) {
      if (gl) { const c = sheet.cloneNode(); sheet.replaceWith(c); sheet = c; }
      gl = null; layout();
    }
    listen(); start();
    new ResizeObserver(refit).observe(root);
    document.addEventListener('visibilitychange', () => { Sound.sleep(document.hidden); if (document.hidden) stop(); else if (gl && !looping && !lost) start(); });
    calm.addEventListener('change', start);
  }
  // let the labels appear before the heavy work starts
  requestAnimationFrame(() => setTimeout(begin));
})();
