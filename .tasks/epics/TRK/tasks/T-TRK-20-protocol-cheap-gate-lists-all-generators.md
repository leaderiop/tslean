---
id: T-TRK-20
title: "PROTOCOL §7 cheap gate names every generator --check a translator or tsir change can move"
phase: TRK
lane: process
status: done
owner: wf129-impl-T-TRK-20
claimed_at: 2026-12-22T21:16Z
size: S
priority: normal
depends_on: [T-TRK-10, T-TRK-12, T-BLT-09, T-P2-96, T-P2-101]
human_gate: null
touches:
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T20, T22]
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

- **PROTOCOL §7 / §9 evidence rules (added 2026-10-05, `[claude-filer22]`; finding T22).** Three text changes:
  1. **Ticks cite a run.** §7: an acceptance box may be ticked only for a command actually run, and the handoff cites that command with its exit code. A box for a command that was not run stays unticked and is listed under Deviations (the T-OUT-05 implementer ticked "`pnpm check` exits 0" without running it). §9 step 2: the reviewer treats a tick with no cited exit code as unticked.
  2. **Deleting or rewiring tasks run the full gate.** §7: a task that DELETES or REWIRES code (a removed module or table, a call site moved to a new owner, an import graph change) must run the full `pnpm check` and the complete suites of every package it touched or whose code it imported from, on the final tree, regardless of the cheap-gate rule (T-CHK-21 merged on a cheap gate and broke two translate tests, T-CHK-27). The "not required to run the full `pnpm check`" sentence gains this exception.
  3. **Load flakes.** §7/§9: the "rerun alone" rule for a load-sensitive failure requires the handoff to record `uptime` (1-minute load) at the failing run and at the passing rerun, and the test's file and name; a failure that repeats alone at low load is not a flake.

- **PROTOCOL §9 (merge step; added 2026-10-06, `[claude-filer]`; finding T22).** The T-TRK-23 merge showed a driver script that merged although a check failed after the rebase. §9 gains the sentence: "a post-rebase failure stops the merge: investigate and rerun BEFORE merging, not after". A driver script that merges must exit before the merge on any non-zero post-rebase command. Acceptance: `grep -n 'post-rebase failure stops the merge' .plan/PROTOCOL.md` shows it in §9.

## Interface
Documentation only.

## Instructions
1. Derive the input set of each generator from its source.
2. Edit §7; run each listed `--check` once on a clean main worktree to confirm the command string is exact (exit 0).

## Tests replaced (deleted / moved)
- None. `tests/check-plan.test.ts` unchanged.

## Acceptance criteria
- [x] every `scripts/gen-*.mjs` with a `--check` appears in §7 — `for f in scripts/gen-*.mjs; do grep -q "$(basename $f)" .plan/PROTOCOL.md || echo MISSING $f; done` prints nothing
- [x] each listed command exits 0 on a clean tree
- [x] §14 carries both notes (skipped full check is stated and blocks the merge; worktree hygiene and the orchestrator's stale `tsl-*` listing) — `grep -n 'TSL_MIN_FREE_GB\|stale' .plan/PROTOCOL.md` shows them in §14
- [x] §7 and §9 carry the three evidence rules (ticks cite a run and exit code; delete/rewire tasks run the full gate; load flakes record load averages) — `grep -n 'exit code\|DELETES or REWIRES\|load average' .plan/PROTOCOL.md` shows each in §7 or §9
- [x] §9 carries the post-rebase rule — `grep -n 'post-rebase failure stops the merge' .plan/PROTOCOL.md` shows it in §9
- [x] `pnpm vitest run tests/check-plan.test.ts` exit 0; `node scripts/check-plan.mjs` exit 0

## Pitfalls
- T-TRK-12 also edits PROTOCOL.md (§5/§6.5/§9 snippets); the order is by `depends_on` if check-plan reports V8.

## Out of scope
- Making any generator part of the D-11 regenerated class; changing `pnpm check`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-22T21:20Z · wf129-impl-T-TRK-20 · in-progress → review
- Did: `.plan/PROTOCOL.md` only. §7: ticks cite a run and its exit code; the cheap-gate bullet points to a new generator map (five commands, what each reads, its gate, and "what you changed → which to run"); exception (c), DELETES or REWIRES → full check; the load-flake record. §9: step 2 treats a tick with no exit code as unticked; step 3 gains three merge preconditions (post-rebase failure, disk-skipped check, flake record). §11 rule 10 points at the flake record. §14: the skipped-full-check and worktree-hygiene notes.
- Acceptance (tree below, 1-minute load 16.27):
  - `for f in scripts/gen-*.mjs; do grep -q "$(basename $f)" .plan/PROTOCOL.md || echo MISSING $f; done` → exit 0, prints nothing (5 generators, all with `--check`)
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 53 goldens byte-identical
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `node --experimental-strip-types scripts/gen-loop-examples.mjs --check` → exit 0
  - `node --experimental-strip-types scripts/gen-lean-grids.mjs --check` → exit 0
  - `node --experimental-strip-types scripts/gen-lean-tokens.mjs --check` → exit 0, 223 tokens
  - `grep -n 'TSL_MIN_FREE_GB\|stale' .plan/PROTOCOL.md` → exit 0, §14 lines 353 and 354
  - `grep -n 'exit code\|DELETES or REWIRES\|load average' .plan/PROTOCOL.md` → exit 0, §7 lines 171, 172, 197; §9 lines 260, 268
  - `grep -n 'post-rebase failure stops the merge' .plan/PROTOCOL.md` → exit 0, §9 line 268
  - `pnpm vitest run tests/check-plan.test.ts` → exit 0, 233 passed (also 233 passed before the edit)
  - `node scripts/check-plan.mjs` → exit 0, 769 tasks valid
- Gates: `node scripts/check-plan.mjs --touches-diff T-TRK-20` → exit 0; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `pnpm typecheck:packages` → exit 0. No package touched, so no package suite. Full `pnpm check`: not run, deferred to §9 step 5 (no §7 exception matches).
- Tree: 9dabf046b91a181555302ce6abb17073ddeb60da (commit 85e89e10e, before this handoff); base c9639a925
- Baseline-only: not measured (no full run)
- Probes: no code, so no implementation mutations. The map was derived by recording every module load and file read of each `--check` (in-process preload), then probed by hand, each edit reverted: a new `notation` in `lean/TsLean/Value.lean` → tokens exit 1, grids exit 0; a changed row value in `zones.json` → grids exit 1. A first `zones.json` edit left grids at exit 0: it had hit the `range` header, which the grid does not render. The other rows rest on the recorded reads alone.
- Regenerated artifacts: unchanged.
- Flakes: none.
- Evidence: commit 85e89e10e.
- Deviations: (1) the task's example "Lean-library changes: grids and tokens" is not what the inputs say: `gen-lean-grids` reads no Lean library file (only its own `Grid*.lean` outputs), so the map sends library changes to tokens only, and front, tsir and translate changes to goldens/corpus/loops rather than "all of them"; it closes with "in doubt, run all five". (2) §11 rule 10 got a cross-reference that the Deliverables do not name, so it cannot contradict §7. (3) Exception (c) reinstates an implementer full run for deleting or rewiring tasks, as this task orders, on top of the 2026-12-01 amendment; the §9 solo exceptions still name (a) and (b) only, so such a task may ride a train.
- Open: `gen-lean-tokens --check` has no check-step; its gate is the vitest file `packages/translate/test/lean-reserved-names.test.ts` (the map says so). None filed.
- Next: review; the diff is process text only.

### 2026-12-22T21:24Z · wf129-rev-T-TRK-20 · review (approved, stays in review for the train)
- Verdict: approved (train).
- Did: reviewed the diff against Deliverables, Out of scope and Pitfalls: two files, both inside `touches`; both TRACKER files untouched; §8 rows untouched. Rebase onto `main` (c9639a925): already up to date, so every result below is on the final tree 877a20b3cb6ee0d515c08e57945782aa32718939 (commit bd9a8434a, before this entry).
- Acceptance, all re-run:
  - the `gen-*.mjs` loop → exit 0, prints nothing
  - `node --experimental-strip-types scripts/gen-{tsir-goldens,corpus-lean,loop-examples,lean-grids,lean-tokens}.mjs --check`, one command each → exit 0, five times
  - `grep -n 'TSL_MIN_FREE_GB\|stale'` → exit 0, §14 lines 353 and 354; `grep -n 'exit code\|DELETES or REWIRES\|load average'` → exit 0, §7 lines 171, 172, 197 and §9 lines 260, 268; `grep -n 'post-rebase failure stops the merge'` → exit 0, §9 line 268
  - `pnpm vitest run tests/check-plan.test.ts` → exit 0, 233 passed; `node scripts/check-plan.mjs` → exit 0, 769 tasks valid
- Pre-merge gate: `check-plan.mjs --touches-diff T-TRK-20`, `check-front-hygiene.mjs`, check-step `10-plan-lint`, `pnpm typecheck:packages` → each exit 0. Train-bounce guards (8 files) plus `check-plan.test.ts`, one vitest run → exit 0, 9 files, 545 passed. No package touched, so no package suite.
- Baseline-only: not measured (the full gate is the train's).
- Probes:
  - Reads recorded again with an independent preload (fs and module loads). Three reads are not in the table, none a missing trigger: the goldens load `packages/translate/src` through `corpus.ts` but do not depend on it (probe below); the grids read `.reports/tsl/jsnum/boundary-grid.json`, which is one of their own outputs; the goldens and loop examples read the TypeScript and `effect` packages, whose change goes through `pnpm-lock.yaml`, §7 exception (a).
  - Map rows probed by edit, each reverted (generators that exit 1): translate header text → corpus, loops; the `tsir/0.17` spelling → goldens, corpus; a function added to a corpus source → goldens; one added to the loop fixture → loops; a golden edited → goldens, corpus; a `notation` in `External.lean` → corpus, tokens. Every one is in the map's set. A renamed zone in `zones.ts` moved nothing: that row is wider than needed, which is safe. The `packages/front/src` and `packages/cli/src` rows rest on the recorded reads.
  - 3 text mutants (a generator dropped from §7, the post-rebase sentence removed, both §14 notes removed): each caught by its acceptance grep.
- Regenerated artifacts: R4: nothing to regenerate; all five `--check` exit 0.
- Flakes: none.
- Deviations: (1) accepted, reproduced: translate, tsir and `External.lean` edits leave the grids at exit 0, and the grids read no library file except their own outputs, and the task asks for a map derived from the inputs. (2) accepted: §11 rule 10 would otherwise ask for less than §7. (3) accepted: the task orders exception (c), and does not ask for a new solo exception in §9.
- Open: `gen-lean-tokens --check` has no check-step; the vitest file named in the map gates it, so no gap in `pnpm check`. Nothing filed.
- Next: the merge train (§9.1).

train: ready

### 2026-12-22T22:13Z · wf129-train-1 · review → done (merge train, PROTOCOL §9.1)
- full gate: train wf129-train-1, `TSL_CHECK_PROFILE=ci pnpm check` → exit 0, "run-check: all steps passed"; 17521 tests passed, 3 failed (the 3 known `evaluate-decision.differential` tests). Baseline-only: yes. The profile is the one PROTOCOL §14 requires: check-step 68 and the Stryker-starting test files did not run.
- Tree of the gate: ec1a6fa87 (T-TRK-21, T-TRK-20, in that order) on `main` c9639a925, applied without conflict; run once, 1-minute load 12.63 at the start. `main` did not move during the gate. After it, only the two task files changed (these entries). R4: no regenerated artifact listed.
- Flakes: none.
- Open: none. The task has no "`pnpm check` exits 0" acceptance line to tick.
