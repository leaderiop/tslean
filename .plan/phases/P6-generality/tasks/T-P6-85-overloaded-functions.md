---
id: T-P6-85
title: "An overloaded function is extracted through its implementation: `sameDay` and `diffDays` of tempo"
phase: P6
lane: front
status: done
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
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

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

### 2026-12-23T01:17Z · wf132-rev-T-P6-85 · review → in-progress (changes requested)
- Review of `ec414a4fd` on `main` `4f80042c7` (§9 steps 1 to 4; step 5 not run). No wrong translation found: the rule is right on every probe; the bounce is for guards no test holds, and one message.
- Step 1: tracker diff empty; `node scripts/check-plan.mjs --touches-diff T-P6-85` → exit 0, 20 paths inside. Deviations 1 (identical result instead of a conversion), 2, 3 (EL-COMP-005/016 in T-P6-93) and 4 (`//@` above the implementation; loud, `TSL-E261`): accepted. T-P6-92 and T-P6-93 are on `main` and in T-P6-EXIT.
- Step 2: the two task test files → exit 0, 31 passed; `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` `--check` → exit 0; `tsl-census.mjs --corpus generality --check` → exit 0; `npx vitest run packages/front` → exit 0, 192 files, 9131 passed.
- Step 3, 22 mutants, against `overloaded-functions`, `overloaded-declaration` and `packages/drt/test/schema`: 14 killed, 8 survive. Equivalent, no action: `null` or `undefined` dropped from `PRIMITIVE_FACTS` (2; an absent constituent assignable to the parameter is already its constituent, or it is `unknown`), an omitted parameter that admits `null` only (TypeScript refuses the set, TS2394). The other 5 are F1 and F2.
  - Throwaway projects (extract, and `verify` to a Lean build): `requires`/`ensures` on an implementation, one overload, async sets, `sp?.(1)`, a re-export, an instance argument, reassigned parameters: extracted, built. Nested sets, `arguments`, `any`, a spread argument, `.length`, `.call`, a set used as a value: refused.
- Step 4: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-registries`, `check-links`, `check-ccr` → exit 0; check-steps 71-census-freshness, 71-tsir-determinism, 72, 73, 74, 75, 86, 88 → exit 0; `npx vitest run packages/drt`, `npx vitest run packages/translate` (3369 passed) and the train-bounce guards → exit 0. Load 11 to 20.
- **Findings:**
  - [x] **F1 (blocking): the key of the new de-duplication in `refuseUnmodelledModuleState` is untested, and half of it carries soundness.** `a.decl === b.decl` removed → survives (also `function-expando-properties`, `reflection-on-const-object-literals`, `module-statements`, `receiver-mutation`, `panic-survivors`). The mutant extracts what must be refused: `export function ident<T>(x: T): T { return x }` / `ident.v = 1` / a call at `number` and one at `string` gives two refusals with one message, and `ident__str` comes out `extracted` instead of `TSL-E244`. Reduced to `a.decl === b.decl` (code and message dropped) → survives too. Add that program (both instances `refused TSL-E244`), and one where a declaration has two different refusals, or show there is none and drop the redundant comparisons.
  - [x] **F2 (blocking): the predicate and generic guards are tested only on sets where every signature has the form.** `run.some(…TypePredicate)` judged on the implementation alone → survives; it admits the usual shape, `isS(x: string | number): x is string` twice over an implementation returning `boolean` (an overload's predicate has the checker type `boolean`, so the result comparison does not catch it). `run.some(hasTypeParameters)` judged on the implementation alone, or on the first signature alone → survive; they admit `g<T>(x: T): string; g(x: number, y: number): string` over `g(x: unknown, _y?: number): string`, and the same with the generic signature second. Add to `refused/input.ts`: predicates on overloads only, a generic first overload only, a generic second overload only.
  - [x] **F3: a refusal that contradicts itself.** Types are compared by checker id, and a type literal written in each signature is a new type each time: `arg(x: { readonly a: number })` in every signature is refused "call signature 1 passes `{ readonly a: number; }` to the parameter `x` of the implementation, typed `{ readonly a: number; }`"; the same for a result `{ readonly a: number }` and for `f: (n: number) => number`, with one overload included. The refusal is conservative and may stay, but the message must say the cause and the fix (each signature writes its own type literal: name the type once), EL-COMP-008's `TSL-E230` row must list it, and a test must hold it. Admitting types proven identical instead is as good.
- The box "Hand-applied mutants of the new rule are killed" is unticked until F1 and F2 are closed.
- baseline-only: n/a (no full run).

### 2026-12-23T01:58Z · wf132-impl-T-P6-85 · in-progress → review (F1, F2, F3 closed)
- **F1.** The de-duplication and its three comparisons are gone. A declaration did have two different refusals: an overload set that reads refused state got one message per signature, two of them "reads uses v:a.ts#reads" (a signature names the function itself). `refuseUnmodelledModuleState` now reports a declaration at its own statement (`fn.span.start`) when it is refused there, and keeps every refusal of one refused only elsewhere (a method, refused at its class). Every declaration the rule refuses keeps at least one refusal. Tests: the reviewer's `ident` program, both instances `TSL-E244` (with a class whose methods are refused at its statement); a set that reads a refused constant, one `TSL-E217` naming the constant.
  - Effect outside overload sets: a declaration `g__x` beside a tainted `g` is no longer also charged with `g`'s `TSL-E244` when it has a refusal of its own (the rule matches instances by the prefix `g__`); it stays refused.
- **F2.** Added to `refused/input.ts` and `REFUSED`: `guardOverloads` (predicates on the overloads only), `guardSecond`, `guardBody`, `genericFirst`, `genericSecond`, `genericBody`.
- **F3.** The message now adds "written alike but two types to the checker: a type literal written in each signature is a new type each time; name the type once (`type T = …`) and use the name in every signature", only where the types read the same, so the advice removes the refusal (`sharedResult`, `sharedSingle`, `sharedArgument` do not get it). Rows `literalArgument`, `literalBeside`, `literalResult`, `literalSingle`; one test extracts such sets with the type named once. EL-COMP-008 `TSL-E230` row: the case and the fix hint (same revision 1.99, CCR-EL-363).
- Mutations (all in `overloaded-functions.test.ts`), 22 of 22 killed (most ran before the last simplification, the dropped file comparison below): own-statement filter dropped → reads, expando; own statement not compared → reads; elsewhere-only refusals dropped, or not judged per declaration → ident/Box; refusals de-duplicated by message only → ident/Box; predicate judged on the implementation only → guardOverloads, on the first signature only → guardSecond, on the overloads only → guardBody; generic judged on the implementation only → genericFirst, on the first only → genericSecond, on the second only → genericFirst, on the overloads only → genericBody; result advice never → literalResult, always → lies; argument advice never → literalArgument, always → through; both-ways reading reduced to one → lies, wider; `every` to `some` → lies; one overload read as several → sharedSingle, several as one → literalArgument; the whole argument type read instead of its unadmitted constituents → literalBeside. A comparison of the refusal's file survived as equivalent (a refusal lies in its declaration's file) and was removed.
- Acceptance and pre-review gate, on the final `src`:
  - `npx vitest run packages/front/test/overloaded-functions.test.ts packages/translate/test/overloaded-functions.test.ts` → exit 0, 47 passed
  - `npx vitest run packages/front` → first run exit 1, one failure caused by this change: the panic sweep did not list the new pair `overloaded-functions/refused: unionParts`. Listed in `lower-panic.test.ts`; that file alone → exit 0, 362 passed; the whole suite again → exit 0, 192 files, 9148 passed
  - `npx vitest run packages/drt` → exit 0, 523 passed; `npx vitest run packages/translate` → exit 0, 214 files, 3369 passed
  - `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` `--check` → exit 0; `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (census unchanged)
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-85`, `check-registries`, `check-links`, `check-ccr` → exit 0
  - check-steps 71-census-freshness, 71-tsir-determinism, 72, 73, 74, 75, 83, 84, 85, 86, 88 → exit 0
  - `pnpm check` → deferred to §9 step 5
- Tree: not rebased, base `4f80042c7`. `main` has since taken revision 1.368 of `spec/README.md`: keep both entries and renumber this one (§8). No §8.1 hub held.
- Baseline-only: no failure left in the suites run; the full check is the reviewer's. Flakes: none.
- Deviations: none new. The self-naming signatures could also be dropped at their source, `lower/module-init.ts`, which T-P6-87 holds; not needed.

### 2026-12-23T02:45Z · wf132-rev-T-P6-85 · review, approved (train)
- Verdict: **approved (train)**. F1, F2 and F3 are closed. Second review, of `90f2f24c5`, then the pre-merge gate on the branch rebased onto `main` `055dd421a`.
- Step 1: tracker diff empty; `node scripts/check-plan.mjs --touches-diff T-P6-85` → exit 0, 20 paths inside. The filter of `refuseUnmodelledModuleState` drops a refusal only for a declaration that keeps one at its own statement, so no declaration loses its refusal. Deviations accepted: (1) `g__x` beside a tainted `g` loses a second message only (probed: still `refused TSL-E217`); (2) the fix in `lower/module.ts` instead of `module-init.ts`.
- Step 2: the two task test files → exit 0, 47 passed; the generators, the census and the package suites: see the gate below.
- Step 3: 27 hand-applied mutants (module-state filter 6, predicate 4, generic 3, message advice 5, admission 5, spans 2, `async.ts` 1, `effect.ts` 1) against `overloaded-functions`, `overloaded-declaration` and `packages/drt/test/schema`: 25 killed, 2 survive, both without effect on any outcome's status. `span !== undefined` dropped from `atOwn`: equivalent, `moduleInitRefusals` always sets a span. A refusal at any function's start counted as own: changes which of several messages a refused declaration keeps (the `g__x` naming case), never whether it is refused. The filter, span, `async.ts` and `effect.ts` mutants (7) were applied again after the rebase, over T-P6-87's `module-init.ts`: 7 killed.
  - Throwaway project: a set over `P[]` extracted; `{ readonly a: number }[]` in each signature refused with the cause and the fix; two interfaces of one shape from two modules refused without the literal advice; a set that reads refused state and calls a refused set, one `TSL-E217`.
  - Note, not a finding: an unrelated function named `g__y` beside an overloaded `g` with an expando gets `g`'s `TSL-E244` once per statement of `g` (the instance rule matches the prefix `g__`, before this task too). Loud and conservative.
- Rebase (twice; train wf132-train-2 landed during the first gate): `spec/README.md` revision 1.371, EL-COMP-008 revision 1.100, both entries kept; the `TSL-E230` row holds T-P6-86's text and this task's (merged by word, no conflict). R4: generality census regenerated and committed, twice byte-identical; against `main` only this task's change: tempo `TSL-E230` 24 → 5, `TSL-E217` 34 → 52, `TSL-E103` 5 → 6; `sameDay` and `diffDays` wait on `date`. Goldens and Lean corpus unchanged. No §8.1 hub held.
- Pre-merge gate on the rebased tree, all exit 0:
  - `npx vitest run packages/front` → 196 files, 9216 passed; `packages/translate` → 215 files, 3375 passed; `packages/drt` → 523 passed; the train-bounce guards with the whole `packages/tsir` → 44 files, 2228 passed
  - check-steps 71-census-freshness, 71-tsir-determinism, 72, 73, 74, 75, 83, 84, 85, 86, 87, 88; `node scripts/tsl-census.mjs --corpus generality --check`
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-registries`, `check-links`, `check-ccr`; `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` `--check`
- Flakes: none; load 3 to 15. `pnpm check` → the train's (§9.1). baseline-only: no failure in the suites run.

train: ready

### 2026-12-23T03:35Z · wf132-train-3 · review → done (merge train §9.1)
- full gate: train wf132-train-3, `TSL_CHECK_PROFILE=ci pnpm check` exit 0 on the stack top 627846ce6 ("run-check: all steps passed"; Test Files 1 failed | 635 passed, Tests 3 failed | 17780 passed: the 3 failures are the KNOWN-FAILURE baseline `tests/differential/evaluate-decision.differential.test.ts`; baseline-only: yes). 1-minute load at start 9.39.
- Stack: T-P6-88, T-P6-85. Position 2 of 2. Conflicts with T-P6-88, resolved by the train (§9.1 step 2): `spec/README.md` and `spec/components/008-tsl-diagnostics.md` (append-only, Change History and Revision rows only: all entries kept; CCR-EL-363 is now `spec/README.md` revision 1.372 and EL-COMP-008 revision 1.101) and `.reports/tsl/census/generality/{census.json,report.md}` (regenerated with `node scripts/tsl-census.mjs --corpus generality`: tempo `TSL-E230` 24 → 5, `TSL-E217` 34 → 52, `TSL-E103` 5 → 6, as the review recorded). The two earlier census commits of this branch became empty and were dropped. R4: TSIR goldens (53) and Lean corpus (158) byte-identical on the stack top; neither task lists the digest.
- `main` moved during the gate (446f4ae7c to 2e09c1a9a) by plan files only (`.plan/**`, `.tasks/**`). The stack was rebased onto it without conflict; outside those directories the tree equals the gated one. Re-run on it (§9.1 step 6): `check-plan`, `check-links`, `check-registries`, `check-ccr` → exit 0.
