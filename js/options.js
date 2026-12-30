/* What can be chosen, the row of words that chooses it, and the address that keeps it. */
const Options = (() => {
  'use strict';
  const $ = id => document.getElementById(id), root = document.documentElement;
  const TYPES = ['Gothic', 'Drip', 'Thorn', 'Blade', 'Wing', 'Sigil'];
  const EFFECTS = ['Halo', 'Prism', 'Echo', 'Glitch', 'Smoke', 'Print'];
  const MARKS = { '★': 'star', '†': 'dagger', '♥': 'heart', '☾': 'moon', '⋈': 'butterfly', '◉': 'eye' };
  const FIRST = 'STELLA', MOST = 16;

  // what has been asked for, and what the labels say
  const want = { word: FIRST, form: 0, seed: 1, color: 0, day: 0, fx: 0, sound: 0 };
  let tell = () => {};

  /* ---- the word. Only what can be drawn stays: accents fall off, and a sign or an
     emoji that stands for an ornament becomes it */
  const SWAP = {};
  for (const [to, from] of Object.entries({
    '★': '*☆✦✧✩✪✫✬✭✮✯⭐🌟✨💫', '†': '+✝✞✟✚☦⚔🗡', '♥': '❤♡❣❥💖💗💓💘💝💕💞💔🖤🤍🤎💙💚💛🧡💜🩷🩵🩶', '☾': '☽🌙🌛🌜🌚🌑🌒🌘', '⋈': '🦋', '◉': '@👁👀🧿◎',
    "'": '’‘`´′', '-': '–—_~', '.': '•·●', ',': ';', '/': '\\|⁄', O: 'Øø', D: 'ÐðĐđ', L: 'Łł£', AE: 'Ææ', OE: 'Œœ', TH: 'Þþ', S: '$', E: '€', X: '×',
  })) for (const c of from) SWAP[c] = to;
  const draws = c => c === ' ' || c in ALPHABET;
  function clean(text) {
    let out = '';
    for (const c of text.replace(/<3/g, '♥')) out += draws(c) ? c : SWAP[c] || [...c.normalize('NFKD').toUpperCase()].filter(draws).join('');
    return [...out.replace(/ {2,}/g, ' ').replace(/^ /, '')].slice(0, MOST).join('');
  }

  /* ---- the address: #form-03-shader-07-fx-05-seed-02-word-liquid-chrome
     A sign inside a word is written as two hyphens and two letters. */
  const CODES = { '★': 'st', '†': 'da', '♥': 'he', '☾': 'mo', '⋈': 'bu', '◉': 'ey', '&': 'an', '!': 'ex', '?': 'qu', '.': 'do', ',': 'co', ':': 'cl', "'": 'ap', '-': 'hy', '/': 'sl', '=': 'eq' };
  const SIGNS = Object.fromEntries(Object.entries(CODES).map(([c, k]) => [k, c]));
  const two = n => String(n).padStart(2, '0');
  // the first three metals have the numbers of the posters: 01 to 03 in the dark, 06 to 04 in the light
  const shader = () => want.color < 3 ? (want.day ? 6 - want.color : 1 + want.color) : 1 + want.color * 2 + want.day;
  let written = '';
  function read() {
    const m = /^#form-0([1-6])-shader-(\d\d)(?:-fx-(\d\d))?(?:-seed-(\d\d))?(?:-word-([a-z0-9-]{1,99}))?$/i.exec(location.hash);
    if (!m) return;
    const n = clamp(+m[2], 1, COLORS.length * 2), word = clean((m[5] || FIRST).toLowerCase().replace(/--([a-z]{2})|-/g, (_, k) => k ? SIGNS[k] || '' : ' ')).trim();
    Object.assign(want, { form: m[1] - 1, color: n < 4 ? n - 1 : n < 7 ? 6 - n : (n - 1) >> 1, day: n < 7 ? +(n > 3) : (n - 1) % 2, fx: (+m[3] || 0) & 63, seed: +m[4] || 1, word: word || FIRST });
  }
  function write() {
    let a = `#form-0${want.form + 1}-shader-${two(shader())}`;
    if (want.fx) a += `-fx-${two(want.fx)}`;
    if (want.seed > 1) a += `-seed-${two(want.seed)}`;
    if (want.word !== FIRST) a += `-word-${[...want.word].map(c => c === ' ' ? '-' : CODES[c] ? `--${CODES[c]}` : c.toLowerCase()).join('')}`;
    written = a;
    try { location.replace(location.href.split('#')[0] + a); } catch { /* a sandbox may refuse */ }
  }
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* ---- the row. One line of words; each opens its own choices in the same place, only
     the ornaments stand under the word itself, where a phone's keyboard cannot cover them */
  const words = $('words'), field = $('word'), plus = $('specimen');
  const rows = { main: $('main') };
  let open = '', keyed = false;                            // keyed: opened from the keyboard, so the focus goes back
  function row(name, title, items, into = words) {
    const r = rows[name] = document.createElement('div');
    r.className = `row ${name}`; r.setAttribute('role', 'group'); r.setAttribute('aria-label', title);
    items.forEach(({ text = '', name: said, css, press, act }, i) => {
      if (i && into === words) r.append(document.createElement('i'));
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = text;
      if (said) b.setAttribute('aria-label', said);
      for (const k in css) b.style.setProperty(k, css[k]);
      b.addEventListener('click', act);
      b.pressed = press;
      r.append(b);
    });
    into.append(r);
  }
  const pick = (kind, value) => { if (want[kind] === value) return; want[kind] = value; if (kind === 'form') want.seed = 1; change(kind); };

  function show(name = '', focus = false) {
    const was = open;
    open = name; if (name) keyed = focus;
    for (const k in rows) rows[k].classList.toggle('on', k === (name || 'main') || (k === 'main' && name === 'word'));
    root.classList.toggle('choosing', !!name); root.classList.toggle('typing', name === 'word');
    label();
    if (name === 'word') { if (document.activeElement !== field) { field.focus({ preventScroll: true }); field.select(); field.setSelectionRange(0, field.value.length); } return; }
    if (was === 'word') field.blur();
    if (!focus) return;
    const to = name ? rows[name].querySelector('[aria-pressed=true]') || rows[name].querySelector('button') : was && rows.main.querySelector(`[data-row=${was}]`);
    if (to) to.focus();
  }
  function change(kind) { label(); write(); tell(kind); }

  function label() {
    const c = COLORS[want.color], [sheet, ink] = c.label[want.day];
    $('form').textContent = `Form 0${want.form + 1}`;
    $('shader').textContent = `Shader ${two(shader())}`;
    $('metal').textContent = c.name;
    $('title').textContent = `${want.word}, liquid chrome`;
    plus.firstElementChild.textContent = open || 'Specimen';
    plus.setAttribute('aria-label', open ? 'Back' : 'Specimen: draw it another way');
    root.dataset.light = want.day ? 'day' : 'night';
    root.style.setProperty('--sheet', sheet); root.style.setProperty('--ink', ink);
    document.querySelector('meta[name=theme-color]').content = sheet;
    field.placeholder = want.word;
    if (document.activeElement !== field) field.value = want.word;
    fill();
    for (const b of rows.main.querySelectorAll('[data-row]')) b.setAttribute('aria-expanded', b.dataset.row === open);
    $('light').setAttribute('aria-pressed', !!want.day);
    for (const k in rows) for (const b of rows[k].querySelectorAll('button')) if (b.pressed) b.setAttribute('aria-pressed', !!b.pressed());
  }

  /* ---- typing: the label is the field, and the rule under it fills up with the letters */
  const fill = () => { if (rows.word) rows.word.style.setProperty('--full', [...field.value].length / MOST); };
  let timer = 0, hint = 0;
  function tidy() {
    const at = field.selectionStart, v = field.value, w = clean(v);
    if (w === v) return;
    field.value = w;
    const c = clean(v.slice(0, at)).length;
    if (document.activeElement === field) field.setSelectionRange(c, c);
    if (w.length < v.length && !clean([...v].filter(c => c !== ' ').join(''))) say('A-Z 0-9');
  }
  function say(text) {                                     // a word of advice, in the empty field and where the specimen stands
    clearTimeout(hint); plus.firstElementChild.textContent = field.placeholder = text; hint = setTimeout(label, 1800);
  }
  function settle() {
    clearTimeout(timer);
    const w = clean(field.value).trim();
    if (w && w !== want.word) { want.word = w; want.seed = 1; change('word'); }
  }
  function typed(e) {
    if (!e || !e.isComposing) tidy();
    fill();
    clearTimeout(timer); timer = setTimeout(settle, 420);
    tell('key');
  }
  function insert(mark) {
    const a = field.selectionStart ?? field.value.length, b = field.selectionEnd ?? a, v = field.value;
    if ([...v].length - (b - a) >= MOST) return;
    field.value = v.slice(0, a) + mark + v.slice(b);
    field.setSelectionRange(a + 1, a + 1);
    typed();
  }

  function begin(heard) {
    tell = heard;
    row('word', 'Add an ornament', Object.entries(MARKS).map(([m, n]) => ({ text: m, name: `Add a ${n}`.replace('a eye', 'an eye'), act: () => insert(m) })), field.parentNode);
    row('type', 'Type', TYPES.map((t, i) => ({ text: t, press: () => want.form === i, act: () => pick('form', i) })));
    row('color', 'Color', COLORS.map((c, i) => ({ name: c.name, css: { '--night': c.bead[0], '--day': c.bead[1] }, press: () => want.color === i, act: () => pick('color', i) })));
    row('vfx', 'Visual effects', EFFECTS.map((t, i) => ({ text: t, press: () => want.fx >> i & 1, act: () => { want.fx ^= 1 << i; change('fx'); } })));
    row('sfx', 'Sound', Sound.NAMES.map((t, i) => ({ text: t, press: () => want.sound === i, act: () => { want.sound = i; label(); tell('sound'); } })));

    for (const b of rows.main.querySelectorAll('[data-row]')) b.addEventListener('click', e => { show(open === b.dataset.row ? '' : b.dataset.row, !e.detail); tell('open'); });
    $('light').addEventListener('click', () => { if (open === 'word') { show(); tell('fit'); } want.day = 1 - want.day; change('day'); });
    plus.addEventListener('click', e => { if (open) { show('', !e.detail); tell('open'); } else { want.seed = want.seed % 99 + 1; change('seed'); } });
    // the names of the colours, while they are looked at
    const name = e => { const i = [...rows.color.querySelectorAll('button')].indexOf(e.target); $('metal').textContent = COLORS[i < 0 || e.type === 'pointerout' || e.type === 'focusout' ? want.color : i].name; };
    for (const k of ['pointerover', 'pointerout', 'focusin', 'focusout']) rows.color.addEventListener(k, name);

    field.addEventListener('focus', () => { if (open !== 'word') { show('word'); tell('open'); } });
    field.addEventListener('input', typed);
    field.addEventListener('compositionend', () => typed());
    field.addEventListener('blur', () => { tidy(); settle(); label(); });
    field.addEventListener('keydown', e => {
      if (e.isComposing) return;
      if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); settle(); show('', keyed); tell('open'); }
    });
    // an ornament goes in where the caret stands, so the field keeps it
    rows.word.addEventListener('pointerdown', e => { if (document.activeElement === field) e.preventDefault(); });

    const KEYS = { w: 'word', t: 'type', c: 'color', v: 'vfx', s: 'sfx' };
    addEventListener('keydown', e => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.target === field) return;
      const k = e.key.toLowerCase(), inside = document.activeElement.closest?.('.row');
      if (k === 'escape') { if (open) { show('', !!inside); tell('open'); } return; }
      if ((k === 'arrowleft' || k === 'arrowright') && inside) {
        const all = [...inside.querySelectorAll('button')], i = all.indexOf(document.activeElement);
        all[(i + (k === 'arrowleft' ? -1 : 1) + all.length) % all.length].focus(); e.preventDefault(); return;
      }
      if (e.repeat) return;
      if (KEYS[k]) { e.preventDefault(); show(open === KEYS[k] ? '' : KEYS[k], true); tell('open'); } else if (k === 'l') $('light').click(); else if (k === 'n' && !open) plus.click();
    });
    addEventListener('hashchange', () => { if (location.hash === written) return; written = location.hash; read(); label(); tell('address'); });
    show();
  }

  read();
  return { want, begin, close: () => { if (open) { show(); tell('fit'); } }, isOpen: () => open, clean };
})();
