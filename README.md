# SLEIGHLINE — a REDLINE reimagining for Kiroween 2026

**Working title:** SLEIGHLINE
**Category:** Kiroween 2026 (Devpost) — **Costume Contest**
**Deadline:** Friday, December 4, 2026, 2:00 PM PT
**Built with:** Kiro IDE (spec-driven development, steering docs, agent hooks)
**Stack:** TypeScript + Three.js + Vite — one web build for desktop and mobile

## The pitch

> SLEIGHLINE is a new arcade racer built in Kiro for Kiroween's Costume Contest.
> It reimagines REDLINE — my retro racing game about living on the redline —
> in a full Christmas costume: the car is now the last human Santa's sleigh on a
> neon Christmas Eve run, and the redline is the AI speed governor of the NICE™
> delivery algorithm that you're not supposed to cross. Same obsession with the
> redline, new controls: no gear-mashing — you steer, and you fire your boost
> *on the beat*, in the sweet spot, or you overheat.

## The story in one line

The NICE™ algorithm routes every delivery by drone and has flagged Santa as
obsolete. You're the last human courier. Make every delivery before the List
closes — and prove the algorithm wrong.

## How to play

The sleigh **auto-accelerates**. You have exactly two inputs, identical on
keyboard, mouse, and touch:

| Action | Keyboard / mouse | Touch |
| --- | --- | --- |
| Steer | A / D or ← / →, or move mouse | Drag, or hold left / right side |
| Boost / Drop present | Space (or click the button) | Big ACTION button |

### The core loop (2–3 minute runs)

1. **Ride the line.** A dash needle sweeps toward the redline. Fire boost when
   the needle is in the **sweet spot** just below red for a Perfect Boost.
   Too early = weak boost. In the red = overheat, you shed speed and coal.
2. **Deliver.** Chimneys on the route are marked. Press the same ACTION button
   while passing a marked chimney to drop a present. Deliveries are the score
   that matters — speed alone doesn't win.
3. **Collect the beat.** Bells and candy canes sit on the racing line. Grabbing
   them refills boost meter and keeps your rhythm multiplier alive.
4. **Dodge.** Enforcement drones and ice patches break your line and your
   multiplier. The run ends when the List timer closes — deliver as much as
   you can before it does.

## Design pillars (the short version — full version in `.kiro/steering/`)

- **The redline is the game.** Timing around it replaces shifting. Never add
  a mechanic that competes with it.
- **Two inputs, everywhere.** If a feature needs a third input, it doesn't ship.
- **Readable at a glance.** Neon night, warm gold deliveries, red = danger.
  A judge should understand the game from a 10-second GIF.
- **Light enough for a phone browser.** Low-poly, small GLBs, no build-time
  asset monsters. 60 fps on a mid-range phone beats visual clutter.

## Sound and music

Sound effects are synthesized in code (WebAudio). Music is three generated
MP3 tracks in `public/assets/audio/`: a menu loop, a gameplay loop, and a
game-over sting. Music starts after the first key press or tap (browsers block
autoplay), follows the run phase, pauses when the tab is hidden, and is
silenced by the SOUND toggle. Volumes and fade time live in `src/config.ts`.

## Run it locally

> The scaffold is generated in Kiro from the specs in `.kiro/specs/`.
> Once scaffolded:

```bash
npm install
npm run dev      # local dev server
npm run build    # production build to dist/
```

Deployed as a static site (GitHub Pages or Cloudflare Pages). No backend,
no accounts, no network calls during play. High score lives in localStorage.

## How Kiro was used

*(Filled in as the build proceeds — this section is part of the submission.)*

- **Steering docs** (`.kiro/steering/`) seeded before the first line of code:
  product, tech, structure, and asset-licensing rules that every Kiro
  interaction loads automatically.
- **Spec-driven development:** the game is built from specs created inside
  Kiro (`requirements.md → design.md → tasks.md`), executed task by task.
- **Agent hooks:** *(to add — e.g. a build-log hook that records what each
  spec task changed, which feeds this section.)*
- **Vibe coding:** reserved for small copy, color, and HUD tweaks only.

## Originality & disclosure

- This repository is a **new project**, created December 3, 2026, inside the
  Kiroween submission period (Oct 30 – Dec 4, 2026).
- Its *design* is inspired by REDLINE, the author's own racing game created in
  November 2026 (also inside the submission period) for Game Off 2026.
  **No REDLINE code is copied into this repo** — all code here is original and
  written during Kiroween, with Kiro.
- Third-party libraries and assets are used under their licenses and are
  listed, with attribution, in [ASSETS.md](ASSETS.md). The MIT license in
  this repo covers this project's own code, not third-party assets.

## License

MIT — see [LICENSE](LICENSE). Third-party assets keep their own licenses;
see [ASSETS.md](ASSETS.md).
