# makefun-best-flight-game-20261219-1200

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/catalysdrop/makefun-best-flight-game-20261219-1200/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/catalysdrop/makefun-best-flight-game-20261219-1200/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

**Sunda Sky Courier** is a complete flight game for the desktop browser, painted entirely on canvas: you fly the Port Arunika mail plane over a volcanic archipelago at dawn — turquoise lagoon, palm coasts, a harbour city with lit windows, and the snow-capped, smoking cone of Mount Laras. Thread twelve glowing sky-rings strung over the islands, then bring her home and land gently on runway 36.

The flight model is honest little aeroplane physics: bank to turn, pitch trades speed for height, the throttle and airbrake manage energy, and the wing stalls if you get slow and greedy. The chase view keeps the aircraft in frame with navigation lights blinking and her shadow racing over the terrain; press **C** for the cockpit. A lit instrument panel carries a working airspeed indicator, artificial horizon, altimeter, heading indicator with a bearing bug for the next ring, and a vertical-speed gauge, while the HUD adds a compass tape, speed and altitude tapes, a route chart, score and timer. Dead-centre rings pay a bonus, a smooth touchdown pays more, and the route is graded with up to five stars.

Synthesised WebAudio sound (propeller hum that follows the throttle, wind rush, ring chimes — no audio files), no network requests, no libraries: just static files.

## Run it

```sh
node serve.ts # then open http://localhost:8080
```

## How to fly

- **Arrows / WASD or mouse** — bank and pitch (pull back / down arrow to climb, **I** inverts)
- **Shift / Ctrl** — throttle up / down; **Space** — airbrake
- **C** — chase / cockpit view; **P / Esc** — pause; **M** — mute; **R** — restart the route
- Land aligned with the strip, gentle on the descent, or the archipelago wins

---

<sub>Entered on [make.fun](https://make.fun/?ref=zef93wbh&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
