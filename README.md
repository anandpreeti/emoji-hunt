# Tiny Arcade 🎈

Tiny, cute games for your phone. Play at **https://emoji-hunt-two.vercel.app**

| Game | What you do |
|---|---|
| 🐍 **Snack Snake** | Touch where you want a shimmery rainbow snake to go and lead it to its snacks. The longer it grows, the more golden and sparkly it gets. Don't bonk! |
| 👑 **Vine Prince** | A little prince in white jumps between magic vines, dodge the critters, and find the princess's slippers, necklace, ring… and her. 4 chapters. |
| 🔍 **Emoji Hunt** | Find 3 hidden emojis among drifting look-alikes before time runs out. 3 hearts per run, plus a 📅 daily challenge you can share. |
| 🌙 **Night Sky Seeker** | Things glow, then fade, in a twilight sky. Catch the ones you're looking for before sunrise. 10 nights to clear. |
| 🐲 **Save the Dragon** | Tiny villains creep towards a cute pastel dragon. Tap where they are to breathe fire; big 👹 bosses take 5 hits. Too many get through and it faints! |
| 🥚 **Dragon Nest** | Lead your dragon to eat villains, lay eggs and hatch an army of baby dragons. Guard the nest and the babies: hunters go after them! 5 levels. |
| 🍰 **Cake Stack** | Drop sliding cake layers into a tall birthday cake. Perfect drops sparkle; candles at the end. |
| 🐱 **Kitty Café** | Serve each chibi kitty the treat it dreams of before its patience runs out. Your café gets cosier every level. |
| 🐧 **Penguin Slide** | A chubby penguin slides home: tap to hop over snowballs and catch fish on the way to the igloo. |
| 🫧 **Bubble Bath** | Pop same-colour bubble chains around a bunny in the bath and free the rubber ducks before the water cools. |
| 🌷 **Garden Friends** | Plant, water and shoo the bugs; pick the smiling flowers into a bouquet before sunset. |

Every game has a **🎮 Games** button to jump between games, so you only need the one link.

On iPhone, open the link in Safari, tap **Share**, then **Add to Home Screen**. The whole arcade
becomes one app.

## Run it locally

```bash
npm install && npx playwright install chromium   # once
npm run dev      # open the "Network" URL on your phone (same Wi-Fi)
npm test         # checks on an emulated iPhone 14
```

Plain HTML, CSS and JavaScript, with no build step. Every push to `main` deploys on Vercel.
See `CLAUDE.md` for the structure, how to add a game, and each game's rules.
