# Coding standards

How code is written in `src/`, `test/` and `index.html`. Each rule's reason is in the ADR it cites.

## Files

- The game is plain scripts in `src/`, sharing one global scope, each loaded by its own `<script src>` in `index.html`, so the page plays when opened from `file://` (ADR-0010).
- A file's `<script>` tag comes after every file it uses at load time (ADR-0010).
- Each file starts with `'use strict'` (ADR-0010).

## Names

- Every top-level name is unique across `src/`, and leaves the browser's own `window`, `document`, `location` and `top` to the browser (ADR-0010).
- A file whose names would otherwise be generic verbs (`think`, `plan`, `read`) prefixes them with its own name, as `cpu.js` does: `cpuThink`, `CPU_DRIVE_T`.

## Headless files and outcomes

- A **headless** file touches no THREE, DOM, sound or storage. It ends by exporting its names when `module` exists, and has a test in `test/`, run by `bin/check` (ADR-0010).
- The game's rules (the Rally, the Match, the Adaptive CPU) live in headless files. A rule returns an **outcome**: a plain object saying what happened, or, for a step in which several things can happen (the Court's), a list of them as **events**, each a plain object with a `type`. Its caller plays the sound and the juice from the outcome.

## Comments

- A comment sits directly above a function definition (`function f`, `const f = (…) =>`, or a method) and says what the function does, or why, in the glossary's terms. `test/standards.test.js` checks this across `src/`, `test/` and `index.html`.
- A decision behind the code is recorded as an ADR in `docs/adr/`.
