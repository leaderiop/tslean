---
id: T-P6-80
title: "The DRT's zone is right after 2041: the oracle's zone of an offset table repeats the zone's final rules over the 400-year Gregorian cycle, so an instant past the table is no false divergence"
phase: P6
lane: lean
status: done
owner: wf127-impl-T-P6-80
claimed_at: 2026-12-22T13:08Z
size: M
priority: normal
depends_on: [T-P6-77]
human_gate: null
touches:
  - "lean/TsLean/Lib/DateZone.lean"
  - "packages/drt/src/zones.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/test/zone-window.test.ts"
  - "packages/cli/src/commands/drt.ts"
  - "lean/TsLean/Tests/DateZone.lean"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-357
---

# T-P6-80 — a zone's offsets after the end of its table (realm.8, DRT only)

> **Found by:** T-P6-77 (2026-12-22), filed by its implementer (wf123-impl-T-P6-77) under PROTOCOL §6 step 5.

## Goal
`ts-lean drt --zone <name>` reports no divergence that comes from the end of the offset table.

## Why
The table a DRT run gives the oracle covers 1800-01-01 to 2041-01-01 (`RANGE_START`, `RANGE_END`,
`packages/drt/src/zones.ts`). After its last transition `Zone.ofTable` keeps the last offset, while Node applies the
zone's daylight-saving rules for ever. Measured on `packages/drt/test/fixtures/date-zones/input.ts` at 5000 cases per
function: America/New_York (seed 2) 1 divergence, `monthEnd(1034221125927361)`, one hour apart; Europe/London (seed 3)
4, among them `hourOf(173194478241583)` 18 in Node and 17 in Lean; Antarctica/Troll (seed 4) 1; UTC none. At 200 cases
New York (seed 1) has none. The divergences are false, never missed ones, but they fail a nightly run.

One of London's four is another matter: `offsetOf(-3638047262068901)` is V8 truncating `getTimezoneOffset` for an LMT
offset with seconds (the finding spec 007 §10 already records). Decide how the DRT reports that known engine finding.

## Read first
- `lean/TsLean/Lib/DateZone.lean` (`Zone.ofTable`, `Zone.parse`, `Zone.ofEnv`), `packages/drt/src/zones.ts`
- `spec/components/007-ownership-tier1.md` §10 (*The window of the table*, *Excluded inputs and a finding*)

## Instructions
1. The final rules of a zone repeat with the Gregorian calendar (400 years, 146097 days). Give the oracle's zone a
   periodic tail, or another construction with the same offsets, without putting every transition to the year 275760 in
   an environment variable. A theorem never depends on it: only `Zone.ofEnv` instantiates it.
2. Check the tail against Node in every zone of the matrix, at instants up to the end of the time-value range.
3. Decide and state how the truncated `getTimezoneOffset` of an offset with seconds is reported.

## Acceptance criteria
- [x] every zone of the matrix agrees at 5000 cases per function on the date-zones fixture, seeds 2, 3 and 4 included,
      but for the `getTimezoneOffset` finding as decided — `npx vitest run packages/drt/test/zone-window.test.ts` → pass
- [x] `node scripts/check-lean-axioms.mjs TsLean` exits 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- The statement of realm.8.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-22T13:41Z · wf127-impl-T-P6-80 · in-progress → review
- Did: `Zone.withTail` (`lean/TsLean/Lib/DateZone.lean`) is a zone up to an instant and, from there, a table of 400 years
  repeated (146097 days); its `next` law is proved, so it is a lawful `Zone`. `Zone.parse` reads `table|start|tail` as well as
  the old `table`. `zoneText()` (`packages/drt/src/zones.ts`) writes that form for a zone that still changes its offset after
  2041 (New York, London, Lord Howe, Amsterdam, Troll: 800 transitions, the whole variable under 32 KiB); the other four keep
  their table. `zoneOf` and the shards of `ts-lean drt` use it. `Zone.ofTable`, `offsetTable()` and the grid snapshot are unchanged.
- Decision (instruction 3): V8's truncated `getTimezoneOffset` stays an ordinary confirmed divergence and fails the run. Node
  really answers another number than the theorems state, and the DRT cannot tell which part of a result comes from the offset,
  so a filter could hide a real miss. Spec 007 §10 says how to recognise it. No corpus program reads local time, so no gate or
  nightly run changes.
- Acceptance:
  - `npx vitest run packages/drt/test/zone-window.test.ts` → exit 0, 3 passed. The third test runs the nine zones at 5000 cases per
    function with seeds 2, 3 and 4: every reported divergence is the finding. The second compares Lean's offsets with Node's
    `getTimezoneOffset` from 2041 to 8.64e15, at both sides of each transition in three cycles and at 2000 spread instants.
  - `node scripts/check-lean-axioms.mjs TsLean` → exit 0, clean
  - `pnpm check` exits 0: deferred to §9 step 5
- The filed counts, through `ts-lean drt --zone … --cases 5000` on the fixture as `apps/local.ts`: with the tail removed, New York (seed 2) 1,
  London (3) 4, Troll (4) 1, as filed; with it 0, 3 and 0. London's 3 are one record of `offsetOf`, minimal input
  -3638047262068901, the finding.
- Cheap gates, each exit 0: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-80`,
  `check-registries`, `check-links`, `check-ccr`, `check-lean-seam`, `gen-lean-grids --check`.
- Pre-review gate:
  - `npx vitest run packages/drt packages/cli packages/translate/test/date-local-time.test.ts packages/translate/test/date-string-parse.test.ts tests/vitest-projects.test.ts`
    → exit 0, 76 files, 1496 passed
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>`, one at a time, each exit 0: 10, 11, 49, 50, 51, 52, 70, 73, 75, 76,
    80-lake-oracle, 80-drt-pr, 82, 84, 86
- Tree: 0f31f2b6a80b3eb0a4a2a7838c5eb8dab25510c0 (before this entry); base c99ea4d7b3df4c397bc33417f40da84acf127036
- Baseline-only: not run here (reviewer's full check)
- Probes: 14 mutations, all killed.
  - no tail in `zoneText` → all three tests of `zone-window.test.ts`
  - always a tail → "has a tail exactly where…"; cycle a year short; tail table from 1800 (2) → that test and "gives Node's offset…"
  - a shard's zone without the tail; `zoneOf` without it (2) → `packages/cli/test/drt-zones.test.ts` "a local-time program agrees…" and others
  - `gregorianCycle` a day short; the tail dropped by `Zone.parse`; a malformed tail accepted (3) → guards of `lean/TsLean/Tests/DateZone.lean`
  - tail not repeated; `t ≤ s` for `t < s` in `off`, and in `off` and `next`; `next` past the start of the tail, and past the end of a cycle
    (5) → the law proofs of `Zone.withTail` no longer compile
- Regenerated artifacts: none listed, none changed. DRT mutation report (D-22): `node scripts/drt-mutation.mjs --check-fresh` → exit 0,
  so the corpus text is unchanged and no new run is owed (M1).
- Flakes: none
- Evidence: the commits of this branch
- Deviations: 1. touches amended on `main` before the edits (§6 step 3): `packages/cli/src/commands/drt.ts`, `lean/TsLean/Tests/DateZone.lean`,
  `packages/drt/src/run.ts` (one comment). 2. One `SPAWNING_TESTS` entry (§8).
- Open: a report holds one record per function and kind, so in the third test a second `offsetOf` divergence of another cause
  would show only in the count; the second test covers the offsets directly.
- Next: no §7 exception applies (no `scripts/**` change), so the train can carry it. The new test takes about a minute.

### 2026-12-22T14:05Z · wf127-rev-T-P6-80 · review → review, approved (train)
- Did: §9 steps 1 to 5 (pre-merge gate). `main` is still c99ea4d7b, the base, so the rebase is a no-op. No tracker edit; every path is inside `touches`.
- Acceptance:
  - `npx vitest run packages/drt/test/zone-window.test.ts` → exit 0, 3 passed
  - `node scripts/check-lean-axioms.mjs TsLean` → exit 0, clean
  - `pnpm check` exits 0: the merge train (§9.1)
- Cheap gates, each exit 0: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-80`,
  `check-registries`, `check-links`, `check-ccr`, `check-lean-seam`, `gen-lean-grids --check`, `drt-mutation --check-fresh`.
- Pre-merge gate and train-bounce guards:
  - `npx vitest run packages/drt packages/cli packages/tsir`, the two date tests and `sourcemap` of translate, `adapter-effect` of front,
    `tests/{vitest-projects,mutation-scope,t-p5-08-adapter-boundary}.test.ts` → exit 0, 116 files, 3700 passed
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>`, each exit 0: 10, 11, 49, 50, 51, 52, 53, 70, 73, 75, 76, 80-drt-pr,
    80-lake-oracle, 81, 82, 84, 85, 86
- Tree: 1309e7f6bea8b7c1ad2699bcadb147a2d3d5f267 (before this entry); base c99ea4d7b3df4c397bc33417f40da84acf127036
- Baseline-only: not run here (the train's full check)
- Probes: 10 mutations, 9 killed, 1 equivalent.
  - `zones.ts`: tail of half a cycle; `o0` read at 1800 for the tail; the tail started 120 days late (3) → `zone-window.test.ts`
  - `offsetTable` without the clamp of a step to `end` → survives, equivalent on the matrix: no zone has a transition in the
    6 hours after either end (the clamp is older than this task)
  - the test's `isTruncatedOffset` always false; its integer condition inverted (2) → the 5000-case test
  - `Zone.parse` with table and tail swapped; a malformed start read as 0 (2) → guards of `Tests/DateZone.lean`
  - `Zone.withTail`'s `next` without the cycle's end; `next` = t + 1 from the tail on (2) → the law proofs do not compile
  - Lean's offsets against Node's at 7000 pseudo-random instants over the whole time-value range (3000 of them 1798 to 2432), nine
    zones: all equal. This covers the offsets before 2041, which the implementer's *Open* leaves to the count.
  - Whether the 400-year cycle holds in Node for all 418 IANA zones: only Asia/Gaza and Asia/Hebron break it (their tzdata lists
    irregular transitions after 2041). `--zone` accepts the nine matrix zones only, so no run reaches them.
- Regenerated artifacts: none listed, none changed (R4: nothing to run)
- Flakes: none
- Evidence: the commits of this branch
- Deviations: 1 (touches amended on `main` first) and 2 (`SPAWNING_TESTS`) accepted. The decision on the truncated
  `getTimezoneOffset` is accepted: the run still fails on it, and spec 007 §10 states how to recognise it.
- Open: whoever adds a zone to `ZONES` must check that it follows its final rules from 2041; `zone-window.test.ts` fails if it does not.
- Next: T-P2-138, if it lands second, keeps both entries in `spec/README.md` (append-only).

train: ready

### 2026-12-22T14:57Z · wf127-train-1 · review → done (merge train, §9.1)
- full gate: train wf127-train-1, `TSL_CHECK_PROFILE=ci pnpm check` → exit 0, "run-check: all steps passed"; 17422 tests passed, 3 failed
  (the 3 known `evaluate-decision.differential` tests). Baseline-only: yes.
- Tree of the gate: ad52e2873, this task alone rebased onto main 7c81febbb without conflict.
- `main` moved during the gate (T-TRK-46, 51e67b4a4: `scripts/run-check.mjs`, `scripts/lib/check-profile.mjs`, check-step 65, `tests/run-check.test.ts`;
  no package of this task). Rebased again, `git range-diff` shows all six commits equal. Re-run on that tree (§9 step 3), each exit 0:
  `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-80`, `check-registries`, `check-links`,
  `check-ccr`, `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `drt-mutation --check-fresh`, check-steps 10 and 65, and ten test files of `tests/`
  that read the changed scripts (488 passed).
- Regenerated artifacts: none listed, none changed (R4: nothing to run).
