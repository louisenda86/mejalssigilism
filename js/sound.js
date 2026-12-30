/* Sound, made on the spot like everything else: no recordings are loaded. It is silent
   until a set is chosen. Every set answers the same few events in its own voice:
     tap    a knock on the metal          snap   the metal springs back
     bow    while it is being pulled      melt   one drawing runs into the next
     wash   a new light or a new colour   drip   a bead lets go
     key    a letter is typed             tick   a word of the row is chosen */
const Sound = (() => {
  'use strict';
  const NAMES = ['Off', 'Liquid', 'Glass', 'Bell', 'Forge', 'Ritual'];
  const { random, floor, min, max, exp, sin, PI } = Math;
  const any = (a, b) => a + random() * (b - a), hz = (base, half) => base * 2 ** (half / 12);
  let ctx = null, dry, wet, master, noise, hall, trim = 1, now = 0, set = 0, bow = null, bed = null, last = 0;

  /* ---- the instrument */
  // one way out: how loud, how far to the side, how much of it goes into the room
  function lane(level = 1, x = .5, send = .3) {
    const g = ctx.createGain(), s = ctx.createGain();
    let e = g;
    if (ctx.createStereoPanner) { e = ctx.createStereoPanner(); e.pan.value = max(-.75, min(.75, x * 1.5 - .75)); g.connect(e); }
    g.gain.value = level * trim; s.gain.value = send;
    e.connect(dry); e.connect(s); s.connect(wet);
    return g;
  }
  function tone(to, t, f, level, attack, decay, f1 = f, glide = decay, type = 'sine') {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (f1 !== f) o.frequency.exponentialRampToValueAtTime(f1, t + glide);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + attack); g.gain.setTargetAtTime(0, t + attack, decay / 4.6);
    o.connect(g); g.connect(to); o.start(t); o.stop(t + attack + decay * 1.7);
    return o;
  }
  // a struck body: [ratio, loudness, how long it rings]
  function strike(to, t, f, body, decay, level, attack = .002) {
    for (const [r, a, d] of body) if (f * r < 14000) tone(to, t, f * r * any(.998, 1.002), level * a, attack, decay * d);
  }
  function air(to, t, kind, f0, f1, q, attack, hold, decay, level) {
    const n = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain();
    n.buffer = noise; n.loop = true; b.type = kind; b.Q.value = q;
    b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + attack + hold + decay);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + attack); g.gain.setTargetAtTime(0, t + attack + hold, decay / 4.6);
    n.connect(b); b.connect(g); g.connect(to); n.start(t, random() * 1.8); n.stop(t + attack + hold + decay * 1.7);
  }
  // a bubble closing in a liquid: the pitch runs up as it dies
  const bubble = (to, t, f, level, long = .09) => tone(to, t, f, level, .003, long * 1.5, f * any(1.7, 2.3), long);
  // voices that follow the hand: move(0 to 1), then stop. build() leaves its sources in g.own
  function held(level, x, send, build) {
    trim = 1;
    const g = lane(0, x, send), move = build(g);
    g.own.forEach(o => o.start());
    return {
      move(k) { const t = ctx.currentTime; g.gain.setTargetAtTime(level * min(1, k * 1.25), t, .06); move(k, t); },
      stop() { const t = ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, .05); for (const o of g.own) o.stop(t + .4); },
    };
  }
  const osc = (type, f, to) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.connect(to); return o; };
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const filter = (type, f, q, to) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; if (to) b.connect(to); return b; };
  const rush = to => { const n = ctx.createBufferSource(); n.buffer = noise; n.loop = true; n.connect(to); return n; };
  // two resonances make a voice out of a buzz
  function throat(f, to) {
    const a = filter('bandpass', 420, 7, gain(1, to)), b = filter('bandpass', 900, 9, gain(.7, to)), c = filter('bandpass', 2500, 10, gain(.16, to)), i = gain(1);
    i.connect(a); i.connect(b); i.connect(c);
    const o = [osc('sawtooth', f, i), osc('sawtooth', f * 1.006, i), osc('sawtooth', f * .4985, i)];
    return { o, open(k, t) { a.frequency.setTargetAtTime(330 + 400 * k, t, .08); b.frequency.setTargetAtTime(760 + 420 * k, t, .08); }, tune(f, t, s = .1) { o.forEach((v, n) => v.frequency.setTargetAtTime(f * [1, 1.006, .4985][n], t, s)); } };
  }

  const CRYSTAL = [[1, 1, 1], [2.32, .42, .55], [4.25, .2, .3], [6.63, .09, .16]];
  const BRONZE = [[.5, .55, 1.25], [1, .8, 1], [1.19, .55, .8], [1.5, .22, .6], [2, .75, .55], [2.51, .22, .36], [2.67, .2, .33], [3.01, .26, .26], [4.17, .2, .16], [5.43, .12, .1]];
  const IRON = [[1, .8, 1], [1.58, .5, .9], [2.24, .75, .75], [2.92, .5, .6], [3.76, .45, .42], [4.51, .3, .3], [5.88, .24, .2], [7.3, .16, .14]];
  const MINOR = [0, 3, 5, 7, 10], OPEN = [0, 2, 4, 7, 9], TOLL = [0, 3, 7, 10], DARK = [0, 1, 5, 7, 8];
  const note = (base, scale, k) => hz(base, scale[k % scale.length] + 12 * floor(k / scale.length));
  const across = (x, n) => max(0, min(n - 1, floor(x * n)));

  const SETS = [null, {
    /* Liquid: bubbles, gulps and a rubbery spring */
    room: [1.3, .35], trim: { drip: 1.9, key: 4.2, tick: 6 }, tap(t, x, y, on) {
      const l = lane(1, x, .28), f = note(260, MINOR, across(x, 8));
      tone(l, t, 150 - 50 * y, on ? .55 : .4, .004, .16, 62, .12);
      for (let i = 0; i < (on ? 4 : 1); i++) bubble(l, t + .03 + i * any(.045, .075), f * [1, 1.5, 1.2, 2][i], .34 / (1 + i * .35), any(.06, .11));
    }, snap(t, x, y, k) {
      const l = lane(1, x, .25), o = tone(l, t, 120, .5 * k, .006, .75, 120, .75, 'triangle'), n = 60, c = new Float32Array(n);
      for (let i = 0; i < n; i++) { const s = i / n * .7; c[i] = 118 + 95 * k * exp(-5 * s) * sin(2 * PI * 8.5 * s + .6) + 60 * k * exp(-16 * s); }
      o.frequency.cancelScheduledValues(t); o.frequency.setValueCurveAtTime(c, t, .7);
      for (let i = 0; i < 2 + 3 * k; i++) bubble(l, t + .05 + i * any(.04, .09), any(380, 900), .16, .07);
    }, bow: x => held(.5, x, .2, g => {
      const low = filter('lowpass', 500, 4, g), a = osc('triangle', 80, low), wob = osc('sine', 5, gain(7, a.frequency)), wet1 = filter('bandpass', 420, 9, gain(.5, g)), n = rush(wet1);
      g.own = [a, wob, n]; return (k, t) => { a.frequency.setTargetAtTime(74 + 110 * k, t, .05); low.frequency.setTargetAtTime(300 + 900 * k, t, .05); wet1.frequency.setTargetAtTime(320 + 1300 * k, t, .05); wob.frequency.setTargetAtTime(4 + 9 * k, t, .05); };
    }), melt(t, s) {
      const l = lane(1, .5, .35);
      air(l, t, 'lowpass', 1100, 260, .8, s * .25, s * .45, s * .4, .20);
      for (let i = 0; i < 9 + s * 4; i++) { const k = random(); bubble(lane(1, random(), .4), t + k * s, any(620, 1000) * (1.15 - k * .75), any(.08, .2), any(.05, .13)); }
    }, wash(t, up) {
      const l = lane(1, .5, .4);
      air(l, t, 'bandpass', up ? 260 : 2300, up ? 2600 : 240, 1.6, .35, .2, .7, .34);
      for (let i = 0; i < 5; i++) bubble(lane(1, up ? i / 4 : 1 - i / 4, .4), t + .1 + i * .13, note(300, MINOR, up ? i + 1 : 7 - i), .15, .09);
    }, drip(t, x) { bubble(lane(1, x, .7), t, any(850, 1350), .15, .06); },
    key(t) { bubble(lane(1, any(.3, .7), .25), t, note(380, MINOR, floor(random() * 8)), .3, .06); },
    tick(t) { bubble(lane(1, .5, .2), t, 640, .24, .035); },
  }, {
    /* Glass: thin crystal, struck and rubbed */
    room: [2.4, .12], trim: { tap: .45, snap: .38, melt: .32, wash: .32, drip: .5, key: .48, tick: .7 }, tap(t, x, y, on) {
      const f = note(660, OPEN, across(x, 10)), l = lane(1, x, .42);
      strike(l, t, f, CRYSTAL, on ? 2.2 : .5, on ? .34 : .24, .0015);
      air(l, t, 'highpass', 5200, 7200, .7, .001, 0, .03, .12);
      if (on) strike(l, t + .07, f * (y > .5 ? 1.5 : 2), CRYSTAL, 1.5, .13);
    }, snap(t, x, y, k) {
      for (let i = 0; i < 4 + 3 * k; i++) strike(lane(1, x + (i - 3) * .07, .45), t + i * .042, note(740, OPEN, i + across(x, 4)), CRYSTAL, 1.1, .20 * k * (1 - i * .07));
    }, bow: x => held(.036, x, .6, g => {
      const f = note(660, OPEN, across(x, 5)), a = osc('sine', f, g), b = osc('sine', f * 1.004, g), c = osc('sine', f * 2.32, gain(.25, g)), v = osc('sine', 5.2, gain(5, a.frequency));
      g.own = [a, b, c, v]; return (k, t) => { a.frequency.setTargetAtTime(f * (1 + .06 * k), t, .1); b.frequency.setTargetAtTime(f * (1.004 + .064 * k), t, .1); c.frequency.setTargetAtTime(f * 2.32 * (1 + .06 * k), t, .1); };
    }), melt(t, s) {
      air(lane(1, .5, .5), t, 'highpass', 6500, 3200, .6, s * .3, s * .3, s * .5, .03);
      for (let i = 0; i < 12 + s * 3; i++) { const k = random(); strike(lane(1, random(), .5), t + k * s, note(620, OPEN, max(0, floor(11 - k * 9 + any(-1, 2)))), CRYSTAL, 1.2, any(.05, .13)); }
    }, wash(t, up) { for (let i = 0; i < 7; i++) strike(lane(1, up ? i / 6 : 1 - i / 6, .55), t + i * .085, note(620, OPEN, up ? i + 3 : 10 - i), CRYSTAL, 1.6, .13); },
    drip(t, x) { strike(lane(1, x, .7), t, any(2300, 3100), CRYSTAL, .7, .06); },
    key(t) { strike(lane(1, any(.3, .7), .35), t, note(990, OPEN, floor(random() * 6)), CRYSTAL, .7, .20); },
    tick(t) { strike(lane(1, .5, .3), t, 1980, CRYSTAL, .22, .16); },
  }, {
    /* Bell: bronze, slow and heavy */
    room: [3.6, .45], trim: { tap: .9, snap: .9, melt: 1.1, wash: .65, drip: .5, key: .6, tick: .9 }, tap(t, x, y, on) {
      const l = lane(1, x, .4), f = note(y > .6 ? 98 : 196, TOLL, across(x, 5));
      strike(l, t, f, BRONZE, on ? 4.6 : .7, on ? .30 : .26, .003);
      air(l, t, 'bandpass', 1900, 900, 1, .001, 0, .05, .16);
    }, snap(t, x, y, k) {
      const f = note(147, TOLL, across(x, 4));
      strike(lane(1, x - .1, .45), t, f, BRONZE, 3.4, .24 * k, .004); strike(lane(1, x + .1, .45), t + .16, f * 1.5, BRONZE, 2.6, .17 * k, .004);
    }, bow: x => held(.24, x, .6, g => {
      const f = note(98, TOLL, across(x, 4)), level = [];
      g.own = BRONZE.slice(0, 6).map(([r], i) => { const w = gain(0, g); level.push(w.gain); return osc('sine', f * r * (1 + i * .0007), w); });
      return (k, t) => level.forEach((p, i) => p.setTargetAtTime(BRONZE[i][1] * max(0, min(1, k * 7 - i * .8)), t, .12));
    }), melt(t, s) {
      strike(lane(1, .4, .5), t, 65.4, BRONZE, 5.5, .34, .012);
      air(lane(1, .5, .6), t, 'lowpass', 240, 900, 1, s * .8, 0, .5, .14);
      for (let i = 0; i < 3; i++) strike(lane(1, .3 + i * .2, .5), t + s * (.45 + i * .25), note(131, TOLL, 2 - i), BRONZE, 3.2, .13, .006);
    }, wash(t, up) { for (let i = 0; i < 3; i++) strike(lane(1, up ? .3 + i * .2 : .7 - i * .2, .5), t + i * .17, note(196, TOLL, up ? i : 3 - i), BRONZE, 3, .17); },
    drip(t, x) { strike(lane(1, x, .7), t, any(1250, 1650), BRONZE, .9, .045); },
    key(t) { strike(lane(1, any(.3, .7), .35), t, note(587, TOLL, floor(random() * 5)), BRONZE, .8, .17); },
    tick(t) { strike(lane(1, .5, .25), t, 880, BRONZE, .22, .16); },
  }, {
    /* Forge: anvil, blade and furnace */
    room: [1.7, .2], trim: { snap: .6, melt: 1.1, wash: .7, drip: 3, key: 1.5, tick: 2.8 }, tap(t, x, y, on) {
      const l = lane(1, x, .32), f = 300 + 260 * x - 90 * y;
      tone(l, t, 118, .55, .002, .17, 44, .14);
      air(l, t, 'bandpass', 3400, 1500, .8, .001, .004, .05, on ? .5 : .5);
      strike(l, t, f, IRON, on ? 1.15 : .2, on ? .22 : .34, .001);
      if (on) strike(l, t + .11, f * 1.02, IRON, .5, .06, .001);
    }, snap(t, x, y, k) {
      const l = lane(1, x, .4);
      air(l, t, 'bandpass', 1700, 7600, 1.4, .10, .02, .22, .42 * k);
      strike(l, t + .07, 940, IRON, 1.5, .12 * k, .03); strike(l, t + .07, 1387, IRON, 1.2, .07 * k, .05);
    }, bow: x => held(.5, x, .3, g => {
      const hi = filter('bandpass', 900, 7, gain(1.1, g)), lo = filter('bandpass', 260, 5, gain(.8, g)), a = osc('sawtooth', 34, hi), b = osc('square', 51, lo), j = rush(filter('lowpass', 16, 1, gain(1400, a.frequency))), n = rush(filter('bandpass', 2600, 6, gain(.12, g)));
      g.own = [a, b, j, n]; return (k, t) => { a.frequency.setTargetAtTime(24 + 60 * k, t, .07); b.frequency.setTargetAtTime(38 + 50 * k, t, .07); hi.frequency.setTargetAtTime(620 + 1500 * k, t, .07); };
    }), melt(t, s) {
      const l = lane(1, .5, .3);
      air(l, t, 'lowpass', 170, 420, 1.4, s * .3, s * .35, s * .5, .55);
      air(l, t + s * .55, 'highpass', 3600, 6200, .6, .25, .1, .9, .06);
      for (let i = 0; i < 6; i++) strike(lane(1, random(), .6), t + (i + any(0, .6)) * s / 6.5, any(340, 720), IRON, .6, any(.03, .075), .001);
    }, wash(t, up) {
      const l = lane(1, .5, .4);
      air(l, t, 'bandpass', up ? 700 : 5200, up ? 6800 : 420, 1.1, .3, .1, .7, .26);
      strike(l, t + (up ? .42 : 0), up ? 520 : 262, IRON, 1.2, .13, .001);
    }, drip(t, x) { const l = lane(1, x, .5); air(l, t, 'highpass', 5400, 8200, .7, .004, .01, .13, .055); strike(l, t, any(1500, 2100), IRON, .16, .03, .001); },
    key(t) { const l = lane(1, any(.3, .7), .3); strike(l, t, any(900, 1500), IRON, .26, .15, .001); air(l, t, 'bandpass', 4200, 3000, 1, .001, 0, .02, .16); },
    tick(t) { strike(lane(1, .5, .25), t, 1180, IRON, .1, .16, .001); },
  }, {
    /* Ritual: a drone, a drum and a throat, in a very large room */
    room: [5.2, .62], trim: { melt: 1.4, wash: 1.7, drip: 1.1, key: 1.9, tick: 2.4 }, tap(t, x, y, on) {
      const l = lane(1, x, .42);
      tone(l, t, 132 - 40 * y, .62, .003, .5, 48, .22); air(l, t, 'lowpass', 1300, 300, .8, .001, .003, .06, .34);
      if (on) this.sing(t + .03, note(147, DARK, across(x, 6)), .85, .34, x);
    }, sing(t, f, s, level, x) {
      const l = lane(1, x, .8), g = gain(0, l), v = throat(f, g);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + s * .3); g.gain.setTargetAtTime(0, t + s * .45, s * .2);
      v.open(.7, t); v.o.forEach(o => { o.start(t); o.stop(t + s * 2); });
    }, snap(t, x, y, k) {
      const l = lane(1, x, .5);
      tone(l, t, 120, .6 * k, .003, .5, 46, .2); tone(l, t + .15, 96, .42 * k, .003, .6, 40, .24);
      air(l, t + .02, 'bandpass', 1900, 700, 1.6, .12, .05, .6, .15 * k);
    }, bow: x => held(.34, x, .7, g => { const v = throat(73.4, g); g.own = v.o; return (k, t) => { v.tune(73.4 * (1 + .335 * k), t); v.open(k, t); }; }),
    melt(t, s) {
      for (let i = 0, a = 0; a < s; i++) { tone(lane(1, .35 + .3 * (i % 2), .5), t + a, 104, .42 - i * .03, .003, .5, 44, .2); a += .2 + i * .12; }
      this.sing(t, 73.4, s * .8, .20, .3); this.sing(t + s * .3, 110, s * .8, .13, .7); this.sing(t + s * .62, 77.8, s * .7, .13, .5);
      air(lane(1, .5, .6), t, 'bandpass', 500, 1500, 1.2, s * .5, 0, s * .6, .07);
    }, wash(t, up) {
      const l = lane(1, .5, .7), f = up ? 87.3 : 65.4;
      for (const [r, a] of [[1, .8], [1.48, .5], [2.07, .5], [2.71, .35], [3.62, .3], [4.9, .2]]) tone(l, t, f * r, .12 * a, .7, 2.6);
      air(l, t, 'bandpass', up ? 400 : 2400, up ? 2600 : 380, 1.4, .7, 0, .9, .10);
    }, drip(t, x) { bubble(lane(1, x, 1.3), t, any(700, 1100), .08, .07); },
    key(t) { const l = lane(1, any(.3, .7), .6); tone(l, t, note(147, DARK, floor(random() * 5)), .34, .002, .22, 70, .16); air(l, t, 'bandpass', 1500, 900, 3, .001, 0, .03, .22); },
    tick(t) { const l = lane(1, .5, .6); air(l, t, 'bandpass', 1250, 900, 5, .001, .002, .04, .5); tone(l, t, 180, .2, .002, .08, 90, .06); },
    bed() {                                                // always there, hardly heard
      const g = gain(0, dry), s = gain(.7, wet); g.connect(s);
      const low = filter('lowpass', 210, 2, g), v = throat(73.4, gain(.2, g)), all = [osc('sawtooth', 36.7, low), osc('sawtooth', 36.86, low), osc('sine', 55, gain(.5, g)), osc('sine', .06, gain(90, low.frequency)), ...v.o];
      const slow = osc('sine', .043, gain(.004, g.gain)); all.push(slow); all.forEach(o => o.start());
      g.gain.setTargetAtTime(.013, now, 1.6);
      return { stop() { const t = ctx.currentTime; g.gain.setTargetAtTime(0, t, .3); all.forEach(o => o.stop(t + 1.8)); } };
    },
  }];

  /* ---- on and off */
  function build() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const rate = ctx.sampleRate, n = ctx.createBuffer(1, rate * 2, rate), d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = random() * 2 - 1;
    noise = n;
    // loud moments are held down, and nothing can get past the ceiling
    const press = ctx.createDynamicsCompressor(), top = ctx.createWaveShaper(), c = new Float32Array(1025);
    press.threshold.value = -16; press.ratio.value = 5; press.attack.value = .004; press.release.value = .22; press.knee.value = 12;
    for (let i = 0; i < c.length; i++) c[i] = Math.tanh((i / 512 - 1) * 2 * 1.02) * .92;
    top.curve = c; master = ctx.createGain(); master.gain.value = 0;
    dry = gain(1, press); hall = ctx.createConvolver(); hall.connect(press); wet = gain(1, hall);
    press.connect(gain(.5, top)); top.connect(master); master.connect(ctx.destination);
  }
  function room(seconds, dark) {
    const n = floor(ctx.sampleRate * seconds), b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0, y = 0; i < n; i++) { const t = i / n; y += (random() * 2 - 1 - y) * max(.03, 1 - dark - t * .9 * (1 - dark * .5)); d[i] = y * exp(-5.5 * t) * (1 - t) * min(1, i / 300); }
    }
    hall.buffer = b;
  }
  const play = (name, ...a) => {
    if (!set || !ctx || ctx.state === 'closed') return;
    now = ctx.currentTime + .004; trim = SETS[set].trim[name] || 1;
    try { SETS[set][name](now, ...a); } catch (e) { console.warn('Stella: no sound.', e); set = 0; }
  };
  function choose(n, hush) {
    if (bow) { bow.stop(); bow = null; }
    if (bed) { bed.stop(); bed = null; }
    set = n;
    if (!n) { if (ctx) { master.gain.setTargetAtTime(0, ctx.currentTime, .06); setTimeout(() => { if (!set) ctx.suspend().catch(() => {}); }, 500); } return; }
    try {
      if (!ctx) build();
      ctx.resume().catch(() => {});
      now = ctx.currentTime + .02;
      room(...SETS[n].room);
      master.gain.cancelScheduledValues(now); master.gain.setTargetAtTime(.9, now, .03);
      if (SETS[n].bed) bed = SETS[n].bed();
    } catch (e) { console.warn('Stella: no sound.', e); set = 0; return; }
    if (!hush) play('tap', .5, .5, true);                    // so that it can be heard at once
  }

  return {
    NAMES, set: choose,
    tap(x, y, on) { this.let(); play('tap', x, y, on); },
    pull(k, x) {
      if (!set || k < .07) return;
      try { bow = bow || SETS[set].bow(x); bow.move(k); } catch (e) { console.warn('Stella: no sound.', e); set = 0; }
    },
    release(k, x, y) { this.let(); if (k > .16) play('snap', x, y, min(1, k * 1.15)); },
    let() { if (bow) { bow.stop(); bow = null; } },
    melt(s) { play('melt', s); },
    wash(up) { play('wash', !!up); },
    drip(x) { const t = performance.now(); if (t - last < 140) return; last = t; play('drip', x); },
    key() { play('key'); },
    tick() { play('tick'); },
    sleep(away) { if (ctx && set) (away ? ctx.suspend() : ctx.resume()).catch(() => {}); },
  };
})();
