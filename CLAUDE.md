# Emoji Hunt

A personal "boredom project": a find-the-objects game played mostly on an iPhone.
The screen is full of drifting emojis on a soft gradient. A bar at the bottom shows
3 target emojis. Tap each target to find it. Each level adds more emojis and more
look-alikes. Built to be shared as a Vercel link and added to the iPhone Home Screen.

**This is a personal project.** It has nothing to do with Event Logic / Threadcode.
Never use a work email for git here. The repo's git identity is set locally
(`git config user.email`) to the owner's personal email.

## Stack: deliberately tiny

- Plain HTML + CSS + JavaScript (ES modules). **No framework, no bundler, no build step.**
- Everything the browser loads lives in `site/`. Vercel serves that folder as is.
- The only dev dependencies are `serve` (local preview) and `@playwright/test` (smoke tests).
- No runtime dependencies or CDNs. The game has to work offline once it's loaded.

## Layout

```
site/                    ← deployed as is (Vercel outputDirectory)
  index.html             ← markup + meta tags (viewport, iOS web-app, manifest)
  style.css
  game.js                ← all game logic
  manifest.webmanifest   ← Add to Home Screen: name, colours, icons
  icons/                 ← icon-192.png, icon-512.png, apple-touch-icon.png (180)
tests/smoke.spec.js      ← Playwright checks against the test contract below
tools/make-icons.js      ← `npm run icons` renders site/icons/ (Apple emoji on macOS)
playwright.config.js     ← iPhone 14 screen + touch, in Chromium (WebKit crashes on this macOS)
vercel.json              ← static deploy of site/
```

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Serves `site/` on port 5173. It prints a **Network** URL; open that on the iPhone (same Wi-Fi). |
| `npm test` | Playwright smoke tests on an emulated iPhone 14 (Chromium). It starts its own server. |
| `npm run deploy:preview` | `vercel` gives a preview URL. |
| `npm run deploy` | `vercel --prod` gives the shareable production URL. |

First-time setup: `npm install && npx playwright install chromium`, then `npx vercel login` once.

## Test contract (keep these hooks stable)

The tests depend on these DOM hooks, and so can other tools. If you change one,
update `tests/smoke.spec.js` in the same change.

- `?seed=<n>` in the URL makes the board layout and targets deterministic.
- `#board` holds every tappable emoji as a `<button data-emoji="🍩">`. A tap registers on
  `pointerdown`, not `click`, so it feels instant and the tests can tap moving targets.
- `#targets` holds the 3 targets as `[data-target="🍩"]` with `data-found="false|true"`.
- `document.body.dataset.state` is one of `menu`, `playing`, `level-complete` or `game-over` (time ran out).
- `#start` is the button on the menu screen that starts level 1.
- `#level` shows the current level number as text.

## Design rules (the UI must be hard to look away from)

- **iPhone first:** portrait, `100dvh`, respect `env(safe-area-inset-*)`, no pinch zoom,
  no text selection or callouts on tap, tap targets ≥ 44px.
- **Motion everywhere, but smooth:** animate only `transform` and `opacity`, and aim for 60fps.
  Use one `requestAnimationFrame` loop, not one timer per emoji.
- **Rewarding feedback:** a pop and a confetti burst on a correct find, a gentle shake on a miss,
  and a star rating plus best time when a level is complete.
- **Look:** a slowly shifting pastel gradient, glassy (blurred, translucent) bars, rounded type,
  soft shadows.
- Respect `prefers-reduced-motion` by reducing drift and turning off confetti.
- Save progress and best times in `localStorage`. There is no backend.
