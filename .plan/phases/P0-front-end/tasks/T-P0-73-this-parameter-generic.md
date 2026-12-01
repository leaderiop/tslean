---
id: T-P0-73
title: "A generic declaration with a `this` parameter is refused (TSL-E122) at an inferred call: skip the `this` parameter when pairing formals with the resolved signature"
phase: P0
lane: front
status: done
owner: wf31-impl-T-P0-73
claimed_at: 2026-12-01T19:02:53Z
size: S
priority: normal
depends_on: [T-P0-71]
human_gate: null
touches:
  - "packages/front/src/mono.ts"
  - "packages/front/test/this-parameter-generic.test.ts"
  - "packages/front/test/fixtures/this-parameter-generic/**"
kpis: [TSL-M2]
adrs: []
evidence: []
ccr: null
---

# T-P0-73 — `this` parameters of generic declarations

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** wf23-impl-T-P0-71 (2026-12-01), probing the generic form while fixing the declaration form.

## Goal

`export function gen<T>(this: void, x: T): T { return x }` called as `gen(n)` (type argument inferred) is refused TSL-E122 ("the checker resolved no instantiation of this generic's signature for the call"), and its caller TSL-E217, while the same declaration without the `this` parameter, or the same call with an explicit `gen<number>(n)`, is extracted. Inferred calls of a generic with a `this` parameter are monomorphized like the others.

## Why

`resolveTuple` (`packages/front/src/mono.ts`) pairs the declaration's syntactic `parameters` (which include the `this` pseudo-parameter) with the arguments and with `instantiatedParameterTypes`, whose count check compares `view.parameters.length` against the resolved signature's parameters (which omit `this`). The count differs by one, so every inferred call returns `NO_INSTANTIATION`. `suppliedMentions` slices the same syntactic list by the argument count and is off by one in the same way. It is a loud refusal (sound), not a miscompile. T-P0-71 drops the `this` parameter at lowering (`lowerFunctionLikeBound`, `packages/front/src/lower/module.ts`), so an instance, once planned, already lowers without it.

## Read first
- `.plan/phases/P0-front-end/tasks/T-P0-71-this-parameter-declarations.md` (the declaration fix and its handoff probe)
- `packages/front/src/mono.ts` `resolveTuple`, `instantiatedParameterTypes`, `suppliedMentions`

## Instructions
1. A front test first: a generic declaration with a `this` parameter (`this: void` and a non-void type), called with an inferred type argument and with an explicit one; assert both callers and the instance are extracted and the instance's params omit `this`.
2. In `mono.ts`, filter a parameter named `this` (a reserved word: only the this-parameter) out of the syntactic parameter list wherever it is paired with arguments or with the resolved signature.
3. Show the emitted Lean of the instance and a caller elaborates and agrees with Node on a few rows (the T-P0-71 handoff has the probe shape).

## Acceptance criteria
- [x] an inferred call of a generic declaration with a `this` parameter is monomorphized; the instance's emitted Lean and the caller's elaborate and agree with Node on a few rows
- [x] a front test that fails before the change
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- non-generic declarations and methods (T-P0-71); function expressions (T-P0-66)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · wf23-impl-T-P0-71 · created
- Probe (T-P0-71 worktree, `extractProgram` on a one-file project): `gen2<T>(x: T)` + `gen2(n)` → `gen2__num` extracted; `gen3<T>(this: void, x: T)` + `gen3(n)` → `gen3` refused TSL-E122 (NO_INSTANTIATION), caller TSL-E217; `gen4<T>(this: void, x: T)` + `gen4<number>(n)` → `gen4__num` extracted. Pre-existing (same outcome before T-P0-71); outside T-P0-71's touches.

### 2026-12-01T19:40Z · wf31-impl-T-P0-73 · in-progress → review
- Did: `packages/front/src/mono.ts`: new `valueParameters` (the syntactic parameters without a parameter named `this`; a reserved word, so only the this-parameter), with `syntacticParameters`/`isThisParameter`. `resolveTuple`'s inference path pairs `valueParameters` with the call's arguments and passes its length to `instantiatedParameterTypes` (the resolved signature omits `this`, so the count now agrees). `suppliedMentions`: the arguments are matched against the value parameters, and the `this` parameter itself counts as supplied (a plain call always passes a `this`, which TypeScript infers from); a spread still reaches every syntactic parameter. No spec/ change, no CCR, no new diagnostic. New fixture `packages/front/test/fixtures/this-parameter-generic/{input.ts,tsconfig.json}` (tsc exit 0) and test `packages/front/test/this-parameter-generic.test.ts` (22 tests; unit project, in-process `extractCached`, no spawn, so no `SPAWNING_TESTS` change).
- Deviation (for the reviewer), beyond Instruction 2's literal "filter `this` out wherever it is paired": in `suppliedMentions` the `this` parameter is not filtered but kept as supplied. Filtering it there too would let `thisTypedDefault<T = string>(this: T, x: number)` called `thisTypedDefault(n)` take T's default (probe: `thisTypedDefault__str` extracted, while TypeScript infers T = void from the call's `this`). Before this task that call was refused (TSL-E122, NO_INSTANTIATION); it stays refused, now with the "occurs in the type of a parameter that receives an argument" reason. Same for a spread call (`thisTypedSpread(...p)`). The binding would be unobservable (the body cannot read `this`, TSL-E211), but a default standing in for TypeScript's inference is exactly what `suppliedMentions` exists to refuse, so the conservative reading is kept.
- Note: with the count fixed, `suppliedMentions` became reachable for `this` generics; its old off-by-one (slicing the syntactic list, `this` included) would have produced a wrong instance: `gapOptional<T, U = boolean>(this: void, x: T, y?: U)` called `gapOptional(n, undefined)` → `gapOptional__num_bool` extracted (TypeScript infers U = undefined) under the mutation "suppliedMentions keeps the syntactic slice". The fixture's `gapOptional`/`gapUnion` rows (and their no-`this` controls `ctlOptional`/`ctlUnion`) pin the refusal.
- Acceptance:
  - inferred call monomorphized; Lean elaborates and agrees with Node: `npx vitest run packages/front/test/this-parameter-generic.test.ts` → 22 passed (instances `genVoid__num`, `genVoid__str`, `genUnknown__num` (`this: unknown`), `genPair__num_str`, `genDefault__num_bool`, control `noThisGen__num`; instance params omit `this`; callers `callsInferred`, `callsExplicit` (both → `genVoid__num`), `callsInferredStr`, `callsUnknown`, `callsPair`, `callsNoThis` extracted with as many args as the instance's params; `callsDefault` lowered as its no-`this` control `callsNoThisDefault`; the only TSL-E122 left are gapOptional, gapUnion, ctlOptional, ctlUnion, thisTypedDefault, thisTypedSpread). Lean, CLI path (private scratch `.tmp/leanprobe` in the worktree): the fixture up to the gap rows → `ts-lean extract` 15/15 extracted → `ts-lean translate --namespace T73Probe` 15 translated (`def genVoid__num {ε : Type} (x : TsLean.JsNum)`, `genUnknown__num (x) (y)`, `genPair__num_str (a) (b)`, `genDefault__num_bool (x) (flag : Option Bool)`; callers call them with that arity) → one file (External + Shapes + Input + 60 `#guard … .run = some (.ok …)` rows: 5 inputs × genVoid__num/str, callsInferred, callsExplicit, callsInferredStr, genUnknown__num, callsUnknown, genPair__num_str, callsPair, callsDefault, callsNoThis, callsNoThisDefault; expected values computed by running the fixture in Node, `this` = undefined) → `lake env lean` exit 0. Control: the 50 numeric expectations shifted by one → exit 1, 50 "did not evaluate to `true`".
  - front test fails before the change: `packages/front/src/mono.ts` replaced by `main`'s → `Tests 18 failed | 4 passed (22)` (callers refused TSL-E122, `genVoid__str`/`genUnknown__num`/`genPair__num_str`/`genDefault__num_bool` absent; the 4 passing are refusal rows that also hold before).
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception (a)/(b): no scripts/, package.json, lockfile, lakefile, toolchain, schema.ts or vitest.config change).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0 (`591 tasks valid`, 1 warning: stale tracker on the branch, by design); `npx vitest run tests/vitest-projects.test.ts` → 7 passed.
- Pre-review gate (final tree): `npx vitest run packages/front` → exit 0, 107 files, 7340 passed. Check-steps one at a time (`node --input-type=module -e '…m.run()…' ./scripts/check-steps/<NN>.mjs`): 71-census-freshness 0 (fresh); 71-tsir-determinism 0; 72-tsir-goldens 0 (51 byte-identical); 73-assumptions 0 (0 undeclared); 74-corpus-lean 0 (138 byte-identical); 88-census-generality-fresh 0. 75/76 not run: 74 is byte-identical and no Lean library or proof changed. Load 28.9 → 24.7 (above the guard during the suite; no flake seen).
- Implementer mutations (`npx vitest run packages/front/test/this-parameter-generic.test.ts`, restored with `git checkout --` after each):
  - both sites back to the syntactic list → killed, 18 failed
  - `resolveTuple` back to the syntactic list → killed, 18 failed
  - `suppliedMentions` back to `parameters.slice(0, args.length)` (syntactic) → killed, 3 failed (gapOptional, gapUnion rows)
  - `suppliedMentions` without the `this` parameter as supplied → killed, 2 failed (thisTypedDefault/thisTypedSpread)
  - spread branch reaching only the value parameters → killed, 2 failed (thisTypedSpread)
  - `isThisParameter` inverted → killed, 20 failed
  - `isThisParameter` never true → killed, 18 failed
  - (earlier draft) filter kept only for the first parameter (`… || index > 0`) → survived; equivalent: TypeScript requires a `this` parameter to be the first (TS2680), so no reachable input has one elsewhere.
- `git diff --stat main...HEAD`: task file, `packages/front/src/mono.ts`, `packages/front/test/this-parameter-generic.test.ts`, `packages/front/test/fixtures/this-parameter-generic/{input.ts,tsconfig.json}`: all inside touches. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty.
- baseline-only: n/a (no implementer full run).
- Open: none. No fixtures/README.md row (the fixture is a package test fixture, as T-P0-71's).

### 2026-12-01T20:55Z · wf31-rev-T-P0-73 · review (approved (train))
- Review §9 step 1: diff (task file, `packages/front/src/mono.ts`, new test, new fixture) is inside touches; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deliverable matches the Goal/Instructions; out-of-scope paths untouched. No §7 exception (a)/(b) (no scripts/, package.json, lockfile, lakefile, toolchain, schema.ts, vitest.config change), so train, not solo. Deviations judged: (1) keeping `this` as supplied in `suppliedMentions` is the conservative reading and is sound: the unifier binds from the resolved signature's instantiated types (TypeScript's own inference), so only a type parameter reachable solely through `this` lacks a candidate, and it stays refused (reproduced: `thisTypedDefault`, `thisTypedSpread`, and a probe `onlyThis<T>(this: T, x: number)` without a default → TSL-E122 + caller TSL-E217); accepted. (2) gap rows pin the off-by-one the fix exposed; accepted. (3) the load guard covers only claims and full checks; accepted. (4) nothing from the nested `.lake` is committed (`git diff --stat` 5 files); accepted. Note (non-blocking): the fixture has no `fixtures/README.md` row; that file is outside touches and most package test fixtures (84 of 88 under `packages/front/test/fixtures`) carry none.
- Acceptance re-run (clean branch tree):
  - `npx vitest run packages/front/test/this-parameter-generic.test.ts` → 22 passed; with `main`'s `mono.ts` → 18 failed | 4 passed (fails before the change).
  - Lean (independent probe, `.tmp/revprobe`, my own fixture: the task fixture up to the gap rows plus `restGen<T>(this: void, ...xs: T[])`, `optGen<T>(this: void, x: T, y?: number)`, `bothGen<T>(this: void | T, x: T)`, `litGen<T>(this: void, x: T)` with `"a"`): `pnpm ts-lean extract` → 23/23 extracted; `pnpm ts-lean translate --namespace R73` → 23 translated (`bothGen__num (x)`, `restGen__num (xs)`, `optGen__num (x) (y)`: no `this`); 32 `#guard … .run = some (.ok …)` rows (callsInferred, callsExplicit, callsUnknown, callsPair, callsDefault, callsBoth, callsOpt, callsRest × inputs 0, 5, -2, 9; expectations checked against Node) → `lake env lean` exit 0; control with expectations shifted by one → 32 "did not evaluate to `true`".
  - `pnpm check` exits 0: left to the merge train (§9.1).
- Reviewer mutations (independent of the implementer's list; `npx vitest run packages/front/test/this-parameter-generic.test.ts`, restored after each): `suppliedMentions` counts one value parameter too many (`slice(0, args.length + 1)`) → killed, 4 failed; `valueParameters` drops the first parameter unconditionally (`slice(1)`) → killed, 6 failed; non-spread `supplied` keeps only the `this` parameter → killed, 3 failed; spread supplies nothing → killed, 2 failed; count passed to `instantiatedParameterTypes` off by one (`parameters.length - 1`) → killed, 20 failed. Survivors: none.
- Rebased onto main cf4997ac (plan-only commit). R4: the task lists no regenerated artifact; 72 and 74 byte-identical below.
- Pre-merge gate on the rebased tree: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0 (591 tasks valid, 1 warning: stale tracker on the branch, by design); `npx vitest run tests/vitest-projects.test.ts` → 7 passed; `npx vitest run packages/front` → exit 0, 107 files, 7340 passed; check-steps one module at a time: 71-census-freshness 0 (fresh), 71-tsir-determinism 0, 72-tsir-goldens 0 (51 byte-identical), 73-assumptions 0 (0 undeclared), 74-corpus-lean 0 (138 byte-identical), 88-census-generality-fresh 0. Load 28–33 (no flake seen).
- baseline-only: n/a (no full run; the train runs it).
- Verdict: approved (train)
train: ready

### 2026-12-01T21:50Z · wf31-train-2 · review → done
- full gate: train wf31-train-2, `pnpm check` on the top of the stack (cfcf7752, main 270d77ed + T-P0-73 rebased; detached worktree `../tsl-train-wf31-2`) → exit 1, baseline-only: yes. Vitest 12933 tests: 3 KNOWN-FAILURE `evaluate-decision.differential` (baseline) + 1 load flake `packages/drt/test/tsrunner.test.ts > … > a chain of two timers (20 ms each) is one wait, observed (per-module)` (expected ['chained'], got [] under load 45.25/47.73/46.82 during the run); re-run alone (`npx vitest run packages/drt/test/tsrunner.test.ts -t "a chain of two timers"`) → 2 passed, load 23.07 (§11 rule 10; packages/drt is not touched by this task). The other 92 steps all `ok` (49-lean-grids … 90-report-claims, incl. 72, 74, 75, 76, 88).
- R4: the task lists no regenerated artifact; none run.
- Main did not move during the gate (270d77ed before and after).
- Ticks the "`pnpm check` exits 0" acceptance line. Status done.
