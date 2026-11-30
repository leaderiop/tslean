---
id: T-CHK-46
title: "An overloaded function declaration yields one declaration row, not one per signature: verify no longer dies with a duplicate declaration id"
phase: CHK
lane: front
status: done
owner: wf14-impl-T-CHK-46
claimed_at: 2026-11-30T09:42:46Z
size: M
priority: normal
depends_on: [T-CHK-30, T-CHK-37, T-CHK-39, T-CHK-45, T-P5-05]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/overloaded-declaration.test.ts"
  - ".reports/tsl/census/qadi.json"
  - "vitest.config.ts"
kpis: []
adrs: [ADR-EL-003]
evidence: []
ccr: null
decision: [D-09]
findings: [C09.49]
fulfils: []
relates: [T-CHK-30, T-VAL-EXIT, T-TRK-16]
---

# T-CHK-46 — An overloaded function declaration is one declaration row

> **Filed under PROTOCOL §6.5** by the T-VAL-EXIT implementer (`[impl-val-exit]`), from the exit census on 2026-10-11.

## Goal
`export function pick(a: string): string; export function pick(a: number): number; export function pick(a: string | number) { ... }` produces exactly one declaration (one id `v:src/o.ts#pick`) in the extraction and the verify report, with a located diagnostic naming the overload set when it is refused, so `ts-lean verify --project` exits with a verdict instead of `ts-lean internal error: invalid tsl-report/1: declarations[1]: duplicate declaration id`.

## Why
Reproduced on `main` `f83f54bd` with a three-line project: `extract` reports `3 declarations, 0 extracted, 3 refused` (the two signatures are refused `TSL-E230` "function pick has no body" and the implementation `TSL-E103`, all under the one id), and `verify` then fails its own report validation (`packages/cli/src/claims.ts:522`). The qadi checkout moved on (`a607c405`, 91 commits after the committed census's `dd4d2479`) and `packages/core/src/Permission.ts:102` now overloads `createPermissionGroup`, so `node scripts/tsl-census.mjs --translate` cannot run: `tsl-census --translate: verify wrote no report (exit 1): ts-lean internal error: invalid tsl-report/1: declarations[675]: duplicate declaration id "v:src/Permission.ts#createPermissionGroup"`. The end-to-end census (`qadi-e2e.json`) is therefore unrefreshable on the current qadi.

## Findings addressed
- C09.49: closed.

## Decision
- D-09 (the checker adapter owns what TypeScript declares; a declaration is one id). T-CHK-30 owns overloaded function TYPES; this is overloaded function DECLARATIONS (its Pitfalls ask that they be handled deliberately).

## Read first
- `packages/front/src/lower/module.ts` where function declarations are lowered and refusals recorded; `packages/cli/src/claims.ts:522` (the report validation).
- `.tasks/epics/CHK/tasks/T-CHK-30-refuse-overloaded-function-types.md`.

## Deliverables
- One row per id: the overload signatures and the implementation collapse into one declaration. Either (a) the declaration is refused once with a new or existing located code naming the overload set (the choice and any CCR/TSL code are made in the claim; a new code needs the spec 008 row), or (b) the implementation signature is extracted and the overload signatures are ignored, with the call-visible list recorded; the handoff justifies the choice against T-CHK-30.
- `packages/front/test/overloaded-declaration.test.ts`: the three-line project above through `verify`'s report validation (exit with a verdict, one row for `pick`), an overloaded method of a class, an overloaded exported const arrow with a call-signature type (T-CHK-30's territory: asserts only that no duplicate row appears).
- The qadi census runs again: `node scripts/tsl-census.mjs --translate` completes on the current `../qadi` (the handoff reports the new TSL-C1 end-to-end count; `qadi-e2e.json` regeneration is T-TRK-16/T-VAL-05's file and is not committed here unless the claim says so).

## Instructions
1. Reproduce with the three-line project; record the extract and verify output.
2. Find where one row per signature is created; make the id unique per declaration, not per signature.
3. Run the census on the current qadi and record the result.

## Tests replaced (deleted / moved)
- **New at the interface:** `overloaded-declaration.test.ts` (verify-level).
- **Deleted as waste:** none.
- **Kept unchanged (regression guards):** the front goldens; `gen-tsir-goldens --check`.

## Acceptance criteria
- [x] `ts-lean verify --project <three-line project>` exits with a verdict and one report row for `pick`; the test fails on `main` before the change.
- [x] `node scripts/tsl-census.mjs --translate` completes on the current `../qadi` (or the handoff names the next blocker with its row).
- [x] The five `scripts/gen-*.mjs --check` exit 0, or every changed golden is justified.
- [x] `pnpm check` exits 0; `node scripts/check-plan.mjs` exits 0.

## Pitfalls
- A report validator that throws on a duplicate id is right; do not relax `claims.ts`.
- Overloads declared across `declare module` merging or in an ambient file are `TSL-E243` territory; do not widen.

## Out of scope
- Overloaded function types (T-CHK-30).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-30T10:15Z · wf14-impl-T-CHK-46 · in-progress → review
- Did: `packages/front/src/lower/module.ts`: the top-level declaration walk consumes an overload set (a body-less `function` declaration, then the adjacent ones of the same name and ambient-ness, up to and including the implementation) as ONE declaration (`overloadSet`/`overloadRun`). It is refused once, `TSL-E230`, located at the first signature, message `function pick is overloaded: 2 call signatures and an implementation (lines 1-3); an overload set is outside v0 (one signature per function)`; no signature or implementation is lowered, so no function and no instance exists beside it, and callers are `TSL-E217` by the existing closure. An ambient set (`declare function` overloads) keeps its single `TSL-E243` row (one diagnostic, at the first signature; previously one row per signature, the same duplicate-id crash). `lowerClass`: an overloaded method is one `v:…#Class.method` row refused with the same message (`method Box.get is overloaded: …`); before it was already one row (refused `TSL-E230` "has no body" at its first signature), so this only names the set. Test `packages/front/test/overloaded-declaration.test.ts` (10 tests): the verbatim three-line project through `ts-lean verify --project` (CLI, report read back: verdict, one row for `pick`, unique ids), and an extraction of pick, a three-signature set, one-visible-signature + implementation (+ caller `TSL-E217`), a generic overload set (no `gen__*` instance), a non-overloaded control that still extracts, an overloaded class method, an overloaded const with a call-signature type (T-CHK-30's: one row only asserted), an ambient set (one `TSL-E243` row).
- **Choice (Deliverables (a), not (b)), justified against T-CHK-30:** refuse the whole set. TSIR has one signature per function (T-CHK-30 refuses overloaded function TYPES for the same reason, `TSL-E230`); the implementation signature is not what a caller sees (`one(a: number): number` overload vs. a wider implementation), so extracting the implementation would type call sites by a signature the Lean function does not have. Even one visible overload + implementation is refused (the set is still an overload set; before, it produced a refused row AND an extracted row with the same id). Code: existing `TSL-E230` (as T-CHK-24/29/30); no new code, no spec 008 row, no CCR.
- Reproduction on `main` (`70852c5e`): `ts-lean extract --project <three-line>` → `3 declarations, 0 extracted, 3 refused` (`TSL-E230` "function pick has no body" at 1:1 and 2:1, `TSL-E103` at 3:22); `ts-lean verify --project` → `ts-lean internal error: invalid tsl-report/1: declarations[1]: duplicate declaration id "v:src/o.ts#pick" (first at declarations[0])` (and `[2]`). After: extract → `1 declarations, 0 extracted, 1 refused`; verify → exit 0, `verify: verdict pass`, one row `v:src/o.ts#pick` refused `TSL-E230`.
- Acceptance:
  - `npx vitest run packages/front/test/overloaded-declaration.test.ts` → exit 0, 10 passed; on `main`'s `module.ts` (commit 2 of the branch is the test alone) → 8 failed, 2 passed (the verify test fails on the duplicate-id internal error).
  - `node scripts/tsl-census.mjs --translate` on `../qadi` `a3ac039a` (overloads `createPermissionGroup` at `packages/core/src/Permission.ts:102/106`) → exit 0: `46/991 declarations extract, translate and Lean-typecheck (TSL-C1 end to end 4.64 %)`; 73/73 Lean modules built, verify verdict pass; the row `v:src/Permission.ts#createPermissionGroup` is refused `TSL-E230` (one row). The committed `qadi-e2e.json` (qadi `dd4d2479`, 31/564) is NOT regenerated here (T-TRK-16/T-VAL-05's file): the written file was restored with `git checkout`; `../qadi` `git status --porcelain` identical before and after (the cache under its gitignored `node_modules/.cache` only).
  - Generators `--check`: `gen-tsir-goldens` exit 0 (51 byte-identical), `gen-corpus-lean` exit 0 (138 byte-identical), `gen-loop-examples` exit 0, `gen-lean-grids` exit 0, `gen-lean-tokens` exit 0. No regenerated artifact changes (none listed).
  - `node scripts/check-plan.mjs` → exit 0 (547 tasks valid; 2 warnings: both trackers stale, by design on a branch).
  - `pnpm check`: NOT run by the implementer (§7: the diff touches none of the full-run paths); left unticked for the reviewer's §9 step 5 run.
- Mutations (`wf14-chk46-mutate.py`, private scratch dir; `module.ts` restored, `git status` clean after): top-level grouping off KILLED (7 failed); method grouping off KILLED (1); the set stops before the implementation KILLED (7); ambient set refused `TSL-E230` instead of `TSL-E243` KILLED (1); signature count includes the implementation KILLED (4); ambient-ness no longer splits a set SURVIVED: equivalent at the interface, a mixed ambient/non-ambient overload set is a TypeScript error (TS2384), and the extraction refuses an ill-typed project (`TSL-E001`) before lowering.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 ("front hygiene: ok"); `npx vitest run packages/front` → exit 0, 95 files, 6984 tests (includes `overloaded-function-types` 22/22 unchanged, `lower-panic`, sweeps; load 36 → 43); `npx vitest run packages/drt` → exit 0, 11 files, 370 tests (load 25 → 89).
- Note for T-CHK-47 (census survivors of `module.ts`, owner wf13-impl-T-CHK-47, not a `touches` overlap): this diff shifts `module.ts` line numbers (+~60 after line 589, the class method loop) and adds no `certain` wrap; match its census rows by code.
- `git diff --stat main...HEAD`: `packages/front/src/lower/module.ts`, `packages/front/test/overloaded-declaration.test.ts`, this task file; all inside `touches`; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` prints nothing.
- Open: `useGen` (caller of a generic overload set) is refused `TSL-E217` naming the planned instance id `gen__num` ("it is not extracted") rather than `gen`: correct refusal, slightly indirect wording; not filed. Next: T-TRK-16/T-VAL-05 can refresh `qadi-e2e.json` on the current qadi.

### 2026-11-30T11:50Z · wf14-rev-T-CHK-46 · review → in-progress (changes requested)
- Review §9 steps 1-4 (branch at 72e786ae, then rebased onto main 8c202d6c: plan commits only, no conflict):
  - Diff vs Deliverables/Out of scope/Pitfalls: choice (a) is sound (TSIR one signature per function, as T-CHK-30; the implementation signature is not caller-visible). Tracker diff empty; `git diff --stat main...HEAD` inside touches. Ambient deviation ACCEPTED: reproduced on main's `module.ts` that `export declare function amb(a: string): string; export declare function amb(a: number): number;` makes `ts-lean verify --project` die with `duplicate declaration id "v:src/x.ts#amb"`; the branch gives one `TSL-E243` row, verdict pass. It is the same crash, not a widening.
  - Acceptance re-run: `npx vitest run packages/front/test/overloaded-declaration.test.ts` → 10 passed; with main's `module.ts` → 8 failed, 2 passed. `node scripts/tsl-census.mjs --translate` (qadi a3ac039a) → exit 0, 46/991 (TSL-C1 4.64 %), 73/73 Lean modules, one `createPermissionGroup` row TSL-E230, 0 duplicate ids; `qadi-e2e.json` restored, ../qadi `git status --porcelain` unchanged. The five `scripts/gen-*.mjs --check` → exit 0 (51 goldens, 138 corpus files byte-identical).
  - Probes at `verify --project`: `export default function` overloads (one row TSL-E230), overloads in a namespace (namespace refused TSL-E242, as before), `.d.ts` and `declare global` overloads (no row, as before), sig+impl followed by an unrelated function (it still extracts), overloaded method beside a plain one: no duplicate ids, verdict pass.
  - Mutations (reviewer's own, `rev-chk46-mutate.py`, `module.ts` restored): skip-advance removed KILLED (7); skip one too many KILLED (4); ambient not grouped KILLED (2); line span end = first KILLED (4); plural flipped KILLED (4); method set `continue` (no row) KILLED (1); refusal codes empty KILLED (4); refusal located at the implementation KILLED (4); sig+impl lowers the implementation KILLED (3); the run continues past the implementation SURVIVED: equivalent (a same-name function after an implementation is TS2393, refused TSL-E001 before lowering).
  - Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (2 stale-tracker warnings, by design); vitest `overloaded-declaration`, `overloaded-function-types`, `lower-panic` → 223 passed (load 26.45 40.37 60.81).
- Full `pnpm check` on the rebased tree → exit 1. baseline-only: no. It aborted at check-step **71-census-freshness**:
  `census freshness: .reports/tsl/census/qadi.json is stale at qadi a3ac039a: committed 47/989 extracted, 694 refused; replay 47/986 extracted, 691 refused · Permission.ts: committed 0/14 (refused 13), replay 0/13 (refused 12) · Ports.ts: committed 0/28 (refused 26), replay 0/26 (refused 24)`.
  This task causes it: the committed `qadi.json` holds the duplicate rows this task removes (`v:packages/core/src/Ports.ts#tabulatePorts` three times, `createPermissionGroup` twice). Steps after 71 did not run.
- Findings (to do):
  - [ ] F1 (blocking): regenerate and commit `.reports/tsl/census/qadi.json` in this change, as the step-71 message asks: `node --experimental-strip-types scripts/tsl-census.mjs` from a ../qadi whose packages/core is clean, at a3ac039a. Then explain the 989→986 / 694→691 delta in the handoff (the collapsed rows of `createPermissionGroup` and `tabulatePorts`, by id and code), and show `node scripts/check-steps/71-census-freshness.mjs` exit 0 (or the way the gate runs it alone).
  - [ ] F2 (blocking, plan): `.reports/tsl/census/qadi.json` is not in `touches`. Add it as a §6.3 scope amendment with a reason. The open T-TRK-29 (todo) also touches it, so V8 needs an order: first make a plan commit on main, under the lock, that adds T-CHK-46 to T-TRK-29's `depends_on` (or whatever order the plan chooses), so `node scripts/check-plan.mjs` stays at exit 0. No in-flight task touches the file (T-TRK-16 touches `scripts/tsl-census.mjs` only).
  - [ ] F3: run check-steps 71 to 90 alone, or the cheap gates plus `npx vitest run packages/front packages/cli`, before going back to review, because the gate never reached them.

### 2026-11-30T11:05Z · wf14-impl-T-CHK-46 · in-progress → review
- Findings of wf14-rev-T-CHK-46:
  - [x] F1: `.reports/tsl/census/qadi.json` regenerated with `node --experimental-strip-types scripts/tsl-census.mjs` (exit 0, ~60 s) on `../qadi` `a3ac039a` (`packages/core` clean: `git status --porcelain` shows only `.planning/` files, unchanged before and after) and committed. Delta, by id and code (the rows this task's collapse removes):
    - `v:packages/core/src/Permission.ts#createPermissionGroup` (overloads at `Permission.ts:102` signature, `:106` implementation): 2 rows (`TSL-E122`, `TSL-E401`) → 1 row (`TSL-E230`, the overload set). Permission.ts declared 14 → 13, refused 13 → 12.
    - `v:packages/core/src/Ports.ts#tabulatePorts` (overloads at `Ports.ts:175`, `:176` signatures, `:179` implementation): 3 rows (`TSL-E230`, `TSL-E122`, `TSL-E230`) → 1 row (`TSL-E230`). Ports.ts declared 28 → 26, refused 26 → 24.
    - Totals: declared 989 → 986, refused 694 → 691, extracted 47 unchanged (rate 0.0475 → 0.0477); code ranking `TSL-E122` 107 → 105, `TSL-E401` 86 → 85, `TSL-E230` 13 unchanged (−1 tabulatePorts, +1 createPermissionGroup); `legacyComparison` Permission.ts `newRefusedCodes` loses `TSL-E401`, gains `TSL-E230`. No other byte changes (`git diff --stat`: 12 insertions, 30 deletions).
    - Check-step 71 alone (`wf14chk46-steps.mjs`, private scratch dir, imports `scripts/check-steps/71-*.mjs` and calls `run()`): `71-census-freshness` exit 0, "qadi.json is fresh (47/986 extracted across 73 modules, qadi @ a3ac039a)"; `71-tsir-determinism` exit 0. Re-run after the rebase onto `main` `c00361c7` (which merged T-P0-48's `receiver-mutation.ts`): still exit 0. The step's replay is byte-identical to the committed file, which is also the determinism check (§7).
  - [x] F2: plan commit `721318be` on `main` under the lock: `plan(order): T-TRK-29 depends on T-CHK-46` (`--write`, both trackers by path, `--check-trackers` exit 0). Then on the branch, §6.3 scope amendment: `touches += .reports/tsl/census/qadi.json`. Reason: the committed census holds the duplicate rows this change removes, so check-step 71 (refresh rule in its header) requires the regeneration in the same diff. No in-flight task touches it (T-TRK-16: `scripts/tsl-census.mjs` and its test only); open T-TRK-29 now waits on this task (V8). `node scripts/check-plan.mjs` → exit 0 (548 tasks valid, 2 stale-tracker warnings, by design on a branch).
  - [x] F3: check-steps 72-90 run alone (same runner, load 18-25): `72-tsir-goldens`, `73-assumptions`, `74-corpus-lean`, `75-lake-corpus`, `76-lake-proofs`, `77-regeneration`, `78-lean-determinism`, `79-source-maps`, `80-drt-pr`, `80-lake-oracle`, `81-lean-scenarios`, `82-lean-seam`, `83-builtin-ids`, `84-translate-imports`, `85-extract-callers`, `90-report-claims`: all exit 0; `git status` clean afterwards. `npx vitest run packages/front packages/cli` → exit 0, 121 files, 7812 tests passed (528 s, load 29; "context canceled" stderr lines from the native checker shutdown only).
- Cheap gates (after the rebase onto `main` `c00361c7`): `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0 (before the rebase; `module.ts` unchanged by it); `node scripts/check-plan.mjs` exit 0; the five `scripts/gen-*.mjs --check` exit 0; `npx vitest run` of `overloaded-declaration`, `receiver-mutation`, `overloaded-function-types` → 3 files, 84 passed (load 40).
- `git diff --stat main...HEAD`: `module.ts`, `overloaded-declaration.test.ts`, `.reports/tsl/census/qadi.json`, this task file: all inside `touches`; tracker diff empty.
- `pnpm check`: not run by the implementer (§7: the diff touches none of the full-run paths); the reviewer's §9 step 5 run on the rebased tree remains.

### 2026-11-30T12:45Z · wf14-rev-T-CHK-46 · review → in-progress (changes requested)
- Review §9 steps 1-4 on a05b95d7 (based on main c00361c7):
  - F1/F2/F3 of the previous round: verified. `qadi.json` diff = exactly the collapsed rows (`createPermissionGroup` E122+E401 → one E230; `tabulatePorts` E122+E230+E230 → one E230; totals 989/694 → 986/691). My own `node --experimental-strip-types scripts/tsl-census.mjs` at qadi a3ac039a: a first run degraded `EncodeRefusalReport.ts` (native-checker "context canceled" panic, load 36); re-run alone → byte-identical to the committed file (load 41). Plan commit 721318be on main (T-TRK-29 depends_on T-CHK-46) present; `node scripts/check-plan.mjs` exit 0 (548 valid, 2 stale-tracker warnings by design). Tracker diff empty; `git diff --stat main...HEAD` inside touches.
  - Acceptance re-run: `npx vitest run packages/front/test/overloaded-declaration.test.ts` → 10 passed; with main's `module.ts` → 8 failed, 2 passed. `tsl-census.mjs --translate` → exit 0, 46/991 (4.64 %), 73/73 Lean modules, verdict pass; `qadi-e2e.json` restored; ../qadi `git status --porcelain` unchanged. Five `scripts/gen-*.mjs --check` → exit 0.
  - Mutations (`rev-chk46-mutate.py`, 10, re-run on this tree): 9 KILLED, 1 SURVIVED (M8 run continues past the implementation: equivalent, TS2393 → TSL-E001). `module.ts` restored.
  - Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0.
- Full `pnpm check` on a05b95d7 (load 40 → 18) → exit 1. baseline-only: **no**. Steps 70-90 all passed (71-census-freshness: "fresh, 47/986"). vitest: 4 failed / 12090 passed: the 3 known evaluate-decision KNOWN-FAILUREs plus
  `ratchet: UNEXPECTED FAILURE tests/vitest-projects.test.ts > vitest project classification > (d) a test file outside the list must not reach a child-process API (classify it as spawning)`:
  `"packages/front/test/overloaded-declaration.test.ts (reaches a child-process API via packages/front/test/overloaded-declaration.test.ts): add it to SPAWNING_TESTS in vitest.config.ts"`.
  Re-run alone (`npx vitest run tests/vitest-projects.test.ts`, load 18.33) → same failure: deterministic, caused by this task (the new test's `execFileSync` of the CLI). Neither the implementer's `npx vitest run packages/front packages/cli` nor the cheap gates cover `tests/`, and the previous full run aborted at step 71 before vitest.
- Findings (to do):
  - [ ] F4 (blocking): the new test spawns (`import { execFileSync } from "node:child_process"`, line 1/43) but is not classified as spawning. Fix it one of two ways, and say which in the handoff:
    (a) add `"packages/front/test/overloaded-declaration.test.ts"` to `SPAWNING_TESTS` in `vitest.config.ts` (keep its sort order). This is a §6.3 scope amendment (`touches += vitest.config.ts`). T-TRK-16, which held that file, is now done on main (552cbf5b), but the open tasks that touch `vitest.config.ts` (at least T-BLT-21 and T-TRK-29, both todo) need a V8 order: add the edges with a plan commit on main under the lock, as for F2, until `node scripts/check-plan.mjs` exits 0. Under §7 a diff that touches `vitest.config.*` needs the implementer's own full `pnpm check`.
    (b) or drive the verify-level case in process, with no child-process API reachable through relative imports. Do not hide a spawn from the detector (for example behind a package-alias import): that weakens the gate (§11.4).
  - [ ] F5: rebase onto the current main (1a3273af or later). It now includes T-TRK-16 (`scripts/tsl-census.mjs`, `vitest.config.ts`) and T-P2-42. After the rebase, re-run check-step 71 alone and `npx vitest run tests/vitest-projects.test.ts tests/tsl-census-readonly.test.ts packages/front/test/overloaded-declaration.test.ts`. If the census replay moved, regenerate `qadi.json` and explain the change.

### 2026-11-30T11:45Z · wf14-impl-T-CHK-46 · in-progress → review
- Findings of wf14-rev-T-CHK-46 (round 2):
  - [x] F4: option (a). `vitest.config.ts`: `"packages/front/test/overloaded-declaration.test.ts"` added to `SPAWNING_TESTS` (sorted, after `ownership-realm`, before `specs-wiring`); no other edit to the file. The verify-level case spawns the CLI on purpose (the deliverable is the three-line project through `verify`'s own report validation), so classifying it is the honest fix; nothing is hidden from the detector. §6.3 scope amendment: `touches += vitest.config.ts`, reason: rule (d) of `tests/vitest-projects.test.ts` requires a spawning test to be listed. V8: `node scripts/check-plan.mjs` on the branch named one overlap (`T-BLT-21 and T-CHK-46 both touch vitest.config.ts`); T-TRK-29 already depends on T-CHK-46 (721318be). Plan commit `a18ea798` on `main` under the lock: `plan(order): T-BLT-21 depends on T-CHK-46` (`--write`, both trackers by path, `--check-trackers` exit 0, lock released by trap). No in-flight task touches `vitest.config.ts` (T-CHK-47's touches do not include it; T-TRK-37 is done).
  - [x] F5: rebased onto `main` `a18ea798` (includes 1a3273af: T-TRK-16 and T-P2-42), no conflict. Check-step 71 alone (`wf14chk46fix-step71.mjs`, private scratch dir, imports the step and calls `run()`): `71-census-freshness` → 0, "qadi.json is fresh (47/986 extracted across 73 modules, qadi @ a3ac039a)" (load 14.23). The census replay did not move after T-TRK-16's `tsl-census.mjs` changes: `qadi.json` is not regenerated again. `npx vitest run tests/vitest-projects.test.ts tests/tsl-census-readonly.test.ts packages/front/test/overloaded-declaration.test.ts` → exit 0, 3 files, 21 passed (load 29.94).
- Cheap gates (rebased tree): `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0 ("front hygiene: ok"); `node scripts/check-plan.mjs` → 0 (549 tasks valid, 2 stale-tracker warnings, by design on a branch); the five `scripts/gen-*.mjs --check` → 0 each.
- Full `pnpm check` (implementer's own, required by §7 because the diff touches `vitest.config.ts`), worktree at 4146895c on `main` a18ea798, 11:26Z–11:43Z, load 24.75 → 14.51 → **exit 0**: `ratchet: 12111 tests, 0 unexpected failure(s), 3 known failure(s) still failing` (the 3 `evaluate-decision.differential` KNOWN-FAILUREs), `run-check: all steps passed`; `tests/vitest-projects.test.ts` 7 passed; `|spawning| packages/front/test/overloaded-declaration.test.ts` 10 passed; step 71 "fresh, 47/986". baseline-only: yes.
- `git diff --stat main...HEAD`: `module.ts`, `overloaded-declaration.test.ts`, `.reports/tsl/census/qadi.json`, `vitest.config.ts`, this task file: all inside `touches`; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` prints nothing. `.reports/tsl/verify/workspace/` (untracked, pre-existing in the worktree) left alone.
- Open: none.

### 2026-11-30T12:30Z · wf14-rev-T-CHK-46 · review → done (approved)
- Review §9 steps 1-4 (round 3; branch rebased onto `main` `bc9229c3`, T-P3-16 only, no conflict):
  - F4 verified: `vitest.config.ts` diff is the one `SPAWNING_TESTS` line; nothing hidden from the detector (the test imports `node:child_process` directly). Nit (not blocking, no gate checks it): the entry sits after `ownership-realm`, but byte order puts `overloaded-…` before `ownership-…`; the list on `main` is not strictly sorted either (`LC_ALL=C sort -c` reports a disorder there too). Scope amendment `touches += vitest.config.ts` accepted. V8 edge plan commit `a18ea798` (T-BLT-21 depends on T-CHK-46) present on main; `node scripts/check-plan.mjs` → exit 0 (549 valid, 2 stale-tracker warnings, by design on a branch).
  - F5 verified: step 71 alone (`rev3-step.mjs`, private scratch dir) → 0, "qadi.json is fresh (47/986 extracted across 73 modules, qadi @ a3ac039a)".
  - Tracker diff empty; `git diff --stat main...HEAD`: `qadi.json`, this task file, `module.ts`, `overloaded-declaration.test.ts`, `vitest.config.ts`: all inside touches.
  - Acceptance re-run: `npx vitest run packages/front/test/overloaded-declaration.test.ts tests/vitest-projects.test.ts tests/tsl-census-readonly.test.ts` → 3 files, 21 passed; the new test with main's `module.ts` → 8 failed, 2 passed. `node --experimental-strip-types scripts/tsl-census.mjs --translate` (qadi a3ac039a) → exit 0, 46/991 (TSL-C1 4.64 %), 73/73 Lean modules; `qadi-e2e.json` restored with `git checkout`; `../qadi` `git status --porcelain` unchanged. Five `scripts/gen-*.mjs --check` → exit 0 (51 goldens, 138 corpus files byte-identical, grids, tokens, loop examples).
  - Mutations (`rev3-mutate.py`, private scratch dir, files restored, `git status` clean): M1 set not skipped KILLED (7); M2 ambient set refused E230 KILLED (1); M3 method grouping off KILLED (1); M4 run continues past the implementation SURVIVED (equivalent: TS2393 → TSL-E001 before lowering, as in rounds 1-2); M5 refusal located at the last node KILLED (4); M6 top-level grouping off KILLED (7); M7 signature count includes the implementation KILLED (4); M8 `SPAWNING_TESTS` entry removed KILLED (`tests/vitest-projects.test.ts` 1 failed).
  - Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0.
- §9 step 5, R4: the task lists no D-11 regenerated artifact (`qadi.json` is not in the class); the generators' `--check` above are byte-identical, nothing to regenerate.
- Full `pnpm check` on `15afe971` (main `bc9229c3`), 11:48Z-12:06Z, load 10-20 → **exit 0**: `ratchet: 12112 tests, 0 unexpected failure(s), 3 known failure(s) still failing`, `run-check: all steps passed`; step 71 fresh 47/986; `|spawning| overloaded-declaration.test.ts` 10 passed; `tests/vitest-projects.test.ts` 7 passed.
- Main moved during that run (T-CHK-47 → `22232da6`: `packages/front/src/types.ts`, `lower-panic.test.ts`, `panic-survivors.test.ts`, fixtures), same package as this task, so per §9 the full gate was re-run (protocol over the one-full-check cap of the workflow prompt). Rebased onto `22232da6`, no conflict; first `npx vitest run lower-panic panic-survivors overloaded-declaration` → 310 passed (lower-panic sites are matched by text, not by this diff's shifted line numbers). Full `pnpm check` on `b45ba703`-tree, 12:09Z-12:25Z, load 7 → 5 → exit 1: `ratchet: 12189 tests, 1 unexpected failure(s), 3 known failure(s)`. The unexpected one: `tests/test-tree-purity.test.ts > the mutation demo's seam never writes a tracked tree (dynamic; T-TRK-08) > identical before, inside and after a call`: its snapshot of `fixtures/` caught a `fixtures/.ts-lean-specs-<host>-2017716-599-…/` scratch dir of `packages/front/src/specs.ts` written by another test file running concurrently (not this task's test, which writes only under `$TMPDIR`). Re-run alone (§11.10): `npx vitest run tests/test-tree-purity.test.ts` → 32 passed, load 4.91 7.91 11.55; no leftover dir under `fixtures/`. Step 71 fresh 47/986 again.
- baseline-only: no strictly (one cross-file race flake outside the known list, passed alone, recorded above per §11.10); otherwise only the 3 known `evaluate-decision.differential` KNOWN-FAILUREs. Approved.
