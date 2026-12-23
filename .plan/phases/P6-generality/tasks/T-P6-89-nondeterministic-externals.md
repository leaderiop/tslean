---
id: T-P6-89
title: "No call of a nondeterministic external is modelled as a constant: `Math.random()`, `performance.now()`"
phase: P6
lane: front
status: in-progress
owner: wf132-impl-T-P6-89
claimed_at: 2026-12-22T23:26Z
size: M
priority: critical-path
depends_on: [T-P6-60, T-P6-85]
human_gate: null
touches:
  - "packages/tsir/src/builtins/catalogue.ts"
  - "packages/tsir/test/external-determinism.test.ts"
  - "packages/front/src/external-reads.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/nondeterministic-externals.test.ts"
  - "packages/front/test/fixtures/nondeterministic-externals/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - "fixtures/README.md"
  - "spec/components/013-tsl-report.md"
  - "packages/front/src/registry/index.ts"
  - "packages/front/test/external-and-callback-mutation.test.ts"
  - "packages/front/test/externals-params.test.ts"
  - "packages/front/test/class-member-kinds.test.ts"
  - "packages/front/test/call-flows.test.ts"
  - "packages/front/test/substitution-base.test.ts"
  - "packages/front/test/throws.test.ts"
  - "packages/front/test/effects-trust.test.ts"
  - "packages/translate/test/constant-calls-function.test.ts"
  - "packages/translate/test/fixtures/constant-calls-function/library-impure/input.ts"
  - "packages/front/test/fixtures/external-and-callback-mutation/input.ts"
  - "packages/cli/test/smt-differential.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/thrown-type-long-chain.test.ts"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: CCR-EL-367
---

# T-P6-89 — nondeterministic externals

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by the orchestrator, from the open points of T-P6-60's review, measured on `main` `a373a39c8` with `pnpm -s ts-lean extract --project fixtures/generality/tempo@e80e7f2/tsconfig.ts-lean.json --json` (220 declarations, 16 extracted, 113 refused).

## Goal
Two calls of a function whose result JavaScript does not fix by its arguments are never equal in the model by construction. Each such call is a fresh value, or the function is refused with a located diagnostic.

## Why
An opaque external is one Lean constant applied to its arguments, so two calls with the same arguments are provably equal. Measured on `main` `a373a39c8` with a scratch project: `performance.now() - performance.now()` and `Math.random() - Math.random()` are both `extracted` with no diagnostic. By the emission rule both are provably 0 (T-P6-60's review states it for `performance.now()`), and in Node both can be non-zero. This is the case H-18 (a) decided for `new Date()` and `Date.now()`.

## Read first
- [D-17](../../../../.tasks/decisions/D-17-date-realm-assumptions.md) (H-18 (a)), T-P6-60 (`packages/tsir/src/clock.ts`, `packages/front/src/effects.ts` `clockRefusals`), how externals are emitted (`packages/translate/src`) and which assumption the report names for them (spec 013)

## Instructions
1. Prove the wrong equality in Lean first, for both, and record what `ts-lean verify` reports (level, reliances): if an existing assumption already covers it, say whether its text really tells a reader that `f() - f() = 0` is assumed.
2. The general case is any external: `declare function next(): number`, a method of a library object, `crypto.randomUUID()`. List the classes and decide each: known nondeterministic, unknown, known pure. For an unknown one the model must not silently choose "pure"; if refusing it would refuse most of the corpus, keep it with a located reliance that says so, and record the measured count.
3. Prefer refusing over a new modelled effect in this task; a fresh-read model for randomness can be a later task.
4. The `touches` list is a first guess (`external-reads.ts` is a new file): list the exact files in the claim commit.


## Acceptance criteria
- [ ] `npx vitest run packages/front/test/nondeterministic-externals.test.ts` → exit 0: both measured functions no longer allow the equality; one row per class of instruction 2
- [ ] A probe theorem `elapsed = 0` over an extracted program does not compile, or the function is refused
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the committed (regenerated when changed) census; the handoff lists tempo's outcomes before and after for the D-13 §6 core and names the next refusal of each
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/front` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- A model of randomness or of a monotonic clock.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
