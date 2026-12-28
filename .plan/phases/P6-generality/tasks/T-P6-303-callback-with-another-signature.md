---
id: T-P6-303
title: "A callback whose type has fewer parameters or returns `void` is applied as if its value had that signature: `f() === undefined` is proved for `() => 5`, and `xs.map(g)` ignores the index `g` reads"
phase: P6
lane: front
status: done
owner: obj-O1
claimed_at: 2026-12-27T16:02Z
size: M
priority: critical-path
depends_on: [T-P6-361]
human_gate: null
touches:
  - "packages/front/test/support/lower-panic-sweep.ts"
  - ".plan/mutation-scope.json"
  - "fixtures/README.md"
  - "packages/front/src/callback-arguments.ts"
  - "packages/front/src/external-reads.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/expr/own-parameters.ts"
  - "packages/front/src/lower/expr/var.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/callback-signatures.test.ts"
  - "packages/front/test/fixtures/callback-signatures/**"
  - "packages/front/test/fixtures/predicate-over-a-present-undefined/**"
  - "packages/front/test/function-parameter-determinism.test.ts"
  - "packages/front/test/predicate-over-a-present-undefined.test.ts"
  - "packages/translate/src/held-types.ts"
  - "packages/translate/test/callback-signatures.test.ts"
  - "packages/translate/test/fixtures/callback-signatures/**"
  - "packages/translate/test/fixtures/predicate-over-a-present-undefined/**"
  - "packages/translate/test/fixtures/unsound-programs/expected-failures.json"
  - "packages/translate/test/fixtures/unsound-programs/outside/callers.ts"
  - "packages/translate/test/hidden-arguments-end-to-end.test.ts"
  - "tests/translate-front-free.json"
  - "packages/translate/test/predicate-over-a-present-undefined.test.ts"
  - "packages/translate/test/recorded/**"
  - "packages/translate/test/support/hidden-arguments.ts"
  - "packages/tsir/src/flows.ts"
  - "packages/tsir/test/flows-call-sites.test.ts"
  - "spec/README.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/013-tsl-report.md"
  - "tests/mutation-scope.test.ts"
  - "vitest.config.ts"
  - "packages/translate/test/hidden-arguments-end-to-end.test.ts"
  - "tests/translate-front-free.json"
  - "spec/changes/CCR-EL-448.md"
kpis: [TSL-S2]
adrs: []
evidence: ["commit 4457ddb0f"]
ccr: CCR-EL-448
---

# T-P6-303 — callback with another signature

> **Filed 2026-12-26 by the orchestrator**, from the coverage inventory the owner asked for (measured at 71744b2c2; the samples are in `~/.local/state/tslean-drafts/`).

## Goal
What a callback is given and what it returns is what JavaScript gives and returns, or the claim says otherwise.

## Why
```ts
export function voidCb(f: () => void): boolean { return f() === undefined }        // voidCb(() => 5): Node false, Lean true
[5, 5].map(g)   // g: (a: number, b?: number) => number = (a, b) => a + (b ?? 0), given as (a: number) => number: Node [5, 6]; Lean proves both members equal
```

Both callers are type-valid with no cast: TypeScript lets a function return more than `void`, and take optional parameters its type does not show. The model gives the callback exactly its declared signature.

## Read first
- `packages/front/src/external-reads.ts` (T-P6-91), T-P6-291 and T-P6-261 (binders of a callback)
- `/home/yopu/Project/Perso/tslean/research_notes/TypeScript full coverage for TSLean/issues/7-unsound-programs.md` W6

## Instructions
1. Red first: both programs, `forEach`, `filter`, `some` and `reduce` with a function input, a `void` result that is stored, compared, returned or truth-tested, and a named function of the program whose own optional parameter receives the index.
2. A `void` result carries no value: refuse each use of it except to drop it. A use of the index by the callback is either modelled (the call passes it) or stated.
3. The common use, `xs.map(f)` with an `f` of the program that takes one parameter, must stay accepted without a new assumption.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/callback-signatures.test.ts packages/translate/test/callback-signatures.test.ts` → exit 0, red before the fix (the index half; the `void` half is T-P6-262)
- [x] Hand-applied mutants of the changed rule are killed (the index half)
- [x] `pnpm check` exits 0: deferred to the sentinel (PROTOCOL §9.2), not run

## Out of scope
- Methods, which cannot be called yet.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T03:02Z · obj-O1 · plan amendment (PROTOCOL §6.3)
- The `void` half of this task (`voidCb`, the first sentence of instruction 2) is done in T-P6-262: a `void` may be any value, and a read of it is refused unless it is shown to be `undefined`. What stays here is the index and the further arguments a library gives a callback (`xs.map(g)`).

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/lambda.ts`, `expr/landing.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.

### 2026-12-27T16:02Z · obj-O1 · claimed (slice of O1)
- Found red first, and with no assumption: `const f: (a: number) => number = (...a: readonly number[]) => a.length; [5, 5].map(f)` is `[1, 1]` in Lean and `[3, 3]` in Node.
- The way: a function that is given more arguments than its type shows. Where the program does not show its body, the entry of the call, or one at the place where its type takes on a further parameter, says that it reads none of them. Where the body is in the program and reads them, the place is refused.

### 2026-12-27T17:55Z · obj-O1 · done → review (CCR-EL-448)
- **What was false.** `h23` of the unsound programs: `[5, 5].map(g)` with `g: (a: number) => number` had two provably equal elements for every `g`, and `(a, i = 0) => a + i` gives 5 and 6. The same for a function that lands at a type with more parameters, and for a rest list that a type hides. The four keys left `expected-failures.json`; each row has the assumption that its caller breaks (`breaks`).
- **The rule** (EL-COMP-013 §3 *A function takes what its type shows*):
  1. A `const` keeps the parameters of its function (`lower/expr/own-parameters.ts`), through names, modules and brackets. The model gives it what Node does.
  2. A function that the program does not show is stated: the entry of the library call says how many arguments its type shows and how many the call gives, and a place where the type gains a parameter has an entry of its own (`callback-arguments.ts`).
  3. A type that hides a rest list is refused `TSL-E214` where a place of the program gives a function of such a type more. A parameter that is only called is no such type, and a type that differs in a plain argument or answer is another one.
  4. `xs.map(f)` with a known `f` of one parameter has no new assumption.
- **Gained**: `const f: N1 = (a, i = 10) => a + i` and the optional and rest forms of it, called or handed to `map`, `flatMap`, `filter`, `reduce`, `sort`, `Array.from`; all were `TSL-E512`. 23 functions run in Node and in Lean with one answer.
- **Lost**: a function with a rest list at an argument that its function hands on, a result, a field, a list, a `let` or a choice, in a program that gives a function of such a type more. No accepted function of the 638 programs of the corpus is lost. Outside the rule, as before: a default or an optional parameter hidden at such a place (`TSL-E512`), `arguments` (`TSL-E210`).
- **With it, for T-P6-401**: a name that is given a choice of names declared at one type keeps their keys, `const y = b ? x : w; f(y)`, `f(b ? x : w)` and `let y = x; if (b) y = w`. Red first: with the deep reading allowed too, `fh(b ? p : q)` gave 0 in Lean and 5 in Node, so a record inside a choice stays refused.
- **Mutants by hand**: 59, each fails a test. Three guards that no program needed are gone (a set of functions, a doubled entry, a circle of names, which `TSL-E241` refuses first; a test holds that).
- `node scripts/compare-outputs.mjs --base 154605e05` → `21 of 640 programs changed (outcome 6, TSIR 21, Lean 5); 2 new, 0 gone`. The outcomes: the fixtures of T-P6-401 (new functions); the unsound programs and the false theorems (another caller; three `h23` functions, refused before too, name another place); `member-of-an-undeclared-union`, a span. The other TSIR differences are the added words of the entries.
- Evidence: `npx tsc -p packages/tsconfig.json` → exit 0. `unsound-programs`, `false-theorems` and the three test files of this change over Lean → 65 passed. The front, guard and migration files that read these modules → green but `front-hygiene` (`foreign-writes.ts`), which the train of T-P6-262 repairs. `record-tsir.mjs --all` → nothing to write.
- Deferred: `pnpm check` (§9.2).

### 2026-12-27T18:02Z · obj-O1 · changes requested by obj-O1-rev-303 on ec29d0bdd, answered
- **F1, a call gives more than the type of an instance shows.** Red first: `app<F extends N2>(f: F) { return f(1, 2) }` at `N1`, `app<N1>(count)`, gives 2 in Node and 1 in Lean; also in a closure and through `const h = f`. Such a call is now a place that gives more, has an entry for a function that the program does not show, and its parameter is no longer "only called" (`furtherInCall`).
- **F2, a choice handed to a library function.** Red first: `Array.from(X, b ? g : h)` with `g = count` is `[2, 2, 2]` in Node and `[1, 1, 1]` in Lean; also `g ?? h`. Each function of the choice is judged by its own type (`choicesOf`), for the refusal and for the words of the entry.
- **The duplicate** of `{ f: g ?? k }` was one: the same span and note, once as a part of the literal and once as the value of its field. Each place is stated once.
- **Rows**: the reviewer's five (a10, a8, a2, a12, a6) and the forms of F1 and F2. The helper of the rows takes `TSL-E217` beside `TSL-E214`, since what uses a refused constant is refused after it; a row that is refused still needs a `TSL-E214`.
- **Correction** of the entry above: on this base `front-hygiene` was not the only red file. `wider-record-literals` (`toVoid`, `toUnknown`) and `vitest-projects` (two files that start processes and are not listed) are red too. No file of this task is named there: they come from T-P6-262, T-P6-279 and T-P6-352 below it, and `tsl/train-O5-O1-O9` has the repairs.
- **Mutants by hand**: 13, the reviewer's five among them, each fails a test. One lived at first (a known function stated at a call): `callsKnown` is its row. Of his two that had no row, b2 and c3, neither was tried again.
- Evidence: `npx tsc -p packages/tsconfig.json` → exit 0; `packages/front/test/callback-signatures.test.ts` → 99 passed; `packages/translate/test/callback-signatures.test.ts`, over Lean → passed.
- **Not run on this head**: `unsound-programs`, `false-theorems`, `record-tsir.mjs --check`, `compare-outputs.mjs`. The machine is kept for the gate of another train. The words of an entry are part of the TSIR, so recordings may have to be made again.

### 2026-12-27T19:42Z · obj-O1 · F3 of obj-O1-rev-303 on 80fdf999f, answered; a generated test in place of more search by hand
- **F3, a constraint with a rest list.** Red first: `app<F extends (...a: readonly number[]) => number>(f: F) { return f(1, 2) }` at `N1`, `app<N1>(count)`, gives 2 in Node and 1 in Lean. The front end passes the arguments of such a call as one list, and it was counted as one argument.
- **One count.** `givenArguments` (`packages/tsir/src/flows.ts`) says what a call gives: its arguments one by one, however they are passed, and how many (`Infinity` with a spread). `callback-arguments.ts` and `held-types.ts` (which had this in a function of its own, T-P6-255) both ask it. `f(1)` at the same type stays accepted, with no entry of further arguments; `f(1, ...xs)` has an entry that says that it may give more (the translator refuses the call, `TSL-E500`).
- **The generated test**, `packages/translate/test/hidden-arguments.test.ts`: the product of what a function takes (5), the type it is seen at (4), the bound of a type parameter there (none and 4), the way it gets to the place (16 and from outside) and the place (29: calls of one, two and a spread, and each member of the catalogue that calls a function; the test compares the list with the catalogue). Each program is a project of its own, since a place in one may be a reason to refuse another. The function counts its arguments in Node; no rule of the front end is in the test. A program that has the function must be refused or give Node's value over Lean: an entry is no excuse there.
- **The whole product, run once** (`TSL_HIDDEN_ARGUMENTS=<i>/4 npx vitest run packages/translate/test/hidden-arguments.test.ts`, i = 1 to 4, 16 minutes side by side): 46,400 combinations, 22,518 of them well-typed. **0 wrong.** 5,357 give Node's value in Lean, 696 from outside have an entry with the numbers, 322 from outside are given no more than their type shows, 16,143 are refused (`TSL-E512` 6,080, `TSL-E214` 4,676, `TSL-E240` 1,968, `TSL-E305` 1,040, `TSL-E309` 715, `TSL-E205` 700, `TSL-E507` 584, `TSL-E500` 312, `TSL-E213` 68). The suite runs 167 of them by a fixed seed, one of about a third of the pairs of a type under its bound with a place, with each type under each bound, each shape, each way and each place at least once (a test asks it): 60 seconds at a load of 60 on 32 processors, the front end four programs at a time. The other programs run by the command alone.
- **Found by the mutants, not by a green run**: the first version of the test lost each program with a bound (it named a type wrongly, so all of them were ill-typed) and passed. The test now states which type satisfies which bound. Two more masks are gone: a generic function that is not exported was refused for another reason (`TSL-E309`), and so was each way through a list (`TSL-E240`).
- **What the product does not reach**: `forEach` (`TSL-E240`), `Object.groupBy` (`TSL-E305`), typed arrays (`TSL-E205`) and `replace` with two parameters (`TSL-E214`, T-P6-301) are refused before the question comes up. For them only the entries of functions from outside are judged.
- **Mutants by hand**, over the sample: five of nine fail it (the count of the packed list, the library's count, "only called" at any count, a call that gives more and is not counted, a landing that is not counted). The other four have rows of their own: a spread counted as one and an omitted argument counted (`packages/tsir/test/flows-call-sites.test.ts`), a call that is not stated and a choice judged by its whole type (`packages/front/test/callback-signatures.test.ts`).
- `node scripts/compare-outputs.mjs --base 80fdf999f` → `2 of 640 programs changed (outcome 1, TSIR 2, Lean 1); 0 new, 0 gone`: the fixture of this task (new functions), and `claimed-rest-parameter`, where `closure` and `chained` give two arguments to a function whose type shows one and now have an entry that says so. That recording is made again. No program is lost.
- Evidence: `npx tsc -p packages/tsconfig.json --noEmit` → exit 0. `unsound-programs` and `false-theorems` over Lean → 31 passed. `node scripts/record-tsir.mjs --check --jobs 6` → one stale recording, the one above, made again with `--all`. `callback-signatures` (front, and translate over Lean), `claimed-rest-parameter` over Lean, `flows-call-sites`, `mutation-scope` → passed. `vitest-projects` (d) is red as on the base, for the two files of T-P6-352 that the train repairs.
- Deferred: `pnpm check` (§9.2).

### 2026-12-27T19:50Z · obj-O1-rev-303 · third look at ef8f9cf9d: approved
- First look, at ec29d0bdd: F1, a call in the instance of a generic function that gives more than its type shows, and F2, a choice handed to a library function, each gave a wrong value in Lean, and the entry did not say it. Second look, at 80fdf999f: F3, the same call with its arguments in one list. Each is refused now, or stated for a function from outside.
- Programs of mine, in Node and in real Lean: all of the first two looks again, and 18 forms that the generated test leaves out (a type that shows no parameter, a bound with a parameter and a rest list, a list as the one argument, two functions of one type parameter, an optional function, a bound inside a record). No wrong value.
- The generated test, read: no rule of the front end is in it, the arguments are counted in Node, and a program that has the function gets no excuse from an entry. I did not run the whole product again.
- `storedAlike` and `renamedValues` (T-P6-401): the programs of that review again and 21 new ones, no wrong value.
- Mutants of mine, 25: 23 are caught, five of them by the rows the author added from my programs, one (the declared type of a module constant) by `record-tsir --check` alone. Two live: `renamedValues` without its test for other values, and a module constant that is no callee. I found no program that they change, which is no proof.
- Older, not of this task: `app<F extends (a: number) => number>(f: F) { return f(1) }` at `F = () => number` is emitted without the unit argument, and Lean rejects the module.
- `record-tsir --check` on this head: 424 recordings current. `unsound-programs`, `false-theorems` and `compare-outputs` are the author's runs.
- Deferred: `pnpm check` (§9.2). It needs a rebase after the trains, with the recordings made again.

### 2026-12-27T21:32Z · obj-O1-rev-401 · plan amendment (PROTOCOL §6.3)
- `touches`: the panic sweep, whose list has one more read of the refused overloads.

### 2026-12-28T01:13Z · obj-O1-rev-401 · plan amendment (PROTOCOL §6.3)
- `touches`: `hidden-arguments.test.ts` is `hidden-arguments-end-to-end.test.ts`, and the list of the translator tests that start the front end names it with the reason. The guard `translate-front-free-guard.test.ts` was red without it; seen by a7fb9eca0ca867727.

### 2026-12-28T08:50Z · obj-O1-rev-401 · on landing 3, with the first train on main
- T-P6-401 lost two right programs, `let y = x; if (b) y = w; f(y)` with `w` declared at another type than `x`, and a name given a choice, `const y = b ? x : w; f(y)`. This task takes the second back where `x` and `w` are declared at one type, and the first there too.

### 2026-12-28T10:47Z · obj-O1-rev-401 · review → done
- **review: approved**, obj-O1-rev-303 at ef8f9cf9d, in the entry of 2026-12-27T19:50Z above. It lands with the second train of O1.
- Green on the train at c177c4872: Lean build, source-readers, 35 test files (1,226 tests); goldens, corpus, census and the digest of the corpus unchanged. The gate follows.
