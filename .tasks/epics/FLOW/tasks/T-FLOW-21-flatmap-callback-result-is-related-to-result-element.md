---
id: T-FLOW-21
title: "Exactness relates a flatMap callback result (T | readonly T[]) to the result element"
phase: FLOW
lane: front
status: done
owner: impl-flow21
claimed_at: 2026-10-11T03:12:44Z
size: M
priority: critical-path
depends_on: [T-FLOW-06, T-P2-57, T-BLT-07, T-BLT-08, T-OUT-05, T-SRC-04, T-P3-13]
human_gate: null
touches:
  - "packages/front/src/ownership/exact.ts"
  - "packages/tsir/src/builtins/flow-facts.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/front/test/fixtures/ownership-exact/**"
  - "packages/tsir/src/flows.ts"
  - "packages/tsir/test/builtins-flow-facts.test.ts"
  - "packages/translate/test/flatmap-result.test.ts"
  - "packages/translate/test/fixtures/flatmap-result/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02, D-03]
findings: [C01.15]
fulfils: []
relates: [T-FLOW-04, T-FLOW-06, T-FLOW-11, T-BLT-02]
---

# T-FLOW-21 — the flatMap callback result lands in the result element

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-FLOW-06 reviewer's report (`[claude-filer21]`). Pre-existing on main; T-FLOW-06 is claimed and is not amended: this task depends on it (V8/V10, it edits the same `exact.ts`).

> **Amended 2026-10-05 (filer, stale text only; intent unchanged):** `wideningFlows`/`lambdaResults` were deleted (T-FLOW-04, T-FLOW-13). Flow sites now come from `programFlows` (`packages/tsir/src/flows.ts`, library callback relations from `packages/tsir/src/builtins/flow-facts.ts`, calls lowered through `packages/front/src/lower/call-flows.ts`) and `exact.ts` only checks each `FlowSite`. "Relate the callback result to `R.elem`" therefore means: the `flatMap` callback's result site (currently `callback.result` for a `spread` callback, flow-facts.ts:67-68) must carry the arm-by-arm relation to the result element, so that `exact.ts`'s existing `missingOnWidening`/`nonRecordFlow` checks see it. Add `flow-facts.ts` to the files you edit if the relation is produced there.

## Goal
`rs.flatMap<NotedRule>((r) => [r])`, `rs.flatMap<NotedRule>((r) => others)` (`others: Rule[]`) and `rs.flatMap<NotedRule>((r) => r)` with `rs: Rule[]` are each either refused with the widening code exactness uses for a record flow, or converted so the emitted Lean elaborates. None is accepted silently.

## Why
The `flatMap` callback result keeps the callback's own declared type and is never related to the result element: the front reports the call `extracted`, the translator reports it `emitted`, and the emitted Lean fails to elaborate (`.note` on an unknown type). The failure is loud (not a wrong value), but it is a real hole in the widening check (C01.15). T-BLT-02 gave the `flatMap` callback `spread: "arrayOrElement"` and removed the `map` result-element rule for it (`exact.ts`, T-FLOW-04 table row "element callbacks"): a `flatMap` result is `T | readonly T[]`, flattened one level, and nothing relates either arm to the explicit result element `T`. TSIR cannot express `T | T[]` as a calling result, so the fix is in exactness (`packages/front/src/ownership/exact.ts`), not the translator.

## Findings addressed
- **C01.15** (new): closed by relating the callback result, arm by arm, to the result element.

## Decision
- D-02 (flow sites are related in exactness, one rule per position) and D-03 (the catalogue's `spread: "arrayOrElement"` fact says which callbacks flatten). No new decision.

## Read first
- `packages/front/src/lower/call-flows.ts` (the call's flow relation, T-FLOW-11) and `packages/tsir/src/builtins/flow-facts.ts` (the element-callback case: `resultElement` for `map`, the callback's own declared result otherwise, and `spread: "arrayOrElement"`), and `packages/front/src/ownership/exact.ts` (`R-Exact` over `programFlows`: `missingOnWidening`/`nonRecordFlow` at every `FlowSite`). `wideningFlows` and `lambdaResults` were deleted by T-FLOW-04/T-FLOW-13 and no longer exist.
- `packages/tsir/src/builtins/**` `flatMap` row (`CallbackFlow.spread`), `.tasks/epics/FLOW/tasks/T-FLOW-04-*.md` (the element-callbacks table row) and T-FLOW-06 (its handoff, once it lands: it edits the same function).
- `packages/front/test/ownership-exact.test.ts` and `fixtures/ownership-exact/`.

## Deliverables
- In exactness: for a callback whose catalogue flow has `spread: "arrayOrElement"`, relate the callback result type to the call's result element `R.elem`: if the result type is an array (or tuple) relate its element to `R.elem`; otherwise relate the result type itself to `R.elem`. A union result is related arm by arm. Reuse the existing flow relation (the same widening verdict and code as a `map` result), do not add a second one.
- Tests in `ownership-exact.test.ts` with fixtures: (1) `rs.flatMap<NotedRule>((r) => [r])`, (2) `rs.flatMap<NotedRule>((r) => others)` (`others: Rule[]`), (3) `rs.flatMap<NotedRule>((r) => r)` with `rs: Rule[]` (a non-array arm), each refused or converted; (4) controls that stay accepted and unchanged: `rs.flatMap((r) => [r])` (result element is `Rule`), `rs.flatMap<Rule>((r) => [r, r])`, `flatMap` over primitives, and a callback returning `readonly Rule[]`.
- If the chosen outcome is conversion rather than refusal, state in the handoff why the emitted Lean for each shape elaborates and `#guard`s against Node; otherwise the refusal code and message name `flatMap`.

## Interface
No new exports. Exactness refuses (or converts) a call it accepted before; goldens may move only if a fixture used such a call (none expected).

## Instructions
1. Reproduce the three shapes on main: extraction reports `extracted`, the translator `emitted`, `lake` fails.
2. Implement the relation; run the new tests green and the existing `ownership-exact.test.ts` unchanged.
3. Run `node scripts/gen-tsir-goldens.mjs --check` and `gen-corpus-lean.mjs --check` (expected no change; justify any).

## Tests replaced (deleted / moved)
- **New at the interface:** the three-shape refusal cases and the controls above.
- **Deleted:** none. **Kept unchanged:** the T-BLT-02 `library-callback-facts.test.ts` flatMap case (calling type result is the callback's `Rec[]`).

## Acceptance criteria
- [x] The three shapes are refused (or convert and elaborate) — `pnpm vitest run packages/front/test/ownership-exact.test.ts` passes, the cases named in the handoff.
- [x] Controls unchanged — same command.
- [x] Mutations, killed/survivors reported: (a) drop the new relation for the spread arm; (b) relate only the array arm; (c) relate only the element arm; (d) relate the union's first arm only; (e) re-add `flow.spread !== undefined ||` to the `map` result-element rule (T-BLT-02 M13).
- [x] Cheap gate: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, both generators `--check` exit 0.

## Pitfalls
- A `flatMap` callback may return a non-array value (`T`): flattening is one level and treats it as one element. Do not assume an array.
- Do not edit `packages/translate/**`: the translator cannot see `T | T[]`.
- Explicit `<NotedRule>` is the only way the result element differs from the callback's own element; an inferred call must stay accepted.

## Out of scope
- `flatMap` Lean evaluation (the library call still lowers to an opaque external for several callback shapes): see the BLT README "Known limits".
- Other library callbacks' relation to explicit type arguments: T-FLOW-18, T-FLOW-06.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-11T06:00Z · impl-flow21 · in-progress → review
- Did: the `flatMap` calling type's result is no longer the callback's own declared result: `flattenedResult` (flow-facts.ts) keeps the callback's SHAPE with the call's result element `U` in the landing slot (array → `U[]` with the callback's readonly-ness, tuple → tuple of `U`, any other arm → `U`, an option arm by arm, an alias looked through via the new optional `types` argument of `LibraryFlowFacts.parameterTypes`, which `flows.ts` passes from its context). Exactness then sees the arm as an ordinary function-type result (`missingOnWidening`, the `map` path), so `rs.flatMap<NotedRule>((r) => [r])`, `(r) => others`, `(r) => r` are refused TSL-E305 ("widening of a lambda expression to (Rule, number, Rule[]) => NotedRule[] reads `(result).[].note` ..."). Inferred calls and `U`-equal arms are unchanged (same calling type as before). No `T | T[]` is needed in TSIR.
- Also (scope, needed by the tuple arm, in `exact.ts`): `missingOnWidening` now relates a tuple member by member (tuple to tuple of the same arity, tuple to array). Before, `const u: readonly [NotedRule, NotedRule] = t` with `t: readonly [Rule, Rule]` was accepted by exactness although the translator has no tuple conversion (it refuses the function later with TSL-E512 "has no conversion", probed; not a wrong value). It is refused at exactness now with the widening verdict; no golden or census moves.
- Files outside the original `touches` (amended per §6.3): `packages/tsir/src/flows.ts` (passes `this.context.types`; V8 order added on main by plan commit 55c0fb9c: T-CHK-25 now waits on T-FLOW-21), `packages/tsir/test/builtins-flow-facts.test.ts`, `packages/translate/test/flatmap-result.test.ts`, `packages/translate/test/fixtures/flatmap-result/**`. `packages/translate/src/**` untouched.
- Reproduced on main first (probe `extractProgram` over the fixture): all of `fmArray`, `fmOthers`, `fmElement`, `fmReadonly`, `fmTuple`, `fmBlock`, `fmAlias` were `extracted`; refused now. `fmUnion` (`c ? r : [r]`) is TSL-E103 and an empty array literal TSL-E116 at the lowering, both before and after (TSIR has no `U | U[]`).
- Conversion path (option element): `flatMap<number | undefined>((x) => [x])` / `(x) => x` / `(x) => c ? [x] : undefined` and `flatMap<Rule | undefined>((r) => [r])` are accepted by exactness (no field is filled) and the translator now CONVERTS the callback result (`List.map some`, `some`, `Option.map (List.map some)`; before, the callback kept `List Num` and the external was declared at a different type). Node-vs-real-Lean: `packages/translate/test/flatmap-result.test.ts` runs 100+ rows (numbers, strings, records, record fields, nested flatMap, readonly, tuple arm, empty arrays, option arms; every row `#guard`ed against a fresh Node run of the fixture function). `flatMap` is still an opaque external for these callbacks (BLT README "Known limits"), so the rows run the emitted callback through a stand-in external per signature (`flatMapM`/`mapM` + flatten): what is verified is the emitted callback and its conversions, not a Lean `flatMap` model. A control run with a non-flattening stand-in is rejected by the same probe.
- Acceptance:
  - `pnpm vitest run packages/front/test/ownership-exact.test.ts` -> exit 0, 546 passed (new: 16 refused-shape rows, 8 controls, tuple widening rows, union/empty pins, exact message pin, `missingOnWidening` tuple unit).
  - `pnpm vitest run packages/tsir/test/builtins-flow-facts.test.ts packages/translate/test/flatmap-result.test.ts` -> exit 0.
  - Control (tests fail without the change): with `flows.ts`, `flow-facts.ts`, `exact.ts` restored from main, 23 of the new/updated tests fail (the 6 calling-type rows, the 16 shape/tuple rows, the Lean row), the controls pass either way.
  - Mutations (19 run, 18 killed, 1 equivalent): M1 array arm relates the element only; M2 array arm drops readonly; M3 tuple arm becomes an array; M4 non-array arm keeps the callback result; M5 option arm always the element; M6 option arm drops the option; M7 alias never resolved; M8 relation dropped (spread keeps callback result, = brief (a)); M9 non-array call result relates the call; M10 declarations not passed (`flows.ts`); M12 tuple widening checks the first member only; M13 tuple-into-array not related; M14 tuple-into-tuple not related; M15 tuple arity not checked; M16 stand-in drops the absent option arm; M17 stand-in drops a pair's second member; M18 option arm keeps the callback result; M19 flatMap treated as map (callback result related to the element whole, brief (b)/(c) family). Survivor: M11 (re-add `flow.spread !== undefined ||` to the `map` result-element rule, brief (e)) is EQUIVALENT in this implementation: the spread branch is tested first, so the `map` branch never sees a spread; its observable inverse is M19. Brief (d) "first union arm only" has no TSIR union; the option analogues are M5/M6/M18.
  - `pnpm typecheck:packages` -> exit 0; `node scripts/check-front-hygiene.mjs` -> ok; `node scripts/check-plan.mjs` -> exit 0 (trackers stale on the branch by design); all five `node --experimental-strip-types scripts/gen-*.mjs --check` -> exit 0 (goldens, corpus, grids, tokens, loop examples: no regeneration, so no D-11 order to run and the digest is untouched).
  - Census: `node scripts/tsl-census.mjs` on this branch and on a fresh clean main worktree (same base 55c0fb9c) -> `cmp` of the two `qadi.json` identical; the committed `.reports/tsl/census/qadi.json` was not regenerated (restored with `git checkout` in both worktrees; stale committed file is T-TRK-29).
- Full `pnpm check`: see the entry below.
- Evidence: none. CCR: none (no normative text changed; the refusal is the existing TSL-E305 R-Exact widening verdict).
- Open: (1) `flatMap` Lean evaluation stays an opaque external (out of scope). (2) A lambda is never an "exact" value, so a callback returning a fresh exact literal (`flatMap<NotedRule>((r) => [{ condition, effect }])`) is refused, exactly as the existing `map<NotedRule>((r) => ({ ... }))`; accepting those is a separate lambda-result exactness gap, filed below if it is.

### 2026-10-11T07:55Z · impl-flow21 · review (full check result)
- Did: rebased on main ebbfdf49; ran the one full `pnpm check`. First run FAILED on two of this task's own files (not environmental): `85-extract-callers` (flatmap-result.test.ts imported the untyped `extractProgram`; now `extractTypeValid`), then the vitest ratchet's 2 unexpected failures (`flatmap-result.test.ts` was not in `SPAWNING_TESTS` in vitest.config.ts, added; the fixture local `none` in `emptyLocal` is emitter vocabulary per name-capture T-P2-40, renamed `empty`). Fixed in two commits, re-ran the full check.
- Full `pnpm check` (final run): `run-check: all steps passed`; vitest ratchet `10090 tests, 0 unexpected failure(s), 3 known failure(s) still failing, 0 listed test(s) now passing, 0 listed test(s) missing: OK`. The 3 known failures are the `tests/differential/evaluate-decision.differential.test.ts` rows (`fiber.succeedWith is not a function`, effect version mismatch in ../qadi), listed in the ratchet, unrelated to this task.
- Open: none new; earlier Open items stand.

### 2026-10-11T08:00Z · reviewer-flow21 · review → done
- Verdict: approved. Reviewed the diff against Deliverables/Out of scope/Pitfalls; no tracker edit on the branch; `packages/translate/src/**` untouched.
- Own probes (23 shapes through `extractProgram`, branch vs main source files): tuple, tuple-typed alias, `as [Rule, Rule]`, property-access array (`b.items`), callback passed as a variable, nested `flatMap`, `function` expression body, option-element arm `[r, undefined]`, tuple-to-tuple/array widening in either member, arity mismatch, narrowing (`NotedRule` into `Rule`), same-type tuple, `Rule[][]` inferred: widening shapes flipped extracted -> refused TSL-E305 (p1 p2 p4 p6 p7 p10 p14 p15 p16 p18 p19 p20); everything else byte-identical between main and branch (narrowings, same-type tuples and arrays stay extracted; the shapes already refused on main by other codes keep their codes, e.g. union arm TSL-E103, empty literal TSL-E116, `Rule[][]` inferred TSL-E305 from an unrelated check, same on main). No call previously accepted that should stay accepted is refused.
- Mutations (16 own, beyond the implementer's 19): N1 array arm readonly forced; N2 tuple arm drops a member; N3 changed option arm returns the callback result; N4 unresolved alias lands as the element; N5 tuple-into-tuple uses the first dst member; N6 tuple arity `>=`; N7 tuple loop skips the last member; N8 tuple path label; N9 tuple direction swapped; N11 default arm keeps the callback result; N12 tuple readonly dropped; N13 option wrapper dropped; N14 types passed only for libCall; N15 alias resolution ignored; N16 option equal-arm check inverted: all killed by `builtins-flow-facts.test.ts` + `ownership-exact.test.ts`. N10 (null-result test ordered after the spread test) survives and is equivalent: the only spread row (`flatMap`) has `result: "resultElement"`, never null.
- Control: `exact.ts`, `flow-facts.ts`, `flows.ts` restored from main -> 22 of 578 tests in the two files fail; with the change all pass.
- Checks (on the tree rebased onto main): `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, all five `scripts/gen-*.mjs --check` exit 0; `flatmap-result.test.ts` 3 passed (real Lean). Full `pnpm check`: exit 0, `ratchet: 10154 tests, 0 unexpected failure(s), 3 known failure(s) still failing`, exactly 3 KNOWN-FAILURE evaluate-decision lines; `baseline-only: yes`. (A first reviewer run failed check-step 85 on the reviewer's own scratch probe files, removed, not the branch.)
