---
id: T-P6-59
title: "Per-library realm-reliance column (follow-up to T-P6-33): the census and the `ts-lean verify` summary count extracted declarations with located realm.6/7/8 reliances, next to the score; the TSL-C3 definition and threshold are unchanged"
phase: P6
lane: evidence
status: done
owner: wf121-impl-T-P6-59
claimed_at: 2026-12-21T22:56Z
size: S
priority: normal
depends_on: [T-P6-33, T-P6-52, T-P6-54]
human_gate: null
touches:
  - "scripts/lib/census-generality.mjs"
  - "scripts/tsl-census-generality.mjs"
  - "tests/census-generality.test.ts"
  - "packages/cli/src/tsl-c3.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/verify.test.ts"
  - "packages/cli/test/schema-domain-report.test.ts"
  - ".reports/tsl/census/generality/**"
  - "spec/components/013-tsl-report.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-353
---

# T-P6-59 — Per-library realm-reliance column

> **Status:** `done` · **Size:** S · **Lane:** evidence · **Priority:** normal
> **Depends on:** [T-P6-33](T-P6-33-tsl-c3-counting-definition.md) (the one counting definition), [T-P6-52](T-P6-52-date-objects-realm-7.md) and [T-P6-54](T-P6-54-local-time-parametric-zone-realm-8.md) (the realm.7/8 reliances exist)
> **Filed by:** D-17 (H-17 resolved, option (a) amended, owner-delegated agent panel wf_33cfb128-c40, 2026-12-15).
> **Unblocks:** [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

TSL-C3 stays honest: the generality census and the `ts-lean verify` summary report, per library, how many extracted declarations rest on located realm.6, realm.7 or realm.8 reliances (`a:realm.6.<name>.<n>`, `a:realm.7.<name>.<n>`, `a:realm.8.<name>.<n>`), next to the score.

## Why

D-17: every report, including semver and zod, gains two module-wide assumptions; claims and census must cite the located entries, not the global block. TSL-C3's definition and threshold do not move (H-15), and no facade or clock model may be added to raise it.

## Acceptance criteria

- [x] the census table has the per-library column, computed by the T-P6-33 shared definition, and `verify`'s summary prints the same figure — `npx vitest run tests/census-generality.test.ts packages/cli/test/verify.test.ts` → exit 0
- [x] the TSL-C3 figure of every library is byte-identical before and after (the column adds, never changes, the score)
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 after regeneration
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1): baseline-only plus two load flakes, each green alone (§11.10; reviewer entry)

## Pitfalls

- Count declarations, not reliances: a declaration with three located realm.7 reliances counts once per realm and once in the total.

## Out of scope

- Any change to the TSL-C3 definition or threshold (H-15).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-22T00:33Z · wf121-impl-T-P6-59 · in-progress → review
- Note: the orchestrator's prompt was a "changes requested" one, but this task had never been claimed or reviewed and no findings were attached; it was worked as a new claim (8d6519b3e).
- Did: `realmReliance` / `realmRelianceFigure` / `realmRelianceLine` in `packages/cli/src/tsl-c3.ts` (the T-P6-33 shared module) count extracted values with a located realm.6/7/8 record in the manifest's `realmReliances`, once per realm and once in the total; an unknown realm or a declaration that is not an extracted value throws. `ts-lean verify` prints `verify: realm reliances: …` right after its TSL-C3 line. The census (`tsl-census-generality/3`) counts its own extraction's manifest, shows the `Realm-reliant` column next to TSL-C3 (scored and controls) and fails when verify prints another figure or none. EL-COMP-013 §4, CCR-EL-353.
- Figures: std-semver 0/27; tempo 1/15 (realm.7: 1, realm.8: 1); zod 0/5; compare-versions (control) 0/3; luxon refused.
- Acceptance:
  - `npx vitest run tests/census-generality.test.ts packages/cli/test/verify.test.ts` (run as `npx vitest run packages/cli tests/census-generality.test.ts`) → exit 0, 43 files, 983 passed
  - TSL-C3 byte-identical: sha256 of `[summary.tslC3, libraries[].tslC3]` is ea3c84d8… before and after; census.json with `realmReliance` and `censusVersion` removed equals the previous file
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (again after the rebase)
  - `pnpm check` exits 0: deferred to §9 step 5. Implementer run under §7 exception (a) (`scripts/**`), at 98c3a9570 before the last rebase, started at load 23.95: exit 0, "all steps passed", 17608 passed, the 3 KNOWN-FAILURE evaluate-decision.differential tests
- Cheap gates (after the rebase onto fb7907c3e): `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-59` (12 paths, all inside), `check-registries`, `check-links`, `check-ccr` → exit 0
- Tree: c358111d0103c5ced803adf774a07a9f5d87eafb (before this entry); base fb7907c3e
- Baseline-only: yes
- Mutations (hand-applied; 20 distinct, all killed; one survived first: "realm.8 left out of the total", killed after a realm.8-only declaration was added to both suites). Census = `tests/census-generality.test.ts` "the realm-reliance column (T-P6-59)"; verify = `packages/cli/test/verify.test.ts` "prints the located realm reliances next to TSL-C3 … (T-P6-59)":
  - `tsl-c3.ts`: `v:` filter dropped, `extracted` filter dropped → census "adds the column and never moves the score"
  - `tsl-c3.ts`: unknown realm not refused, non-extracted declaration not refused → census "refuses a reliance it cannot count"
  - `tsl-c3.ts`: reliances counted instead of declarations, total = sum of the realms, realm.6 out of the total, realm.8 out of the total → census "counts declarations, not reliances"
  - `tsl-c3.ts`: realm.7 out of the total, realm.8 out of the total, realm.7/realm.8 swapped → verify
  - `census-generality.mjs`: disagreement never recorded, missing line not normalised, violation dropped, violation text inverted → census "fails the census when ts-lean verify prints another figure, or none"
  - `census-generality.mjs`: disagreement always recorded → "agrees with verify's own count"; column cell dropped → "re-exports are not in the denominator"; `verify: null` guard removed → the suite fails to load (TypeError while a describe block builds its census), not a named test
  - `verify.ts`: line dropped, count given no reliances → verify
  - `tsl-census-generality.mjs`: wrong prefix for the printed line → `tsl-census --corpus generality --check` exit 1, "prints no realm-reliance line" for each scored library
- Regenerated artifacts: census.json and report.md changed (the new column, version /3); retired.md unchanged. The corpus digest is unchanged: `tsl-report/1` has no new field.
- Flakes: none
- Hubs: none held
- Deviations: (1) touches narrowed at claim: `packages/cli/src/**` → `tsl-c3.ts`, `commands/verify.ts`; the corpus digest dropped (byte-identical, §8 R1). (2) amended 587e3202b: + `packages/cli/test/schema-domain-report.test.ts`, the second caller of `textSummary`. (3) `spec/README.md` conflict with T-TRK-09 resolved by keeping both entries, this one as revision 1.359.
- Open: filed T-P6-78 (f915dada2, T-P6-EXIT depends on it): when two modules declare the same name, both locate the id `a:realm.<k>.<name>.<n>` and `assembleReport` drops the later module's reliance from its row, the register and any theorem about it. Pre-existing; reproduced on this branch, whose `assembleReport` is that of `main`. This count reads the manifest by declaration and is not affected (the verify test has such a pair).
- Next: the diff matches §7 exception (a), so the reviewer runs the full gate solo (§9 step 5).

### 2026-12-22T02:28Z · wf121-rev-T-P6-59 · review → done (approved, solo)
- train: solo (§7 exception (a): `scripts/**`). Reviewed 407d09139 on main fb7907c3e (no rebase needed); tracker diff empty; `check-plan --touches-diff T-P6-59` 12 paths, all inside.
- Acceptance, re-run:
  - `npx vitest run tests/census-generality.test.ts packages/cli/test/verify.test.ts packages/cli/test/schema-domain-report.test.ts` → exit 0, 118 passed
  - TSL-C3 byte-identical: `[summary.tslC3, libraries[].tslC3]` hashes to 5a0a6133… on main and on the branch (the reviewer's own serialization); census.json without `realmReliance` and `censusVersion` equals main's
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; R4: the generator re-run leaves no diff
- Cheap gates: typecheck:packages, check-front-hygiene, check-plan, check-registries, check-links, check-ccr → exit 0.
- Probe (throwaway project: a generic with two instances, an admitted class method, constant, arrow, anonymous default export, nested closure, spreads, refused callers): the count from the front end's outcomes and the line `ts-lean verify` prints agree, 9/12 (realm.6: 2, realm.7: 6, realm.8: 2), and match a hand count; no reliance hits the two throwing guards.
- Mutations (independent, hand-applied): 13 run, 12 killed: total = max of the realms, denominator of translated values only, figure operands swapped, key by bare name, last reliance per declaration only, printed line compared by prefix, violation for a missing line only, control without a figure, verify's records deduplicated by id, line only outside gate mode, census ignoring the manifest's reliances, refused-project row one cell short (the last two by `--check`).
  - Survivor: the line printed only in gate mode. Non-blocking: the code has no such branch, and every caller under test (and the census) passes `--gate`; the probe above ran without `--gate` and printed the line.
- Full gate: `pnpm check` once, started at load 10.54, exit 1: every step ok but vitest; 17630 passed, 5 failed = the 3 KNOWN-FAILURE evaluate-decision.differential tests plus two load flakes (1-minute load up to 322.88 during the run, from other work on the machine):
  - `features/ts_lean_verify.steps.test.ts` "A while loop that never ends …": the kernel audit's `lake env lean` was killed at its 1800000 ms bound; the summary line of this task is printed after it and is correct. Alone: passed, 28.6 s (load 44.10 at the end)
  - `tests/mutation-incremental.test.ts` "each invalidating path class forces a cold run": timed out in 30000 ms. Alone: passed, 1.1 s (load 44.10)
- Baseline-only: yes, apart from the two load flakes above.
- Deviations judged: claim-time narrowing and the 587e3202b amendment are on main and correct; T-P6-78 is a real pre-existing defect (`assembleReport` looks a reliance up by id alone), outside this task, and T-P6-EXIT depends on it.
