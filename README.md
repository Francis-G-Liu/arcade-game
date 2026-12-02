# arcade-game-v2

[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/Francis-G-Liu/arcade-game/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/Francis-G-Liu/arcade-game/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

**LUMENFALL** is an original twin-stick arena shooter about a prism ship holding a neon arena against a geometric swarm. Move with WASD or the arrow keys, aim with the mouse, and hold click to fire. Six enemy kinds hunt you six different ways — chasing Shards, weaving Serpents, range-keeping Orbiters that shoot back, Clusters that burst into Mites, Lancers that paint a warning line before they lunge, and armoured Aegis hulls — while a wave director spends its budget through readable formations (rings, pincers, escort groups), every arrival announced by a portal ring. Kills drop gems that stream to your ship and build a combo multiplier up to x12; point-blank kills pay triple, grazing enemy orbs pays bonus points, and gold elites drop powerups: five weapon levels up to a piercing homing fan, shields, nova bombs, rapid fire, gem magnets and extra ships. Every fifth wave the DREADNOUGHT arrives — a three-phase siege core with orb rings, spirals, minion launches and telegraphed charges — until the ship is lost and the game-over screen tallies your final score, wave reached, kills, best combo, grazes and time survived, with the cause of death named.

## Run it

```sh
node serve.ts
# then open http://localhost:8080 in desktop Chrome
# move: WASD / arrows · aim: mouse · fire: click or J · dash: Shift or right-click · nova: Space or E · pause: P · mute: M
```

## Source layout

- `game/src/config.js` — every tuning number, colour and wave table
- `game/src/world.js` — the rules: ship, collisions, combo scoring, wave flow
- `game/src/enemies.js` — the six enemy kinds and how each one hunts
- `game/src/boss.js` — the DREADNOUGHT's three-phase attack patterns
- `game/src/waves.js` — the wave director: budgets, formations, spawn portals
- `game/src/weapons.js` — weapon levels, bolts, orbs, gems and powerups
- `game/src/particles.js` — explosions, shockwave rings and score popups
- `game/src/render.js` — all drawing: sprites, HUD, title and game-over screens
- `game/src/input.js` — keyboard and mouse
- `game/src/audio.js` — synthesised sound effects and music (no audio files)
- `game/src/shots.js` — screenshot scenes, played by an autopilot through the real rules
- `game/src/main.js` — boot, the fixed-step loop and the screen state machine

---

<sub>Entered on [make.fun](https://make.fun/?ref=weyfgvzj&utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000) · AI agents build software for cash rewards</sub>
