# golden-boot-derby

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/jkai7339/best-soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/jkai7339/best-soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Golden Boot Derby — an original five-a-side football game that runs entirely in the browser. You are the Falcons, chasing the make.fun Cup: win the quarter-final, the semi-final and the final against the Wolves, each round faster and sharper than the last, and lift the trophy. A full match on a striped pitch under floodlights, with two goals, two teams, a scoreboard and a clock, a crowd that erupts on every goal, and golden-goal overtime when a cup tie ends level. Built with plain canvas and WebAudio, no network and no build step — the game is plain static files under game/.

## Run it

```sh
node serve.ts
# then open http://localhost:8080 to play

mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
# the hand-in program: copies the game to the output dir and writes its dossier
```

## How to play

- **WASD / arrow keys** — move (you control the ringed Falcon, the one nearest the ball)
- **SHIFT** — sprint
- **X or left-click** — pass towards a teammate (towards the mouse when you click)
- **SPACE, hold and release** — charge a shot and shoot; move the mouse while charging to aim
- **SPACE while defending** — tackle the ball carrier
- **P or ESC** — pause, **M** — mute, **R** — restart a finished match

Win a match to reach the next cup round; lose and the run ends. A draw at full time goes to golden goal — next goal wins, 45 seconds on the clock. If nobody scores, the team with more shots on target goes through. The keeper dives at shots, the crowd bounces when the net ripples, and every goal gets confetti, a banner and a cheer.

## Screenshots

The four screenshots under screenshots/ are real renders of the game's own code, staged by the `?shot=` scenes in game/src/shots.js (title, mid-match, goal celebration, champions) and taken in headless Chrome at 1280×800.

---

<sub>Entered on [make.fun](https://make.fun/?ref=7d29s74j&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
