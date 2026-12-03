---
inclusion: always
---

# Product steering — SLEIGHLINE

## What this is

SLEIGHLINE is a browser arcade racer built for Kiroween 2026 (Costume
Contest), deadline **Dec 4, 2026, 2:00 PM PT**. It reimagines the author's
REDLINE (a retro racer about living on the redline) in a Christmas costume:
the player is the last human Santa, racing a sleigh through a neon Christmas
Eve city against the NICE™ delivery algorithm's speed governor.

## Core loop (never break this)

1. The sleigh auto-accelerates. The player only **steers** and uses **one
   ACTION button**.
2. A dash needle sweeps toward the redline. ACTION in the sweet spot just
   below red = Perfect Boost. ACTION in the red = overheat (speed loss, coal
   penalty). ACTION early = weak boost.
3. ACTION is also how presents are dropped on marked chimneys — context
   decides which. Deliveries are the primary score.
4. Bells/candy canes on the racing line refill boost and grow a rhythm
   multiplier. Drones and ice break the multiplier.
5. A run lasts 2–3 minutes, ending when the List timer closes.

## Hard constraints

- **Two inputs total**, identical across keyboard, mouse, and touch.
  Any feature needing a third input is out of scope.
- **No Shift-key mechanics.** The original game's gear-shifting is gone;
  timing the boost replaces it.
- **Original code only.** Design reference to REDLINE is fine; never copy
  REDLINE code, and never import code from the author's other projects.
- **Scope is the deadline.** Must-ship: one track, sleigh, steering, rhythmic
  boost, chimney deliveries, pickups, obstacles, HUD, start/game-over flow,
  deployable static build. Everything else is a stretch goal and must be
  implemented only after all must-ship tasks pass.
- Runs must be playable start-to-finish with no console errors on desktop
  Chrome and a mid-range Android phone browser.

## Tone and look

Neon night city, warm gold for anything good (deliveries, pickups), red only
for danger (redline, drones, overheat). Playful, a little defiant — Santa vs.
the algorithm — never horror, never cluttered. UI text is short and punchy.

## Success criteria

A judge who has never seen the game understands it in 10 seconds, finishes a
run in under 3 minutes, and can play the exact same build on their phone.
