---
id: T-P6-778
title: "A function that is made inside the assignment of a local it reads sees the new value: refused, not answered with the old one"
phase: P6
lane: front
status: done
owner: obj-O9
claimed_at: 2026-12-31T11:36Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/ownership/captures.ts"
  - "packages/front/src/lower/closure.ts"
  - "packages/front/src/lower/expr/lambda.ts"
  - "packages/front/test/a-closure-in-its-own-assignment.test.ts"
  - "packages/front/test/capture-read.test.ts"
  - "packages/front/test/fixtures/capture-read/input.ts"
  - "packages/front/test/fixtures/reads-across-foreign-code/input.ts"
  - "packages/translate/test/fixtures/function-value-in-place/input.ts"
  - "packages/translate/test/recorded/**"
  - "fixtures/golden/tsir/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/changes/CCR-EL-781.md"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: CCR-EL-781
---

# T-P6-778 — A function that is made inside the assignment of a local it reads sees the new value: refused, not answered with the old one

> **Filed 2026-12-31T11:36Z by obj-O9**, found while T-P6-312 was tested; the coordinator orders it before T-P6-312, and that it lands first and alone.

## Goal
No function that is a value sees another value of a local in Lean than in Node.

## Why
`let go = (m: number): number => 100; go = (m) => (m <= 0 ? 0 : 1 + go(m - 1)); return go(n)` answers 3 for 3 in Node. The emitted Lean calls the old `go`
and answers 101, and `verify` says PROVEN of `f 3 = 101` with no assumption that covers it. R-Capture (EL-COMP-007 §9, TSL-E302) refuses a function
whose local is assigned after the function is made, and takes "after" for "further down in the text". Here the function stands inside the assignment.

## Read first
- `packages/front/src/ownership/captures.ts`, `lateCapturedWrite`; `packages/front/src/lower/closure.ts`
- EL-COMP-007 §9, R-Capture

## Instructions
1. An assignment whose right side holds the function counts as one after it, however deep the function stands in it: a call, an object, a list, a conditional, `??=`, an assignment in an assignment, a destructuring.
2. Hold what else runs later and does not stand further down: a loop and the head of a `for`, an assignment in another function, `try` with `finally`.
3. The exception "it has already run" stays for the built-in callbacks that are known not to be kept. A function of the program may keep what it is handed: refuse. When unsure, refuse with TSL-E302.
4. Say whether `analyze` finds the example.

## Acceptance criteria
- [x] each shape has a row with Node's answer: `npx vitest run packages/front/test/a-closure-in-its-own-assignment.test.ts` → exit 0, red before the change
- [x] no recorded program and no declaration of the scored libraries is lost without being named here
- [x] Hand-applied mutants of each changed rule are killed
- [x] the unsound suite and the false-theorems suite pass
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- `xs = xs.map((x) => x + xs.length)` is right today: the function has run before `xs` changes.

## Out of scope
- A model of a local that several functions share.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T11:36Z · obj-O9 · filed and claimed
- Branch `tsl/T-P6-778`, on main. Nobody had it: searched in the tasks and in what the open branches change in `captures.ts` and `closure.ts`.

### 2026-12-31T12:30Z · obj-O9 · claimed → review
- **Two causes.** (1) An assignment whose value holds the function was not seen as one that runs after it: `go = (m) => go(m - 1)`, in a conditional, in a call of the program, `a = b = () => a()`. (2) Every argument of every array method counted as "has already run", so `fs.push(() => x)` was exempt from the whole rule: in a loop (`x = i; fs.push(() => x)`, found by the coordinator), with a plain assignment after it, and for `unshift`, `concat`, `with`, the seed of a fold, and `i += 1` in the body of a `for` whose head declares `i`.
- **Now:** the assignment around the function counts (`isAssignedWith`, `captures.ts`). "Has already run" holds only for the argument places that the catalogue lists as only called (`onlyCalls`, each read in ECMA-262) and for a function that is called at once. EL-COMP-007 §9, CCR-EL-781.
- **Stays accepted, each with Node's answer:** a local that is new in each round, the copy that a `for` head has per round, `map`, `filter`, `toSorted`, `replace`. 
- **A widening:** these places count as "has already run" now and did not before, because the catalogue lists them: the mapper of `Array.from`, `Map#forEach`, `Set#forEach`, the key function of `Object.groupBy` and `Map.groupBy`, a function given to `replace` and `replaceAll`. An assignment after such a call is accepted now.
- **Two declarations of 786 recorded programs are lost, none in the scored libraries.** `recursive` (`packages/front/test/fixtures/reads-across-foreign-code`) had `go = (k) => … go(k - 1)`, the false result itself; it is a recursion of the declaration now, with the same entry. `throwsDirect` (`packages/translate/test/fixtures/function-value-in-place`) had `r = apply((n) => { r; … }, v)`, which was right; it reads a copy now. One recording is made again.
- **Refused although it was right:** `k += ap(() => k)` with a function of the program: it may keep what it is handed, and nobody has shown that it does not (coordinator's decision).
- **Refused by other rules, held by rows that turn red when somebody admits them:** a generator as a callback, an `async` callback, a spread argument, `for in`, `for (x of …)`, `var`, a hoisted function, a field or a list that changes later, an assignment among the arguments, a destructuring with a default. Two of them this rule would let through (found by the reviewer): a write in the condition of a `for` after a function in its incrementor (TSL-E215), and a callback that hands out itself by its own name (TSL-E213).
- **`analyze` does not find the example:** the solver does not encode the function value nor the call of `go`, and answers "unknown", also with `//@ ensures __result <= 50`.
- **Mutants by hand:** 10, all killed, on 5fd29e80d; since then two rows and a comment were added, no other line. Output: `.tmp/mutants-778-final.txt` in the worktree `tsl-T-P6-778`. One more was dropped: "look only at the nearest assignment" differs only for a destructuring with a default, which TSL-E215 refuses.
- **Ran at e5d918460:** 
  - By me, on this head: the changed test file `a-closure-in-its-own-assignment.test.ts` 61 of 61. 29 files together, 1234 of 1234: that one, `capture-read`, both `reads-across-foreign-code` (front and translate), `function-value-in-place`, `name-capture`, `form-migration`, `rest-migration`, `translate-front-free-guard`, and every test file that a search for TSL-E302 or `onlyCalls` names (`ts_lean_extract.steps`, `block-lambda`, `closure-capture`, `for-of-head`, both `kept-functions`, `lower-panic`, `missing-answers`, `mutation-ownership-params-captures`, `mutation-registry`, `mutation-stmt`, `ownership-corpus`, `ownership-realm`, `receiver-mutation`, `scope`, `writes-that-outlive-a-call`, `array-index-callbacks`, `array-sort`, `array-to-sorted`, `import-layers`). Output: `.tmp/k-named.log`.
  - By me: the front files of PROTOCOL §7 (`lower-panic*`, `deep-types-cost`, `construct-coverage`) with `unsound-programs`, `false-theorems` and `import-layers`: 806 of 808. The two red rows are in `lower-panic-fixtures` (`panic-exports-object: typeOfSymbol` and the list of the pairs). They are red on main 30804dc35 without this change as well, when TMPDIR is a folder under `/tmp`, as mine was. With TMPDIR in the checkout they are green on main and on this head. So the test depends on where the temporary folder lies; reported to the coordinator.
  - By me: gate parts `static-steps`, `source-readers`, `source-rows`, `guards`, and `check-gate-readers --any --since 0`: 0. `compare-outputs --package front`: 2 of 786 programs changed, no Lean text, both named above.
  - At landing place 1, on the same patch (13aa38abf), so nobody needs to repeat it: the whole front suite, 374 files, 22412 tests; the whole translate suite, 440 files, 5751 tests, with unsound-programs 26 and false-theorems 11; generators, step 86 and test types; `record-tsir --all` wrote 0 and dropped 0.
  - **Open when this was written:** the whole cli suite, the whole drt suite and lean-of-recordings, which run at landing place 1; my own `record-tsir --check`
- **Not run:** `pnpm check`, any mutation test but the 10 by hand.

### 2026-12-31T12:30Z · obj-O1-rev-262 · review → done
- **Approved:** 47af355a0; the code is e5d918460.
- **Kind of change:** wide (PROTOCOL §9.2): which functions the front end accepts, in both directions. **Open when I write this:** the whole suites of cli and drt, which run at landing place 1 on 13aa38abf, the same patch. The landing merges only when they are green.
- **Read:** `captures.ts` and the new test file whole, the rest by its diff, the two fixture lines with what their rows are there to show.
- **By me through the front end, with Node's answer:** 60 programs at 5fd29e80d; 11 of them are extracted. The source has changed since then in one comment.
- **By me in the real Lean compiler against Node, at 0, 1, 2, 3 and 30:** 27 accepted forms, among them every way to read a local in its own assignment that is right (`x = xs.map(… x …)`, `k += xs.reduce(… k …)`), copies of each round of a `for`, and `go = (m) => h(h(m))`. One is refused, 5 go through a built-in without a model and cannot be compared, 21 agree in all 101 comparisons that could run. At e5d918460 five forms of `throwsDirect`: 25 comparisons, equal.
- **What this rule does not see:** a write in the condition of a `for` after a function in its incrementor, and a callback that hands out itself by its own name. Other rules refuse both today (TSL-E215, TSL-E213), and a row for each turns red when somebody admits it.
- **Lost:** two declarations, both in fixtures, named above. `recursive` was the wrong result. `throwsDirect` was right; the emitter drops a bare `r;`, so its row never showed a read of the carried local, and it still shows what it is for.
- **By the author, read in the output files:** 29 files with 1,234 tests on e5d918460, the changed test file among them; 10 of 10 mutants killed on 5fd29e80d. The two red rows of `lower-panic-fixtures` come from a temporary folder under `/tmp`; the whole front suite of landing place 1 has them green.
- **By landing place 1, by its report:** the whole front suite (22,412 tests), the whole translate suite (5,751) with `unsound-programs` and `false-theorems`, `lean-of-recordings` with 0 failures. The new test file run by me on e5d918460: 61 of 61.
