# mejalssigilism

Any word in dripping liquid chrome, from blackletter to cyber sigil. An interactive type poster that is drawn live in the browser, with no libraries, no build step, and no image or sound files.

## Open it

Open `index.html` in a browser, or put this folder on any static host such as GitHub Pages. It needs WebGL 2; without it, the page shows a plain, still version.

## Use it

Drag the metal to pull it, tap it to send a ripple through it. Everything else is in the line of words at the bottom.

| Word | Key | What it changes |
| --- | --- | --- |
| Word | W | The word itself: up to 16 characters, A to Z, digits, punctuation and six ornaments |
| Type | T | Gothic, Drip, Thorn, Blade, Wing, Sigil |
| Color | C | Mercury, Onyx, Chrome, Gold, Blood, Venom, Violet, Petrol, Rose, Ice |
| Light | L | A dark or a light sheet |
| VFX | V | Halo, Prism, Echo, Glitch, Smoke, Print, alone or combined |
| SFX | S | Liquid, Glass, Bell, Forge, Ritual; off until one is chosen |
| + Specimen | N | Another drawing of the same word |

`Esc` closes a row of choices.

The address keeps the design, so it can be bookmarked or shared, for example `index.html#form-05-shader-13-fx-01-word-angel`. The sound is not part of it.

## Files

| File | What it does |
| --- | --- |
| `js/letters.js` | The two original wordmarks, traced as curves |
| `js/gothic.js`, `js/alphabet.js` | Blackletter outlines, and the skeleton of every other character |
| `js/hand.js` | Writes any word in one of the six letterforms |
| `js/field.js` | Turns a drawing into the height map that the metal is lit from |
| `js/shaders.js` | The metal, the paper, the glints and the visual effects |
| `js/colors.js` | The colour templates |
| `js/mercury.js` | Pulling, ripples and falling drops |
| `js/sound.js` | The sound sets |
| `js/options.js` | What can be chosen, the row of words, and the address |
| `js/main.js` | Layout, drawing and input |

## Fonts

The small print uses a cut-down version of Archivo, and the blackletter is converted from UnifrakturCook and New Rocker. All three are under the SIL Open Font License 1.1: see [OFL.txt](OFL.txt).
