---
id: T-P6-85
title: "An overloaded function is extracted through its implementation: `sameDay` and `diffDays` of tempo"
phase: P6
lane: front
status: review
owner: wf132-impl-T-P6-85
claimed_at: 2026-12-22T23:24Z
size: M
priority: critical-path
depends_on: [T-P6-60]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/overloaded-functions.test.ts"
  - "packages/front/test/fixtures/overloaded-functions/**"
  - "packages/translate/test/overloaded-functions.test.ts"
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/test/overloaded-declaration.test.ts"
  - "packages/front/test/overloaded-function-types.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - "fixtures/README.md"
  - ".reports/tsl/census/generality/**"
  - "packages/front/src/adapters/async.ts"
  - "packages/drt/test/schema.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-363
---

# T-P6-85 — overloaded functions

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by the orchestrator, from the open points of T-P6-60's review, measured on `main` `a373a39c8` with `pnpm -s ts-lean extract --project fixtures/generality/tempo@e80e7f2/tsconfig.ts-lean.json --json` (220 declarations, 16 extracted, 113 refused).

## Goal
A function declaration with overload signatures and one implementation is lowered from its implementation, and each call of it converts the arguments and the result between the resolved overload and the implementation signature. Whatever cannot be converted faithfully stays `TSL-E230`.

## Why
21 tempo declarations are refused "is overloaded: … an overload set is outside v0" (`packages/front/src/lower/module.ts`). `sameDay` and `diffDays`, two of the four D-13 §6 properties of T-P6-03b, are among them, and no task covers them.

## Read first
- `packages/front/src/lower/module.ts` (the refusal), the call lowering in `packages/front/src/lower/expr.ts` (hub), spec 005 (functions) and spec 008 (`TSL-E230`)
- `fixtures/generality/tempo@e80e7f2/src/sameDay.ts`, `diffDays.ts`

## Instructions
1. JavaScript runs the implementation whatever overload the checker picks, so the model is the implementation's body at the implementation's signature. TypeScript checks an overload against the implementation only loosely (assignable in either direction): an overload's result type can be narrower than what the body returns, so the checker's type at a call is a claim, not a fact. Decide per direction what is converted, what is refused, and test an overload set that lies.
2. Overloads of a function TYPE, of a method and of an ambient function keep their refusal unless the same argument covers them; say which.
3. If the call site needs `lower/expr.ts` (a hub) or the spec, amend touches first.


## Acceptance criteria
- [x] `npx vitest run packages/front/test/overloaded-functions.test.ts packages/translate/test/overloaded-functions.test.ts` → exit 0: the shapes of `sameDay` and `diffDays`, an omitted optional argument, an overload whose result type the body does not honour (refused), Node-vs-Lean rows
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the committed (regenerated when changed) census; the handoff lists tempo's outcomes before and after for the D-13 §6 core and names the next refusal of each
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/front` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Overload sets with no implementation.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-23T00:44Z · wf132-impl-T-P6-85 · in-progress → review
- Did: a module-level overload set is lowered from its implementation (`packages/front/src/lower/module.ts`: `lowerOverloadSet`, `overloadGap`, `admitsArguments`): its parameters, result, body, span and outcome span. No call site changed (hub `lower/expr.ts` not needed): the set is admitted only when each call through an overload is one the implementation signature accepts itself, with the result type it states.
  - **What a caller may believe (instruction 1).** Result: the implementation's own type, by checker type id; narrower (a lie: `lies(5) + 1` is `"51"` in Node) and wider are refused. Arguments: TypeScript 7 with `strictFunctionTypes` already rejects an overload parameter the implementation does not take, but accepts `any`, and assignability is not transitive (`{x; y: number}` to `{x}` to `{x; y?: string}`), so each constituent must be a constituent of the implementation's type, a primitive assignable to it, or meet `unknown`. An omitted parameter must take `undefined`. Judged on checker types: `1 | 2` and `number` are both `num` in TSIR.
  - **Kept refused (instruction 2).** Overloaded function types, an overloaded function as a value (its type is an overload set), overloaded methods (the argument would carry over, but static calls and class shapes are lowered elsewhere; not attempted), ambient sets (`TSL-E243`: no body). Also generic sets, type predicates and assertions, rest parameters, a set with one overload whose parameter types are not exactly the implementation's (as a value the checker gives it the overload's type), a module augmentation that adds an overload, and an implementation with a defaulted or destructuring parameter or no result annotation (T-P6-93).
  - Three readers of a function's statements took a signature for the function: `Promise.all` judged an async set by `async` on a signature with no body, so a body that awaits passed (`adapters/async.ts`); `schemaInputDomains` read schema types from signatures (`adapters/effect.ts`); the module-state rule reported one refusal per statement of the set (`refuseUnmodelledModuleState`).
  - spec: EL-COMP-008 revision 1.99 (`TSL-E230`), CCR-EL-363.
- Acceptance:
  - `npx vitest run packages/front/test/overloaded-functions.test.ts packages/translate/test/overloaded-functions.test.ts` → exit 0, 29 + 2 passed (tempo's own `sameDay.ts` and `diffDays.ts` extract over a `date` that does; every exported function of the fixture runs in Node beside the emitted Lean, `area` through its callers)
  - `gen-tsir-goldens.mjs --check` → exit 0 (53 identical); `gen-corpus-lean.mjs --check` → exit 0 (158 identical); `gen-loop-examples.mjs --check` → exit 0
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88) on the regenerated census. tempo: 220 declarations, 16 extracted before and after (expected: all wait on `date`). 19 of its 21 overloaded functions leave `TSL-E230`: 18 to `TSL-E217`, `diff` to `TSL-E103`; `format` and `parse` stay (defaulted parameters).
  - D-13 §6 core: `sameDay` `TSL-E230` → `TSL-E217` (uses `date`); `diffDays` `TSL-E230` → `TSL-E217` (uses `date`). `monthDays`, `yearDays`, `monthEnd`, `addDay` and `date` itself: unchanged, `date` refused through `fromISO` and `iso8601` (T-P6-86, 87, 88, 90).
  - hand-applied mutants: 29 of 29 killed (list under Probes)
  - `npx vitest run packages/front` → exit 0, 192 files, 9131 passed
  - `pnpm check` → deferred to §9 step 5
- Pre-review gate: `npx vitest run packages/translate` → exit 0, 214 files, 3369 passed; `npx vitest run packages/drt` → exit 0; `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `check-plan.mjs --touches-diff T-P6-85` → exit 0; check-steps 71-census-freshness, 71-tsir-determinism, 72, 73, 74, 75, 83, 84, 85, 86, 88 → exit 0; `check-registries`, `check-links`, `check-ccr` → exit 0; `tests/vitest-projects.test.ts` → exit 0. The suites and check-steps ran on base `9c1718773` or earlier; `main` has moved since by plan commits only.
- Tree: branch head; base 4f80042c7
- Baseline-only: yes for the suites run (no failure at all); the full check is the reviewer's
- Probes (mutation → a killing test, in `overloaded-functions.test.ts` unless named): result compare dropped → lies, narrow, wider, stops; extra parameters admitted → extra; overload rest → restOverload; transitive assignability → through, untyped; arguments always admitted → untyped, through; primitive clause removed → "every declaration … extracted" (`label`); primitive test removed → through; assignability test removed → wide; `unknown` clause removed → kind; constituent identity removed → extraction row; one overload: loose parameters → single; one overload: omission → singleOptional; omitted parameter without `undefined` → omitted; predicates → guard; generic → generic; signature count → open (augmentation); implementation rest, default, pattern, no annotation → restBody, defaulted, pattern, unannotated; `this` kept → bare; no implementation → bodiless; outcome span at the first signature → "the function and its outcome are the implementation"; refusal span at the implementation → 17 rows; duplicate state refusals → expando; ambient set lowered → `overloaded-declaration.test.ts` amb; first signature lowered → 10 rows; `Promise.all` by a signature → interleaved; schema domains of a signature → `packages/drt/test/schema.test.ts`
- Regenerated artifacts: generality census (rows above); goldens, Lean corpus and DRT mutation report unchanged (`86-drt-mutation-fresh` exit 0)
- Flakes: none. `lower-panic.test.ts` alone takes about 9 minutes under load (361 passed).
- Deviations: 1. the goal's "converts the result" is met by requiring the same result type; a wider overload result is refused instead of converted. 2. A `//@` spec above the first signature is refused `TSL-E261`, as for any comment not directly above the function that runs; it goes above the implementation. 3. touches amended on `main` four paths beyond the tests: `adapters/effect.ts`, `adapters/async.ts`, spec 008, the census. 4. EL-COMP-005 and EL-COMP-016 do not state the rule yet: held by T-P6-87 and T-P6-81 (in T-P6-93).
- Open: T-P6-92 (filed: `if (x instanceof Date) …; if (!x) …` over an absent union emits Lean that does not compile; found in a fixture helper, on `main` too), T-P6-93 (filed: `format`, `parse`). tempo writes `//@ts-ignore` without a space, which the spec reader calls a malformed annotation in `diffHours`, `diffMinutes` and `diffYears`; not in the core, not filed.
- Next: T-P6-86 to 89 also edit EL-COMP-008 and `spec/README.md` (append-only: renumber the revision on rebase); the census must be regenerated by whoever lands later.
