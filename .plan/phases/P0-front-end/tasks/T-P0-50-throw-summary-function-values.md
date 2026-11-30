---
id: T-P0-50
title: "The throw summaries treat a call through a function value (and a function value handed to a library model) as non-throwing"
phase: P0
lane: front
status: done
owner: wf9-impl-T-P0-50
claimed_at: 2026-11-30T02:52:51Z
size: S
priority: normal
depends_on: [T-P0-41]
human_gate: null
touches:
  - "packages/front/src/effects.ts"
  - "packages/front/src/throws.ts"
  - "packages/front/test/effects-trust.test.ts"
  - "packages/front/test/throws.test.ts"
  - "fixtures/golden/tsir/*.tsir.json"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: null
---

# T-P0-50 — Throw summaries through function values

> **Status:** `done` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** T-P0-41 (found there)

## Goal

`refineThrowEffects` (`effects.ts`) and the thrown-type analysis (`throws.ts`) count a `throw`, a call to a same-program function that throws, an `extCall`, and a `libCall` whose registry entry records `throws`. They do not count (1) a `call` whose callee is a function VALUE (`l:` callee: a parameter, a local lambda), because `types.ts` maps every function type with `throws: null`, and (2) a same-program throwing function passed as a VALUE to a library model (`xs.map(check)` is a `libCall` whose argument is `var v:…#check`, not a call). Both can throw in JavaScript.

T-P0-41 closed the throw-path rule itself: `analyzeParamOwnership` closes its own throwing set over these sites. What remains is the summaries every other consumer reads: `effects.throws` / `TsirFunction.throws` feed the translator's `isPureBody` and error type, and `throws.ts`'s catch policy (TSL-E239: a catch over an unknown-thrown union is refused; a union that misses the function value's throw is not "unknown").

## Probes (verified 2026-09-29 by T-P0-41, `extractProgram` with `keepReceiverMutation`, `effects` printed)

```ts
type Bag = { n: number; items: number[] }
const check = (x: number): number => { if (x < 0) { throw "neg" } return x }
export const fnValueAfterMut = (b: Bag, f: () => number): number => { b.n = 1; return f() }      // effects.throws false
export const callbackValueAfterMut = (b: Bag, xs: number[]): number[] => { b.n = 1; return xs.map(check) } // effects.throws false
export const guarded = (f: () => number): number => { try { return f() } catch { return 0 } }   // to probe: E239 / emitted catch
```

## Deliverables

- first establish, with the probes, whether any consumer is silently wrong (the emitted Lean of `guarded` and of a caller of `fnValueAfterMut`: does it build, and does it mean the JS); record the result; if a silent wrong meaning is found, add this task to the `depends_on` of the phase exit that owns the consumer;
- count both shapes as throwing an unknown value in both summaries (a function value's thrown type is unknown), through the total visitor; tests over every position; census and regenerated goldens with the changed functions listed (goldens will change for every function that calls a function value).

## Reviewer probe results (T-P0-41 review, omp-reviewer, 2026-09-29)

The first deliverable was probed (extract → `translateProgram` → `lake env lean`, fixtures under the reviewer scratchpad `rv-50`, `rv-50b`, `rv-50c`): **loud or correct today, no silent wrong meaning.** A function whose summary is non-throwing is emitted generic in `{ε : Type}`; calling a function value, or handing a throwing function to `mapM`, forces its error type, so the definition does not elaborate (`useApply`, `mapCheck`, `guardedUse`, `guardedLocal`, `g7 = (x) => apply(check, x)`: "Application type mismatch … JsResult Record_RecordCode JsNum … expected JsResult ε JsNum"). When the enclosing function itself throws the same declared type, it elaborates and propagates the error exactly as Node does (`g5 = apply(check, -1)`, `g6 = [1, -1].map(check).length`: Lean `.error`, Node throws `{ code: 1 }`). The catch consumer cannot be assessed yet: every `try … catch` probed fails to elaborate for unrelated reasons (a catch handler is emitted as `fun e => r := …` / `fun e => let x ← …` without `do`: a parse error; T-P0-36 item 4 covers `return` inside `try`, the reviewer appended the handler case there). Re-run the `guarded` / `g1` / `g3` probes when T-P0-36 lands: once a catch elaborates, a catch over `apply(check, x)` whose union omits `check`'s thrown type is the shape to check against Node.

## Handoff log

### 2026-11-30T05:10Z · wf9-impl-T-P0-50 · in-progress → review
- Did: both throw summaries (`refineThrowEffects` in `effects.ts`, `analyzeThrownTypes` in `throws.ts`) now count a function VALUE **where it is named**, through one shared rule `functionValueThrows` (`effects.ts`) applied in the total visitor: (a) a same-program function used as a value anywhere (`xs.map(check)`, `apply(check, x)`, `{ h: check }`, `return check`) is an edge to that function (its thrown types flow in through the fixpoint); (b) a constant that may hold a function (function-typed, or any non-primitive type), read or called, is an edge to the constant, and constants are now nodes of both fixpoints (facts = the walk of their initialiser; `thrownByFn` carries them, never written back); (c) a lambda literal stays walked in place; (d) a `v:` function value naming no program declaration throws `unknown`.
- **Deviation (for the reviewer): a call through a function-typed LOCAL (parameter, `let`, lambda/catch/loop binding) or a record field is PARAMETRIC and is NOT counted as `unknown`**, contrary to the Deliverables' literal "count both shapes as throwing an unknown value". Evidence: the literal rule was implemented first (commit 2686bc88) and broke 19 translator tests in 11 files (`zero-arg-call`, `rest-params`, `record-fn-field-error-type`, `constant-calls-function`, `constant-initialiser-17`, `constant-names-function`, `cross-module-ref`, `flow-conversions`, `callee-option-unwrap`, `void-discards-option-void`, `call-callee-guard`) plus `front/test/optional-call-lowering.test.ts`: every higher-order function lost its generic `{ε : Type}` (forced to `TslValue`), every function that also throws a known type became TSL-E240, and constants calling a higher-order function became TSL-E502. The translator's design types a function-typed local under the declaration's own `ε` (`funs.ts` `errorTypeOf`, `program.ts` `carriesLocalFunction`), so the value's throw is carried by whoever supplies the value; counting it at the naming site (rule a/b) is that same contract, sound (every function value originates at a named function, a constant, a lambda literal or an external) and precise. The Goal (the summaries no longer miss a function value's throw) and ADR-EL-012 are kept; the two Goal shapes are closed at their source: shape (2) directly, shape (1) at the caller that names the value.
- Deliverable 1 (consumer probe; scratch `.tmp/probe50`, `.tmp/probe50c`, not committed): extract → `translate()` → `lake env lean` (`processToolchain().elaborate`) vs Node.
  - main: `g7 = (x) => apply(check, x)` and `mapCheck = (xs) => xs.map(check).length` (check throws a declared `{ code: 1 }`) fail to elaborate (Application type mismatch `JsResult Record_RecordCode…` vs `JsResult ε …`): loud, as the T-P0-41 reviewer recorded. No silent wrong meaning found, so no phase-exit `depends_on` was added.
  - branch: `g7`, `mapCheck` get `throws = Record_RecordCode`, elaborate (LEAN exit 0), and agree with Node: `g7 5` → `.ok 5` / Node `{ok:5}`; `g7 (-1)` → `.error (thrown {code:=1})` / Node throws `{code:1}`; `mapCheck [1,-1]` → `.error {code:=1}` / Node throws `{code:1}`; `mapCheck [1]` → `.ok 1` / Node `1`; `g8 5 (ε := Empty)` (apply(ok)) stays generic → `.ok 6` / Node `6`.
  - `guarded = (f) => try { return f() } catch { return 0 }`: accepted on main and on the branch (parametric: thrown union `[]`, no TSL-E239); the catch emission itself still cannot elaborate until T-P0-36 lands (unchanged). A constant naming a declared-type thrower (`PICK = ON ? check : ok`) is emitted `JsNum → JsResult TslValue JsNum` and its reader fails loudly on main and on the branch (a translator limitation, not this task; the reader's summary is now `throws = Record_RecordCode` instead of `null`).
- Census (scratch script `.tmp/probe50/census50.ts`: every `tsconfig.json` under `packages/{front,translate,cli,drt}/test/fixtures` and `fixtures/`, 248 projects, 2543 rows, main vs branch): exactly 5 functions changed, all from `null/false` to throwing, all correct — `callee-option-unwrap#throwPresent` (7), `#tryPresent` (7), `#voidArgPresent` (3), `record-fn-field-error-type#fieldThrows` (7), `constant-calls-function/library-impure#viaValue` (unknown: `apply(roll)`, roll calls `Math.random`). No TSL-E239/E240 diagnostic changed. TSIR goldens: no corpus function names a function value, so **no golden changes** (the `fixtures/golden/tsir/*.tsir.json` touch stays unused; digest R3 not triggered).
- Acceptance / gates (worktree `../tsl-T-P0-50`, branch tip ffbc6e25 + this commit):
  - `pnpm vitest run packages/front/test/throws.test.ts packages/front/test/effects-trust.test.ts packages/front/test/tsir-walk.test.ts packages/front/test/optional-call-lowering.test.ts` → 4 files, 1074 passed
  - `pnpm vitest run packages/front` → 90 files, 6690 passed
  - `pnpm vitest run packages/translate` → 90 files, 1054 passed (load avg ~19-21)
  - new tests over every `stmtPositions` / `exprPositions` entry: 7 throwing shapes (typed) + 4 (boolean), exact unions, controls (parametric local, field, lambda literal, non-throwing function and constant, primitive constant), catch policy; on main's `effects.ts`/`throws.ts` → 694 of 854 fail
  - mutations (all killed): M1 drop the value-`var` rule → 633 fail; M2 constant callee not an edge → 191; M3 local callee counted unknown → 260; M4 primitive constant read counted → 1; M5 no constant nodes in `throws.ts` → 258; M6 no constant nodes in `effects.ts` → 61
  - `pnpm typecheck:packages` → exit 0
  - `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`
  - `node scripts/check-plan.mjs` → exit 0, 527 tasks valid (1 warning: stale tracker on a branch, by design)
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → 50 goldens byte-identical (run twice: identical)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 135 corpus files byte-identical
  - `git diff --stat main...HEAD` → only `packages/front/src/{effects,throws}.ts`, `packages/front/test/{effects-trust,throws}.test.ts` and this task file; no tracker change
  - full `pnpm check`: not run (not required by §7: no scripts/**, config, lockfile or schema change); `baseline-only`: n/a for the implementer
- Open: (1) the throw-path rule in `ownership/params.ts` (T-P0-41) still treats every local-callee call as throwing on its own; it now also reads the refined summaries, so it is at least as strict; aligning it with the parametric rule is not needed for soundness. (2) The catch consumer over a parametric call should be re-probed against Node when T-P0-36 makes a catch elaborate.

### 2026-11-30T04:10Z · wf9-rev-T-P0-50 · review → done
- Reviewed (§9 order) branch `tsl/T-P0-50-throw-summary-function-values`, rebased onto `main` 3256a8c6 (full run) and then onto b7575aec (T-OUT-14 merged after the full run; see below).
- Step 1 (diff): only `packages/front/src/{effects,throws}.ts`, `packages/front/test/{effects-trust,throws}.test.ts` and this file; all in `touches`. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. No `spec/` change, no CCR needed.
- **Deviation judged: accepted.** Reproduced the evidence independently: mutant R1 (a call through an `l:` local counted `unknown`, i.e. the Deliverables' literal rule) makes `pnpm vitest run packages/translate packages/front/test/optional-call-lowering.test.ts` fail 24 tests in 14 files (callee-option-unwrap, constant-calls-function, constant-initialiser-17, cross-module-ref, flow-conversions, record-fn-field-error-type, rest-params, void-discards-option-void, zero-arg-call, call-callee-guard, optional-call-lowering, plus capture-read / name-capture / switch-default-only under load). The translator types a function-typed local under the caller's own `ε`, so counting the throw where the value is named is the matching contract. Independent soundness probes (extract, `.tmp/rv50`, not committed): a function value through an aliased function type (`const aliased: H`), a `function` declaration, a function of another module (`apply(remoteCheck, x)`), a function returned by a function (`mk()` then call), a `H | undefined` constant, an array constant `[check]`, `let f = …; f = check`, a `for … of [check]` binding, `[check].map((f) => f(x))`, a lambda calling a thrower: every one is throwing with the exact type. Shapes that could escape are already refused upstream: a parameter default (`f: H = check`, TSL-E230), a record-field callee (TSL-E214), a conditional callee expression (TSL-E213). Constants as nodes: accepted (a §6.3 widening inside `touches`, same Goal).
- Step 2 (acceptance, re-run): `pnpm vitest run packages/front/test/throws.test.ts packages/front/test/effects-trust.test.ts packages/front/test/tsir-walk.test.ts packages/front/test/optional-call-lowering.test.ts` → 4 files, 1074 passed. Census re-done with my own script (`.tmp/rv50/thr.ts`, 248 tsconfig projects, 2549 rows; main's `effects.ts`/`throws.ts` vs the branch's) → exactly the 5 functions the implementer listed change (`callee-option-unwrap#throwPresent`/`#tryPresent`/`#voidArgPresent`, `record-fn-field-error-type#fieldThrows`, `constant-calls-function/library-impure#viaValue`), all null → throwing; no TSL-E239/E240 diagnostic changed. Deliverable 1 (no silent wrong meaning on main) not re-probed in Lean; it matches the T-P0-41 reviewer probe, and the full run covers the 5 changed functions' real-Lean vs Node tests.
- Step 3 (mutations, killed count over the two test files, 854 tests): R1 local callee → unknown: 260 fail; R2 function value not an edge: 633; R3 constant read never counted: 192; R4 primitive constant read counted: 1; R5 unknown `v:` function value silent: 1; R6 no constant nodes in `effects.ts`: 61; R8 constant callee → unknown: 132; R9 no constant nodes in `throws.ts`: 258; R10 `throws.ts` drops the unknown site: 2. **Survivor R7**: dropping the `expr.type.k === "fn"` guard on a `var` naming a same-program function (effects.ts `functionValueThrows`) changes nothing; a census of every such `var` over all 248 fixture projects found none that is not `fn`-typed, so it is equivalent on every program the repository holds (nit, not blocking: the guard can only drop an edge, never add a false one).
- Step 4 (cheap gates): `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → 0; `gen-tsir-goldens.mjs --check` → 50 byte-identical; `gen-corpus-lean.mjs --check` → 135 byte-identical.
- Step 5: R4: the only listed regenerated artifact (`fixtures/golden/tsir/*.tsir.json`) is byte-identical after the rebase (generator `--check`); the digest is not listed and its inputs are unchanged. Full `pnpm check` once on the rebased tree 1df9f635 (main 3256a8c6): exit 0, `run-check: all steps passed`; vitest 3 failed | 11659 passed, the 3 failures being the KNOWN-FAILURE `evaluate-decision.differential` tests. **baseline-only: yes.** Load ~20-35 during the run.
- Main moved after the full run (T-OUT-14: `packages/translate/src/expr.ts`, a translate test, `vitest.config.ts` SPAWNING_TESTS line; not the front package). Rebased onto b7575aec and re-ran what those commits can affect: both generators `--check` byte-identical, `pnpm typecheck:packages` → 0, `pnpm vitest run packages/translate packages/front/test/throws.test.ts packages/front/test/effects-trust.test.ts` → 93 files, 1913 passed (load ~25).
- Open (carried): the implementer's two open points stand (params.ts throw-path alignment, not needed for soundness; re-probe the catch over a parametric call against Node once T-P0-36 lands).
