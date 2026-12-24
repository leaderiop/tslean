---
id: T-P6-121
title: "check-plan holds more than one programme in the .tasks root: each programme has its own finding register, epics and exit"
phase: P6
lane: process
status: done
owner: wf143-impl-T-P6-121
claimed_at: 2026-12-24T15:58Z
size: M
priority: critical-path
depends_on: [T-P6-115, T-P6-116]
human_gate: null
touches:
  - "scripts/check-plan.mjs"
  - "tests/check-plan.test.ts"
  - ".plan/PROTOCOL.md"
  - ".tasks/README.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-121 — check-plan holds more than one programme in the .tasks root: each programme has its own finding register, epics and exit

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by the orchestrator, from the architecture review of 2026-12-23 and the owner-delegated agent panel (wf_0b6026d1-bd4), step 0(e) of the panel's ordering. It is filed in P6, on the precedent of T-P6-119, so that the running programme exit T-TRK-EXIT is not reopened for tooling. It depends on T-P6-115 (claimed) and T-P6-116 (todo), which also edit `.plan/PROTOCOL.md`. The panel record is `.tasks/reports/AR2-filing-plan.md`.

## Goal
`node scripts/check-plan.mjs` validates a second programme beside the first: programme R1 (`.tasks/FINDINGS.md`, exit T-TRK-EXIT, the 13 epics of today) and programme R2 (`.tasks/FINDINGS-R2.md`, exit T-ARC-EXIT, epics ARC, PAN, VERD, FORM, ORCL, CARR). Finding coverage (V5) is checked per programme, so the open tasks of programme 2 never enter T-TRK-EXIT's closure, and a `done` T-TRK-EXIT stays valid beside open R2 closers.

## Why
The panel's programme-2 plan (`.tasks/reports/AR2-filing-plan.md`) cannot be committed today. On `main` `3adfc98b2`:
- `EPIC_ORDER` is hard-coded (`scripts/check-plan.mjs:11`), and an epic README whose h1 is not in it is an error (`:179`: `unknown epic … (known: …)`). The task-id regex is built from it (`:72`).
- Only `.tasks/FINDINGS.md` is loaded (`:216-225`), and `FINDING_ID` (`:74`) accepts only `B<n>`, `T<n>` and `C<nn>.<n>`.
- V5 (`:633-648`) makes T-TRK-EXIT depend, transitively, on every task that closes any finding. New closers of a second register would reopen T-TRK-EXIT, and T-TRK-EXIT's Pitfalls forbid adding new candidates to its register.

Without this task, programme 2 must either go into `FINDINGS.md` (which T-TRK-EXIT's acceptance and §6(b) forbid) or bypass V5 (a weaker gate, PROTOCOL §11 rule 4).

## Decision
- The owner-delegated agent panel of 2026-12-24 (run wf_0b6026d1-bd4), recorded in `.tasks/reports/AR2-filing-plan.md` §"Structure": one register and one exit per programme, finding ids `R<cc>.<n>[a-z]` for programme 2, the six epic codes, V5 per programme. The formal decision record D-23 (programme 2 integration; it reopens D-01 §6 V5 and the PROTOCOL §15 wording) is written in the plan commit that files programme 2, after this task merges. If this task finds the panel record wrong, it follows PROTOCOL §10.
- D-01 (the `.tasks` root is one graph with one validator, gated by check-step 10) is unchanged otherwise: one loader, one graph, one cycle check, both trackers.

## Read first
- `scripts/check-plan.mjs:8-14`, `:70-76`, `:165-226` (`loadTasksRoot`), `:410-425` (the `.tasks` id order), `:500-660` (V1 to V5), and the tracker renderer's findings-coverage section.
- `tests/check-plan.test.ts` (its fixture roots and the V5 tests).
- `.tasks/decisions/D-01-plan-integration.md` §6 and the V5 row (`:194`); PROTOCOL §15; `.tasks/README.md` §"Tracking".
- `.tasks/reports/AR2-filing-plan.md` §"Structure" and §"Finding register".

## Deliverables
- `scripts/check-plan.mjs`:
  - a `PROGRAMMES` table: `{ id: "R1", register: ".tasks/FINDINGS.md", exit: "T-TRK-EXIT", epics: [the 13 of today] }`, `{ id: "R2", register: ".tasks/FINDINGS-R2.md", exit: "T-ARC-EXIT", epics: ["ARC", "PAN", "VERD", "FORM", "ORCL", "CARR"] }`; `EPIC_ORDER` is derived from it;
  - each register is loaded into one findings map with the programme recorded per id; `FINDING_ID` accepts `R\d{2}\.\d+[a-z]?`, and an `R` id is valid only in programme R2's register (B/T/C only in R1's);
  - a finding id is unique across all registers;
  - V5 per programme: every finding of a register is closed by ≥1 non-dropped task; the programme's exit depends (transitively) on every task that closes a finding of that register, and on no requirement from another register;
  - an epic directory whose code is in no programme is an error, as an unknown epic is today;
  - a programme none of whose epic directories exists is dormant: its register file and exit task are not required. Once one of its epic directories exists, both are required;
  - the `.tasks` tracker shows each epic's programme (a column in the epic totals, and the findings-coverage section grouped by programme).
- `tests/check-plan.test.ts`: the tests below, on fixture roots.
- `.plan/PROTOCOL.md` §15 and `.tasks/README.md` (Map, Epics, Tracking): the `.tasks` root holds programmes; each has a register, epics and an exit; a task's `findings` name ids of its epic's programme; "T-TRK-EXIT closes the programme" becomes "each programme's exit closes it".

## Instructions
1. Write the tests first, on fixture roots, and show them red.
2. Change the loader and V5. Keep every current error message for programme R1 byte-identical where its meaning is unchanged (other tests and agents grep them).
3. Run `node scripts/check-plan.mjs --write` on a scratch copy of `main` and diff both trackers against `main`'s: the only change is the programme column and grouping.
4. Edit PROTOCOL §15 and the README last, and run `npx vitest run tests/check-plan.test.ts` after each edit (it parses PROTOCOL §8).

## Acceptance criteria
- [x] Mandatory tests in `tests/check-plan.test.ts`, each green and each shown red against `main`'s `check-plan.mjs` or by a hand-applied mutant (handoff):
  - an `R` finding of `FINDINGS-R2.md` that no task closes is an error;
  - a task that closes an `R` finding and is not in T-ARC-EXIT's dependency closure is an error;
  - T-TRK-EXIT still must cover every B/T/C finding: removing one closer from its closure is an error;
  - an open programme-2 task that closes an `R` finding does not enter T-TRK-EXIT's V5 closure, and a `done` T-TRK-EXIT stays valid beside open R2 closers (no V3, no V5 error);
  - an unknown epic (a code in no programme) is still rejected;
  - a finding id present in two registers is an error, and an `R` id in `FINDINGS.md` (or a `C` id in `FINDINGS-R2.md`) is an error;
  - a dormant programme (no epic directory) needs no register file and no exit; an active one without its register or its exit is an error;
  - `node scripts/check-plan.mjs --check-trackers` exits 0 on `main` (after `--write` at the merge).
- [x] `npx vitest run tests/check-plan.test.ts` → exit 0
- [x] `node scripts/check-plan.mjs` → exit 0 on the branch, with the same warnings as on `main`
- [x] The tracker diff of step 3 shows only the programme column and grouping (handoff)
- [x] `TSL_CHECK_PROFILE=ci pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1); the diff touches `scripts/**`, so the implementer also runs it once (PROTOCOL §7 exception (a)) — deferred to the sentinel (§9.2)

## Pitfalls
- Weakening V5 by accident weakens a gate (PROTOCOL §11 rule 4): the negative tests above are mandatory, not illustrative.
- The trackers are regenerated only on `main` (PROTOCOL §5); the branch must not edit `.plan/TRACKER.md` or `.tasks/TRACKER.md`.
- The `.tasks` task-id regex (`:72`) and the id sort (`:410-425`) read `EPIC_ORDER`; derive it once, keep R1's epics first in today's order so the tracker's existing sections do not reorder.
- `--touches-diff`, V8, V9 and V10 are unchanged: they work across programmes on the one graph.

## Out of scope
- Writing D-23..D-28, `FINDINGS-R2.md`, the six epic READMEs and their tasks: the programme-2 filing commit after this task merges.
- Any change to the R1 register or to T-TRK-EXIT.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T16:03Z · wf143-impl-T-P6-121 · in-progress → review
- Did: `scripts/check-plan.mjs`: a `PROGRAMMES` table (id, register, finding-id grammar, exit, epics) from which `EPIC_ORDER` is derived (R1's epics first, in today's order); every register is loaded into one map that records the programme of each id; V5 is judged per programme; dormancy by epic directory; a Programme column in the totals and one findings-coverage table per programme. `tests/check-plan.test.ts`: 16 new tests, 2 updated (`EPIC_ORDER`, the real repository's epics). PROTOCOL §15 and `.tasks/README.md`: programmes, registers, exits.
- Acceptance:
  - tests first: `npx vitest run tests/check-plan.test.ts` with `main`'s `check-plan.mjs` → exit 1, 18 failed (the 16 new and the 2 updated), 233 passed
  - `npx vitest run tests/check-plan.test.ts tests/check-step-10-adapter.test.ts tests/check-step-10-plan-lint.test.ts tests/vitest-projects.test.ts` → exit 0, 307 passed (307) (load 45.28); `tests/check-plan.test.ts` was also run after the PROTOCOL and README edits → exit 0, 251 passed
  - `node scripts/check-plan.mjs` → exit 0, 833 tasks, the 5 V11 warnings of `main` plus the stale-tracker warning a task branch has by design
  - Tracker diff (step 3), on a scratch copy of `main` f3aa4498a with this script: `--write` → exit 0, then `--check-trackers` → exit 0. `.plan/TRACKER.md` is byte-identical. `.tasks/TRACKER.md` differs only in the Programme column of §1, and in §5 by one sentence of the note and the heading `### Programme R1`
  - `TSL_CHECK_PROFILE=ci pnpm check`: deferred to the sentinel (§9.2)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs --touches-diff T-P6-121` → exit 0, 4 paths inside; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint` → exit 0. No generator of the §7 map reads a changed file, and no `packages/**` file changed.
- Tree: rebased on `main` f3aa4498a. Hubs: none.
- Baseline-only: yes (no failing test in the runs above; no full check was run)
- Probes: 26 hand-applied mutants of `scripts/check-plan.mjs`, 26 killed, all by `tests/check-plan.test.ts`. One survived the first round (the malformed-id error raised for every letter, not only `R`) and got an assertion. Mutation → killing test:
  - active set never filled; a missing register or a missing exit not reported; either one reported for a dormant programme → "asks nothing of a dormant programme, …" (the dormant pair also fails 40 and more other tests)
  - malformed `R` id skipped; error raised for every letter; `R` grammar with loose digits → "rejects a malformed R id instead of skipping its row"
  - `R` grammar without the letter → "accepts programme R2 beside R1, and an R id with a letter"
  - duplicate within a register or across registers accepted; register grammar not checked; its error dropped → "rejects an id in the wrong register, …"
  - unknown finding accepted → "names the task's own register for an unknown finding"
  - finding of the other programme accepted → "rejects a task that closes a finding of the other programme, …"
  - dropped task counted as a closer → "does not count a dropped task as closing a finding"
  - uncovered finding accepted → "rejects an R finding that no task closes" is one of the 5 that fail
  - exit closure over all registers → "accepts programme R2 beside R1, …" (12 fail)
  - V5 only for R1; exit gap accepted → "requires T-ARC-EXIT to depend on every task that closes an R finding"
  - V5 only for R2; programme exit judged as an epic exit → "still requires T-TRK-EXIT to depend on every T, B and C closer, …"
  - epic-exit check skipped → "requires the exit of an R2 epic to depend on every task of the epic"
  - coverage not grouped; empty group rendered → "shows each epic's programme in the totals …"
  - unknown epic accepted → "rejects an epic that is in no programme beside an active R2"
- Regenerated artifacts: none on the branch; the merge's `--write` changes `.tasks/TRACKER.md` as described above.
- Flakes: none
- Deviations:
  1. No full check by the implementer, although the acceptance line names §7 exception (a): PROTOCOL §9.2 replaces it for this wave.
  2. Three rules the Deliverables only imply: a task that closes a finding of another programme is an error (PROTOCOL §15 now says so); a malformed `R` id is an error, where a malformed B/T/C id is still skipped as before; a register that exists is read even while its programme is dormant, so its findings still need a closer.
  3. One R1 change follows from the uniform dormancy rule: a `.tasks` root with no R1 epic directory no longer needs `FINDINGS.md`. The messages for R1 are unchanged, except that the "unknown epic" list of known codes now includes R2's.
- Open: none.
- Next: the programme-2 filing commit adds `.tasks/FINDINGS-R2.md`, the six epic directories and T-ARC-EXIT together. From the first epic directory on, the register and the exit are required, and the real-repository test expects all six epics.

### 2026-12-24T16:10Z · wf143-rev-T-P6-121 · review → done, approved
- Diff: matches Deliverables and Out of scope; no tracker edit; `--touches-diff T-P6-121` → exit 0. The three deviations are accepted: §9.2 replaces the implementer's full check; the implied rules strengthen V5 and are safe for today's registers; the R1 dormancy change follows from the uniform rule and cannot trigger on this repository.
- Acceptance re-run: `npx vitest run tests/check-plan.test.ts` → exit 0, 255 passed (251 plus my 4); the same test file against `main`'s `check-plan.mjs` → 22 failed, 233 passed. `node scripts/check-plan.mjs` → exit 0, the 5 V11 warnings of `main` plus the two stale-tracker warnings of a branch. Scratch copy of `main`: `--write`, then `--check-trackers` → exit 0; `.plan/TRACKER.md` unchanged, `.tasks/TRACKER.md` changes only in the Programme column (§1) and the note and heading of §5.
- Probes: old and new script give the same errors for 6 states of the real R1 register and exit (unchanged; uncovered rows; duplicate; T-TRK-EXIT without dependencies; unknown finding; malformed row). A simulated programme-2 filing (the 20 register rows of `AR2-filing-plan.md`, six epics, T-ARC-EXIT) → `--write` and `--check-trackers` exit 0, and `tests/check-plan.test.ts` passes there (255).
- Mutations: 18 of my own. First round 12 killed, 6 survived. Five survivors are closed by 4 test rows I added, and each row kills its mutant on the re-run (17 killed):
  - only the first missing closer reported; the exit not excluded from its own closure → "names every closer missing from a programme's exit, …"
  - an epic directory without a README not counted → "counts an epic directory without a README as an epic directory"
  - `C` grammar without the letter → "accepts a C id with a letter in R1's register"
  - coverage unsorted → "sorts the findings of a programme by id, not by register order"
  - The sixth, "exit of a dormant programme skipped", is equivalent: a valid exit task is loaded only from an epic directory of its programme, which makes the programme active.
- Pre-merge gate (§9.2) on the tree rebased on f3aa4498a: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; check-step `10-plan-lint` → 0; the check-plan, check-step-10 and vitest-projects tests plus the wave's fixed list → exit 0, 11 files, 616 passed. The diff touches no `packages/**` file, so there is no package suite; R4 lists no artifact.
- `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Baseline-only: yes (no failing test; no full check was run)
