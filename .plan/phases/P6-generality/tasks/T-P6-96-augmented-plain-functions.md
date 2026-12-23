---
id: T-P6-96
title: "An overload that a module augmentation adds to a plain function is not judged: the call takes the overload's result type"
phase: P6
lane: front
status: review
owner: wf136-impl-T-P6-96
claimed_at: 2026-12-23T13:16Z
size: S
priority: critical-path
depends_on: [T-P6-93]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/augmented-functions.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/overload-implementations.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: CCR-EL-374
---

# T-P6-96 — overloads added to a plain function by another declaration

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by `wf134-impl-T-P6-93`, which met it while keeping its own refusals (it does not widen it).

## Goal
A function declaration with a body and no overload of its own, to which another declaration of the name adds a call signature (`declare module "./a.ts" { export function open(x: number): number }`), is refused `TSL-E230`, as the same case of an overload set is since T-P6-85.

## Why
Measured on `main` `6f33c716c`; TypeScript accepts the program:

```ts
// a.ts
export function open(x: number | string): number | string { return typeof x === "string" ? x.length : "lie" }
export function wide(x: number): number { return x }
// b.ts
import { open, wide } from "./a.ts"
declare module "./a.ts" { export function open(x: number): number; export function wide(x: number): 1 | 2 }
export function s(): number { return open(5) }
export function w(): 1 | 2 { return wide(7) }
```

All four functions are `extracted`. The call in `s` is typed `num` over a function whose TSIR result is the union: the Lean build fails there (loud, `Type mismatch`). `w` is typed by a claim nobody checks and raises no error (`wide(7)` is 7). `overloadGap` compares the count of call signatures, but only a set written in the file reaches it. With a default value, a pattern or an inferred result the function is refused already (`ownSignature`).

## Read first
- `packages/front/src/lower/module.ts` (`lowerOverloadSet`, `overloadGap`), `packages/front/src/lower/default-params.ts` (`ownSignature`)

## Instructions
1. Refuse the function when the checker lists more call signatures than the file writes; the message names the cause.
2. Say what a method merged from an interface (`class C { m… }` and `interface C { m… }`) does; its uses are refused today (`TSL-E230`).

## Acceptance criteria
- [x] `npx vitest run packages/front/test/augmented-functions.test.ts` → exit 0: the program above (`open`, `wide` refused, their callers with them), an augmentation that adds nothing to the function (extracted)
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/front` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Lowering such a set.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-23T13:48Z · wf136-impl-T-P6-96 · in-progress → review
- Did: `lowerFunctionDeclaration` (`packages/front/src/lower/module.ts`) refuses, `TSL-E230` at the declaration, a function whose own signature the checker lists beside another. It reads `ownSignature` (T-P6-93), which never lists the implementation of an overload set, so a set is still judged by `overloadGap` alone. The check comes before the generic branch: a generic function is refused once and has no instance in the program.
  - Instruction 2, a method merged from an interface of the class's name: in another module, the method's body is extracted at the signature it writes, and a call of it is refused `TSL-E213` (not `TSL-E230` as the task says; a call of a method of such a class is refused so without the interface too). In the class's own file the interface is the class's record, two call signatures refuse it, and the extraction throws: on `main` too, filed as T-P6-106.
  - spec: EL-COMP-008 revision 1.106 (`TSL-E230` row), CCR-EL-374.
- Acceptance:
  - `npx vitest run packages/front/test/augmented-functions.test.ts` → exit 0 (10 tests, inside the front run below): the program of the task; an augmentation that adds another name, a type and a namespace of the function's name (extracted); a declaration file, a re-exporting module, a default export, a script file, `declare global`, an equal signature, a generic function
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0
  - hand-applied mutants → 8 of 8 killed (Probes)
  - `npx vitest run packages/front` → exit 0, 206 files, 9660 passed
  - `pnpm check` → not run, deferred to §9 step 5
- Gates → exit 0 each: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-96`, `check-registries`, `check-links`, `check-ccr`, `--check` of `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` and `tsl-census --corpus generality`, `drt-mutation.mjs --check-fresh`, `npx vitest run tests/vitest-projects.test.ts tests/check-plan.test.ts`; check-steps 10, 53, 67, 70, 71-census-freshness, 71-tsir-determinism, 72, 73, 74, 75, 83, 84, 85, 86, 88
- Tree: 9a6e8e9c038ae686eb5067c423d77fca3f189f24 before this entry; base d97f8085f, `main` has moved by plan commits only
- Baseline-only: yes (no failure in the suites run; no full check was run)
- Probes (mutation → a killing test of `augmented-functions.test.ts`): guard removed → every refused row; inverted → the method row and the refused rows; always true → the method row, the generic row; generic functions skipped → the generic row; only exported functions → the script rows; default exports skipped → the default export row; name dropped from the message → the first test; `ownSignature` admits its own beside others → the refused rows
- Regenerated artifacts: unchanged
- Hubs: none held
- Flakes: none
- Deviations: 1. `touches` +`packages/front/test/overload-implementations.test.ts` (plan commit 9ad3438ca): its augmented async function was `TSL-E406`; the new rule now refuses it first, `TSL-E230`. 2. `SWEEP` of `lower-panic.test.ts`: the two reads of `ownSignature` are now reached by the target `panic`, no longer first by `panic-survivors`.
- Open: T-P6-106 (filed, T-P6-EXIT waits on it).
