# SLINGSHOT ATLAS

[![make.fun](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/c/best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/Kinanty22/slingshot-atlas/rank.svg)](https://make.fun/c/best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/Kinanty22/slingshot-atlas/reward.svg)](https://make.fun/c/best-space-exploration-game-20261204-1200)

**A space exploration game with no engine.** Your ship cannot thrust — it flies
only by gravity. Click a planet to catch its orbit, release at the right moment
to slingshot away, and chain slingshots to go faster. Land to chart worlds,
earn ship traits, and fill the atlas.

- **6 sectors, 48 systems, 120 named worlds** — every planet named after the
  Indonesian archipelago, from KOMODO-9 to RAJA AMPAT to JAVA PRIME.
- **42 ship traits** earned by landing, **30 anomaly events**, **102 medals**.
- **3 modes:** Expedition (chart all 120 worlds), Endless Drift (score chase),
  Time Trial (chart 12 worlds in 180 seconds).
- **Score is a visible formula:** PLANETS × CHAIN × SLINGSHOTS × RARITY.
- **Asteroid storms** with a live countdown, solar flares, and a discovery log
  that records everything you find.
- **Celestial-atlas art:** a hand-inked star chart in brass and parchment,
  constellation threads, orbit rings, and a ship you can recognise at a glance.
- **Sound:** fully synthesised WebAudio — no audio files, no network.

## Play

Open `game/index.html` in a desktop browser (or `node serve.ts`, then
http://localhost:8080). No build step, no network request.

| Input | Does |
| --- | --- |
| Click a planet | Catch its orbit |
| Click again / Space | Release — slingshot away |
| L (in orbit) | Land and chart the world |
| M | The atlas map — click a system to jump |
| N | Jump to the next system |
| P | Pause |

## Entry

Built for the [make.fun best space exploration game bounty](https://make.fun/c/best-space-exploration-game-20261204-1200).
`main.ts` (Node 22) hands the game in: it copies `game/` and `screenshots/`
to `/output` and writes `/output/dossier.json` with the vendored make.fun
library. Check it with `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.

## License

MIT — see [LICENSE](LICENSE).

---

*Built with make.fun — [join with my referral link](https://make.fun/r/mjp730py) (referral code: `mjp730py`).*
