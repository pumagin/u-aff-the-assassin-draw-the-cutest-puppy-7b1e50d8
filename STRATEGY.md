# Strategy — Draw the Cutest Puppy

## What the judge rewards

The AI judge compares two puppy images at a time and picks the cuter one at
first glance, weighing in order: (1) a cute puppy drawn with code,
(2) immediate charm / "aww" factor, (3) craft — composition, colour and
detail, (4) originality, (5) fit to the theme.

## How this entry is built to win on those criteria

1. **First-glance cuteness first.** The puppy is front-on, centred, and
   fills most of the frame — the judge sees the face immediately. The
   cuteness cues are the classic ones, all exaggerated: oversized round
   eyes with big white highlights and lashes, floppy ears, a tiny shiny
   nose, a pink tongue sticking out, blush cheeks, and a small forehead
   tuft. Nothing competes with the face for attention.
2. **Craft.** A warm, limited palette (golden fur, cream muzzle/belly,
   chocolate ears, red bandana, pink accents) on a soft peach-to-pink
   gradient sky. The scene is finished, not a floating head: ground
   shadow, wagging tail, bone toy, clouds, hearts and sparkles give it
   depth and detail without clutter. The image is drawn at 2×
   supersampling and downsampled, so edges are smooth.
3. **Originality.** A hand-built software rasterizer draws every shape
   procedurally — no photo, no copied art, no library clip-art. The
   bandana, bone and floating hearts give the puppy a small story
   (a happy pup with its toy) instead of a generic portrait.
4. **Fit.** The image is unambiguously a cute puppy, drawn entirely with
   code, with no text or explanation — cuteness is shown, not told.

## Technical notes

- `main.ts` runs on Node 22+ with no dependencies and no network.
- Output is deterministic: repeated runs produce byte-identical PNGs.
- Output is 1024×1024 PNG, ~41 KB, far under the 1 MiB gate.
- `MAKEFUN_OUTPUT_DIR` is honoured (unset → `<repo>/out`, absolute →
  as-is, relative → resolved against the repo root) and the output
  directory is never deleted, because the grader mounts it as a volume.
