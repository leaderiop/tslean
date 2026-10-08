---
id: T-FLOW-17
title: "A call whose callee has an Option type unwraps it with the narrowing unwrap (`getDM NARROW_FAIL`), `g?.(x)` short-circuits, a detached library method is refused, and the translator can never emit a call on an Option-typed callee"
phase: FLOW
lane: translate
status: in-progress
owner: claude-flow17-implementer
claimed_at: 2026-10-08T13:43:23Z
size: M
priority: critical-path
depends_on: [T-FLOW-16, T-OUT-08, T-FLOW-07, T-BLT-14, T-BLT-15, T-CHK-21, T-SRC-05]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/tsir/src/flows.ts"
  - "packages/tsir/test/flows-call-sites.test.ts"
  - "packages/translate/test/callee-option-unwrap.test.ts"
  - "packages/translate/test/call-callee-guard.test.ts"
  - "packages/translate/test/fixtures/callee-option-unwrap/**"
  - "packages/front/test/optional-call-lowering.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/fixtures/panic/input.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02]
findings: [C01.13]
fulfils: []
relates: [T-FLOW-05, T-FLOW-15, T-FLOW-06, T-FLOW-16, T-BLT-07, T-BLT-12, T-BLT-14, T-OUT-08]
---

# T-FLOW-17 — A call on an Option-typed callee unwraps it

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-FLOW-15 reviewer's report (`[claude-filer10]`). T-FLOW-15 (merged, 8e209939) turned a front crash (`ts-lean internal error: call of local l:g, which is not a function value`) into extraction that succeeds; the shapes now reach the translator, which emits an ill-typed Lean module with **0 refused**. Priority `critical-path`: a former crash became a module that is accepted at translate time and rejected only by `lake env lean` (loud, not a silent miscompile, but a Node-vs-Lean test on a narrowed optional callee cannot run, and `ts-lean verify` on such a project fails late). Order is by V8 on `packages/translate/src/expr.ts` (and `packages/front/src/lower/expr.ts` for `g?.(x)`): after T-FLOW-16, T-OUT-08, T-FLOW-07, T-BLT-14, T-BLT-15 and, through them, the rest of the `expr.ts` queue; the tracker (V8) is the check, and a new unordered overlap is fixed by a plan commit.

## Goal
Every call whose callee has an `Option` type at emission lowers to Lean that elaborates and agrees with Node wherever the call is valid: the callee is unwrapped with the same `getDM NARROW_FAIL` that `narrow()` uses for a variable, then applied. `g?.(x)` (an optional call) short-circuits: the arguments are evaluated only when `g` is present, and the result is the option of the call's result. A method read off a built-in and called later through a local (`const p = xs.indexOf; p(1)`) is refused with a located code instead of emitting `Invalid field indexOf`. A guard makes it impossible for the translator to emit an application of an `Option`-typed callee without the unwrap.

## Why
- `packages/translate/src/expr.ts` `case "call"` (`:638-650` on `main` @ 8e209939) builds `[ctx.lean.ref(String(expr.callee)), ...argDocs]` and binds it. The narrowing unwrap `narrow()` (`:335-349`, `getDM (NARROW_FAIL)`) is applied only to a variable used **as an expression**; a callee is not an expression node, so it reaches `ctx.lean.ref` with its declared `Option (...)` type.
- Reproduced by the T-FLOW-15 reviewer with real `lake env lean` on 6 of 7 forms: `Function expected at g, but this term has type Option (...)`. The seven forms (all type-valid TypeScript, all extract and translate with `0 refused`): (1) narrowed local from an index read `const g = gs[0]; g === undefined ? -1 : g(n)`; (2) from `Map#get`; (3) from `find`; (4) from a property `const g = o.g`; (5) a narrowed optional **parameter** `g: F | undefined`; (6) a `for…of` binding over `(F | undefined)[]`; (7) a module constant `T | undefined`; plus `g?.(x)` (optional call). `g ?? d` bound to a local compiles (the nullish emission yields a function value), which is the working control.
- A record argument that needs widening makes the unwrap interact with the T-FLOW-05 conversion point: `g (let x := w; ({ n := x.n } : Record_Rec))`. The unwrapped callee's parameter types, not the `Option`, are the flow targets; T-FLOW-15 already types the flow sites from the `fn` arm.
- `const p = xs.indexOf; p(1)` (item (c) of the review) extracts on `main`; Lean says `Invalid field indexOf`, Node throws `TypeError` (`this` is undefined). It is the same `case "call"` on a local whose initialiser is not a function value, so it is handled here as an acceptance probe with a refusal, not filed separately (no open task covers a library method read as a value: `rg -n "method as value|detached" .tasks/epics/BLT/tasks` finds none; T-BLT-07/T-FLOW-06 are about calls of rows, not reads).
- Item (d) of the review: `packages/tsir/src/flows.ts` `ProgramFlowWalk#parameter` yields no site for an opaque/lib **local** callee (T-FLOW-15) while an opaque **module-constant** callee still throws `call of unknown function`. Both are unreachable today; this task closes the asymmetry because it is the same callee classification, and no open task lists `flows.ts` (V8-free).

> **Confirmed 2026-10-08 under PROTOCOL §6.5** by the T-BLT-12 implementer's audit (open item 2) and re-run on `main` @ 4db179b9: `f?.(x)` (`f: ((x: number) => number) | undefined`) emits `let f_3 ← f x` and the narrowed form `if (f !== undefined) return f(x)` emits `let f_1 ← f x` after an `(!(f).isNone)` test, both with `f : Option (JsNum → JsResult ε JsNum)`: Lean "Function expected" (loud). The TSIR `call` node carries no optional-call marker and its type collapses, which is why the front lowering in Deliverable 2 (the `cond` desugaring) is required and cannot be left to the translator. T-BLT-12's chain helper (`emitOptionalChainCall`) does not share this path and needs no change. No new task: Deliverables 1 and 2 cover both spellings; add `callOpt` and `callNarrowed` (the two functions above) to the Node-vs-Lean rows if they are not already among the seven forms.

## Findings addressed
- **C01.13** (new, `.tasks/FINDINGS.md`): closed in full by Deliverables 1 to 6.

## Decision
- **Semantics (settled here from the existing precedent, no new spec text):** a call of `undefined` throws a `TypeError` in JavaScript. A type-valid program only applies an optional callee after narrowing (the checker accepts `g(x)` only on the non-undefined arm), so the `none` branch is unreachable for a correct narrowing, exactly as for `narrow()` on a variable and for `x!` (T-FLOW-05, spec 016 `NonNullExpression`: `assumeCast`, model failure on none). Therefore the unwrap is `.getDM (TsLean.failModel TsLean.ModelError.unsupported)` (`NARROW_FAIL`): `none` is a model failure, never a default and never a silent skip. This follows spec 016 `CallExpression` (`modelled`) and the existing narrow semantics; if the implementer finds a sentence of spec 008/016/014 that says otherwise, record it and raise a CCR (PROTOCOL §8) instead of deciding here.
- **`g?.(x)`:** ECMAScript optional call: if `g` is `null`/`undefined` the whole call, including the evaluation of the arguments, is skipped and the value is `undefined`; otherwise a normal call. The front does not record the call-level `questionDotToken` today (`lowerCall` ignores it; only `field`/`index` read `questionDotToken`), so `g?.(x)` becomes a plain `call` typed `R | undefined`, which is indistinguishable at emission from a narrowed call whose result is an option. Lower it in the front without a TSIR schema change, as `g === undefined ? undefined : g(x)` (an existing `cond` node, so arguments are evaluated only on the present arm, by the cond's own short-circuit), whose else arm is the unwrapped call of Deliverable 1. If the translator's conversion point cannot type the `cond` arms (`R` vs `Option R`), the front refuses `g?.(x)` with the located code the implementer registers, and the handoff records why; silently leaving it a plain call is not allowed.
- D-02 Decision 6 (one conversion point): the argument conversions stay in `convert.ts`; this task changes the callee, not the conversions.

## Read first
- `packages/translate/src/expr.ts`: `case "call"`, `narrow()`, `NARROW_FAIL` (import from `./convert.ts`), `emitArgs`, `bindMonadic`, the `field` case (`isOptionFieldOf`, the narrowed optional-field unwrap), the `libCall` option-receiver refusal (T-BLT-10; T-BLT-12 replaces it for receivers).
- `packages/front/src/lower/expr.ts`: `lowerCall`, how a callee `l:`/`f:`/`x:` id is chosen, `lowerField`/`lowerIndex` `questionDotToken`, the `cond` node.
- `packages/tsir/src/flows.ts`: `ProgramFlowWalk#parameter`, the `l:` branch T-FLOW-15 changed, the `call of unknown function` throw, and `packages/tsir/test/flows-call-sites.test.ts`.
- `packages/translate/test/flow-conversions.test.ts`, `packages/front/test/internal-error-sweep.test.ts` (T-FLOW-15's seven fixture shapes: reuse, do not copy), `packages/translate/test/support/lean-probe.ts` (Node-vs-Lean pattern), `spec/components/016-construct-coverage.md` rows `CallExpression`, `NonNullExpression`, `ConditionalExpression`.
- T-BLT-12 (`o?.a.f(x)` receiver chains, same short-circuit shape): share the option-plumbing helper if it exists by then; do not duplicate it.

## Deliverables
1. **`packages/translate/src/expr.ts` `case "call"`:** when the callee's recorded type (the callee local/constant/parameter type after alias resolution) is `option` of a `fn`, the callee is bound through `.getDM (NARROW_FAIL)` (one `bindMonadic`, `${name}_some`), the unwrapped name is applied to the arguments, and the argument conversions use the `fn` arm's parameter types. Module functions (`f:`) and externals (`x:`) are unchanged. The unwrap sits in the single `case "call"` path (no second site).
2. **`g?.(x)` in `packages/front/src/lower/expr.ts#lowerCall`:** lowered to the `cond` form described in Decision, or refused with a registered located code; arguments evaluated only when `g` is present is asserted by a side-effecting argument (a throwing or counting argument).
3. **Library method read as a value:** the translator (or the front, if the translator cannot see it) refuses a `field` read of a built-in method that is not the callee of a call, such as `const p = xs.indexOf`, `const m = s.toUpperCase`, with a located refusal (`TSL-E500` unless a better registered code exists; `TSL-E500` rows of spec 008 are not changed). A property that is a real record field, `length`, and the optional-field unwrap are unchanged. Record the chosen layer and code in the handoff.
4. **The guard (`packages/translate/test/call-callee-guard.test.ts`):** a test over the full translation of every fixture of this task, the T-FLOW-15 sweep fixtures and `fixtures/golden` / the Lean corpus inputs asserts that no emitted application's head has an `Option` type: implemented as an invariant in `case "call"` (an `Option`-typed callee that the unwrap did not handle is an `ts-lean internal error:` throw with a unit test building the TSIR by hand, so the guard is real) plus the corpus-wide run. A reviewer must be able to delete the unwrap and watch the guard fail before Lean is involved.
5. **`packages/tsir/src/flows.ts#parameter` symmetry (item (d), hardening):** an opaque/lib **module-constant** callee yields no site, as an opaque/lib local does, instead of throwing `call of unknown function`; a test in `flows-call-sites.test.ts` constructs it from TSIR by hand. A callee that is neither (a genuinely unknown id) keeps the internal error, with a test.
6. **Node-vs-Lean rows (`packages/translate/test/callee-option-unwrap.test.ts` + fixtures), all 7 forms plus `g?.(x)` plus the detached method:** (1) index-read local, (2) `Map#get` local, (3) `find` local, (4) property local `o.g`, (5) optional parameter, (6) `for…of` binding, (7) module constant `T | undefined`; each with the callee present (agrees with Node) and absent on the guarded path (the ternary/`if` returns the default; the `none` branch is not taken). One row passes a record argument that needs widening: `g (let x := w; ({ n := x.n } : Record_Rec))`. The model-failure row: a callee that is `none` while the checker believed it narrowed (forced by an `as`-free hole such as a mutated captured variable, if the front admits one; else asserted at the emitted-text level) fails as a model failure, and the divergence class is documented. `g?.(x)`: present, absent, and a side-effecting argument that must not run when absent. `const p = xs.indexOf; p(1)`: the refusal code and its span. Control: the pre-change output on `main` (`Function expected at g`) recorded per form.

## Interface
```ts
// packages/translate/src/expr.ts (module-internal)
// case "call": callee type option<fn>  =>  bindMonadic(`${name}_some`, `${ref}.getDM (${NARROW_FAIL})`), then apply.
// Invariant: no emitted application has an Option-typed head; violated => ts-lean internal error (guard test).
// packages/front/src/lower/expr.ts
// g?.(x)  =>  cond(g === undefined, undefined, call(g, x))    // or a located refusal
```

## Instructions
1. Rebase on `main` after the dependencies are `done`. Reproduce all forms with a scratch project under `.tmp/` (not committed) through `extractProgram` + `translate()` + `lake env lean`; record the Lean error per form (the control table).
2. Write `callee-option-unwrap.test.ts`, `call-callee-guard.test.ts` and the `flows-call-sites.test.ts` rows first; they must fail before the change.
3. Implement Deliverables 1, 5, 3, 2, 4 in that order; run the new tests, then `pnpm exec vitest run packages/translate packages/tsir packages/front`.
4. `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `gen-corpus-lean.mjs --check` (expected byte-identical unless a corpus function calls an optional callee: list any), DRT `pr` (0 divergences), then `pnpm check` once.

## Tests replaced (deleted / moved)
- **New at the interface:** `callee-option-unwrap.test.ts`, `call-callee-guard.test.ts`, `optional-call-lowering.test.ts`, new rows in `flows-call-sites.test.ts`.
- **Deleted:** none. A test that pins the `call of unknown function` throw for a module constant is rewritten to Deliverable 5 and listed.
- **Kept unchanged (regression guards):** `flow-conversions.test.ts`, `internal-error-sweep.test.ts`, the `narrow()` rows, corpus freshness.

## Acceptance criteria
- [ ] All seven forms and `g?.(x)` elaborate under `lake env lean` and agree with Node where the call is valid: `pnpm exec vitest run packages/translate/test/callee-option-unwrap.test.ts` passes; on `main` six of seven forms fail with `Function expected at g` (controls recorded).
- [ ] `g?.(x)` evaluates its arguments only when `g` is present (asserted by a side-effecting argument); the record-widening row passes.
- [ ] `const p = xs.indexOf; p(1)` is refused with a located code (layer and code recorded); `pnpm exec vitest run packages/translate/test/call-callee-guard.test.ts` passes.
- [ ] Guard: with the unwrap removed, `call-callee-guard.test.ts` fails without running Lean (mutation M1).
- [ ] Mutation proof, recorded KILLED/SURVIVED: (M1) drop the unwrap -> KILLED by the guard and by the Lean elaboration rows; (M2) unwrap with a default (`getD`) instead of `NARROW_FAIL` -> KILLED by the none/model-failure row; (M3) evaluate the arguments of `g?.(x)` before the presence test -> KILLED by the side-effect row; (M4) apply the unwrap to a non-option local callee -> KILLED by the unchanged-rows sweep (`f:`/`x:`/plain `l:` calls identical to `main`); (M5) restore the throw for an opaque module-constant callee in `flows.ts` -> KILLED by `flows-call-sites.test.ts`.
- [ ] Spec question recorded: the sentence of spec 016/008 that fixes the `none` behaviour (quoted), or `CCR-EL-NNN` with the row changed; if a CCR, `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0.
- [ ] Corpus and TSIR goldens `--check` byte-identical, or each change justified; DRT `pr` 0 divergences.
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`)

## Pitfalls
- **A default hides a violated narrowing.** `getD` or a skipped call would make a wrong narrowing a wrong value; the model failure is the contract.
- **Do not special-case by shape.** The unwrap is keyed by the callee's type, not by how the local was initialised (index, `Map#get`, `find`, property, parameter, `for…of`, constant all reach the same code).
- **`g ?? d` already works** (a function value); the unwrap must not be applied to it a second time.
- **A cond with a `some`-wrapped arm.** If the translator's conversion point does not convert `R` to `Option R` at a `cond` arm, fix it by the front desugaring order or by refusing, not by hand-wrapping in `expr.ts` (the T-FLOW-07 guard counts conversion sites).
- **Method value vs record field.** A record field of function type that is read and later called is a function value and must keep working; only built-in methods are refused.

## Out of scope
- `o?.a.f(x)` receiver chains (T-BLT-12) and `.at` (T-BLT-14); `x as T` (T-FLOW-16); the spread-merge throw and other emission throws (T-OUT-08).
- Making a detached library method callable (it needs `this` binding; a refusal is the end state).
- Anything in `../qadi`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
