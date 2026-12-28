---
id: T-P6-306
title: "`[]` at a place typed `string | string[]` is typed as the union: Lean rejects the module, or it is refused TSL-E512 in an arm"
phase: P6
lane: front
status: done
owner: obj-O5
claimed_at: 2026-12-27T17:38Z
size: S
priority: normal
depends_on: [T-P6-361]
human_gate: null
touches:
  - "packages/front/src/lower/expr/demanded-type.ts"
  - "packages/front/src/lower/expr/array.ts"
  - "packages/translate/test/empty-list-at-a-union.test.ts"
  - "packages/translate/test/fixtures/empty-list-at-a-union/**"
  - "fixtures/README.md"
  - "packages/front/test/ownership-exact.test.ts"
  - "spec/README.md"
  - "spec/components/009-discriminated-unions.md"
  - "vitest.config.ts"
  - "packages/translate/test/recorded/**"
  - "spec/changes/CCR-EL-451.md"
kpis: [TSL-C3]
adrs: []
evidence: ["commit 202c8d002"]
ccr: CCR-EL-451
---

# T-P6-306 — an empty list at a union that holds a list

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf190-impl-T-P6-275, from the fixture of T-P6-275. The same on `main` at 94e904bef.

## Goal
`[]` is the empty list of the list member of the union its place is typed by.

## Why
```ts
export function a(): string | string[] { return [] }
export function b(): string | string[] { const x: string | string[] = []; return x }
export function c(): number { return f([]) }
function f(x: string | string[]): number { return x.length }
export function d(c: boolean): string | string[] { return c ? [] : ["b"] }
export function e(x: string[] | undefined): string | string[] { return x ?? [] }
```
`a`, `b` and `c` are emitted as `(TsLean.List.ofArray [] : Sum_StringOrArray)`, which Lean rejects (a type mismatch), so the module fails. `d` and `e` are refused `TSL-E512`, "StringOrArray → str[] has no conversion". `return ["a"]` is right.

`[]` has the checker's type `never[]`, so `lowerArrayLiteral` types it by its context, and `literalListContext` gives the context back when it is a union: the literal is recorded at the union itself.

Since T-P6-326 a union that also writes the empty tuple (`(): string | string[] | [] => []`) is typed as `string | string[]`, where it was refused `TSL-E103`: the same defect, and a row of this task.

## Read first
- `packages/front/src/lower/expr.ts`: `lowerArrayLiteral`, `builtTypeAt`, `literalListContext`

## Instructions
1. Red first, against Node: each form above, a member of a record literal, an argument, and the union with `undefined` and `null`.
2. The context of a list literal is the list member of a union of kinds, as it is already the list inside an option. A context with no list is no context.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/empty-list-at-a-union.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each form
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (PROTOCOL §9.2)

## Out of scope
- A union of two lists.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/demanded-type.ts`, `expr/array.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.

### 2026-12-27T18:37Z · obj-O5 · handoff (claimed → review)
- **Slice:** T-P6-306 and T-P6-334, branch `tsl/O5-empty-list-at-its-place`, worktree `../tsl-O5-empty-list-at-its-place`, code f86bb1271, tree 11f3438e22753fdc79a3a6b01d00516bc589daa3, on 1ebed8def (T-P6-386, T-P6-396 with the repairs of the review).
- **One question, two causes:** what `[]` is at its position. In 306 the position is a union that holds a list; in 334 an operator or a callback stands between the literal and its place.
- **Rule of 306** (`literalListContext`, `array.ts`): the context of a list literal is a list or a tuple, or the one list among the members of a union of kinds, below `undefined` and `null` too. Any other context is none. This is also the repair of the review of T-P6-386 (`[]` at a record), and `const x: Len = []` is refused with it.
- **Rule of 334, operators** (`binary.ts`, `landing.ts`): `&&`, `||` and `??` that hold a literal typed by its place have the type of the place, as a conditional has. A value of which `||` or `??` replaces the nil keeps its own nils: `(o && { ...o, kids: [] }) ?? d`. In the translator, `o && [1]` at `readonly number[] | undefined` with `o` an option of a value that is always truthy yields the nil only; it was `TSL-E500` for each right side, `[1]` too.
- **Rule of 334, callbacks** (`callback-place.ts`, new): where the checker's type of a call has no TSIR type, and a type parameter of the callee is fixed by the result of a callback written there and occurs in no other parameter, it stands for what the place of the call demands, as `qs.map<F>(…)` written out. The literals of the callback, its result, the call and the relation of the callback to its declared parameter (`call-flows.ts`) read that one answer. `map`, `flatMap`, `Array.from`, below `?.`, nested, in a block, in an arm.
- **Against Node in real Lean:** `empty-list-at-a-union` (14 functions) and `empty-list-below-an-operator` (38 functions) of translate; one changed answer of each is rejected. `flatMap`, `Array.from` with a function and `map` of a callback without a parameter have no model there: the test defines them after ECMA-262.
- **Stays refused** (`refused.ts`, each with its code): a call with no place (`.map(…).length`, `.map(…).filter(…)`), a key the place does not declare, a list at a record in what the callback gives or takes, `flatMap(() => [])` where the element is itself a list, a condition and the left side of `&&`, a type parameter that a first value fixes too, `Promise.all` of an `async` callback, a way of the callback without a value, `[]` at a record in every position, and `s && []` with a text `s`, whose falsy value has no carrier in the result.
- **Programs whose outcome moves:** accepted now, `TSL-E116` before: `callback`, `callbackPlain`, `andThen` of `spread-with-an-empty-array`, and `fmEmptyControl` of `ownership-exact`. The three functions left `refused.ts` of the first; the new fixtures run the same forms.
- **Recordings:** the document of `comments-and-checker-panic` and `container-of-a-claimed-record` changes in three annotations, each a `??` or a conditional with `[]` that has the type of its place now; the emitted Lean of `listNested`, the one whose element type changes, is the same. No golden, no corpus module and no census changed.
- **Mutants** (hand-applied): the first list showed four conditions that were not needed (no result type, no generator, not `async`, some member is the type parameter) and one rule that was narrower than its reason (`isReplaced`); that code is gone. On the code as it is, each branch of the new rules was mutated. Not killed, with the reason: the diagnostic inside a mapped place (the function that has such a place is refused already), two element types at one place and `undecided.length` (a union of two lists has no TSIR type, and no library parameter has two such members), `elsewhere` (the first value of `reduce` is refused first; no other function of the standard library has the shape), and `mentionsSubstituted` in `relateToUnion` (no parameter of a callback has a member that is neither). They only refuse more.
- **Checks:** 140 affected test files: 7356 passed, 2 failed. `record-tsir --check`, `gen-tsir-goldens --check`, `gen-corpus-lean --check`, steps 12, 60, 70, 71, 72, 83, 84, 85 and 88, the three spec checks. The panic sweep has a new target, `callback-place`, and seven kinds of read more for `unknown-holder-panic`.
- **The two failures** are of the base and repaired on `main` by T-P6-279: `receiver-mutation`, and `vitest-projects` (d).
- **Not run:** `pnpm check`, a whole package suite, the DRT mutation run, Stryker.
- **Found on the way** (O5): the operand of a spread in a list, `[...fs, ...gs.map(…)]`, has no contextual type; `new Map<K, V>([...m])` with values of another type stays `TSL-E512`, no part of this rule.
- **After the train:** a rebase needs `node scripts/record-tsir.mjs --check`; T-P6-382 (O7) also touches `call-flows.ts`.
- **Red first:** the forms of both task files were red on the code before (`TSL-E116`, `TSL-E512`, or rejected by Lean, as the task files say); the rows added later were not run on it one by one, a mutant of each rule fails.
- **Flakes:** none.

### 2026-12-27T20:10Z · obj-O5-rev-306 · review (T-P6-306 and T-P6-334): approved
- **No wrong value found.** About 200 own functions, some 75 of them admitted and compared, over places that demand more, less or something other than the callback gives (a narrower and a wider record, optional and mutable fields, a union, `| null`, `| undefined`, `| false`, `unknown`, `any`, `satisfies`, `as`, several returns, a throw, nested calls, the default of a parameter, the result of an `async` function, a class field), 12 or 24 calls each. What is admitted agrees with Node in real Lean. A key that the place does not declare is not lost in silence: a later read, widening or `JSON.stringify` is `TSL-E305`, and a later write through another name is `TSL-E313` or `TSL-E314`. Nothing that the base admitted is refused.
- **Falsy, not nil** on the left of `&&`, with `??` or `||` after it: `false` at `F | false` is admitted with the answer of Node; `""` there is `TSL-E500`; a number there (`0`, `NaN`) is `TSL-E500`, or its union is refused, so neither was run. No nil takes the place of one.
- **Four of the five guards named in the handoff as not reached are reached**, each by a program that the mutant answers with another code: `elsewhere` (`fs.reduce(() => [], undefined)`, of the standard library), two element types at one place, `undecided.length`, `mentionsSubstituted`. Rows added to `packages/front/test/empty-list-below-an-operator.test.ts`. No program is admitted without them. The fifth, the diagnostic inside a mapped place, has no program; it stays, since what is mapped there is a type only when it holds no diagnostic.
- **Users have no Lean model** of `flatMap`, of `Array.from` with a function, or of `map` with a callback without a parameter: each is an opaque external in the emitted Lean, about which nothing is proved. The definitions in the translate test are of the test alone. They are right for the types they are given: one level is flattened, an element that is `undefined` is kept, and a hole has no TSIR value.
- **Mutants:** 16 of 16 fail, the four guards by the new rows.
- **Tests:** the 40 test files of the two rules, the ownership of literals, the callbacks, the operators and the panic sweeps: 1905 passed; the one failure is `vitest-projects` (d), of the base, which passes on `main` (550dbc994). Steps 12, 60, 70 pass. No whole suite was run: the train does.

### 2026-12-28T01:08Z · obj-O1-rev-401 · review → done
- **review: approved**, obj-O5-rev-306, in the entry above. It lands with the first train of O1, whose commits I replayed on T-P6-451 (`git range-diff`: nothing lost). The evidence names the commits of the branch.
- Green on the train: typecheck, 53 goldens and 158 corpus files identical, the digest of the corpus unchanged, `tests/drt-mutation-post-state.test.ts`, `unsound-programs`, `false-theorems`. The gate follows.
