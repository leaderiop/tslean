---
id: T-P6-259
title: "A call with no argument of a function a module constant holds (`const held: () => number = five`) is emitted without `()`, and Lean rejects the module"
phase: P6
lane: translate
status: done
owner: wf190-impl-T-P6-259
claimed_at: 2026-12-26T16:14Z
size: S
priority: normal
depends_on: [T-P6-232]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/mutation-stmt-backward.test.ts"
  - "packages/translate/src/effect.ts"
  - "packages/translate/src/backward-mode.ts"
  - "packages/translate/test/constant-held-function-call.test.ts"
  - "packages/translate/test/fixtures/constant-held-function-call/**"
  - "fixtures/README.md"
  - "spec/README.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/011-effect-adapter.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-418
---

# T-P6-259 — a call of a function a constant holds

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf182-impl-T-P6-232, from its probes. Loud (the module does not elaborate), never a wrong value.

## Goal
A call with no argument of a function value is applied to `()` wherever the value is held, a module constant included.

## Why
```ts
const five = (): number => 5
const held: () => number = five
const maybe: (() => number) | undefined = five
export const zero: number = held() + 1
export const opt: number = maybe === undefined ? 0 : maybe() + 1
export function inFunction(): number { return held() + 1 }
```

`held` is emitted as `def held : Unit → JsResult ε JsNum := fun () => five`, and each call as `let held_2 ← held`: "Type mismatch, `held` has type `Unit → JsResult …`". `expr.ts#emitExprInner`, the `call` case, passes `()` only to a callee that is a local (`callee.startsWith("l:")`). A constant whose initialiser is the arrow itself is a module function with no binder, and is called as it is.

## Read first
- `packages/translate/src/expr.ts`: the `call` case (`unit`, `calleeDeclared`, `own`), `localType`
- `packages/translate/test/constant-false-tag-cast.test.ts`: `heldQ`, `heldA`, the same calls with an argument

## Instructions
1. Red first: the three calls above, a constant of another module, a call in a callback, in an Effect computation and in a function that writes its parameter back.
2. Ask whether the callee is a function value, not how its id is spelled. Read the other tests of `callee.startsWith("l:")` in that case (`own`: the error type) for the same defect.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/constant-held-function-call.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A constant whose function is chosen by an expression, which is refused (`TSL-E502`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T16:29Z · wf190-impl-T-P6-259 · in-progress → review
- Did: a call asks whether its callee is a value that a local or a constant holds (`calleeDeclared`), not how its id is spelled. The other tests of the spelling in that case, one by one:
  - `expr.ts`, `unit`: `()` is passed to a constant's function too.
  - `expr.ts`, `lifted`: in a function that writes its parameter back, a callee whose error type is fixed is lifted (`fixedError`, was `throws`, which holds functions only). `backward-mode.ts#throwsWithPost` asks the same: with the lift alone, a lambda built before a write would have thrown with the state before it, silently. A declared function that calls what a record field holds was missed by both as well; now it is lifted, and refused in such a lambda.
  - `expr.ts`, `own`: right as it is. A constant is generic, so the call carries its error type in a `try` (mutant M8).
  - `expr.ts#optionRef`: the type written on an optional constant names the constant's own error type where that is fixed.
  - `effect.ts#effectCallLift`: a constant's function is called in an Effect computation as a declared one, lifted where it throws. It was refused `TSL-E500` as a function value (CCR-EL-418, EL-COMP-008 1.126, EL-COMP-011 1.20 §10). A local's still is.
- Acceptance:
  - `npx vitest run packages/translate/test/constant-held-function-call.test.ts` → exit 0, 4 passed; with the sources of `main` → exit 1, 4 failed. Node-vs-Lean: 34 exports of `input.ts`, 7 Effect functions on 2 arguments, 6 functions that write their parameter.
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files identical; `gen-loop-examples --check` → 0; `gen-tsir-goldens --check` → 0
  - `pnpm check`: deferred to the sentinel (§9.2)
- Gates: `pnpm typecheck:packages` → 0; `check-front-hygiene` → 0; `check-registries`, `check-links`, `check-ccr` → 0; `check-plan --touches-diff T-P6-259` → 0; `run-check --step` of the §9.2 list without `60-typecheck-packages` (run above) → 3 (its pass), 16 ok.
- Tests the diff affects: 27 files (the ten `mutation-expr-s*`, backward, Effect, constants, callees, function values, two of the CLI) → 537 passed, 1 failed: the stub of the program index in `mutation-stmt-backward.test.ts` answered `throws`. It answers `fixedError` now, and no longer lists a local's id, which the index never holds; with it, `id-grammar-names` and the task's test → 0, 37 passed. `scale-bound`, `pipeline` and the guard files → 0, 337 passed. The digest row of `verify.test.ts` → 0.
- `npx vitest run tests/vitest-projects.test.ts` → 1, not this task's: rule (d) names `tests/unsound-programs-open-tasks.test.ts` (464e4f6f1, T-P6-309), already reported by T-P6-251. This task's test is classified.
- Tree: c84fb9710cf20e40a740423bb9ae2fb0baa6e5fb before this entry; base 0adae37e6f6d3a6a21fc3bd7be20c0d57e25d0ad
- Baseline-only: not measured (no full check, §9.2)
- Probes, mutation → killing test (I input, E Effect, B write-back, L late lambda), 13 of 13 killed:
  - `()` only for a local → I, E, B; for every callee → B; beside omitted arguments → I
  - `optionRef` at the block's type → E, B; every constant at `TslValue` → I, E, B
  - lift by `throws` → B; lift of every callee → B
  - `throwsWithPost` by `throws` → L; every call → B
  - Effect: a constant refused → E; always generic → E; always opaque → E
  - `own` for a constant → I (survived first; `inTryHanded` was added for it)
- hub packages/translate/src/expr.ts: clean (`git merge-tree` with T-P6-293's branch; the conflicts there are the append-only `spec/README.md` and EL-COMP-008).
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: 1. `touches` amended on `main` before each edit: `backward-mode.ts`, `effect.ts`, `mutation-stmt-backward.test.ts`, three spec files (estimate miss: S named one source file). 2. The CCR was reserved by the filing commit, not by the claim: the need showed after it. 3. Functions that write their parameter are TSIR built by hand; the front end refuses them (`TSL-E314`).
- Open: filed T-P6-350 (a constant that calls a recursive function through another constant is emitted, and Lean rejects the module) and T-P6-351 (a constant that holds a function which throws a declared type). Both are on `main` too, with an argument, and loud.
- Next: the reviewer checks that the lift and the refusal of a late lambda stay one test.

### 2026-12-26T16:42Z · wf190-rev-T-P6-259 · review → done
- Verdict: approved, merged under PROTOCOL §9.2. Base: ca61e5df64cc17dcd5d057c4bc9706e1f65fea49.
- Diff read against the task and §7: no tracker edit; `check-plan --touches-diff T-P6-259` → 0. The three deviations hold: each `touches` amendment is on `main`; the late CCR reservation changes nothing; the front end does refuse functions that write their parameter.
- Acceptance, run again:
  - `npx vitest run packages/translate/test/constant-held-function-call.test.ts packages/translate/test/mutation-stmt-backward.test.ts` → 0, 35 passed; the first with the `src` of `main` → 1, 4 of 4 failed.
  - `gen-corpus-lean --check` → 0; `gen-tsir-goldens --check` → 0; `gen-loop-examples --check` → 0.
  - `pnpm check`: deferred to the sentinel (§9.2).
- Throwaway probes, Node against Lean: 24 exports in the forms `maybe?.()`, `if (maybe)`, `typeof maybe === "function"`, a default parameter, a loop condition, a `switch`, a destructured result, a `try` over constants of both nils; 9 Effect functions (both nils, `?.`, a callback inside a gen body, a throw before the effect exists). None gives a wrong value. One form is rejected by Lean for another cause, on `main` too: filed as T-P6-353 (`const f: F | undefined = (n) => …` is emitted as a function).
- Mutations, 14 of my own: 13 killed. `effectCallLift` without `meetsFunctionField` survived, also under the seven Effect and function-field test files. I added the export `callsDeclared` to `effects.ts` (a function that declares a thrown type and calls what a record field holds): the mutant is killed.
- Pre-merge gate on the rebased tree:
  - `heavy.mjs --kind suite -- npx vitest run packages/translate` → 0, 4571 passed, record 0265ea41a0ab6f69.
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-registries`, `check-links`, `check-ccr` → 0; the static steps of §9.2 rule 3 → 3 (their pass).
  - The guard files → 0; `scale-bound` and `pipeline` → 0; the digest row of `verify.test.ts` → 0; the seven other files the wave names → 0, 305 passed.
  - `tests/vitest-projects.test.ts` → 1, rule (d) on `tests/unsound-programs-open-tasks.test.ts` (464e4f6f1, T-P6-309). The same failure on `main` alone: the sentinel's.
- hub packages/translate/src/expr.ts: clean against T-P6-293 (conflicts only in the append-only `spec/README.md` and EL-COMP-008).
- Regenerated artifacts: unchanged. Baseline-only: not measured (no full check, §9.2). Flakes: none.
- `main` moved before the merge (ca61e5df6): plan commits, and ecaad0951, which mends rule (d). Rebased; `npx vitest run tests/vitest-projects.test.ts tests/unsound-programs-open-tasks.test.ts packages/translate/test/constant-held-function-call.test.ts` → 0; `check-registries`, `check-ccr` → 0. No commit of `main` touches a package's `src`.
