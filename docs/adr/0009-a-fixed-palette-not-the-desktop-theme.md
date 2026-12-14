# A fixed palette, not the desktop's theme

The game draws in one fixed palette whatever the desktop's theme: Vantablack's black and white, with the hues from the C64's own palette (Colodore, as in the original's `art/c64-colodore.gpl`), a few of them lifted so they read on a dark Court. It ignores the colours Game Vibes passes in, although Game Vibes games are meant to follow the theme. A theme's named colours do not keep their meaning: Lupine's `cyan` and `orange` are both blue and Rosé Pine's are both salmon, so the two sides, their Points and their goal lines could not be told apart, and the Fire look could burn blue. The Court floating in a starfield also needs a dark background, and a light theme turned the Ball black and washed out the glows.

## Considered Options

- **Following the theme, with a light-mode tuning of every effect and a check that falls back to the C64 hues when a theme's side colours are too close.** It could be made to work, but every new theme was a new chance to break the look, and the light Court never looked as good as the dark one.

## Consequences

- On a light desktop the game is a dark window. Its title, pause, help and end screens are dark too.
- The game's `DARK` / light branches no longer run. They are left in place, and would matter again only if this decision is reversed.
