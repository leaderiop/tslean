---
id: T-P6-65
title: "A substitution type (`NoInfer<T>`, a conditional's true-branch `T`) maps through its base type parameter's binding; the monomorphizer infers through it"
phase: P6
lane: front
status: done
owner: wf125-impl-T-P6-65
claimed_at: 2026-12-22T08:09:05Z
size: S
priority: normal
depends_on: [T-P6-16]
human_gate: null
touches:
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/mono.ts"
  - "packages/front/src/types/substitution.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/test/substitution-base.test.ts"
  - "packages/front/test/fixtures/substitution-base/**"
  - "packages/front/test/type-parameters-in-bodies.test.ts"
  - "packages/front/test/fixtures/type-parameters-in-bodies/input.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "fixtures/README.md"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-003]
evidence: []
---

# T-P6-65 — A substitution type maps through its base type parameter's binding

> **Status:** `done` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-16](T-P6-16-type-parameters-in-bodies.md)
> **Filed by:** T-P6-16 (wf90-impl-T-P6-16, 2026-12-16), its Instruction 2, which needs an adapter read that file could not take.

## Goal

A substitution type whose base is a type parameter bound by the instantiation in force maps to that binding, never to its constraint. Today `mapType` looks the binding up by the type's own symbol, and a substitution type has none, so it is refused TSL-E111 even where its base is bound. The monomorphizer's `unifyAgainst` (`packages/front/src/mono.ts`) treats a substitution as a type parameter but names it by its own (absent) symbol, so a generic function with a `NoInfer<T>` parameter has no instance at all (TSL-E122).

## Why

T-P6-16 measured it on its fixture (`packages/front/test/fixtures/type-parameters-in-bodies/input.ts` `keep`): `function keep<T>(value: T): T { const kept: NoInfer<T> = value; return kept }` called as `keep(3)` gives the instance `keep__lit(3)` refused TSL-E111 "substitution type `NoInfer<T>` is not mapped". In T-P6-16's probe `function second<T>(first: T, other: NoInfer<T>): T` called as `second(1, 2)` was refused TSL-E122 "no monomorphic call site resolved a type-argument tuple". `NoInfer` is a TypeScript 5.4 built-in alias, and the checker's substitution type is its only representation; the fix is the construct (ADR-EL-001), read through the checker adapter (ADR-EL-003), never a recognizer of the name `NoInfer`.

## Read first

- `packages/front/src/types.ts`: the `substitution`/`typeParameter` branch of `mapType` and `unboundTypeParameterDetail` (T-P6-16)
- `packages/front/src/tsapi.ts`: `CheckerAdapter` (`conditionalCheckType` is the precedent for a one-type read, T-P6-15); the TypeScript 7 API's `SubstitutionType.getBaseType()` / `getConstraint()`
- `packages/front/src/mono.ts`: `isTypeParameter`, `typeParameterName`, `unifyAgainst`

## Deliverables

- `CheckerAdapter.substitutionBase(type)`: the base type of a substitution type, `undefined` for any other type and for a panic
- `mapType`: a substitution maps as its base (a bound base gives its binding; an unbound base refuses TSL-E111 naming the base parameter and its generic, through T-P6-16's detail); never through its constraint
- `mono.ts`: a substitution in a formal unifies as its base type parameter
- tests in `packages/front/test/substitution-base.test.ts`

## Instructions

1. Add the adapter read (contained, like `conditionalCheckType`).
2. Map a substitution by mapping its base under the bindings in force; keep the refusal when the base is unread.
3. In `unifyAgainst`, name a substitution by its base parameter.
4. Tests: `keep` and `second` above are extracted with `T := num`; a substitution whose base is unbound refuses TSL-E111 naming the base `T` and its generic; a mutation that maps through the constraint fails a test.
5. Re-run the census.

## Acceptance criteria

- [x] tests: `pnpm vitest run packages/front/test/substitution-base.test.ts` → exit 0
- [x] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88); the handoff lists every group that moved
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- Mapping through the constraint is unsound (it widens `NoInfer<T>` to `unknown`, a conditional branch's `T` to `T & string`): refuse instead.

## Out of scope

- Higher-rank type parameters (a generic function type as a field or parameter), refused TSL-E111 by T-P6-16.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-16 · wf90-impl-T-P6-16 · created (filed, PROTOCOL §6 step 5)
- Filed from T-P6-16's Instruction 2: the substitution base needs `packages/front/src/tsapi.ts`, held by T-P2-160 (claimed) at filing, so T-P6-16 refuses a substitution (never widens it) and this task maps it.

### 2026-12-22 · orchestrator · depends_on -T-P2-160
- The edge existed only because T-P2-160 held `packages/front/src/tsapi.ts`. T-P2-160 is `blocked` on a runner job deferred by D-21 and no longer holds the file, so waiting would park this task until the final mutation pass. No output of T-P2-160 is needed here.
- T-P2-160 rebases over this task's `tsapi.ts` change when it resumes: keep the edit to the one adapter read.

### 2026-12-22T09:33Z · wf125-impl-T-P6-65 · in-progress → review
- Did: `CheckerAdapter.substitutionBase(type)` (`tsapi.ts`, one contained read, like `conditionalCheckType`); `mapType` maps a substitution as its base under the bindings in force, and an unread base refuses TSL-E111 (`types/map-type.ts`); `unifyAgainst` replaces a substitution by its base in the formal and in the actual (`mono.ts` `standsFor`), and `isTypeParameter` is now the type-parameter fact alone. New `substitution-base.test.ts` and fixture; the T-P6-16 test that pinned the refusal now pins the binding; `lower-panic.test.ts` lists the new query, the fixture as a sweep target, and the argument for the new `certain` wrap of `mono.ts`.
- Acceptance:
  - `pnpm vitest run packages/front/test/substitution-base.test.ts` → exit 0, 12 passed
  - `node scripts/tsl-census.mjs --corpus generality` → exit 0, no file changed; then `--check` → exit 0. **Groups that moved: none** (the output is byte-identical, so TSL-C3 does not move)
  - `pnpm check` exits 0 → deferred to §9 step 5
- Cheap gates: `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-plan.mjs` 0; `node scripts/check-plan.mjs --touches-diff T-P6-65` 0 (all inside); `npx vitest run tests/vitest-projects.test.ts` 0 (the new test spawns nothing).
- Pre-review gate: `npx vitest run packages/front` → exit 0, 187 files, 9054 tests, 778 s. Steps 65 (consistency only, no Stryker), 67, 70, 71-census-freshness, 71-tsir-determinism, 72, 73, 74, 85, 88, each `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>` → 0. These ran on base 86205ad23; the branch was then rebased onto bfc8e0218 (T-TRK-44: plan, `check-plan.mjs` and its test only, no front input).
- Tree: base commit bfc8e0218
- Baseline-only: n/a (no full run; §9 step 5). The front suite had no failure.
- Probes (mutation → killing test; `S` = substitution-base.test.ts, `B` = type-parameters-in-bodies.test.ts):
  - `substitutionBase` returns the constraint → S "in a generic function's body", B "maps through its base's binding" (Instruction 4)
  - `substitutionBase` always `undefined` → same two
  - `mapType` substitution branch off; base test inverted → same two
  - unread base gives `unknown` instead of TSL-E111 → S "an unread base is refused"
  - `nameHint` dropped → S "over a concrete type the TSIR … `NoInfer` erased"
  - guard for a type parameter without a symbol removed → S "a type parameter the checker gives no symbol"
  - `standsFor` is the identity; the actual not unwrapped → S "a `NoInfer` position adds no inference"
  - `standsFor` falls back to the type; formal guard off; actual guard off; guard answers true → S "no instance to a call whose formal or actual has an unread base"
  - `isTypeParameter` still counts a substitution → S "a `NoInfer` member the two unions share"
  - `certain` removed from the `mono.ts` read → equivalent, argued in `MONO_EQUIVALENT`; census `PANIC_FIXTURES=substitution-base PANIC_SITE=src/mono.ts:<line> PANIC_SITE_ALL=1 PANIC_SAMPLES=100000 PANIC_STATIC=0`: no violation
  - not mutated: `depth + 1` in the substitution branch (it only moves the depth bound by one)
- Soundness probe: about 110 functions using `NoInfer` over concrete and generic types (union switches, options, truthiness, spreads, aliasing, exactness, identity, callbacks) extracted beside the same source with `NoInfer` erased. TSIR and refusals were equal, except where TypeScript itself infers another `T`, and the refusals under Open. A reduced form is the committed `concrete.ts` / `erased.ts` pair.
- Regenerated artifacts: unchanged.
- Flakes: none.
- Hubs: none held. `git merge-tree` against `tsl/T-P2-160-front-per-test-cost`: `tsapi.ts` merges cleanly (its only conflict is its own task file).
- Deviations:
  1. The task's `second(1, 2)` does not compile: TypeScript infers `T = 1` and rejects `2` (TS2345). The fixture calls `second(a, 2)` with `a: number`, which gives `T := num`. `keep(3)` is the instance `lit(3)` (TypeScript keeps the literal); `keep(n)` gives `num`.
  2. Touches at claim: `types.ts` → `types/map-type.ts`; added the T-P6-16 test and fixture (they pinned the old refusal) and `lower-panic.test.ts`.
- Open: a union with a substitution over an object or a union as one of its members (`NoInfer<Shape> | { k: "c" }`, `NoInfer<Foo | undefined> | null`) stays refused (TSL-E103, TSL-E123) where the erased source extracts. It only refuses more, and the census has no such row, so nothing is filed.
- Next: reviewer, PROTOCOL §9 (steps 1 to 5; merge train §9.1).

### 2026-12-22T09:37Z · wf125-rev-T-P6-65 · review → in-progress (changes requested)
- Reviewed: branch head 8bc06507b on main bfc8e0218. The verdict is **changes requested**: one soundness regression (finding 1). Steps 4 (step gates) and 5 were not run, because the outcome is a bounce.
- Findings:
  - [ ] **1. An object literal at `NoInfer<RecordClass>` silently drops an own property (the TSL-E214 refusal of T-P6-62 is bypassed).** `recordClassMemberProperty` (`packages/front/src/lower/expr.ts`, about line 2765) reads `contextualType(node)`, its `unionParts` and each part's `typeSymbol`. A substitution type is one part with no symbol, so the guard finds no class and answers "nothing dropped". Before this task the position itself was refused TSL-E111; now it maps to the class, so the guard is needed there and does not fire.
    Reproduction: `class Rect { readonly w: number; readonly h: number; constructor(w: number, h: number) { this.w = w; this.h = h } get area(): number { return this.w * this.h } }` and `export function lit(n: number): NoInfer<Rect> { return { w: n, h: 2, area: 7 } }`. It type-checks; `ts-lean extract` exits 0 with 0 refused; the Lean text is `let x := { w := n, h := 2, area := 7 }; { w := x.w, h := x.h }`: `area` is lost, and JavaScript keeps it. With `NoInfer` erased the function is refused TSL-E214; with main's `packages/front/src` it is refused TSL-E111.
    Also extracted and wrong: `const r: NoInfer<Rect> = { …, area: 7 }`; a `NoInfer<Rect | undefined>` result; a `NoInfer<Rect> | undefined` result; and the argument of `take<T>(a: T, b: NoInfer<T>)` called as `take(new Rect(1, 1), { …, area: 7 })`, the task's own target form.
    Fix that I tried and reverted: replace a substitution by `substitutionBase` on the contextual type **and** on each of its union parts. All five forms are then refused TSL-E214. An unread base must refuse there, not skip the guard. The file is outside `touches` and is a §8.1 hub: amend on `main` first (§6 step 3), with the hub record.
  - [ ] **2. Tests for finding 1.** Add to the `concrete.ts` / `erased.ts` pair a record class with an accessor or a method and a literal that gives that member (result, `const`, `NoInfer<C | undefined>`, `NoInfer<C> | undefined`), and to `input.ts` the `take` call, each refused TSL-E214. Removing either unwrapping must fail a test.
  - [ ] **3. Say in the handoff that each remaining reader of a checker type outside `mapType` was checked for a substitution:** the users of `contextualType`, `typeSymbol`, `referenceName` and `unionParts` in `lower/`, `adapters/` and `ownership/`. The earlier soundness probe did not cover a literal at a record class.
- Differential probe (throwaway): in every fixture directory except the `containment*` and `panic*` ones, each parameter, variable, result and property-signature annotation was wrapped in `NoInfer<…>` (9995 wraps, 5246 outcomes), then every nested type reference, literal, array, union and tuple too (12288 wraps); outcomes and TSIR were compared with the unwrapped source. The rows that go from refused to extracted without TypeScript inferring another `T` are exactly three, all finding 1: `class-member-kinds` `literalRect`, `class-type-positions` `build` and `choose`. The other differences I read come from TypeScript's own inference or from declaration naming. Re-run it on the fix.
- Checked:
  - `pnpm vitest run packages/front/test/substitution-base.test.ts packages/front/test/type-parameters-in-bodies.test.ts` → exit 0, 22 passed
  - `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-65` → exit 0; tracker diff empty; `touches` equal to `main`'s
  - not run: the census acceptance, the front suite, the check-steps
- Mutations: 5 run, 0 survivors (`substitutionBase` reads the constraint; the formal not unwrapped; the actual not unwrapped; `nameHint` dropped; an unread base answers true).
- Deviations: 1 (`second(1, 2)` is TS2345) and 2 (touches at claim) accepted. The open item (a union with a substitution member over an object or union stays refused) is accepted: it only refuses more.
- Baseline-only: n/a (no full run).
- Next: implementer, findings 1 to 3.

### 2026-12-22T10:38Z · wf125-impl-T-P6-65 · in-progress → review
- Did, finding 1: new `packages/front/src/types/substitution.ts`: `throughSubstitution` (a type, or the base of a substitution; an unread base **throws** `CheckerPanicError`, so the declaration is refused TSL-E241) and `unionMembers` / `flatMembers` (union members with every substitution, whole or member, replaced by the members of its base). `recordClassMemberProperty` (`lower/expr.ts`) reads the contextual type through it. All five forms of the review, an async result and a class with a method are refused TSL-E214.
- Did, finding 3 (the audit) found **four more defects**, fixed here:
  - `widerRecordClassFlows` (`lower/expr.ts`, T-P6-67): a value with an extra key at `NoInfer<CaseA | CaseB>` was extracted and the key dropped. Now TSL-E214. The value's own type is read the same way.
  - `optionalPropertyName` (`lower/expr.ts`, T-P6-27, `exactOptionalPropertyTypes` off): `Object.keys(make())` with `make(): NoInfer<Shape>`, `Shape` a union with an optional property, was extracted. Now TSL-E246.
  - `relate` / `relateUnmapped` (`lower/call-flows.ts`, T-FLOW-29/33): a package callee's `<T extends Rec>(x: NoInfer<(() => T) | undefined>)` given `() => xs` lost the flow through the constraint and was extracted (its siblings fell to a later TSL-E309, which a contract lifts). Now TSL-E305, as erased.
  - `mapUnion` (`types/map-type.ts`): `NoInfer<Foo | undefined> | undefined`, also as a default parameter's boundary type, mapped to an option of an option (TSL-E500, or an emitted body that reads a field of an `Option`). The members are flattened, so the TSIR is the erased one. This also lifts the refusals the first handoff listed under Open.
- Did, finding 2: `concrete.ts` / `erased.ts` gain `litResult`, `litConst`, `litInner`, `litOuter`, `litAsync`, `litMethod`, `wideTarget`, `wideValue`, `absent`, `defaulted`, `texts`; `input.ts` gains `takeLiteral` (refused) and `takeFields` (extracted); new fixtures `loose/` (TSL-E246) and `package/` (TSL-E305).
- Audit, finding 3. Every use of `contextualType`, `typeSymbol`, `referenceName` and `unionParts` in `lower/`, `adapters/` and `ownership/` was read, and the other direct readers of a checker type there. What is not changed:
  - `ownership/`: none reads a checker type (only TSIR).
  - `lower/expr.ts`: `contextualType` (the mapped one) goes through `mapType`. `inspectionOperand`, `primitiveUnion`, `literalUnionMembers`, `literalKeyOf`: TypeScript makes no substitution over a primitive, `unknown`, `any` or a union of primitives; over a type parameter each falls to its refusal or keeps the carrier. `elementwiseTarget` receives unwrapped targets. `callShapeFacts` and `functionFieldCallee`: signatures are read through the apparent type, else a refusal. `typeNodeMayBeUndefined` would miss `k?: NoInfer<X | undefined>`, but a record with such a field is refused TSL-E108 before it (pinned: `mergeUndef`, `isAbsent`).
  - `lower/module-init.ts`: `isPrimitive` and `computedKey` answer the conservative side. `callable` can miss a function member of `NoInfer<Foo | (() => X)>`, but only for a table that is an object literal, or a value whose type is refused, so no declaration is extracted by it. I found this by reading; no test pins it.
  - `lower/module.ts` `externalParameters`: a `NoInfer` rest tuple is recorded as one list, not by position; the calls probed gave the same call nodes.
  - `lower/call-flows.ts`: the argument side (`argumentConstituents`, `elementSource`, `keyedArgument`, `sameReference`) and `holdsNoRecord` give a residual on a substitution, which refuses more.
  - `adapters/async.ts`: `NoInfer<Promise<T>>` is refused (TSL-E406 or TSL-E103). `adapters/json.ts`: reads only the `unknown` fact. `adapters/effect.ts`: inside `mapType` the base is mapped next; the port, requirement and schema readers find no identity and refuse.
  - `stmt.ts` `logicalProperty`: no property found refuses TSL-E215.
- Touches (amended on `main` first, §6 step 3): 44d6d3c51 (+`types/substitution.ts`, `lower/expr.ts`, `lower/call-flows.ts`) and ed0e9be12 (+`.plan/mutation-scope.json`, `tests/mutation-scope.test.ts`: a new front source file is front-core by default, step 67).
- Hub: `packages/front/src/lower/expr.ts` shared 1/2, no co-holder, local edits only: `hub packages/front/src/lower/expr.ts: clean`. `git merge-tree` against `tsl/T-P2-160-front-per-test-cost`: only its own task file conflicts.
- Acceptance:
  - `npx vitest run packages/front/test/substitution-base.test.ts` → exit 0, 25 passed
  - `node scripts/tsl-census.mjs --corpus generality` → exit 0, no file changed; `--check` → exit 0. Groups that moved: none
  - `pnpm check` exits 0 → deferred to §9 step 5
- Cheap gates: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-65` → 0. `npx vitest run tests/mutation-scope.test.ts tests/vitest-projects.test.ts` with the substitution-base, type-parameters-in-bodies and call-flows files → 398 passed.
- Pre-review gate: `npx vitest run packages/front` → exit 1, 9065 passed, **2 failed**, both in `lower-panic.test.ts` and caused by this change: its sweep list named a `unionParts` read of `flag-dependent-types` that is now the shared read of `substitution.ts`. The list was corrected, and `lower-panic.test.ts` with `substitution-base.test.ts` → exit 0, 376 passed. The whole suite was not run again; the later commits change only that test file and the mutation-scope list. Steps 65, 67, 70, 71-census-freshness, 71-tsir-determinism, 72, 73, 74, 85, 86, 88 (`TSL_CHECK_PROFILE=ci TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>`) → 0; step 67 failed once, before the mutation-scope entry.
- Tree: base commit ed0e9be12.
- Baseline-only: n/a (no full run).
- Probes (mutation → killing test; `S` = substitution-base.test.ts):
  - the literal guard reads `unionParts` → S, the six `lit*` cases
  - `unionMembers` without unwrapping the whole type → S `litConst`, `litInner`, `litResult`, `litMethod` and others
  - `flatMembers` without unwrapping the parts → S `litOuter`, `litAsync`; unwrapped but not split → S the erased comparison
  - wider flow, targets → S `wideTarget`; value parts → S `wideValue`
  - `optionalPropertyName` reads `unionParts` → S the TSL-E246 test
  - `relate`, and `relateUnmapped`, not unwrapped → S the package callee test (each alone)
  - `mapUnion` not flattened → S the erased comparison
  - an unread base answers the type → S "throws on an unread base"
  - `certain` off the `unionParts` read → lower-panic, substitution-base sweep (`PANIC_SITE` on that line)
  - `certain` off the `substitutionBase` read → survives the sweep, equivalent there: a miss throws anyway
  - `mapUnion` keeps the member nodes when the count changed → **survives**, argued equivalent: a node is read by position only for a member without a visible tag, to find a schema constant; the shifted node names a later member, whose tag then repeats, and the union is refused either way
- Differential probe (throwaway, a rebuild of the reviewer's): every annotation of every fixture except `containment*` and `panic*` wrapped in `NoInfer` (outermost, then nested), 5758 outcomes each. The three rows of finding 1 are gone. Every row left that goes from refused to extracted was refused TSL-E217: a caller of a generic whose `T` TypeScript now infers as `unknown`, so another instance is used.
- Regenerated artifacts: unchanged.
- Flakes: none.
- Deviations: `mapUnion` goes beyond the finding (the nested option it removes was introduced by this task).
- Open: `NoInfer<A> & B`, `NoInfer<A> | A` and an optional field whose `NoInfer` type admits `undefined` or `null` stay refused where the erased source may extract. They only refuse more; nothing is filed.
- Next: reviewer, PROTOCOL §9 (full checks run as `TSL_CHECK_PROFILE=ci pnpm check`, §14).

### 2026-12-22T11:04Z · wf125-rev-T-P6-65 · review → in-progress (changes requested)
- Reviewed: branch head 3e876861e on main ed0e9be12. The verdict is **changes requested**, for one classification error (finding 4). Findings 1 to 3 are closed; no further soundness or test finding. Step 5 (rebase, whole front suite, check-steps, train-bounce guards) was not run, because the outcome is a bounce.
- Findings:
  - [x] 1, 2, 3: verified below.
  - [ ] **4. `packages/front/src/types/substitution.ts` is listed in `front-rest`, not `front-core`.** Commit ca94c2d10, its message, the comment in `tests/mutation-scope.test.ts`, the `plan(amend)` ed0e9be12 and the handoff ("front-core by default") all say front-core; `.plan/mutation-scope.json` and the test's pin (`FRONT_REST`) both hold it in `front-rest`. D-16 2(a): a new front source file is front-core, and moving one out needs a panel decision. As committed, the file that the TSL-E214, TSL-E246 and TSL-E305 guards depend on is outside the attested scope. Check-step 67 and the test pass either way, since they only check that each file is in one list and that the two pins agree.
    Fix: move the entry to directly after `types/brand.ts` in `front-core` and in `FRONT_CORE`, and remove it from `front-rest` and `FRONT_REST`. Tried and reverted: `npx vitest run tests/mutation-scope.test.ts` 4 passed, step 67 exit 0. No other change is needed.
- Checked:
  - `pnpm vitest run packages/front/test/substitution-base.test.ts` → exit 0, 25 passed
  - `node scripts/tsl-census.mjs --corpus generality` → exit 0, no file changed; `--check` → exit 0
  - `npx vitest run packages/front/test/lower-panic.test.ts` → exit 0, 351 passed (a first run was cut by my own 560 s limit)
  - `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-65` → exit 0; tracker diff empty
- Mutations: 15 run, 0 survivors (both unwrappings of the literal guard, wider targets, wider value, `optionalPropertyName`, an unread base answering the type, `flatMembers` not recursing, `unionMembers` not flattening, `mapUnion` not flattening, the `mapType` branch, `relate`, `relateUnmapped`, the formal, the actual, the constraint read for the base).
- Probe (throwaway): about 130 functions with `NoInfer` beside the same source with it erased: literals and wider values at a record class below arrays, tuples, fields, maps, function results, rest and async positions; explicit instantiations of generics; identity, coercion, key presence, module state. Outcomes were equal, except `k?: NoInfer<X | undefined>`, refused TSL-E108 where the erased source is refused by another code. The function TSIR I compared differs only in the names of generated records.
- Deviations: `mapUnion` accepted (it removes the nested option this task introduced). The five added touches are on `main`. `callable` in `lower/module-init.ts` unpinned: accepted; the tables I probed with a function member of a `NoInfer` union are refused (TSL-E103), as erased.
- Baseline-only: n/a (no full run).
- Next: implementer, finding 4 only. The next review checks that diff, rebases (main has moved to 57186b069) and runs the pre-merge gate.

### 2026-12-22T11:05Z · wf125-impl-T-P6-65 · in-progress → review
- Did, finding 4: commit c14ced486 moves `packages/front/src/types/substitution.ts` from `front-rest` to `front-core` in `.plan/mutation-scope.json`, and from `FRONT_REST` to `FRONT_CORE` in `tests/mutation-scope.test.ts`, directly after `types/brand.ts`. The reviewer was right: ca94c2d10 had put it in the rest list, against its own message and my previous handoff.
- Checked, all on that change:
  - `npx vitest run tests/mutation-scope.test.ts` → exit 0, 4 passed
  - `TSL_CHECK_PROFILE=ci TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 67-mutation-policy` → exit 0
  - `npx vitest run packages/front/test/substitution-base.test.ts` → exit 0, 25 passed
  - `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-65` → exit 0
  - `pnpm check` exits 0 → deferred to §9 step 5
- Not run: the whole front suite, the census and the other check-steps. No source, fixture or front test changed since the reviewed head 3e876861e. The last whole front run is still the one with 2 failures in `lower-panic.test.ts`, fixed and re-run by file only; the reviewer's pre-merge gate is the first whole run after that fix.
- Probe: the scope file put back to the reviewed version, with the test corrected → `tests/mutation-scope.test.ts` "pins front-core and front-rest to exactly the D-16 members". Moving the entry in both files together is caught by no gate, as finding 4 says.
- Touches: unchanged. Regenerated artifacts: unchanged. Flakes: none. Deviations: none.
- Tree: not rebased (base ed0e9be12; `main` was at 57186b069 at the review).
- Baseline-only: n/a (no full run).
- Next: reviewer, PROTOCOL §9: this diff, the rebase and the pre-merge gate.

### 2026-12-22T11:29Z · wf125-rev-T-P6-65 · review: approved (train)
- Verdict: **approved (train)**. Finding 4 is fixed: `types/substitution.ts` is in `front-core` and `FRONT_CORE`, and in neither rest list. The diff since the reviewed head 3e876861e is that move and handoff text only.
- Tree: rebased onto main 57186b069 without a conflict; `git range-diff` shows all 11 commits unchanged. Head before this entry: 07df3d62c.
- Acceptance: `pnpm vitest run packages/front/test/substitution-base.test.ts` → exit 0, 25 passed. `node scripts/tsl-census.mjs --corpus generality` → exit 0, no file changed (R4: nothing to commit), then `--check` → exit 0. `pnpm check` exits 0 → the merge train (§9.1).
- Cheap gates: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-65` → exit 0; tracker diff empty.
- Pre-merge gate, with `TSL_CHECK_PROFILE=ci`:
  - `npx vitest run packages/front` → exit 0, 187 files, 9066 passed. This is the first whole run since the two `lower-panic` failures were fixed; it has one test fewer than that run because the fix removed one sweep entry.
  - `npx vitest run packages/tsir` → exit 0, 2109 passed.
  - Steps 65, 67, 70, 71-census-freshness, 71-tsir-determinism, 72, 73, 74, 85, 86, 88 → exit 0.
  - Train-bounce guards (the 8 files the wave names) → exit 0, 312 passed.
- Mutations on the rebased tree: 8 run, 0 survivors (the scope entry deleted; the scope entry back in `front-rest`; the literal guard, the wider targets and `optionalPropertyName` reading `unionParts`; an unread base answering the type; `mapUnion` not flattened; the formal not unwrapped). The 15 of the previous review stand: no source changed.
- Hub: `hub packages/front/src/lower/expr.ts: clean` (no co-holder). `git merge-tree` against `tsl/T-P2-160-front-per-test-cost` conflicts only in that task's own file.
- Deviations: none new.
- Flakes: none. The 1-minute load rose to about 80 during the gate, from other work on the machine.
- Baseline-only: n/a (no full run).

train: ready

### 2026-12-22T12:23Z · wf125-train-1 · review → done
- full gate: train wf125-train-1, `TSL_CHECK_PROFILE=ci pnpm check` → exit 0, "run-check: all steps passed" (17408 passed, 3 failed; the 3 are the known `evaluate-decision.differential` baseline). This ticks the "`pnpm check` exits 0" line. The profile skips step 68 and the files that start Stryker (PROTOCOL §14, D-21).
- Stack: this task alone, on main 57186b069 (gate tree 45398e626). `main` did not move during the gate.
- R4: `node scripts/tsl-census.mjs --corpus generality` on the stack top → exit 0, no file changed.
- Load: 22.17 (1-minute) at the start of the gate. Flakes: none.
- Baseline-only: yes.
