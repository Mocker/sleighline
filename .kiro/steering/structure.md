---
inclusion: always
---

# Structure steering — SLEIGHLINE

## Project layout

```
/
├── index.html            # entry page, HUD DOM lives here
├── public/
│   └── assets/           # GLBs, textures, and audio/ music MP3s (each listed in ASSETS.md)
├── src/
│   ├── main.ts           # boot, renderer, game loop ownership
│   ├── config.ts         # ALL tuning values, timing windows, scores
│   ├── input.ts          # unified keyboard/mouse/touch input
│   ├── sleigh.ts         # player sleigh: movement, boost, overheat
│   ├── track.ts          # track segments, recycling, scenery spawning
│   ├── pickups.ts        # bells, candy canes, chimney markers
│   ├── obstacles.ts      # drones, ice patches, collision
│   ├── hud.ts            # needle gauge, score, multiplier, timer
│   ├── audio.ts          # tiny WebAudio bleeps/bells (synthesized, no sfx files); owns the music lifetime
│   ├── music.ts          # recorded menu/gameplay loops and game-over sting, driven by run phase
│   └── state.ts          # run state machine: menu → racing → overheat? → done
├── .kiro/
│   ├── steering/         # this file and its siblings
│   ├── specs/            # created inside Kiro, one folder per feature
│   └── hooks/            # agent hooks (created inside Kiro)
├── ASSETS.md             # asset license ledger — update before adding assets
└── README.md
```

## Rules

- New gameplay systems get their own module from the list above (extend the
  list in this file when adding one) — never grow `main.ts` into the game.
- `state.ts` owns run flow; gameplay modules expose `update(dt, state)` and
  do not reach into each other's internals.
- DOM/HUD updates happen only in `hud.ts`.
- Names: files are lowercase, classes are PascalCase, tuning constants are
  SCREAMING_SNAKE_CASE in `config.ts`.
- Every spec in `.kiro/specs/` maps to the modules it touches in its
  design.md — if a task needs a module that isn't listed here, update this
  file in the same change.
