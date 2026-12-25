# Chrono Surge

**Slow time. Line up the cut. Let go.** A free arena action game that runs in your browser, on a computer or a phone.

### [▶ Play it now](https://athulvk23.github.io/chrono-surge/)

[![Chrono Surge CI](https://github.com/athulvk23/chrono-surge/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/athulvk23/chrono-surge/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-cyan.svg)](LICENSE)

![Main menu with the player's ship](docs/screenshots/chrono-surge-1-menu.png)

## What it is

You fly a small ship against waves of enemy warships. Hold to slow time, aim a slash through as many enemies as you can, and let go to cut them all at once. It rewards timing over fast tapping.

## What is inside

- **Slow time and slash:** aiming uses time energy, so choose your moment
- **20 wave powers:** pick one after each wave. Five are fired by you: Missile Swarm, Black Hole, Time Stop, Mega Laser and Barrier. You can carry three of those at once, and the rest are always on
- **Five bosses:** one every ten waves, each with three phases: Iron Tyrant, Leviathan, Black Seraph, The Citadel and Event Horizon
- **Parry, EMP and Overdrive:** send shots back, clear the space around you, or slash for free
- **Six ships, six skill branches and achievements** to unlock
- **Endless run, daily run and training**
- **Sound made in the browser** with Web Audio, with no sound files

## Photos

| A fight | Choosing a power |
|---|---|
| ![A wave 9 fight](docs/screenshots/chrono-surge-2-fight.png) | ![Choosing a power after a wave](docs/screenshots/chrono-surge-3-powers.png) |
| **Mega Laser** | **Black Seraph, a boss** |
| ![The Mega Laser power](docs/screenshots/chrono-surge-4-mega-laser.png) | ![The Black Seraph boss](docs/screenshots/chrono-surge-5-boss.png) |

Touch controls in a phone-sized window:

![Touch controls](docs/screenshots/chrono-surge-6-phone.png)

## Controls

| Action | Keyboard and mouse | Touch |
|---|---|---|
| Move | `W` `A` `S` `D` or arrow keys | Left joystick |
| Slow time and aim | Hold the left mouse button | Hold and drag |
| Slash | Let go | Let go |
| Pulse gun | `E` | Pulse |
| Parry | `Q` | Parry |
| EMP | `Space` | EMP |
| Overdrive, when full | `F` | Overdrive |
| Wave powers | `1` `2` `3` | Tap the power |
| Pause | `Esc` | Pause |

Gamepads work too. You can change the main keys in **Settings**.

## Run it yourself

You need [Node.js](https://nodejs.org) 18 or newer. There are no packages to install.

```bash
git clone https://github.com/athulvk23/chrono-surge.git
cd chrono-surge
npm start
```

Open <http://localhost:3000>. To run the automated tests:

```bash
npm test
```

They cover fighting, powers, balance, training, accounts and score checks.

To put the game on your phone's home screen, open the play link and choose **Add to Home Screen** in the browser menu.

## Built with

JavaScript, HTML5 Canvas, Web Audio and a Node.js server without a framework.

| Folder | What it holds |
|---|---|
| `public/` | The game, which is also what the play link serves |
| `server.js` | Optional server for accounts, saved profiles and the leaderboard |
| `tests/` | Automated tests |
| `docs/` | Design and technical notes |

The play link runs without this server, so progress is saved on your device. When you run the server, it stores salted password hashes, limits repeated requests and rejects impossible scores.

## AI used

This game was built with help from AI tools:

- **Google Antigravity:** early versions of the game
- **Claude Code (Claude Opus):** the redesign, new ships, bosses and powers, bug fixes, tests and this README

## License

MIT. © 2026 Athul Viswakumar. See [LICENSE](LICENSE).
