# The Rally speeds up only on Smashes, by how far the Paddle was wound up

Only a Smash makes a Rally faster, for the rest of the Rally, and the Smashed Ball leaves at the Rally's new speed. How much faster depends on how far the Paddle was wound up in the Twist before Fire was released: half a step for a quick flick, one step for a middle wind-up, a step and a half for a full one. Once the Rally has climbed 3 steps (two full Smashes), a Smashed Ball Staggers any Paddle that meets it with a Plain Return; only a Smash or a Block answers it without one. The aim is to make speed something a player chooses and pays for: a longer wind-up raises the stakes more, but leaves the Paddle standing still for longer.

## Considered Options

- **A fixed step per Smash, Staggering after the third** (the C64 game's ADR-0005, which this game followed at first). It left no reason to wind a Twist further than needed to Smash.
- **A speed-up on every Return, with a Smash that doubles the Ball's speed for one crossing.** The doubling made Rallies feel exponential, and Smashes answering Smashes felt no different from a single one.
- **A Smash burst that drops back after one crossing.** Then a Rally would never get faster at all.
- **Staggering a Return off a Paddle held in its Twist, of any Smash.** Holding a Twist against a Smash then had no reason except to punish its user, and a Return off an upright Paddle was a free escape.

## Consequences

- A passive Rally of Plain Returns stays at the Serve's speed and can last a long time; Points still pay per Return (ADR-0002).
- The CPU opponent never plans a Block: against a Smash fast enough to Stagger it, it rolls a counter chance for a Smash back; otherwise its usual Smash chance.
