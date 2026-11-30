---
id: T-CHK-46
title: "An overloaded function declaration yields one declaration row, not one per signature: verify no longer dies with a duplicate declaration id"
phase: CHK
lane: front
status: in-progress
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
- [ ] `ts-lean verify --project <three-line project>` exits with a verdict and one report row for `pick`; the test fails on `main` before the change.
- [ ] `node scripts/tsl-census.mjs --translate` completes on the current `../qadi` (or the handoff names the next blocker with its row).
- [ ] The five `scripts/gen-*.mjs --check` exit 0, or every changed golden is justified.
- [ ] `pnpm check` exits 0; `node scripts/check-plan.mjs` exits 0.

## Pitfalls
- A report validator that throws on a duplicate id is right; do not relax `claims.ts`.
- Overloads declared across `declare module` merging or in an ambient file are `TSL-E243` territory; do not widen.

## Out of scope
- Overloaded function types (T-CHK-30).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
