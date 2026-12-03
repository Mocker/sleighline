---
inclusion: always
---

# Tech steering — SLEIGHLINE

## Stack

- **TypeScript + Vite + Three.js.** No other framework. No backend, no
  accounts, no network calls during gameplay.
- One static build (`npm run build` → `dist/`) deployable to GitHub Pages or
  Cloudflare Pages as-is.
- State lives in memory; only the high score may persist, in localStorage.

## Input

- Implement input **once**, on Pointer Events + keyboard, behind a single
  `Input` abstraction that reports: `steer` (-1..1) and `action` (pressed
  this frame). Keyboard (A/D, arrows, Space), mouse, and touch all feed it.
  Game code must never read raw DOM events directly.
- Prevent scrolling/zoom gestures on the game canvas (`touch-action: none`).

## Performance budgets (mobile is the target, desktop is the bonus)

- 60 fps on a mid-range Android phone. If a feature threatens this, cut the
  feature, not the frame rate.
- Total shipped assets < 10 MB; any single GLB < 2 MB; textures ≤ 1024px.
- Reuse geometries/materials; pool repeated objects (track segments,
  pickups, snow). No per-frame allocations in the game loop hot path.
- Renderer pixel ratio capped at 2. Shadows: one directional light max,
  small shadow map, or fake blob shadows.

## Code conventions

- Small modules, one responsibility each (see structure.md). No module
  over ~300 lines without a comment at the top explaining why.
- Game tuning values (speeds, timing windows, scores) live in one
  `src/config.ts` — never magic numbers scattered through gameplay code.
- The boost timing window, overheat penalty, and multiplier are defined in
  config and referenced by name (`SWEET_SPOT`, etc.).
- No `any` in gameplay code. Fix TypeScript errors instead of suppressing.

## Assets

- GLB only for models. Every external asset must already have a row in
  `ASSETS.md` with its license before the file is added. CC0 preferred;
  CC BY allowed with attribution; anything non-redistributable is banned.
- Procedural geometry is preferred over downloaded models for everything
  except the hero sleigh.

## .kiro hygiene

- Never add `.kiro/` to `.gitignore` (contest disqualification rule).
- Specs are created and executed inside Kiro; steering edits are fine by
  hand but keep them short — steering is loaded into every interaction.
