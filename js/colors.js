/* Colour templates. The first three belong to the posters; the others are made the same way.

   A highlight on dark metal comes in through one colour (cool) and goes out through
   another (warm). Both are written as powers: a channel with a power of 1 fades evenly,
   a small power stays bright for long, a large one drops away at once.
     split   how much of that colour shows, in the dark and in the light. The two posters
             are both Mercury: coloured by night, nearly plain by day. Chrome is the reverse
     ink     how far the lamps close up
     film    a skin of oil                      deep  a colour in the deepest shade
     haze    the glow around both lamps         low, high   the metal's darkest and brightest
     tone, shade   the same for daylight: powers, and the darkest metal
     dark, pale    the sheet in the dark and in the light, as a factor per channel
     glint   the two colours of a catch of light
     label   sheet and ink of the small print, dark room first */
const COLORS = (() => {
  const base = {
    split: [1, 1], ink: 0, film: 0, cool: [1.75, .92, .40], warm: [.42, 1, 2.1], deep: [.75, 0, 0], haze: [[.036, .048, .16], [.10, .042, .016]],
    low: [.066, .064, .066], high: [.968, .955, .945], tone: [1, 1, 1], shade: [.135, .135, .135], dark: [1, 1, 1], pale: [1, 1, 1],
    glint: [[.62, .82, 1], [1, .78, .52]], label: [['#0d0d0d', '#d9d9d7'], ['#e3e3e3', '#454545']],
  };
  const list = [
    { name: 'Mercury', split: [1, .15] },
    { name: 'Onyx', split: [.3, .3], ink: 1 },
    { name: 'Chrome', split: [.15, 1] },
    { name: 'Gold', cool: [.47, .69, 2.0], warm: [.32, 1.25, 3.6], deep: [0, 0, 0], haze: [[.10, .07, .015], [.13, .045, .008]],
      low: [.066, .052, .034], high: [1, .945, .80], tone: [.62, 1, 2.3], shade: [.16, .09, .03], dark: [1.05, .95, .82], pale: [1.02, .985, .90],
      glint: [[1, .92, .70], [1, .72, .38]], label: [['#0e0c0a', '#e3d8c2'], ['#e8dfcc', '#51452f']] },
    { name: 'Blood', cool: [.6, 4.3, 3.3], warm: [.23, 2.6, 4], deep: [0, 0, 0], haze: [[.16, .01, .02], [.17, .03, .01]],
      low: [.07, .03, .035], high: [1, .90, .88], tone: [.75, 1.3, 1.25], shade: [.10, .01, .015], dark: [1.12, .72, .72], pale: [.80, .07, .085],
      glint: [[1, .55, .55], [1, .40, .30]], label: [['#100909', '#e6d3d0'], ['#b80f14', '#f6dfdb']] },
    { name: 'Venom', cool: [1.25, .36, 3.3], warm: [.51, .29, 4.3], deep: [0, 0, 0], haze: [[.05, .13, .01], [.09, .12, 0]],
      low: [.045, .06, .03], high: [.97, 1, .86], tone: [1.15, 1, 1.5], shade: [.07, .09, .02], dark: [.90, 1.04, .80], pale: [.89, 1.05, .24],
      glint: [[.72, 1, .55], [.92, 1, .40]], label: [['#0b0d0a', '#d8dfcb'], ['#cde138', '#262c0a']] },
    { name: 'Violet', cool: [1.4, 2.1, .25], warm: [.25, 1.8, .45], deep: [0, 0, 0], haze: [[.06, .02, .17], [.13, .02, .11]],
      low: [.055, .045, .08], high: [.97, .94, 1], tone: [.95, 1.25, .72], shade: [.10, .05, .17], dark: [.98, .92, 1.2], pale: [.90, .83, 1.04],
      glint: [[.72, .66, 1], [1, .60, .94]], label: [['#0d0c10', '#d9d4e4'], ['#cdbdec', '#3f3357']] },
    { name: 'Petrol', film: 1, cool: [1, 1, 1], warm: [1, 1, 1], deep: [0, 0, 0], haze: [[.04, .06, .08], [.08, .03, .07]],
      low: [.05, .055, .06], high: [1, 1, 1], tone: [1, 1, 1], shade: [.12, .13, .15], dark: [1, 1, 1.05], pale: [.97, .99, 1.01],
      glint: [[.66, .95, 1], [1, .70, .92]], label: [['#0d0d0e', '#d8dadb'], ['#dce1e6', '#41474d']] },
    { name: 'Rose', cool: [.32, 1.25, .86], warm: [.12, .94, 1.25], deep: [0, 0, 0], haze: [[.11, .04, .07], [.13, .05, .03]],
      low: [.075, .05, .055], high: [1, .95, .945], tone: [.72, 1.2, 1.05], shade: [.20, .08, .10], dark: [1.06, .92, .94], pale: [1.06, .85, .895],
      glint: [[1, .80, .90], [1, .74, .62]], label: [['#0f0c0d', '#e6d7d8'], ['#f1c2cb', '#5e3a41']] },
    { name: 'Ice', cool: [1.74, .69, .20], warm: [.69, .32, .22], deep: [0, 0, 0], haze: [[.01, .06, .14], [.03, .07, .10]],
      low: [.045, .06, .075], high: [.95, .985, 1], tone: [1.25, 1, .80], shade: [.07, .12, .17], dark: [.66, .86, 1.22], pale: [.90, .995, 1.045],
      glint: [[.60, .86, 1], [.80, .96, 1]], label: [['#090b10', '#d0dae0'], ['#cde2ee', '#394a55']] },
  ];
  const css = v => `rgb(${v.map(x => Math.round(255 * Math.min(1, Math.max(0, x)))).join(' ')})`;
  return list.map((c, i) => {
    const t = { ...base, ...c };
    // the same metal for the small print and for a drawing without a shader: dark, cool, bright, warm, dark
    const at = (k, p) => t.low.map((l, n) => l + (t.high[n] - l) * (k + (k ** p[n] - k) * t.split[0]));
    const oil = a => [.02, .36, .66].map(n => .58 + .42 * Math.cos(6.2832 * (a + n)));
    t.night = (t.film ? [t.low, oil(.12), oil(.34), t.high, oil(.62), oil(.84), t.low] : [t.low, at(.16, t.cool), at(.45, t.cool), t.high, at(.45, t.warm), at(.14, t.warm), t.low]).map(css);
    const noon = k => css(t.shade.map((v, n) => v + (1 - v) * k ** t.tone[n])), sheet = t.label[1][0];
    t.noon = t.film ? [css(oil(.12)), css(oil(.5)), css(oil(.8))] : i ? [noon(.55), noon(0), noon(.4)] : ['#c3cad2', '#1c1c1e', '#d3c8bb'];
    const stops = (list, at) => list.map((v, n) => `${v} ${at[n]}%`).join(', ');
    t.bead = [
      `linear-gradient(112deg, ${stops(t.night, t.ink ? [16, 36, 44, 50, 56, 66, 88] : i === 2 ? [0, 12, 26, 48, 72, 90, 100] : [4, 22, 38, 50, 64, 80, 98])})`,
      `linear-gradient(124deg, ${stops([sheet, '#fff', ...t.noon, '#fff', sheet], [24, 33, 41, 50, 57, 65, 76])})`,
    ];
    if (t.ink) t.bead[1] = `linear-gradient(124deg, ${stops(['#4a4a4c', '#111', '#111', '#fff', '#8a8a8c', '#111', '#333'], [6, 26, 42, 48, 53, 60, 92])})`;
    if (i === 2) t.bead[1] = `linear-gradient(124deg, ${stops([sheet, '#fff', '#8fabcd', '#1c1c1e', '#cf9f70', '#fff', sheet], [24, 33, 41, 50, 58, 66, 76])})`;
    t.ground = t.label.map(([c]) => [1, 3, 5].map(n => parseInt(c.slice(n, n + 2), 16) / 255));
    // the order the shader reads them in
    t.tint = [[t.split[0], t.ink, t.film], [i > 2 ? 1 : 0, t.split[1], 0], t.cool, t.warm, t.deep, ...t.haze, t.low, t.high, t.tone, t.shade, t.dark, t.pale].flat();
    return t;
  });
})();
