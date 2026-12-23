---
id: T-P6-91
title: "What a theorem over a function-typed parameter or a port operation says of a JavaScript function that answers two equal calls differently: `f() - f()`"
phase: P6
lane: front
status: in-progress
owner: wf135-impl-T-P6-91
claimed_at: 2026-12-23T06:15Z
size: M
priority: critical-path
depends_on: [T-P6-89]
human_gate: null
touches:
  - "packages/front/src/extract.ts"
  - "packages/front/test/function-parameter-determinism.test.ts"
  - "packages/front/test/fixtures/function-parameter-determinism/**"
  - "spec/components/013-tsl-report.md"
  - "spec/README.md"
  - "packages/front/src/external-reads.ts"
  - "spec/components/009-drt-encoding.md"
  - "fixtures/README.md"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/verify/report.json"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/function-input-register.test.ts"
  - "packages/drt/src/run.ts"
  - "packages/front/test/port-operation-contract.test.ts"
  - "packages/front/src/adapters/effect.ts"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: CCR-EL-371
---

# T-P6-91 — function-typed inputs that are not functions of their arguments

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by wf132-impl-T-P6-89, from T-P6-89's Instruction 2 (a method of a value the program is handed).

## Goal
The report of a declaration that calls a function it is given (a function-typed parameter, a field or a collection element of one, a port operation) says that the function is assumed to answer equal calls equally, or the declaration is refused where two such calls could be compared.

## Why
T-P6-89 refuses a call of an external whose result its operands do not fix. A function the program is handed is no external: `viaFn = (f: () => number): number => f() - f()` is extracted with no diagnostic and no located assumption (measured on T-P6-89's branch). In Lean `f` is a function, so any value `f () - f ()` returns is 0 or NaN for every `f`; in Node `viaFn(Math.random)` is not. A verified caller cannot pass such a function (its body is judged, and a clock reader used as a value is refused, `TSL-E214`), so the gap is a call from code outside the program, and a Layer's handler for a port operation. EL-COMP-013 §3 states the limit in prose since T-P6-89; no register entry does.

Measured on the committed corpora with a TSIR walk: no function of the corpus (191 functions), std-semver, tempo or zod has a function-typed parameter or calls a local function value; 4 corpus functions call a port operation.

## Read first
- [D-17](../../../../.tasks/decisions/D-17-date-realm-assumptions.md) (H-18 (a)), T-P6-89, EL-COMP-007 §9 (*A port operation*, the ASSUMED contract), EL-COMP-013 §4 (the register), `packages/front/src/ownership/external.ts` (known function values)

## Instructions
1. Prove the equality in Lean for `viaFn` and for a port operation called twice, and record what `ts-lean verify` lists for each.
2. Decide between a located reliance (a register entry at each call of a function value of unknown body, as realm.6 to realm.8 have) and a refusal of two such calls in one run; prefer the reliance, the outcome of a single call is unaffected. A new kind of register entry changes the claim vocabulary: use an existing kind if its text can say it.
3. The generators of the DRT pass deterministic functions: say so where the DRT states what it does not cover.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/function-parameter-determinism.test.ts` → exit 0: a parameter, a field, a port operation, a known function value (no entry)
- [ ] `ts-lean verify` lists the reliance for a theorem about `viaFn`
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/front` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- A model of a stateful function.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
