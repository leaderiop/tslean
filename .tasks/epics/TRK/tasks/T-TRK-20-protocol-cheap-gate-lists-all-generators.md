---
id: T-TRK-20
title: "PROTOCOL §7 cheap gate names every generator --check a translator or tsir change can move"
phase: TRK
lane: process
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-TRK-10, T-TRK-12, T-BLT-09]
human_gate: null
touches:
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T20]
fulfils: []
relates: [T-TRK-12]
---

# T-TRK-20 — The cheap gate lists every generator `--check`

> **Filed 2026-10-05 under PROTOCOL §6.5** (process-doc gap found while reviewing T-BLT-06).

## Goal
PROTOCOL §7's cheap-gate bullet says "the `--check` form of every generator whose output the task can change" and an implementer has to guess which. It names them.

## Why
`scripts/` holds five generators with a `--check` form: `gen-tsir-goldens.mjs`, `gen-corpus-lean.mjs`, `gen-loop-examples.mjs` (check step 53), `gen-lean-grids.mjs` and `gen-lean-tokens.mjs`. A translator or tsir change can move the loop examples (they are extracted and translated), the Lean grids and the Lean tokens, but an implementer who runs only the cheap gate and the two corpus generators does not run them, and the miss surfaces only in the reviewer's full `pnpm check`.

## Findings addressed
- T20 (new): the cheap-gate list is incomplete.

## Decision
- PROTOCOL §7 / §8 "Regenerated artifacts": D-11's class is closed to the four artifact globs plus the trackers; the loop examples, grids and tokens are checked by `--check` gates that are NOT D-11 artifacts (the generators write other trees). This task does not enlarge D-11; it only lists the commands.

## Read first
- `.plan/PROTOCOL.md` §7 (the cheap-gate bullet), §8 "Regenerated artifacts", §9 R4.
- `ls scripts/gen-*.mjs`; for each, `rg -n "gen-<name>" scripts/check-steps scripts/run-check.mjs package.json` to find its check step and the inputs it reads (which packages, which files).

## Deliverables
- PROTOCOL §7: the cheap-gate bullet lists, with the command form `node --experimental-strip-types scripts/gen-<name>.mjs --check`, every `scripts/gen-*.mjs` that has `--check`, and a one-line map from "what you changed" to "which generators to run" (translator/tsir/front changes: all of them; Lean-library changes: grids and tokens; and so on, derived from the inputs, not guessed). It states that a generator not on the list is added there when it gains a `--check`.
- No other process file; keep the append-only rows of §8 untouched. If `tests/check-plan.test.ts` asserts PROTOCOL §7 text, keep it passing.

- **PROTOCOL §14 (resource rules; added 2026-10-05, `[claude-filer21]`), two notes.**
  1. **Skipped full check.** The heavy phase of `pnpm check` refuses to start below `TSL_MIN_FREE_GB` (default 5 GiB free on the temp volume). When a required full check was skipped for disk, the handoff says so explicitly (`full-check: skipped (disk)`), and the reviewer must not merge on it: free space and run it first.
  2. **Worktree hygiene.** After a task lands, the implementer or reviewer removes the worktree AND its `.lake` and `.tmp`; the orchestrator lists the stale sibling `tsl-*` worktrees at each phase and reports their size.
  Add the matching line to §9 (reviewer) if §9 lists the merge preconditions. Findings: T20 covers this process-doc gap.

## Interface
Documentation only.

## Instructions
1. Derive the input set of each generator from its source.
2. Edit §7; run each listed `--check` once on a clean main worktree to confirm the command string is exact (exit 0).

## Tests replaced (deleted / moved)
- None. `tests/check-plan.test.ts` unchanged.

## Acceptance criteria
- [ ] every `scripts/gen-*.mjs` with a `--check` appears in §7 — `for f in scripts/gen-*.mjs; do grep -q "$(basename $f)" .plan/PROTOCOL.md || echo MISSING $f; done` prints nothing
- [ ] each listed command exits 0 on a clean tree
- [ ] §14 carries both notes (skipped full check is stated and blocks the merge; worktree hygiene and the orchestrator's stale `tsl-*` listing) — `grep -n 'TSL_MIN_FREE_GB\|stale' .plan/PROTOCOL.md` shows them in §14
- [ ] `pnpm vitest run tests/check-plan.test.ts` exit 0; `node scripts/check-plan.mjs` exit 0

## Pitfalls
- T-TRK-12 also edits PROTOCOL.md (§5/§6.5/§9 snippets); the order is by `depends_on` if check-plan reports V8.

## Out of scope
- Making any generator part of the D-11 regenerated class; changing `pnpm check`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
