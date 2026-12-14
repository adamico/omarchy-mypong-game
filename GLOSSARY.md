# mypong

A Pong-style two-player ball-and-paddle game in the browser, played from Game Vibes. It is a version of the Commodore 64 game mypong (`adamico/mypong`), and this glossary began as a copy of that game's; from here on the two change separately. Terms follow the vocabulary of the original video games as told on [The PONG Story](https://www.pong-story.com/intro.htm) (Tennis for Two, Magnavox Odyssey, Atari Pong).

## On the court

**Court**:
The playfield the Ball moves in, bounded by two Walls and open at each Paddle's end, except in the Playground.
_Avoid_: Field, arena, screen

**Paddle**:
A player's on-screen piece that moves along its end of the Court and returns the Ball.
_Avoid_: Bat, player spot, pad

**Ball**:
The single moving object the players return to each other.
_Avoid_: Puck, ball spot

**Net**:
The central vertical line splitting the Court into the two players' sides; drawn only, the Ball passes through it.
_Avoid_: Central line, divider

**Wall**:
An edge of the Court that the Ball bounces off: the top and bottom, and in the Playground both ends too.
_Avoid_: Border, edge

**Backdrop**:
The faint, moving pattern behind the Court's empty space, drawn under the Net, the Points and the pieces in play. A Serve chooses which Backdrop pattern shows. It is still while the Ball waits to be served, and moves faster as the Rally's speed climbs with each Smash.
_Avoid_: Arena, background, wallpaper

**Backdrop pattern**:
One of the Backdrop's four patterns, a different one picked at random at each Serve and kept until the next.
_Avoid_: Stage, level, phase, theme

## Play and scoring

**Return**:
The Ball struck back across the Court by a Paddle.
_Avoid_: Hit, save, miss save

**Side touch**:
A Return off a Paddle's ends or sides instead of its face, counted once however long the Ball stays against it.
_Avoid_: Knock, side hit, body contact

**Miss**:
The Ball leaving the Court past a Paddle; both players earn Points and one of the Serves left is used up. A Serve that goes past with no Return is an Ace, not a Miss.
_Avoid_: Goal, out

**Ace**:
A Serve that goes past the receiving player with no Return; the opponent earns bonus Points and the Serve is taken again, using up none of the Serves left.
_Avoid_: Missed serve, let

**Points**:
What a player earns on every Miss for their Returns in that Rally: the full rate per Return when the opponent missed, half the rate when they missed themselves; plus a bonus for every Ace the opponent concedes.
_Avoid_: Score, prize

**Match**:
One game between two players, from both players' Points at zero until no Serves are left; the player with more Points wins, with extra Serves while the Points are level.
_Avoid_: Game, set, round

**Serves left**:
The Serves remaining in the current Match, 9 at its start and shown on the Court; each Miss uses one up.
_Avoid_: Balls left, lives, credits

**Serve**:
The Ball being put into play from the centre of the Court, towards the player who suffered the last Miss.
_Avoid_: Kick-off, launch, drop

**Extra Serve**:
A Serve played once no Serves are left while both players' Points are level. Further extra Serves follow until a Miss or an Ace leaves one player ahead, which ends the Match.
_Avoid_: Sudden death, tiebreak, overtime

**Rally**:
The run of Returns from a Serve until the Ball leaves the Court, or in the Playground meets an end Wall; the Ball gets faster with every Smash, and only then, by more the further the Paddle was wound up.
_Avoid_: Volley, exchange

**Speed step**:
How much a Rally has sped up past a Serve's speed: a Smash adds half a step, one step or a step and a half, by how far the Paddle was wound up. In the Playground the steps are set by hand.
_Avoid_: Smashes (as a count of speed), level, gear

**Rally length**:
The number of Returns made so far in the current Rally, by both players together; shown on the Court during the Rally and kept after the Miss, so players can see what the Rally is worth in Points.
_Avoid_: Return chain, combo, streak, hit count

**CPU opponent**:
The machine playing one Paddle in a one-player Match, either side in the Playground, or both in Attract mode.
_Avoid_: AI, computer, bot

**CPU level**:
How well the CPU opponent plays: Rookie, Club, Pro or Champion, each reacting faster, reading the Ball's arrival better, moving faster and playing Placed shots, Ricochets and Smashes more often than the one before; or Adaptive, which steps up each time it Misses or is Aced and eases off each time its opponent is, and leans towards the Shots, and the side of its opponent, that have made its opponent Miss.
_Avoid_: Difficulty, skill, AI level, Ace (an Ace is a Serve)

**Shot**:
What the CPU opponent decides to play as the Ball comes at it: a Plain Return, a Smash, a Placed shot or a Ricochet. The Adaptive CPU level counts a Shot as it met the Ball, not as decided: a Smash wound up too late or a Block counts as a Plain Return, and any touch of the Paddle's side as a Ricochet.
_Avoid_: Move, play, tactic

**Placed shot**:
A Return whose segment and English are chosen to send the Ball where the opposing Paddle is not.
_Avoid_: Aimed shot, angle shot

**Ricochet**:
A Return off a Paddle's end: the Ball is let pass just beside the face, then the Paddle is driven into it, so it leaves steep and faster than the Rally, bouncing between the Walls. Like any touch of a Paddle's side it never speeds the Rally up.
_Avoid_: Side shot, bank shot, edge hit

**Highscore**:
The most Points the player has finished a one-player Match with, won or lost, kept from one visit to the next. Two-player Matches, abandoned Matches, the Playground and Attract mode never change it.
_Avoid_: Best, record, hi-score

**Attract mode**:
A Match the CPU opponent plays against itself, both sides Adaptive, shown while no one is playing; it changes no Highscore and teaches nothing to the CPU opponent a player faces.
_Avoid_: Demo, screensaver, autoplay

**Playground**:
Practice outside any Match: no Points and no Serves left, both ends of the Court closed by Walls, and the Rally's speed set by hand, carried from one Rally to the next. Each side is played by a player, the CPU opponent or no one (an empty side), changed while it runs.
_Avoid_: Practice mode, sandbox, free play

## Ball control

**Segmented paddle**:
A Paddle split into segments where the segment the Ball strikes sets the angle of the return.
_Avoid_: Hit zones

**English**:
Angle a player puts on the Ball at the moment of the return: the Ball's angle comes from the segment of the Segmented paddle it strikes, pushed further in the direction the Paddle is moving.
_Avoid_: Spin, curve

**Twist**:
The Paddle wound up on the spot while its player holds Fire: it stops moving and turns, a little more each moment up to a limit, so its face points up or down, whichever way the player pointed it when the Twist began, with a key or a flick of the mouse; pointed neither way there is no Twist. Releasing Fire swings it back upright.
_Avoid_: Twist the pad, tilt, windup or Twist (for the whole move, a Stroke), super hit, power shot

**Swing**:
The Paddle swinging back through upright and past it, further the more it was wound up, then settling upright, after its player releases Fire from a Twist.
_Avoid_: Release, unwind

**Stroke**:
One Twist and the Swing that follows it, from Fire pressed with a direction until the Paddle settles upright. A Stagger cuts it short and blocks the next one until it ends.
_Avoid_: Windup, move, swing (for the whole move)

**Backward half**:
The half of a turned Paddle on the side its face is turned to, leaning away from the Net; in a Swing it moves towards the Net, into the Ball.
_Avoid_: Back, rear half

**Forward half**:
The other half of a turned Paddle, leaning towards the Net; in a Swing it moves away from the Net, giving way under the Ball.
_Avoid_: Front half

**Plain Return**:
Any Return off a Paddle's face that is neither a Smash nor a Block: upright, held in a Twist, or settling after a Swing. Its segment and English set its angle, counted from the face as it is turned.
_Avoid_: Upright Return, normal hit

**Smash**:
A Return made in a Swing's forward swing off the Backward half: the Ball leaves orthogonal to the Paddle's face, and the Rally gets faster for the rest of the Rally, by more the further the Paddle was wound up.
_Avoid_: Super hit, power shot, spike

**Fire look**:
How a Smashed Ball looks until it next touches a Paddle or leaves the Court: burning and flickering, with a fire trail behind it.
_Avoid_: Flame mode, burning ball, power-up

**Block**:
A Return made in a Swing's forward swing off the Forward half, which gives way and soaks up the Ball's energy: the Ball leaves orthogonal to the Paddle's face at a fraction of the speed it arrived at, never slower than a Serve, until it next touches a Paddle. A Block of a Smash cancels the Smash, though the Rally keeps the speed that Smash gave it.
_Avoid_: Mishit, Miss (the Ball leaving the Court), dud, soft shot, drop shot, guard, parry

**Stagger**:
A Paddle locked upright for a few moments, unable to move or Twist, after a Smash fast enough meets it with a Plain Return or its side; only a Smash or a Block answers one without it. The Ball still goes back.
_Avoid_: Stun, recoil, jolt

## Input

**Fire**:
The button a player holds to Twist their Paddle and releases to Swing it: a key or the mouse button.
_Avoid_: Action, trigger

## Sound

**Sound**:
All of the game's Sound effects, which players can turn off and on again at any time.
_Avoid_: Audio, volume, mute

**Sound effect**:
A short sound marking one event of play (a Return, Wall bounce, Miss, Ace, Twist, Smash, Block, Stagger or Serve).
_Avoid_: SFX (in prose), beep, jingle
