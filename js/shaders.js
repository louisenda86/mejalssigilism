/* GLSL for the poster. Everything visible is computed here: no pictures are loaded. */
const Shaders = (() => {

  const quad = `#version 300 es
in vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }`;

  const noise = `
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash2(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p){ return .55 * vnoise(p) + .28 * vnoise(p * 2.03 + 17.) + .17 * vnoise(p * 4.1 + 41.); }`;

  /* The sheet the poster is printed on. Drawn once per window size.
     r grain   g dust and chips   b scratches and folds   a wear towards the edge */
  const paper = `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 uRes, uOff;
uniform float uScale;
${noise}
float chips(vec2 p, float size, float keep, float seed){
  float m = 0.; vec2 c = floor(p / size);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 i = c + vec2(x, y), h = hash2(i + seed);
    if (hash(i * 1.7 + seed + 9.) > keep) continue;
    vec2 q = p - (i + .15 + .7 * h) * size;
    float a = h.x * 6.283; q = mat2(cos(a), -sin(a), sin(a), cos(a)) * q;
    float r = size * (.05 + .17 * h.y * h.y);
    q.y *= 1.3 + 1.5 * h.x;
    float e = length(q) - r * (.62 + .8 * vnoise(q * .55 + h * 90.));
    m = max(m, (1. - smoothstep(-.9, .9, e)) * (.25 + .75 * hash(i + seed + 3.)));
  }
  return m;
}
float arc(vec2 p, vec2 c, float r, float a0, float a1, float dash){
  vec2 q = p - c; float a = atan(q.y, q.x), e = abs(length(q) - r);
  float on = smoothstep(a0, a0 + .06, a) * (1. - smoothstep(a1 - .06, a1, a));
  return (1. - smoothstep(.1, 1.3, e)) * on * smoothstep(.36, .62, vnoise(vec2(a * dash, r)));
}
void main(){
  vec2 s = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 p = (s - uOff) / uScale;                 // poster units
  vec2 q = s / uScale, far = uRes / uScale;     // the same scale, measured from the window
  float e = min(min(q.x, far.x - q.x), min(q.y, far.y - q.y));
  float ragged = e + 26. * (vnoise(q * .013) - .5) + 12. * (vnoise(q * .06) - .5);
  float g = .5 * vnoise(q * .62) + .3 * vnoise(q * .27 + 7.) + .2 * hash(s);
  float near = 1. - smoothstep(10., 210., e + 90. * (fbm(q * .006) - .5));
  float dust = chips(q, 24., .012 + .34 * near, 1.) * (.30 + .70 * near);
  dust = max(dust, chips(q + 300., 12., .010 + .24 * near, 5.) * .75);
  dust = max(dust, chips(q + 900., 7., .022, 8.) * .5);
  float lines = arc(p, vec2(1420., -330.), 640., 1.75, 2.35, 26.) * .55;
  lines = max(lines, arc(p, vec2(870., 1290.), 965., -1.72, -1.41, 34.) * .5);
  lines = max(lines, arc(p, vec2(560., 220.), 462., 2.55, 3.14, 40.) * .42);
  lines = max(lines, arc(p, vec2(1180., 480.), 330., .52, .86, 30.) * .4);
  float fold = (1. - smoothstep(.2, 1.6, abs(p.y - 690. - .8 * vnoise(vec2(p.x * .02, 1.))))) * smoothstep(.25, .7, vnoise(vec2(p.x * .011, 4.)));
  fold = max(fold, (1. - smoothstep(.2, 1.5, abs(p.x - 1027.))) * smoothstep(.35, .75, vnoise(vec2(p.y * .009, 9.))));
  float worn = (1. - smoothstep(-4., 26., ragged)) * .8 + (1. - smoothstep(0., 60., ragged)) * .2;
  o = vec4(g, dust, max(lines, fold * .16), worn);
}`;

  const metal = `#version 300 es
precision highp float;
precision highp sampler2D;
out vec4 o;
uniform sampler2D uA, uB, uWob, uPaper;
uniform sampler2D uGlow;            // broad light: x turns the reflection, y tints it gold (-) or blue (+), z turns daylight
uniform vec2 uRes, uOff, uLight, uShade;
uniform float uScale, uT, uGrain;
uniform vec2 uDay;                  // the room, before and after a wash
uniform vec3 uTint[26];             // two colour templates, before and after a wash: see colors.js
uniform vec2 uWash;                 // how far a new light and a new metal have run across
uniform vec2 uMelt;                 // how far one form has run into the next, and whether it is
uniform vec4 uDrop[16];             // beads: x, y, radius, stretch
uniform vec4 uTouch;                // the light under a finger: x, y, reach, turn
uniform int uDrops;
float day, split, ink, film, tinted, run;    // the room and the metal at this pixel
vec3 tint(int i){ return run <= 0. ? uTint[i] : run >= 1. ? uTint[i + 13] : mix(uTint[i], uTint[i + 13], run); }
vec2 tilt = vec2(0.);               // how a passing ripple tips the surface
const vec2 SIZE = vec2(1500., 2000.);
${noise}

struct Skin { float u; vec2 g; float d; };

Skin join(Skin a, Skin b, float k){
  float h = clamp(.5 + .5 * (a.u - b.u) / k, 0., 1.);
  return Skin(mix(b.u, a.u, h) + k * h * (1. - h), mix(b.g, a.g, h), max(a.d, b.d) + 2. * h * (1. - h));
}

Skin bead(vec2 p, vec4 w){
  vec2 q = p - w.xy; float r = w.z;
  float t = clamp(-q.y / r, -1., 2.2);
  float nx = 1. + .30 * smoothstep(-.4, 1.4, t) + .55 * max(w.w, 0.) * smoothstep(0., 2., t);
  float ny = 1. / (1. + max(w.w, 0.) * step(0., t));
  vec2 e = q * vec2(nx, ny);
  return Skin(r * r - dot(e, e), -2. * e * vec2(nx, ny), r - length(e));
}

Skin look(sampler2D form, vec2 p){
  vec4 a = textureLod(form, p / SIZE, 0.);
  return Skin(a.x, a.yz, a.w);
}
// thins a stroke evenly towards its spine: 0 leaves it whole, 1 takes it away
Skin thin(Skin s, float by){
  float slope = length(s.g);
  s.u -= by * (1.10 * (max(s.u, 0.) + slope * slope * .125) + 320. * by * by);
  s.d = mix(s.d, min(s.d, s.u / (slope + 6.)), min(1., by * 10.));
  return s;
}
/* One form melts into the other behind a front that runs down the sheet: ahead of it
   the old strokes sag and thin out, behind it the new ones slide in and swell. */
Skin letters(vec2 p){
  if (uMelt.y < .5) return look(uA, p);
  float y = p.y + 260. * (vnoise(vec2(p.x * .0042, 3.7)) - .5) + 60. * (vnoise(vec2(p.x * .017, 8.1)) - .5);
  float f = mix(-260., 3160., uMelt.x);
  float a = clamp((f - y) / 700., 0., 1.), b = clamp((f - 300. - y) / 700., 0., 1.);
  Skin old = thin(look(uA, p - vec2(0., 230. * a * a)), a * a * (3. - 2. * a));
  Skin fresh = thin(look(uB, p + vec2(0., 170. * (1. - b) * (1. - b))), 1. - b * b * (3. - 2. * b));
  return join(old, fresh, 420.);
}

Skin surface(vec2 p, bool fine){
  vec3 w = textureLod(uWob, p / SIZE, 0.).xyz;
  Skin s = letters(p - w.xy);
  if (fine && s.d > -4.) {                               // stretched metal bends its reflections too
    vec3 x = (textureLod(uWob, (p + vec2(20., 0.)) / SIZE, 0.).xyz - textureLod(uWob, (p - vec2(20., 0.)) / SIZE, 0.).xyz) / 40.;
    vec3 y = (textureLod(uWob, (p + vec2(0., 20.)) / SIZE, 0.).xyz - textureLod(uWob, (p - vec2(0., 20.)) / SIZE, 0.).xyz) / 40.;
    s.g -= vec2(dot(s.g, x.xy), dot(s.g, y.xy));
    tilt = vec2(x.z, y.z);
  }
  for (int i = 0; i < uDrops; i++) {
    vec4 b = uDrop[i];
    vec2 q = abs(p - b.xy);
    if (max(q.x, q.y * .5) > b.z * 2.4 + 14.) continue;
    s = join(s, bead(p, b), b.z * 11.);
  }
  return s;
}

float rise(float a, float b, float x){ return smoothstep(a, b, x); }
float fall(float a, float b, float x){ return 1. - smoothstep(a, b, x); }
// how much of a pixel a hairline covers: x from its centre, h half its width, a one pixel
float hair(float x, float h, float a){ return fall(h - a, h + a, abs(x)) * min(1., 2. * h / (h + a)); }
vec3 hair(vec3 x, float h, float a){ return (1. - smoothstep(vec3(h - a), vec3(h + a), abs(x))) * min(1., 2. * h / (h + a)); }

/* The two rooms the metal reflects.

   night: black, with two leaning softboxes. A box comes in through steel blue and
   goes out through amber, which is where the split colour comes from. */
vec3 cool(float k){
  vec3 c = (pow(vec3(k), tint(2)) + tint(4) * k * pow(1. - k, 5.)) * rise(0., .15, k);
  return mix(vec3(k), c, split);
}
vec3 warm(float k){
  vec3 c = pow(vec3(k), tint(3)) * rise(0., .30, k);
  return mix(vec3(k), c, split);
}
vec3 night(float s, float lean){
  float a = ink * .17, b = ink * .10;
  // each box is white along one band. Colour is the slope on either side of it, so moving
  // the band widens the blue and narrows the gold, or the other way round
  float shift = clamp(lean, -1., 1.) * .24 * split, c1 = -.53 + shift, c2 = .58 + shift;
  vec3 l = cool(rise(-.95 + a, c1 - .06, s)) * warm(fall(c1 + .05, -.17 - b + max(shift, 0.) * .4, s));
  vec3 r = cool(rise(.12 + b, c2 - .04, s)) * warm(fall(c2 + .07, .97 - a, s));
  // the boxes glow a little beyond their edges
  float in1 = s + .74 - a, out1 = s + .20 + b, in2 = s - .22 - b, out2 = s - .88 + a;
  vec3 haze = tint(5) * (exp(-in1 * in1 * 38.) + exp(-in2 * in2 * 38.)) + tint(6) * (exp(-out1 * out1 * 44.) + exp(-out2 * out2 * 44.));
  return max(max(l, r), haze * split);
}
/* day: a white sky, a black horizon, a grey floor */
float room(float v, float soft, float edge, float fine){
  return max(fall(.04 - edge, .04 + edge, v), rise(.19 - fine, .215 + soft + fine, v) * (mix(.93, .56, rise(.24, .58, v)) - .22 * rise(.6, .98, v)));
}

// r: 0 where the surface faces you, 1 where it faces away. w: how much r changes in a pixel
vec3 chrome(Skin s, vec2 p, float aa, float r, float w){
  float slope = length(s.g) + 1e-3;
  vec2 dir = -s.g / slope;                               // downhill
  float e = max(s.u, 0.) / slope;                        // distance in from the edge
  float wide = sqrt(max(s.u, 0.) * .5 + slope * slope * .0625); // half the width of the stroke
  float unit = min(6., 1. + .2 * wide), q = e / unit, qa = aa / unit;
  vec2 view = (p - vec2(750., 960.)) / 1000.;
  float t = uT * .05;
  vec2 warp = vec2(fbm(p * .0052 + vec2(t, 3.)), fbm(p * .0052 + vec2(11., -t))) - .5;
  float ripple = vnoise(p * vec2(.021, .013) + vec2(0., t * 2.)) - .5;
  // surface tension flattens the middle of a stroke
  vec2 m = dir * r * mix(.80, 1., rise(.45, .95, r)) + uLight + warp * .24 + tilt * 1.5;
  vec3 glow = textureLod(uGlow, p / SIZE, 0.).xyz; vec2 near = (p - uTouch.xy) / uTouch.z;
  float pool = glow.x + uTouch.w * exp(-dot(near, near));
  vec3 c = vec3(0.);

  if (day < 1.) {
    float x = dot(m, vec2(.93, .37)) + dot(view, vec2(.10, .08)) + ripple * .05 + pool;
    vec3 k = night(x, glow.y + (warp.x - warp.y) * .9) * fall(.78, .93, r);
    // fine lines follow the edge, wandering, now together and now apart
    float n1 = vnoise(p * .010 + 5.), n2 = vnoise(p * .013 + 8.);
    vec3 fringe = vec3(-.04, 0., .04) * split;
    vec3 rim = hair(q - .62 - .35 * (n1 - .5) + fringe, .62 / unit, qa) * (.32 + .75 * n2) * vec3(1., .88, .91)
             + hair(q - 1.22 - .7 * (n2 - .5) + fringe, .58 / unit, qa) * (.16 + .80 * n1) * vec3(.90, .88, 1.)
             + hair(q - 1.95 - 1.1 * (n1 - .5) + fringe * 1.5, .5 / unit, qa) * (.06 + .80 * n2 * n2) * vec3(1., .93, .90);
    rim *= rise(.52, .74, r) * mix(vec3(1.), min(vec3(1.), exp2(-.5 * (tint(2) + tint(3))) * 1.8), tinted);
    // here and there a thin stroke of light
    float lobe = max(rise(.80, .97, dot(dir, vec2(-.70, -.71))), max(rise(.84, .98, dot(dir, vec2(.90, -.44))), rise(.86, .98, dot(dir, vec2(.55, .83)))));
    lobe *= rise(.42, .62, vnoise(p * .007 + 21.));
    float stroke = hair((r - .755 + .05 * (n1 - .5)) / w, .012 * lobe / w, .7) * rise(.02, .30, lobe);
    k = max(k, max(rim, stroke * vec3(1., .97, .99)));
    c = mix(tint(7), tint(8), k);
  }
  if (day > 0.) {
    float v = dot(m, vec2(.35, .94)) + dot(view, vec2(.04, .19)) + ripple * .14 + pool * .15 + glow.z;
    v += .07 * (rise(.40, .60, vnoise(p * vec2(.005, .011) + 61.)) - .5);
    // on nearly flat metal the horizon stays a line and does not smear
    float gv = clamp(fwidth(v), 1e-5, .2), flat1 = max(gv * uScale * 3., gv * .75), edge = max(min(.02, flat1), gv * .7);
    float fine = max(0., gv * .7 - .02);                 // blades only a few pixels wide: soften, or lines break into dots
    float f = split * min(.022, flat1 * 1.1) + .1 * edge, soft = .02 + .15 * rise(.35, .75, vnoise(p * .007 + 77.));
    vec3 k = vec3(room(v - f, soft, edge, fine), room(v - f * .3, soft * .86, edge, fine), room(v + f, soft * .72, edge, fine));
    k = mix(k, vec3(k.g), .53 - .27 * split);
    // the second, thinner horizon under every belly
    float smile = rise(.48 - fine, .515 + fine, v) * fall(.555 - fine, .595 + fine, v) * rise(-.55, -.25, dir.x * r) * fall(.86, .95, r);
    // a dark seam rides the lit side of a stroke, thick and thin
    float up = rise(-.35, .15, dot(dir, vec2(-.90, -.44)));
    float n3 = vnoise(p * .0085 + 31.), th = (.030 + .105 * n3 * n3) * rise(.12, .30, vnoise(p * .006 + 47.));
    float seam = fall(th - w * .7, th + w * .9, abs(r - .56 - .18 * ripple)) * up * rise(0., .012, th);
    k = mix(k, vec3(.02), max(smile * .92, seam * .97));
    // upright edges fold over in fine lines
    float side = fall(.35, .85, abs(dir.y)), left = step(dir.x, 0.);
    float a1 = (.35 + .65 * rise(.28, .60, vnoise(p * vec2(.012, .006) + 2.))) * fall(34., 60., wide), a2 = .35 + .65 * rise(.25, .75, vnoise(p * vec2(.014, .007) + 8.));
    float fold = mix(a2, a1, left) * side;
    k = mix(k, vec3(.77, .80, .83), fall(1.5, 2.7, q) * fold * mix(.22 + .4 * k.g, .30, left));
    float rim = max(hair(q - .95 - .4 * ripple, .75 / unit, qa), .85 * hair(q - 2. + .6 * ripple, .65 / unit, qa));
    k = mix(k, vec3(k.g > .4 ? .08 : .62), rim * fold * .9);
    k = mix(k, 1. - .97 * k, ink);
    if (tinted > 0.) k = pow(max(k, 0.), mix(vec3(1.), tint(9), tinted));
    c = mix(c, mix(mix(vec3(.135), tint(10), tinted), vec3(.993, .992, .988), k), day);
  }
  if (film > 0.) {                                       // oil on water: the colour turns with the slope
    float a = r * 1.25 + dot(m, vec2(.55, .35)) + (warp.x + warp.y) * 1.1 + dot(p, vec2(.00035, .0007)) + t * .3, l = dot(c, vec3(.3, .5, .2));
    vec3 oil = .60 + .40 * cos(6.2832 * (a + vec3(.02, .36, .66)));
    c = mix(c, mix(oil * (l * 1.25 + .05), vec3(l), smoothstep(.80, 1., l) * .75), film * mix(1., .85, day));
  }
  return c;
}

// a new light or a new metal runs over the sheet from corner to corner
float wash(vec2 s, vec2 p, float t, float soft){
  float c = dot(s / uRes, vec2(.56, .44)) + .10 * (vnoise(p * .0036 + 9.) - .5);
  return smoothstep(0., 1., (t * (1.1 + soft) - .05 - c) / soft);
}

void main(){
  vec2 s = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 p = (s - uOff) / uScale;                          // where we are on the poster
  vec4 sheet = texture(uPaper, gl_FragCoord.xy / uRes);
  float wave = 0.;
  day = uDay.y; run = 1.;
  if (uWash.x < 1.) day = mix(uDay.x, uDay.y, wash(s, p, uWash.x, .75));
  if (uWash.y < 1.) { run = wash(s, p, uWash.y, .34); wave = 4. * run * (1. - run); }
  vec3 kind = tint(0), more = tint(1); split = mix(kind.x, more.y, day); ink = kind.y; film = kind.z; tinted = more.x;

  // the sheet
  vec3 dark = vec3(.036 + .036 * sheet.r) + vec3(.075, .078, .082) * sheet.a;
  dark += vec3(.62, .63, .63) * sheet.g * .66 + sheet.b * .42;
  vec3 pale = vec3(.868 + .052 * sheet.r) - .012 * sheet.a;
  pale -= sheet.g * vec3(.22, .218, .215) + sheet.b * .10;
  if (tinted > 0.) { dark *= mix(vec3(1.), tint(11), tinted); pale *= mix(vec3(1.), tint(12), tinted); }
  vec3 c = mix(dark, pale, day);

  Skin k = surface(p, true);
  tilt += vec2(.56, .44) * wave * .55;
  if (day > 0. && k.d < 2.) c *= 1. - smoothstep(-6., 5., surface(p - uShade, false).d) * .165 * day;

  float aa = .75 / uScale;                               // half a pixel, in poster units
  float in0 = smoothstep(-aa, aa, k.d);
  float turn = length(k.g) / sqrt(dot(k.g, k.g) + 4. * max(k.u, 0.) + 1e-6), w = max(fwidth(turn), 1e-4);
  if (in0 > 0.) {
    vec3 m = chrome(k, p, aa, turn, w);
    float edge = fall(.9 - aa * .5, 1.8 + aa, k.d);
    m = mix(m, tint(8) * vec3(.93, .869, .91) * (.60 + .45 * vnoise(p * .015)), edge * .95 * (1. - day));
    m = mix(m, vec3(.19, .20, .21), fall(.6, 4., k.d) * .82 * day);
    c = mix(c, m, in0);
  }
  // film grain, strongest in the half tones
  float g = hash(s + uGrain * 17.3) + hash(s * 1.37 + 91.7 + uGrain * 5.1) - 1.;
  float l = dot(c, vec3(.33));
  c += g * mix(.022, .085, 4. * l * (1. - l)) * mix(1., .45, day) * clamp(.35 + uScale * .7, .5, 1.);
  o = vec4(c, in0);                                      // the effects ask where the metal is
}`;

  /* one catch of light: a thin cross, a hot core, a tinted halo */
  const glintV = `#version 300 es
in vec2 a; in vec4 g; in vec2 k;
uniform vec2 uRes, uOff; uniform float uScale;
out vec2 v; out float ray; out vec2 tone;
void main(){
  float s = g.z * 1.25; v = a * s; ray = g.z; tone = vec2(g.w, k.x);
  vec2 p = (g.xy + v) * uScale + uOff;
  gl_Position = vec4(p.x / uRes.x * 2. - 1., 1. - p.y / uRes.y * 2., 0., 1.);
}`;
  const glintF = `#version 300 es
precision highp float;
in vec2 v; in float ray; in vec2 tone; out vec4 o; uniform float uScale; uniform vec3 uCool, uWarm;
void main(){
  vec2 q = abs(v) / ray; float px = .5 / (uScale * ray), f = length(q);
  vec2 wide = .0095 + .011 * max(1. - q * 2.5, 0.), run = max(1. - q, 0.);
  wide = sqrt(wide * wide + px * px);
  float h = exp(-q.y * q.y / (wide.x * wide.x)) * pow(run.x, 1.3) * (.0095 / max(.0095, px));
  float u = exp(-q.x * q.x / (wide.y * wide.y)) * pow(run.y, 1.3) * (.0095 / max(.0095, px));
  vec2 d = abs(vec2(q.x + q.y, q.x - q.y)) * .7071; float n = min(d.x, d.y), m = max(d.x, d.y);
  float diag = exp(-n * n / (2e-5 + px * px)) * (1. - smoothstep(.02, .30, m)) * .42;
  float halo = 1.08 / (1. + f * f / .0072) * (1. - smoothstep(.55, 1.2, f));
  vec3 tint = mix(uCool, uWarm, tone.y), white = vec3(1.);
  vec3 c = mix(white, tint, smoothstep(0., .30, f)) * halo;
  c += mix(white, tint, min(1., q.x * 1.5)) * h * .9 + mix(white, tint, min(1., q.y * 1.5)) * u * .9 + mix(white, tint, .4) * diag;
  o = vec4(c * tone.x, 0.);
}`;

  /* The visual effects: the finished picture is looked at once more. Everything soft comes
     from the smaller copies of the picture that the graphics chip keeps beside it. */
  const post = `#version 300 es
precision highp float;
precision highp sampler2D;
out vec4 o;
uniform sampler2D uScene, uDust;
uniform vec2 uRes, uOff;
uniform float uScale, uT, uDay, uPixel;
uniform float uFx[6];               // halo, prism, echo, glitch, smoke, print
uniform vec3 uCool, uWarm, uSheet;
float dice(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n(vec2 p){ vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return texture(uDust, (i + f + .5) / 256.).r; }
float cloud(vec2 p){ return .5 * n(p) + .26 * n(p * 2.03 + 17.3) + .15 * n(p * 4.1 + 41.7) + .09 * n(p * 8.3 + 5.1); }

vec3 vivid(vec3 c, float k){ return max(vec3(0.), mix(vec3(dot(c, vec3(.33))), c, k)); }

// a small copy, enlarged without its pixels showing
vec4 soft(vec2 uv, float l){
  vec2 size = vec2(textureSize(uScene, int(l))), p = uv * size - .5, f = fract(p); p -= f;
  vec2 a = (1. - f) * (1. - f) * (1. - f) / 6., b = (4. - 6. * f * f + 3. * f * f * f) / 6., d = f * f * f / 6., c = 1. - a - b - d;
  vec2 g0 = a + b, g1 = c + d, h0 = (p - .5 + b / g0) / size, h1 = (p + 1.5 + d / g1) / size;
  return g0.y * (g0.x * textureLod(uScene, h0, l) + g1.x * textureLod(uScene, vec2(h1.x, h0.y), l))
       + g1.y * (g0.x * textureLod(uScene, vec2(h0.x, h1.y), l) + g1.x * textureLod(uScene, h1, l));
}

// GLITCH: now and then a few bands of the picture slip sideways
vec2 slip(vec2 uv, vec2 p){
  float beat = floor(uT * 1.4), on = step(.42, dice(vec2(beat, 3.))) * step(fract(uT * 1.4), .62), k = floor(uT * 11.) * on;
  float a = floor(p.y / 210. + dice(vec2(k, 1.)) * 9.), b = floor(p.y / 38. + dice(vec2(k, 2.)) * 9.);
  float x = (dice(vec2(a, k)) - .5) * step(.58, dice(vec2(a, k + 7.))) * 150. + (dice(vec2(b, k + 3.)) - .5) * step(.80, dice(vec2(b, k + 9.))) * 260.;
  return vec2(x * mix(.16, 1., on), 0.);
}
vec3 seen(vec2 s, vec2 p, vec2 off){
  vec2 q = (p - vec2(750., 920.)) / 900.;
  vec2 v = vec2(0.);
  // PRISM: every colour of the light is bent a little further than the one before
  v += uFx[1] * (q * (15. + 9. * dot(q, q)) + vec2(9., 3.) * sin(uT * .5 + q.y * 2.));
  v += uFx[3] * vec2(6. + off.x * .16, 0.);
  if (uFx[1] + uFx[3] <= 0.) return texelFetch(uScene, ivec2(gl_FragCoord.xy), 0).rgb;
  vec3 sum = vec3(0.), all = vec3(0.);
  for (int i = 0; i < 9; i++) {
    float t = float(i) / 8.;
    vec3 k = max(vec3(0.), 1. - abs(t - vec3(.10, .5, .90)) / .36);
    vec2 at = s + (off + v * (t - .5) * 2.) * uScale;
    sum += k * textureLod(uScene, vec2(at.x, uRes.y - at.y) / uRes, 0.).rgb; all += k;
  }
  return sum / all;
}

void main(){
  vec2 s = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y), uv = gl_FragCoord.xy / uRes;
  vec2 p = (s - uOff) / uScale, off = uFx[3] > 0. ? slip(uv, p) * uFx[3] : vec2(0.);
  vec3 c = seen(s, p, off);
  vec2 here = (s + off * uScale); here = vec2(here.x, uRes.y - here.y) / uRes;
  float metal = texture(uScene, here).a;

  if (uFx[2] > 0.) {                                      // ECHO: its outline again and again, growing away
    float ring = 0.; vec2 mid = vec2(759., 930.);
    for (int i = 0; i < 6; i++) {
      float z = float(i) + fract(uT * .22), k = 1. + z * .085;
      vec2 q = (mid + (p - mid) / k) * uScale + uOff;
      float a = textureLod(uScene, vec2(q.x, uRes.y - q.y) / uRes, 1.).a, e = 4. * a * (1. - a);
      ring = max(ring, smoothstep(.15, .9, e) * pow(1. - z / 6., 1.4) * smoothstep(0., .8, z));
    }
    ring *= (1. - metal) * uFx[2];
    vec3 tone = mix(uCool, uWarm, clamp(.5 + (p.x - 750.) / 1300., 0., 1.));
    c = mix(c + tone * ring * .55, c * (1. - ring * .55), uDay);
  }
  if (uFx[4] > 0.) {                                      // SMOKE: drifts up through the metal and takes its light
    vec2 q = p * .0021; float t = uT * .06;
    vec2 w = vec2(n(q * 1.3 + vec2(t, t * 1.4)), n(q * 1.3 + vec2(9.2 - t, 4.7 + t * 1.2)));
    float f = cloud(q * vec2(1.7, 1.25) + w * 2.1 + vec2(-t * .4, t * 2.1)), body = smoothstep(.34, .74, f);
    vec4 far = soft(uv, 7.), close = soft(uv, 5.);
    vec3 lit = vivid(far.rgb * 1.1 + close.rgb * 1.25, 1.9) + mix(uCool, uWarm, clamp(.5 + (p.x - 750.) / 1500., 0., 1.)) * .055;
    vec3 dark = lit * (.25 + 1.6 * f * f), pale = 1. - (1. - c) * .10 - .05 * (1. - f);
    c = mix(c, mix(dark, pale, uDay), body * mix(.70, .72, uDay) * uFx[4]);
  }
  if (uFx[0] > 0.) {                                      // HALO: bright metal lights the air around it
    vec4 a = soft(uv, 3.), b = soft(uv, 5.), d = soft(uv, 6.), e = soft(uv, 7.);
    vec3 tone = mix(uCool, uWarm, clamp(.5 + (p.x - 750.) / 1100., 0., 1.));
    vec3 g = vivid(max(a.rgb - .10, 0.) * .55, 1.5) + vivid(max(b.rgb * .5 + d.rgb * .6 + e.rgb * .7 - .11, 0.), 2.2) * mix(vec3(1.), tone * tone, .75);
    vec3 night = 1. - (1. - c) * exp(-g * 1.35 * uFx[0]);
    float air = (b.a * .9 + d.a * .8 + e.a * .6) * uFx[0];
    vec3 noon = mix(c, 1. - (1. - c) * exp(-air * 2.8), 1. - metal);
    c = mix(night, noon, uDay);
  }
  if (uFx[5] > 0.) {                                      // PRINT: a dot screen, light and black dots on the bare sheet
    const vec3 eye = vec3(.3, .55, .15);
    float cell = max(3., 3.7 * uPixel), a = .62; mat2 r = mat2(cos(a), -sin(a), sin(a), cos(a));
    vec2 g = r * s / cell, i = floor(g) + .5, m = transpose(r) * i * cell;
    vec3 k = textureLod(uScene, vec2(m.x, uRes.y - m.y) / uRes, log2(cell) - 1.).rgb;
    float l = dot(k, eye), L = dot(uSheet, eye), e = length(g - i), rim = .7 / cell;
    float up = clamp((l - L - .03) / (.97 - L), 0., 1.), down = clamp((L - .05 - l) / (L - .04), 0., 1.);
    float light = smoothstep(rim, -rim, e - .74 * sqrt(up)) * smoothstep(.02, .12, up), ink = smoothstep(rim, -rim, e - .76 * sqrt(down)) * smoothstep(.02, .12, down) * uDay;
    vec3 sheet = mix(c * .16 + .02, uSheet, uDay);
    c = mix(c, mix(mix(sheet, k / max(max(k.r, max(k.g, k.b)), .3) * .97, light), vec3(.07), ink), uFx[5]);
  }
  c += (dice(s + fract(uT) * 91.) - .5) / 255.;            // no bands in the soft light
  o = vec4(c, 1.);
}`;

  return { quad, paper, metal, glintV, glintF, post };
})();
