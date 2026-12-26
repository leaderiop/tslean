---
id: T-P6-301
title: "`Array.from<number>({ length: n })` is believed to hold numbers: a `typeof` test on its elements folds to true, and Node has `undefined` there"
phase: P6
lane: front
status: done
owner: wf193-impl-T-P6-301
claimed_at: 2026-12-26T11:22Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/claimed-results.ts"
  - "packages/front/test/claimed-element-types.test.ts"
  - "packages/front/test/fixtures/claimed-element-types/**"
  - "packages/front/test/regex-match-all.test.ts"
  - "packages/translate/test/claimed-element-types.test.ts"
  - "packages/translate/test/fixtures/claimed-element-types/**"
  - "packages/translate/test/fixtures/container-of-a-claimed-record/input.ts"
  - "packages/translate/test/fixtures/container-of-a-claimed-record/refused.ts"
  - "packages/front/test/fixtures/panic/input.ts"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/011-effect-adapter.md"
  - "spec/README.md"
  - "fixtures/README.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-411
---

# T-P6-301 — array from a length

> **Filed 2026-12-26 by the orchestrator**, from the coverage inventory the owner asked for (measured at 71744b2c2; the samples are in `~/.local/state/tslean-drafts/`).

## Goal
A result type that a library declaration only claims is not used to decide a test.

## Why
```ts
export function fromLen(): boolean { return Array.from<number>({ length: 1 }).every((x) => typeof x === "number") }   // Node: false
```

The result type of the library declaration is a claim, not a fact: the overload `from<T>(arrayLike: ArrayLike<T>)` accepts an object with no elements. The emitted callback is `fun x => pure true`, so "this function never answers `false`" is a theorem. No cast, and no assumption covers it.

## Read first
- `packages/front/src/lower/expr.ts`, the folding of `typeof`
- `/home/yopu/Project/Perso/tslean/research_notes/TypeScript full coverage for TSLean/issues/7-unsound-programs.md` W3

## Instructions
1. Red first: the program above, `Array.from({ length: n })` with and without a type argument, with a mapping function (safe where it ignores its first argument), and `new Array<number>(n)` if it is accepted.
2. List the ES members whose declared result type JavaScript does not guarantee (read `lib.*.d.ts` for a type parameter that no argument carries a value of) and give each one an answer: refused, a located assumption, or the true type.
3. The common idiom `Array.from({ length: n }, (_, i) => …)` must not be lost if it is accepted today.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/claimed-element-types.test.ts packages/translate/test/claimed-element-types.test.ts` → exit 0, red before the fix
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A model of `Array.from` over an array-like.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T14:04Z · wf193-impl-T-P6-301 · in-progress → review
- Did: `packages/front/src/lower/claimed-results.ts` (new) judges a call of an ES library member no form models, after the rules of an opaque call (which keep their codes) and before the external is accepted (`believed` in `lowerCall`, `definitionOf`; `expr.ts` gets no other change). One table (`CLAIMS`) answers every member whose signature has a type parameter of its own or hands an `any` to a callback; a generic member without an answer is refused. A call that breaks its claim is `TSL-E214`, at the argument that decides it.
- The answers (instruction 2). Rules: `Array.from`, `Object.values`/`entries`, `Object.assign`, `flat`, `find`/`findLast`/`filter` with a type predicate, `replace`/`replaceAll` with a function, `JSON.stringify` with a replacer. A fact already: `Array.of`, `map`, `reduce(Right)`, `every`, `freeze`/`seal`/`preventExtensions`, `fromEntries`, `groupBy`, the property descriptors, the `Set` operations. Judged elsewhere: `flatMap` (`TSL-E512`), the realm rules, `call`/`apply`/`bind`, `JSON.parse`, typed arrays, iterators, `Promise` and `Array.fromAsync`. `new Array<number>(n)` is `TSL-E205`, `Array<number>(n)` is `TSL-E213`, both before this task. The front test reads the library's `.d.ts` files against the table, in both directions.
- Lost, each unsafe. (1) `Array.from` over an object with a `length` whose element type, or a parameter the function reads, does not say `undefined`: Node has `undefined` there. (2) `Object.values`/`entries` where a key (often `length`) has another type than the declared one. (3) `Object.assign` with a `k?: T | undefined` over a `k: T`. (4) `flat` at a literal depth that is negative, a fraction or above 21. (5) an unmodelled `find`/`findLast`/`filter` (a callback with the list, `findLast`) whose WRITTEN predicate, or a predicate it calls, narrows the element: nothing checks it, so a true one is lost too (write the test in the callback, or use the modelled `find(p)`/`filter(p)`). (6) a replacer of a text whose parameter has another type than the match, the position or the text. (7) a `JSON.stringify` replacer that reads its value over a list or an object, or that answers one: it also gets the inner values.
- Kept: `Array.from({ length: n }, () => 0)`, `<number, number>({ length: n }, (_, i) => i)` and every function that does not read the element, `<number | undefined>`, a parameter with a default, an object literal that gives each element, a predicate TypeScript inferred, a predicate that only adds fields (T-P6-225). The un-annotated `(_, i) => i` was refused `TSL-E101` before this task and still is (`_` is `unknown`).
- Acceptance: `npx vitest run packages/front/test/claimed-element-types.test.ts packages/translate/test/claimed-element-types.test.ts` exit 0 (64 + 1 tests). Red: with the call of the judgement removed, 39 of the 41 tests of that moment failed, and real Lean accepted `claimed.run ≠ some (.ok false)` for the program of this task (exit 0), where Node answers `false`. In the test the same proof script elaborates for `Array.from(xs)` of a real list and does not for `Array.from<number | undefined>`.
- `pnpm check`: deferred to the sentinel (§9.2), not run.
- Other runs: 123 files / 6552 tests exit 0 (every test file whose fixtures hold one of these members, the guards, `lower-panic`, `mutation-scope`, `pipeline`, `scale-bound`); `verify.test.ts -t "exits 0, writes a schema-valid report"` exit 0; steps 10, 11, 12, 13, 60, 65, 66, 67, 70, 71 (both), 72, 73, 74, 77, 79, 82, 83, 84, 85, 86 exit 0; `check-registries`, `check-links`, `check-ccr` exit 0; `--touches-diff T-P6-301` clean. The steps and the wide run preceded the last rebase, which brought plan commits only. No whole package suite was run.
- Not lost: all 585 `tsconfig` projects under a `fixtures/` directory were extracted; outside this task's own rows, no declaration is refused by the new rule. The censuses did not move.
- Tree: 440f605a4889894768c57d9240d535ced509a2f4 before this entry; base 059e0a54c
- Baseline-only: no
- Probes: hand mutants of `claimed-results.ts`, front test only. Of the last full set of 60 applied, 58 killed; one survivor was a branch no call reached (removed, its neighbours re-run: 5/5 killed). The other stands: `!names.has(at)`, the guard against two constants that name each other, which only a program TypeScript rejects can reach.
- Regenerated artifacts: unchanged
- hub `packages/front/src/lower/expr.ts`: clean (`git merge-tree` with T-P6-263, whose branch has no conflict with this one)
- Flakes: none
- Evidence: the two test files
- Deviations: 1. the rules are in a new file, not `catalogue.ts` (held by T-P6-293), so `.plan/mutation-scope.json` and `tests/mutation-scope.test.ts` list it (touches amended once T-P6-212 was done). 2. Five rows of `container-of-a-claimed-record` read an element an object may not have; they now take `undefined` and keep what they test. T-P6-293 changes the test file of that fixture (not the fixture): whoever lands second re-runs it. 3. `lower-panic-sweep.ts` was held by T-P6-212, so the panic fixture has rows for `Object.values`/`entries` only; the `find`, `flat` and `Object.assign` rows were swept once during the work, with no accepted panic, and are not kept, since they reach two queries the list does not name.
- Open: filed T-P6-304 (`xs.find(isA)?._tag` makes the translator throw; found by a probe, another cause). `Object.assign(…).k` is emitted and Lean rejects it: T-P6-296 has it.
- Next: review.

### 2026-12-26T14:10Z · wf193-rev-T-P6-301 · review → in-progress (changes requested)
Two calls that the new rules judge are still accepted with a claim JavaScript does not keep.

- [ ] **F1 (false theorem), `countedDepth`.** The rule reads the type of the ARGUMENT, and the declared result counts the type parameter `D`. The two differ where the depth may be `undefined` or is left out: ECMA-262 then flattens one level, and `D` is what the other values (or the type arguments) say. `function f(xs: number[][][], d?: 2): boolean { return xs.flat(d).every((x) => typeof x === "number") }` is extracted and emitted with the test as `pure true`; `f([[[1]]])` is `false` in Node, and real Lean accepts `(claimed xs d).run ≠ some (.ok false)` (exit 0, axioms propext and Quot.sound), with the proof script of the translate test. The same for `d: 2 | undefined`, `xs.flat(b ? 2 : undefined)`, `d?: 0`, and `xs.flat<number[][][], 2>(undefined)`. General rule: `undefined` and an absent argument are the depth 1, so the resolved `D` must take 1 there (`d?: 1`, `d?: number`, `flat()`, `flat(undefined)` stay accepted). `xs.flat<number[][][], 2>()` has the same cause: the form `flat()` takes it, and the module is emitted and rejected by Lean (`List (List (List JsNum))` where `List (List JsNum)` is expected). It never reaches the judgement of an external: cover it, or file it if the form is out of the touches.
- [ ] **F2 (a test that is a constant), `argumentsOfReplacer`.** `!admits(STR, search.type, call)` returns "no broken claim", so a search text whose TSIR type is not `str` or a literal is not judged. A union of text literals is an enum: `function r(x: "a" | "b"): boolean { return "a".replace(x, (m: string, at: string) => (typeof at === "string" ? "y" : "n")) === "y" }` is extracted, the callback is emitted as `if true then "y" else "n"`, and `r("a")` is `false` in Node. The same for `replaceAll`, and for the instance `<S extends string>` at `"a" | "b"`. The guard must fail closed: a search the rule does not know to be a text (`carriesElements` already knows an enum is one) has to be refused or judged, never passed. `admits(str, enum)` being false is the same gap elsewhere: `JSON.stringify(x, (k: string, v: string) => v)` with `x: "a" | "b"` is refused, and it is a fact (row `noEnum` pins only the wrong type `number`).
- [ ] **F3 (survivor).** `return value.plain !== true` in `carriesElements` → `return true` survives the front test, and the handoff does not list it. I found no program that reaches it (an index signature beside `length` is `TSL-E104`, one without is no `ArrayLike`). Add a row that kills it, or say why it is unreachable.
- [ ] Rows for F1 and F2 (Node's answer beside the refusal, and the kept neighbours above), and the §12 table: "`d` is typed `number`, or a whole number of 0 to 21" does not say what `undefined` does.

What was checked and holds:
- Diff inside the touches (`--touches-diff`: 19 paths), no tracker edit. Deviations 1, 2, 4 and 5 accepted; 3 accepted, the panic list is held elsewhere.
- Acceptance: `npx vitest run packages/front/test/claimed-element-types.test.ts packages/translate/test/claimed-element-types.test.ts` exit 0 (65 tests).
- `typecheck:packages`, `check-front-hygiene`, `check-registries`, `check-links`, `check-ccr`, `check-plan` exit 0.
- Reviewer mutants of `claimed-results.ts` (front test): 10 applied, 9 killed, survivor F3.
- About 100 probes: reads that could be folded away before `unread` (`x !== undefined`, `??`, `?.`, a tag), spread over `length`, `globalThis.Array.from`, `Array.from?.`, optional receivers, overloaded, reassigned and parenthesised predicates, `null`/`undefined`/literal/tuple elements, objects with more keys than their type (`TSL-E305`), `Object.assign` of unions (`TSL-E103`, `TSL-E108`), `concat` of a list, `match` with a text and `flatMap<number[]>` (refused by the translator): none is a false claim.
- Not run: rebase, R4 and the pre-merge gate (§9 step 2.5 is for an approval).
- Baseline-only: not judged. train: no.

### 2026-12-26T14:52Z · wf193-impl-T-P6-301 · in-progress → review
- Did, by finding:
  - [x] **F1.** `countedDepth` judges the type parameter `D` the result counts, read from the parameter `depth?: D` of the resolved signature. A `D` of `number` holds whatever is given. Else, where the depth is left out or may be `undefined`, `D` must take 1, and every other value must be a whole number of 0 to 21. Refused now: `d?: 2`, `d: 2 | undefined`, `b ? 2 : undefined`, `o.d`, `d?: 0`, `flat<A, 2>(undefined)`, `flat<A, 2>(undefined!)`. `xs.flat<A, 2>()` is covered here too: the modelled call of a member of `JUDGED_FORMS` (`Array::flat`) is judged as well, in `lowerCall`; with `xs?.` and a tuple receiver the same. Kept: `flat()`, `flat(undefined)`, `flat<A, 1>()`, `d?: 1`, `d?: number`, `d?: 1 | 2`, a default, a tested `d`.
  - [x] **F2.** `argumentsOfReplacer` is closed: a search that is not known to be a text is judged with only the match known, so each later parameter the function reads must take every value. `admits` splits a union that is given (an enum into its texts, a union of kinds into its members), and `carriesElements` and `isScalar` read the same `alternativesOf`. The enum rows are refused for `replace`, `replaceAll` and the generic instance; kept with `at: number`.
  - `JSON.stringify(x, (k: string, v: string) => v)` over an enum is accepted by this rule (`b ? "a" : "b"` is extracted). For a parameter `x: "a" | "b"` it is still refused, by another rule and code: `TSL-E305` of `ownership/exact.ts`, which refuses `JSON.stringify(x)` without a replacer too. That is another cause in a file T-P6-297 holds: filed as **T-P6-339**.
  - [x] **F3.** `value.plain !== true` stays and is unreachable: `Array.from` takes an iterable, which a string-keyed object is not, or an object that declares a `length`, and the mapper gives that one a record (`Record<string, number> & { length: number }`, a type predicate, a cast) or refuses it (`TSL-E104`). Eleven programs tried; the reason is in the code.
  - [x] Rows for both, with Node's answer; the §12 table says what a missing depth, a union of texts and another search do; the `TSL-E214` row of EL-COMP-008 names `d?: 2`.
- Changed code of a refusal: `s.replace(/a/, (m, p1: boolean) => …)` and `(...parts: string[]) => …` (no form takes them) are `TSL-E214` where they were `TSL-E313`; two rows of `packages/front/test/regex-match-all.test.ts` say so (touches amended on main). Over all fixture projects, extracted before and after, these two are the only outcomes that moved outside this task's own rows.
- Acceptance: `npx vitest run packages/front/test/claimed-element-types.test.ts packages/translate/test/claimed-element-types.test.ts packages/front/test/regex-match-all.test.ts packages/translate/test/regex-match-all.test.ts` exit 0 (96 tests). Red: with the two source files of the reviewed commit, 20 of the 88 tests of the first two files fail.
- `pnpm check`: deferred to the sentinel (§9.2), not run.
- Other runs: 218 test files (each whose fixtures hold one of these members, the guards, `mutation-scope`, `lower-panic`): 217 passed, 1 failure, `lower-panic` "every contained read … is reached by the fixtures" (the new read of the depth). Two rows in the panic fixture reach it; then `npx vitest run packages/front/test/lower-panic*.test.ts` exit 0 (407 tests). The other files were not run again after that fixture change. Steps 10, 11, 12, 13, 60, 65, 66, 67, 70, 71 (both), 72, 73, 74, 77, 79, 82 to 86 exit 0; `gen-loop-examples --check`, `typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-registries`, `check-links`, `check-ccr` exit 0; `--touches-diff T-P6-301` clean. No whole package suite was run.
- Mutants (front test): 33 applied by hand to the changed rules, 31 killed. Survivors: F3 above; `given.length > 0`, which only a node the checker gives no type can reach (`never` has a row, `flatAsserted`).
- Tree: 1a37045db5199b0769bbe25121e20f5601149a6e before this entry; base 6a0e92d20
- Baseline-only: no
- Regenerated artifacts: unchanged
- hub `packages/front/src/lower/expr.ts`: clean (`git merge-tree` with T-P6-263)
- Flakes: none
- Deviations: the panic rows use `xs.flat()` and `xs.flat<A, 2>()`, not `xs.flat(d)`: the last needs `lower-panic-sweep.ts`, which T-P6-277 holds.
- Next: review.

### 2026-12-26T15:11Z · wf193-rev-T-P6-301 · review → done (approved)
- F1, F2 and F3 are closed. F1: `countedDepth` judges the counted `D`, also for the modelled `flat()`. F2: `argumentsOfReplacer` is closed for a search that is no text. F3: unreachable, the reason is in the code.
- Diff: 20 paths, all inside the touches; no tracker edit. Deviations accepted; T-P6-339 is another cause (`ownership/exact.ts`).
- Acceptance: `npx vitest run packages/front/test/claimed-element-types.test.ts packages/translate/test/claimed-element-types.test.ts` exit 0 (88 tests).
- Probes: 43 programs extracted and emitted (generic, enum and spread depths, a closure, `d!`, `?? undefined`, element access, named and enum replacers, a template-literal search, a predicate on the match, union replacers of `JSON.stringify`). None is a type-correct program with a false claim that no located assumption covers.
- Reviewer mutants (`claimed-element-types` and `regex-match-all` of front): 20 applied, 17 killed. Survivors: `given.length > 0` (in the handoff above); "some counted part is `number`" → "no counted part is a literal", which differs for `D = never` only, refused before (TSL-E116); `isDiagnostic(modelled) ||` removed, which only chooses between two refusals.
- Pre-merge gate on 6a0e92d20 (§9.2), each exit 0: `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` (250 files, 11091 tests) and `packages/translate` (322 files, 4507 tests); steps 71 (both), 72, 73; the `--check` of the goldens, the corpus and the loop examples; `typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-registries`, `check-links`, `check-ccr`; the source guards; the eight named test files; `scale-bound` and `pipeline` of cli; `verify.test.ts -t "exits 0, writes a schema-valid report"`. The static steps 10 to 86: exit 3, their pass.
- `main` moved after the gate: T-P6-243 (`packages/translate/src`, `packages/tsir/src/flows.ts`) and plan commits. On the tree rebased onto 0052d3257, run again: the static steps (exit 3, their pass), the `--check` of the goldens and the loop examples, the spec checks and `typecheck:packages` (exit 0), and 91 test files, 5023 tests, exit 0 (this task's, `text-cast-to-a-tag`, the front and translate files that name flows or the container fixture, the source guards, `scale-bound`, `pipeline`). The two whole suites were not run again on that tree. Later commits of main are plan files only.
- R4: no regenerated artifact listed, every `--check` is clean.
- `pnpm check`: deferred to the sentinel (§9.2), not run.
- Baseline-only: no (no failure). Flakes: none. train: no (merged directly, §9.2).
