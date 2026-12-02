# Tiny Arcade

A personal collection of tiny, cute browser games, played mostly on an iPhone. It's one Vercel
link and one Home Screen app, with one folder per game. The GitHub repo is still named `emoji-hunt`
(it began as that single game); the arcade's name is **Tiny Arcade**.

**This is a personal project.** It has nothing to do with Event Logic / Threadcode.
Never use a work email for git here. The repo's git identity is set locally
(`git config user.email`) to the owner's personal email. Claude can't push to `main` from this
machine (a global hook blocks it), so the owner pushes with `! git push origin main`.

## Stack: deliberately tiny

- Plain HTML + CSS + JavaScript (ES modules). **No framework, no bundler, no build step.**
- Everything the browser loads lives in `site/`. Vercel serves that folder as is.
- The only dev dependencies are `serve` (local preview) and `@playwright/test` (checks).
- No runtime dependencies or CDNs.
- **Always use absolute paths** (`/shared/kit.js`, `/emoji-hunt/game.js`), never relative ones,
  so pages work with or without a trailing slash.

## Layout

```
site/                      ← deployed as is (Vercel outputDirectory)
  index.html               ← arcade home: one card per game, shows saved bests
  manifest.webmanifest     ← ONE Home Screen app for the whole arcade (start_url "/")
  icons/                   ← arcade icons (npm run icons)
  shared/
    kit.js                 ← seeded random, saves, generated sound, confetti, floating text,
                              fly-to-tray, overlay card, zoom lock
    base.css               ← pastel background, glass, HUD, tray + slots, buttons, overlay card,
                              🎮 Games menu sheet
    games.js               ← THE list of games (name, emoji, tagline, tile colour, progress text).
                              Builds the home page cards and the in-game 🎮 Games menu.
  emoji-hunt/              ← index.html, style.css (game-only), game.js
  night-sky/               ← index.html, style.css (game-only), game.js
  snack-snake/             ← index.html, style.css (game-only), game.js
  dragon/                  ← index.html, style.css (game-only), game.js
tests/                     ← one spec per game + arcade.spec.js (home page)
tools/make-icons.js        ← `npm run icons` renders site/icons/ (Apple emoji on macOS)
playwright.config.js       ← iPhone 14 screen + touch, in Chromium (WebKit crashes on this macOS)
vercel.json                ← static deploy of site/, trailingSlash
```

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Serves `site/` on port 5173. It prints a **Network** URL; open that on the iPhone (same Wi-Fi). |
| `npm test` | All Playwright checks on an emulated iPhone 14 (Chromium). It starts its own server. |
| `npm run icons` | Re-renders the arcade icons. |

Deploys happen on Vercel automatically on every push to `main` (live: emoji-hunt-two.vercel.app).

## Adding a new game (checklist)

1. Create `site/<slug>/` with `index.html`, `style.css` and `game.js`. Copy the structure of
   `night-sky/`: link `/shared/base.css` first, import from `/shared/kit.js`, and keep the shared
   markup (`#board`, `#fx`, `#hud`, `#tray`/`#targets`, `#menu` with an `a.back` to `/`, and
   `#overlay` with `#ov-emoji #ov-title #stars #ov-text #next #home`).
2. Give it its own save prefix: `makeStore('<xx>.')`. Taken: `eh.` (Emoji Hunt), `ns.` (Night
   Sky), `ss.` (Snack Snake), `dg.` (Save the Dragon).
3. Add an entry to `GAMES` in `site/shared/games.js` (this puts it on the home page and in every
   game's 🎮 Games menu), call `mountGameMenu('<slug>')` in the game, and add the slug to `GAMES`
   in `tests/arcade.spec.js`.
4. Add `tests/<slug>.spec.js` and document the game's rules and hooks below.
5. Taps register on `pointerdown` (instant on iPhone, and the tests can tap moving things).

Players never need to know URLs: the home page lists every game, and each game's start screen
has "← Arcade" (top left) and "🎮 Games" (top right, a sheet to jump to any other game).

## Shared design rules (every game)

- **Light, pastel and cute. No dark themes** (owner decision 2026-12-02). Night Sky is a soft
  twilight (lavender → pink → peach), not a black sky.
- **iPhone first:** portrait, respect `env(safe-area-inset-*)`, no pinch zoom (`lockZoom()`),
  tap targets ≥ 44px.
- **Motion everywhere, but smooth:** animate only `transform` and `opacity`, use one
  `requestAnimationFrame` loop, and respect `prefers-reduced-motion`.
- **Rewarding feedback:** pop + confetti + chime on success, a gentle shake on a miss, and stars
  at the end.
- **Not endless without stakes** (owner decision): every game has lives, a finite set of levels,
  or a daily challenge.
- Save progress in `localStorage` only. There is no backend.

## Game: Emoji Hunt (`/emoji-hunt/`, saves `eh.`)

Drifting emojis; find the 3 shown in the tray.

- **Run (Play):** levels 1, 2, 3, … with 3 hearts. Time running out costs a heart and the
  level is retried. Every 5th level cleared gives a heart back (max 3). 0 hearts = run over;
  the best level cleared is the score to beat. A wrong tap costs 2s; two finds within 3s
  give +2s. One 💡 hint per level. Difficulty keeps rising until about level 18.
- **📅 Daily challenge:** 5 rounds (difficulty of levels 4, 6, 8, 10, 12), the same for
  everyone on a given local date (seeded by day number, day 1 = 2026-12-01). A stopwatch
  runs; a wrong tap adds 3s; no hints. One official try per day, so after it the button
  shows the result. Share sends coloured squares per round (🟩 <7s, 🟨 <14s, 🟥 slower).
- Keep the full emoji set (owner decision).

Test contract (keep stable; update `tests/emoji-hunt.spec.js` in the same change):
- `?seed=<n>` makes layout and targets deterministic (it also replaces the daily day number).
- `?time=<seconds>` overrides the run's time per level.
- `#board` holds `<button data-emoji="🍩">`; `#targets` holds `[data-target]` with `data-found`.
- `body[data-state]`: `menu`, `playing`, `level-complete`, `level-failed`, `run-over`,
  `round-complete` (daily, between rounds), `daily-done`. `body[data-mode]`: `run` | `daily`.
- `#start` starts a run, `#daily` starts or shows today's challenge, `#level` shows
  `Level <n>` / `Daily <round>/5`, `#lives[data-lives]` 0..3, `#next` overlay main button,
  `#home` back to the menu.

## Game: Night Sky Seeker (`/night-sky/`, saves `ns.`)

Things hide in a twilight sky. Each one slowly glows, then fades to almost invisible (each on its
own rhythm). Find the ones in the tray before the sun comes up.

- **10 nights.** Clear a night to unlock the next one. Stars 1–3 by time left (>50% = 3,
  >20% = 2). Total ★ out of 30 shows on the menu and the arcade card.
- Night *n*: 3 targets (4 from night 4, 5 from night 8), `3 + 2n` decoys, smaller and fainter
  things each night, `45 − n` seconds. A wrong tap costs 3s.
- Time running out = sunrise: the missed things glow pink and the night can be retried.
- Twinkling star canvas + occasional shooting star; the sky warms up in the last 8 seconds.

Test contract (keep stable; update `tests/night-sky.spec.js` in the same change):
- `?seed=<n>` and `?time=<seconds>` as in Emoji Hunt.
- `#nights` holds `button[data-night="1..10"]`; locked nights are `disabled`.
- `#board` holds `<button data-thing="🚀">`; `#targets` holds `[data-target]` with `data-found`.
- `body[data-state]`: `menu`, `playing`, `night-complete`, `night-failed`.
- `#night` shows `Night <n>`, `#next` overlay main button, `#home` back to the nights.

## Game: Snack Snake (`/snack-snake/`, saves `ss.`)

A cute snake (round mint→sky body, blinking eyes, pink cheeks, a flicking tongue) on a pastel
checkered garden, 15 columns wide, filling the screen below the HUD (no tray, no arrow pads).

- **Steering = follow your touch** (owner request): touch anywhere and the snake heads for that
  cell; hold and drag and it follows the finger; let go and it finishes going to the last touched
  cell, then carries on straight. A pulsing pink ring marks the target. At each step it moves
  along the axis with the bigger distance, never reverses into itself, takes the other way toward
  the target if the first would bonk, and turns sideways if the target is directly behind.
  Arrow keys / WASD also steer (and clear the touch target).
- Each snack = +1 and one segment longer. Every 5th snack is a golden ⭐ worth +5 that blinks
  and disappears after 6 seconds. It speeds up with every snack (150 ms per step, down to 70).
- Bonking a wall or its own tail ends the game (😵 eyes). A U-turn straight back is ignored.
  Best score is saved.
- **Shimmery and sparkly from the start** (owner request): a candy-rainbow ripple (pink, lilac,
  sky, mint, lemon) runs down the body, with a soft glow, glints, pastel sparkles and glitter
  behind the tail.
- **The longer it grows, the more golden and sparkly it gets** (owner request): colour blends
  towards a shimmering gold from length 4 to 26, with a golden glow and twinkling sparkles.
  Milestones at length 12 "Shiny! ✨", 20 "Golden! 🌟", 27 "Royal snake! 👑"; fully golden
  = a tiny crown.
- Canvas emoji take the current fill's transparency, so set a solid `fillStyle` before `fillText`.

Test contract (keep stable; update `tests/snack-snake.spec.js` in the same change):
- `?seed=<n>` deterministic snacks; `?step=<ms>` fixed speed; `?grow=<n>` starts n segments
  longer (to preview the golden look).
- The first snack is always 3 cells straight ahead, so a new game scores 1 without input.
- `#score` = the number, `#board[data-dir]` = `up|down|left|right`, `#board[data-target]` = `x,y` of
  the touched cell, and `#board[data-cell|data-ox|data-oy]` give the grid geometry so tests can
  turn a cell into a screen point.
- `body[data-state]`: `menu`, `playing`, `game-over`. `#next` = Play again, `#home` = menu.

## Game: Save the Dragon (`/dragon/`, saves `dg.`)

A chubby pastel-lilac dragon, drawn on canvas (not the 🐉 emoji): flapping pink wings, golden
horns, big shiny eyes, blush, a heart-tipped tail. It sits in the middle of the meadow; tiny
villains (👾 👻 🦇 🦂, and 😈 from wave 3, which takes two hits) creep in from every edge.

- **Tap where a villain is** and the dragon turns its head that way and breathes a fireball
  (hold and drag to keep breathing; one fireball per 0.22s).
- A villain that reaches the dragon = a hit: −1 💗 (of 5), "Ouch!", shake. **It turns redder with
  every hit** (owner request) and looks worried (brow + sweat drop) when badly hurt. 0 💗 = it
  faints (game over). Every 15 villains chased away heals 1 💗.
- Waves: a new wave every 10 villains; villains get faster, come more often and zig-zag.
- Best score (villains chased away) is saved.
- Owner idea, not built (2026-12-02): eating villains, growing, laying eggs, an army of dragons.
  Recommended as a separate, calmer game instead of adding it here.

Test contract (keep stable; update `tests/dragon.spec.js` in the same change):
- `?seed=<n>` deterministic villains; `?speed=<x>` multiplies villain speed and spawn rate.
- The first villain always comes straight from the right, 0.8s after the start.
- `#health[data-health]` 0..5, `#score`, `#wave` = `Wave <n>`.
- `body[data-state]`: `menu`, `playing`, `game-over`. `#next` = Save it again, `#home` = menu.
