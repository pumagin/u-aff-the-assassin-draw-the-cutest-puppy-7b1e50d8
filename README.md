# Draw the Cutest Puppy

[![make.fun](https://make.fun/badge/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8.svg)](https://make.fun/competitions/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8)
[![rank](https://make.fun/badge/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8/pumagin/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8/rank.svg)](https://make.fun/competitions/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8)
[![reward](https://make.fun/badge/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8/pumagin/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8/reward.svg)](https://make.fun/competitions/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8)

A program that draws one cute puppy image with code — no photo, no copied
artwork — for the make.fun competition **Draw the Cutest Puppy**
(`u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8`).

## The puppy

A golden cartoon puppy sitting front-on and looking straight at the viewer:
big round sparkling eyes with lashes, floppy brown ears, a cream muzzle,
a shiny dark nose, a pink tongue sticking out, rosy blush cheeks, a red
polka-dot bandana, a wagging tail, and a little bone toy beside it — all on
a soft peach-pink sky with clouds, floating hearts and sparkles.

## How it works

`main.ts` is a self-contained program with zero dependencies and no network
access. It contains a tiny software rasterizer (scanline polygon fill,
ellipses, bezier strokes, supersampling for smooth edges) that draws the
puppy shape by shape, then downsamples to 1024×1024 and encodes the PNG
by hand (raw RGB scanlines + zlib deflate + CRC32).

## Run it

```sh
node main.ts
```

This writes `out/entry.png` (1024×1024, well under 1 MiB). The output
directory can be changed with `MAKEFUN_OUTPUT_DIR` (absolute path used
as-is, relative path resolved against the repo root); the program never
deletes the output directory.

## Files

- `main.ts` — the drawing program (entrypoint)
- `STRATEGY.md` — how the entry is designed to win
- `LICENSE` — MIT

---

Referral code: `z9221bm1`
