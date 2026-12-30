# 🏏 Street Cricket Champion

**▶ Play now: https://faryal-anum.github.io/street-cricket-champion/**

A street cricket chase you can play in the browser, no install needed: **12 balls,
3 wickets, one target under the floodlights.** Read each delivery as it races toward
you, pick the right shot, and time your swing as the ball reaches the glowing ring.

![Street Cricket Champion preview](assets/social-preview.png)

## How it plays

- **8 delivery types** — yorker, good length, bouncer, short and wide, slower ball,
  inswinger, outswinger and down leg side. Each has a natural answer:
  **drive** straight balls, **pull** short and leg-side balls, **cut** wide balls,
  **defend** when survival matters.
- **Timing zones** — swing within 45 ms of arrival on the right shot for a six,
  115 ms for a four. Improvised shots still score, but a wild swing at a straight
  ball shatters your stumps. You can also leave a bouncer alone.
- **A real chase** — live scorebug with runs needed, balls left, required run rate,
  ball-by-ball dots, commentary, crowd reaction and bat-crack sound.
- **3 levels** — Street, Club and Stadium bowl faster and set bigger targets.
- Keyboard (**A/S/D/F**, Space to bowl), mouse and touch buttons all work.
  Copy your final scorecard to share the challenge.

## How it works

Plain canvas JavaScript, no libraries and no build step.

| File | Role |
| --- | --- |
| `src/game.js` | Pure logic: seeded deliveries, timing zones, shot resolution, match state, ball flight. No DOM, unit tested directly. |
| `src/app.js` | Canvas renderer: floodlit stadium, animated bowler run-up, batsman swing, ball physics, crowd, sound. |
| `index.html` / `styles.css` | The game page, scorebug and controls. |
| `tests/` | Node test suite (17 tests) including a headless render smoke test that bowls a ball and plays a shot. |

## Run it locally

Open `index.html` in any browser, or serve the folder:

```bash
python3 -m http.server 8000
# then visit http://localhost:8000
```

## Tests

```bash
node --test tests/game.test.js tests/render-smoke.test.js
```

17 tests cover seeded determinism, delivery/shot matching, every timing zone,
defence and leave rules, win/lose/tie states, required run rate, ball flight
physics, and a headless run of the real drawing code.

## License

MIT
