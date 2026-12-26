---
id: T-P6-217
title: "With `noUncheckedIndexedAccess` off, `return xs[0]` from a function that returns `unknown` is refused TSL-E246"
phase: P6
lane: front
status: done
owner: wf177-impl-T-P6-217
claimed_at: 2026-12-26T00:51Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/test/unchecked-element-as-unknown.test.ts"
  - "packages/front/test/fixtures/unchecked-element-as-unknown/**"
  - "packages/translate/test/unchecked-element-as-unknown.test.ts"
  - "packages/translate/test/fixtures/unchecked-element-as-unknown/**"
  - "packages/front/test/unchecked-index-names.test.ts"
  - "packages/front/test/fixtures/unchecked-index-names/input.ts"
  - "packages/front/test/unchecked-index-uses.test.ts"
  - "packages/front/test/fixtures/unchecked-index-uses/input.ts"
  - "packages/front/test/unknown-element-is-array.test.ts"
  - "packages/translate/test/unknown-element-names.test.ts"
  - "packages/translate/test/fixtures/unknown-element-names/unchecked/input.ts"
  - "packages/translate/test/unknown-inside-literals.test.ts"
  - "packages/translate/test/fixtures/unknown-inside-literals/unchecked/refused.ts"
  - "spec/README.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-401                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-217 — unchecked element returned as unknown

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf176-impl-T-P6-210: found by the probe of that task, with no `?.` in play unless said. Loud: a located refusal.

## Goal
With the flag off, an element read that lands at a place typed `unknown` is accepted, as it is with the flag on.

## Why
```ts
export function first(xs: unknown[]): unknown { return xs[0] }
export function name(xs: unknown[]): string { const y = xs[0]; return typeof y }
```
is refused with the flag off: "an index read whose use needs the element", and for `name` "a name bound to an index read and of `unknown` elements". `unknown` admits `undefined`, so neither use rests on the weakened type. `useTakesAbsent` asks an argument for a parameter that takes any value, and a returned value only for a `T | undefined`.

T-P6-204 admits the element of an `unknown[]` in place wherever it lands at an `unknown` place (`first` above, an arm, a member of a literal). The name (`name`) and the element of a `string[]` are left.

## Read first
- `packages/front/src/lower/expr.ts`: `uncheckedIndexReadType`, `useTakesAbsent`, `contextTakesAnyValue`, `bindsName`
- `packages/front/src/lower/stmt.ts`: `bindName`

## Instructions
1. Red first: an element of `unknown[]` and of `string[]`, returned, an arrow body, bound to a name declared `unknown` and to one with no annotation, with no nil and under `?.`.
2. Ask one question for every position: does the place take `undefined`?

## Acceptance criteria
- [x] `npx vitest run packages/front/test/unchecked-element-as-unknown.test.ts packages/translate/test/unchecked-element-as-unknown.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each form of instruction 1 that is admitted
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 — deferred to the sentinel (§9.2)

## Out of scope
- The reads of a list and of a record field through `?.` (T-P6-210).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T01:39Z · wf177-impl-T-P6-217 · in-progress → review
- Did: two general questions in place of the rules per position. `packages/front/src/lower/expr.ts`, `lower/stmt.ts`; no translator change.
  - **Is the element declared at a type that admits `undefined`?** (`elementDeclaredAbsent`, `admitsUndefined`, asked by `uncheckedIndexReadType`.) For `unknown`, `T | undefined` and a union of holders one of which has such an element, the flag adds nothing to the type, so the checker types and narrows the read alike with the flag on and off, and it is lowered alike: bound to a name (`name` of the Why), destructured, narrowed by `typeof`, `Array.isArray` or a nil test. The evidence is the checker's type: the model's list of a match array says `string | undefined` where the library declares `string` (rows of T-P6-88 and T-P6-90 catch that mutant). The exceptions for `unknown` in `lowerElementAccess`, `bindsName` and `bindName` are gone.
  - **Does the place take `undefined`?** (`landsUnread`, `useTakesAbsent`.) An element of another type is `undefined` at any place typed `unknown`: a returned value, an arrow body, a declaration, an assignment, an item of a literal, an arm, a function body on its way there; also where it is thrown, and as the operand of `as T` where `T` admits `undefined`. What holds it has the type of the place, by the `LANDED` set of T-P6-185 and T-P6-204.
  - Refused as before, because the checker types something by the element: below `satisfies` or `as const`, by a type parameter, in an inferred result, and in the value of an assignment that is read (`(o = { v: xs[0] }).v.length`). `isPartOfValue` did not know the shorthand `{ v }`, a hole of the same kind.
  - `takesTheValue` knows a declaration, so with the flag on `const y: unknown = x` is accepted too where `x` was narrowed to a union of kinds or to a typed list (`TSL-E101` before; row `uDeclaredKinds`).
  - Spec: `TSL-E246` narrowed, CCR-EL-401 (`spec/components/008-tsl-diagnostics.md`, `spec/README.md`).
- Red first: the two test files with `expr.ts` and `stmt.ts` of `main` → 4 failed (4).
- Acceptance:
  - `npx vitest run packages/front/test/unchecked-element-as-unknown.test.ts packages/translate/test/unchecked-element-as-unknown.test.ts` → exit 0, 4 passed (in the affected run below): 61 functions, each called with the element there and absent, 234 `#guard`s in real Lean against Node; 28 refused functions
  - `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check` → exit 0 each, nothing changed
  - `pnpm check` → deferred to the sentinel (§9.2)
- Affected tests, on the rebased tree: 159 files of front and translate, `tests/vitest-projects` and the source guards, `--maxWorkers=4` → exit 0, 3453 passed. The panic sweep passes with its `SWEEP` list as T-P6-206 left it.
- Gates → 0 each: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-217`, `check-registries`, `check-links`, `check-ccr`; `TSL_PARTIAL_OK=1 run-check --step` 11, 12, 13, 60, 70, 71-census-freshness, 71-tsir-determinism, 72, 73, 74, 82, 83, 84, 85, 88.
- Moved rows, each a refusal this task removes: `unknownElement` (T-P6-90) and `unknownResult` (T-P6-88), now equal to the flag-on TSIR; `arrayElement`, `stringElement` (T-P6-173); `name`, `pattern`, `narrowed` (T-P6-100, `refused…` before, now Node-vs-Lean rows). `other` (T-P6-204) keeps its refusal over a literal the checker types.
- Tree: `1fb867507` before this entry; base `910327bee`.
- Mutations (hand-applied, 41, before the last rebase, whose one conflict in `src` was the import lines): 40 killed.
  - `front/unchecked-element-as-unknown` kills 35: the declared element or the read's own type never asked; `unknown`, `undefined`, `void`, no option admitted; no list, no map value, no member of a union, no property read, no index signature; some → every; no `unknown` fact, no `undefined` fact; an `unknown` place never, a throw never, no assertion, an assertion to `unknown` not; the landing not noted; no assignment, any assignment, any operator; `satisfies` not asked; an assignment always or never; a `return` not climbed, or stopped at; a statement or a `for` that reads the value, any parent that does not, the `for` condition; no declaration; no shorthand; the name keeps its option, or never.
  - `unchecked-index-names` kills 3: an option of `null` admitted, the kind of node not asked, the model's type taken as the evidence. `translate/unchecked-element-as-unknown` kills 1: no `<T>x`. `lower-panic` kills 1: the model not asked first.
  - 1 survives, equivalent today: no `any` fact. An element the checker types `any` is refused `TSL-E100` before this question, narrowed too (probed). T-P6-215 types it as the carrier, and then the fact decides.
- Limits, filed (plan commit `910327bee`), all loud: T-P6-268 (an `unknown` value assigned to a `let`, so `o = { v: ss[0] }` too), T-P6-269 (an element inside a literal at a place typed `T | undefined`), T-P6-219 extended with the casts (`x as unknown`, `{ v: x } as Box`). `xs[0] ?? 1` is T-P6-219's. No other open task of the family is closed: they refuse with the flag on.
- Estimate miss: the task needed `stmt.ts`, the spec and five existing test files; all in `touches` since the claim.
- Regenerated artifacts: unchanged
- Hub: `packages/front/src/lower/expr.ts`: clean against T-P6-206 (`git merge-tree`, before it merged); hub conflict resolved after its merge: `expr.ts`, import lines only, no function. No other active holder now.
- Baseline-only: not measured (no full check, §9.2). Flakes: none.
- Evidence: the commits of this branch
- Deviations: 1. The change was drafted and probed in the scratch directory while the hub was full, and applied here after the claim. 2. `vitest.config.ts`: one `SPAWNING_TESTS` entry (§8). 3. The package suites were not run (§9.2, the reviewer's).
- Next: the reviewer runs the `packages/front` and `packages/translate` suites, the static steps and the digest of §9.2 rule 3. T-P6-215 (blocked) changes `atUnknownPlace` and `lowerElementAccess`: its rebase keeps the line on `absentElementType` before its own rule.

### 2026-12-26T02:28Z · wf177-rev-T-P6-217 · review → done
- Verdict: **approved**, merged under PROTOCOL §9.2. No finding; no code or test changed by the reviewer.
- Diff: 23 paths, all inside `touches` on `main` (`--touches-diff` → 0); no tracker edit. Deviations accepted: the `SPAWNING_TESTS` entry is membership only (§8); the spec row matches the behaviour probed; the mutants, not re-run by the implementer after its rebase, are sampled below on the rebased tree.
- Acceptance: the two test files → exit 0, 4 passed; with `expr.ts` and `stmt.ts` of `main` → 4 failed. `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples --check` → 0, nothing to regenerate (R4).
- Probes with the flag off, about 95 functions beside the fixtures:
  - some 55 read a value at the weakened type (a type parameter bounded by `() => unknown`, by `Box`, by a list; `satisfies` over a function, a method, a getter; an immediately called function; an assignment read by `while`, `throw`, `return`, an arrow body or a literal; two index signatures; a guarded receiver; a cast): none is accepted, but `(xs[0] as string | undefined) as string`, whose narrowing cast is a recorded assumption that fails in the model where the element is absent.
  - 23 calls of accepted forms outside the fixture (`for` initializer, enum element, rest parameter, truthiness arm, reassigned and destructured `string | undefined`, both casts) → Lean gives Node's value on each, absent element included.
  - The accepted functions extract alike with the flag on and off. Three (`okLit`, its caller, `okTest`: a conditional whose arm is an element narrowed by a test) are accepted off and refused `TSL-E512` by the translator on: loud, the same on `main`, a union of kinds at an `unknown` place. Filed as T-P6-275.
- Mutations: 17 of the implementation, 17 killed by the four affected front test files; 1 of the new Node-vs-Lean test (a wrong expected value), caught by Lean.
- Pre-merge gate, on base `f2c3d043d`: `packages/front` → 10671 passed (record 32eae99b5cd69486), `packages/translate` → 4256 passed (record 15151e98d4d68a87); source guards and the wave's file list → 579 passed; digest of the corpus report → 0; static steps, 71 to 74 and 88 → exit 3 (its pass); `typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-registries`, `check-links`, `check-ccr` → 0.
- `main` moved to `23fd4c0a0` (T-P6-237: Effect channels, `map-type.ts`). Rebased; one append-only conflict in `fixtures/README.md`, both rows kept. Run again there: the generators, the static steps, the spec checks, the digest, and the effect, types, panic, unchecked and unknown tests of both packages with the guards → 73 files, 2052 passed.
- `pnpm check`: deferred to the sentinel (§9.2). Baseline-only: not measured. Flakes: none.
