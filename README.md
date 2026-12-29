# Burn It

The text you keep rereading. Set fire to it.

**Try it: https://keth14.github.io/burn-it/**

- Use a screenshot, write the words yourself, or start with the made-up chat.
- Press and hold the paper: it catches from that exact spot, creeps along as a thin glowing edge with small flames, and drops flakes of ash.
- Pick your flame: kitchen, long or wax match; pocket, candle or flip-top lighter.
- Or crumple the page and throw it: away (into the bin, if you can), off either side, or at the glass. Set power and angle, or just flick.
- Every burn is filmed with its crackle. Save the video when it is gone.

Everything stays on your device. Burning a picture here does not delete the original from your phone.

## Run it

Serve the folder with any static server, for example `python3 -m http.server`.

## How it works

Fire spreads cell by cell over a grid of "fibres" with uneven toughness, which is why no two edges match. WebGL draws the charring sheet and the flames; the sound is generated in the browser.

Crumpling and throwing use three.js (MIT, in `vendor/`). MIT licence. Fonts keep their own (SIL OFL).
