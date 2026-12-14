'use strict';

const POINTS_PER_RETURN = 10, ACE_BONUS = 50, MATCH_SERVES = 9;

// A fresh Match (ADR-0002): both players' Points at zero, every Serve left, the first Serve to cyan.
// Players are indexes: 0 is cyan, 1 is orange.
function newMatch() {
  const points = [0, 0];
  let servesLeft = MATCH_SERVES, serveTo = 0, winner = null;
  const over = () => winner !== null;
  const extraServe = () => servesLeft === 0 && !over();
  return {
    get points() { return [...points]; },
    get servesLeft() { return servesLeft; },
    // The player the next Serve goes towards.
    get serveTo() { return serveTo; },
    get over() { return over(); },
    // 0 or 1 once the Match is over, else null.
    get winner() { return winner; },
    // Whether the next Serve is an Extra Serve.
    get extraServe() { return extraServe(); },

    // The Ball left the Court past player `past`, after `returns` Returns by each player in that Rally.
    // No Return at all is an Ace: the opponent earns the bonus and the Serve is taken again. Otherwise it is
    // a Miss: the full rate per Return to the opponent, half to `past`, and one Serve left used up.
    // The next Serve goes towards `past`.
    ballLeft(past, returns) {
      if (over()) throw new Error('the Match is over');
      const other = 1 - past, earned = [0, 0];
      const ace = returns[0] + returns[1] === 0;
      if (ace) earned[other] = ACE_BONUS;
      else {
        earned[other] = POINTS_PER_RETURN * returns[other];
        earned[past] = POINTS_PER_RETURN / 2 * returns[past];
        servesLeft = Math.max(0, servesLeft - 1);
      }
      points[0] += earned[0]; points[1] += earned[1];
      serveTo = past;
      if (servesLeft === 0 && points[0] !== points[1]) winner = points[0] > points[1] ? 0 : 1;
      return { ace, earned, over: over(), winner, extraServe: extraServe() };
    },
  };
}

if (typeof module !== 'undefined') module.exports = { newMatch, POINTS_PER_RETURN, ACE_BONUS, MATCH_SERVES };
