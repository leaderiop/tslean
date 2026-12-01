---
id: T-P0-71
title: "A function declaration's (and a method's) `this` parameter is lowered as a real parameter: drop it, as T-P0-66 does for function expressions"
phase: P0
lane: front
status: done
owner: wf23-impl-T-P0-71
claimed_at: 2026-12-01T13:56:39Z
size: S
priority: normal
depends_on: [T-P0-66]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/this-parameter-declaration.test.ts"
  - "packages/front/test/fixtures/this-parameter-declaration/**"
kpis: [TSL-M2]
adrs: []
evidence: []
ccr: null
---

# T-P0-71 — `this` parameters of function declarations and methods

> **Status:** `done` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** wf17-impl-T-P0-66 (2026-12-01), probing the declaration form while fixing the lambda form.

## Goal

`export function declThis(this: void, x: number): number { return x + 1 }` is extracted (status `extracted`) with TSIR params `["this", "x"]`, while every call site (`declThis(n)`) passes one argument and the checker's signature excludes the `this` pseudo-parameter. A `this` parameter is a type annotation only (JS never passes it). Drop it from the lowered params, as T-P0-66 did for function expressions in `lowerLambda` (`packages/front/src/lower/expr.ts`), and keep a body that reads `this` refused (TSL-E211).

## Read first
- `.plan/phases/P0-front-end/tasks/T-P0-66-this-parameter-lowering.md` (the lambda fix, its test and its Lean probe)
- `packages/front/src/lower/module.ts` (where a declaration's and a method's params are lowered)

## Instructions
1. A front test first: a declaration and a class method with a `this` parameter; assert the lowered params omit `this`, a caller stays extracted, and a body that reads `this` is refused (TSL-E211, located).
2. Drop a parameter named `this` (a reserved word: only the this-parameter) where declaration and method params are lowered.
3. Show the emitted Lean of the declaration and a caller elaborates and agrees with Node on a few rows (the T-P0-66 handoff has the probe shape).

## Acceptance criteria
- [x] a declaration (and a method, if methods lower params on the same path) with a `this` parameter lowers without it; its emitted Lean and a caller's elaborate and agree with Node on a few rows
- [x] a front test that fails before the change
- [x] `pnpm check` exits 0 (reviewer, §9 step 5)

## Out of scope
- function expressions (T-P0-66)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · wf17-impl-T-P0-66 · created
- Probe (T-P0-66 worktree, `extractProgram` on a one-file project): `declThis` → `extracted`, params `["this","x"]`; `callsIt` (calls `declThis(n)`) → `extracted`. Pre-existing; outside T-P0-66's touches.

### 2026-12-01T14:06Z · wf23-impl-T-P0-71 · in-progress → review
- Did: `lowerFunctionLikeBound` (`packages/front/src/lower/module.ts`) skips a parameter named `this` (a reserved word: only the this-parameter can have that name), as T-P0-66 does in `lowerLambda`. It is the single path for function declarations, `const` function initialisers, monomorphized instances, class methods (which keep their receiver `self`) and service accessors. A body that reads `this` is still refused at the read by the existing `ThisKeyword` arm (TSL-E211). No new code, no spec/ change, no CCR. New fixture `packages/front/test/fixtures/this-parameter-declaration/{input.ts,tsconfig.json}` (tsc exit 0) and test `packages/front/test/this-parameter-declaration.test.ts` (11 tests; unit project, in-process `extractCached`, no spawn, so no `SPAWNING_TESTS` change: `npx vitest run tests/vitest-projects.test.ts` → 7 passed).
- Deviations / scope (for the reviewer):
  1. Methods: they lower params on the same path, so `Box.scaled(this: Box, k)` and `Box.shifted(this: unknown, k)` are covered (params `[self, k]`). A method body that READS `this` and a caller of a method (`b.scaled(k)`) are refused before and after this change for reasons unrelated to the `this` parameter (TSL-E211 "`this` outside a method" for `readsSelf(k) { return this.v * k }` with no `this` parameter at all; TSL-E213 for `b.plain(k)`; classes carry TSL-E107), so the fixture's methods do not read `this` and no method caller is asserted. Their Lean is not emitted (classes are outside the v0 translator), so the Lean probe covers the declarations only.
  2. Generic declarations: `gen<T>(this: void, x: T)` called as `gen(n)` is refused TSL-E122 before and after this change (`mono.ts` `resolveTuple`/`instantiatedParameterTypes` compare the syntactic parameter count, which includes `this`, with the resolved signature's; an explicit `gen<number>(n)` is extracted). The fix belongs in `packages/front/src/mono.ts`, outside touches; filed as T-P0-73 (plan commit 0b81547e on main, `depends_on: [T-P0-71]`), not done here. A loud refusal, not a miscompile.
- Acceptance:
  - declaration lowers without `this`; Lean agrees with Node: `npx vitest run packages/front/test/this-parameter-declaration.test.ts` → 11 passed (declThis `[x]`, declUnknown `[x, y]`, onlyThis `[]`, Box.scaled/Box.shifted `[self, k]`, noThis `[x, y]` control; callers callsIt/callsUnknown/callsOnlyThis extracted and each call's argument count equals the callee's lowered params; declReadsThis refused TSL-E211 at line 28). Lean: throwaway probe (private scratch `.tmp/lean-probe.ts` in the worktree, the T-P0-66 shape: `extractTypeValid` on a copy of the fixture without `declReadsThis` → `translate([module])` + header + `#guard` rows whose expected values come from running the fixture in Node with `this` = `undefined` → `processToolchain(resolveLake()).elaborate`). Emitted `def declThis {ε : Type} (x : TsLean.JsNum)`, `def onlyThis {ε : Type} : TsLean.JsResult ε TsLean.JsNum`, `def declUnknown {ε : Type} (x …) (y …)`, callers `callsIt`, `callsUnknown`, `callsOnlyThis`; `rows 31 elaborate exit 0` (5 inputs × declThis/callsIt/declUnknown/callsUnknown/callsOnlyThis/noThis + onlyThis). Control: 7 expectations shifted by one → `rows 31 elaborate exit 1` (rejected). Pre-fix tree (guard commented out): `def declThis {ε : Type} (this : Unit) (x …)`, `def onlyThis {ε : Type} (this : Unit)`, declUnknown/callsUnknown refused (TSL-E101, the `unknown` `this` type), rows fail with `Application type mismatch` (exit 1).
  - front test fails before the change: guard removed → `Tests 7 failed | 4 passed` (`expected [ 'this', 'x' ] to deeply equal [ 'x' ]`, `[ 'self', 'this', 'k' ]` for Box.scaled, declUnknown/callsUnknown/Box.shifted `refused`).
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception (a)/(b): no scripts/, package.json, lockfile, lakefile, toolchain, schema.ts or vitest.config change).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`, exit 0; `node scripts/check-plan.mjs` → exit 0 (`585 tasks valid`, 1 warning: stale tracker on the branch, by design); `npx vitest run tests/vitest-projects.test.ts` → 7 passed.
- Pre-review gate: `npx vitest run packages/front` → exit 0, 104 files, 7308 tests passed (load 4.8 → 6.3). Check-steps, one module at a time (`node --input-type=module -e '…m.run()…' ./scripts/check-steps/<NN>.mjs`): 71-census-freshness exit 0 (fresh); 71-tsir-determinism exit 0; 72-tsir-goldens exit 0 (51 byte-identical); 73-assumptions exit 0 (0 undeclared); 74-corpus-lean exit 0 (138 byte-identical); 88-census-generality-fresh exit 0. 75/76 not run: 74 shows the translator output is byte-identical and no Lean library or proof changed.
- Implementer mutations (`npx vitest run packages/front/test/this-parameter-declaration.test.ts`, source restored with `git checkout --` after each):
  - guard removed → killed, 7 failed
  - guard inverted (`!== "this"`) → killed, 10 failed
  - void-only guard (`=== "this" && type.kind === VoidKeyword`) → killed, 5 failed (declUnknown, Box.scaled, Box.shifted, callsUnknown, arity)
  - declarations only (`&& self === undefined`) → killed, 2 failed (Box.scaled, Box.shifted)
  - methods only (`&& self !== undefined`) → killed, 5 failed
  - over-drop (`|| parameterName === "y"`) → killed, 4 failed (declUnknown, noThis, callsUnknown, arity)
  - No survivors. Load 5.5.
- `git diff --stat main...HEAD`: task file, `packages/front/src/lower/module.ts`, `packages/front/test/this-parameter-declaration.test.ts`, `packages/front/test/fixtures/this-parameter-declaration/{input.ts,tsconfig.json}`: all inside touches. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty.
- baseline-only: n/a (no implementer full run).
- Filed: T-P0-73 (0b81547e), generic declarations with a `this` parameter (mono.ts).
- Open: none.

### 2026-12-01T15:30Z · wf23-rev-T-P0-71 · review (approved (train))
- §9.1: diff = `packages/front/src/lower/module.ts` (one guard in `lowerFunctionLikeBound`), new test + fixture, task file; all inside touches. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. No spec/, no vitest.config, no §7 exception (a)/(b); no regenerated artifact listed. Other positional consumers checked: spec wrappers (`specs.ts`) are built from the TSIR `fn.params`, so they follow the drop; `externalParameters` already reads the checker signature (no `this`); `mono.ts` is T-P0-73.
- Deviations, reproduced (independent probe `.tmp/rev-probe2`, `ts-lean extract`): (1) a class method reading `this` → TSL-E211 with or without a `this` parameter, the class TSL-E107: accepted, methods' params are asserted only; (2) `gen<T>(this: void, x: T)` called `gen(n)` → TSL-E122 ("no resolvable type-argument tuple"), `gen<number>(n)` extracted: a loud refusal, filed as T-P0-73 (on main, 0b81547e): accepted.
- §9.2 acceptance: `npx vitest run packages/front/test/this-parameter-declaration.test.ts` → 11 passed. Lean (own probe, CLI path, not the implementer's script): `ts-lean extract` of a copy of the fixture without `declReadsThis`/`Box`, plus `constThis = function (this: void, a, b)` and its caller → 9/9 extracted; `ts-lean translate --namespace RevProbe` → `def declThis {ε} (x : JsNum)`, `def onlyThis {ε} : JsResult ε JsNum`, `declUnknown (x) (y)`; 36 `#guard` rows (5 inputs × declThis/callsIt/declUnknown/callsUnknown/callsOnlyThis/constThis/callsConst + onlyThis), expectations from running the fixture in Node → `lake env lean` exit 0. Control: 3 expectations changed to 999 → `did not evaluate to true`, exit 1. Pre-fix tree (guard removed): declThis extracted with `this`, declUnknown/callsUnknown refused TSL-E101/TSL-E217.
- §9.3 reviewer mutations (independent of the implementer's list):
  - guard removed → killed, 7 failed
  - guard only when the function has >1 parameter → killed, 2 failed (onlyThis, arity)
  - drop also `bindLocal`s the `this` name → survived; equivalent: a `this` read is a `ThisKeyword`, never an identifier lookup, so the extra binding is never read (it only shifts local-id numbering)
  - test: params assertion removed (guard removed) → still killed, 4 failed (status/arity tests)
  - test: arity loop emptied (guard removed) → still killed, 7 failed
  - fixture: `declReadsThis` moved one line → killed (the TSL-E211 location assertion)
- §9.4 cheap gates (rebased tree): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0, 586 tasks valid (stale-tracker warning, by design on a branch); `npx vitest run tests/vitest-projects.test.ts` → 7 passed.
- §9.5 rebased onto main 0b81547e (clean). R4: no regenerated artifact listed, nothing to regenerate. Pre-merge gate: `npx vitest run packages/front` → exit 0, 104 files, 7308 passed; check-steps one at a time: 71-census-freshness 0, 71-tsir-determinism 0, 72-tsir-goldens 0 (51 byte-identical), 73-assumptions 0, 74-corpus-lean 0 (138 byte-identical), 88-census-generality-fresh 0. Load 4.9–5.3.
- Full gate: deferred to the merge train (§9.1); "`pnpm check` exits 0" stays unticked until the train's line.
- Verdict: approved (train).
train: ready

### 2026-12-01T16:30Z · wf23-train-7 · review → done
- Merge train wf23-train-7 (§9.1), carrying T-P0-71 alone. Boarded at 7ed9ac47; stacked by cherry-pick onto main 0d44c6b4 in detached worktree `../tsl-train-wf23-7` (clean, stack top fb13c343); the branch was then rebased onto main 0d44c6b4, its tree identical to the gated stack top (4fcc54b4). R4: no regenerated artifact listed, nothing to regenerate.
- full gate: train wf23-train-7, `pnpm check` exit 0 (`run-check: all steps passed`; vitest 3 failed | 12621 passed (12624), the 3 failures are the KNOWN-FAILURE `evaluate-decision.differential` tests); baseline-only: yes. Load 20.9 at start, 12.1 at end.
- main did not move during the gate (0d44c6b4 before and after).
- Status: done.
