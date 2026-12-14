## Code layout

The game is plain scripts in `src/`, loaded in order by `index.html` with `<script src>` (ADR-0010), not one inline script: this overrides the omarchy-make-game skill's one-file rule. Edit the game in `src/`, not by inlining code back into `index.html`, and use no `import` or `export`: the page must keep playing when opened from `file://`. A new file needs its own `<script>` tag, placed after every file it uses at load time.

Files with no THREE, DOM or sound (`src/match.js`, `src/adaptive.js`) are tested in Node: run `node --test test/`. Such a file ends by exporting its names when `module` exists.

## Agent skills

### Issue tracker

Issues live in GitHub Issues on `adamico/omarchy-mypong-game`, used through the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Uses the five default triage labels (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
