---
id: T-P6-102
title: "A contained checker panic while a record class is collected throws the extraction, or drops the class without a refusal"
phase: P6
lane: front
status: done
owner: wf136-impl-T-P6-102
claimed_at: 2026-12-23T18:53Z
size: S
priority: normal
depends_on: [T-P6-90, T-P6-93, T-P6-94]
human_gate: null
touches:
  - "packages/front/src/types/collect.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/fixtures/panic-classes/**"
  - "fixtures/README.md"
kpis: [TSL-C1]
adrs: [ADR-EL-003]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-102 — a checker panic while a class is collected

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by wf135-impl-T-P6-94.

## Goal
A contained checker panic (`CheckerPanicError`) met while a record class is collected refuses that class and what uses it, located. The extraction never throws, and no class leaves the output without a refusal.

## Why
The panic sweep (`packages/front/test/lower-panic.test.ts`, T-CHK-04) has no class in a target where the type collection's reads are swept. Measured with `main`'s `lower/expr.ts` by appending one class to `packages/front/test/fixtures/panic/input.ts`, then running the test:

- A class with a field and a constructor (`readonly n: number; constructor(n: number) { this.n = n }`): the `panic: typeOfSymbol` (site `collect.ts:401`) and `panic: sourceFileOf` (site `context.ts:492`) cases report `the extraction threw (ts-lean internal error: record slot n not found in {"k":"ref",…})`. The constructor function survives the loss of the class's record.
- A class with one method and no field (`one(): number { return 1 }`): `panic: symbolAt` (`collect.ts:154`), `panic: typeAt` (`collect.ts:157`), `panic: properties` (`collect.ts:385`) and `panic: sourceFileOf` (`context.ts:492`) report `fragment dropped without a refusal`.

Neither accepts a wrong program. The first loses the whole project's output to one panic, the second hides that a class was lost.

## Read first
- `packages/front/src/types/collect.ts` (the two passes and their containment), `noteDeclSite` in `packages/front/src/types/context.ts`, `lowerClass` in `packages/front/src/lower/module.ts`, the header of `packages/front/test/lower-panic.test.ts`

## Instructions
1. Add a sweep target `panic-classes`, before `panic` in the list so that the collection's reads are picked there, holding both classes above and a caller of each. Record the failures red.
2. A class whose collection a panic interrupted is refused, and so are its constructor and its methods (`TSL-E217` for their callers).
3. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/lower-panic.test.ts` → exit 0 with the new target, red before the fix
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/front` → exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Panics outside the collection of classes.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-23T20:36Z · wf136-impl-T-P6-102 · in-progress → review
- Did:
  - `lowerClass` (`lower/module.ts`) refuses whole, `TSL-E241`, a class the type collection set aside after a contained panic; its constructor and members leave the program with it.
  - `closeOverRefusedDependencies` also follows types: a function, constant or type that mentions a type with an outcome row and no declaration in any module is refused `TSL-E217`, to the fixpoint. Without it an importing module kept `extracted` functions over the missing record; the sweep does not see that, the new test does.
  - `collect.ts`: a panic on the interface half of a class merged with an interface admitted the class as the record of its own fields only, and its users stayed `extracted` (a wrong type accepted). The class is now refused with the interface.
  - Tests: sweep target `panic-classes`, first in the list. It is `additive`: it does not mark its lines as swept, so the later targets keep every panic position they had. Three tests state the exact outcomes and that no reference to an undeclared type is left.
- Red before the fix: with the target added and `src` unchanged, 6 sweep tests failed (`symbolAt`, `typeAt`, `properties`, `typeOfSymbol`, `nodeText`, `sourceFileOf`), each `the extraction threw (… record slot n not found …)`.
- Acceptance:
  - `npx vitest run packages/front/test/lower-panic.test.ts` → exit 0 (also after the rebase onto `main`)
  - `npx vitest run packages/front` → exit 0, 9742 passed (load 5.36 at the end), before the rebase; the rebase brought no change under `packages/`
  - `pnpm check` exits 0: deferred to §9 step 5
- Cheap and pre-review gates, all exit 0: `pnpm typecheck:packages`; `node scripts/check-front-hygiene.mjs`; `node scripts/check-plan.mjs`; `node scripts/check-plan.mjs --touches-diff T-P6-102`; `--check` of `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples`; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` for `71-census-freshness`, `71-tsir-determinism`, `72-tsir-goldens`, `73-assumptions`.
- Mutations (hand-applied; run on `lower-panic.test.ts` with `PANIC_FIXTURES=panic-classes PANIC_STATIC=0`, and `unknown-passthrough-params.test.ts`): 20 of 21 killed. [each read] is "each read of the collection, faulted once", [half] is "either half of a class merged with an interface".
  - set-aside guard removed → [each read]; guard on any code → `Slot.constructor is refused TSL-E101`; guard on any span → [each read]
  - `lost` empty, functions / constants / types not checked, not transitive, `typeOnly` row kept, refused row overwritten, anonymous type reported, already refused type reported, `decl` ignored, `record` ignored → [each read]
  - `lost` keeps declared types → `Batch is a type-only declaration`; any string key → `batchOf is extracted`
  - dangling type kept, module of types only skipped → the closure does not end: killed by the 150 s limit (rc 124), not by an assertion
  - set-aside interface forgotten → [half]; every interface taken as set aside → [each read]
  - survivor: the `InterfaceDeclaration` filter of `asideInterfaces`. Equivalent on input that type-checks: an alias, an enum or a second class of the class's name is a duplicate identifier.
- Behaviour change without a panic: a member that mentions a class record refused for an ordinary cause is now `TSL-E217` where it stayed `extracted` over an undeclared type. Goldens and the census are unchanged. This overlaps T-P6-106, whose implementer should re-measure first.
- Deviations: `types/context.ts` was dropped from `touches` in the claim commit (Instruction 3): T-P6-103 holds it, and the fix does not need it. v0 never lowers a call of an instance method (`TSL-E213` with no panic), so the callers in the fixture are of constructors, an accessor and a static method. A same-module `new` of the class is refused `TSL-E205`, not `TSL-E217`: its type no longer maps. An intermediate full front run failed 2 tests (`RefusedClass`, `Slot.constructor`): the first guard was too wide, and it was narrowed.
- Filed: T-P6-120 (with no panic, the constructor of a class merged with an interface builds a record without the interface's fields); T-P6-EXIT waits on it.
- Hubs: none held. baseline-only: not applicable (no full check run).
- Next: review.

### 2026-12-23T21:12Z · wf136-rev-T-P6-102 · review: approved (train)
- Base: `main` bf8a5eb7a, already the branch's merge base, so no rebase was needed. R4: the task lists no regenerated artifact.
- Diff: inside `touches` on `main` (`check-plan --touches-diff` → exit 0), no tracker edit. The dropped `types/context.ts` and the `TSL-E205` of a same-module `new` are accepted: both refuse, located.
- Acceptance:
  - `npx vitest run packages/front/test/lower-panic.test.ts` → exit 0, 397 passed. Red without the guard: mutation M2 below, 8 failed.
  - `npx vitest run packages/front` → exit 0, 208 files, 9742 passed (load 8.85 at the start)
  - `pnpm check`: deferred to the merge train (§9.1)
- Gates, all exit 0: `pnpm typecheck:packages`; `check-front-hygiene`; `check-plan`; `--check` of `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples`; steps `71-census-freshness`, `71-tsir-determinism`, `72-tsir-goldens`, `73-assumptions`; train-bounce guards and the whole `packages/tsir` suite, 44 files, 2174 passed (`adapter-effect` ran in the `packages/front` suite).
- Mutations (`PANIC_FIXTURES=panic-classes PANIC_STATIC=0`, own list): 14 of 15 killed. Killed: M1 guard ignores the span; M2 guard removed; M3 `record` ignored; M4 `decl` ignored; M5 functions unchecked; M6 constants unchecked; M7 `lost` not extended; M8 `typeOnly` row kept; M9 declared types stay `lost`; M10 set-aside interface falls through; M11 no diagnostic for it; M12 no interface set aside; M13 only parameters checked; M15 no row for the class.
  - Survivor M14: the set-aside interface matched by name in any file. Not blocking: it can only refuse more (`TSL-E241`), and only under a panic. T-P6-106 or T-P6-120, which edit this area, can add a same-named class in a second file.
- Probes without a panic, `lower/module.ts` of the branch against `main`'s: 34 declarations (classes, error class, enums, aliases, generics, unions, importers) have the same outcomes. A field-less class merged with a refused interface changes: its constructor and method go from `extracted` over an undeclared type to `TSL-E217`, and no dangling reference is left. The change is sound and matches the T-P6-106 goal for that shape.
- baseline-only: not applicable (no full check run).

train: ready

### 2026-12-23T22:03Z · wf136-train-5 · review → done (merge train §9.1)
- full gate: train wf136-train-5, `TSL_CHECK_PROFILE=ci pnpm check` → exit 0 on the stack top 6c6746765 (base bf8a5eb7a; the only task carried), started at load 14.67: 18197 tests, 0 unexpected failures, 3 known (`evaluate-decision.differential`), "all steps passed".
- Main moved during the gate by one plan-only commit (c45549718, one line of T-P6-115's task file): rebased without conflict; the tree differs from the gated one by that line only. Re-run on the rebased tree, exit 0 each: `pnpm typecheck:packages`; `node scripts/check-plan.mjs`; `npx vitest run tests/check-plan.test.ts` (235 passed); `--check` of `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples`, `gen-lean-grids`.
- R4: no regenerated artifact listed, none changed. Flakes: none. baseline-only: yes.
