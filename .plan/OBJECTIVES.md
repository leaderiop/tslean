# Objectives

> Since 2026-12-26 the work of P6 is organised by **objective**, not by single task ([D-34](../.tasks/decisions/D-34-work-by-objective.md), rules in PROTOCOL §16). The task files stay as the record of each known case, with its example and its acceptance criteria. The status of a case is in its task file and in [TRACKER.md](TRACKER.md), never here. The phases P9 to P15 are objectives already.
>
> **Who does a case.** Seven cases were given to agents of older waves before the objectives existed, and stay with them until those agents return: T-P6-277 (wf196), T-P6-361 and T-P6-375 (wf198), T-P6-391, T-P6-392 and T-P6-393 (wf199), T-P6-317 (wf200). The owner of an objective does not take them. Every other open case belongs to the owner of its objective.

## O1 — No false result

**Done when:** Every statement TSLean proves is true of the program in Node. Ends with gate T-P6-316.

Cases:
- T-P6-801 — A library function that hands out a part of a schema is not quiet: `Struct.get("make")` runs code of the program at load without a word (after T-P6-288)
- T-P6-802 — A constant that only carries a schema can hide that its module fails to load: an import cycle, a schema that Effect refuses to make, a getter or an iterator that the type hides (after T-P6-801)
- T-P6-513 — A result rests only on compiled files that this run made: shipped ones prove a false statement on main (before T-P6-472)
- T-P6-515 — A run with `--lake-root` builds every package from its sources in a folder of its own (after T-P6-513, before T-P6-472)
- T-P6-472 — The build of a proof library is shut off where the system offers it, and what a build ran is known from what Lean elaborated: code of a library can stay behind and replace the report, and a macro runs code that the audit does not find
- T-P6-517 — What did not change is not built again, a package at `--lake-root` or the generated workspace of `--project`: a store of our own, written only behind the wall (after T-P6-472)
- T-P6-474 — The compiled files of a proof library are read behind a wall: Lean trusts the pointers in an `.olean`, so a made file can steer the program that says what is proved
- T-P6-491 — The packages of a workspace are fetched without running them, and their configuration is read behind the wall (after T-P6-472)
- T-P6-262 — A module function that a type predicate claims gives another result is called with its result unchecked, and Lean rejects the module
- T-P6-266 — A member that comes to a type by an added `extends`, copied by a mapped type (`Readonly<G>` after another file writes `interface G extends Added {}`), is taken for a member of the copy
- T-P6-277 — The DRT gate gives a spread source an explicit `undefined` in an optional field, which its type does not allow: a false divergence
- T-P6-293 — An external is applied to values the model has already simplified (every fraction is one `frac`, no key order, no -0, no function text), so false equalities are proved
- T-P6-298 — Records with no tag do not say which optional field may hold `undefined`: a key of one union is lost at another, and an exact optional field is refused where it could flow
- T-P6-302 — A mutable place read before and after code the model does not see (an `await`, a callback, another module) is held to be unchanged, and the assumption that covers it says such code is refused
- T-P6-303 — A callback whose type has fewer parameters or returns `void` is applied as if its value had that signature: `f() === undefined` is proved for `() => 5`, and `xs.map(g)` ignores the index `g` reads
- T-P6-308 — A false `!` inside an optional chain gives `undefined` in Lean where Node throws: `o?.a[0]!.b`, `o?.a.find(p)!.toString()`
- T-P6-640 — A module whose loading throws or has not ended: its functions are proved as if every constant had its value, and no entry says so (after T-P6-554, before T-P6-311)
- T-P6-311 — Each assumption text has a counterexample test: the text must be false of the program that breaks the claim
- T-P6-313 — The differential test never creates aliases, key orders, fractions, -0, `undefined` keys, class members or callbacks that write
- T-P6-314 — The three scored libraries are compared with Node, and the report says how many declarations were
- T-P6-632 — The exchange format between Node and Lean has `Date` and `null`, so the date functions of a library are compared
- T-P6-578 — An answer of a TypeScript process that was ended from outside is no answer (critical path)
- T-P6-857 — The programs and theorems of the study for gate 0 are in the repository, with one command that runs them and the answers that are expected (before T-P6-316)
- T-P6-873 — The types of the model have values that Node has not (a key twice, an integer that is no Number), and a theorem "there is a value" is proven with one (before T-P6-316)
- T-P6-874 — The Lean type of a union of texts or numbers holds its members only, so no theorem is proven with a text outside it (after T-P6-873, before T-P6-316)
- T-P6-316 — Gate 0: no known false statement is open
- T-P6-352 — The DRT gate reads a returned `{ _tag: "Q", v: 1 }` as the variant `A` its type says: a wrong tag, or none, is agreement
- T-P6-384 — The false `!` of T-P6-308 is reached from inside the program: `chainIndex({ a: [] })` gives `undefined` in Lean where Node throws
- T-P6-395 — `JSON.stringify` of a class instance held at a plain type ignores its `toJSON`: a false equality is proved
- T-P6-407 — A number, a depth or a member name is read off a literal type, which a cast or a type predicate can claim of any other value
- T-P6-421 — `"toString" in v` of an `unknown` value is `true` in Lean and `false` in Node for `Object.create(null)`, and no assumption says so
- T-P6-440 — A function that a built-in keeps is taken for a callback of that call, and a false statement about `"toString" in v` is proven
- T-P6-434 — One corpus function per question to an `unknown` value, so that Node and Lean are compared on each
- T-P6-432 — `d["x"]` of a dictionary from outside is proven `undefined` when `d` has no own key `x`, and Node reads it from the prototype of `Object.create({ x: 1 })`; no assumption says so
- T-P6-423 — `"toString" in v` of what `Object.groupBy` makes was proven `true`, and Node answers `false`
- T-P6-425 — `(s as string | null) === null` of a `string | undefined` was proven `true`, and Node answers `false`
- T-P6-427 — Tests that compare Lean with Node print two different values as one word: null and undefined both `none`, NaN as a fraction, a throw as a model failure
- T-P6-503 — 11 tests that compare Lean with Node still have a printer that can hide a difference, and 99 one of their own that hides none
- T-P6-518 — Each test row that expects a failure of the model names which one
- T-P6-465 — A proof library can make `verify` report `Prf.fermat : False` as PROVEN: its syntax is active while Lean reads our own program, and replaces the lines we believe
- T-P6-430 — A thrown `Record<string, V>` is a `Map` in Lean: `throw { a: 1 }` and `throw new Map([["a", 1]])` are proved to throw the same value
- T-P6-441 — The report of `read = () => K.x` does not cover a client that calls `w(K)`: the assumption speaks of code outside the program only, and the printed row of `read` does not name it
- T-P6-449 — A constant is written by a member taken with a destructuring assignment, and the read stays proven: `({ assign: p } = Object); p(K, { x: 2 })`
- T-P6-457 — `Object`, `Reflect` and the global object are harmless only in a form the scan knows in full; `const { keys } = Object` is accepted again
- T-P6-455 — A method is replaced through a key the code computes, and the read stays proven: `h[k][c].make = () => 2` with `k` = "__proto__" and `c` = "constructor" at run time
- T-P6-461 — Two keys nobody knows lead to Function, and a read stays proven: `h[c][c](code)()` with `c` = "constructor" at run time
- T-P6-466 — A static method that a client replaces stays proven, and no entry says that it is assumed not to be: `m.C.make = () => 2`
- T-P6-467 — An object that the program hands to a package, or to something under `declare`, is handed to code nobody knows: the package may hold a function of the program and run it on the object
- T-P6-451 — A record field named `l` is taken for the left operand of `??`: `{ ...x, l: null }` at `l?: string` is proven `undefined`, and Node has `null`
- T-P6-442 — Two types that differ only in `Record<string, V>` against `Map<string, V>` give one instance of a generic, and `has(un(m()))` is proved true where Node gives false
- T-P6-468 — One write under a key nobody knows refuses a class that the write cannot change: `d[k]!.n = 0` refuses the reads of `Money.zero`
- T-P6-533 — A program changes a class that Node provides without an import (`TextDecoder.prototype.decode`, `href` of `URL.prototype`), Node then loads other code, and the reader is extracted (after T-P6-490)
- T-P6-560 — a cast, a type predicate or an `any` hands a kept constant to code that writes it (false on main; before everything else)
- T-P6-618 — A failed answer of the checker ends the judgement of module state nowhere, and the test asks at every place
- T-P6-539 — `require("./a.ts").S.v = 2` writes the state of another file and nobody sees it (after T-P6-522)
- T-P6-545 — A source that comes in through a project reference is checked by nobody: `const n: number = "x" as string` in it is extracted (after T-P6-542)
- T-P6-548 — One file reached by two paths (a symlink, a linked folder) is two files for the checker and one for Node, so a write through the other path is missed (after T-P6-545)
- T-P6-563 — What a script file (no import, no export) declares is global for the checker and local for Node, so another file reads a value that is not there (after T-P6-546)
- T-P6-546 — An import that TypeScript and Node resolve to different files gives a result about a file that does not run: `types` in `imports`, `customConditions`, `moduleSuffixes`, `paths` (after T-P6-545)
- T-P6-592 — A type predicate that is wrong is named by no assumption of the report (critical path)
- T-P6-609 — A value read through the exports object of a CommonJS file is refused, or its claim says so, when code can write that object (critical path)
- T-P6-626 — The DRT report names the files that Node runs as ES modules though the project says CommonJS (critical path)
- T-P6-627 — The comparison runs a file in the module form that the project states
- T-P6-605 — An answer that the checker does not give is never read as harmless, and the order of the questions changes no result
- T-P6-596 — A type predicate whose body proves it by `typeof` and a literal, or by `Array.isArray`, is no assumption (after T-P6-592)
- T-P6-615 — `verify` believes a compiled file of TsLean that another source gave, and proves what is false (critical path)
- T-P6-636 — `drt` and `analyze` believe the program `tsl-oracle` that lies in the build folder, and `check-lean-axioms` the compiled files, whoever made them (critical path; after T-P6-635)
- T-P6-669 — Signatures of a default function without a name and an implementation with one are one overload set

Found on the way (one line each: the program, what happens, what should happen):
- `export const T: readonly [number, number] = [1, 1]` has an entry `a:unwritten.T.1` it does not need (T-P6-302): the TSIR records `readonly: false` for every tuple (EL-COMP-005), so each counts as one that can be written. Not false, one assumption too many.
- `(xs, d: 1 | 2) => d === 1 ? xs.flat(d) : 0`, and `switch (d) { case 1: … xs.flat(d) }`, are refused (T-P6-407, TSL-E214: the program does not fix the depth). The program tests the value, so it is known in that branch. `knownValues` (`front/src/lower/expr/constant-value.ts`) should read a test by `===` against a written value where the name is not written between the test and the use, with 0 and -0 as two answers of `=== 0`. Nothing false; none of the 630 programs of the repository does it.
- `(o: { s: string } | undefined, n: number) => o?.s.repeat(n).length` at `n = -1` (T-P6-427): Node throws a RangeError, and the test's stand-in for the external `repeat` fails the model, so seven rows of three tests do not show that Lean throws. The stand-in should throw; it needs an error value. The seven are a closed list in `value-printer-guard.test.ts`.
- `export class Money { readonly v: number; constructor(v: number) { this.v = v } static zero(): number { return 0 } }`, `export const start = (): number => Money.zero()`, `export const show = (f: (m: Money) => void): void => { console.log("show"); f(new Money(1)) }`, `export const clear = (d: Record<string, { n: number }>, k: string): void => { d[k]!.n = 0 }` (T-P6-455): `start` is refused (TSL-E217, `Money.zero` TSL-E244), and equals Node. `show` and `clear` are not extracted, `show` hands an instance on, and `k` could be "constructor". The same with a key of `Object.keys(d)` or the index of a `forEach`; `d.forEach((x) => { x.n = 0 })` loses nothing. The rule should ask what the write can reach, not believe the key. No real project of the repository and nothing in qadi loses a declaration by it; Filed as T-P6-468.
- `isK1(x) ? { ...a, ...x } : a` with `x is { k: 1 }` of `x: { n?: number; k: number }` is refused (T-P6-401), since the spread takes the keys from the narrowed type. The model holds `x` as the record it is declared at, so the spread could take them from there: the program would be translated rightly. The type TypeScript gives the result says nothing of the `n` of `x`, so a field of another type needs a check.

## O2 — Smaller parts

**Done when:** The three big files are split, and there are no import cycles: a test holds the layers. No change of behaviour. (Layers as packages were measured and dropped: T-P6-373.)

Cases:
- T-P6-360 — Split `translate/src/expr.ts` (4,350 lines) into one module per kind of expression, without changing one byte of output
- T-P6-361 — Split `front/src/lower/expr.ts` (5,334 lines) into one module per kind of expression, without changing one byte of output
- T-P6-362 — Split `translate/src/model-run.ts` (2,724 lines, class `Run` 1,123) into modules, without changing one result
- T-P6-371 — Break the import cycle of 19 files in the front end, and keep it broken
- T-P6-372 — Break the import cycle of 7 files in the translator, and keep it broken
- T-P6-373 — Turn the layers of the front end and the translator into packages

Found on the way (one line each: the program, what happens, what should happen):
- `tests/import-layers-translate.test.ts` did not see a dynamic import with a comment inside its brackets when the reviewer of T-P6-372 planted it in `names.ts`; the same line in `loops.ts` was seen. Read imports from the syntax tree, for the front end too (T-P6-371).
- `packages/front/src/lower/module.ts` is the largest file (2,551 lines, 21 tasks since 2026-12-14). Split it by the kind of declaration, after the open slice of O5: fewer conflicts, not faster tests.
- The proof of `unitsOfUtf8_encodeChar` (`lean/TsLean/String.lean`) takes the kernel 1.1 to 1.25 s in each replay of `TsLean`; one that rewrites with `Nat.div_add_mod'` in place of `omega` takes 0.6 to 0.85 s. To do with the next change of that file, because all that imports it is built again (T-P6-424).

## O3 — Fast checks

**Done when:** The table "Target: ten times" of D-33 is met, with no test removed or weakened.

Cases:
- T-P6-591 — the open security notices of our dependencies, closed in one change
- T-P6-589 — a forced run that is red or broken off leaves the old green record: it goes before the run and comes back at a green end only
- T-P6-516 — The check is green on the runner: Lake starts without GNU's `timeout`, and rows that hold only for the Node of this machine are repaired
- T-P6-499 — Tests run into their time limit while they wait for the Lean build of another check: a build with nothing to build waits for nobody, and one that waits says for whom
- T-P6-292 — A worker that V8 cannot stop keeps the process of the DRT gate alive for ever
- T-P6-364 — Move translator tests onto recorded TSIR, batch 1 of 6
- T-P6-365 — Move translator tests onto recorded TSIR, batch 2 of 6
- T-P6-366 — Move translator tests onto recorded TSIR, batch 3 of 6
- T-P6-367 — Move translator tests onto recorded TSIR, batch 4 of 6
- T-P6-368 — Move translator tests onto recorded TSIR, batch 5 of 6
- T-P6-369 — Move translator tests onto recorded TSIR, batch 6 of 6
- T-P6-397 — Move translator tests onto recorded TSIR, the files other tasks held
- T-P6-370 — CLI and DRT tests that only need TSIR read the recording
- T-P6-374 — Know which test files a change can affect: results per test file, in shadow mode
- T-P6-375 — Use the results per test file in the pre-merge gate and in the check of main
- T-P6-377 — Trial of Turborepo with a stop rule
- T-P6-569 — One calculation of the keys of the DRT mutation results reads the goldens once, not 35 times
- T-P6-577 — A row about the reuse has the reuse in the daily check too
- T-P6-579 — The gate runs the tests of the reuse once more without it
- T-P6-590 — The reader of imports misses no import that TypeScript sees (critical path)
- T-P6-600 — An interrupted run answers when all that it was told to end has ended, not only its first process (critical path)
- T-P6-601 — On GitHub a push that changes only task files runs the plan checks, not the whole check
- T-P6-602 — The TypeScript process is closed with SIGKILL, not SIGTERM, so it no longer writes "context canceled" now and then
- T-P6-611 — The job on GitHub that decides which checks run no longer looks for pnpm, so a push of task files runs the plan checks
- T-P6-620 — A landing pays its gate once: more than half of the gates' processor time repeats a check that the same agent had run within six hours
- T-P6-621 — Who asks for one row of a test file waits for the preparation of that row only
- T-P6-617 — The list of the TypeScript canary names each module that we import and the candidate does not have
- T-P6-606 — The tests in tests/ and features/ are type-checked, and the files still open can only get fewer
- T-P6-629 — 49 of the 61 test files with type errors have none, and the three known failures are gone
- T-P6-630 — The last twelve test files have no type error, and the list is empty
- T-P6-608 — A test that compares nothing fails, and the rows that compared nothing are repaired
- T-P6-378 — Measure the development speed again, and decide the number of agents
- T-P6-379 — The callers of the unsound programs leave no state in a module, so false-theorems and unsound-programs pass in one worker
- T-P6-383 — The panic sweeps open the same program about 1,300 times: open each fixture once per worker, and trace it once
- T-P6-385 — The pre-merge gate names the freshness test of the recorded TSIR
- T-P6-387 — The content hash of a program with `paths` depends on where the checkout is
- T-P6-389 — Start the TypeScript checker with a setting that spends less processor time on memory cleaning
- T-P6-390 — One shared tool that compares the output of every program before and after a change
- T-P6-391 — A helper program never outlives the test or command that started it
- T-P6-392 — One shared runner for hand-made mutants that keeps the test process warm
- T-P6-393 — Tests that open the same program many times keep one checker open
- T-P6-403 — A Lean program that was built from the same text is not built again: trial on ten test files, with a stop rule
- T-P6-405 — The start of a worker of the TypeScript runner costs what a thread costs
- T-P6-404 — 36 test files can have no key and always run: give each its own processes, folders, clock and repository
- T-P6-409 — the check `script-tests` of the gate costs 750 processor seconds for 7 changed lines: cut what its files repeat, and use the records
- T-P6-414 — one command takes and releases the lock over `main`; the shell that every agent wrote left one behind
- T-P6-415 — a change of the watchdog of the Lean helpers makes 356 test files run again: only who keeps a helper loads it
- T-P6-416 — the tests of our own tools declare what they need, and the run that gives a key proves it
- T-P6-417 — a reason against a key counts only for the inputs it was found with
- T-P6-418 — a runner file per scenario of verify, and the gherkin files beside the others
- T-P6-419 — the kernel audit costs what it audits
- T-P6-424 — every audit replays `TsLean` through the kernel again; the audited library is taken over (not started)
- T-P6-420 — where the tracer spends its time, measured only
- T-P6-422 — a run never meets an oracle that is being linked
- T-P6-431 — the recordings of the front end are checked in shares, one file each
- T-P6-433 — the idle processor and the memory decide how many suites run, not a fixed count
- T-P6-444 — a run has a memory limit of its own and dies alone
- T-P6-447 — a landing takes the processor from work that can wait
- T-P6-477 — a small program of a test does not pay for the check of the library, nor for a checker of its own
- T-P6-481 — opening a project does not fetch the syntax trees of the library, which nobody reads
- T-P6-482 — a full temporary folder is named before a check starts, and never looks like a red test
- T-P6-483 — a command that hangs in a test ends red: each blocking call has a limit, and a guard refuses a bare one
- T-P6-486 — the calls of 27 test files that no open branch changes have a limit too
- T-P6-506 — the word that each command of a test gets is in no key of a recorded result
- T-P6-508 — a program that a test starts is seen by the checks that look for it, whatever function starts it (main is red)
- T-P6-507 — the 35 calls of fifteen listed test files that no open branch changes have a limit too
- T-P6-495 — the 64 calls that are left, in 25 files, have a limit too, and the list of the guard is empty
- T-P6-493 — a check runs only what has changed: an unchanged commit in less than 60 s
- T-P6-519 — a small change of the front end costs far fewer processor seconds, and an unchanged commit less than 60 s (after T-P6-493)
- T-P6-540 — The wait for a stopped thread counts the processor time of that thread, not of the whole process
- T-P6-534 — A row that ran into its time limit makes no later row of a-defect-is-loud false
- T-P6-532 — What a child process said is read whole before it is judged, and one test file checks the repository once
- T-P6-551 — The author of a changed script runs the tests that import it, before the review
- T-P6-525 — Two DRT rows about waiting processes are right on a loaded machine too
- T-P6-520 — after a change of the front end only the extractions run again, and a test whose results are the same keeps its record (after the first step of T-P6-519)
- T-P6-619 — the order of a union's variants does not depend on the order in which the checker is asked (after T-P6-605)
- T-P6-634 — each check writes down what its test files took, so the evidence for T-P6-580 has a denominator
- T-P6-580 — the skipping of such a test, after 50 changes without a miss, 20 planted mistakes and a saving of at least 5 %
- T-P6-583 — a file that is red only when its tests share no work is no wrong record; the check is red, the reuse stays on
- T-P6-587 — A test file starts only when its known memory fits beside those that run, so the large ones never meet
- T-P6-598 — A value that is some hundred levels deep is compared like any other: no walk over a value uses the stack, and no run waits for a lost answer or ends in a stack overflow
- T-P6-604 — A throw that a module leaves behind in a worker is one fault on every Node we allow, also on a build without the start-up snapshot, which reports it twice
- T-P6-607 — A theorem about a function that the comparison with Node refutes says so, and verify fails; a function that was not judged is not compared
- T-P6-581 — A test helper that replaces a member of a shared object takes it back whole
- T-P6-586 — Two test files leave a variable and a property to the next files of their worker
- T-P6-478 — the facts that only the front end reads have a module of their own (after the trains of 2026-12-28)
- T-P6-479 — one cache of translated modules for one gate (after T-P6-477)
- T-P6-510 — a process that starts while a run is being ended does not get away (after T-P6-479)
- T-P6-524 — the daily check judges each record by the runs of its own file, so a real red elsewhere does not switch the reuse off
- Not a task yet: `MAX_RERUN_FILES` = 6 in `scripts/lib/load-flakes.mjs`. The check of c7b8a4ebf had 8 red files at a load of 75 to 95, so none was judged. The number bounds the time only, since a check is excused only when every failure is a flake. Better than another number, or one that follows the load: a bound on the time of the runs alone, and a verdict on each file that was judged within it
- T-P6-480 — a changed golden or other data file asks for the checks that read it, not for all of them
- T-P6-443 — one gate judges several approved branches together and lands them
- T-P6-509 — The joint gate says in seconds which branch cannot land, and makes no file twice for one tree
- T-P6-471 — branches that stand on each other land together; the gate does not run for a part of them
- T-P6-439 — the rows of the fixtures that deviate from their origin have a file of their own
- T-P6-437 — the gate rebases over new code of main by itself, judges again and merges
- T-P6-436 — the tracer does not look again at a call it has recorded
- T-P6-452 — a process that a test leaves behind is ended and named
- T-P6-453 — independent changes of `spec/` and new fixtures do not conflict
- T-P6-460 — a refusal of the landing says why: the lock of a killed owner, and the lines of an earlier landing
- T-P6-645 — A test that only reads source or test files runs at the start of the gate, and a guard keeps the list whole (critical path)
- T-P6-789 — A gate can be told to take whole suites: the cli and drt suites of a wide task no longer wait behind the gate

Found on the way (one line each: the program, what happens, what should happen):
- `node scripts/record-tsir.mjs <test file>` left a recording at the old TSIR version in place (`record-narrowing-once`, tsir/0.18 after the rebase over tsir/0.19); only `--check` reported it, and it was made again after the file had been deleted by hand. It should record again what `--check` calls stale.
- The gate before a merge is a page of prose (PROTOCOL §9.2 rule 3) that each reviewer turns into commands by hand. Three red checks of main in the night of 2026-12-27 were rules nobody had listed, and T-P6-360 was merged after `main` had moved, before the reruns §9 asks for. It should be one command: it reads the diff, picks the checks, runs the independent ones side by side, records the tree it judged, and the merge refuses when `main` has gained anything but plan commits since. T-P6-375 decides which tests; this decides which checks.
- DECIDED, NOT TO DO: `experimental.fsModuleCache` of vitest 5.0.1 kept between runs. It saves about 1 to 3 processor seconds per small run, but it can answer from an older text (shown by obj-O3-rev-392, log of T-P6-392): a file edited while a run reads it and then put back stays wrong as long as the cache lives (3 of 20 caches in the trial), and a change of tsconfig, of `imports`/`exports` in a package.json, or a new file that wins an import is not seen. A cache that lives for one call, as in T-P6-392, is fine.
- After the merge of T-P6-375: `runAlone` could set `GIT_CEILING_DIRECTORIES` to the folder of temporary files, so that git run in a scratch folder never finds the repository above it; and `run-check.mjs` could leave the free space of the disk unread with `TSL_MIN_FREE_GB=0`. Six test files that start a whole check (heavy-queue, load-flakes, run-check, run-check-known-failures, pipe-12, suite-record; 200 s) read the load, the disk and the start time of a process (`ps -o lstart` reads `/proc/stat`), so they have no key.
- 36 test files can have no key and always run: 16.5 % of the test time (records of T-P6-375 at 9a0308ee4). The most is lost by "lists the processes of the machine" (791 s) and "reads how busy the machine is" (193 s); the longest are `analyze-lean-replay` (246 s), `analyze` (187 s) and `tsrunner` (154 s). Give the tests that do not need it no view of the other processes.
- DECIDED, NOT TO DO: take the JavaScript of a module, not its text, as what a test loaded. Over eleven landings (2026-12-28) 1 of about 50 changed modules of `src` differed only in comments, types or layout, and no test file less would have run.
- DECIDED, NOT TO DO: narrower imports in place of the index of `tsir/src/builtins`: about 2 % of the test time over ten landings, computed. And the longest file first by its longest recorded time: `translate` 48.0 to 45.9 minutes, but `cli` 25.6 to 26.3 (simulated, four at a time).
- Found in use of `gate.mjs` and `gate-together.mjs` (a1633c41cdf09db76, 2026-12-28): the guards, the source readers and the static steps should run first and stop the gate when one is red, before the long suites start: two red rows were seen only after an hour (64 min, 344 min of processor time). And `--merge` on a tree that was never judged lists every check above its one useful line, "run the gate without --merge first".
- DECIDED, NOT TO DO: choose tests by the FUNCTIONS they ran (V8 coverage). Measured on 58 test files drawn by time and 302 landings that change `src`: by files read a landing asks for 68 % of the test time (95 % range 63 to 74), by functions 65 % (59 to 70), in the most generous form 62 % (57 to 67). A landing changes about 17 functions, and a test that runs the pipeline runs half of the front end's. A run with coverage is 19 % slower, and there are ten traps. Method and traps: `/home/yopu/.local/state/tslean-drafts/split-373/functions.md` on the owner's machine.
- DECIDED, NOT TO DO (coordinator, 2027-01-02): the same by ROW, for the files with many rows. Replayed over three days of gates, in % of each file's own seconds, strict (only bodies of functions changed) / loose (added functions and imports count as harmless): lower-panic-fixtures 4.1 / 5.4, kept-library 0.0 / 2.5, verdict 6.1 / 7.4, panic-survivors 4.8 / 11.3, import-cycles 1.3 / 6.3; all five, 185,989 s, 3.3 / 6.2, and by file 3.3 / 4.9. Recording costs 36 % more processor time in each run that is not spared (14 to 80 % by file, one run each). In most runs something changed outside the bodies, or a changed file is no code. So the time has to become cheaper or be needed less often.
- With the next change of `scripts/lib/test-record.mjs` that has to be made anyway, and not before, since its text is in every key and a change voids every record once: the answer of `git ls-files` in the key in place of the reason "asks git about this repository". Files with that reason alone are 405 of 28,653 s (1.4 %) in the gate of e3205ff09. It does not help where a test asks for `rev-parse HEAD` or `log`, whose answer changes with each commit.
- DECIDED, NOT TO DO: keep the oracle programs that tests build, keyed by their Lean text (T-P6-403, part B). Measured on ten test files and 302 landings that change `src`: it saves 43 % of their Lean time (mean landing 35 %, median 11 %; the rule asked for half) and 16 % of their whole time. Most of their time is not Lean. Trial: local branch `tsl/T-P6-403-trial`; numbers in the log of T-P6-403.
- `scripts/drt-mutation.mjs` writes its report only at the end, so a run that is stopped or killed loses everything (61 of 156 mutants in the night of 2026-12-27). It should record each finished mutant under its key at once, so that the next run goes on from there and a long run can step aside for a landing. An interrupted mutant must never count as finished, and the report must still say which mutants it is complete for.
- Two runs of the same suite on the same tree can run side by side in the queue of `scripts/heavy.mjs`: both look for a record before either has one (two of `packages/drt` at 29bdd253a in the night of 2026-12-27). The second should wait for the first and take its record.
- `childFields` of `packages/tsir/src/flows.ts` filters the table of roles for each node of a walk. Read once from the table it saves about 10 % of an extraction (T-P6-410, one measurement). It was left out: a test of `flows.test.ts` changes the table while it runs, and must stay red for a field without a shape.
- Branches that only add lines to the same long list conflict when `scripts/gate-together.mjs` (T-P6-443) puts them on top of each other. Of 198 neighbouring landings, `fixtures/README.md` conflicts in 34, `spec/README.md` in 19 and `vitest.config.ts` in 4; each sends the later branch back. For a named list of files whose lines are independent, two pure insertions at one place could both be kept, in the order of the branches; a change or a removal stays a conflict.
- A branch that was rebased by hand over a conflict is judged as a new one, because nothing a machine can read says which head the reviewer approved. The review entry should name that head, so that the gate asks a person only about the lines that differ.
- `harnessFiles` in `packages/translate/test/support/lean-probe-cache.ts` takes the first quoted string after any `export` for an import when it begins with a dot, also some lines later: `export const BUILT = ".lake/build/lib/lean"` in `packages/cli/src/lean/lakefile.ts` made it read a folder that is not there, and every probe of Lean failed. It should read only the string of a `from` or of a bare import. T-P6-472 moved the constant instead, since a change of that file makes every kept probe run again (obj-O1).
- `scripts/hand-mutants.mjs` with a `name` that no test has any more (a `describe` was renamed) says only "the tests are not green without a mutant: no test ran", after the runs of the other test files of the list. It was taken for a passing failure of a busy machine twice (obj-O5, T-P6-490). It should name the test files and the `name`, and, when tests were collected and all left out, say that no test has this name. No verdict of a mutant is wrong by this: without a test that ran it gives neither KILLED nor SURVIVED.

## O4 — Values of type unknown

**Done when:** A value typed `unknown` can be read, stored, passed and returned wherever TypeScript allows it.

Cases:
- T-P6-213 — A property read of a `Record<string, unknown>` (`d[k]`, `d.q`) is refused TSL-E101
- T-P6-218 — A list or object literal that holds an `unknown` value is refused at a place typed `unknown` or `unknown[]`
- T-P6-219 — `x ?? y`, `b && x` and `xs[0]!` over an `unknown` value are refused at a place typed `unknown`
- T-P6-221 — A value typed by the checker from a tested `unknown` value (`const o = { v: x }`, `const y = x`, a callback's result) is refused at an `unknown` place
- T-P6-238 — `slice`, `at`, `find`, `concat`, `reduce` and the callbacks with an index are refused over a list of `unknown` values
- T-P6-239 — The translator re-types reads of an `unknown` element that the front end now types itself
- T-P6-241 — A call of an external whose result type no argument fixes (`Object.values(o)`, `Object.entries(o)`) is emitted, and Lean rejects the module
- T-P6-248 — `Array.isArray` on a read that may give a field declared `unknown` or another one leaves a union of lists, and is refused
- T-P6-250 — A port with an operation that takes an `unknown` refuses every function that requires the port (TSL-E101)
- T-P6-260 — A function with no result annotation that returns a tested `unknown` value, and a generic function called with one, are refused
- T-P6-264 — A value made of a place whose claimed type has no shape (`const c = e` after `x is string & { … }`, `e ?? d`, `{ ...o, f: o.f }`, `xs.filter(q)`) is refused TSL-E108
- T-P6-268 — A `let` declared `unknown` cannot be assigned an `unknown` value (`y = x`): refused TSL-E101
- T-P6-275 — A value of a union of kinds (`string | number`) is refused TSL-E512 at a place typed `unknown`
- T-P6-278 — An instance of a generic interface that holds an `unknown` (`Box<unknown>`, a port `Repo<unknown>`) is refused TSL-E101
- T-P6-284 — A constant whose computation narrows an object literal to `Record<string, unknown>` is refused TSL-E502
- T-P6-286 — `v?.k` and `v?.[k]` of an `unknown` value that a test leaves an object or a nil is a model failure where Node reads `undefined`
- T-P6-307 — A record, a tuple and a union of tagged records are refused TSL-E512 at a place typed `unknown`
- T-P6-412 — A function that takes or returns an `unknown` value is never compared with Node: the value has no form on the wire

Found on the way (one line each: the program, what happens, what should happen):

## O5 — Unions, records and literals

**Done when:** One TypeScript type has one Lean type, however a union, a record or a literal is written.

Cases:
- T-P6-233 — An alias of a `Record` keyed by literals or a string enum is refused TSL-E113, while every use of the alias is extracted
- T-P6-249 — A spread argument of a port operation with a rest parameter (`port.op(...xs)`) is refused TSL-E214
- T-P6-257 — `t[k] instanceof Date` with a union key, beside a field of primitives, leaves `Date | (string & Date)`, and is refused
- T-P6-265 — An optional field typed by a type parameter (`interface Box<T> { readonly f?: T }`) and `NonNullable<T>` refuse the generic function that uses them (TSL-E108)
- T-P6-267 — The tag of an `Option` or a `Result` of `effect` compared with a literal (`o._tag === "Some"`) is emitted as a field the Lean type does not have
- T-P6-269 — With `noUncheckedIndexedAccess` off, an element inside a literal or a conditional at a place typed `T | undefined` is refused TSL-E246
- T-P6-272 — The alias of a union that names a member twice (`type W = U1 | U2`, both with `Y`) is refused TSL-E103, while every use of the alias is extracted
- T-P6-279 — A member of a union that no alias of the module declares (written in place, or imported) has one record before the union is first read and another after: Lean rejects the module
- T-P6-280 — A union with a member that is an intersection of object types (`type A = { k: "a" } & { n: number }`) is refused TSL-E103
- T-P6-283 — A field that nested object literals give twice (`{ ...{ ...o, b: x }, b: y }`) is emitted twice in one structure update, and the module fails in Lean
- T-P6-285 — An object literal with a spread or a conditional spread is refused at a string-keyed plain object and at an `unknown` place
- T-P6-287 — An object literal that spreads one of two literals (`{ a: 1, ...(x ? { b: x } : { b: false }) }`) crashes the translator
- T-P6-289 — A branded string as a member of a union (`"none" | UserId`, `number | UserId`) is refused TSL-E103
- T-P6-296 — A field write on a `let` of a tagged union is emitted, and Lean rejects the project
- T-P6-299 — A local builder that is frozen or sealed as it is returned is refused: `return Object.freeze(out)`
- T-P6-304 — The translator throws a `TypeError` on `xs.find(isA)?._tag === "A"` where the predicate `isA` claims a `_tag` the record does not have
- T-P6-305 — Two unions with different tag fields whose variants are otherwise equal end the extraction: `record slot k not found`
- T-P6-306 — `[]` at a place typed `string | string[]` is typed as the union: Lean rejects the module, or it is refused TSL-E512 in an arm
- T-P6-333 — An invariant test: one TypeScript type has one Lean type in the whole project (D8)
- T-P6-334 — A literal with an empty list as the right side of `&&`, or returned by a callback without a result type, is refused TSL-E116
- T-P6-338 — A record made with a union of literals as its tag (`{ _tag: k, v: 1 }` with `k: "A" | "B"`) is refused TSL-E512 at the union it is a value of
- T-P6-341 — The spread of a variant into a wider record (`const w: W = { ...a, w: 1 }`) is Lean that does not compile, and with a second spread the translator throws
- T-P6-344 — A list built by a callback of the library is known by its type alone: `bs.map((b) => ({ a: 0, ...(b !== undefined ? { b } : {}) }))` is refused at records with no tag
- T-P6-346 — A literal whose tag a conditional spread decides after a property that may fail (`{ n: f(m), ...(x ? { k: "a" } : { k: "b" }) }`) is refused TSL-E214
- T-P6-347 — A field that both sides of a conditional spread give does not count as set after an earlier spread (`{ ...o, ...(x ? { ok: x } : { ok: false }) }`, TSL-E305)
- T-P6-349 — An unnamed union whose variants are some of a named union's is the named one in its module and its own type in another: Lean rejects the caller
- T-P6-386 — A literal with an empty list as the argument of `push`, `unshift` or `Map.set` is refused TSL-E305
- T-P6-396 — `new Map<K, V>(entries)` and `new Map<K, V>(m)` whose values are records of another declaration than `V` are refused TSL-E205
- T-P6-398 — The union a value goes to decides its tag: a member with the tags of two unions is refused TSL-E500, and a union told apart by another property TSL-E512
- T-P6-413 — A recursive type of another module is refused TSL-E118: a use of it is unrolled to the depth bound instead of being a reference to its declaration
- T-P6-426 — The operand of a spread in a list or in the arguments of a call has no place: a literal with an empty list there is refused TSL-E116, and the entries of a spread map TSL-E512
- T-P6-438 — An intersection that narrows a field of a record is refused TSL-E108: `Trace & { readonly allowed: true }`
- T-P6-445 — Modules whose recursive types name each other are refused TSL-E118: their types are collected together (dropped 2026-12-28: no declaration of six real programs needs it)
- T-P6-458 — A recursive type that two modules declare alike is two Lean types: which calls are refused TSL-E512 depends on the order of the imports
- T-P6-462 — An object literal whose conditional spread decides which member of a union it is stops the translator, and with it the whole program
- T-P6-464 — A defect of the translator in one declaration ends the run for the whole program
- T-P6-492 — With three records in an intersection the order decides whether a function is accepted: `P & Q & R` is TSL-E108, `R & Q & P` is accepted
- T-P6-406 — `Object.freeze` of a literal that holds a list, a `Map` or a `Date` is refused TSL-E305

Found on the way (one line each: the program, what happens, what should happen):

- `type Fork = { kind: "fork"; l: Leaf | Fork; r: Leaf | Fork }` with no alias of `Leaf | Fork` is refused TSL-E118, a union that leads back to itself with no name. It should have a declaration, as with `type Tree = Leaf | Fork`.
- A contained panic while an alias of a union is read makes the front end give the union the name of another alias, without a refusal: `unionAliases` of `front/src/types/map-type.ts` skips an alias that was set aside. The sweep passes only because an earlier target takes these lines: `PANIC_FIXTURES=panic-survivors npx vitest run packages/front/test/lower-panic-classes.test.ts -t "unionParts|typeAt"` fails on `bothGone`, whose type is then `BothNil` and not `Both` (main of 2026-12-27, found by T-P6-383).
- A file whose path has a `#` (`src/a#b.ts`) stops the extraction of the whole project with a schema error: `#` separates the path and the name of an id. It should be written another way in the id, or the file refused with its path.
- `Object.freeze({ us: texts.map(…), one: { a: n } })` at a declared record type is refused (TSL-E305); the same record without the freeze is accepted. The overload of `freeze` for a literal has `object` in the constraint of its type parameter, which is read as a record with no fields, and a list is refused there: T-P6-406.
- `const v: { readonly f: (x: number) => number | null } & { readonly f: (x: number) => number }; const f = v.f`: the read is refused `TSL-E230` (a member with a call signature), since its type is an intersection of two functions; the field itself is modelled at the narrower one (T-P6-438). The read should have that type too. Workaround: read it through `{ readonly f: (x: number) => number }`.
- `interface Neg { k: "neg"; of: Neg | null; l: Lit }` in `base.ts`, no union beside it, and `type E = Lit | Neg` in `m.ts`: `(e: E) => (e.k === "lit" ? 0 : e.l.n)` is refused TSL-E500 (`E` narrowed to `Neg`, an intersection with a record the union does not hold). The narrowed member is the interface of `base.ts`, whose record has the field `k`; the variant of `E` has not. It should be read as the variant.
- A record that a type predicate claims and that goes back to a place of the type it is stored at (`if (isA(l)) { const xs: readonly Loose[] = [l] }`, `const k: Loose = { ...l }`) is read as claimed first: a false claim ends in a model failure where Node goes on. It should be the stored record, as at the argument of a call.
- `const t: U = { ...u, ...(c1 ? { k: "c", x: 1 } : {}), … }` at a tagged union, where every conditional spread keeps the tag: each spread doubles the Lean text, 2.2 MB for 12 of them, and the same literal at a plain record has 11 KB (a868d9042a7000864, review of T-P6-462; older than that). The text should grow with the number of spreads.
- `[...(s ?? [])]`, `[...(s || [])]` and `[...(c ? s : [])]` where `s` is a `Set`, a `Map` or a text: refused TSL-E512 by the translator (T-P6-426 gives the empty list its type; it was TSL-E116). Each branch has to land at the list as the operand of a spread does. A conversion of a `Set` to a list is wrong outside a spread, where a cast would reach it.
- `a.ts` with `interface A { b: readonly B[] }` and `b.ts` with `interface B { a: readonly A[] }`: a use of `A` in a third module is refused TSL-E118, and a call from `a.ts` of a function of `b.ts` that takes an `A` was refused TSL-E512; it is translated on 4180aaa0a, where both records are one shape, and Lean gives the value of Node (2027-01-01). T-P6-445 is dropped (six real programs counted, none needs it); a real program whose first refusal is one of these two opens it again.
- The message of TSL-E118 for such types does not say what to do: put the types of the cycle in one module. T-P6-269 adds it.
- A value read after a type predicate of the program's own, `if (p(x)) … x`, where a variant of the predicate's type claims a constant of a wider property (`level: "info"` for `level: string`; `someVariants` in T-P6-576), is refused `TSL-E500`. The same with a cast is translated.
- Two test rows for T-P6-346, asked for by its reviewer, test only, with the next branch of O5 after it has landed. `taken.unshift` for `push` in `packages/translate/src/model-run/expr/spread-merge.ts` has no row: `const C1: V3 = { t: "a", n: [1, 2].map((w) => w + 1).length, ...(yes ? { t: "b" } : {}) }`, a module constant that gives the tag twice. Nor has `field.optional ? null : …` in `packages/tsir/src/union-merge.ts`: `const u: { readonly t?: "a" } = z ? { t: "a" } : {}; const v: V3 = { ...(k > 2 ? { t: "b" } : { t: "c" }), ...u, n: pos(k, "n") }`, refused TSL-E103 today (obj-O5).
- A small slice, tests only: `packages/front/test/changed-built-in-table.test.ts` ends with one `afterAll` that deletes the folder of every small project of its 340 tests. On f576d7fc8, in a full machine (2027-01-01, landing place 2), it took longer than its limit of 120 s, so the file was red although all 340 tests had passed (428 s; ten runs before took 104 to 136 s as a whole; green in the repeat). Nobody has measured the clean-up alone. Wanted by the coordinator: the cause, then one clean-up for each group or fewer folders, and no higher limit. T-P6-785 (O3) last changed how the file runs: one shared checker.

## O6 — Lean accepts what we accept

**Done when:** No accepted program is rejected by Lean. Ends with gate T-P6-332.

Cases:
- T-P6-804 — No assumption says that the installed `effect` behaves like the release that our rows were written for: a fork of it is extracted with the normal rows (critical-path, after T-P6-802 and T-P6-803)
- T-P6-805 — effect 4.1.2, which qadi uses, was never compared with our rows (critical-path, after T-P6-804)
- T-P6-806 — A schema constant is accepted without a code although one release of Effect refuses its limit or its text, or gives another text than its type says (critical-path, after T-P6-802)
- T-P6-256 — A list literal of some 1000 to 3000 elements is emitted and rejected by Lean (`maximum recursion depth`)
- T-P6-273 — A type of some 250 members, or a term nested to the limit of the source, is emitted and rejected by Lean
- T-P6-276 — A local named `rec` (`const rec = r.n`) is emitted `let rec := …`, which Lean reads as a recursive definition: Lean rejects the module
- T-P6-291 — A function converted to a type with more parameters is a lambda whose binders have no type, and Lean does not elaborate where no use names them
- T-P6-332 — Gate 1: one Lean type per type, no accepted program that Lean rejects, honest levels
- T-P6-350 — A constant that calls a recursive function through another constant (`const held = down; const n = held(3)`) is emitted, and Lean rejects the module
- T-P6-351 — A constant that holds a function which throws a declared type (`const held = strict`) is emitted at another error type, and Lean rejects the module
- T-P6-353 — A constant of an optional function type whose initialiser is an arrow (`const f: F | undefined = (n) => n + 1`) is emitted as a function, and Lean rejects every test or use of it as an optional value
- T-P6-354 — A compiled recursion keeps every call that may never end (Lean issue 16887): the oracle never answers for a run the model gives no value
- T-P6-358 — A recursive function that gives itself to another function of the program is emitted, and Lean rejects the module (`Could not prove … to be monotone`)
- T-P6-394 — `JSON.parse` in a `try` that carries a local is emitted, and Lean rejects the project
- T-P6-399 — A test that is not a boolean is emitted raw in a conditional spread (`...(x.o ? { b: x.o } : {})`), and Lean rejects the module
- T-P6-511 — A list that a constant hands to a library function (`hydrationDropReasons` of qadi) comes back, by a change of the program or by a statement about the function (after T-P6-467)
- T-P6-537 — A declaration for all files (`declare global { var x }`, a `global.d.ts` with a type of its own, the `routes.d.ts` that Next generates) makes every method of a package unknown, also where it fills in nothing (after T-P6-498)
- T-P6-642 — `xs.flat()` on a list whose elements are no lists (`number[]`) is emitted, and Lean rejects the module (after T-P6-394)
- T-P6-643 — `analyze` can run another function than the one it judges: `export { g as f }` beside an own `f` (critical-path, after T-P6-628)
- T-P6-644 — `drt` reports the `SyntaxError` that `JSON.parse` throws out of a function as a confirmed difference; only its message is not modelled, so the case is outside the model (after T-P6-610)
- T-P6-773 — A value in an instance of a generic function is emitted at the wrong Lean type wherever nobody named the place (after T-P6-767)
- T-P6-774 — A generic instance whose element or chained field is only `undefined` gives a wrong value, on main too
- T-P6-775 — An error of Lean with a name (`error(lean.invalidField): …`) loses its place when the output is read
- T-P6-803 — A type of the package `effect` that we do not model counts as known, so a type predicate in it is named by no assumption (critical-path, after T-P6-801)
- T-P6-807 — A brand of Effect is recognised by a file path: a folder of another name is not seen, and a release out of range is taken (critical-path, after T-P6-803)
- T-P6-811 — A getter that an intersection reaches is a plain field: two reads count as equal, and in Node they are not (critical-path, after T-P6-807)
- T-P6-813 — The variant of a class leaves its getter out, as the class alone does, so a union or an intersection with it is accepted where nobody reads the getter (after T-P6-811 and T-P6-812)

Found on the way (one line each: the program, what happens, what should happen):
- (T-P6-353 takes the named function, `five as F`; the function written under the cast stays open.) `const c = ((n: number) => n + 1) as F` (and `as F | undefined`, or `five as F | undefined`): the constant is refused, `TSL-E502`, and all that reads it; the same cast in a function is accepted, and so is `5 as number | undefined` in a constant. A cast that only widens should be accepted (seen in T-P6-353).
- `packages/cli/test/reliance-id-collision.test.ts` has 11 red rows when `TMPDIR` is outside the repository, on main at 446e774d0 too: its project has no `package.json`, so there Node takes its files for CommonJS, and each declaration gets one more entry. A fault of the test: `writeFileSync(join(dir, "package.json"), '{ "type": "module" }')` before the sources makes all 16 rows green in both places (tried). **Closed by T-P6-697** (4cd96b3be on its branch): green with `TMPDIR` in both places.

- A recursive function that is called in the callback or the generator of an Effect value (`const loop = (n: number): Effect.Effect<number> => n <= 0 ? Effect.succeed(0) : Effect.flatMap(Effect.succeed(n - 1), (x) => loop(x))`) made Lean reject the module; refused TSL-E500 since T-P6-358. It should be emitted: an Effect value is in no order that knows the function inside it.
- A recursive function given to an optional callback parameter (`f?: Step`), in a record (`{ step: f }`) or in a list is refused TSL-E500 since T-P6-358 (Lean rejected the module). A lemma for a callback in `some` and in the field of a record would accept the first two.
- A recursive function that gives itself a function which calls it (`sums(n - 1, (a) => sums(n - 2, (b) => k(a + b)))`, continuations) is refused TSL-E500 since T-P6-358 (Lean rejected the module): it is monotone only together with its own lemma.
- `Object.assign({ k: "a" }, x)` with a literal that has a constant (T-P6-279, on `main` before it too): the Lean text does not compile. It should be the spread `{ k: "a", ...x }`, or refused. **Checked 2026-12-31 (obj-O6):** main (fd4cf4ead) refuses it by name (`TSL-E305`), with `"a" as const` too.
- `function made(o: C): () => C { return () => o }`, `export function g(o: C): { readonly get: () => C } { return { get: made(o) } }`: Lean rejects the module (`Unit → JsResult ε C` against `Unit → JsResult TslValue C`). `g` is emitted for every error type `ε`, and the field of the record holds functions of the error type `TslValue` only. With the result bound to a local first (`const h = made(o); return { get: h }`) `g` is emitted at `TslValue` and Lean accepts it, so a call in a field should fix the error type as a local does. **Checked 2026-12-31 (obj-O6):** Lean accepts it on main (fd4cf4ead), also in a list and in a conditional. The values were not compared with Node.
- `Object.entries({ x: r }).length` with a record `r` gives Lean text that does not elaborate, on main too. Repaired by T-P6-241 (in review).
- A recursive function of some 100 statements with loops and `try` (2 of 800 random ones of T-P6-358) is emitted, and Lean stops the proof that it is monotone at `maxHeartbeats`, with its own `monotonicity` too; with 20 times the budget it is accepted. It should be accepted, or refused by its size. Measured 2026-12-27 on the text of T-P6-358, limit 200,000: of the 15 recursive declarations of the corpus the largest (`simplify`, 89 lines) takes 2,931, and the only one of the generality projects (`diffMonths` of tempo, 46 lines) 1,133.
- `function app<F extends (a: number) => number>(f: F): number { return f(1) }` at `F = () => number`: the call is emitted as `f` without the unit argument, and Lean rejects the module. It should be `f ()` (review of T-P6-303; the same on 154605e05). **Checked 2026-12-31 (obj-O6):** still so on fd4cf4ead. Repaired by T-P6-767, on main since 2e04a3348; its rows compare the call with Node.
- A constant whose initialiser names a function with a loop and does not run it: `const K = { k: 2 }`, `const count = (n: number): number => { let i = 0; while (i < n) i++; return i }`, `export const c = (K.k > 5 ? count(3) : 4) + 1` is refused (TSL-E502, "contains a while loop"); it is 5. Judge the loop at the call, as T-P6-350 does for recursion.
- A constant whose initialiser takes a function out of a record field: `const box: { readonly step: (n: number) => number } = { step: (n) => n + 1 }`, `const apply = (f: (n: number) => number, n: number): number => f(n)`, `export const c = apply(box.step, 3) + 1` is refused (TSL-E502, "its error type is fixed to TslValue"); it is 5. The initialiser should run at `TslValue` and be a value when the run completes.
- A function that meets a function-typed record field and a function which throws a declared type: `interface Bad { readonly code: number }`, `const strict = (n: number): number => { const bad: Bad = { code: n }; if (n < 0) throw bad; return n }`, `const box: { readonly step: (n: number) => number } = { step: (n) => n }`, `export function f(n: number): number { const g = box.step; return g(n) + strict(n) }`, and `export const mk = (): { readonly step: (n: number) => number } => ({ step: strict })`: Lean rejects the module ("Type mismatch", `JsResult Record_Bad` against `JsResult TslValue`). T-P6-351 refuses the constants of the class (TSL-E500); convert the thrown value to `TslValue` at the field, or refuse the functions too. **Checked 2026-12-31 (obj-O6):** Lean accepts both functions on main (fd4cf4ead). The values were not compared with Node.
- An interface imported by `import type` and thrown is taken for a second type: `import { strict } from "./a.ts"`, `import type { Bad } from "./a.ts"`, `export const both = (n: number): number => { const bad: Bad = { code: 9 }; if (n > 9) throw bad; return strict(n) }`, where `strict` throws a `Bad` of `a.ts`, is refused (TSL-E240, "a RecordCode value; a Bad value"). It throws one type, `Bad`.
- A package in `node_modules` that has no `package.json` of its own: `nearestPackage` (packages/front/src/origin.ts) goes on upwards and takes the name of the project around it (`pkg:ts-lean/…`), or, where there is none, counts the declaration as the project's own. So one program has two answers, by the folder it lies in (two rows of `module-state-doubt.test.ts` were red with TMPDIR in `/tmp`; the rows are repaired). It should stop at the folder of the package, as `declarationPackage` beside it does, and use the name it is installed under. No false result was seen (obj-O6).
- A project with `allowJs` and without `checkJs` is refused whole (`TSL-E007`, T-P6-04), also when it has no JavaScript file at all. Next writes `allowJs` into every new project, so none of them verifies as it stands: `examples/nextjs-newsroom` of qadi (300 declarations, no JavaScript file of its own) gives 0; with `allowJs` off main extracts 30 (T-P6-498, measured on a copy). It should be refused only when the program really reads a JavaScript file that nobody checks. T-P6-538 (obj-O6).
- `// @ts-ignore` over `x.length` with `x: string | undefined` gives Lean text that does not type check (seen at T-P6-573). It should be refused, or stop in the model at `undefined`. **Checked 2026-12-31 (obj-O6):** Lean still rejects it on main (fd4cf4ead). With T-P6-740, which is not landed, it is refused by name (`TSL-E214`).
- An optional parameter of a library function that is given `undefined`, in words or by a variable (`s.split(",", limit)` with `limit: number | undefined`), is an external and no modelled call: Lean accepts it, and nothing is known of its value. To take it as an absent argument would be new coverage. Counted 2026-12-31 in the sources of the five generality projects and of qadi (330 files, 1,709 library calls with arguments): 2 such calls, `new Set(options?.skip)` in `diff` of tempo and `includes(check.value, check.position)` in zod, both in declarations that are refused for another reason too. So no declaration stops for this alone; left as it is (obj-O6). The row for `split` stands in T-P6-741.
- **The hooks that remove a folder by `rmSync` under the clock** (step 3 of T-P6-875; about 350 in about 325 test files): they move to `removeAtEnd` in one mechanical commit, together with the next change for which all test files run again anyway, and not before. That is the forced change of `scripts/lib/test-record.mjs`, where the answers of git as keys wait too (see O3). With them comes a guard, so that no new one is written. **The rule:** no clock of vitest stands over work that blocks the process, because its timer cannot fire there: it finds no hang, and turns a good answer red when the machine is busy. A removal is judged by standing still (`removeAtEnd` in tests/support/removed-at-end.mjs, T-P6-872). A row or a hook that blocks is judged by the processor time that it used, or by standing still (`rowsThatBlock` in tests/support/blocking-rows.mjs, with blocking-rows-judge.mjs, blocking-rows-thread.mjs and blocking-rows-end.mjs beside it, T-P6-875). No number is raised. A row that awaits keeps its limit on the clock.

## O7 — No slow programs

**Done when:** The time of a translation grows with the size of the program, not with the number of paths through it.

Cases:
- T-P6-274 — An object literal with 14 conditional spreads takes the translator minutes: each doubles the term
- T-P6-335 — `restMarks` writes the marks of a declaration again on every path to it: the translation takes a time exponential in the depth of types that mention another twice
- T-P6-380 — A generic tagged union is mapped again on every path to it: the extraction takes a time exponential in the depth of generic unions that mention another twice
- T-P6-381 — `unifyAgainst` compares the same two types again for every member of a union: the inference of type arguments takes a time exponential in the depth of generic unions
- T-P6-382 — A tuple type that mentions another twice is written out at every place: the TSIR type of a chain of tuple aliases has a size exponential in its depth
- T-P6-388 — `claimsTag` compares a pair of records again on every path to it: the translation of recursive tagged unions does not end
- T-P6-400 — The narrowing of a record inside a claimed type is written out on every path to it: the Lean text has a size exponential in the depth of the type
- T-P6-410 — The cost of a program grows with the square or the cube of its length for chains of functions over an object and for many literals in one function, and a walk over calls overflows the stack
- T-P6-435 — Two programs that are not large end the run in a stack overflow: a constant whose value goes through 540 calls, and 1,000 function literals that each call the one before
- T-P6-448 — A type whose smallest value has a size exponential in its depth stops `drt` for lack of memory, and `verify` gives it to Lean, which needs more than 8 GB for it
- T-P6-450 — A tuple type that many paths lead through is a product in Lean, whose compiler writes it out: a chain of 18 levels takes seconds and one of 30 does not end
- T-P6-463 — `reify` does not read a name in the solver's model: a counterexample with two equal longer texts, or a record of eight levels, is lost and called an encoder bug
- T-P6-485 — what the questions cost that an extraction asks the checker again; a memo only where it is worth it and the answer is proved the same
- T-P6-536 — A function whose names take their values against the order of its statements costs the cube of its length: 800 assignments take 70 s

Found on the way (one line each: the program, what happens, what should happen):

- Over a chain `type K0 = readonly [K1, K1]`, … a few terms still have a step on every path, though the types are written once (T-P6-382): a conversion (`f(x: K0): H0 { return x }`, 10 levels 152 kB of Lean; the same for records, 203 kB), the check of an operand of an external call (`xs.join()`, `judgeType`), and the encoder of `JSON.stringify`; the last two do not end at 30 levels. Each should say the step of one pair of types once, as `elementNarrowing` does (`sharedParts`).
- A tuple or function type that holds a recursive record has no canonical shape, so the module writes it out at every mention, whatever its size (`readonly [Tree, Tree]` and so on). It should have a name in the module, after the group of the record (left by T-P6-382).
- The name of an external constant drops the punctuation of its id and has 8 digits of a digest of the signature alone, so two calls (`a-b#f` and `a_b#f`, or two signatures) can have one name. They were one constant without a word; after T-P6-382 the translation ends with an internal error. The name should tell the ids apart, which renames every constant.
- A chain over an instantiation with an argument that does not map and that no field reads (`interface P<T> { readonly n: number }`, `P<any>` or `P<symbol>` under 12 levels of `type N<T> = readonly [M<T>, M<T>]`) is still mapped once per path: 69 629 reads of a type (57 342 before T-P6-380), where `P<number>` takes 136 (36 867 before). It should be mapped once: the name of `P<any>` drops a refusal, and `mappedOnce` keeps no answer whose mapping met one, whatever caused it.
- `check-front-hygiene` keeps the test seams of `front/src/tsapi.ts` (`probeNativeReads`, `startCheckersWith`) out of the product by name, but a source outside the tests may import a helper of `packages/front/test/support` that uses one (`kept-checker.ts`, `lower-panic-sweep.ts`), and `scripts/**` is not read at all. Nothing does so today. A source that is no test should not import from a test directory (found by the review of T-P6-383).
- An object literal in which a conditional spread gives the tag of the record (`...(p ? { _tag: "A" as const } : { _tag: "A" as const, b: 1 })`) still has one literal for each way through all its conditionals: `emitSpreadMerge` checks the tag on each way (left by T-P6-274). The check of the tag should be of the value that the conditionals give, as for a slot. The tag is also a literal field by which some union is told apart (`recordTags`), in a record that is no variant itself.
- The parts and the facts of one large union are asked of the checker again at each use. A `switch` over a union of 800 members takes 4.7 s to extract, and 2.3 s when the adapter keeps the answer of `unionParts` and `indexInfos` (T-P6-410, one measurement each). It was left out: the panic sweep pins the number of each read. The answer should be kept, and the sweep should count the questions of the front end.

- The walks that are left, for one later slice: a chain of more than about 500 types between two families of types ends the run in a stack overflow (500 pass, 700 do not), in `ownership/exact.ts`, `callback-arguments.ts#landings`, `wider-record.ts#widerRecordFlow`, `external-reads.ts#sourcesOf` and `type-relations.ts#claimsTag` / `claimsRecordTag` (the last two found by the review of T-P6-435), and two walks are quadratic: `functionOf` in `own-parameters.ts` (1,000 aliases 27 s) and `functionUses` for literals that call the one before (1,000 take 5 s). A large generated schema can reach the overflow, and it ends the run for the whole program. Before the design: ask ae7abec53ee039d37 whether a throw in the translator can become the refusal of one declaration, so that front end and translator get the same net. **Measured again on 22b80ecc6 (2026-12-31, obj-O7):** a function from the top of one family to the other, over 3,600 types, with a converter each 50 levels so that TypeScript accepts it, is extracted in 13 s of processor time and translated in 5 s, without an overflow; with a function in the last type of each family too. 1,000 aliases of a function take 2.0 s and 1,000 literals that call the one before 3.6 s, the start included. Without the converters TypeScript refuses the program itself from 400 levels on or earlier (TS2321). Not shown: that these two shapes reach each of the walks named here. So first find a program that still overflows; without one there is no slice.
- `held-types.ts#settle` goes over a ring of record types until nothing changes, and is not slow: at most 0.01 s for 400 records (T-P6-530, measured). `#heldAt` around it needs a stack as deep as the ring: 800 records given to it by hand overflow. No program was found that gets there: the front end refuses the read of such a ring from 300 records on (`TSL-E305`).
- `scripts/check-lost-lines.mjs` (T-P6-599) prints all that a hand made of a rebase, also what a reviewer has read: 35 hunks in the middle landing, 516 in the longest. It could print only what was made by hand after the version that the reviewer approved, if a review kept that commit under `refs/tsl/reviewed` (idea of its reviewer).
- The suite of front no longer holds a landing up (measured on 2026-12-31): in the last green gate of each landing place all but two of its files were reused, 28 and 49 s. No task. Only a gate that has to run front whole can be long (400 to 1,300 s on 28 and 29 December). When such a gate is what others wait for, split these first: `changed-built-in` (545 s), `lower-panic-queries` (536 s), `lower-panic-fixtures` (446 s).

## O8 — Built-ins, calls and callbacks

**Done when:** Every built-in we have a model for is used in every form of call, and harmless forms are not refused.

Cases:
- T-P6-229 — An index read of a text typed as a union of literals, and a plain object read at such a key, are refused TSL-E214
- T-P6-230 — A module constant whose run loops over a text with `for…of` is refused as undecided
- T-P6-231 — `[...s]` over a text is refused TSL-E512, where `for…of` over it is emitted
- T-P6-236 — A constant that reads a text of 1201 to 4000 bytes is refused, and Lean computes it
- T-P6-261 — A callback that declares no parameter (`ns.map(() => 1)`) makes the call an opaque external
- T-P6-271 — A built-in string method called on a union of literals is an assumed external, not the modelled row
- T-P6-288 — A constant of the program's own object named `Schema` is taken for Effect schema wiring, so every use of it is refused; one of Effect's under another name is refused
- T-P6-290 — A built-in method called by a string key (`xs["join"](",")`, `Math["floor"](x)`) is refused TSL-E213
- T-P6-319 — An unsupported expression refuses its whole function, where only the runs that reach it are unknown
- T-P6-321 — Module state is doubted for the wrong reason: a method named `add`, a `typeof window`, or one refused write refuses functions in other files (TSL-E244)
- T-P6-322 — A modelled built-in counts as one that may throw anything: `out.push(x)` beside a `throw`, and `toFixed` inside a `try`, are refused (TSL-E240, TSL-E239)
- T-P6-323 — A bigint literal, `const m: Map<K, V> = new Map()` and an unannotated `let x;` are refused as `any` (TSL-E100)
- T-P6-787 — A spread of `Box<string | undefined>` loses the `undefined`: the model keeps the value before it
- T-P6-325 — Five harmless declarations are refused: a constructor default, an anonymous default function, a local type, a module `let` nobody writes, a reserved file name
- T-P6-327 — An interface with a string index signature, and a generic function that calls itself are refused
- T-P6-786 — `Object.keys`, `Object.values` and `Object.hasOwn` of a `Record` are refused
- T-P6-792 — A read of an element that may be `null` has no value: `m.get(k)` and `xs.at(i)` have no model, and `xs[i]`, `r[k]` and `xs.find(f)` are refused
- T-P6-328 — `Number.parseInt`, `Number.parseFloat` and `Map.has` are opaque, although Lean has their model
- T-P6-336 — A call, with an argument, of a value that a type predicate claims is a function ends the extraction: `call of local l:x, which is not a function value`
- T-P6-339 — `JSON.stringify(x)` of a union of texts or of scalars is refused as a value that is not exact: `x: "a" | "b"`, `x: string | number`
- T-P6-342 — The value given to a row of `Effect` is at no flow site: a conversion that fills an optional field, or lands in a channel, is refused
- T-P6-343 — A callback of an Effect row with a block body, a default, a pattern or a name (`Effect.map(e, f)`) is refused TSL-E500
- T-P6-355 — `const o = { length: n }; Array.from(o, f)` is refused, though the object has no index: `Array.from` does not judge the object it reads as exact
- T-P6-356 — The matches of a regular expression are refused TSL-E512 at a place that takes strings (`s.match(/a/g)` returned as `string[]`, mapped with `(x) => x.length`)

Found on the way (one line each: the program, what happens, what should happen):

- `xs.push(...ys)`, `Math.max(...xs)` and `xs.concat(...[ys])`, and `new Box(...xs)` or `box.add(...xs)` of a class with a rest parameter, are refused TSL-E214 at the spread: only the call of a function packs its arguments into the rest list (T-P6-426). A built-in with a rest parameter and a constructor or a method with one should take a spread too.
- `Array.from<{ f(v: V): string }>(xs)` with `xs: { f(z: Z): string }[]`, `V = { v: number }`, `Z` a union told apart by a tag `k`: accepted, although the method reads a tag that `V` does not declare (TypeScript compares the parameters of a method both ways). `mayGainKey` (`packages/tsir/src/builtins/external-operands.ts`) asks for the fields of a variant, not for its tag; the same program with an optional key in place of the tag is refused TSL-E214. No false result today: a call of a method a value holds is refused (TSL-E213, TSL-E309). It must be refused, or asked at a flow site, before such a call is translated (found in the review of T-P6-293)
- `if (n < 0) throw new Error("negative"); return Object.assign({ a: 1 }, { a: n }).a`: refused TSL-E240, because `Object.assign`, `Object.groupBy`, an opaque `Object.fromEntries` and the members of `WeakMap` and the typed arrays have no entry in the table of throws (`THROWS`, `packages/tsir/src/builtins/catalogue.ts`), so each can throw anything. No false result. `Object.assign` of plain records into a fresh plain record throws nothing; its row needs a condition on the target (no setter, no list whose `length` is written) and one on each source (left by T-P6-322).
- An external inside a `try` that carries an updated local (`let r = 0; try { (1.5).toFixed(200); r += 1 } catch { r += 10 } return r`) is elaborated by Lean with the error type `TslValue × JsNum`: it may throw with any value of `r`, so nothing can be proved of `r` after the catch, and the stand-in externals of the unsound suite never throw there. Writing `(ε := TslValue)` at the call of an external should repair both (not tried).
- Built-ins that are accepted and have no model, so that Lean gives no answer (obj-O1, 4,592 generated programs on numbers, keys of constants, `undefined` keys and classes; 477 of the 2,805 accepted ones stop there): `Array.join` 111; `Number.isSafeInteger` 36; `toFixed`, `toString(16)`, `repeat`, `charAt`, `slice` and `substring` of a text, `padStart`, `Math.sqrt`, `Math.imul`, `Math.clz32` 26 each; `Number.parseInt` 24; `Map.has` 12; `JSON.stringify` of an instance 12; `includes` and `indexOf` of `undefined` 10 each; `Object.hasOwn` 2. `join` first: it has the most programs here. The counts are of the programs that were generated, not of real code. T-P6-328 has `parseInt` and `Map.has`; T-P11-06, T-P11-07 and T-P11-09 have numbers to text, `Math` and `String`.
- Arithmetic of fractions (obj-O1, the same programs): 772 accepted programs stop with `nonIntegral`. `(x: number) => x === x`, `x + 1`, `x < 1`, `Math.floor(x)` and `String(x)` have no answer at `0.5`, since the model holds every finite number that is no integer as the one value `JsNum.frac` (ADR-EL-008): it does not know which fraction it is, so it stops where the answer depends on it. No answer is wrong. T-P11-04 and T-P11-05 (doubles) end it.
- `[1].map(noop)[0] === undefined`, `m.has(k)` on a map of `void`s built from entries, and `let v: void = noop(); v === undefined`, with `const noop = (): void => {}`, are right and refused TSL-E500: the pass that writes a known `void` as `undefined` (`packages/translate/src/void-values.ts`) reads the result of a call and an immutable name, not a list that a callback builds, a map or a `let` (left by T-P6-262). `Array.from({ length: n }, (x: void) => x === undefined)` is a fourth, which was emitted before: the elements of `{ length: n }` are `undefined` whatever `n` is; it is emitted with `(x: undefined)`. None is common.
- `class S extends Context.Service<S, { readonly op: (n: number) => Effect.Effect<string> }>()("t/S") {}`, then `const p = yield* S; return yield* p.op(n)`: each function that calls `op` is refused TSL-E214, with or without a spread, while the same type as a named `interface` is accepted. No false result. The operations of a service should be read from a type that is written in place too. Searched on 2027-01-01 by text for `Context.Service<Name, {` and `Readonly<{` over more than one line: no use in qadi or in the libraries of `fixtures/generality` (found in T-P6-249, obj-O7).
- `import * as Root from "effect"` and `Root.Function.identity("a")` in a constant or a function refuse the members of a class with a static part in another file, TSL-E244 (`class Box { static of(n: number): number { return n + 10 } }`): the call counts as code that may write it. With `import { Function as Fn } from "effect"` or `import * as Fn from "effect/Function"` the class is accepted. No false result. A member of a namespace that is itself a member of a namespace should count as the same function; the place is probably `inertCall` in `packages/front/src/lower/module-init.ts`, not checked (found in T-P6-288, obj-O6).
- A constant under `Object.freeze` has no translation: `export const K: readonly number[] = Object.freeze([1, 2])` and `Object.freeze({ x: 1 })` are extracted and then refused TSL-E502, and their readers TSL-E507 (ten forms tried on 0f4803489). The catalogue has no form for `freeze`. It should be its argument. To settle first (coordinator): a write to a frozen value (throws in strict code, is left out in sloppy code), `Object.isFrozen`, `freeze` of something that the program changed before or holds under another name, and that only the first level is frozen; what cannot be modelled stays refused with its own message. Not now (coordinator, 2027-01-01). Counted on 2027-01-01 by reading the sources, not by switching the refusal off: it opens nothing today. qadi has one such constant, `NO_SIGNATURES = Object.freeze([])`, which is refused TSL-E116 before; zod has one call, in a method; compare-versions, luxon, std-semver and tempo have none. When it is there, the message of TSL-E244 can name it again for a constant that holds objects (found in T-P6-511, obj-O5).

## O9 — Honest reports

**Done when:** Each message, level and score says what is true, in words a TypeScript user understands.

Cases:
- T-P6-469 — Under a statement the report names each constant and instance of the proof library that the text does not show: with an `LE Nat` that always holds, `f n ≤ 5` looks right and says nothing
- T-P6-473 — A name or a text in a printed statement that looks like another one shows which characters it has: `Νat` with a Greek capital Nu is printed like `Nat`
- T-P6-252 — A refusal names a local by the id its emission uses (`some#0`, `x#2`), which the source does not contain
- T-P6-312 — The report shows three assumptions a reader misses: a function argument that changes between calls, a caught stack overflow, and a module whose loading throws
- T-P6-793 — The report does not say that the keys of a `Record` from an assumed function must be in the order of JavaScript (after T-P6-312)
- T-P6-317 — One module that Lean rejects sets its whole library to 0 in the score and fails `verify`
- T-P6-318 — The report gives each declaration a level from L0 to L5 and names every opaque built-in its result rests on
- T-P6-320 — TSL-C3 counts the code that runs, at level L3, and is not valid while a false statement is open (D-32)
- T-P6-329 — The coverage table EL-COMP-016 is wrong in 15 rows; a script checks each row against a real sample, and each refusal has a test
- T-P6-631 — A Proxy in one function leaves the classes of the program alone where the source shows that it cannot reach them
- T-P6-330 — Sixteen refusal messages name the wrong cause (TSL-E313, E100, E309, E213, E214, E235, E240, …)
- T-P6-345 — A failed proof that names a generic instance is reported with no TypeScript declaration
- T-P6-357 — Text that starts a line with `//@` inside a template literal or a block comment is read as a specification: TSL-E260 or TSL-E261
- T-P6-359 — A line break in the tag of a union moves the source map of every declaration below it: the doc comment of the record holds the break as it is
- T-P6-402 — The DRT mutation report has one key for all its results, and the key misses most of what a result depends on
- T-P6-408 — A case that does not end waits 5 s and then 30 s, at every case: five DRT mutants hold a complete run for hours
- T-P6-411 — `ts-lean drt` prints PASS and exits 0 when it compared no case, and no summary says how many functions, theorems and mutants were never compared with Node
- T-P6-412 (a case of O4) — All 171 DRT mutants that are not compared have one cause: `unknown` has no form on the wire
- T-P6-428 — about 148 negative controls ask only that Lean's exit code is not 0, which a missing module or a wrong path gives too
- T-P6-429 — `verify` marks each function as one that the model may stop, gives no reason, and prints nothing: `x / 2` at 0.5 has no answer in Lean and nobody is told
- T-P6-446 — The census reads a line of the TypeScript server as a failed module, and a worker that was killed as a property of the module
- T-P6-459 — `analyze` leaves out the comparison with Lean and says so only in its report file, and `verify --project` never says that nothing was compared with Node
- T-P6-527 — An oracle that starts slowly is not reported as a program without an end
- T-P6-555 — A test that claims 6,000 random cases tries 307: the random numbers of six tests and two scripts lose digits and repeat
- T-P6-556 — The search for the ways of an object out of the program names a way too many where objects lie in each other in a ring; none is ever missing
- T-P6-562 — compare-outputs says "0 changed" and exits 0 while it skips a program: two are skipped today, and one of them had changed
- T-P6-557 — Each script that no test names has a test, a guard, or a reason why it needs none (after T-P6-551)
- T-P6-566 — The last three steps that are green on nothing, a reason beside each untested script, and the scripts that go (after T-P6-557)
- T-P6-558 — A gate that ran nothing says so, with an exit code that is not green
- T-P6-567 — A proven name that looks like a refused one is named too, and each such pair is said once (after T-P6-473)
- T-P6-593 — The screen of `verify` leaves out that the model may have stopped where Node goes on (critical path)
- T-P6-635 — `verify` prints `PROVEN` beside a failed audit: a theorem is PROVEN only when no step that failed or did not run says anything about it (critical path; after T-P6-615)
- T-P6-628 — `ts-lean analyze` calls a counterexample of a method a fault of ts-lean, where Node only has no object to call it on (after T-P6-610)
- T-P6-637 — `ts-lean analyze` replays a counterexample of a method on an object that a call of its class makes, where the constructor stores its arguments (after T-P6-628)
- T-P6-782 — `ts-lean analyze` asks the solver for the arguments of a constructor that computes its fields: today a false claim about such a field stays `unconfirmed` (after T-P6-637)
- T-P6-639 — `ts-lean analyze` says "encoder bug" of an optional parameter or a tuple that the function does not read, and loses the counterexample (after T-P6-628)
- T-P6-770 — A field name with a lone surrogate ends the translation of the whole project, where one declaration should have been refused or left without an oracle
- T-P6-772 — An error of ts-lean in the types or codecs of one declaration ends the translation of the whole project (after T-P6-770; no program is known that shows it)

Found on the way (one line each: the program, what happens, what should happen):
- `tests/qadi-snapshot.test.ts` (b, c, e, h) failed once in two runs with ENOENT for `.git/objects/maintenance.lock`: it lists every file of its stand-in repository while the maintenance that git starts by itself after a commit still runs there. The stand-in should have `maintenance.auto false` and `gc.auto 0`, as should any other test that makes a repository and lists its `.git` (T-P6-512).
- Beside each assumption and each premise of a theorem the report should say that nobody checked whether it can hold, and that a theorem with a false one says nothing: `(h : safe 1 = false)` is listed as an assumption and the theorem is PROVEN, with no such word (row `false_in_itself` of T-P6-454). A possible second step, not promised: find a false one by itself, for example with a witness of the DRT.
- In work as T-P6-469 (obj-O9): the row of a function without the mark "may stop" does not say whether Node ever confirmed it. After T-P6-429, 74 functions of the corpus cannot stop by the Lean definition; the DRT runs 70 of them. The other four are not exported (`isPlainObject` in three modules, `permission-provenance.ts#visit`), and nothing in the report says so for them.
- In work as T-P6-469 (obj-O9): no entry of the report says that a theorem about an exported `f(n: number)` holds only for callers that pass a value of the declared type (not a string through a cast, or from plain JavaScript). `numberInput` says how wide the numbers go, `input-domain` and `exact-boundary` cover only some parameters. An entry should state it for each parameter; perhaps with T-P6-312 (found in T-P6-455, read in the code, not run).
- 14 of the 29 named kills of `packages/front/test/lower-panic.test.ts` fail for no change: with the `certain` they name removed, the test at their read still passes (the read numbers are old). Each should name a read that fails.
- The built-in catalogue (`packages/tsir/src/builtins/catalogue.ts`) is in the harness closure of the DRT mutation keys (D-35), so every new built-in makes all 600 results older. Find out whether the harness needs it or only gets it through a broad import of tsir; narrow the import if so, else count it by value, as the translator. It comes in at four files, read from the imports: `drt/src/compare.ts` and `drt/src/tsrunner.ts` import `@ts-lean/tsir/builtins`, `tsir/src/schema.ts` and `tsir/src/clock.ts` import modules below `builtins/`; which names they use is not looked at yet.
- `ts-lean drt --profile pr` and `--profile nightly` write the same `.reports/tsl/drt/divergences.json`; the committed file is the nightly one on purpose (4edc4afa9), so each pr run leaves it modified. Each profile should write its own file, or the pr run should leave the other alone.
- In work as a repair of T-P6-402 (obj-O9, branch `tsl/T-P6-402-projection`, CCR-EL-449): the key of a DRT mutant holds the assumptions of its module, which no run evaluates, so a reworded assumption makes nearly all 600 results stale. A run gets a copy of the goldens without them, and the key is the digest of the copy.
- `if (n === 5e-323) setTimeout(() => { for (;;) {} }, 20).unref(); await wait(8); return 7`: `ts-lean drt` passes in 11 of 12 runs, though the timer blocks the shared worker while the next `async` case waits (T-P6-405). Node does not list an `unref()`ed timer, so the runner does not make the case again. The docs say it. To see it, the runner could make every `async` case again that used up its limit in a worker that had answered before; the price is one more limit for each case that never ends.
- `new Map<string, { readonly length: number }>(m)` with `m: ReadonlyMap<string, readonly number[]>` is refused `TSL-E305` (T-P6-396), and the message is hard to read: it names the target `RecordLength-02c2b9c25673`, the place `[].[]`, and says to "narrow to an exact record", which does not help here. It should name the type as the program writes it, say "a value of the map is a list", and advise to build each record (`{ length: v.length }`).
- The audit trusts the Lean toolchain by its folder: every module under the running `lean`'s `lib/lean` is believed, and no hash is compared. If an `.olean` there was changed, by accident or on purpose, a false or altered theorem of `Init`, `Std` or `Lean` is neither replayed nor reported, and a proof that uses it is shown as `PROVEN`; an axiom of its own would still be found. The report names the toolchain by its version only (`leanToolchain`), and the audit says "clean". It should say that the toolchain is believed as installed, or compare a digest. The decision belongs to the record of T-P6-424.
- A program that `lake` or `lean` starts and that calls `setsid` leaves the process group, so it survives the time limit and the end of the caller, at both doors of the Lean module (`index.ts` and `start.ts`). Nothing in the repository does so today. Either the limit holds for it too (a control group, or the subreaper flag), or the docs of the doors say it (T-P6-415 writes that sentence).
- `ls.find((x): x is "a" => x === "b")` on `["b", "a"]` (row `narrowing-find` of T-P6-427; obj-O1 ran it with 39 forms of it, 9 of them refused): the predicate claims what is false, and the verify report names no claim there. No false statement was found: Lean keeps the text `"b"` in `=== "a"`, in a `default` and as a key of a `Map`, and stops (`unsupported`) where the claimed type is needed: an exhaustive `switch`, a read of a key, a member of a union. So the claim is checked and not assumed. The report should name it as a reason why the model may stop (T-P6-429).
- Filed as T-P6-512: the qadi census opens each file as a project of its own, so its count says something about small projects and not about qadi as a whole. It is to say so beside the number, and the count of the whole is measured once (found by obj-O6 in T-P6-498).
- Filed as T-P6-514: the results rest on the program running in Node (EL-COMP-007 §10, T-P6-490), and no entry of the report says so. It lands with the next change that makes all recordings again (found by obj-O5 in T-P6-490).
- `⟨x, y⟩` for a generated record in a hand-written proof still checks when the translator changes the order of the fields, and says something else where two fields have one type. A lint is small: elaborate the file and report each anonymous constructor whose type is a structure under the root of the generated code with two fields or more (obj-O5 found the 73 of our library so, in 40 lines of Lean, T-P6-458). It belongs in the audit of `ts-lean verify`, for a user's proofs too.
- Covered by T-P6-513, which repairs it with rows: the first `ts-lean verify` of a new user project fails its audit with "lake-manifest.json was changed after the generated library was built", and a second run passes (seen by the reviewer of T-P6-473).
- In work as T-P6-899 (obj-O9): `ts-lean verify` with a proof library in a container with few processes finds no wall: "bwrap: open /proc/3/ns/ns failed: No such file or directory" (Ubuntu 26.04, bubblewrap 0.11.1, main 41539df72, as since T-P6-816). The inner `bwrap` stands in the process namespace of the outer one and looks its child up by that number in the `/proc` of the container, so it needs a process there that happens to have the number. No wrong claim: nothing is built. It should have a wall there, and not rest on a foreign process (found by obj-O9 in T-P6-895).
