---
id: T-FLOW-18
title: "Explicit type arguments and declared return types of Effect.gen blocks are flow sites: `Effect.gen<never, Len>(function* () { return xs })` is related, converted, or refused with a located code"
phase: FLOW
lane: front
status: done
owner: impl-flow18
claimed_at: 2026-10-10T18:39Z
size: M
priority: critical-path
depends_on: [T-FLOW-08, T-FLOW-11, T-FLOW-13, T-FLOW-17, T-CHK-13, T-BLT-06]
human_gate: null
touches:
  - "packages/front/src/lower/gen.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/tsir/src/flows.ts"
  - "packages/front/test/gen-type-arguments.test.ts"
  - "packages/front/test/fixtures/gen-type-arguments/**"
  - "packages/translate/test/gen-type-arguments.test.ts"
  - "packages/translate/test/fixtures/gen-type-arguments/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-229
decision: [D-02, D-10]
findings: [C01.14]
fulfils: []
relates: [T-FLOW-08, T-FLOW-11, T-FLOW-06, T-FLOW-16, T-FLOW-03]
---

# T-FLOW-18 — Explicit type arguments of `Effect.gen` are flow sites

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-FLOW-08 review, `[claude-filer18]`. The hole pre-dates T-FLOW-08 and is unchanged by it. Priority `critical-path` (soundness: a silent wrong or ill-typed translation).

> **Why a new task and not an extension (read of the FLOW epic).** T-FLOW-11 makes the relation total over the *residual parameters of an opaque call* (arguments flowing into a resolved signature). T-FLOW-06 supplies library callback facts and T-FLOW-16 is the `x as T` option unwrap. None of them owns a flow whose target is a type the *author wrote on the gen call* (explicit `<A, E, R>` type arguments or a declared return type of the generator): that target is not a parameter of any resolved signature. T-FLOW-11's owner scope and touches (`call-flows.ts` relation) would have to grow a second kind of site and its fixtures; keeping it separate keeps T-FLOW-11's mutation proof about parameters. The two are ordered, not merged.

> **Ordering (V8).** `call-flows.ts`: T-FLOW-08 (claimed), T-FLOW-11, T-FLOW-13, T-CHK-13. `lower/gen.ts`: T-FLOW-08, T-BLT-06. `packages/tsir/src/flows.ts`: T-FLOW-17. All explicit `depends_on` edges. `adapters/effect.ts` is not edited here (the gen type-argument read goes through the existing adapter queries; a missing one is a PROTOCOL §6.3 amendment).

## Goal
For `Effect.gen<R, E, A>(function* () { … })` (any explicit type arguments) and for a generator whose return type is declared, the value returned by the block and the yielded effects' error/requirement types are *flow sites* against the declared type: the library relation and R-Exact check them like a call argument, and a mismatch is either converted at the translator's conversion point or refused with a located code. Today `Effect.gen<never, Len>(function* () { return xs })` with `xs: ReadonlyArray<number>` and `Len` a record type is checked by neither the library relation nor exactness, because explicit type arguments of `Effect.gen` are not enumerated as flow sites; the translation is accepted and the Lean is ill-typed or silently wrong.

## Why
- **C01.14.** The flow enumeration (T-FLOW-03) and the opaque relation (T-FLOW-08/11) cover argument-to-parameter, return, assignment and initialiser sites. The author-declared target of a gen block is none of these, so a structural mismatch (array vs record, `ReadonlyArray<number>` vs a `{ length: number }` shape) passes unseen. The same relation that checks `return xs` in an ordinary function with a declared return type must apply here (soundness, D-02: one home for flow positions).
- Verified at filing by the reviewer: the program above is accepted by the front end and neither the exactness pass nor the library relation reports a site.

## Findings addressed
- **C01.14:** closed.

## Decision
- **D-02:** a new flow position is added in the one home (the flow enumeration/relation), not in `gen.ts`'s own check.
- **D-10 §6–§8:** V8 order on `call-flows.ts` and `gen.ts` as listed.

## Read first
- `packages/front/src/lower/gen.ts` (how the gen block, its return and its explicit type arguments are lowered), `packages/front/src/lower/call-flows.ts` (`lowerOpaqueCall`, the relation T-FLOW-08/11 own).
- `packages/tsir/src/flows.ts` and the T-FLOW-03 enumeration: whether a gen-return site is a new `FlowSite` kind or reuses the return site of the enclosing function.
- T-FLOW-08, T-FLOW-11 handoffs (what the relation refuses and with which code), spec 008 for the refusal-code rows (a new code needs a CCR; prefer an existing located code).
- `packages/front/test/lower-gen.test.ts`, `packages/front/test/adapter-effect.test.ts`.

## Deliverables
1. **Site enumeration.** Explicit type arguments of `Effect.gen` (and the declared return type of the generator function) produce a flow site per position: the block's return value against `A`, each yielded failure against `E`, each requirement against `R`. The site kind is added to the one flow enumeration.
2. **Relation.** The site goes through the same library relation and R-Exact as a call argument: related, converted at the conversion point, or refused with a located code naming the declared type and the returned type. No unrelated site is silently accepted.
3. **Refusal or conversion, decided and recorded.** For each row of the table, either a conversion (when the translator's conversion point already handles the pair) or a located refusal (existing code preferred; a new code needs a CCR, reserved in the claim commit).
4. **Node-vs-Lean rows** (`packages/translate/test/gen-type-arguments.test.ts`, through `lean()` from `support/lean-probe.ts`): every accepted/converted row has a `#guard` whose expected value is computed fresh by importing the fixture on Node; every refused row has the located code asserted. A control row (the declared type swapped for a compatible one) must be accepted.
5. **Front fixtures and tests** (`gen-type-arguments.test.ts`, `fixtures/gen-type-arguments/`): one declaration per row.

### Row table
| Row | Declaration | Expectation |
|---|---|---|
| the hole | `Effect.gen<never, Len>(function* () { return xs })`, `xs: ReadonlyArray<number>`, `Len` a record | located refusal (or converted), never accepted silently |
| matching A | `Effect.gen<never, never, number>(function* () { return 1 })` | accepted, unchanged |
| widening | declared `A = ReadonlyArray<number>` returning `number[]` | accepted/converted exactly as for a call argument |
| narrowing | declared `A = number[]` returning `ReadonlyArray<number>` | per the relation (refused as an argument would be) |
| error type | `Effect.gen<never, Len>` whose body yields a failure of another shape | located refusal |
| requirement type | explicit `R` that the body's yields do not satisfy | per the relation |
| no explicit args | `Effect.gen(function* () { return xs })` | unchanged (inference) |
| declared generator return type | `function* (): Generator<…, number[]>` returning `ReadonlyArray<number>` | same as the explicit-args row |
| nested gen | gen inside gen with explicit args | each block checked once |
| opaque return | block returns a call whose result is opaque | related through T-FLOW-08's relation, not double-reported |

## Instructions
1. On `main` (after T-FLOW-08, T-FLOW-11), write the fixtures first and show the hole row accepted with the Lean ill-typed or wrong (record in the handoff; this is the proof the defect is real and the accepted-wrongly set).
2. Add the site enumeration, then the relation call, then the conversion/refusal.
3. Node-vs-Lean rows; front rows; the full front and translate suites.
4. Regenerate goldens/corpus/digest only if a fixture under `fixtures/apps` is affected (D-11 order; explain every delta); the census delta is listed.
5. Mutation proof, each restored: (a) drop the gen site from the enumeration -> the hole row is accepted again (test fails); (b) skip the relation call for the new site -> the mismatch rows pass silently; (c) make the refusal location-less -> the located-code assertion fails; (d) enumerate the site twice -> the nested/opaque-return rows report duplicates; (e) exempt the declared-return-type form -> that row fails.

## Tests replaced (deleted / moved)
- **New at the interface:** `gen-type-arguments.test.ts` (front, translate).
- **Deleted (waste):** none expected; any case in `lower-gen.test.ts` that pins explicit type arguments as ignored is replaced.
- **Kept unchanged (regression guards):** `lower-gen.test.ts`, `adapter-effect.test.ts`, `opaque-call-guard.test.ts` (T-FLOW-08), the panic sweep, goldens and corpus freshness gates.

## Acceptance criteria
- [x] Before the change the hole row is accepted (recorded); after, `pnpm vitest run packages/front/test/gen-type-arguments.test.ts` passes with a located refusal or conversion for it.
- [x] Node-vs-Lean: `pnpm vitest run packages/translate/test/gen-type-arguments.test.ts` passes; every `#guard` holds against fresh Node values; the control row is accepted.
- [x] The flow enumeration lists the new site kind in one place: `rg -n "gen" packages/tsir/src/flows.ts` shows it; no private check in `gen.ts` duplicates the relation.
- [x] Mutation proof of Instruction 5 recorded, all mutated lines restored.
- [x] `lower-gen.test.ts`, `adapter-effect.test.ts`, `opaque-call-guard.test.ts` and `pnpm vitest run packages/front packages/translate` pass.
- [x] If a new refusal code was added: CCR-backed spec 008 row and `check-ccr.mjs` exit 0; else none.
- [x] `gen-tsir-goldens --check` and `gen-corpus-lean --check` byte-identical (or regenerated in order and explained); digest claims part unchanged or justified.
- [x] `node scripts/check-front-hygiene.mjs` exits 0; `node scripts/check-plan.mjs` exits 0.

## Handoff log

### 2026-10-10T20:20Z · impl-flow18 · claimed → review
- Did: the return of an `Effect.gen` block is a flow site at the block's success channel `A`. `packages/tsir/src/flows.ts` (the one home): a `genBlock` whose enclosing result is `Effect<A, E, R>` (model `pkg:effect/Effect#Effect`, three arguments; the calling type of the lambda the front end builds) sets the context result to `A` (`genBlockContext`); any other result keeps the surrounding context, the thrown type is unchanged. Before, a `return` inside the block was enumerated against the lambda's result (the Effect type itself), which no relation takes apart, so the declared success type (explicit `Effect.gen<never, Len>`, declared generator return type `Generator<never, Len>`, and the function-contextual form) was seen by neither exactness nor the library relation. After: R-Exact reads the site and refuses an array landing at a record with a located TSL-E305 (same message as `function f(xs): Len { return xs }`), a widening to a narrower record converts at the conversion point (`targetOf` is the declared record). `gen.ts` and `call-flows.ts` are NOT edited (the lowering already types the block from the checker call type; no private check was added to `gen.ts`). The error and requirement channels are exact-embedding checks that already exist (`embedsError` / `embedsRequirements`, TSL-E405), not data positions; rows pin them (including a requirement mismatch TypeScript accepts as a structural subtype).
- The hole before the change (recorded; test-only `keepEffectComputations`, exactness run over the lowered program): `hole`, `declaredReturn`, `nested`, `opaqueIntoRecord`, `branches` were `extracted` with zero exactness findings; after: TSL-E305 on each (control run: `git checkout` of `flows.ts` alone: 13 of the new front tests fail, the 16 control/accepted rows still pass).
- Important limit, stated plainly: production extraction withholds every Effect computation (TSL-E400) and the translator refuses the block owner (TSL-E500, `the library call pkg:effect/Effect#gen has no facade row`), so no Lean exists for a gen block (T-P5-03b). The task's "Lean is ill-typed or wrong" cannot be reproduced for a gen block; the hole is a defect of the enumeration that T-P5-03b would have exposed. Node-vs-Lean (`packages/translate/test/gen-type-arguments.test.ts`, `lean()` from `support/lean-probe.ts`, 13 rows, `#guard` values from a fresh import of `fixtures/gen-type-arguments/input.ts` on Node) therefore runs the PLAIN-FUNCTION TWINS (same body, the declared type on the function result: matching, widening, narrowing, control, excessField converted, recordIntoLen) in the real Lean compiler (a wrong guard fails it: verified), the refused twins (`hole`, `opaqueIntoRecord`) are refused TSL-E305 with Node shown (`{...xs}` has no `length`), and each gen row in `blocks.ts` is pinned to its twin: accepted/refused alike, refused ones carry the SAME exactness message, the translator refuses the accepted ones located TSL-E500 and emits nothing. When T-P5-03b emits blocks, add `blocks.ts` rows to the `#guard` list.
- Row table: hole -> TSL-E305; matching A, widening, control, no explicit args (inferred), declared generator return type (refused when Len, `declaredReturn`), nested gen (each block once: inner at Len, outer at number), opaque return (`xs.slice(0)` into Len: one site, one finding), excess optional field (converted, `targetOf` = Rule), narrowing (`number[]` source: TS rejects the readonly-to-mutable direction, so the row declares `number[]` returned from `number[]`), error type -> TSL-E405, requirement subset/same accepted, requirement mismatch -> TSL-E405, function-contextual `Effect.Effect<Len>` (already refused through the lib type argument, pinned). Also probed and already refused: `Effect.succeed<Len>(xs)`, `Effect.sync<Len>(() => xs)`, `Effect.fail<Len>(xs)` (TSL-E305, the T-FLOW-08/11 relation): no other explicit-type-argument hole found.
- Acceptance:
  - `pnpm vitest run packages/front/test/gen-type-arguments.test.ts` -> 31 passed (front); `pnpm vitest run packages/translate/test/gen-type-arguments.test.ts` -> 4 passed (Lean: real compiler, exit 0).
  - `pnpm vitest run packages/front packages/translate packages/tsir` -> 172 files, 7269 tests passed (includes `lower-gen`, `adapter-effect`, `opaque-call-guard`, the panic sweep, `tsir/flows*`).
  - `pnpm typecheck:packages` 0; `check-front-hygiene` 0; `check-plan` 0 (499 tasks); `spec/scripts/check-registries|check-links|check-ccr` 0 (CCR-EL-229); five `gen-*.mjs --check` 0 (48 TSIR goldens and 129 corpus files byte-identical, so the digest inputs did not move; no regeneration, D-11 not engaged).
  - `rg -n "genBlock|gen" packages/tsir/src/flows.ts` shows the one site (`genBlockContext`); `rg -n "genBlock" packages/front/src/lower/gen.ts` unchanged.
  - Full `pnpm check` on the final tree (branch rebased on main at the plan commit adding the T-PIPE-07 edge): `run-check: all steps passed`, 89 steps, exactly 3 KNOWN-FAILURE `evaluate-decision.differential` lines, 283 test files passed, 3 known failed; no load-only timeouts occurred.
- Mutations (14, runner `mut18.py`, each restored; ran the two new test files, which include the Lean rows): ALL KILLED. M1 genBlock context line dropped (14 failing), M2 block result `E`, M3 block result `R`, M4 any lib of three arguments is an Effect (non-Effect synthetic), M5 block thrown `undefined`, M6 arity unchecked (1-arg Effect synthetic), M7 block enumerated twice (duplicate sites, 9), M8 a lambda keeps the enclosing result (nested callback), M9 `embedsError` always true, M10 `embedsRequirements` always true (needed the `requirementMismatch` row: first run it SURVIVED, row added, then KILLED), M11 `enterGenBlock` skipped (E405 row), M12 a late TSL-E305 refusal writes no diagnostic (located assertion), M13 the translator's no-facade-row code changed, M14 Effect model id typo. Survivors: none. The task's mutation (e) "exempt the declared return type form" has no separate line: that form reaches the same enumeration through the checker's call type, so M1/M14 kill its row (`declaredReturn`).
- Files outside the original `touches` (PROTOCOL 6.3): `spec/components/005-tsir-v0.md` (rev 1.18, section 6.1 Context: the `genBlock` rule) and `spec/README.md` (rev 1.228) under CCR-EL-229 (reserved in a plan commit on main after the claim; `ccr` was null at the claim); `vitest.config.ts` (one SPAWNING_TESTS line: the translate test starts the real Lean, rule (d) of `tests/vitest-projects.test.ts`). V8: `vitest.config.ts` overlapped T-TRK-14/16/29, T-BLT-21 and T-PIPE-07 (all todo); resolved by a plan commit adding `T-FLOW-18` to the `depends_on` of T-PIPE-07 (the others depend on it transitively). No tracker edits on this branch.
- Open: none filed. Recorded, not a task: Lean emission of gen blocks belongs to T-P5-03b; its owner adds the `blocks.ts` rows to the Node-vs-Lean list.
- Next: reviewer: rebase on main, re-run the three generators `--check` (unchanged), `pnpm check`; mutation runner is `mut18.py` in the task scratch.

### 2026-10-10T21:40Z · reviewer-flow18 · review → done
- Verdict: approved, merged after fixes to the tests (no change to flows.ts). Rebased onto main 216e1649 (plan commits only: no conflicts; CCR-EL-229 unique across spec/README, task files and `ccr:` fields; 005 rev 1.18 and spec README 1.228 unchanged by the rebase).
- Premise check (adversarial, throwaway probes, removed): every position the extractor lets an `Effect.gen` through (arrow function, module constant, class method, nested gen via `yield*`, gen inside a callback, inside an object field, inside a returned closure) is refused TSL-E400 in production (the gate runs in `lowerFunctionLikeBound` and on constant initialisers; `Effect.gen(this, …)` and `Effect.fn` and pipe chains refuse TSL-E401, `Layer.effect` TSL-E402); with the test-only `keepEffectComputations` every one of them is extracted and, with the fix, each array-into-`Len` return is refused TSL-E305. `Effect#gen` is the only `block-owner` registry entry, so `genBlock` is built in one place (`lower/gen.ts`). So the implementer's limit holds: no gen-block Lean exists in production; the fix is at the right level (the one enumeration, `flows.ts`), and the defect would have surfaced at T-P5-03b.
- Soundness of the return target: `genBlockContext` resolves the lambda result (alias refs included), requires model `pkg:effect/Effect#Effect` with three arguments, takes `A`; anything else (Layer, a sibling lib type, a short argument list, no enclosing result) keeps the surrounding context; the thrown type is unchanged.
- Gaps found in the tests and fixed in this review (all were SURVIVING mutants): alias-resolution of the lambda result (new synthetic test, alias ref to an Effect), the no-enclosing-result guard (new synthetic test, a `genBlock` in a constant), the model check by name (a sibling `Effect#Exit` lib type with three arguments added to the non-Effect row), `embedsError` accepting `never` into a declared error (new row `errorWiden`, accepted), `embedsRequirements` `every` vs `some` (new row `requirementTooMany`, refused TSL-E405: requirement records are keyed by service, so the old `requirementMismatch` row did not tell them apart).
- Mutations by the reviewer (18, beyond the implementer's 14): R1 no alias resolve, R2 thrown = E, R3 guard dropped, R4 model by `includes`, R5 `shape.k` unchecked (equivalent mutant: `model` is undefined on a non-lib, same verdict), R6 context also set at `return`, R7 A wrapped as option, R8 exactness ignores sites below an argument, R9 `embedsError` without `never`, R10 `embedsRequirements` every->some, R11 `embedsRequirements` without `never`, R12 channel check off in `gen.ts`, R13 block keeps the parent, R14 arity `< 1`, R15 sites never emitted in a block, and three test-side mutations (hole twin made compatible, declaredReturn twin made compatible, a wrong Lean guard). First run: R1, R3, R4, R9, R10 survived; after the added rows all killed except R5 (equivalent). Control: with `flows.ts` reverted to main, 13 of the 31 original front tests fail.
- Acceptance (reviewer, rebased tree; main then moved by plan-only commits, re-rebased, only `check-plan` (502 tasks valid) and the three spec checks re-run, all exit 0): `pnpm vitest run packages/front/test/gen-type-arguments.test.ts packages/translate/test/gen-type-arguments.test.ts` -> 38 passed (34 front incl. 3 new synthetic tests + 2 new rows, 4 translate with real Lean); `packages/tsir` 1720 passed; `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan` 0; five `gen-*.mjs --check` 0; `spec/scripts/check-registries|check-links|check-ccr` 0; CCR-EL-229 unique across spec and task files; V8 edge T-PIPE-07 -> T-FLOW-18 valid, no cycle. Census (`tsl-census.mjs`, qadi.json) byte-identical branch vs main (`cmp` exit 0; committed qadi.json restored, stale = T-TRK-29). Full `pnpm check` on the final tree (before the plan-only rebase): `run-check: all steps passed`, exit 0, 284 test files, 9231 tests passed, 3 failed = exactly the 3 KNOWN-FAILURE `evaluate-decision.differential` lines (baseline-only: yes); no load-only timeouts occurred (PROTOCOL 11.10 not needed).
- Unfiled gaps: none. Recorded: Lean emission of gen blocks stays with T-P5-03b.
