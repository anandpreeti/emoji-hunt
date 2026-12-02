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
    dragon-art.js          ← drawDragon(): the chubby pastel dragon (Save the Dragon, Dragon Nest)
    games.js               ← THE list of games (name, emoji, tagline, tile colour, progress text).
                              Builds the home page cards and the in-game 🎮 Games menu.
  emoji-hunt/              ← index.html, style.css (game-only), game.js
  night-sky/               ← index.html, style.css (game-only), game.js
  snack-snake/             ← index.html, style.css (game-only), game.js
  dragon/                  ← index.html, style.css (game-only), game.js
  dragon-nest/             ← index.html, style.css (game-only), game.js
  vine-prince/             ← index.html, style.css (game-only), game.js, art.js (prince + princess)
  cake-stack/ kitty-cafe/ penguin-slide/ bubble-bath/ garden-friends/
                           ← index.html, style.css (game-only), game.js, art.js (drawn characters)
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
   Sky), `ss.` (Snack Snake), `dg.` (Save the Dragon), `dn.` (Dragon Nest), `vp.` (Vine Prince), `cs.` (Cake Stack), `kc.` (Kitty Café),
   `ps.` (Penguin Slide), `bb.` (Bubble Bath), `gf.` (Garden Friends).
3. Add an entry to `GAMES` in `site/shared/games.js` (this puts it on the home page and in every
   game's 🎮 Games menu), call `mountGameMenu('<slug>')` in the game, and add the slug to `GAMES`
   in `tests/arcade.spec.js`.
4. Add `tests/<slug>.spec.js` and document the game's rules and hooks below.
5. Taps register on `pointerdown` (instant on iPhone, and the tests can tap moving things).

Players never need to know URLs: the home page lists every game, and each game's start screen
has "← Arcade" (top left) and "🎮 Games" (top right, a sheet to jump to any other game).
Both show the games **two per row** in the order of `GAMES`, with **Snack Snake and Penguin Slide
on the first row, then Vine Prince** (owner decision 2026-12-03); the sheet scrolls when it's long.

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
**A big 👹 boss takes 5 hits** (owner request): bigger and slower, with 5 health dots above it;
one arrives at the start of every wave from wave 3, and it's worth 5 points.

- **Tap where a villain is** and the dragon turns its head that way and breathes a fireball
  (hold and drag to keep breathing; one fireball per 0.22s).
- A villain that reaches the dragon = a hit: −1 💗 (of 5), "Ouch!", shake. **It turns redder with
  every hit** (owner request) and looks worried (brow + sweat drop) when badly hurt. 0 💗 = it
  faints (game over). Every 15 villains chased away heals 1 💗.
- Waves: a new wave every 10 villains chased away (bosses count as one); villains get faster, come more often and zig-zag.
- Score = points (villains 1, boss 5); healing every 15 villains chased away. Best score is saved.
- The owner's "eat, grow, lay eggs, dragon army" idea became its own game: Dragon Nest.

Test contract (keep stable; update `tests/dragon.spec.js` in the same change):
- `?seed=<n>` deterministic villains; `?speed=<x>` multiplies villain speed and spawn rate;
  `?boss=1` makes the first villain a boss.
- The first villain always comes straight from the right, 0.8s after the start.
- `#health[data-health]` 0..5, `#score`, `#wave` = `Wave <n>`.
- `body[data-state]`: `menu`, `playing`, `game-over`. `#next` = Save it again, `#home` = menu.

## Game: Dragon Nest (`/dragon-nest/`, saves `dn.`)

The owner's idea ("eat villains, grow big, lay eggs, army of dragons"); Claude filled in the rules.
The same drawn dragon (lilac mom; babies in mint / peach / sky / lemon) and a twig nest.

- **Touch where the dragon should go** (hold and drag to lead it). It **eats** any villain it
  touches and gets chubbier; a ring around it fills up. After 4 villains it **lays an egg** in the
  nest ("Plop! 🥚") and slims back down.
- Eggs wobble, crack and **hatch after 4 seconds** into a baby dragon. Babies circle the nest and
  puff a little fireball at the nearest villain in range (every 2s, range 120px).
- **Villains can hurt the babies** (owner request: otherwise too easy). Each baby has 2 hearts:
  a bump = "Ow! 🥺" (it looks hurt), a second = "Oh no! 💔" and the baby is lost (no longer counts
  for the goal). **Hunters** glow red and go for the nearest baby instead of the nest, walking
  past the nest (15% of villains on level 1, then 36%, 44%, 52%, 60%; 25% faster).
- Villains walk to the nest; one that reaches it = −1 of the nest's 3 ❤️. 0 = "The nest was
  raided!" and the level is retried.
- **5 levels**: hatch 2, 3, 4, 5, 6 babies (villains faster and more frequent each level). Clear a
  level to unlock the next. Stars by nest hearts left (3 = 3★). Level 5 = "The dragon army is
  complete!".

Test contract (keep stable; update `tests/dragon-nest.spec.js` in the same change):
- `?seed=<n>`; `?speed=<x>` villain speed + spawn rate; `?eat=<n>` villains per egg (default 4);
  `?hatch=<s>` hatch time (default 4); `?hunt=1` every villain hunts babies; `?goal=<n>` babies
  needed. The first villain always comes from the right.
- `#levels` holds `button[data-level="1..5"]` (locked = `disabled`); `#nest[data-hearts]` 0..3,
  `#babies` (alive), `#goal`, `#board[data-growth]`, `#board[data-lost]` (babies lost this level).
- `body[data-state]`: `menu`, `playing`, `level-complete`, `level-failed`.

## Game: Vine Prince (`/vine-prince/`, saves `vp.`)

The owner's idea ("a prince on a vine, villains on the vine, he finds her slippers, necklace,
ring and eventually the princess"); Claude filled in the rules.

- The prince and princess are **drawn on canvas, not emoji** (owner request): a cute chibi prince
  with his whole body in white (white coat, gold crown/belt/buttons, pastel-blue sash, lilac cape,
  boots; arms and legs move as he climbs) and a princess in a white ball gown (golden hair, tiara,
  pink ribbon, waving). Both are in `vine-prince/art.js`; the menu shows them together.
- He climbs **3 magic vines** by himself (wavy vines, leaves, buds, drifting clouds).
  **Tap a vine and he jumps straight onto it** (owner request; also two vines over). Arrow keys
  move one vine.
- Critters on the vines: 🐛 and 🐌 sit still; 🕷️ bobs on its thread (chapter 2+); 🐝 flies across
  between vines (chapter 3+). From chapter 2 a row can block two vines (never all three). A bump =
  −1 of 3 ❤️ and a moment of blinking safety; 0 = "Too many critters!" and the chapter is retried.
- 🌸 flowers to pick on free vines (counted in the HUD); a rare 💗 heals one heart.
- **4 chapters**, each ending at the top: 🩰 slippers, 📿 necklace, 💍 ring, then the drawn
  princess on a castle balcony; the vines end at the goal.
- **The meeting scene** (owner request) plays before the finale card: the screen fades to soft
  pink with a big glowing, beating heart, little hearts floating up and white sparkles. The
  princess is **surprised** first (big sparkly eyes, "o" mouth, hands on rosy cheeks, a little
  jump, a ❗), then smiles and waves while the prince bounces and a 💕 rises between them.
  After 3.4s the "You found the princess!" card appears ("Together at last 💕"), scene still
  playing behind it. The menu shows
  the four finds (🩰 📿 💍 👑, grey until found).
  Stars by hearts left. The HUD bar shows how far up he is.

Test contract (keep stable; update `tests/vine-prince.spec.js` in the same change):
- `?seed=<n>`; `?speed=<x>` climb speed; `?length=<px>` chapter height. The first critter
  always sits on the middle vine (where he starts), and there are none in the first 420px.
- `#chapters` holds `button[data-chapter="1..4"][data-found]`; `#board[data-lane]` 0..2,
  `#hearts[data-hearts]` 0..3, `#flowers`.
- `body[data-state]`: `menu`, `playing`, `meeting` (chapter 4's scene), `chapter-complete`,
  `chapter-failed`.

## Game: Cake Stack (`/cake-stack/`, saves `cs.`)

A cake layer slides back and forth above the cake; tap anywhere to drop it. Everything is drawn
on canvas (`cake-stack/art.js`): pastel sponge layers (strawberry, vanilla, matcha, blueberry,
lemon) with a jam line, white frosting drips and sprinkles, on a white-and-lilac cake stand, in a
pastel kitchen (polka-dot wall, bunting, windows with curtains, pink gingham table).

- **Drop:** the overhang is sliced off and tumbles away with crumbs; the next layer is only as wide
  as what landed. Within 6px = **"Perfect! ✨"**: snaps into line, keeps its width; every 3rd perfect
  in a row grows it back 12px ("Bigger! 🌟"), never wider than the base. Missing the cake = "Splat!",
  retry. (A free base layer sits on the plate; a full-width layer can't miss.)
- The camera scrolls up; layers slide in from alternating sides, a little faster each layer.
- **5 levels**: 8, 10, 12, 14, 16 layers (150 px/s + 34 per level). Stars by perfects (≥ 50% of the
  goal = 3★, ≥ 25% = 2★). **Finish:** HUD slides away, camera frames the whole cake, 1–5 candles pop
  on, confetti, "Happy birthday! 🎂" (level 5: "Master baker!"). The card sits at the bottom.

Test contract (keep stable; update `tests/cake-stack.spec.js` in the same change):
- `?seed=<n>`; `?speed=<x>` (`0` freezes); `?goal=<n>`; `?drop=perfect|miss|<px>[,<px>…]` forces
  where each drop lands (offset from the layer below; the last value repeats).
- `#levels` `button[data-level]`; `#layers`, `#goal`, `#perfects`; `#board[data-width]`,
  `#board[data-perfects]`, `#board[data-offset]` (live), `#board[data-ready="1"]` while sliding.
- `body[data-state]`: `menu`, `playing`, `level-complete`, `level-failed`.

## Game: Kitty Café (`/kitty-cafe/`, saves `kc.`)

A cosy pastel café counter with 3 seats. Cats **drawn on canvas** (`kitty-cafe/art.js`): chibi cats
in cream, grey, ginger, lilac and calico, big sparkly eyes, blush, whiskers, a collar with a gold
bell, twitching ears, swishing tails, paws on the counter.

- Each cat has a thought bubble with its treat (🍩 🥛 🐟 🧁 🍪) and a **patience heart** that
  empties (coral + pulsing + worried face when nearly empty).
- **Tap a treat** (buttons at the bottom; keys 1–5): it flies to the waiting cat that wants it and
  has waited longest. Nobody wants it = "Nobody ordered that", every waiting cat loses 12% patience.
- Served = eats, **purrs** (^ ^ eyes, kneading, hearts), drops a 🪙, leaves. Out of patience =
  **leaves grumpy** (💢): −1 of the café's 3 ❤️; 0 = "Too many grumpy cats!", retry.
- **5 levels**: serve 8, 10, 12, 14, 16 cats; treats 3, 4, 5, 5, 5; patience 16 → 10s.
  Stars by café hearts. **Each cleared level adds a lasting decoration**: plant, bunting, lamps,
  fairy lights, a cat-eared "Kitty Café ♥" sign. Level 5 = "The cosiest café in town!".

Test contract (keep stable; update `tests/kitty-cafe.spec.js` in the same change):
- `?seed`, `?speed` (patience drain + arrivals), `?goal`, `?patience=<s>`. The first cat sits in the
  middle seat, wants 🍩, arrives 0.5s after the start.
- `#treats` `button[data-treat]`; `#cafe[data-hearts]`, `#served`, `#goal`;
  `#board[data-wants]` (per seat, e.g. `🍪,🍩,`); `#board[data-oops]`.
- `body[data-state]`: `menu`, `playing`, `level-complete`, `level-failed`.

## Game: Penguin Slide (`/penguin-slide/`, saves `ps.`)

A chubby drawn penguin (navy back, heart-shaped face, rosy cheeks, pink striped scarf, flapping
flippers) slides right down a snowy slope under a pastel sky (falling snow, lavender hills, mint
pines, parallax).

- **Tap = hop**, a second tap in the air = a small double hop (Space / ↑ / W too).
- Snowballs and ice blocks (tall ones from level 3): a bump = −1 of 3 ❤️, "Oof! 💫", blink of
  safety. 0 ❤️ = "Too many bumps!", retry. 🐟 to collect (rows, and arcs over obstacles).
- **5 levels**: runs of 3000px + 600 per level, 200px/s + 30 per level. Ends at a cosy igloo:
  "Home sweet home!", the penguin waddles in, hearts, confetti. Stars by hearts. Level 5 = "Home for
  the winter!". The card sits high so the igloo shows.

Test contract (keep stable; update `tests/penguin-slide.spec.js` in the same change):
- `?seed`, `?speed`, `?length=<px>`, `?first=<px>` (first obstacle, a snowball, default 520; none
  in the last 260px). Three fish at 220/262/304px are collected without input.
- `#hearts[data-hearts]`, `#fish` (+ `data-fish`), `#board[data-dist|data-next|data-air|data-hops]`.
- `body[data-state]`: `menu`, `playing`, `level-complete` (card after 1.5s), `level-failed`.

## Game: Bubble Bath (`/bubble-bath/`, saves `bb.`)

A calm one. A drawn bunny in a pastel clawfoot tub (lop ears over the foam, rosy cheeks, paws on
the rim, a lilac polka-dot shower cap). Glossy bubbles (pink, mint, lemon, lilac, later sky) float
up, wobbling, keeping clear of the bunny's face.

- **Tap a bubble**: it pops with every touching same-colour bubble (a wave of "plip"s). A chain of
  4+ = "Bubbly! +3s". No penalty for a miss.
- Some bigger bubbles hold a 🦆: popping frees it ("Quack!") onto the duck shelf. A duck bubble that
  drifts away comes back later.
- **The bath cools** (thermometer; tub goes pink → blue; the bunny shivers below 25%). Cold =
  "The water went cold!", retry.
- **5 levels**: free 3–7 ducks in 45–65s; 3, 3, 4, 4, 5 colours; faster each level. Every level
  starts with 4 touching pink bubbles. Stars by time left. Win = the bunny splashes with hearts.
  Level 5 = "Squeaky clean!".

Test contract (keep stable; update `tests/bubble-bath.spec.js` in the same change):
- `?seed`, `?speed` (may be < 1), `?time=<s>`, `?goal=<n>`.
- `#ducks`, `#goal`, `.duck-slot[data-filled]`, `#thermo[data-left]`; `#board[data-popped|data-bubbly]`;
  tap points `"x,y"`: `#board[data-duck-at]`, `[data-bubble-at]`, `[data-chain-at]` + `[data-chain-size]`.
- `body[data-state]`: `menu`, `playing`, `level-complete` (card after ~0.9s), `level-failed`.

## Game: Garden Friends (`/garden-friends/`, saves `gf.`)

A cosy 3×3 garden behind a white picket fence; a smiling sun crosses the sky as the timer.

- **Tap an empty patch to plant.** Plants grow on their own (seed → sprout → bud → flower: tulips,
  daisies, roses, sunflowers with tiny blinking faces).
- **Thirst** (💧): tap to water. Left alone it **droops** (growth stops), then **wilts** ("Oh no! 🥀";
  tap to replant). **Pests** (🐛) stop growth until tapped ("Shoo!").
- Each bloom attracts a 🦋 or 🐝 (+2s of daylight). **Tap a bloom to pick it** into the 💐 bouquet.
- **5 levels**: pick 5, 7, 9, 11, 13 flowers before sunset (60–80s); thirst and pests come more
  often. Stars by daylight left. Finish = a drawn bouquet + confetti. Level 5 = "The garden is in
  full bloom!". Sunset = retry.

Test contract (keep stable; update `tests/garden-friends.spec.js` in the same change):
- `?seed`, `?grow=<x>` (3s per stage), `?time`, `?goal`, `?calm=1` (no thirst/pests unless
  `?thirst=<s>` / `?pest=<s>`).
- `#board[data-patches]` (9 words: empty, seed, sprout, bud, bloom, thirsty, droopy, pest, wilted),
  `#board[data-grid]` = `x,y,cell` (page px), `#board[data-watered|data-shooed|data-friends|data-time]`,
  `#bouquet`, `#goal`.
- `body[data-state]`: `menu`, `playing`, `level-complete`, `level-failed`.

## Open question (2026-12-02): levels vs endless

Night Sky, Dragon Nest, Vine Prince and the five 2026-12-03 games have finite levels with stars. Emoji Hunt (run),
Snack Snake and Save the Dragon are survival games that go on until you lose. The owner noticed
the mix; a proposal is pending, so don't change the survival games' structure without a decision.
