# Points and Serves left replace the Score

A Match no longer counts Misses to 11. Each player earns Points on every Miss for their own Returns in that Rally: the full rate per Return when the opponent missed, half the rate when they missed themselves. A Match is a fixed, visible number of Serves left (9), and the player with more Points when they run out wins, with extra Serves while the Points are level. A Serve that goes past with no Return is an Ace, not a Miss: the receiver's opponent earns a bonus (5 times the per-Return rate) and the Serve is taken again, using up none of the Serves left. The aim is to reward long Rallies over quick kills, and to give v2's Twist and Smash something to score into.

We rejected keeping the Score and the win at 11 with Points as the winner, because a player ahead on Points could let Serves go past to push the opponent's Score to 11 and end the Match early. We rejected a Points target (first to 1000) because Serves left makes the Match's length visible and fixed. We rejected Points shown beside an unchanged Score, because then Points would not reward anything until v2. We rejected counting an Ace as a Miss, because a player ahead could then still burn Serves left by letting Serves go past.

## Consequences

- The Score, `WIN_SCORE` and the Score digits 0-19 go; the large digits show Points, and the Score pop and border flash follow Points.
- Points have no upper limit. The C64 game's four digits capped them at 9999; this game draws them as text, and a Match of very long Rallies can pass 10,000.
- A player who keeps letting Serves go past can stall a Match forever, but each Ace pays the opponent: stalling only loses.
