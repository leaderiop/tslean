---
id: T-P0-36
title: "Extracted constructs whose Lean does not elaborate: parameter assignment, thrown string literal, zero-parameter external callback, return inside try"
phase: P0
lane: front
status: done
owner: wf36-impl-T-P0-36
claimed_at: 2026-12-02T13:28:30Z
size: M
priority: normal
depends_on: [T-P0-30]
human_gate: null
touches:
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/scoped-names.ts"
  - "packages/translate/src/externals.ts"
  - "packages/front/test/loud-emission-failures.test.ts"
  - "packages/front/test/fixtures/loud-emission-failures/**"
  - "packages/front/test/lower-stmt.test.ts"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/translate/test/loud-emission-failures.test.ts"
  - "packages/translate/test/fixtures/loud-emission-failures/**"
  - "packages/translate/test/expr.test.ts"
  - "packages/translate/test/stmt.test.ts"
  - "packages/translate/test/funs.test.ts"
  - "packages/translate/test/externals.test.ts"
  - "spec/components/016-construct-coverage.md"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: null
---

# T-P0-36 — Extracted constructs whose Lean does not elaborate: parameter assignment, thrown string literal, zero-parameter external callback, return inside try

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** T-P0-30

## Goal

Turn four constructs that today extract and then fail to elaborate in Lean into either correct code or a located refusal, so the front-end never hands the translator a program whose Lean does not compile.

## Why (probed 2026-09-29 by the T-P0-30 reviewer; all LOUD, none silent)

1. **Assignment to a parameter of a function** (`(x: number) => { x = x + 1; return x }`) is emitted as `x := add_1` on an immutable binder: `error: Variable x cannot be mutated`. Lambda parameters are refused (TSL-E230/E302); the function level is not. Fix: a mutable shadow local (`let mut x := x`) or TSL-E230.
2. **`throw "neg"` in a function whose thrown type is `TslValue`** emits `throwJs (JsString.ofUtf16 "neg")`: `Application type mismatch ... expected TslValue`. Needs the `TslValue` string wrap. No corpus function throws a literal.
3. **A zero-parameter callback in the opaque-external form** (`xs.map(() => 1)` outside a recursive function) emits `fun () => ...`, which does not match the external's `JsNum -> ...` callback type. The facade path was fixed in T-P0-30; the external path still emits it.
4. **A `return` inside a `try` body** emits `TsLean.tryCatch (do ... return ...) (fun e => ...)` followed by `failModel`, and the `return` values are checked against `Unit`: `Type mismatch JsNum.int 1 has type JsNum but is expected to have type Unit`. try/catch whose body returns has no working emission.

## Deliverables

- one fix or refusal per item with a negative/positive test using the real-Lean probe (`packages/translate/test/support/lean-probe.ts`); item 4 may be a TSL-E2xx refusal until the emission exists, with a note in spec 016.

## Acceptance criteria

- [x] each of the four probes either elaborates in Lean and `#guard`-evaluates to the ECMAScript value, or is refused with a registered TSL code (front-end test)
- [x] `lake build TsLeanCorpus`, `node scripts/check-lean-axioms.mjs TsLeanCorpus`, `pnpm check` exit 0

## Pitfalls

- Check that no merged corpus declaration changes status (census before/after); if one does, it was already wrong and must be listed.

## Out of scope

- The thrown-type analysis walk (T-P0-33).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29 · omp-reviewer · created (findings of the T-P0-30 review)
- Items 1 and 2 were reported by the T-P0-30 implementer; 3 and 4 were found by the reviewer's probes.

### 2026-09-29T21:15Z · omp-reviewer · addendum (found in the T-P0-41 review)
- A fifth loud shape: a `catch` HANDLER whose body assigns or binds is emitted as a bare lambda body, `(fun e => r := (TsLean.JsNum.int 7))` / `(fun e => let neg_4 ← … ; r := neg_4)`, which does not parse ("unexpected token ':='", "unexpected token '←'"). Probe: `let r = 0; try { r = f() } catch { r = -1 } return r` (reviewer scratchpad `rv-50`, `rv-50b`). No corpus module uses `tryCatch` today. T-P0-50's catch probes depend on this being fixed.

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/translate/src/**` → `packages/translate/src/expr.ts`, `packages/translate/src/stmt.ts`, `packages/translate/src/funs.ts`, `packages/translate/src/scoped-names.ts`; `packages/front/test/**` → `packages/front/test/loud-emission-failures.test.ts`, `packages/front/test/fixtures/loud-emission-failures/**`, `packages/front/test/lower-stmt.test.ts`, `packages/front/test/lower-expr.test.ts`; `packages/translate/test/**` → `packages/translate/test/loud-emission-failures.test.ts`, `packages/translate/test/fixtures/loud-emission-failures/**`, `packages/translate/test/expr.test.ts`, `packages/translate/test/stmt.test.ts`, `packages/translate/test/funs.test.ts`

### 2026-12-02T14:40Z · wf36-impl-T-P0-36 · claimed (plan amendment, PROTOCOL §6.3)
- touches amended: + `packages/translate/src/externals.ts`, + `packages/translate/test/externals.test.ts`. Item 3 (zero-parameter callback passed to an opaque external) fails because the External.lean signature generator (`externalSignature`, `generalisedType` case `fn`) renders a zero-parameter function type as a bare `TsLean.JsResult ε R`, while `leanType` (types.ts, T-P2-38) and the emitted lambda use `Unit → TsLean.JsResult ε R`. The fix is in the generator; no claimed/in-progress/review task touches either file (T-P2-76 only measures externals.ts under Stryker, its touches are its own test files). The corpus External.lean has no zero-parameter callback, so it stays byte-identical.

### 2026-12-02T15:30Z · wf36-impl-T-P0-36 · in-progress → review
- Did: re-probed the four items and the T-P0-41 fifth shape on current `main` through `extractTypeValid` → `translate` → real Lean. Items 1, 2, 4 and the catch-handler assignment were already fixed by later merged work (item 1: `let mut x := x` shadow; item 2: `throwJs (TsLean.Oracle.encStr …)`; item 4: the try's returns travel as `TsLean.Loop.Ctl.ret`; fifth shape: the `TsLean.Carry` emission of T-P2-61), and now elaborate and evaluate correctly; this task pins them with a Lean probe so they cannot regress. Item 3 still failed, for a different reason than the 2026-09-29 note: the opaque external's signature generator (`externalSignature` → `generalisedType`, case `fn`, `packages/translate/src/externals.ts`) typed a zero-parameter callback as a bare `TsLean.JsResult ε R`, while `leanType` (types.ts, T-P2-38) and the emitted lambda use `Unit → TsLean.JsResult ε R` (`error: Application type mismatch: The argument fun x => ?m.5 … expected to have type JsResult TslValue JsNum`). Fixed there: a function of no parameter is a function of `Unit` (touches amended on `main`, plan commit b8859091, §6.3).
- Tests (new): `packages/front/test/loud-emission-failures.test.ts` (every fixture function extracts, none refused; TSIR shape of each construct); `packages/translate/test/loud-emission-failures.test.ts` (emitted shapes; real-Lean elaboration of the fixture plus its generated `External.lean`, with 15 `#guard`s against the Node values `incr(1)=2, incr(-3)=-2, bump(0)=4, bump(10)=14, neg(-1) throws "neg", neg(2)=2, neg(0)=0, tryRet(5)=1, tryRet(0)=2, tryRetThrown(5)=-1, tryRetThrown(-2)=-2, catchOnlyReturns(()=>4)=5, catchOnlyReturns(throw)=-1, catchAssign(()=>4)=4, catchAssign(throw)=-1`, from `node --experimental-strip-types` on the fixture; `ones` calls an opaque external, so it is `#check`ed only); one case in `packages/translate/test/externals.test.ts` (zero-parameter, nested, and one-parameter fn signatures). The Lean test is classified in `SPAWNING_TESTS` (membership-only vitest.config.ts change, §8).
- Deviation (for the reviewer): item 3 elaborates but is not `#guard`-evaluated: no facade form accepts a zero-parameter `map` callback (`elementCallbackForm` in packages/tsir/src/builtins/forms.ts requires exactly 1 or 2 parameters), so the call is an opaque external, which has no value to evaluate. Adding a facade form is outside touches and the Goal (the Goal is that the Lean compiles). Fixture shapes are under `packages/front/test/fixtures/loud-emission-failures/` (one fixture read by both tests). No refusal code was needed, so `spec/components/016-construct-coverage.md` is unchanged (its rows already say `modelled` for these constructs) and the reserved CCR-EL-278 is released (`ccr: null` on the branch).
- Pitfall (census): no front-end source changed, so extraction outcomes are unchanged; the corpus Lean is byte-identical (`gen-corpus-lean --check`: 138 corpus files byte-identical), so no corpus declaration changes status.
- Acceptance:
  - probes: `npx vitest run packages/front/test/loud-emission-failures.test.ts packages/translate/test/loud-emission-failures.test.ts tests/vitest-projects.test.ts` → exit 0, 3 files, 11 passed
  - `lake build TsLeanCorpus` → Build completed successfully (74 jobs)
  - `node scripts/check-lean-axioms.mjs TsLeanCorpus` → exit 0, clean
  - `pnpm check` exits 0 → deferred to §9 step 5 (no §7 exception: the vitest.config.ts change is `SPAWNING_TESTS` membership only)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → front hygiene: ok; `node scripts/check-plan.mjs` → 619 tasks valid (tracker-stale warnings only, by design on a branch); `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 138 corpus files byte-identical.
- Pre-review gate: `npx vitest run packages/translate` → exit 0, 116 files, 2056 passed; `npx vitest run packages/front tests/vitest-projects.test.ts` → 3 failed / 7494 passed, all 3 in `packages/front/test/specs-wiring.test.ts` (SIGKILL spec-directory sweep, unrelated to this diff); re-run alone (§11.10) → 25 passed, load `37.82 42.76 46.19` (the suite ran at load ~50). `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` → ok; `--step 75-lake-corpus` → ok. 71-census-freshness/72/73 not run: no front-end source or TSIR changes.
- Implementer mutations:
  - remove the `Unit` branch in `generalisedType` (`fn` with no parameter → bare `JsResult`) → killed by externals.test.ts "types a zero-parameter function argument as a function of Unit", loud-emission-failures.test.ts "emits each construct…" and "type-checks with the real Lean compiler…" (Lean: Application type mismatch)
  - invert the condition (`params.length !== 0 ? ["Unit"]`) → killed by 4 externals.test.ts cases (incl. "generalises module-local types", the new case)
  - test check: change a guard's expected value (`catchAssign four` → 5) → the Lean test fails (`#guard` is evaluated)
- `git diff --stat main...HEAD`: 8 files, all inside touches (+ the `SPAWNING_TESTS` hunk); no tracker edits.
- Open: none. Possible follow-up (not filed, outside the Goal): a facade form for zero-parameter array callbacks (`xs.map(() => 1)`) so they evaluate instead of calling an opaque external.


### 2026-12-02T16:10Z · wf36-rev-T-P0-36 · review (approved (train))
- Verdict: **approved (train)**. Not a solo exception: the `vitest.config.ts` hunk is `SPAWNING_TESTS` membership only (§8, not §7 (b)), no §7 (a) path, not an exit task, `priority: normal`. Rebased onto `main` 38710884 (clean; branch head after rebase 1df6fbbc). No regenerated artifact is listed in touches, so R4 has nothing to regenerate; `gen-corpus-lean --check` proves the corpus byte-identical.
- §9.1 diff review: 8 files, all inside touches plus the `SPAWNING_TESTS` hunk; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. The fix (`generalisedType` case `fn`: no parameter → `Unit →`) matches `leanType` and the emitted `fun () => do …`. Deviations judged: (1) item 3 `#check`ed, not `#guard`-evaluated: accepted. The task itself frames item 3 as the opaque-external form, and an `opaque` external has no value to evaluate; the Goal (no extracted program whose Lean does not compile) is met, and the reviewer's own probes elaborate more zero-parameter callbacks (below). (2) §6.3 touches amendment b8859091: correct, the cause is in the generator. (3) no spec change, `ccr: null`: correct, spec 016 already says `modelled`. (4) unused translate fixture dir: harmless. (5) V10 `depends_on` additions in the claim commit: follow the check-plan rule. Nit, not a bounce: no `fixtures/README.md` provenance row for the hand-written fixture (89 of 96 `packages/front/test/fixtures/*` dirs have none; rows are kept for derived fixtures).
- Node values re-derived independently (`node --experimental-strip-types` on a copy of the fixture): `2 -2 4 14 throws "neg" 2 0 [1,1] 1 2 -1 -2 5 -1 4 -1`, which matches all 15 `#guard`s.
- Acceptance (re-run on the rebased tree):
  - `npx vitest run packages/front/test/loud-emission-failures.test.ts packages/translate/test/loud-emission-failures.test.ts packages/translate/test/externals.test.ts tests/vitest-projects.test.ts` → exit 0, 4 files, 20 passed
  - `lake build TsLeanCorpus` → Build completed successfully (74 jobs)
  - `node scripts/check-lean-axioms.mjs TsLeanCorpus` → exit 0, clean
  - `pnpm check` exits 0 → left to the merge train (§9.1 step 3)
- Reviewer mutations (independent), each run against the new Lean test and externals.test.ts:
  - zero-parameter `fn` → no parameter (bare `JsResult`, the pre-fix shape) → killed (externals new case, both loud-emission-failures tests; Lean type mismatch)
  - `Unit` prepended to every `fn` → killed (4 externals.test.ts cases)
  - funs.ts parameter `let mut` copies removed (item 1 regression) → killed (shape test + Lean "Variable … cannot be mutated")
  - stmt.ts `throw`: `thrownValue` wrap removed (item 2 regression) → killed (both tests)
  - stmt.ts try return jump `Loop.Ctl.ret v` → `Loop.Ctl.brk` (item 4 regression) → killed (both tests)
  - test: `tryRet(5)` guard expects 3 → killed; `thrown` JSON `"neg"` → `"neh"` → killed (both prove the `#guard`s are evaluated)
  - survivors: none
- Throwaway probe (deleted): `xs.some(() => true)`, `xs.map((ys) => ys.map(() => 0))`, `xs.map(() => "a")` through extract → translate → real Lean with their generated External.lean → elaborates.
- Pre-merge gate (rebased tree): `npx vitest run packages/translate` → exit 0, 116 files, 2056 passed; `npx vitest run packages/front tests/vitest-projects.test.ts` → exit 0, 116 files, 7497 passed (load 48 to 67); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` → all steps passed; `--step 75-lake-corpus` → all steps passed. 71/72/73 not applicable (no front-end or TSIR change).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → front hygiene: ok; `node scripts/check-plan.mjs` → 620 tasks valid (3 warnings: stale trackers on a branch, by design, and the T-P6-21/T-P6-37 overlap, not this task); `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 138 corpus files byte-identical.
- baseline-only: n/a (no full gate run by the reviewer; the train runs it)
train: ready

### 2026-12-02T15:07Z · wf36-train-1 · review → done
- full gate: train wf36-train-1, pnpm check exit 0 on the stack top d850fd8c (main 38710884 + T-P2-79 + T-P0-36), run-check: all steps passed; vitest 3 failed | 13789 passed, the 3 failures being the baseline KNOWN-FAILURE evaluate-decision.differential tests only (baseline-only); load 1-min 24 to 67 during the run
- Merged by the train in stack order (2 of 2), rebased onto T-P2-79 (clean; the shared `vitest.config.ts` `SPAWNING_TESTS` array auto-merged, both entries kept). R4: no regenerated artifact listed by either carried task, nothing regenerated. `lake build TsLeanCorpus` and `check-lean-axioms` re-verified by the reviewer and inside the full gate.
