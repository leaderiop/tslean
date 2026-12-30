---
id: T-P6-681
title: "`//@ requires` and `//@ ensures` on a constructor or a method are read"
phase: P6
lane: front
status: done
owner: obj-O6
claimed_at: 2026-12-30T02:42Z
size: L
priority: normal
depends_on: [T-P6-678]
human_gate: null
touches:
  - "packages/cli/test/analyze-lean-replay.test.ts"
  - "packages/front/test/specs-wiring.test.ts"
  - "packages/front/test/same-node-guard.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/src/annotation-places.ts"
  - "packages/front/src/comments.ts"
  - "packages/front/src/specs.ts"
  - "packages/front/test/member-specs.test.ts"
  - "packages/front/test/declared-values.test.ts"
  - "packages/front/test/mutation-specs-effects-specs.test.ts"
  - "packages/front/test/comments-and-checker-panic.test.ts"
  - "packages/front/test/support/annotations-in.ts"
  - "packages/smt/src/index.ts"
  - "packages/smt/src/reify.ts"
  - "packages/cli/src/class-objects.ts"
  - "packages/cli/src/replay-target.ts"
  - "packages/cli/test/analyze-declared-values.test.ts"
  - "packages/cli/test/fixtures/analyze-declared-values/**"
  - "packages/translate/test/recorded/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/010-smt-analyzer.md"
  - "spec/changes/CCR-EL-681.md"
  - "docs/cli.md"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P6-681 — Contracts on constructors and methods

> **Filed 2026-12-30 under PROTOCOL §16** (O6) by obj-O6 on the coordinator's order. Found in T-P6-678.

## Goal
A `//@` block above a constructor, a static method or a method of a class reaches the TSIR as that of a function does.

## Why
```ts
export class C {
  //@ requires n >= 1
  constructor(n: number) { this.n = n }
}
```
The front end says `TSL-E261` ("no declaration follows") for it: `annotatedFunction` in `packages/front/src/specs.ts` knows a declaration by `function`, `const`, `let` and `var` only. Nothing false is said, but nothing is proved or searched for either. T-P6-678 tries no call of a member whose `requires` was not read, so `analyze` misses a real counterexample whose object such a call makes.

## Instructions
1. Red first: a block above a constructor, a static method, a method, and one above a member that the front end refuses.
2. Say what the names in a contract of a method mean: the object, `__result` of a constructor, and a field before and after a write. Decide it in the spec first.
3. Say what a theorem about such a member is and who uses it (`verify`, `prove`, `drt`, `analyze`).
4. `analyze` tries the calls that the `requires` allows. One that cannot be evaluated does not count as kept.
5. `TSL-E261` stays for a block above a member that is not in the program.

## Acceptance criteria
- [x] The rows of 1, in the front end and in `analyze` (corrected 2026-12-30 by obj-O6: the Lean text has the contract of no function, so there is nothing of a member's to show there; only `analyze` reads `specs` for a claim)
- [x] With `requires n >= 1` a false claim is REFUTED by an object that a permitted call makes, and by no other
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T11:50Z · obj-O6 · claimed → review
- Did: a `//@` block is attached by what the syntax tree has there (`annotation-places.ts`, in the place of the finder of T-P6-654, whose rows stay), so the contracts of a constructor, a method, a static method and an accessor are read, over the parameters of the source and `__result`; a comment between a contract and its function does not matter. A block above anything else is refused by the name of what stands there (`TSL-E261`), and so are the two forms that were ignored without a word: a contract behind code on its line, and one in `/*@ … */`. `analyze` makes an object only by a call that the `requires` of the constructor or the static method allows, and tries the numbers of the `requires`. A function that an unread `requires` can be meant for is not replayed and makes no object. EL-COMP-010 §7, EL-COMP-008 `TSL-E261`, EL-COMP-007 §6, `docs/cli.md`, CCR-EL-681.
- Acceptance: on ce4cb7f04, the same code on 0cf157f57: 18 test files, 1347 passed, exit 0 (`member-specs`, the `declared-values` of front, smt and cli, `specs`, `specs-wiring`, `mutation-specs-effects-specs`, `comments-and-checker-panic`, `ownership-exact`, `specification-text`, `alias-chains`, `missing-answers`, `lower-panic` and `lower-panic-fixtures` whole, `reify`, `analyze-class-objects`, `replay-target`, `unread-annotations`). Gate groups `static-steps`, `guards` and `source-rows` green; `source-readers` red by two rows on files of T-P6-521 alone, which stands below in cb79e8962 and is out of the round. On 4f463b4af, the round without it (9687bcb3c, no conflict): the type check and all four groups are green. `node scripts/record-tsir.mjs --check`: one problem, the unused recording ce6683f3 of T-P6-521.
- Tree: 3d6cece42e81aec10825815a0a7df9c63142431e; on 3ea546aba (T-P6-678, done)
- Baseline-only: no
- Probes: 22 mutants on ce4cb7f04, all killed: 19 of the front end (`member-specs.test.ts`, `declared-values.test.ts`), 3 of `class-objects.ts` (`analyze-declared-values.test.ts`). One program with every form through `analyze` on that head: `readWrong` is REFUTED by `new C(1)`, a call that the `requires` allows, and the right claim beside it is not.
- Regenerated artifacts: one recording, of the fixture `analyze-declared-values`
- Flakes: none
- Evidence: what a user saw before, with the real commands: a constructor, a method, a static method, an accessor, a method of an object literal and a signature of an overload each gave `TSL-E261`, with the wrong reason "no declaration follows"; `extract` and `analyze` ended with 0. Ignored without a word: `f() //@ requires …` and `/*@ requires … */`. A `requires` above a JSDoc comment, above the first signature of an overload, above a class, behind code or in `/*@` gave a REFUTED row with an input that the contract forbids.
- Deviations: (1) A contract of a method cannot name the object, and one of a constructor cannot name a field of what it makes: a wrapper of the contract is typed from the TSIR, and there a class is `unknown`, for a function too. Both are `TSL-E262`. (2) The criterion on the Lean text is corrected on main: the text has the contract of no function. (3) The contract of a method or an accessor is searched but never REFUTED: `analyze` replays no member that needs an object, as before.
- Open: where a contract is still not read. Refused by name (`TSL-E261`), and the functions it can be meant for count as unread: above a class, a field, a member of an object literal, a signature without a body, a function with type parameters, a statement in a body; behind code on its line; in `/*@ … */`. Without a word: `// @requires` and `/** @requires */` in prose, and anything in a `.d.ts` file; `docs/cli.md` says so of both, of the first by `// @requires`.
- Next: a new form of a declaration that can have a contract goes into `placeBelow`.

### 2026-12-30T13:50Z · obj-O6 · review → review (the points of obj-O1-rev-430)
- Did: the rule of an unread contract is turned round, on the coordinator's order. It counts for each function of the file, unless the syntax tree shows whose it is: it stands in a function (then it is of that one or of one inside it), a function stands directly below it (also an expression, the value of a variable or a field, a signature with its implementation), or a class with a written member. So an arrow function under a comment, and a contract above a `const` in a body, are unconfirmed; so is what stands above a type, a value, a field without a function, an abstract method, or at the end of a file or a class. Of the static method that breaks the contract of the constructor: repaired. A maker that can run a function with a `requires`, read or not, directly or through others, is not called, and the row names both.
- Acceptance: on 8e8bdeb4e: 15 test files, 1275 passed, exit 0 (`specs`, `member-specs`, `declared-values`, `specs-wiring`, `same-node-guard`, `comments-and-checker-panic`, `mutation-specs-effects-specs`, `lower-panic` and `lower-panic-fixtures` whole, `ownership-exact`, `analyze`, `analyze-declared-values`, `analyze-class-objects`, `analyze-lean-replay`, `replay-target`). `static-steps`, `source-readers`, `guards` and `source-rows` are green on ddcfcc002, the same change on 4f463b4af without T-P6-521 (`tsl/T-P6-681-trial`); on this base `source-readers` is red for `module-init.ts` and `visible-calls.ts` of T-P6-521, which are out of the round.
- Tree: 8b4acf8ed4e60dc3808a6b68af9d867c909c77ee; on 3ea546aba
- Baseline-only: no
- Probes: 20 mutants, 19 killed. The survivor (the count of the variables of a statement) showed a condition without a use, which is gone.
- Regenerated artifacts: one recording, of the fixture `analyze-declared-values`
- Flakes: none
- Evidence: rows for each form in `member-specs.test.ts`; `places.ts`, `anywhere.ts` and `inside.ts` of the fixture through `analyze`.
- Deviations: the row `Low.from` of `analyze-lean-replay.test.ts` was red since T-P6-648 (the constructor makes its object, so REFUTED is right) and was found only now; it is corrected here and, as a commit of its own, on `tsl/T-P6-648-done-3` (bdc3163aa).
- Open: (1) such a maker is left out also where each inner call keeps the contract; a real fault can then stay unconfirmed (EL-COMP-010 §7). (2) One contract that nobody can attribute leaves every function of its file without a counterexample; the message of `TSL-E261` says which line it is. (3) `@requires` in prose and contracts in `.d.ts`: T-P6-697.
- Next: a form of a function that the tree shows goes into `placeBelow`; one that is missing there costs a verdict and gives no false one.

### 2026-12-30T13:05Z · obj-O1-rev-430 · review → done (head c812029f9)
- **Did:** read the whole change since d18ec126a, which I had sent back with three points, and the rule in `annotation-places.ts` as it stands. No code changed by me.
- **Acceptance:** both criteria hold. Whole suites: in the gate. `pnpm check` is left to the sentinel (PROTOCOL §9.2).
- **My three points:** all repaired. (1) An arrow function with a comment between the contract and the arrow is unconfirmed, no more REFUTED. (2) So is a function with a contract above a `const`, a `return` or nothing in its body. (3) A constructor or static method that can run a function with a `requires` makes no object, and the row names both.
- **Probes:** my programs `arrows`, `body` and `classes` again and two new ones, through `analyze` on this head. A maker reaches a contract by a direct call, a function handed to `map`, a local that holds it, a default value of a parameter, the initial value of a field and a getter: each is left out by name. A static method that goes through a namespace import, a method of another object or a table of functions is refused by the front end. A contract above a type in a namespace, behind the first of two variables, above a member of an object literal and above a method of an interface counts for the functions that the rule says. `viaOf` stays REFUTED with the object `{ n: NaN }`: its class has public fields alone, so a caller can write one.
- **Tree:** c812029f9, clean but for `.reports/tsl/smt/`.
- **Commands:** 15 test files, 765 passed: `member-specs`, `specs`, `declared-values`, `analyze-declared-values`, `analyze-class-objects`, `program-config`, `same-node-guard`, the four `lower-panic` files whole, `builtin-facts-guard`, `source-rows-guard`, `import-layers-translate`, `translate-front-free-guard`. The static steps passed. `record-tsir --check`: one problem, the unused recording ce6683f3 of T-P6-521, which the round removes.
- **By the author, not repeated by me:** 15 test files, 1275 passed, `analyze-lean-replay` among them; 20 mutants, 19 killed and the condition of the other one removed; `source-readers` on a base without T-P6-521; the comparison over the corpora, d18ec126a against this head: 334 rows, no verdict differs. That is weak evidence of the cost, as he says: two rows are REFUTED at all, and no contract there is unread.
- **Not run by me:** the whole suites; `pnpm check`.
- **Limits:** a maker is left out also where each inner call keeps the contract (EL-COMP-010 §7). One contract that nobody can attribute leaves every function of its file without a counterexample. A contract above a method of an interface or an abstract method says nothing of a class in another file that writes it.
- **Recordings, regenerated artifacts:** one recording, of the fixture `analyze-declared-values`. **Flakes, baseline-only:** none.
- **Valid for:** this head, and a move of it whose range-diff shows only "=". The row of `Low.from` is the same change as bdc3163aa; whichever lands second drops it.
