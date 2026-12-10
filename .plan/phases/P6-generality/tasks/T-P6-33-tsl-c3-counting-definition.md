---
id: T-P6-33
title: "H-15: one TSL-C3 counting definition shared by the census and `ts-lean verify` (re-exports out of the denominator, type-only outcomes reported apart, end-to-end counting, a refusal-transparency row); the ≥ 60 % hard threshold does not move"
phase: P6
lane: evidence
status: done
owner: wf39-impl-T-P6-33
claimed_at: 2026-12-03T06:45:08Z
size: M
priority: critical-path
depends_on: [T-P6-29]
human_gate: H-15
touches:
  - "scripts/lib/census-generality.mjs"
  - "scripts/tsl-census-generality.mjs"
  - "tests/census-generality.test.ts"
  - "packages/cli/src/**"
  - "packages/cli/test/verify.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/census/generality/**"
  - ".plan/KPI-GATES.md"
  - "spec/components/013-tsl-report.md"
  - "spec/README.md"
kpis: [TSL-C3, TSL-C5]
adrs: []
evidence: []
ccr: null
---

# T-P6-33 — TSL-C3 counting definition (H-15)

> **Status:** `done` · **Size:** M · **Lane:** evidence · **Priority:** critical-path (the P6 exit gate is measured with it) · Human gate: **H-15** (Resolved 2026-12-01: TSL-C3 ≥ 60 % stays a hard P6 exit gate; this task writes the counting definition the ruling asks for)
> **Depends on:** [T-P6-29](T-P6-29-census-controls-and-type-input.md) (the scored/controls split and the re-measured D-13 corpus)
> **Filed by:** wf17-plan-H14 (H-15; H-14 plan change 12).
> **Unblocks:** [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

TSL-C3 has one written counting definition, implemented once and used by both `node scripts/tsl-census.mjs --corpus generality` and `ts-lean verify`, so the two report the same number on the same library. The definition (1) removes re-exports from the denominator, (2) reports type-only outcomes separately, (3) counts a declaration only when it is extracted, translated and Lean-typechecked (end to end), and (4) is accompanied by a hard refusal-transparency row. **The P6 exit threshold stays TSL-C3 ≥ 60 %, hard** (H-15): a stricter definition never moves it.

## Why

H-15 (owner, 2026-12-01). Today the two tools disagree: on compare-versions the census counts 1/21 extracted and `ts-lean verify` 7/21 (T-P6-03a handoff); `scripts/lib/census-generality.mjs` (~line 306) divides by every outcome, re-exports and type-only outcomes included; and an extracted declaration the translator refuses still counts.

## Read first

- DECISIONS-NEEDED H-15 (the ruling and its resolution-log row)
- `scripts/lib/census-generality.mjs` (`extractionRate`), `scripts/tsl-census-generality.mjs`; the summary line of `ts-lean verify` (`packages/cli/src/commands/verify.ts` and the report format, spec 013)
- `.plan/KPI-GATES.md` (P2 row 8, P4 row 6 and P6 rows 1-3: the TSL-C3 rows), `.research/09-kpis.md:38` (read-only)

## Deliverables

- the written definition, in `.plan/KPI-GATES.md` under a "TSL-C3 counting definition (H-15)" heading: numerator (declarations extracted, translated and Lean-typechecked), denominator (all declaration outcomes except re-exports; type-only outcomes reported on their own line), the unit (a declaration of a scored library; controls never counted)
- one implementation (a module both tools import; `scripts/**` importing `packages/cli/src` is existing practice, D-12) and tests that the census and `verify` agree on each generality library
- the refusal-transparency row added to KPI-GATES' P6 table: every refusal of a scored library has a registered root cause, and each consequence refusal links to the refusal that caused it; TSL-C5 (refusal precision) ≥ 98 % on a sample of n = 50; 0 declarations extracted from unchecked input in the controls group (T-P6-29). It is **hard** (H-14 plan change 12)
- the re-measured TSL-C3 under the definition, per library and for the corpus, in the census report

## Instructions

1. Write the definition first and get it into the handoff before changing code.
2. Re-base the P2 and P4 soft TSL-C3 rows (KPI-GATES P2 row 8, P4 row 6) only if the definition changes what they measure, and say so in the handoff; never change the P6 row 1 threshold (60 %) or its hard status.
3. If a point of the definition needs a judgment that items (1)-(4) do not settle, follow PROTOCOL §10: write the options under H-15 in DECISIONS-NEEDED and do not decide it.

## Acceptance criteria

- [x] the census and `ts-lean verify` report the same TSL-C3 numerator and denominator on each scored generality library — the agreement test → exit 0 (named in the handoff)
- [x] re-exports are not in the denominator and type-only outcomes are a separate line — `npx vitest run tests/census-generality.test.ts` → exit 0
- [x] KPI-GATES carries the definition and the refusal-transparency row; P6 row 1 still reads "≥ 60 %" and "hard" — `grep -n "TSL-C3" .plan/KPI-GATES.md`
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 after regeneration
- [x] if the verify report format changes: the digest is regenerated with `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` and `packages/cli/test/verify.test.ts` passes (§8 R2/R3); spec 013 is updated with a CCR reserved at claim, and `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0
- [x] `node scripts/check-plan.mjs` → exit 0
- [x] `pnpm check` exits 0 on the branch (reviewer, §9 step 5; the diff touches `scripts/**`, so the implementer runs it once too, §7 exception (a)), and PROTOCOL §7 Definition of Done is satisfied
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- Do not re-baseline the 60 % target or turn the row soft: H-15 decided it stays hard. A lower rate under a stricter definition is the honest number.
- End-to-end counting needs the Lean typecheck of each library: the census then spawns Lean; keep it out of `pnpm check`'s hot path if it is slow, and say how long it takes.

## Out of scope

- Corpus membership (D-13, T-P6-01b, T-P6-29); PRD.md (unchanged by H-14/H-15)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/cli/test/**` → `packages/cli/test/verify.test.ts`

### 2026-12-03T00:00Z · wf39-impl-T-P6-33 · claimed → in-progress (Instruction 1: the definition, before code)
- The definition is written in `.plan/KPI-GATES.md` § "TSL-C3 counting definition (H-15)". Unit: a front-end declaration outcome of a scored library (`v:` or `t:`; a synthesized structural type is not a declaration). Denominator: every outcome except re-exports (`extracted` + `typeOnly` + `refused`, values and types). Numerator: extracted (or `typeOnly`) **and** translated to a Lean declaration of its own id **and** in the Lean-typechecked build (`ts-lean verify --project`, `build: "built"`). Type-only outcomes reported on their own line (type-only, of which end to end, refused types) beside the value line. Rate over the scored corpus = summed numerators / summed denominators.
- Reading of item (2) for the reviewer: the Deliverables name the denominator as "all declaration outcomes except re-exports", so only re-exports leave it; type-only outcomes stay in it and can reach the numerator when translated and built, and are broken out on their own line. The alternative (type declarations out of the fraction entirely) would drop zod's 169 refused `t:` outcomes (its classes) from the denominator; it contradicts the Deliverables' wording, so it is not an open judgment under Instruction 3, but it is named here.

### 2026-12-03T08:50Z · wf39-impl-T-P6-33 · in-progress → review
- Did: `packages/cli/src/tsl-c3.ts` (new, dependency-free): `tslC3` (the one count), `combineTslC3` (summed numerators / summed denominators), `outcomeDeclarations` (the census's way: front-end outcomes + verify row stages), `reportDeclarations` (verify's way: TSIR manifest `refused` + `typeSpans` + extracted `v:` rows; an extracted `t:` row without a type span is a synthesized type and never counts, the cause of compare-versions' 7/21 vs 1/21), `tslC3Line` (the one text line). `ts-lean verify` prints `verify: TSL-C3 (H-15): …` after its summary line (stdout only: the `tsl-report/1` JSON, its validator, spec 013 and the corpus digest are unchanged, so no CCR; `ccr: null`). The census (`scripts/tsl-census-generality.mjs`) runs `ts-lean verify --project <gate tsconfig> --gate` per **scored** library (controls are never counted; the pure half also drops a control's verify data), and `scripts/lib/census-generality.mjs` counts TSL-C3 both ways through `tslC3`; `endToEndOf` records `verifyAgrees`, and `censusViolations` fails the census (check-step 88) when they differ (every count but `reexports`, which verify's TSIR never lists) or when a measured scored library has no verify report. Census version `tsl-census-generality/2`: rows and summary carry `tslC3` (and `endToEndLibraries`) in place of the pre-H-15 `extractionRate`; `retired.md` keeps its frozen pre-H-15 rows byte for byte. KPI-GATES: the definition section and P6 row 5 (refusal transparency, hard); P6 row 1 still "≥ 60 %", "hard".
- Re-measured TSL-C3 (H-15), in `.reports/tsl/census/generality/report.md`: **corpus 49/524 = 9.35 %** (112 re-exports left out; values 30/295, type-only 19/48 end to end, 181 type declarations refused); std-semver 20/89 = 22.47 %, tempo 11/148 = 7.43 %, zod 18/287 = 6.27 %; verify agrees on all three. (Pre-H-15 on the same corpus: 30 extracted / 636 outcomes = 4.72 %.) P2 row 8 / P4 row 6 thresholds not changed, read under the new definition (noted in KPI-GATES).
- Cost (Pitfall 2): the census now spawns Lean through `verify --project`, about 10-20 s per scored library idle; `node scripts/tsl-census.mjs --corpus generality` took 45 s at load 7 (was about 30 s without verify) and about 90-150 s at load 30-70. Kept in check-step 88 (it must re-measure to be a freshness gate).
- Acceptance:
  - agreement test: `npx vitest run tests/census-generality.test.ts` "the committed census: the census and ts-lean verify agree on each scored generality library (H-15 agreement)" and "fails the census when the census and verify count differently…" → pass; live: check-step 88 prints "verify agrees" for std-semver, tempo, zod and exits 0 (a disagreement is a census violation, exit 1)
  - `npx vitest run tests/census-generality.test.ts tests/census-generality-fresh.test.ts` → exit 0, 48 passed (re-exports out of the denominator, type-only on its own line: "re-exports are not in the denominator, and type-only outcomes are a line of their own")
  - `grep -n "TSL-C3" .plan/KPI-GATES.md` → the definition section (line 124), P6 row 1 unchanged "≥ 60 % … | hard |", row 5 refusal transparency hard
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 after regeneration (run twice after writing: byte-identical, determinism)
  - verify report format: unchanged (stdout line only); corpus digest not regenerated and `packages/cli/test/verify.test.ts` passes against the golden (in the cli suite below); no spec/ change
  - `node scripts/check-plan.mjs` → exit 0 (642 tasks valid; warnings: stale trackers on a branch, by design, and the T-P2-96 spec/README.md overlap; this branch does not touch spec/)
  - `pnpm check`: **deferred to §9 step 5** — see Deviation
  - check-step 88 (`node --input-type=module -e … ./scripts/check-steps/88-census-generality-fresh.mjs`) → exit 0
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok", exit 0; `node scripts/check-plan.mjs` → exit 0; census `--check` → exit 0.
- Pre-review gate: `npx vitest run packages/cli` → exit 0, 30 files, 860 passed (712 s at load about 75); check-step 88 → exit 0. No other check-step input changes (no refusal code or extraction outcome, TSIR, translator output or Lean change).
- Implementer mutations (each restored; `git status` clean after):
  - M1 `isEndToEnd` without `build === "built"` → killed by "counts a declaration only end to end…" (census) and verify "counts the declarations of the manifest…"
  - M2 without `translation === "translated"` → killed by verify "needs every stage: a built row whose translation is not `translated`…"
  - M3 re-exports counted in the denominator → killed by "re-exports are not in the denominator…"
  - M4 duplicate-id guard removed → killed by "refuses to count one declaration twice" / "refuses a declaration counted twice"
  - M5 `reportDeclarations` counts every extracted row (synthesized types) → killed by "agrees with verify's own count, where a synthesized type is not a declaration…"
  - M6 `verifyAgrees` always true → killed by "fails the census when the census and verify count differently…"
  - M7 no violation for an unverified scored library → killed by the same test
  - M8 controls keep their verify data → killed by "scores only the scored group…" (control `tslC3: null`)
  - M9 re-exports included in the agreement comparison → killed by "re-exports are not in the denominator…" (verifyAgrees)
  - M10 corpus rate as the mean of library rates → killed by "sums numerators and denominators…"
  - M11 types not split from values → killed by "re-exports are not in the denominator…" and verify "counts the declarations…"
  - M12 translator refusals not counted → killed by verify "counts the declarations…"
  - M13 verify's `TSL-C3` stdout line removed → killed by verify.test.ts "a well-typed project…" (expects "verify: TSL-C3 (H-15): 2/2 declarations end to end (100.00 %)")
  - runner: `verifyLibrary` returning no report → the pure half's violation (M7's test; the runner passes `null`); running verify for controls too is equivalent on output (the pure half drops a control's verify data, M8), only slower.
- Deviation (for the reviewer): §7 exception (a) applies (the diff touches `scripts/**`), but the implementer full `pnpm check` was **not started**: the §14 load guard (1-minute load ≤ 24) held for over 30 min (load 66-93 from 07:57Z to 08:50Z, other waves' full checks). The reviewer's §9 step 5 run is solo for this diff anyway (exception (a)); `baseline-only` is for that run to state.
- Open: the definition reads item (2) as "type-only outcomes stay in the denominator, broken out on their own line" (see the first entry). A type-only alias that the translator lowers to a structurally named type (compare-versions' `CompareOperator` → `Enum…`) is not translated under its own id and does not count; that is the definition's "a Lean declaration of its own id", noted here as one source of the low type-only end-to-end count.

### 2026-12-03T08:24Z · wf39-rev-T-P6-33 · review (steps 1-4 pass; §9 step 5 blocked by the §14 load guard)
- Rebased onto main `d36b5435` (clean; main moved by T-P2-82, which changes `packages/front/src/types.ts`, and a plan-only PROTOCOL commit). Every result below is on the rebased tree.
- Step 1, the diff: inside `touches` (10 files; no spec/, no digest, `ccr: null` justified because verify's `tsl-report/1` JSON is unchanged and only a stdout line is added). The tracker diff is empty. Deliverables are met: the definition is in KPI-GATES § "TSL-C3 counting definition (H-15)"; P6 row 5 (refusal transparency) is hard; P6 row 1 still reads "≥ 60 %", hard. Deviation 2 (reading of item (2)) is **confirmed**: the Deliverables' parenthetical puts type-only outcomes inside "all declaration outcomes except re-exports". Deviation 3 (census in check-step 88) is accepted: it took 3m10s at load 61, well inside the full check. Deviation 1 (no implementer full check under the load guard) is accepted; this diff is a §7 exception (a) solo case for the reviewer.
- Step 2, acceptance (re-run, not trusted):
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the rebased tree (R4 for `.reports/tsl/census/generality/**`: still fresh after T-P2-82). Live: std-semver 20/89, tempo 11/148, zod 18/287, corpus 49/524 = 9.35 %; "verify agrees" on all three.
  - `npx vitest run tests/census-generality.test.ts tests/census-generality-fresh.test.ts` → exit 0, 48 passed (this includes the agreement test and the re-exports/type-only test).
  - `npx vitest run packages/cli/test/verify.test.ts -t "TSL-C3 in verify"` → 4 passed.
  - `grep -n "TSL-C3" .plan/KPI-GATES.md` → line 116 row 1 "≥ 60 % … | hard |"; definition at line 124.
  - `node scripts/check-plan.mjs` → exit 0 (642 valid; warnings: stale tracker on the branch, and the T-P2-96 spec/README.md overlap).
  - Public-interface probe: `ts-lean verify --gate --project fixtures/generality/compare-versions@497a7e0/tsconfig.ts-lean.json` prints "TSL-C3 (H-15): 2/16". `ts-lean extract --json` on the same project gives 21 outcomes, 5 of them re-exports, so 16: the pre-H-15 split of 7/21 against 1/21 is gone.
- Step 3, reviewer mutations (scratch script, each one restored, `git status` clean after):
  - Killed (9):
    - R1: reportDeclarations keeps extracted `t:` rows.
    - R2: reportDeclarations drops `manifest.refused`.
    - R3: isEndToEnd drops typeOnly.
    - R5: censusViolations no longer skips refused projects.
    - R6: combineTslC3 drops re-exports.
    - R7: rate rounded to 2 places.
    - R8: the corpus sum keeps rows with a problem.
    - R9: the type column shows declarations instead of typeOnly.
    - R11: the `t:` split keyed on status instead.
  - Equivalent on reachable inputs (3):
    - R10: translatorRefused without the extraction guard. A refused outcome's row is always `not-reached`.
    - R12: a missing row's build defaults to `built`. Its translation already defaults to `not-reached`.
    - R13: the violation fires only on `verifyAgrees === false`. `endToEndOf` returns `tslC3` and `verifyAgrees` both null or both set.
  - **Survivor, non-blocking:**
    - R4: `endToEndOf` agreement weakened to compare only `declarations` and `endToEnd`. No test has the census and verify agree on the totals but differ in the value/type breakdown.
    - The acceptance (same numerator and denominator) is still enforced under R4, so this is a test gap, not a defect.
- Step 4, cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0; census `--check` → exit 0.
- Step 5, **not run**. This is a solo exception (§7 (a): the diff touches `scripts/**`), so the reviewer's single full `pnpm check` is required. The §14 load guard held from 07:52Z to 08:23Z: 1-minute load 54-108, and `pgrep -fc 'exec stryker run'` gave 7-8, above the 3-run cap of d36b5435. Status stays `review`. The next step-5 attempt needs only: a rebase onto main, the census `--check` (R4), one full `pnpm check` (solo), then merge.

### 2026-12-03T17:23Z · wf39-impl-T-P6-33 (continued by wf41-impl-T-P6-33 after the 16:30 reboot) · review → in-progress → review
- Rebased onto main `b1fbafeb` (clean, 5 commits replayed). Owner and `claimed_at` unchanged; no re-claim.
- R4 (reviewer survivor) killed: new test "fails the census when the totals agree but the value/type breakdown differs" in `tests/census-generality.test.ts` (verify lists the refused type `t:h.ts#C` as `v:h.ts#C`: 3/6 both ways, values.frontRefused 1 vs 2, types.refused 1 vs 0 → `verifyAgrees: false` and a census violation). Mutation R4 (`endToEndOf` compares only `[declarations, endToEnd]`) re-applied: this test fails (1 failed, 44 passed), restored, `git status` clean but the test.
- Re-run on the rebased tree (load 0.5-1.4):
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (40 s); std-semver 20/89, tempo 11/148, zod 18/287, corpus 49/524 = 9.35 %, "verify agrees" on all three
  - `npx vitest run tests/census-generality.test.ts tests/census-generality-fresh.test.ts` → exit 0, 49 passed
  - `npx vitest run packages/cli/test/verify.test.ts` → exit 0, 37 passed (no cli source change this round)
  - check-step 88 → exit 0
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0 (644 valid; warnings: stale trackers on a branch, and an active-touch overlap with T-P3-17 on `packages/cli/test/golden/corpus.report.digest.json` and `spec/README.md`, both listed in this task's touches but **not changed** by this branch)
  - `pnpm check`: deferred to §9 step 5 (solo, §7 exception (a)); not started by the implementer.

### 2026-12-03T18:45Z · wf41-rev-T-P6-33 · review → in-progress (changes requested)
- Rebased onto main `000069ec`. It applied cleanly, and the new main commits are plan-only. Every result below is on the rebased tree. This diff is a solo exception (§7 (a): it touches `scripts/**`), so if approved the reviewer runs the full gate and merges alone. Step 5 was not reached.
- Step 1, the diff:
  - All 10 changed files are inside `touches`, and the tracker diff is empty.
  - Deliverables are met in text: the KPI-GATES definition, P6 row 5 is hard, and P6 row 1 still reads "≥ 60 %", hard.
  - check-plan warns of active overlaps with T-P0-61 and T-P3-17 on `spec/README.md` and the digest. Both files are listed in touches, and this branch changes neither.
- Step 2, acceptance (re-run):
  - `npx vitest run tests/census-generality.test.ts tests/census-generality-fresh.test.ts` → exit 0, 49 passed.
  - `grep -n "TSL-C3" .plan/KPI-GATES.md` → row 1 (line 116) still reads "≥ 60 % … | hard |"; the definition is at line 124.
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (68 s at load about 33). std-semver 20/89, tempo 11/148, zod 18/287, corpus 49/524 = 9.35 %; "verify agrees" on all three.
  - `node scripts/check-plan.mjs` → exit 0.
- Step 3, reviewer mutations (independent of M1-M13 and R1-R13; a scratch script, each mutation restored, `git status` clean after):
  - Killed (9):
    - Q2: `reportDeclarations` drops `manifest.typeSpans`.
    - Q3: the type-only line counts against `types.declarations`.
    - Q4: `endToEndOf` treats a missing verify as an empty one.
    - Q5: the summary `tslC3` is never null.
    - Q6: types end to end counts translated instead.
    - Q7: `outcomeDeclarations` ignores the rows.
    - Q8: a violation fires only on `verifyAgrees === null`.
    - Q9: `translatorRefused` counts every non-translated row.
    - Q10: the census side counts verify's way.
  - **Survivor, blocking: Q1.**
    - The mutation: in `packages/cli/src/commands/verify.ts` `finish`, `reportDeclarations(evidence.manifest, …)` becomes `reportDeclarations({ refused: [], typeSpans: [] }, …)`.
    - Every test passes, including the whole TSL-C3 / census / "a well-typed project" set.
    - `node scripts/tsl-census.mjs --corpus generality --check` still exits 0 and prints "verify agrees" for std-semver, tempo and zod.
    - Meanwhile `ts-lean verify --gate --project fixtures/generality/std-semver@f834d02/tsconfig.ts-lean.json` itself prints `verify: TSL-C3 (H-15): 17/17 … (100.00 %)` against the census's 20/89. tempo prints 8/8 and zod 5/5.
    - Cause: the census's "verify way" is recomputed from the manifest file on disk. The number `ts-lean verify` actually reports is never compared with it. The only test of verify's printed line uses a values-only project, where the manifest does not matter (2/2 either way).
    - So the first acceptance criterion ("the census and `ts-lean verify` report the same TSL-C3 numerator and denominator on each scored generality library") is not guarded at the tool `ts-lean verify`.
- Step 4, cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0.
- Findings (to fix before the next review):
  - [ ] **F1 (blocking, Q1):** tie the number `ts-lean verify` prints to the census's count, so that Q1 fails a gate. Recommended: `verifyLibrary` in `scripts/tsl-census-generality.mjs` already captures verify's `verify: TSL-C3` stdout line. Pass it to the pure half, and in `endToEndOf`/`censusViolations` require it to equal `` `verify: ${tslC3Line(census count)}` ``. A missing or different line is a census violation, and a unit test covers it. Also, or alternatively, give the verify.test.ts "a well-typed project" test, or a new `--project` test, a front-end refusal and an exported type alias. Its expected `TSL-C3` line then depends on `manifest.refused` and `manifest.typeSpans`. Re-apply Q1 and record the killing test or tests.
- Next review: repeat steps 1-4 for the new diff, re-apply Q1, then (solo, §7 (a)) rebase, R4 (census `--check`), one full `pnpm check`, merge.

### 2026-12-10T22:30Z · wf39-impl-T-P6-33 (continued by wf43-impl-T-P6-33) · in-progress → review
- Owner and `claimed_at` unchanged; no re-claim. The branch was already on main `000069ec` (no rebase needed). The previous agent's uncommitted F1 work was kept after inspection; one unreachable fallback (a third, generic violation line in `censusViolations` when `verifyAgrees` is false but neither `verifyTslC3` nor `verifyPrinted` is set, impossible by construction of `endToEndOf`) was removed.
- Did (F1, commit `b8e309c1` + this one):
  - `scripts/tsl-census-generality.mjs` `verifyLibrary` passes the `verify: TSL-C3` stdout line that `ts-lean verify` printed (`printed`, `null` when none) to the pure half.
  - `scripts/lib/census-generality.mjs` `endToEndOf` requires that line to equal `` `verify: ${tslC3Line(census count)}` `` word for word; otherwise `verifyAgrees: false` and `verifyPrinted` holds the printed line (or `null`). `censusViolations` reports it ("ts-lean verify prints …, but the census counts …" / "prints no TSL-C3 line"). The committed census is unchanged when they agree (no new field), so `.reports/tsl/census/generality/**` is byte-identical.
  - `tests/census-generality.test.ts`: the fixture's `printed` is the correct line for its manifest and rows; new test "fails the census when the TSL-C3 line ts-lean verify printed is not the census's count, or is missing (the tool, not its files)"; the two existing disagreement tests now also expect the printed-line violation.
  - `packages/cli/test/verify.test.ts`: new `--project` test "prints TSL-C3 (H-15) from its own manifest: a front-end refusal and a type-only alias are in the denominator, a synthesized type is not (T-P6-33)" (a regex-literal refusal `re`, an exported alias `Pair`): the expected line `2/4 … values 2/3 … type-only 0/1` depends on `manifest.refused` and `manifest.typeSpans`.
- F1 / Q1 re-applied (`reportDeclarations({ refused: [], typeSpans: [] }, …)` in `verify.ts` `finish`):
  - killed by verify.test.ts "prints TSL-C3 (H-15) from its own manifest…" (1 failed | 4 passed of `-t "TSL-C3"`);
  - killed live: `node scripts/tsl-census.mjs --corpus generality --check` → exit 1, violations for std-semver (prints 17/17), tempo (8/8), zod (5/5) against the census's count. Restored, `git diff` clean.
- Implementer mutations (each restored):
  - P1 `printedAgrees = true` → killed by "fails the census when the TSL-C3 line … printed …" (+2 more disagreement tests)
  - P2 `agrees = countsAgree` (printed ignored) → killed by "fails the census when the TSL-C3 line … printed …"
  - P3 printed-line violation never pushed → killed by the 3 disagreement tests
  - P4 a missing line treated as the census's own line → killed by "… or is missing (the tool, not its files)"
  - P5 runner `printed: null` always (`scripts/tsl-census-generality.mjs`) → killed live: census `--check` → exit 1, 3 × "prints no TSL-C3 line"
- Acceptance / gates (load 3-30):
  - `npx vitest run tests/census-generality.test.ts tests/census-generality-fresh.test.ts` → exit 0, 50 passed
  - `npx vitest run packages/cli/test/verify.test.ts -t "prints TSL-C3 \(H-15\) from its own manifest"` → 1 passed
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (59 s at load 3.4); verify agrees on std-semver, tempo, zod (printed line included); corpus 49/524 = 9.35 % unchanged
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0 (644 valid; warnings: stale trackers on a branch, overlaps with T-P0-61 / T-P3-17 on `spec/README.md` and the digest, both untouched here)
  - Full `pnpm check` (§7 exception (a): the diff touches `scripts/**`), started at load 22.4 (20:40Z; a first start at load 30.7 was stopped by me within seconds per the §14 guard), on `b8e309c1`: exit 1. Every check-step ok (incl. 88 census, 90 report-claims, 74-77, 80 DRT); vitest 9 failed / 14779 passed:
    - 3 KNOWN-FAILURE `evaluate-decision.differential` (baseline)
    - `tests/mutation-ledger.test.ts` "input-hash: no package test … reads a NON_INPUT_PATHS entry": **caused by this branch** — the new verify.test.ts comment named `scripts/lib/census-generality.mjs`, whose report text cites `.plan/KPI-GATES.md`. Fixed in this commit by rewording the comment (the test never imports the script); `npx vitest run tests/mutation-ledger.test.ts -t "NON_INPUT_PATHS"` → 1 passed.
    - `tests/stryker-coverage-copy.test.ts` (4): environmental — this worktree's node_modules predated the `@stryker-mutator/vitest-runner` pnpm patch; after `pnpm install --offline --frozen-lockfile` → 6 passed. Not in this diff.
    - `packages/front/test/scale-sweep.test.ts` "10,000 interfaces … within 20 s" (23.2 s): load flake (§11.10); alone → passed, load 21.7 / 28.0 / 29.7.
    - No second full run (the only branch-caused failure was a comment, confirmed by its targeted re-run). `baseline-only`: for the reviewer's run to state.
  - pre-review gate: the cli suite and check-step 88 passed inside that full run (no cli failure listed; STEP 88 ok).
  - `pnpm check` acceptance line: deferred to §9 step 5 (reviewer, solo per §7 (a)).
- Open: none. Next review: steps 1-4 on the new diff, re-apply Q1, then rebase, R4 (census `--check`), full `pnpm check`, merge.

### 2026-12-10T22:00Z · wf43-rev-T-P6-33 · review → done (approved, solo)
- Solo exception: the diff touches `scripts/**` (§7 (a)), so the merge train does not apply (`train: solo`). The reviewer runs the full gate once and merges.
- Rebased onto main `3543e53b`. It applied cleanly. The new main commits are plan files and `packages/translate/test/**` only. Every result below is on the rebased tree (HEAD `18e36686` before this entry).
- Step 1, the diff:
  - 10 files changed, all inside `touches`.
  - `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty.
  - F1 is addressed:
    - `verifyLibrary` passes the printed `verify: TSL-C3` line on as `printed`.
    - `endToEndOf` requires `printed === \`verify: ${tslC3Line(census)}\``.
    - `censusViolations` reports a printed line that differs or is missing.
  - Deviations judged:
    - (1) The aborted start at load 30.7: accepted. It was stopped within seconds and restarted under the guard. My own run is the full gate either way.
    - (2) The mutation-ledger `NON_INPUT_PATHS` failure: reproduced fixed. `npx vitest run tests/mutation-ledger.test.ts -t "NON_INPUT_PATHS"` → 1 passed, and it passes in the full run below.
- Step 2, acceptance (re-run):
  - `npx vitest run tests/census-generality.test.ts tests/census-generality-fresh.test.ts` → exit 0, 50 passed.
  - `npx vitest run packages/cli/test/verify.test.ts -t "TSL-C3"` → 5 passed.
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (59 s at load about 24).
  - `grep -n "TSL-C3" .plan/KPI-GATES.md` → row 1 (line 116) still reads "≥ 60 % … | hard |"; the definition is at line 124, and P6 row 5 is hard.
  - `node scripts/check-plan.mjs` → exit 0 (645 valid). The warnings are the stale tracker on a branch, plus the T-P0-61 / T-P3-17 overlaps on `spec/README.md` and the digest, neither of which this branch changes.
  - The verify report format is unchanged, so there is no digest or spec change.
- Step 3, reviewer mutations (independent of M1-M13, P1-P5, R1-R13 and Q2-Q10). Each was run from a scratch script and restored, and `git status` was clean after.
  - Q1 re-applied as S1: `reportDeclarations({ refused: [], typeSpans: [] }, …)` in `verify.ts` `finish` → **killed** by verify.test.ts "prints TSL-C3 (H-15) from its own manifest…".
  - S8, `typeSpans` dropped from the manifest verify counts with → killed by the same test.
  - S9, `refused` dropped from that manifest → killed by the same test.
  - S2, the printed line compared only on its `endToEnd/declarations` prefix → killed by "fails the census when the totals agree but the value/type breakdown differs".
  - S3, the count-disagreement violation never pushed → killed by the 2 disagreement tests.
  - S4, the printed-line violation never pushed → killed by 3 tests (the 2 disagreement tests and the printed/missing test).
  - S5, the printed line compared with verify's recount in place of the census count → killed by the 2 disagreement tests.
  - S6, `verifyPrinted` recorded only when the counts agree → killed by the 2 disagreement tests.
  - S7, a missing printed line accepted → killed by "… or is missing (the tool, not its files)".
  - **Survivor, non-blocking: S10.**
    - The mutation: `verify.ts` `finish` counts only the rows with `build === "built"`.
    - Effect: a value the translator refuses would leave verify's printed denominator.
    - No `--project` test has a translator refusal, and every scored library has `values.translatorRefused` 0, so the live census check is also blind to it. The acceptance (agreement on each scored generality library) is unaffected.
    - `reportDeclarations` and `tslC3` themselves count translator refusals (M12 is killed).
    - Suggested follow-up, not a bounce: a `--project` test with a translator-refused value would pin this.
- Step 4, cheap gates:
  - `pnpm typecheck:packages` → exit 0.
  - `node scripts/check-front-hygiene.mjs` → "front hygiene: ok".
  - `node scripts/check-plan.mjs` → exit 0.
  - Census `--check` → exit 0.
- Step 5:
  - R4: the census `--check` (check-step 88) above is the regenerated artifact's gate, and it passed on the rebased tree. The digest, TSIR goldens and Lean corpus are not changed or listed as changed.
  - Full `pnpm check`, run once (detached) on `18e36686`, started at load 23.1 → **exit 0**: "run-check: all steps passed".
  - vitest: 3 failed / 14786 passed. The 3 failures are exactly the KNOWN-FAILURE `evaluate-decision.differential` tests.
  - STEP 88 census-generality-fresh ok (43 s); STEP 90 report-claims ok.
  - **baseline-only: yes.**
- Verdict: **approved** (solo, `train: solo`), status `done`, merging from the primary checkout.
- Main moved during the full run, to `04bdf86c`, through T-FLOW-37 (`packages/translate/src/{scope,funs,lean-names}.ts`, translate tests, `scripts/check-regeneration.mjs`). That package is not one this task touches. Per §9 step 3, I rebased (clean) and re-ran what those commits can affect:
  - `pnpm typecheck:packages` → exit 0
  - `npx vitest run tests/census-generality.test.ts tests/census-generality-fresh.test.ts` → 50 passed
  - `npx vitest run packages/cli/test/verify.test.ts -t "TSL-C3"` → 5 passed
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0, with "verify agrees" on all 3 libraries and the corpus unchanged at 49/524 = 9.35 %
