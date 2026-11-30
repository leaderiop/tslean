---
id: T-CHK-46
title: "An overloaded function declaration yields one declaration row, not one per signature: verify no longer dies with a duplicate declaration id"
phase: CHK
lane: front
status: review
owner: wf14-impl-T-CHK-46
claimed_at: 2026-11-30T09:42:46Z
size: M
priority: normal
depends_on: [T-CHK-30, T-CHK-37, T-CHK-39, T-CHK-45, T-P5-05]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/overloaded-declaration.test.ts"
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
- [ ] `pnpm check` exits 0; `node scripts/check-plan.mjs` exits 0.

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
