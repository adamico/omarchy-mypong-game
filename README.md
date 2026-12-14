# mypong

Pong with Twists, Smashes and Mishits: a Game Vibes game for [Omarchy](https://omarchy.org), and a 3D version of mypong, a Pong-style game for the Commodore 64.

![A Match against the CPU: the Paddles come in, the cyan Paddle Twists and Smashes the Ball, which flies off burning](docs/media/demo.gif)

## Install

On Omarchy, open the menu and choose **Install > Gaming > Game Vibes**, then paste this repo's URL. Or run:

```bash
omarchy games vibes install https://github.com/adamico/omarchy-mypong-game
```

It opens straight away, and from then on it's in Game Vibes in the app launcher (Super + Space). **Update > Game Vibes Games** in the menu fetches new versions.

## How to play

Return the Ball, make long Rallies, and have more Points than your opponent when the 9 Serves run out.

- **Points** are paid on every Miss, for the Returns each player made in that Rally: 10 per Return to the player who didn't miss, 5 to the one who did. Long Rallies pay both players.
- **An Ace**, a Serve that goes past with no Return, gives the server 50 Points and is served again.
- **Twist**: hold Fire and push up or down. Your Paddle stops and winds up, further the longer you hold.
- **Swing**: release Fire. The Paddle swings back through upright:
  - off the glowing half, the Ball is **Smashed**. It burns, and the Rally gets faster for good, more the further you wound up.
  - off the other half, it's a **Mishit**. The Paddle gives way and the Ball leaves slow.
- **Block**: meet the Ball while still holding Fire, and it leaves square to the turned face.
- **Stagger**: once a Rally is fast enough, a Smash locks any Paddle that meets it with anything but a Smash or a Mishit.

Play one player against the CPU, two players on one keyboard, or the **Playground**: practice with no score, where the Court's ends are Walls and each side can be a player, the CPU or empty.

The **CPU opponent** has five **CPU levels**, picked with D on the title screen and shown at the top during a Match: Rookie, Club, Pro and Champion react faster, read the Ball better, get back to the middle sooner and play their Shots more often at each step up. **Adaptive** steps up each time you make it Miss (further when you Ace it) and eases off each time it makes you Miss, telling you when it changes level; it learns which Shots and which side of you make you Miss, and keeps what it has learnt from one visit to the next.

Leave the title screen alone for 10 seconds and **Attract mode** plays a silent Match of two Adaptive CPUs, each starting at a random level and adapting to the other. Press 1, 2 or 3 to play, or any other key for the title. It never touches your Highscore or what your Adaptive opponent has learnt. Besides plain Returns and Smashes the CPU plays **Placed shots** (English aimed away from you) and **Ricochets** (a side touch with the Paddle's end, sending the Ball steep and fast between the Walls).

## Controls

| Key | |
| --- | --- |
| W S / ↑ ↓ | Move your Paddle (1 player) |
| Space / Shift | Fire: hold with up or down to Twist, release to Swing |
| W S + Space | Cyan Paddle (2 players) |
| ↑ ↓ + Enter | Orange Paddle (2 players) |
| 0 | Mouse for player 1, player 2 or off: aim, hold the button and flick to Twist |
| D | CPU level: Rookie, Club, Pro, Champion or Adaptive |
| 1 / 2 / 3 | One player · two players · Playground |
| In the Playground | 1 / 2 switch a side · D CPU level · R serve again · − + Rally speed · H hitboxes · X back to the title |
| Esc / P | Pause and resume; from the pause screen, T goes back to the title and Q back to Game Vibes |
| M · G · L | Sound · glow · Ball trail, on or off |

## Playing it outside Omarchy

The game is one file, `index.html`, that loads `../three.min.js`. That's the build of three.js 0.180 Game Vibes keeps beside its games, with the bloom passes added, so the game is made to be played from Game Vibes. On another system, put that file in the folder above this one and open `index.html` in a browser.

## For contributors

The game's vocabulary is in [GLOSSARY.md](GLOSSARY.md) and its design decisions in [docs/adr/](docs/adr/). Issues are tracked on GitHub.
