---
id: T-P6-253
title: "A place `T | undefined` that a type predicate claims is `string & { … }` keeps its option: `e.length` is emitted at `Option JsNum`, and a false claim reads `undefined` where Node throws"
phase: P6
lane: front
status: done
owner: wf185-impl-T-P6-253
claimed_at: 2026-12-25T23:55:19Z
size: S
priority: critical-path
depends_on: [T-P6-244]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/test/present-by-claimed-intersection.test.ts"
  - "packages/translate/test/fixtures/present-by-claimed-intersection/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-253 — a place claimed present by an intersection

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf183-rev-T-P6-244, from the probes of its review. Older than T-P6-244: the emission of `main` at 9ab6ec331 is the same.

## Goal
A read of a place `T | undefined` (or `null`, or both) that a type predicate claims is an intersection without the nil is a read of the present value, as it is after a predicate that claims `T`.

## Why
```ts
interface Truth { readonly toBool: boolean }
const q = (x: string | undefined): x is string & Truth => true
export function b(e: string | undefined): number { return q(e) ? e.length : 0 }
export function el(e: string | undefined): string | undefined { return q(e) ? e[0] : "" }
```

is emitted as `if q_3 then (Option.map JsString.length e) else 0`: Lean rejects it (`Option JsNum` at a `JsNum`). A union of literals and a list do the same. `e[0]` read at `string | undefined` elaborates: `Option.bind e (fun p => JsString.get p 0)`, which is `undefined` when the claim is false, where Node throws a TypeError. After `x is string` the option is taken with `getDM` and a false claim is a model failure; a record (`R & Truth`) is right too.

The checker's type `string & Truth` has no TSIR shape, so `lowerIdentifier` keeps the type the local is declared at, with its nil. The checker does know that the nil is gone.

## Read first
- `packages/front/src/lower/expr.ts`: `lowerIdentifier`, the comment "Flow narrowing can leave a type with no TSIR shape"

## Instructions
1. Red first: a string, a union of literals, an enum, a list, a set, a `Date`; each nil; a `.length`, an element, the value returned and passed; a true and a false claim, Node against Lean.
2. Where the narrowed type has no shape, keep the declared type without the nils the checker says are gone. One rule for every such type, not a list of kinds. Look for the same fallback at a field and at an element.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/present-by-claimed-intersection.test.ts packages/translate/test/field-added-by-predicate.test.ts` → exit 0, the first red before the fix, Node against real Lean
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- A field the intersection claims (T-P6-223, T-P6-244).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T00:27Z · wf185-impl-T-P6-253 · in-progress → review
- Did: `packages/front/src/lower/expr.ts`. New `withoutLostNils(declared, narrowed)`: where the checker's type of a read has no TSIR shape, the read keeps the type its place is declared at, without each nil that the checker's type leaves out. New `admitsNil(type, nil)` asks that of the whole type: a union by some member, an intersection by every member, a type parameter by what it is bound to, `NoInfer<X>` by `X`; `never` and an unresolved form may hold the nil, so nothing is taken away.
- One rule for every such read: a name; a field, by its name, by a fixed key, through a chain and by a key of a union (`t[k]`, T-P6-224); an element of a list, a unit of a text, a member of a tuple; the operand of a `!` (`placeReadType`, `declaredFieldType`, `declaredElementType`). These, a name apart, were refused TSL-E108 before.
- The same cause, found by the probes: `e !== undefined ? e : d` in a generic function. The checker leaves `T & {}`, so `function orElse<T>(e: T | undefined, d: T): T` was refused TSL-E512; it is emitted now, and `e!` too.
- Acceptance:
  - `npx vitest run packages/translate/test/present-by-claimed-intersection.test.ts packages/translate/test/field-added-by-predicate.test.ts` → exit 0. With the `expr.ts` of `main` both tests of the new file fail
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → 0, 53 byte-identical; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 0, 158 byte-identical
  - mutants: below
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Cheap gates, on the tree rebased onto 2778b82cb: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0; `gen-loop-examples --check` → 0; `node scripts/run-check.mjs --step` of 10 11 12 13 65 66 67 74 77 79 82 83 84 85 86 → 3 (the pass of a partial run); `node scripts/tsl-census.mjs --corpus generality --check` → 0; `npx vitest run packages/cli/test/verify.test.ts -t "exits 0, writes a schema-valid report"` → 0
- Tests the diff affects: 157 files run by name (every front, translate and cli file that names one of the refusal codes concerned; the generic, nil, narrowing, predicate, union, element, unknown and panic files; the source guards) → exit 0, 4526 passed. The whole package suites are the reviewer's (§9.2).
- Probes: 38 hand-applied mutants on the final tree, 37 killed, by `present-by-claimed-intersection.test.ts` ("Node" = the values, "refused" = the test of refused.ts), one by `unknown-element-is-array.test.ts`:
  - place: never the declared type → Node, refused; with its nils → Node; a type that holds `any` admitted → `objectElement stays refused TSL-E100`; name: never the declared type → Node, refused; with its nils → Node
  - field: no declared type, chain dropped, optional flag ignored → Node; the first variant decides → refused; keys: no declared type, chain dropped → Node
  - element: no declared type, no tuple, no array, no text, a chain dropped, never absent (list, text) → Node; `unknown` admitted → refused; absence ignored, always absent → Node; `!` without the rule → Node
  - nils: each always kept, always gone, taken from the claim alone → Node; an option of an option → refused
  - `admitsNil`: union by every member, union not asked, intersection by some member, intersection not asked, parameter not bound, parameter without a nil, `never` decides, substitution not followed → Node
  - survivor: the undecided facts reduced to `never` (`void`, `any`, `unknown`, an indexed access and a conditional type dropped). No program found reaches a read whose declared type is mapped and whose narrowed type has such a member outside an intersection that excludes the nil already. Kept: without it an unread form would take a nil away.
- hub packages/front/src/lower/expr.ts: clean (`git merge-tree --write-tree` with `tsl/T-P6-206-library-containers-by-declaration` → exit 0)
- Baseline-only: no full check run (§9.2)
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: 1. The claim was made while 10.1 % of the processor was idle, under the 25 % the load guard of §14 asks for: the script printed the reading and did not test it. The work after it waited for 26.4 %. 2. The change was drafted in a detached worktree before the claim, while the hub was full; the branch was made after it. 3. The first run of the affected tests failed one test, `objectElement` (`Array.isArray` of an element declared `object`): the rule had admitted it. Such a type holds `any` and stays refused TSL-E100 at a field and an element; a name keeps the reading it has on `main`. 4. touches +`fixtures/README.md` in the claim (provenance row).
- Open: T-P6-264, a value made of such a read (`const c = e`, `e ?? d`, a pattern, a spread, `filter`) is refused; T-P6-265, `NonNullable<T>` and an optional field typed `T` are refused. Both loud, both on `main` before.
- Next: the reviewer runs the pre-merge gate of §9.2.

### 2026-12-26T00:50Z · wf185-rev-T-P6-253 · review → done
- Verdict: approved, merge first (§9.2). Tree rebased onto eb34474c3; the later commits of `main` change plan files only.
- Acceptance, my own runs: `npx vitest run packages/translate/test/present-by-claimed-intersection.test.ts packages/translate/test/field-added-by-predicate.test.ts` → 0; with the `expr.ts` of `main` both tests of the new file fail. `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check` → 0
- Probes, about 50 functions, Node against the real Lean: the nil asked of a claimed name, field, element and member (`=== undefined`, `=== null`, `typeof`, truthiness, `switch`, `=== p`), `+`, a template, `?.`, aliases, a record, a boolean, a loop, a nested list, generic functions with an early return, a truth test and a list; `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` off. Every row that was emitted and evaluated is Node's value or a model failure; none is a wrong value. The rest is refused, located.
- Mutants: 25 of `expr.ts`, 19 killed (the `any` guard by `packages/front/test/unknown-element-is-array.test.ts`). 6 survive, no program found that tells them apart: `any`/`unknown` not undecided; the three guards of a receiver whose type is refused (the declaration is refused either way); a variant without the field (the checker refuses the read); an unbound type parameter. The test itself: a row of the table of failures dropped → red.
- Finding, closed here (§9.2 rule 2): the survivor of the implementer's log ("no program found") has one for three of its facts. Rows added, each red under its mutant: `unresolvedIndex` (`indexedAccess`), `unresolvedConditional` (`conditional`), `voidKept` (`void`); and `neverMember` (a member of a tuple taken as maybe absent).
- Finding, closed here: the new test reaches a child process and was not in `SPAWNING_TESTS`: `tests/vitest-projects.test.ts` failed, 0 after the entry in `vitest.config.ts` (§8, the array only).
- Pre-merge gate: `heavy.mjs --kind suite -- npx vitest run packages/front` → 0, 10393 passed (no record: the `SPAWNING_TESTS` entry was committed during it, no file of front changed); `packages/translate` → 0, 4255 passed, record a2b301f86fd14b21; `typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff` → 0; the static steps of §9.2 → 3 (their pass); steps 71 (both), 72, 73 → 0; `tsl-census --corpus generality --check` → 0; the digest test of `verify.test.ts` → 0; every source guard → 0; the eight named files → 0 after the entry above.
- Deviations judged: 1 the load guard on the claim, disclosed, no effect on the result; 2 no edit of the primary checkout, accepted; 3 right, and its guard has a killer; 4 made on `main` in the claim.
- R4: no regenerated artifact changed. Tracker diff on the branch: empty. hub packages/front/src/lower/expr.ts: clean with T-P6-206.
- Baseline-only: no full check run (§9.2). Flakes: none.
