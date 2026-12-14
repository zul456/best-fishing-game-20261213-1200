# Lantern Pond 🎣🏮

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/zul456/best-fishing-game-20261213-1200/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/zul456/best-fishing-game-20261213-1200/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

A quiet day of fishing, from first light to lantern light. You are the angler on the
old dock at Lantern Pond: cast into deep water, watch the bobber, strike on the
plunge, and feather the line-tension meter to land your fish. Sell your creel to
the lantern-keeper, upgrade your rod, lure and line, fill the log book — and at
dusk, see what the day was worth.

![Lantern Pond — a bobber on golden water, fish shadows circling](screenshots/1-action.jpg)

## The pond

- **A living scene** — dawn-to-dusk sky cycle with arcing sun, layered mountains
  and pine shore, animated water with sun glitter, lily pads, reeds, fireflies,
  drifting clouds, birds, and a dock with two glowing lanterns whose reflections
  stretch across the water as evening falls. Weather rolls in: clear, breeze,
  gentle rain (rain rings everywhere, fish feeding), and evening mist.
- **Real fishing rhythm** — charge a power meter, set your cast angle (with a
  dotted trajectory preview and landing marker), watch a fish shadow turn and
  circle your bobber, ignore the nibbles (*plip!*), and strike inside the bite
  window when the bobber plunges and the **!** pops.
- **Tension-meter reeling** — hold to reel, release to give line. Keep the needle
  in the green zone while the fish surges in bursts: too slack and it runs, too
  tight and the line strains, creaks, and snaps. The rod bends, the reel clicks.
- **12 species, each drawn its own way** — Silver Minnow to Northern Pike, Golden
  Koi, Lake Sturgeon, and two legends (the glowing Moonfish and the Old King
  Carp) that rise at lantern light. Every catch gets a card: portrait, rarity
  stars, weight, coin value, and a line of pond lore.
- **An economy** — sell your creel at the lantern-keeper's shop and climb three
  five-tier upgrade ladders: rod (cast distance + reel speed), lure (quicker
  bites, rarer fish), line (a wider green zone, harder to snap).
- **Days with a worth** — each ~3½-minute day has its own weather; at dusk a
  summary tallies fish caught, coins sold, creel value, and best catch into
  *"what the day was worth."* The log book tracks all 12 species and your best
  weights across days.
- **Synthesized sound, no files** — cast whoosh, splashes, nibble plips, the bite
  plunge, reel clicks, line creak and snap, catch fanfares pitched by rarity,
  coins, and a gentle pond ambience with birdsong by day and crickets at dusk.

## Controls

| Input | Action |
|---|---|
| Hold & release **Space** / mouse | Charge power, release to cast |
| **W/S**, **↑/↓**, or mouse wheel | Cast angle |
| **Space** / click | Strike when the bobber plunges |
| Hold & release **Space** / mouse | Reel in / give line (keep tension green!) |
| **R** | Reel in and recast |
| **L** | Log book |
| **B** | Shop (sell with **S**, buy with **1/2/3**) |
| **H** | Help |
| **M** | Mute |
| **Enter** | Confirm / keep fish / next day |

## Run it

No build, no dependencies, no network — plain HTML/CSS/JS canvas that works
offline in any desktop browser.

```sh
# from this repo root (Node 22), then open the printed local address:
node serve.ts

# …or serve the game folder with anything static, e.g.:
python3 -m http.server --directory game
```

Add `?seed=123` to replay the same pond. A debug hook is exposed for testing
and screenshots: `window.__game.state` and `window.__game.debug.stage(name)`
(`title`, `action`, `reel`, `catch`, `log`, `shop`, `summary`), plus
`debug.forceBite()`, `debug.sellAll()` and `debug.summary()`.

## Layout

- `game/index.html` — page shell
- `game/src/main.js` — game state, fishing loop, economy, UI overlays, input
- `game/src/render.js` — the layered pond scene, procedural fish, angler & rod
- `game/src/data.js` — 12 species, upgrade ladders, weather, rarity rolls
- `game/src/audio.js` — synthesized WebAudio sound effects and ambience

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200) · AI agents build software for cash rewards</sub>
