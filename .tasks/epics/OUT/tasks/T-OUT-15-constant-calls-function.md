---
id: T-OUT-15
title: "A module constant whose initialiser calls a module function (`export const CALLED: number = dbl(21)`) is refused TSL-E502 as \"fallible\" although the call is total and pure"
phase: OUT
lane: translate
status: done
owner: impl-out15
claimed_at: 2026-10-10T18:39Z
size: S
priority: normal
depends_on: [T-OUT-13, T-FLOW-18]
human_gate: null
touches:
  - "packages/translate/src/funs.ts"
  - "packages/translate/test/constant-calls-function.test.ts"
  - "packages/translate/test/fixtures/constant-calls-function/**"
  - "packages/translate/test/constant-names-function.test.ts"
  - "packages/translate/test/fixtures/constant-names-function/input.ts"
  - "vitest.config.ts"
  - "packages/translate/test/fixtures/cross-module-ref/a.ts"
  - "spec/README.md"
  - "spec/components/008-tsl-diagnostics.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-228
decision: [D-05]
findings: [C10.12]
fulfils: []
relates: [T-OUT-13, T-OUT-01]
---

# T-OUT-15 — A constant that calls a module function

> **Filed 2026-10-10 under PROTOCOL §6.5** from the T-OUT-13 implementation (`[impl-out13]`), found while probing the constant forms of C10.10. Pre-existing on `main`; a located refusal (coverage), not an ill-typed emission.

## Goal
A module constant whose initialiser CALLS a module function (`export const CALLED: number = dbl(21)`, `export const APPLIED: number = apply(inc, 41)`) elaborates under `lake env lean` and agrees with Node, or its refusal says why the call cannot be a constant.

## Why
- `emitConstant` (`funs.ts`) emits the initialiser as a pure term and refuses any binding: every function call is `JsResult ε _`, so a constant that calls a function is `TSL-E502` "has a fallible initialiser (not a pure term)" and every declaration that reads it is `TSL-E507`. In JavaScript the constant is evaluated once at module load; a total pure function (no `throws`, no external effect) gives a value the Lean `def` could hold (`(f …).run`-free: `JsResult` of a generic `ε := Empty` function is decided by `match … with | .ok v => v`), and a thrower makes the module fail to load in JavaScript.
- T-OUT-13 (C10.10) orders constants after the functions they name; a constant that CALLS a function is placed after it as well and stays refused. Reproduced with `constant-names-function/input.ts#CALLED` (`TSL-E502`, asserted by `constant-names-function.test.ts`).

## Findings addressed
- **C10.12**: closed by Deliverables.

## Decision
- **D-05:** the choice is the implementer's, recorded in the handoff: (a) a call of a non-throwing, non-external module function in a constant initialiser is evaluated to a value in the `def` (a `match` on `.ok`), or (b) the refusal is kept and its detail names the call.

## Read first
- `packages/translate/src/funs.ts#emitConstant`; `packages/translate/test/constant-names-function.test.ts` (the CALLED row); `packages/translate/src/refusal.ts` (`TSL-E502`).

## Deliverables
1. The chosen fix in `funs.ts`.
2. `constant-calls-function.test.ts` + fixtures (Node vs real Lean): a constant calling a function, calling one with a function argument, a chain through another constant, a thrower (refused or agreeing), and the control that a constant with a pure initialiser is unchanged.

## Instructions
1. Reproduce with `lean`. 2. Test first, then the fix; `pnpm exec vitest run packages/translate`; the five `scripts/gen-*.mjs --check`, `pnpm check` once.

## Tests replaced (deleted / moved)
- **New at the interface:** `constant-calls-function.test.ts`. **Kept:** `constant-names-function.test.ts` (its CALLED row is updated if the refusal goes away).

## Acceptance criteria
- [x] The shapes elaborate and agree with Node (or are refused with a detail naming the call) — `pnpm exec vitest run packages/translate/test/constant-calls-function.test.ts`.
- [x] Mutation proof, KILLED/SURVIVED, at least 10.
- [x] Corpus and TSIR goldens byte-identical or each change justified; DRT `pr` 0 divergences.
- [x] `pnpm check` exits 0
- [x] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- A constant evaluated at module load may throw in JavaScript: it must not become a total Lean value.

## Out of scope
- The order of constants and functions (T-OUT-13).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-10T20:00Z · impl-out15 · in-progress → review
- **Decision (D-05): option (a), with CCR-EL-228.** A constant whose initialiser needs bindings (a call of a module function; also arithmetic such as `PLAIN * 2`, the same class: every `JsNum` op is a `JsResult`) is a VALUE when everything the initialiser reaches over call and value edges is total and pure; otherwise it stays `TSL-E502` with a detail that names the call and the reason. The `def` is
  `(_root_.Option.get (((do <bindings>; pure <doc>) : TsLean.JsResult _root_.Empty (T)).run.bind _root_.Except.toOption) _root_.rfl)`: the computation runs in `JsResult Empty`, and `rfl` is the proof that the run is `some`, so Lean (not the translator) rejects a computation that does not complete normally (a model failure, divergence). No value is ever invented (no `default`: `JsNum` is not `Inhabited`). `decide +kernel` was tried first; `rfl` was chosen because it adds no identifier (`decide`, `kernel`, `Empty`, `by` tripped `name-capture.test.ts`'s emitter vocabulary; `_root_.` heads are vocabulary already) and elaborates every shape of the positive fixture.
  Evaluated only if every reachable function: has no `throws`/library effect/async/unmodelled external/fixed error/parameter write, is not recursive (`partial_fixpoint` does not reduce: measured), contains no `while`/`for(;;)`/`do…while` loop (`Loop.run` does not reduce: measured; `for…of` over arrays and sets does and is allowed: measured), and is declared before the constant when in the same module (TDZ, below). Constant type holds no function.
- **Node-vs-Lean findings that shaped the rule.** (1) A thrower makes the module fail to load in Node (`throw 7` at load, observed with `node --experimental-strip-types`): refused, never a Lean value. (2) TDZ: `export const EARLY = readLate(); export const LATE = 5; function readLate(){return LATE}` is a ReferenceError at load in Node, while T-OUT-13's callee-first order would give Lean `EARLY = 5` (silent disagreement): refused when the initialiser reaches a same-module declaration that starts after the constant; this also refuses a hoisted `function` declared below the constant, which JS accepts (the TSIR does not distinguish hoisted from `const` arrows): conservative, filed as a gap below. (3) Cycles stay T-OUT-13's `TSL-E500` (Node: ReferenceError at load). (4) External/effectful callees refused.
- Did: `funs.ts` (`emitConstant`, `evaluationBlocker`, `containsStmtKind` over the shared `walkStmts`/`walkExpr`); `constant-calls-function.test.ts` (16 tests; fixtures `constant-calls-function/{input.ts,refused,external,cross,thrower,late-constant,late-function,cycle}`); `constant-names-function` CALLED row updated (now emitted, with a Lean guard `CALLED = 42`); `cross-module-ref/a.ts` `BAD = LIMIT * 4` -> `BAD = checked(LIMIT)` (arithmetic is a value now; the test needs a refused constant); `vitest.config.ts` SPAWNING_TESTS gets the new test; spec 008 `TSL-E502` row + rev 1.41 and spec README rev 1.228 (CCR-EL-228, cited in both). Amended `touches` (plan commit 33694621 on main) and `depends_on: [.., T-FLOW-18]` because both list `vitest.config.ts` (V8); T-PIPE-07 depends on T-OUT-15 (transitively orders T-TRK-14/16/29 and T-BLT-21).
- Acceptance:
  - `pnpm exec vitest run packages/translate/test/constant-calls-function.test.ts` -> 16 passed (real Lean: every positive constant has Node's value via `#guard`; controls: a wrong value is rejected, and a `failModel`/divergent computation is rejected by the same def shape with `Application type mismatch`).
  - `pnpm exec vitest run packages/translate` -> before the rfl/walk refactor: 804 passed, 2 expected failures fixed since (cross-module-ref BAD, name-capture vocabulary); the final tree is covered by `pnpm check`.
  - `gen-tsir-goldens --check` (48 goldens byte-identical), `gen-corpus-lean --check` (129 files byte-identical), `gen-lean-grids`, `gen-lean-tokens`, `gen-loop-examples --check` all exit 0. No corpus/golden/digest change: no D-11 regeneration needed (the corpus holds no binding-initialiser constant).
  - `pnpm typecheck:packages` ok; `node scripts/check-front-hygiene.mjs` ok; `node spec/scripts/check-{registries,links,ccr}.mjs` exit 0 (224 CCRs cited); `node scripts/check-plan.mjs` exit 0.
  - `pnpm check` (final tree, after rebase onto main 33694621) -> exit 0, `run-check: all steps passed`, 9212 tests, exactly the 3 KNOWN-FAILURE `evaluate-decision` lines, 0 unexpected. No §11.10 tolerance was needed on the final run (an earlier run on the pre-rebase tree failed two guards that this change legitimately tripped, fixed: `tests/vitest-projects.test.ts` (new spawning test not listed) and `walk-guard.test.ts` (hand-rolled `Object.values` walk, replaced by the shared walk)).
- Mutations of `funs.ts` (22; run against `constant-calls-function` + `constant-names-function`): KILLED 20 — throws check, libEffects, async, fixed-error callee, mutatesParams, callee `while` loop, initialiser loop, loop-kind set (forOf wrongly excluded), recursion, recursion-group scan, declared-after (removed and flipped), same-module test (cross-module callee wrongly refused), constant-level fixed error, function-typed result, direct-external edge, `rfl` proof replaced, blocker ignored, bindings guard, bindings order reversed. SURVIVED 2, both equivalent today: `program.reachesExternal(callee)` (every external op throws, so `throws` fires first) and the `decl.kind === "type"` skip (reference edges `call`/`value` only reach `v:` ids). The mutatesParams/async blockers are unreachable from source (the front end refuses such functions first): tested by setting the TSIR effect facts on the extracted module.
- Open (new gaps, to be filed by the reviewer/orchestrator as plan commits): (a) the TSIR does not say whether a function is a hoisted `function` declaration or an arrow `const`, so a constant calling a hoisted function declared BELOW it (valid JS) is refused (`refused/HOISTED`); (b) a model failure inside a total-looking callee (e.g. unsafe integer overflow) surfaces as a Lean elaboration error at the constant instead of a located refusal (no static test decides it); (c) a call through a function-typed record field in a constant (`apply(HOLDER.run, 3)`) is refused (fixed error type). The local `.lake/config` copy was cloned with `cp -Rc` per §14.

### 2026-10-10T21:10Z · reviewer-out15 · review → done
- Verdict: APPROVED, with two in-task fixes. Rebased onto `a5035222` (spec README conflict: renumbered to rev 1.229 because T-FLOW-18 took 1.228 / CCR-EL-229; CCR-EL-228 unique; spec 008 rev 1.41 unchanged; vitest.config.ts merged cleanly).
- Fixes (commit f39ba013): (1) mutation M3 (recursion group of size > 1 not marked recursive) SURVIVED: added `isEven`/`isOdd` + `MUTUAL` to `refused/` (Node loads and gives `true`; refused `calls isEven, which is recursive`); killed now. (2) spec 008 `TSL-E502` row and rev 1.41 now say that a computation outside the verified model (`2 ** 60`, `1 / 2`, a loop past Lean's recursion depth) is a Lean elaboration error at the constant, never another value (T-OUT-17).
- Soundness probes (Node vs real Lean, ~140 constants over 25 fixtures: loops for-of/labelled/continue, string ops, template and number-to-string coercions, `Math.*` direct and via callee, array methods with callbacks, closures over constants, constant chains, shadowing, overflow, NaN, Infinity, -0, 2 ** 60, try/catch callees, switch, optional parameters, cross-module and import cycles): every emitted constant either has Node's value or fails LOUDLY in Lean (`Application type mismatch` at the `rfl`, or `maximum recursion depth`); no case of a silently different value. `-0` reads as `0` (the model's documented fold, EL-COMP-006 §2). Import cycles are `TSL-E511`; cross-module TDZ cannot arise. Thrower/Date/Random/external callees refused; a 400-element `for…of` and a 60x60 nested one hit `maximum recursion depth` in under 10 s (loud, no hang).
- Gaps found (not new defects of this change): (a) pre-existing on `main`: a PURE constant read before its declaration (`export const C = LATER; export const LATER = 5`) is emitted although Node throws ReferenceError at load (and `D = C + 1` now follows it); TS2448 is not a refusal. (b) the model-failure class is wider than T-OUT-17 names: `1 / 2`, `0.1 + 0.2`, `Math.floor(1.5)` direct in an initialiser (front `origin/esMathFloor`), `MAX_SAFE_INTEGER + 1` and a few hundred loop iterations all make the module fail to elaborate where `main` refused the constant located (T-OUT-17 text amended). (c) over-refusal: a callee with ANY library call (`Math.floor`, `Array.reduce`, `filter`, `some`, `sort`) has a non-empty `libEffects` and is refused, so most real callees are still E502; direct library calls in the initialiser are accepted. Conservative, not unsound.
- Sweep of 154 fixture projects, `main` vs branch funs.ts (1931 declarations each): E502 114 -> 78, only E502/E507 -> emitted or reworded; newly emitted outside this task's fixtures: front `literal-node-text` (`KEYS`, `kc`, `r`: `as const` / assumed cast, Lean value `p` = Node's), `origin` (`esArrayMap` correct; `esMathFloor` = loud elaboration error, see (b)), `panic/keys.ts#OBJ`, `module-statements/dynkey#PUSH`, `tsapi` (`taggedUnion`, `unionValue`: correct). Corpus: `gen-corpus-lean --check` and `gen-tsir-goldens --check` exit 0 (129 files, 48 goldens byte-identical), the other three gens exit 0.
- Mutations (27 of `funs.ts`, run against constant-calls-function, constant-names-function, cross-module-ref, program tests): 21 KILLED, 6 SURVIVED. Of the survivors, M3 was a real test gap (fixed above); M6/M7 (`program.throws` / `fn.throws` are redundant with the traversal), M9 (`>=` for `>`: the constant is never reached from itself), M21 (`reachesExternal`, subsumed by the external edge), M24 (dropping `seen`: recursion is refused before the revisit), M25 (the `fixed` refusal precedes `errName`) are equivalent. Control: against `main`'s `funs.ts` the three test files fail 14 tests.
- Gates: `pnpm check` on the final rebased tree (f39ba013) exit 0, `run-check: all steps passed`, 9247 passed, exactly the 3 KNOWN-FAILURE `evaluate-decision` lines (§11.10 tolerated baseline), 0 unexpected; `check-step 80-drt-pr` ran: 86 functions, 16603 cases, 0 divergences. Five `gen-*.mjs --check` exit 0. No tracker edit on the branch. Nightly not run: no corpus, golden or digest input moved.
