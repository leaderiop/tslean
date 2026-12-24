---
id: T-P6-120
title: "The constructor of a class merged with an interface builds a record without the interface's fields"
phase: P6
lane: front
status: done
owner: wf145-impl-T-P6-120
claimed_at: 2026-12-24T17:50Z
size: S
priority: normal
depends_on: [T-P6-102, T-P6-106]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/merged-class-constructor.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/lower-panic-classes.test.ts"
  - "packages/front/test/merged-class-records.test.ts"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-120 — the constructor of a merged class

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by `wf136-impl-T-P6-102`, which met it in its fixture `panic-classes/user.ts`.

## Goal
The constructor of a class merged with an interface is refused when the record it would return lacks a field the interface declares. No `extracted` function builds a record that misses a required field.

## Why
No checker panic is involved. TypeScript accepts:

```ts
export interface Merged { readonly inner: Holder }
export class Merged {}
```

The type mapper declares `Merged` as the interface's record, `{ inner: Holder }`. `lowerClassConstructor` reads the fields of the class body only, so `Merged.constructor` is `extracted` with the body `return { k: "object", decl: …#Merged, fields: [] }` (seen in the TSIR of the T-P6-102 fixture). At run time `new Merged().inner` is `undefined`. What the translator and Lean do with this TSIR was not measured.

## Read first
- `lowerClassConstructor` in `packages/front/src/lower/module.ts`, the merged-class branch of `packages/front/src/types/collect.ts`, T-P6-106

## Instructions
1. Compare the fields the constructor builds with the fields of the declared record, and refuse the constructor, located and naming the missing field. A caller is refused `TSL-E217`.
2. Decide an optional field of the interface from what `new` builds (the key is absent), and test it.
3. Update the `Merged` rows of the T-P6-102 test in `lower-panic.test.ts`.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/merged-class-constructor.test.ts` → exit 0, red before the fix
- [x] `npx vitest run packages/front/test/lower-panic.test.ts` → exit 0
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/front` → exit 0
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- A class merged with an interface the type mapper refuses (T-P6-106).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T18:12Z · wf145-impl-T-P6-120 · in-progress → review
- Did: `packages/front/src/lower/module.ts`: `lowerClassConstructor` compares the fields it built with the declared record of the class and refuses the constructor `TSL-E121`, located at it (at the class when it has none), naming the first required field it does not build. A caller is refused `TSL-E217` by the existing closure. New test `packages/front/test/merged-class-constructor.test.ts` (13).
- Decided: an **optional** field of the interface is absent from the record, as from the instance, so the constructor stays `extracted` (Instructions 2). A required field that may hold `undefined` is required, and refused.
- **A method counts as a missing field, so a merged class with an instance method has no extracted constructor.** The declared record of a merged class is the whole instance type: a method of the class body is a required function field there, and `new` does not build it (it is on the prototype). Leaving it out would keep an `extracted` function that builds a record without a required field, which the Goal forbids.
- Measured on `main` (the Why had not): the translator accepts the old TSIR and prints `return ({ } : Record_C)` for a structure whose field `inner` (or `m`) has no default. The Lean was not compiled.
- Acceptance:
  - `npx vitest run packages/front/test/merged-class-constructor.test.ts` → exit 0, 13 passed. Red without the rule: 7 of the first 12 rows failed (mutant 1 below, which is `main`'s behaviour).
  - `npx vitest run packages/front/test/lower-panic.test.ts` → exit 0, in one run of 13 files, 415 passed: also `lower-panic-classes`, `merged-class-*`, `merged-declaration-outcome`, `class-*`, `imported-class-types`, `record-class-*`
  - mutants: below
  - `npx vitest run packages/front`: not run, left unticked for the reviewer (§9.2 step 3)
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Cheap gates, exit 0 each: `pnpm typecheck:packages`; `node scripts/check-front-hygiene.mjs`; `node scripts/check-plan.mjs`; `node scripts/check-plan.mjs --touches-diff T-P6-120` (5 paths inside); `gen-tsir-goldens.mjs --check` (53 byte-identical); `gen-corpus-lean.mjs --check` (158 byte-identical); `gen-loop-examples.mjs --check`; `npx vitest run tests/vitest-projects.test.ts`; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` for each of 71-census-freshness, 71-tsir-determinism, 73-assumptions, 88-census-generality-fresh
- Tree: 5c174295d2023102712d4f9be9168ebe9a8b5db0 (commit 4da612252, before this entry); base ca0c0a0ad
- Baseline-only: no full check run
- Probes: 8 hand-applied mutants, 8 killed, run on `merged-class-constructor.test.ts` and `merged-class-records.test.ts`:
  - no refusal → 7 "refused, naming the missing field" rows, "merged with an interface that maps"
  - an optional field required too → "after an optional field", both "an optional field" rows
  - `values.has` inverted → 11 rows
  - the last missing field named → "the first of two" (survived first; the row was added for it)
  - located at the class → "a field and a constructor, located at the constructor"
  - function fields exempt → both method rows, "merged with an interface that maps"
  - option-typed fields exempt → "a field that holds undefined is required"
  - only when no field is built → "a field and a constructor", "merged with an interface that maps"
  - Not mutated: `record?.k === "record"` only narrows the type; a merged class whose record is not declared is refused before the constructor is lowered (T-P6-106).
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: (1) T-P6-119 moved the `Merged` rows of Instructions 3 to `lower-panic-classes.test.ts`; it was added to `touches` in the claim commit, and `lower-panic.test.ts` needed no change. In it, `Merged.constructor` is now refused in the unfaulted run, so it left the rows a panic changes. (2) `merged-class-records.test.ts` (T-P6-106) added by `plan(amend)` ca0c0a0ad: its row "merged with an interface that maps" expected the constructor of a class with the method `get` to be `extracted`; it now expects `TSL-E121`.
- Open: an interface merged through `declare module "./a"` does not reach this rule: the declared record there is the class's own, and a read of the interface's field was refused `TSL-E214` in a probe.
- Next: reviewer: the method decision above is the one to judge.

### 2026-12-24T18:16Z · wf145-rev-T-P6-120 · review → in-progress (changes requested)
- Verdict: **changes requested**, one defect in the code. The rule exempts every optional field; the exemption is wrong for an optional field that is a **method of the class body**, and the result is a silent wrong translation.
- [x] **`m?()` with a body in the class.** Type-valid, `target: ES2022`:

  ```ts
  export interface C {}
  export class C { m?(): number { return 1 } }
  export const f = (): number => { const c: C = new C(); const m = c.m; return m === undefined ? 0 : 1 }
  export const h = (): boolean => { const c: C = new C(); return c.m === undefined }
  ```

  `C.constructor`, `f`, `h` are all `extracted`. The record `C` is `{ m? }`, the constructor returns `fields: []`, so the TSIR of `f` gives 0 and of `h` gives true. At run time `m` is on the prototype: `f()` is 1 and `h()` is false (run on Node). The same with a built field beside it (`readonly n: number = 1; m?(): number { return this.n }`). `main` has it too, but it is this rule's case: the comment of the new code, "An optional field is absent from the record built here, as from the instance", is false here. The class without an interface is safe (`c.m` is refused `TSL-E214`).
  - Fix tried by hand and reverted: `(!f.optional || shape.methods.some((m) => m.key === f.name)) && !values.has(f.name)`. Both merged-class test files stay green, `C.constructor` is refused `TSL-E121`, `f`, `h` and `make` `TSL-E217`.
  - Correct the code comment, and the message: such a field is not one "the record requires".
  - Add the row (with and without a built field), and record the mutant "the optional method exempt again" → that row.
- [x] File the `declare module` gap of the *Open* line as a task (§6 step 5), or show with a test that every read of the augmented field is refused; one probe is not evidence for a rule that is known not to apply.
- Accepted: the required-method decision (a merged class with an instance method has no extracted constructor): the record requires it, and `new` does not build it. Deviations 1 and 2: both paths are in `touches` on `main`, and the changed rows follow from the rule.
- Acceptance: `npx vitest run` of `merged-class-constructor`, `merged-class-records`, `lower-panic`, `lower-panic-classes` → 276 passed. `npx vitest run packages/front`: not run (step 5, only on approval).
- Cheap gates, exit 0 each: `pnpm typecheck:packages`; `check-front-hygiene.mjs`; `check-plan.mjs`; `check-plan.mjs --touches-diff T-P6-120` (5 paths inside). Tracker diff empty. The generators' `--check` were not re-run.
- Probes: 4 mutants, 4 killed: rule off → 9 rows; optional fields required → 3; only when no field is built → 2; methods of the class exempt → 2. 20 throwaway class shapes: inherited, repeated, `undefined`-typed and quoted fields, accessors, index and call signatures, generics and base classes are refused or built correctly.
- Baseline-only: no full check run
- Flakes: none
- Next: implementer: the two boxes above, then `review`.

### 2026-12-24T18:30Z · wf145-impl-T-P6-120 · in-progress → review
- Did (commit 2952583bd), both boxes of the review:
  - `packages/front/src/lower/module.ts`: an optional field of the record is exempt only when it is not a method of the class body. `m?()` with a body, with or without a built field beside it, now refuses `C.constructor` `TSL-E121`, and the functions that build the class `TSL-E217`. The two comments are corrected, and the message says "does not build m, a field of the record …" instead of "requires".
  - `packages/front/test/merged-class-constructor.test.ts`: 3 rows: the optional method alone and beside a built field (refused), and an optional method that only the interface has (extracted: the instance lacks it).
  - The `declare module` gap is filed as **T-P6-142**. More probes showed that the earlier *Open* line was wrong: not every read is refused. `c["inner"]` and a widening of `C` into a record that requires `inner` are `extracted`. The Lean of the first does not compile, and the translator refuses the second (`TSL-E512`). No silent wrong result was found there.
- **Found on the way, filed as T-P6-141 (critical-path):** a silent wrong translation with no merged class. `r(new C())`, where `C` has the method `inner` and the parameter of `r` is an interface with `inner?`, is `extracted` and gets `inner := none`. The compiled Lean gives `true`, Node `false`.
- Acceptance:
  - `npx vitest run packages/front/test/merged-class-constructor.test.ts packages/front/test/merged-class-records.test.ts` → exit 0, 34 passed. The 2 refused rows fail on the previous rule (mutant 1).
  - `npx vitest run` of `merged-class*`, `merged-declaration-outcome`, `lower-panic*` (`lower-panic.test.ts` included), `class-*`, `imported-class-types`, `record-class-*` in `packages/front/test` → exit 0, 15 files, 573 passed
  - `npx vitest run packages/front`: not run, left unticked for the reviewer (§9.2 step 3)
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Cheap gates, exit 0 each: `pnpm typecheck:packages`; `node scripts/check-front-hygiene.mjs`; `node scripts/check-plan.mjs`; `node scripts/check-plan.mjs --touches-diff T-P6-120`; `gen-tsir-goldens.mjs --check` (53 byte-identical); `gen-corpus-lean.mjs --check` (158 byte-identical); `gen-loop-examples.mjs --check`; `npx vitest run tests/vitest-projects.test.ts`; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` for each of 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 88-census-generality-fresh
- Tree: 437a540c8f022e9c46bf681ba5825d2237ea15ea (commit 2952583bd, before this entry); base ca0c0a0ad
- Baseline-only: no full check run
- Probes: 6 hand-applied mutants of the changed condition, 6 killed, on the two merged-class files:
  - the optional method exempt again → "an optional method of the class, which a read finds on the prototype", "… beside a built field"
  - every optional field refused → "after an optional field", "an optional field, absent as in the instance", "an optional method of the interface only", "an optional field beside a built one"
  - only methods refused → 7 "refused" rows
  - `isMethod` inverted → the two optional-method rows
  - the optional method refused only when no field is built → "… beside a built field"
  - `values.has` dropped → 6 rows
  - Shapes that need no row: `m?()` in one declaration and `m()` in the other is a type error (TS2386); a getter merged with an optional field, or an optional `toString`, refuses the class `TSL-E310`; `"m"?()` and `m?()` without a body are refused by the rule.
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: none new
- Open: T-P6-141, T-P6-142
- Next: reviewer: rebase, `packages/front` suite.

### 2026-12-24T18:48Z · wf145-rev-T-P6-120 · review → done
- Verdict: **approved**, merged under §9.2. Both findings of the first review are closed: the optional method of the class body is refused, and the module augmentation is T-P6-142. The two older deviations stand as accepted; no new one.
- Acceptance, on the branch rebased onto 9539f4fe8:
  - `npx vitest run` of `merged-class-constructor`, `merged-class-records`, `lower-panic`, `lower-panic-classes` → exit 0, 279 passed
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` → exit 0, 214 files, 9838 passed; record 95550f2562e3efad
  - the wave's 8 cross-package files (`tests/vitest-projects.test.ts` … `adapter-effect.test.ts`) → exit 0, 312 passed
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Cheap gates, exit 0 each: `pnpm typecheck:packages`; `check-front-hygiene.mjs`; `check-plan.mjs`; `check-plan.mjs --touches-diff T-P6-120` (5 paths inside); `gen-tsir-goldens.mjs --check` (53), `gen-corpus-lean.mjs --check` (158), `gen-loop-examples.mjs --check`; check-steps 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 88-census-generality-fresh. Tracker diff empty.
- main moved after the gate by plan commits and T-P6-123 (`scripts/check-steps/89-generality-proofs.mjs`, `tests/step-record.test.ts`), which this diff does not affect; after the second rebase only the merged-class tests, `check-plan.mjs` and `--touches-diff` were run again.
- Probes: 5 mutants, 5 killed, on the two merged-class files: the optional method exempt → 2 rows; required fields exempt → 7; `isMethod` compares another key → 2; the refusal only without a constructor → 2; only the first field of the record looked at → 4. 19 throwaway shapes (inherited and overridden members, a merged base, a static of the same name, async, generator, generic, overloaded, computed, numeric, private and symbol methods): each is refused or built correctly, but one:
- **Found, filed as T-P6-144 (critical-path; T-P6-EXIT waits on it):** an optional field named as an `Object.prototype` member (`hasOwnProperty?`) is read as absent; Node finds the inherited member. It needs no class (`v({})`), so it is not this task's defect.
- Regenerated artifacts (R4): none listed, all byte-identical
- Baseline-only: no full check run
- Flakes: none
- Next: none
