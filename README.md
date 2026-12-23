# kart-racer-makefun

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/rohmansyah123/kart-racer-makefun/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/rohmansyah123/kart-racer-makefun/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

**Senja Kart GP** is an original top-down kart racer set on the Sunset Bay
circuit: a hand-drawn coastal loop with a harbour straight, a hairpin, an
S-bend, a pond, a grandstand full of fans and red-and-white kerbs. You start
4th on an 8-kart grid and race 3 laps against seven AI rivals (Sari, Bimo,
Laras, Dewa, Nina, Raka and Putra), each with their own pace and racing line.

Everything is drawn with canvas vector art and every sound is synthesised
with WebAudio — no image or audio files, no libraries, no network requests.
The game runs offline straight from the static files in `game/`.

Features:

- Arcade drift physics: hold a drift through a corner, release for a
  mini-turbo. Grass and sand slow you down; kerbs don't.
- Item boxes with catch-up weighting: **nitro boost**, **shield**,
  **oil slick** and a **homing rocket** that hunts the kart ahead of you.
  AI drivers pick up and spend items too, and swerve around oil.
- Full race flow: title screen, start lights and countdown, live position
  and standings, lap counter with best lap, race clock, speedometer,
  minimap with every kart, wrong-way warning, pause, and a results board
  with a podium, full classification and gaps.
- Synthesised engine that follows your speed, countdown beeps, pickup and
  boost effects, a finish fanfare and a breezy background music loop
  (M mutes).
- Deterministic screenshot scenes via `?shot=grid|race|item|finish`
  (see `shots.json`), and `?seed=N` fixes the AI/item randomness.

## How to play

| Control | Action |
| --- | --- |
| `W` / `↑` | Accelerate |
| `S` / `↓` | Brake / reverse |
| `A` `D` / `←` `→` | Steer |
| `Shift` (hold while steering) | Drift — release for a mini-turbo |
| `Space` / `E` / click | Use the held item |
| Mouse (hold) | Drive and steer toward the pointer |
| `P` / `Esc` | Pause |
| `R` | Restart the race |
| `M` | Mute |

Drive through the floating `?` boxes to pick up an item, watch the item
slot at the bottom right, and cross the chequered line first after 3 laps.

## Run it

Serve the game folder and open it in a desktop browser:

```sh
node serve.ts
# then open http://localhost:8080
```

To build the submission dossier locally (copies `game/` and
`screenshots/` and writes `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>
