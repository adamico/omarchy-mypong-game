## Code

**Before writing or reviewing code** in `src/`, `test/` or `index.html`, read `CODING_STANDARDS.md`. The game is plain scripts in `src/` (ADR-0010): this overrides the omarchy-make-game skill's one-file rule.

**Check the code** with `bin/check`: every script parses and every test passes, printing only failures. The pre-commit hook and CI run it too.

**Check the page** with `omarchy agent look page "$PWD/index.html#seed=1"`, which reports console errors and a screenshot; the omarchy-make-game skill covers `--keys` and `--after`.

## Agent skills

### Issue tracker

Issues live in GitHub Issues on `adamico/omarchy-mypong-game`, used through the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Uses the five default triage labels (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
