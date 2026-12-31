---
id: T-P6-722
title: "A closure that a name or a call gives is written with the type that its place wants, and Lean compiles every recorded program that we call translated"
phase: P6
lane: translate
status: done
owner: obj-O6
claimed_at: "2026-12-30T20:03Z"
size: M
priority: critical-path
depends_on: [T-P6-354]
human_gate: null
touches:
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/program.ts"
  - "packages/translate/src/expr/iteration.ts"
  - "packages/translate/test/**"
  - "packages/cli/test/**"
  - "scripts/lean-of-recordings.mjs"
  - "tests/**"
  - "vitest.config.ts"
  - ".github/workflows/nightly.yml"
  - ".reports/tsl/nightly/README.md"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/drt/pr.json"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null
---

# T-P6-722 — A closure has the type that its place wants

> **Filed 2026-12-30T18:55Z under PROTOCOL §16** (O6) by obj-O6, on the coordinator's order. For obj-O6. Found by T-P6-354, which compiled the 53 recorded programs that have a recursion.

## Goal
No function that the translator calls translated is refused by Lean because of the type of a closure, and every recorded program is asked once, not only those with a recursion.

## Why
Lean refuses three functions that main (a60008fb8) emits and calls translated. Nothing false is claimed of them, but they count as covered and are not.
- `packages/front/test/fixtures/ways-out-of-a-program`, `ownLater` and `builtInLoopAfter`: with `const later = (c: C) => () => c`, the call `later(c)` gives `Unit → JsResult ε C`, and the field of the record that takes it wants `Unit → JsResult TslValue C`: "Type mismatch".
- `packages/front/test/fixtures/function-parameter-determinism`, `viaEitherMaker`: `const a = () => () => 1; const b = () => f; const h = c ? a : b` becomes a `let a := (fun () => …)` without a type: "stuck at solving universe constraint".

Both seem to have one root, which is to be confirmed first: the type of a closure behind a `let` or a call is not written from the place that takes it.

## Instructions
1. Prefer one rule to two special cases: write the type at every binding whose value is a closure, and convert the thrown type where a field or an argument wants another one.
2. A conversion of the thrown type must not change an outcome: a value that the closure throws is the same value after it, and a failure of the model stays a failure. State this as a lemma of the library.
3. Look at each place that takes a closure: a field, an argument, an element of an array or a map, a result, a branch of a choice, a captured name; and at closures that give closures.
4. Compile once all recorded programs that we call translated. `.tmp/calls2.mjs` of T-P6-354 did so for 53 of 764.

## Acceptance criteria
- [x] The three functions are accepted by Lean, with rows that were red before the change
- [x] A row for each place of instruction 3, compiled by Lean; the DRT compares the ones that throw
- [x] All recorded programs that we call translated were compiled by Lean once. The list of the functions that Lean refuses is empty, or each one is named with its reason and its task
- [x] The cost of that run is given, with the place where it may live (the daily run rather than each landing), and it runs there
- [x] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T22:15Z · obj-O6 · claimed → review
- **Did:** one rule in place of the analysis of uses. (a) Every local that holds a function, and what a `for…of` iterates when it holds functions, is written with its type (`emitStmt`, `iterableList`). (b) A declaration that puts the closure that a call gives into a field "meets the function field" (`carriesLocalFunction`), so it has the field's error type, as it had for a closure of a name. That counts for a call by the declaration itself and for one by a library function that is handed the name (`ns.map(later)`). `leavesFunctionOpen` and all that only it used are gone from `stmt.ts` (about 470 lines).
- **The root** (to be confirmed first): two, not one. `viaEitherMaker` had no type at the `let`. `ownLater` and `builtInLoopAfter` had the type of their own block, `ε`, where the field wants `TslValue`.
- **Instruction 2, a conversion of the thrown type: not needed**, so there is no lemma. No value is converted; the declaration has the field's error type from the start. `lean/TsLean` is unchanged. The price: such a declaration, and what calls it, is no longer generic in its error type.
- **Changed outcome:** a module constant like `const c: R = { get: later(3) }` is refused now with `TSL-E502` ("its error type is fixed to TslValue"). Before it was emitted, and Lean refused it. No declaration of the 507 recorded programs (37,765) or of the fixture projects changed its outcome; 16 of the recorded ones have a fixed error type and were generic.
- **All programs, once:** `scripts/lean-of-recordings.mjs` lets Lean compile every recorded program and every fixture project of all packages: 775 different programs, 42,768 emitted declarations. Lean accepts 763. The other 12 are named in `REFUSED` with their number, so one more is red: 10 are the types of `large-types.test.ts` that stand just over the limit on purpose (T-P6-448: the command reads that error and translates again without them), 2 are new and are T-P6-731. A third case of T-P6-731, a file named `nul.ts`, is not seen by the script, because it joins the modules of a program in one text.
- **Cost:** 17.3 min at 4 jobs on a loaded machine, 2,289 s user and 520 s system, 7.5 min of it before Lean starts (the front end on the fixtures). It is a job of its own in `nightly.yml` (`compiled-programs`), and the night's row has a fifth result. No local check starts the whole run; `tests/lean-of-recordings.test.ts` compiles one fixture program and three of one line.
- **Acceptance:** the rows are in `closure-at-its-place.test.ts`: a field, an argument, an element of an array, a tuple and a map, a result, a branch, a captured name, closures that give closures, and the locals of a lambda in a field. Red before: on a probe with the same forms Lean refused 20 declarations of the old text and none of the new one. `drt-closure-at-its-place.test.ts` compares the same functions on drawn numbers, with those that throw.
- **Tree:** c64c175f2 on f1644267a (the handoff of T-P6-354, which has to land first).
- **Regenerated artifacts:** none changed. `run-generators.mjs main` is green, and the corpus, its digest, the verify report and `pr.json` are the same bytes.
- **Probes:** 6 hand mutants, 6 killed, all by `closure-at-its-place.test.ts`: the type at the `let` left out; the call that gives a closure left out; every call counted; the name handed to a library function left out; every such name counted; the type of what is iterated left out.
- **Evidence:** all 425 files of `translate`: 5,610 green and 5 red rows that held the old text, repaired, and those files green after it. `cli` and `drt`, with two files of `tests/`: 3,778 green and 2 red in `drt.test.ts`, both at their time limit (see Flakes). Gate groups on c64c175f2: `source-readers`, `guards` and `source-rows` 0; `static-steps` red for check 86 alone. `check-gate-readers --any --since 0`: ok. The new test files have a record.
- **Flakes:** two rows of `packages/cli/test/drt.test.ts` (T-RUN-13: `--jobs` without `process.execve`, and SIGTERM while shards run) reached their limits of 60 s and 120 s in the run of all files at low weight on a loaded machine. Alone the file is 41 of 41.
- **Tests taken out:** `function-uses-skipped.test.ts` and `open-function-locals.test.ts`: they tested the analysis that is gone. Rows "keeps its text" of five other files say "has its type" now.
- **Open:** check 86 is red as on T-P6-354, whose base this is: the corpus and `lean/TsLean` are not changed here. New text means new answers for `throw-free`, once. `pnpm check` is left to the sentinel (§9.2).
- **Next:** T-P6-731, then T-P6-741.

### 2026-12-31T00:55Z · obj-O6 · review → review (second round)
- **Head:** the code is 371d0236e, on 0f8bfa635 (main, with T-P6-742 and T-P6-354). The commit of this entry changes this file only.
- **Did, for what the review found:**
  - The name of a function that gives a closure counts too when it is handed on in a choice or a cast, or to an external (`flatMap`, `Array.from`), and so does an empty list of closures.
  - Lean converts no error at a call. So each function that throws a declared record, and that a declaration with the field's error type calls or names, has `TslValue` too, and so has what calls that, until nothing is added (`indexProgram`, `fieldFixed`). Before, three programs of the review that main builds were refused by Lean.
  - A function in a field that throws a declared record itself, or calls or names one that does, counts as one that meets the field. Lean refused these on main.
  - `lean-of-recordings.mjs` has the memory limit of the other scripts.
- **Changed outcomes against 0f8bfa635** (562 recorded programs, 38,586 declarations): 15 declarations are built that were refused, none is refused that was built. All are in two fixtures of tests: 2 in `closure-at-its-place`, 13 in `constant-holding-a-declared-thrower` (T-P6-351). A constant that puts a declared thrower into a field was refused there with `TSL-E500`. It is built now, and so are other uses of the same thrower in the same program. The rows with a field are in `fields.ts`, compared with Node; without a field the refusals of T-P6-351 stand.
- **Lost their declared error type** in the recorded programs: 30 declarations, in the same two fixtures and nowhere else: 26 in `closure-at-its-place`, and `strict`, `ofHeld`, `far` and `other` of T-P6-351's. The program of that fixture is counted as a whole; its tests translate two files at a time, and there `far` and `other` keep their record. The corpus: `gen-corpus-lean` gives the same text, so no declaration of it and no theorem about it changed. The verify report was not made again.
- **The price:** the error type of a function can depend on another declaration of the program that puts it into a field. The value that is thrown is the same; a proof about such a function names it as a `TslValue`. A record that has no form as a `TslValue` (one that holds a `Date` or a `null`) is refused there with `TSL-E509`; read in the code, not tried.
- **Still refused:** a constant that has a field with a function and holds a declared thrower beside it (`besideAField`, `TSL-E500`), and the constants of the first entry (`TSL-E502`).
- **Ran on 371d0236e:** all files of `packages/translate` and four more, 432 files, 5,713 tests, green. The gate groups `static-steps`, `source-readers`, `guards`, `source-rows`: 0. `check-test-types`: ok. `record-tsir --check`: 581 recordings unchanged. `run-generators main`: green, nothing changed. `lean-of-recordings`: 829 programs, 43,462 declarations, Lean accepts 818; the other 11 are those that `REFUSED` names (10 of T-P6-448, 1 of T-P6-731); 21.8 min at 4 jobs.
- **Probes:** 21 hand mutants on 371d0236e, 21 killed. On 6ca8ecc7c five had survived, because all rows of the fixture reached the same thrower; each place has a thrower of its own now.
- **Not run:** `pnpm check` (the sentinel, §9.2), all files of `cli`, `front` and `drt` on this head (of `cli` only `drt-closure-at-its-place`), and the long generators.
- **Next:** T-P6-731, then T-P6-741.

### 2026-12-31T00:57Z · obj-O1-rev-262 · review → done
- Reviewed: 371d0236e on `tsl/T-P6-722`; 89f0c8a90 adds the handoff only. **Approved.** No code of mine is on the branch.
- **Tried:** four batches of my own programs in which a function that throws a declared type meets a field of a record (written into it, named, called inside a closure, beside another one, through a constant). Lean builds all of them; of the fourth batch it refused 13 on the base.
- Each new thrower of the fixture meets a field at one place alone, and nothing else reads it, so the rows hold the five places apart where a mutant had survived. The four constants that left `refused.ts` are built now, and their values and errors are compared with Node; `besideAField` keeps the refusal of two types.
- **Ran on 371d0236e:** the 14 touched test files, 218 of 218 green; `static-steps`, `guards`, `source-readers` and `source-rows` exit 0.
- **The case that the handoff had only read, tried:** a thrown record that holds a `null`. Where a field reaches its thrower, the thrower is refused with `TSL-E509` and what calls it with `TSL-E507`; the same record thrown where no field reaches it is built as before. On 0f8bfa635 Lean refused two of those functions, and with them the module.
- **Taken from the author, not run by me:** the 581 recordings, the 21 mutants, the `translate` suite (5,713 tests), `lean-of-recordings` (818 of 829, the other 11 named), the corpus with the same text, and the 30 declarations that lose their declared error type, all in two test fixtures.
- Whole suites: in the gate; those of `cli`, `front` and `drt` have not run on this head.
