---
id: T-P6-141
title: "A new instance passed as an interface with an optional member loses the method or getter that supplies it"
phase: P6
lane: front
status: done
owner: wf147-impl-T-P6-141
claimed_at: 2026-12-24T19:33Z
size: S
priority: critical-path
depends_on: [T-P6-120]
human_gate: null
touches:
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/types/context.ts"
  - "packages/front/test/instance-into-optional-member.test.ts"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-141 — an instance whose prototype supplies an optional member

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf145-impl-T-P6-120`, which met it while probing the reads of a merged class. No merging is involved.

## Goal
A class instance that flows into a record type with an optional member is refused when the class has a method or a get accessor of that name. No extracted function reads such a member as absent.

## Why
A silent wrong translation. TypeScript accepts:

```ts
export class C { readonly n: number = 1; inner?(): number { return 1 } }
export interface I { readonly n: number; readonly inner?: () => number }
const r = (i: I): boolean => i.inner === undefined
export const p = (): boolean => r(new C())
```

Every declaration is `extracted`. The record of `C` holds `n` only, and the translator widens it with `({ n := x.n, inner := none } : Record_I)`. The Lean compiles and `#eval p` gives `true`; Node gives `false`, because `inner` is on the prototype.

- The same with a required method `inner(): number` in the class: Lean compiled, `true`; Node `false`.
- With `get inner(): number` and `readonly inner?: number` in `I`, the Lean text has the same `inner := none` (the evaluation was not run); Node gives `false`.
- With a parameter `c: C` in place of `new C()`, the caller is refused `TSL-E305`: only a value taken as exact passes.
- With a required member in `I`, the translator refuses `p` (`TSL-E512`, no conversion).

Measured on the branch of T-P6-120 (base `ca0c0a0ad`), which changes the constructor of merged classes only.

## Read first
- the widening check in `packages/front/src/ownership/exact.ts` (`wideningFlows`), T-P3-11, T-P3-14; `recordClassShape` in `packages/front/src/types/classes.ts`

## Instructions
1. Refuse the widening of an instance, a new one too, into a record with an optional member that the class or its base has as a method or a get accessor. An optional member the class does not have stays admitted: the instance lacks it.
2. Cover each flow position of T-P3-14, or say which are unreachable.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/instance-into-optional-member.test.ts` → exit 0, red before the fix: an optional method, a required method, a getter and an inherited method are refused; an absent member is extracted
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/front` → exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1): deferred to the sentinel (§9.2)

## Out of scope
- The constructor of a merged class (T-P6-120).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T19:49Z · wf147-impl-T-P6-141 · in-progress → review
- Did: `packages/front/src/ownership/exact.ts`: a flow whose conversion fills an optional field with `none` is refused `TSL-E305` when the value's class, or a base, has a method or a get accessor of that name, whatever the value's origin (`inheritedOnWidening`: the walk of `missingOnWidening` at a `prototype` position that holds at every depth). `packages/front/src/types/context.ts`: `declareType` notes those keys (`notePrototypeKeys`, a WeakMap by the record declaration's span object, as `noteArgumentNarrowings` does), read from `recordClassShape`. The TSIR alone does not say them: a refused method leaves no function there.
- Flow positions (T-P3-14, instruction 2): each has a row in the test: let, return, assignment, argument, conditional arm, `??`, cast, literal field (required, optional, after a spread), array and tuple item, option, lambda result, callback, function value (result and parameter), record nested in a class, union variant, `string | I`, array method argument, parameter default, module constant. A thrown value: unreachable (a thrown type is inferred from the thrown values, T-P3-14). A field or element place (`o.f = c`): refused `TSL-E313`/`TSL-E314` before R-Exact.
- Acceptance:
  - `npx vitest run packages/front/test/instance-into-optional-member.test.ts` → exit 0, 43 passed; with `packages/front/src` stashed: 35 failed, 8 passed (the 7 admitted rows and the Node row).
  - `npx vitest run` of the 21 affected files (front `*exact*`, `*flow*`, `*class*`, `*widen*`, `value-sources`; translate `convert`, `primitive-or-record-union`) → exit 0, 1537 passed.
  - `npx vitest run packages/front`: not run, the reviewer's (§9.2). `pnpm check`: deferred to the sentinel (§9.2).
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0; `node scripts/check-plan.mjs --touches-diff T-P6-141` → exit 0.
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` for 71-census-freshness, 72-tsir-goldens, 85-extract-callers, 88-census-generality-fresh → exit 0 each.
- Tree: the parent of this commit is 80bf9c9b8, tree 0075928c0; base 2d5898578. The 21 files and the check-steps ran before the rebase onto that base; the task test, typecheck and hygiene ran again after it.
- Baseline-only: not measured (no full check).
- Probes (13 hand-applied mutants, 12 killed; run with the task test and `flow-relations-below.test.ts`): the refusal removed → 35 rows; its `continue` removed → `parameter`, `field`, …; the prototype position not kept below the value → 7 rows of flow-relations-below (`siblingDeep`, `lambdaDeep`, …); every position kept → flow-relations-below (`sibling`, `recursive`, …); the key test dropped → `absentMember`; every missing field counted → `copy`; the option test dropped → `requiredMember`; methods, getters, inherited members not noted → their rows; statics noted → `absentBesideStatic`; the `statement` guard dropped → `genericOfClassField`. Survivor: the class-kind guard of `declareType`, equivalent: an interface is outside `recordClassShape` unless its body is empty, and then its record holds every property of its type, so no key of the noted set is ever missing from it.
- Regenerated artifacts: unchanged.
- Flakes: none.
- Evidence: this entry.
- Deviations: 1. touches +`packages/front/src/types/context.ts` (plan commit b8967c81a). 2. The claim commit dcec8f8eb left `check-plan` failing on `main` (V10: T-TRK-52 shares `exact.ts`) for a few minutes, until 028ca95aa added T-P6-141 to its `depends_on`. 3. EL-COMP-007 §6 does not state the rule yet: T-P6-110 holds the file; filed as T-P6-151.
- Open: T-P6-151. An instance handed to an uncontracted external (`Array.from<I>([new C()])`) stays extracted: the external is opaque in Lean, nothing is filled with `none`. A `Map` of instances and a union of classes into `I` stay extracted and the translator refuses them (`TSL-E512`).
- Next: the reviewer runs `packages/front` once and merges.

### 2026-12-24T21:03Z · wf147-rev-T-P6-141 · review → done
- Verdict: approved; merged under §9.2. Diff inside touches, tracker diff empty. The three deviations are accepted: a refused method leaves no function in the TSIR (row `refusedMethod`), so `types/context.ts` is needed; the V10 slip is fixed on main; the spec text is T-P6-151's.
- Added in review: the row `optionCast` (`(b ? new Req() : undefined) as I`). It kills a mutant that survived: the prototype position lost where an option lands in its payload (`src.k === "option"` in `missingField`).
- Acceptance, run by the reviewer:
  - `npx vitest run packages/front/test/instance-into-optional-member.test.ts` → exit 0, 44 passed; with `packages/front/src` of main: 36 failed, 8 passed.
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` → exit 0, 218 files, 9932 passed (record 97955287b2004ee6, rebased onto c58e08d8c).
  - `pnpm check`: deferred to the sentinel (§9.2).
- Mutations (14 hand-applied, against the task test and `flow-relations-below.test.ts`): 12 killed (the walk begun inside; the position lost at an option target, option to option, option source, union variant, union with a record member; the walk ended at the first unheld field; the refusal removed; getters, methods, inherited members not noted; the `statement` guard dropped). 2 equivalent survivors: fields noted too (the record holds every field, so the key is never missing), and the class-kind guard (the implementer's argument; `interface X extends C {}` holds `inner` as a field).
- Probes: an instance that passes through a plain record type first (local, function result, constant, cast, conditional, array, nested field) is refused by the older own-key rule; a quoted method name, `satisfies`, `Partial<I>`, a generic call, `reduce`, `switch`, an array spread, an async result, narrowed options, a union of two classes and an annotated pattern (`const { inner }: I = new Req()`, T-P6-137) are refused. `Array.from<I>([new C()])` goes to an opaque external and `Map<string, C>` into `Map<string, I>` is refused TSL-E512, as the implementer says.
- Gates: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-141`, `gen-{tsir-goldens,corpus-lean,loop-examples} --check` → exit 0 each. Check-steps 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 85-extract-callers, 88-census-generality-fresh → exit 0 each (on the tree rebased onto 1b6d00133; the first census run was ended by the reviewer's own 280 s limit). The 8 files the wave names → 312 passed (same tree).
- Main moved after the suite (T-P6-137, T-P6-111): rebased onto d5bc14afd; typecheck, hygiene, the three generators and 25 test files (the task's, annotated-pattern, destructuring, exact, flow, class, typeof-value, conversion-point-guard, vitest-projects) → exit 0, 1403 passed. The check-steps and the suite were not run again.
- Regenerated artifacts (R4): none listed, all three `--check` clean.
- Baseline-only: not measured (no full check).
- Flakes: none.
- Main moved again before the merge (T-P6-140, translate and narrowing): rebased onto 57d27cc13; typecheck, hygiene, the three generators, and the task's, flow-relations-below, ownership-exact, convert and that task's test files → exit 0, Tests  761 passed (761).
