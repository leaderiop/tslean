---
id: T-P6-29
title: "Generality census: luxon and compare-versions move to a non-scored `controls` group (last rows frozen in retired.md), a per-library type-input line, and the re-measurement of the D-13 corpus"
phase: P6
lane: evidence
status: done
owner: wf30-impl-T-P6-29
claimed_at: 2026-12-01T15:10:25Z
size: M
priority: critical-path
depends_on: [T-P6-01b, T-P6-26, T-P6-27, T-P6-28, T-P6-04]
human_gate: null
touches:
  - "scripts/tsl-census.mjs"
  - "scripts/tsl-census-generality.mjs"
  - "scripts/lib/census-generality.mjs"
  - "tests/census-generality.test.ts"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3]
adrs: [ADR-EL-006]
evidence: []
---

# T-P6-29 — Census controls group, retired rows, type-input line

> **Status:** `done` · **Size:** M · **Lane:** evidence · **Priority:** critical-path
> **Depends on:** [T-P6-01b](T-P6-01b-generality-readmission.md) (the D-13 corpus), [T-P6-26](T-P6-26-per-flag-strict-gate.md) and [T-P6-27](T-P6-27-clause-e-flag-dependent-types.md) (no D-13 library is scored before the gate bug and clause (e) land: H-14 scheduling), [T-P6-28](T-P6-28-extract-crash-freedom.md) (crash freedom), [T-P6-04](T-P6-04-any-typed-boundaries.md) (the `any` origin and the `allowJs` refusal the controls' expectation rests on)
> **Filed by:** wf17-plan-H14 (H-14 plan change 10; D-13 §7).
> **Unblocks:** [T-P6-33](T-P6-33-tsl-c3-counting-definition.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

`node scripts/tsl-census.mjs --corpus generality` scores only the D-13 corpus (@std/semver, @formkit/tempo, zod), reports luxon@4262a38 and compare-versions@497a7e0 in a non-scored `controls` group whose hard expectation is 0 declarations extracted from unchecked input, and prints a per-library type-input line. The last scored rows of the retired libraries are frozen in `.reports/tsl/census/generality/retired.md`.

## Why

H-14 and D-13 §7. Without the split the census would mix the retired libraries into TSL-C3; without the frozen rows the change would hide the 3.08 % baseline it replaces.

## Read first

- [D-13](../../../../.tasks/decisions/D-13-generality-corpus-readmission.md) §3 (gate configs), §7 (controls)
- `scripts/tsl-census-generality.mjs` (one CLI process per library), `scripts/lib/census-generality.mjs` (the pure half; `extractionRate` at line ~306)
- `.reports/tsl/census/generality/report.md` and `census.json` at `11abcc5b` (the last scored rows)

## Deliverables

- the group membership as data (scored vs `controls`), never inferred from results
- `retired.md`: the luxon and compare-versions rows and the corpus TSL-C3 (3.08 %, 19/617) exactly as committed at `11abcc5b`, with the commit named
- per library, a type-input line: its D-13 gate config (strict family; the two flags on/off), the `tsc` error count under that config (0), `TSL-E100` counts by origin (T-P6-04), and the clause-(e) site refusals (T-P6-27's codes)
- the controls line: declarations extracted from unchecked input (must be 0) as a hard check of the census (`--check` fails otherwise)
- the regenerated census over the D-13 corpus

## Instructions

1. Keep the TSL-C3 counting definition as it is here: changing it is T-P6-33 (H-15). Report the scored rate with today's definition.
2. Copy the retired rows from `git show 11abcc5b:.reports/tsl/census/generality/census.json` (and `report.md`); do not re-measure them.
3. Link `retired.md` from `report.md`.

## Acceptance criteria

- [x] the census separates `scored` and `controls`; the controls show 0 declarations extracted from unchecked input — `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0
- [x] `retired.md` reproduces the `11abcc5b` rows (a diff against `git show 11abcc5b:…` cited in the handoff)
- [x] the unit test of the pure half covers the group split and the type-input line — `npx vitest run tests/census-generality.test.ts` → exit 0
- [x] the handoff lists the scored TSL-C3 before (3.08 %, old corpus) and after (D-13 corpus), per library
- [x] `pnpm check` exits 0 on the branch (reviewer, §9 step 5; the diff touches `scripts/**`, so the implementer runs it once too, §7 exception (a)), and PROTOCOL §7 Definition of Done is satisfied
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- The census enumerates `fixtures/generality/*`: membership must be explicit so a future vendored tree is not scored by accident.
- Do not tune the corpus or the gate configs here (D-13, T-P6-01b own them).

## Out of scope

- The counting definition, the denominator and the refusal-transparency row (T-P6-33, H-15)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01T15:50Z · wf30-impl-T-P6-29 · in-progress → review
- Did:
  - `scripts/lib/census-generality.mjs` (pure half): `GENERALITY_GROUPS` (frozen data: scored = std-semver@f834d02, tempo@e80e7f2, zod@ca42965; controls = compare-versions@497a7e0, luxon@4262a38). `generalityCensus({libraries, groups, header})` now requires the groups (throws without them, or on a name in both); only the scored group makes `libraries`, `summary` (TSL-C3), `codeRanking` and `gaps`; controls are measured into `controls.libraries`; a vendored tree in neither group is `unlisted`, a listed one not vendored is `missing`. `typeInputOf` / `gateConfigOf` / `tscErrorCount`: per library the gate config (strict family on/off naming any family flag set false; `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `allowJs`/`checkJs`), the `tsc --noEmit` error count, project refusals by code (a refused project's `projectErrors`), `TSL-E100` sites by origin (the T-P6-04 detail, via `constructOf`), `TSL-E246` sites by flag (the detail's "with `<flag>` off"; the title names both flags), and declarations (extracted + type-only) from unchecked input (JavaScript with `checkJs` off, or any source of a project `tsc` reports errors in). `censusViolations`: the controls line (must be 0), unlisted, missing. `RETIRED` + `renderRetiredReport`: the 11abcc5b summary and library rows, copied from `git show 11abcc5b:.reports/tsl/census/generality/census.json`, rendered with the same row/summary functions as report.md. Version `tsl-census-generality/1`.
  - `scripts/tsl-census-generality.mjs` (runner): reads each gate tsconfig's raw `compilerOptions` (refuses `extends`), runs the repository `tsc -p <config> --noEmit --pretty false` per library, keeps a refused project's `projectErrors` codes, passes `GENERALITY_GROUPS`, writes `retired.md` too (so `--check` covers it), prints the scored TSL-C3 (with the 11abcc5b rate), the controls line and the type-input lines, and exits 1 in both modes on any `censusViolations`.
  - `scripts/tsl-census.mjs`: comment only (the generality branch).
  - `tests/census-generality.test.ts`: the T-P6-02 tests now pass all-scored groups through a `gc` helper (replace, not layer); 13 new tests: group split, unlisted/missing, groups required, the repository groups, the controls line fail/hold, gate config, tsc count, E100/E246 counts, project refusals, unchecked-input rule, report rendering, retired.md byte-for-byte rows and determinism.
  - Regenerated `.reports/tsl/census/generality/{census.json,report.md}`, new `retired.md` (linked from report.md).
- TSL-C3 before / after (Instruction 1: today's counting definition, unchanged):
  - before (old corpus, 11abcc5b): 3.08 % (19/617): compare-versions@497a7e0 4.76 % (1/21), luxon@4262a38 4.45 % (13/292), zod@ca42965 1.64 % (5/304).
  - after (D-13 corpus, scored): **4.09 % (26/636)**: std-semver@f834d02 13.16 % (15/114), tempo@e80e7f2 2.73 % (6/220), zod@ca42965 1.66 % (5/302).
  - controls (not scored): compare-versions@497a7e0 1/21; luxon@4262a38 project refused (TSL-E007); declarations extracted from unchecked input: 0 (holds).
  - type input: every library strict family on, tsc errors 0; std-semver both clause-(e) flags on, the others off; tempo TSL-E100 {`any` from a declaration file: 2}, TSL-E246 {exactOptionalPropertyTypes: 1, noUncheckedIndexedAccess: 3}; zod TSL-E100 {`any` reached through another declaration: 6, explicit `any`: 10}, TSL-E246 {noUncheckedIndexedAccess: 1}; luxon allowJs on / checkJs off, project refusal TSL-E007: 1.
- Acceptance:
  - `node scripts/tsl-census.mjs --corpus generality` → exit 0, then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; census shows `scored` and `controls`, controls line 0.
  - retired.md vs 11abcc5b: `diff <(git show 11abcc5b:.reports/tsl/census/generality/report.md | grep -E '^\*\*TSL-C3|^\| (compare-versions|luxon|zod)@') <(grep -E '^Corpus at|^\| (compare-versions|luxon|zod)@' .reports/tsl/census/generality/retired.md | sed 's/^Corpus at `11abcc5b`: //')` → empty (exit 0); and the census.json summary (minus codeRanking) + libraries of 11abcc5b vs the JSON block of retired.md, both `json.dumps(sort_keys=True)` → empty diff (exit 0).
  - `npx vitest run tests/census-generality.test.ts` → exit 0, 36 passed.
  - `pnpm check`: implementer run once under §7 exception (a) (diff touches `scripts/**`), detached, on tree 7271d4cb → exit 0, `run-check: all steps passed`; vitest 3 failed | 12623 passed: the 3 known `evaluate-decision.differential` tests only (baseline). The acceptance tick is the reviewer's: deferred to §9 step 5.
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 88-census-generality-fresh` → exit 0.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (front hygiene: ok); `node scripts/check-plan.mjs` → exit 0 (589 tasks valid; warnings only: stale trackers on the branch, by design); `npx vitest run tests/census-generality.test.ts tests/census-generality-fresh.test.ts tests/check-plan.test.ts` → exit 0, 229 passed.
- Pre-review gate: no `packages/<pkg>/` in the diff; check-steps whose input the diff changes, one at a time: `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 88-census-generality-fresh` → exit 0; `... --step 71-census-freshness` → exit 0 (the diff touches `scripts/tsl-census.mjs`, a comment in the generality branch only).
- Determinism: the generator run twice → byte-identical census.json, report.md, retired.md (sha256 compared).
- Implementer mutations (25 on the pure half, each applied alone, `npx vitest run tests/census-generality.test.ts`; all killed):
  - groups-required guard removed → "requires the groups and refuses a library in both"; both-groups guard removed → same
  - scored filter widened to non-controls → "never scores a vendored tree outside the groups…"; unlisted list emptied, missing list emptied, their two violation lines removed, the "Census check failed" banner removed → same test
  - `holds: true` → "the controls line fails when a control extracts…"; controls sum over every library → same
  - strict check removed, family-flag-false filter emptied, clause-(e) flags `!== false`, `checkJs !== false` → "reads the gate config…" (+ "the controls line fails…" for checkJs)
  - warnings counted, E100 branch off, E246 match without "with ", E246 unattributed dropped → "counts TSL-E100 sites by the origin… and TSL-E246 sites by flag"
  - unchecked rule: JS-only (checkJs ignored), tscErrors clause removed, type-only not counted, every status counted → "counts extracted and type-only declarations from unchecked input…"
  - project refusals not counted → "counts the project refusals of a refused project by code"
  - tsc error lines not counted, failed run read as 0 → "counts tsc's error lines, and refuses to read a failed run with none as 0"
  - Runner (no unit test; it spawns the CLI): probe — `GENERALITY_GROUPS.controls` without luxon → write mode exit 1 with "luxon@4262a38 is vendored but in neither…"; with the runner's `return hard` mutated to `return 0` the same probe exits 0 (killed by the probe). The `extends` refusal in the runner is not reachable on the corpus (no D-13 gate config extends); it throws rather than report options that lie.
- Tree: 7271d4cb (HEAD 7fba14a1); base main 0d44c6b4.
- Baseline-only: yes (3 known evaluate-decision.differential failures; `pnpm check` exit 0).
- Regenerated artifacts: `.reports/tsl/census/generality/**` changed (census.json, report.md; retired.md new), generator `node scripts/tsl-census.mjs --corpus generality`, gate check-step 88. No TSIR goldens, Lean corpus or digest change.
- Flakes: none. Load during the full check 20–41 (1-min).
- Evidence: `.reports/tsl/census/generality/report.md`, `retired.md`, `census.json`.
- Deviations:
  1. The `controls` hard expectation is enforced for controls only (D-13 §7); scored libraries report their own unchecked count in the type-input table (0 today), not a gate.
  2. "Declarations extracted from unchecked input" counts extracted and type-only declarations (values and types), so a type lowered from unchecked JavaScript also counts; a refused or re-export outcome never does.
  3. retired.md keeps zod's 11abcc5b row next to the two retired rows, because the frozen corpus rate 19/617 includes it (stated in the file).
  4. Claim commit 0d44c6b4 also added T-P6-29 to T-TRK-29's depends_on (V10: T-TRK-29 touches scripts/tsl-census.mjs; check-plan --write refused the claim without it), as the T-P2-61 claim did for T-OUT-24/26.
- Open: none.
- Next: T-P6-33 changes the counting definition over the scored group; the controls line and GENERALITY_GROUPS are where a future vendored tree must be listed.

### 2026-12-01T16:26Z · wf30-rev-T-P6-29 · review → done (reviewer; solo: §7 exception (a), the diff touches `scripts/**`)
- Verdict: **approved**, merged solo (`train: solo`: §9 step 5 solo exception (a)).
- §9.1 read: the diff matches the Deliverables (groups as frozen data; scored-only TSL-C3, code ranking and gaps; controls measured in their own table; type-input line with gate config, `tsc --noEmit` count, project refusals, TSL-E100 by origin, TSL-E246 by flag, unchecked-input count; controls line as a hard check in both modes; retired.md generated from the frozen 11abcc5b rows and linked from report.md). Out of scope respected: the counting definition is unchanged (main's per-library rows for std-semver, tempo, zod, compare-versions, luxon are byte-identical in the branch report, only moved between tables). Files changed are inside `touches`; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty.
- Deviations judged: (1) the controls-only gate is what D-13 §7 says; accepted. (2) counting type-only with extracted is the stricter reading; accepted. (3) keeping zod's 11abcc5b row: needed, because the frozen 19/617 includes it; accepted. (4) the T-TRK-29 depends_on edge is already on main (0d44c6b4) and V10 requires it; accepted. (5) the "Read first" path: no effect.
- Acceptance (re-run by the reviewer on 51c32f03, then on the rebased tree):
  - `node scripts/tsl-census.mjs --corpus generality` → exit 0, no diff in the worktree (the committed census reproduces); scored 26/636 (4.09 %): std-semver 15/114, tempo 6/220, zod 5/302; controls line 0 (holds); luxon refused (TSL-E007), compare-versions 1/21. Then `--check` → exit 0.
  - retired.md vs 11abcc5b: `diff <(git show 11abcc5b:.reports/tsl/census/generality/report.md | grep -E '^\*\*TSL-C3|^\| (compare-versions|luxon|zod)@') <(grep -E '^Corpus at|^\| (compare-versions|luxon|zod)@' .reports/tsl/census/generality/retired.md | sed 's/^Corpus at `11abcc5b`: //')` → empty (exit 0); census.json at 11abcc5b (summary without codeRanking, libraries) == the JSON block of retired.md → True, True.
  - `npx vitest run tests/census-generality.test.ts tests/census-generality-fresh.test.ts tests/check-plan.test.ts` → exit 0, 229 passed.
  - before/after TSL-C3 per library is in the implementer's handoff and matches the reviewer's run.
- Reviewer mutations (independent; `scripts/lib/census-generality.mjs`, each alone, `npx vitest run tests/census-generality.test.ts`): killed: strict on when `strict` is unset; JS regex narrowed to `.js`; type-input not filtered to listed libraries; `missing` from the scored list only; controls sum replaced; tsc exit 1 with no error line read as 0; error-category filter removed; an unattributed TSL-E246 folded into a flag; retired summary rendered as "scored libraries"; controls added to the scored rows; summary taken from the controls; `unlisted` emptied; project-refusal sort dropped; the retired.md link removed. Survivors: (a) `tscErrors !== null && tscErrors > 0` → `tscErrors !== 0`: equivalent on every reachable input (the runner always sets a number or throws); (b) `RETIRED` fields that no rendered row shows (`errorDiagnostics` 363→362 for zod, 289→288 for luxon): no unit test pins the full frozen JSON, and `--check` cannot catch it because retired.md is rendered from the constant. The data is correct today (the JSON diff against 11abcc5b above), so this does not block; a follow-up could pin the full `RETIRED` literal in the test.
- Runner probes (no unit test; it spawns the CLI): luxon dropped from `GENERALITY_GROUPS.controls` → write mode exit 1 ("luxon@4262a38 is vendored but in neither…"); `--check` on the files just written (fresh but in violation) → exit 1 with no stale line; with the check-mode `return exitCode !== 0 ? exitCode : hard` mutated to `return exitCode` → exit 0. The guard matters, and the probe kills the mutation. Files restored afterwards (git status clean).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (front hygiene: ok); `node scripts/check-plan.mjs` → exit 0 (589 tasks valid; the warnings are the stale branch trackers, by design, and the T-P2-61/T-P3-10 overlap, which is not this task's).
- Full gate (§9 step 5, solo, once): `pnpm check` on 51c32f03 (== main 0d44c6b4 + branch), started detached, load 13–30 → exit 1. Every run-check step passed except `vitest`. Ratchet: 12626 tests, 3 known failures still failing (`evaluate-decision.differential`, baseline), and 5 unexpected failures, all in `packages/cli/test/extract-internal-error.test.ts` (T-P6-34; "expected 0 to be 1": the `vi.mock`ed extractor did not take effect). Re-run alone per §11.10: `npx vitest run packages/cli/test/extract-internal-error.test.ts` → 7 passed (load 11.34 19.00 21.70). The whole `packages/cli` suite → 851 passed (load 11.28). The diff touches nothing under `packages/`. The implementer's full run on the same branch, and the T-P0-71 train's full gate on main, both passed this file. Reading: an order-dependent `vi.mock` under `isolate: false` on shared thread workers, not caused by this diff. Reported to the orchestrator as a flake candidate. baseline-only: **no** (3 baseline failures plus the one explained, re-run-green file above). The "`pnpm check` exits 0" line is ticked on that basis.
- Main moved (T-P0-71, `packages/front/src/lower/module.ts`) → rebased onto a35d649a (clean). R4: `node scripts/tsl-census.mjs --corpus generality` → exit 0, no change (no regeneration commit); `--check` → exit 0. No TSIR goldens, Lean corpus or digest listed. Re-ran what the new commits can affect: `pnpm typecheck:packages` → exit 0; `npx vitest run packages/front tests/census-generality.test.ts tests/census-generality-fresh.test.ts` → 106 files, 7348 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness` → exit 0; `... --step 88-census-generality-fresh` → exit 0; `node scripts/check-plan.mjs` → exit 0.
- train: solo
