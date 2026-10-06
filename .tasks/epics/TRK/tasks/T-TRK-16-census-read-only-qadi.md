---
id: T-TRK-16
title: "The qadi census builds its Lean cache outside ../qadi, so ../qadi is read-only for every census run"
phase: TRK
lane: process
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-PIPE-07, T-P0-64, T-P6-02, T-TRK-14, T-FLOW-19]
human_gate: null
touches:
  - "scripts/tsl-census.mjs"
  - "tests/tsl-census-readonly.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T17]
fulfils: []
relates: [T-SRC-04, T-TRK-08, T-P0-13]
---

# T-TRK-16 — The census does not write inside ../qadi

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-BLT-03 reviewer's report, item (6) (`[claude-filer19]`).
>
> **Checked first, per §6.5:** T-SRC-04 (and T-BLT-05, T-CHK-06, T-FLOW-11) only REGENERATE `.reports/tsl/census/qadi.json` by running the script; none edits `scripts/tsl-census.mjs`. Open tasks that do edit the script: T-PIPE-07, T-P0-64, T-P6-02 (listed in `depends_on`, V8). `vitest.config.ts` (`SPAWNING_TESTS`) is shared with T-TRK-14 (listed). T-SRC-04 is not blocked and needs no edge; it benefits.

## Goal
`node scripts/tsl-census.mjs` (and the timing-only `measureQadi` used by `bench-front.mjs`, and `--worker` mode) never creates, modifies or deletes any file under the qadi checkout (`../qadi` or `QADI_SRC`). The per-file tsconfigs it writes to `node_modules/.cache/tsl-census` inside qadi (`scripts/tsl-census.mjs` around :95) are written under the repository's `.tmp/` (or an `os.tmpdir()` `mkdtemp`, removed in `finally`), with absolute `extends`/`files` pointing back at the read-only qadi tree.

## Why
The repository rule is that `../qadi` is read-only (the owner decided not to touch it, FINDINGS T3). The census contradicts it: every agent and reviewer who ran it created `../qadi/node_modules/.cache/tsl-census`. Nothing proves the rule, so it erodes silently.

## Findings addressed
- T17.

## Decision
- D-01 (the programme leaves `../qadi` untouched; scripts write only to the repo `.tmp/` or the OS temp dir).

## Read first
`scripts/tsl-census.mjs` (:79-130 `measureQadi`/cache dir, the `--worker` branch, the main run), `scripts/bench-front.mjs`, `vitest.config.ts` (`SPAWNING_TESTS`).

## Deliverables
- `scripts/tsl-census.mjs`: the cache/tsconfig directory is a `mkdtemp` under `.tmp/` (or `os.tmpdir()`), cleaned in `finally` and by an owner-file sweep for killed runs; the `--worker` invocation receives the path; the canonical JSON output is byte-identical to before (the census must still reproduce `qadi.json`).
- `tests/tsl-census-readonly.test.ts` (added to `SPAWNING_TESTS`): builds a fixture copy standing in for qadi (a tiny `packages/core/src` plus `tsconfig.base.json` and a `node_modules` stub, via `QADI_SRC`), records a hash of every file and the mtime of every file and directory under it, runs the census on it, and asserts the tree (names, contents, mtimes) is unchanged. A second case runs the census with the fixture marked read-only (chmod a-w on directories) and it still succeeds.
- Mutation proof: point the cache directory back at `<qadiRoot>/node_modules/.cache/tsl-census`; the test fails.

## Tests replaced (deleted / moved)
- **New at the interface:** as in Deliverables.
- **Deleted:** none.
- **Kept unchanged (regression guards):** every existing test of the touched files passes untouched.

## Acceptance criteria
- [ ] `pnpm vitest run tests/tsl-census-readonly.test.ts` passes; the mutation fails it
- [ ] `node scripts/tsl-census.mjs` on the real `../qadi`: `.reports/tsl/census/qadi.json` `cmp` identical to before, and `find ../qadi -newer <timestamp file> -not -path '*/.git/*'` is empty
- [ ] `rg -n "node_modules.*tsl-census" scripts/` → no match inside the qadi root
- [ ] `pnpm check` exits 0
- [ ] `node scripts/check-plan.mjs --check-trackers` exits 0 on `main` after the merge

- **Who refreshes `qadi.json`, and when (added 2026-10-06, `[claude-filer]`, from the T-CHK-11 implementer's gap 4; finding T17).** The committed `.reports/tsl/census/qadi.json` is stale against the current `../qadi` (it was produced at qadi c75220e; a newer qadi checkout gives a different file on main too), so the census `cmp` acceptance of any task compares against an out-of-date baseline. This task states, in `docs/` (or the script's header comment, and PROTOCOL §7 if it lists the census) AND in its handoff, who refreshes `qadi.json` and when: the proposal is "the task that first changes census output (translator, front or registry behaviour) regenerates it in its own diff, and the T-TRK-EXIT run regenerates it once against the then-current `../qadi` after recording the qadi commit in the file's provenance"; the census run records the qadi `HEAD` it measured, and a mismatch between that and `../qadi` is reported by the script as a warning, never a silent success. Checked first: no open task (T-SRC-04, T-BLT-05, T-CHK-06, T-FLOW-11 only regenerate it) covers the staleness; the refresh itself stays out of scope here (the owning task regenerates, never hand-edited).

## Out of scope
- Regenerating `qadi.json` (the owning BLT/SRC tasks do). Any change to what the census measures.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
