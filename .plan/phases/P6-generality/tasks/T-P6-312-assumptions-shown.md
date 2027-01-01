---
id: T-P6-312
title: "The report shows three assumptions a reader misses: a function argument that changes between calls, a caught stack overflow, and a module whose loading throws"
phase: P6
lane: evidence
status: done
owner: obj-O9
claimed_at: 2026-12-31T11:29Z
size: M
priority: normal
depends_on: [T-P6-311]
human_gate: null
touches:
  - "packages/front/src/caught-overflow.ts"
  - "packages/front/src/ownership/realm.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/caught-overflow.test.ts"
  - "packages/cli/src/assumption-families.ts"
  - "packages/cli/src/tsl-c3.ts"
  - "packages/cli/src/theorem-words.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/assumptions-shown.test.ts"
  - "packages/cli/test/assumption-texts.test.ts"
  - "packages/cli/test/verify-project.test.ts"
  - "packages/cli/test/theorem-notes-on-screen.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/translate/test/recorded/**"
  - "fixtures/golden/tsir/**"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/drt/pr.json"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/013-tsl-report.md"
  - "spec/changes/CCR-EL-780.md"
  - ".plan/mutation-scope.json"
  - "scripts/lib/gate-rules.mjs"
  - "tests/import-layers.test.ts"
  - "tests/mutation-scope.test.ts"
  - "scripts/lib/census-generality.mjs"
  - ".reports/tsl/census/generality/census.json"
  - ".reports/tsl/census/generality/report.md"
  - "tests/census-generality.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/lower-panic-fixtures.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-780
---

# T-P6-312 — The report shows three assumptions a reader misses: a function argument that changes between calls, a caught stack overflow, and a module whose loading throws

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
The summary of a function names the assumption its result depends on, where the reader sees it.

## Why
`f() - f()` around an `await` with a counter is 1 in Node and 0 in Lean under `a:function-input`, which only the full listing shows. Recursion inside `try … catch` answers in Node when the stack overflows (`a:realm.5`). A function of a module whose loading throws cannot be called at all, and nothing says so.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.1, second table
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/cli/src/claims.ts`
- `packages/cli/src/commands/report.ts`

## Instructions
1. Print `a:function-input` in the summary of a function that calls an input more than once.
2. Record `a:realm.5` where a `catch` surrounds a call that can recurse.
3. Show the assumption about module loading (recorded by the assumption-text task) in the summary of each such function.

## Acceptance criteria
- [x] each of the three programs of report section 2.1 shows its line in the text and in the JSON report
- [x] `npx vitest run packages/cli/test/assumptions-shown.test.ts` → exit 0, red before the change
- [x] Hand-applied mutants of each changed rule are killed
- [x] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T11:29Z · obj-O9 · claimed
- Branch `tsl/T-P6-312`, on main with T-P6-716, on the coordinator's order. What is done already: T-P6-640 decided instruction 3 (a module whose loading always throws is refused, and one that merely can throw needs no entry, because nobody gets its functions then), and T-P6-716 names a function that is given in the row of a theorem.
- Left: the row of a function says it too, and a `catch` that can catch a stack overflow has an entry of its own.

### 2026-12-31T12:36Z · obj-O9 · files added
- The census prints the count of the new entry, so its script and test change (T-P6-320 has both files too: one line of text and one key).
- Taken along on the coordinator's order, a commit of its own: `lower-panic-fixtures` was red with TMPDIR under `/tmp`. The project that it copies there had no package.json, so the nearest one above decided whether its file is an ES module, as in Node; a CommonJS file is asked more. The copy has its own now, and a row reads it below a parent of each kind. The front end answers right in both cases.

### 2026-12-31T14:13Z · obj-O9 · claimed → review
- **A caught full stack has an entry of its own,** `a:realm.5.<name>.<n>`: at each `try` with a `catch`, or with a `finally` that always leaves, whose body leads to a function that calls itself, or that runs inside such a function and calls anything (`caughtOverflows`, `packages/front/src/caught-overflow.ts`). `f(1e6)` is -5 in Node for `try { return down(n) } catch { return -5 }`, and the model gives what `down` would. EL-COMP-007 §10, CCR-EL-780.
- **The row of a function says in words** what a function that it is given must do, that its stack must not be full, and that its module must have loaded (`runText`, `theorem-words.ts`). The count of the realm reliances and the census have realm.5 too.
- **Already done by others:** T-P6-640 refuses a module whose loading always throws; T-P6-716 names a given function in the row of a theorem.
- **Can name a `try` too many:** a recursion that always ends early has an entry too.
- **Has no entry of its own, only the module-wide one:** a recursion through a function that is given; a deep value that a built-in walks (`JSON.stringify`); an error that an Effect catches. No located entry for realm assumption 9 in a `catch` either.
- **Real projects:** 0 entries in compare-versions, luxon, std-semver, tempo and zod: none of their extracted declarations holds a `try`.
- **Recorded programs:** 2 of 786 change (`recursive-function-given-to-another`, `try-state`). They get entries, no declaration is lost and no Lean text moves. Four recordings made again, one new; no golden, verify report or digest moves.
- **A commit of its own (coordinator's order):** `lower-panic-fixtures` gives the same result wherever TMPDIR lies. Run with TMPDIR in the checkout and under `/tmp`; without the repair the new row is red.
- **Mutants by hand:** 19, all killed, on 69cdaf817. Output: `.tmp/mutants-312-final.txt` in the worktree `tsl-T-P6-312`. A first round left three alive; each has a row now.
- **Ran at 69cdaf817** (`.tmp/ev312d.txt`): the changed tests 266 of 266; every test file that names a realm assumption or one of the two changed programs, with unsound-programs and false-theorems, 1764 of 1764; the front files of PROTOCOL §7 with the import layers, the mutation scope and the same-node guard 660 of 660; gate parts `static-steps`, `source-readers`, `source-rows`, `guards`; `check-gate-readers --any --since 0`; `record-tsir --check`: all 0.
- **Not green here:** `packages/cli/test/drt-nothing-compared.test.ts`, row "a class member", and so left out of the run above: it needs a built oracle, and this worktree has none (`.lake/build/bin/tsl-oracle` ENOENT). The landing gate has to run it.
- **Not run:** the whole cli, drt, front and translate suites, `pnpm check`.

### 2026-12-31T21:12Z · obj-O9 · review, taken up again and handed over
- **New rule:** a local list or Map leads to the functions that `push`, `unshift`, `splice` and `set` put into it, also through a record, a class object or a union (`caughtOverflows`; the write comes from `writeCallOf`). Before, `const l = []; l.push(down); … try { return l[0]!(n) } catch { return -5 }` was accepted without an entry, and Node gives -5 for `f(1e6)`. Each such form has a row that is run in Node.
- **A local that is given itself with more counts as a recursion,** so `l = [...l, h]` has an entry although it never fills the stack. `g = wrap(g)` in a loop looks the same, and it does: -5 in Node, a row of its own. The same for `m.set("a", wrap(m.get("a")!))`.
- **A type that nobody knows can hold a function** (`unresolved`): a line that fails closed and has no row, since the front end refuses every program found that would reach it.
- **Refused today, with a row each, so that a later task sees it:** an index write, `fill`, a spread in `push`, `push` into a field, a field write, a record key, an alias of a Map, a chained `set`, `set` in a callback, `Set.add`.
- **Still only the module-wide entry:** a recursion through a function that is given, `JSON.stringify` of a deep value, an error that an Effect catches, a list pattern, and a `try` in a callback. Spec 007 names them.
- **`assumptions-shown.test.ts` waits for the shared Lean library** before it builds.
- **Example check:** no test, scenario, fixture, page or spec shows a changed form as an example of the old behaviour. `.reports/tsl/census/generality/report.md` prints the older column text.
- **Recordings:** four changed (`function-stored-in-a-written-list`, `function-value-in-place`, `recursive-function-given-to-another`, the generated program of `random-recursion`). They gain `a:realm.5.carriedCalledAfter.1`, `carriedList.1`, `carriedLoop.1`, `loopedFirst.1` and `r76.4`; no entry is gone, and nothing else differs but the content hash and the list of the reliances.
- **Mutants by hand:** 20 of 20 killed, on the content before the last rebase (`.tmp/hm312.txt`). The source file has not changed since.
- **Census of the real projects:** made again. Only the column `realm.5` is new, with 0 in every project.
- **Base:** main at 86cabb543, with T-P6-343, 785, 788, 789 and 323. The code that is handed over is 8c0f7a2c9.
- **Ran on the base before (0b965e30f, exit 0 each):** gate parts `static-steps`, `source-readers`, `guards` and `documents`, `caught-overflow` (68 of 68) and `construct-coverage`.
- **Still runs on 8c0f7a2c9,** and its result follows as a message to the reviewer: type check, all recordings, `run-generators --long` (with lean-scenarios), the four gate parts, `check-gate-readers --any --since 0`, 19 test files that the change can reach (lower-panic, lower-panic-fixtures and construct-coverage among them), four files of the translator with unsound-programs and false-theorems, and `drt-nothing-compared` with a built oracle.
- **Not run:** the whole cli, drt, front and translate suites, `pnpm check`. They run at the landing.

### 2027-01-01T01:41Z · obj-O9 · review, closures, a repair and the last runs
- **Code to review:** 87f7e7b4a, branch `tsl/T-P6-312-on-356`, on T-P6-356 (c34179f7a). This entry changes only the task file.
- **Closures that come to hold each other count as a recursion** (2c591232a, written by the reviewer a868d9042a7000864, reviewed by a4acaf9379d5cf3d7). `up(n).reduce((acc, _x) => (k) => acc(k) + 1, id)` and chains by `map`, `flatMap`, a list, a field or a wrapping function had no entry, and Node gives -5. Each has one now. The parameter of a callback leads to what its call has beside it.
- **A fault, repaired in 87f7e7b4a, which the review had missed:** `holdsFunction` walked a type once for each path to it, 2^levels for a type that mentions the next one twice. `deep-types-cost.test.ts` was ended after 30 minutes on 9f7dbf1b5; it takes 22 seconds now, 9 of 9. Each type is looked at once, and "no function" is remembered only after a walk that found none. Two rows with types in a circle, one for each order of asking. No answer was wrong by the fault.
- **Cost on the recorded programs:** 11 new entries, in two recordings. They are careful ones, for a `try` that may never meet a full stack:
  - `function-value-in-place`: `fixedLocalHandsOn`, `fixedReduceToFnTry`, `fixedTwiceLambda`, `fixedTwiceTwice`, `lambdaWithTry`, `opRun`, `opRunIn`, `twiceIn`
  - `open-function-types`: `tryCaptures`, `tryCapturesArgument`, `tryInsideCaptures`
- **Still only the module-wide entry,** closed by T-P6-796:
  - a recursion or a chain that is given to a function of the program whose own `try` catches (spec 007 §10 names it);
  - a `try` in a function that a recursion is given and calls at its end. Spec 007 §10 does not name this one here. `walk(n, (k) => { try { return Math.abs(k) } catch { return -5 } })` with `f(13919)`: Node 26.13.0 gives 13914, the model 13920. `main` has the same today.
- **Mutants by hand on 87f7e7b4a:** 28 of 28 killed, green before and after. Of the 17 for the closures, six lived at first; each has a row now. One mutant took out the sort of the entries; a row with an outer `try` that is met first kills it.
- **Ran on 87f7e7b4a, exit 0:** type check; `caught-overflow` (102 of 102), `deep-types-cost`, `construct-coverage`, `lower-panic`; the gate parts `static-steps`, `source-readers`, `guards`, `documents`; `check-gate-readers --any --since 0`; `record-tsir --check`, which ran the front end on every recorded program again and found no difference.
- **Ran on 9f7dbf1b5, exit 0:** `run-generators --long`, with an unchanged census. In the rebase one row of the generality report (`compare-versions`) was joined by hand; the gate compares it with a fresh run.
- **Touches:** `check-plan --touches-diff` names files of T-P6-356, which is under this branch. Of this task's own files none is outside.
- **Whole suites:** front, translate, cli and drt run in the hold of landing place 2 on 265206473, by order of the coordinator. Not run: `pnpm check`.

### 2027-01-01T02:42Z · obj-O1-rev-430 · review → done (code 87f7e7b4a, head 69d5451cf)
- **Verdict:** approved. I read the source, the specification and the tests, and the repair of `holdsFunction`.
- **My own lines:** the closures that come to hold each other (2c591232a) are mine. a4acaf9379d5cf3d7 reviewed and accepted them; I did not judge them myself.
- **What my review missed:** `holdsFunction` walked a type once for each path to it. The author found it through `deep-types-cost`, after my approval of 605f142c9, which I withdrew. In 87f7e7b4a each type is looked at once.
- **Run by me:** the mutant that takes out the sort of the entries, killed by its row.
- **The joined heads:** the lines of this task in the source and in `caught-overflow.test.ts` are the same on 2976c191f (main 46b0d716f and T-P6-355), where the gate ran. I read the two recordings that were made again over T-P6-537 in 36f80291c: they differ from the ones here only by the sentence of T-P6-537 and the hash of the content.
- **Run by landing place 2 on 2976c191f, green:** whole `front` 22,907 of 22,907, `translate` 5,832 of 5,832, `cli` 3,052 of 3,052, `tsir` 2,709 of 2,709, the census of `generality` against a fresh run, the recordings, throw-free and features. `kept-library.test.ts` of `cli` ran over its time limit at first, and is 11 of 11 in its repeat.
- **Run by the author on 87f7e7b4a:** 28 of 28 mutants killed, his gate parts and `record-tsir --check`.
- **Open when this was written:** whole `drt`, without a red so far. The landing place merges only when it is green. Not run: `pnpm check`.
- **Known and not closed here:** only the module-wide entry stands for a recursion that is given to a function whose own `try` catches, and for a `try` in a function that a recursion is given and calls at its end. For the second the author measured `f(13919)`: Node 13914, the model 13920. `main` has no entry for either today. T-P6-796 closes both.
