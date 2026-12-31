---
id: T-P6-762
title: "A declaration with an error of TypeScript that a comment silences is refused"
phase: P6
lane: front
status: done
owner: obj-O9
claimed_at: 2026-12-31T03:45Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/silenced-errors.ts"
  - "packages/front/src/project.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/src/trust.ts"
  - "packages/front/src/comments.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/**"
  - "packages/translate/test/**"
  - "packages/drt/test/**"
  - "packages/cli/src/theorem-words.ts"
  - "packages/cli/src/assumption-families.ts"
  - "packages/cli/test/**"
  - "packages/smt/test/**"
  - "tests/import-layers.test.ts"
  - "tests/mutation-scope.test.ts"
  - ".plan/mutation-scope.json"
  - "vitest.config.ts"
  - "docs/unsupported-features.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/changes/CCR-EL-762.md"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: CCR-EL-762
---

# T-P6-762 — A declaration with an error of TypeScript that a comment silences is refused

> **Filed 2026-12-31T03:45Z under PROTOCOL §16** (O9) by obj-O9 on the coordinator's order. It repairs a wrong result on main, so it lands alone and waits for nobody (§9.2). T-P6-740, 751, 731 and 761 stand on it.

## Goal
No claim rests on a type that TypeScript itself denies.

## Why
Under `@ts-ignore` or `@ts-expect-error` a value can have another type than its place. The front end believes the place. Run on main c9afb7188 against Node (2026-12-31): 331 programs with a value of another type under one of these comments, through `any` or `unknown`, or under `@ts-nocheck`. 41 of them end with a TypeError in Node, and the TSIR says `throws: null` and `effects.throws: false`:
- a library call: `"ab".padEnd(b)`, `Math.floor(b)` with a bigint, `xs.toSorted("t")`, `xs.map()`;
- a call of a value that may be `undefined`, and a read through one;
- a call of a function of the program: `h(b)`, where `h` takes a number and is `"ab".padEnd(x)`.

`return v` with a text in a function that returns a number gives a false type. A text in the place of a callback (`xs.map("t")`) ends the extraction of the whole program with an internal error. The entry `a:trust-N` covers none of this: its note says that the types are not assumed.
`any`, casts through `unknown` and `@ts-nocheck` are refused today, and stay so.

## Scope
1. The errors that TypeScript reports without the comments (the second opening of the project, T-P6-685) refuse the declaration that holds them, with a code of its own.
2. An error that stands in no function (a type, an interface, a class, a signature, a const's own value, a statement at load, an import) refuses the declarations of its module and of every module that reaches it.
3. A short list of kinds refuses nothing. Each has a reason and a program that was run in Node. A number that is not on the list refuses.
4. One exception that is judged: a call of a function of the program with overloads that fits the implementation, in its arguments and in its result. Four functions of tempo have it.
5. The words of `a:trust-N` say the same in the report and in the entry, and are true.

## Acceptance criteria
- [x] Each form that was found has a row that is checked against Node, and is red without the repair
- [x] A row for each place of scope 2, with a user in another file
- [x] A text as a callback refuses one function, and the rest of the program is extracted
- [x] `h` keeps its answer when its caller is refused, and no report counts the caller as covered
- [x] `any`, `as unknown as T`, `as never`, `b as number` and a lying predicate answer as before; `@ts-nocheck` is refused by the real commands
- [x] The number of accepted functions that the rule costs in the corpora, measured with the code; the list of our own expectations that change, each with its reason

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T04:43Z · obj-O9 · claimed → review
- **Head:** 52a050c4f on `tsl/T-P6-762-row`, five commits on 3cf7167cc: f83d26c5d (rule), 21c4b8538 (recordings, page), a9cbacd58 (list of throw-free), 7d8806b19 (rows for `@ts-nocheck`, limit in spec 008), 52a050c4f (list of the node guard). This entry is a commit of the task file alone.
- **False result on main that this closes,** measured on 52a050c4f with 331 small programs against Node: 268 of them throw. Main c9afb7188 said of 41 that they do not throw, and ended with an internal error on 15. With the rule it is 0 and 0.
- **What it costs there:** 63 of the 331 give a value in Node. 23 of these were accepted by main and are refused now, each with an error of TypeScript under a comment.
- **Price in the corpora,** measured on a9cbacd58, which has the same sources as the head: none. Every declaration of tempo, std-semver, compare-versions, luxon and zod has the outcome that it has on main 3cf7167cc or before.
- **Price in the recorded programs:** 20 declarations. TS2448 8 (arrow-below, expression-below, value-arrow-below, same-statement of constant-initialiser-16); TS2355 and TS2366 6, three of them users (`emptyBody`, `onePath` of unassigned-local); TS2322 3 (`emptyReturn*`); TS2454 1 (`silenced`); TS2554 1 (`leftOut`); TS2307 1 (`f` of the `@ts-ignore` row in assumption-texts).
- **One of the 20 was right before:** `(n: number): number | undefined => {}`. TypeScript reports TS2355 though Node gives a value of the type. It stays refused; spec 008 names the limit.
- **Expectations that changed:** comments-and-checker-panic (`ignored`), written-name (`f`: TSL-E254 for E217), code-out-of-a-package (`this` in a key of a class, a row of its own), script-files (the program needs no comment any more), assumption-texts (`@ts-ignore` is a note, no assumption), unassigned-local and constant-initialiser-16 (the fixtures reach the same places without a silenced error). a16a6959638695214 read each with its reason.
- **`@ts-nocheck`:** `verify` and `analyze` give exit 2 with TSL-E008, two rows in `packages/cli/test/ended-checker.test.ts`. `drt` has no `--project`; it takes TSIR that is already made. It was not run on such a project.
- **`h` and its caller:** `h` keeps its answer; the caller is refused, so no report counts it as covered. Rows in `silenced-type-errors.test.ts`.
- **Green by my runs on 52a050c4f:** `guards` whole; the 331 programs.
- **Green on 7d8806b19:** ended-checker, vitest-projects, spec-changes, spec-gate, specification-text (145 of 145).
- **Green on a9cbacd58:** static-steps, source-readers, share 6 of throw-free whole. The generators of landing place 1 moved no file.
- **Red without the rule:** with `extract.ts` of main, 24 rows of `silenced-type-errors.test.ts` failed (measured before the rebase).
- **Only the gate has a result for:** source-rows, `check-gate-readers.mjs --any --since 0`, `lower-panic*`, `deep-types-cost`, `construct-coverage`, the other touched test files, and the suites of front, translate, drt and cli. I ended my own runs of these on the coordinator's word. The hold of landing place 1 on 52a050c4f (head 7e6215b36, started 05:41:22) decides.

### 2026-12-31T05:13Z · obj-O9 · review → review (repair of what the gate found)
- **Head:** 3ccd1eb96 on `tsl/T-P6-762-panic`, on cce7b18b1 of landing place 1. This entry is a commit of the task file alone. Where it names a commit, it replaces the entry above.
- **The fault:** the hold on 7e6215b36 had `lower-panic-fixtures.test.ts` red, 5 of 264 rows. When the checker panicked on a question of `fitsImplementation`, the extraction of the whole project ended, not one declaration. I had handed over without a run of my own of `lower-panic*`.
- **The repair:** a panic there means "does not fit", so the declaration is refused with TSL-E254 and the project goes on. `CheckerPanicError` alone is caught; `InfiniteLiteralTypeError` is one.
- **Found beside it:** the rule asked for the imports of the files again after the load, by a question that is not contained. `project.ts` keeps the answers of the load now. A panic while a project is opened still ends its extraction, as for each question that is asked there.
- **Tests:** the five new pairs are in the sweep's list. One row asks each question of `silenced-errors.ts`, a later one too; without the repair it is red (0 of 36 outcomes).
- **331 programs against Node on 3ccd1eb96:** 0 wrong "does not throw", 0 internal errors, each line as on 52a050c4f.
- **Corpora on 3ccd1eb96:** every declaration of tempo, std-semver, compare-versions, luxon and zod has the outcome that it has on main (counted there between c9afb7188 and 3cf7167cc).
- **Green by my runs on 3ccd1eb96:** `lower-panic*` (4 files, 573 rows); 13 files with 1053 rows: silenced-type-errors, silenced-errors, same-node-guard, deep-types-cost, construct-coverage, ended-checker, comments-and-checker-panic, written-name, code-out-of-a-package, script-files, assumption-texts, unassigned-local, constant-initialiser-16; `guards` whole; static-steps; `record-tsir --check` (575 recordings, none moved).
- **Not run by me on 3ccd1eb96:** source-readers, source-rows, `check-gate-readers.mjs --any --since 0`, throw-free, and the suites of front, translate, drt and cli. In the hold on 7e6215b36, before the repair, landing place 1 reports throw-free, translate, source-rows and source-readers green, front red in lower-panic-fixtures alone and cli unfinished. The hold on 3ccd1eb96 (head 7e63f0287, started 06:05:58) decides.

### 2026-12-31T05:43Z · obj-O1-rev-262 · review → done
- **Approved:** 3ccd1eb96 with the handoff fc498c697. I read each head: 91d839419 (three changes asked, all made), 50314b0df, a9cbacd58, 52a050c4f, the two recordings of 4efdc8ab2, and the repair of the panic.
- **Kind of change:** wide: the rule judges every program. The wide run is the hold of landing place 1 on 7e63f0287 (main 8c0387247, the code of 3ccd1eb96): 26 checks green, no red.
  - front 350 files run and 20 reused; cli 71 and 38; translate 33 and 396; script-tests 52 and 2; features 11 and 4. "Reused" is a result of an earlier run with the same inputs.
  - Every test file that the change touches has a green result there. Two of them, unassigned-local and constant-initialiser-16, are reused from the hold before the repair of the panic; they read recordings, and none moved.
  - All six shares of throw-free, `record-tsir --check` (576), guards, source-rows, source-readers, spec-readers, static-steps, gate-readers, report-claims, outcomes, emission, generality-census, generality-proofs, qadi-e2e, lean-scenarios and drt-pr ran.
  - Not run: the suites of drt, tsir, smt and library. The change touches no file of theirs, and the gate did not ask for them.
- **What I missed:** at 52a050c4f I had said yes, and a panic of the checker in `fitsImplementation` ended the whole project. The gate found it. I read each question of `silenced-errors.ts` after the repair, and a row asks each of them.
- **By me:** probes on 50314b0df, whose rule is that of the head. A chained `declare module` and a script file that nobody imports are refused. A comparison without overlap that is true in Node (`xs.length === 1` after a `push`) keeps its answer, and a use of the `never` in it is refused.
- **Price:** no declaration of the five corpora. 20 of our own recorded programs, each with an error of TypeScript under a comment. One of them, `emptyBody`, was right before; it stays refused, and spec 008 names the limit.
- **Numbers of the author that I did not repeat:** the 331 programs against Node and the corpora. `drt` was not run on a project under `@ts-nocheck`, since it takes TSIR that is already made.
