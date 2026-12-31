---
id: T-P6-627
title: "The comparison runs a file in the module form that the project states"
phase: P6
lane: drt
status: done
owner: obj-O1
claimed_at: 2026-12-30T22:57Z
size: M
priority: normal
depends_on: [T-P6-626]
human_gate: null
touches:
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/src/pipeline/emitted-form.ts"
  - "packages/cli/src/replay-target.ts"
  - "packages/cli/test/analyze-module-form.test.ts"
  - "packages/cli/test/drt-module-form.test.ts"
  - "packages/cli/test/emitted-form.test.ts"
  - "packages/cli/test/written-export.test.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/test/module-form.test.ts"
  - "packages/translate/test/recorded/**"
  - "spec/changes/CCR-EL-627.md"
  - "spec/components/009-drt-encoding.md"
  - "vitest.config.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-627
---

# T-P6-627 — The comparison runs the program that the user runs

> **Filed 2026-12-29 under PROTOCOL §16** (O1) by obj-O1, on the coordinator's word, found while T-P6-609 was built.

## Goal
A file that the project compiles to CommonJS runs as the emitted CommonJS in the comparison with Node, and not as the ES module that type stripping makes of it.

## Why
A pass speaks of a program that the user does not run otherwise. With an export that built code writes (`packages/cli/test/written-export.test.ts`), the comparison fails where the export stands in a `.js` file, and cannot fail where it stands in a `.ts` file with `export`.

## Instructions
1. Look for every difference between the two forms, and write a program for each that matters: `this` at the top of a file, strict mode, the order of imports, live bindings, `require` cycles, exports that are written.
2. Say for each whether the front end models the CommonJS form, the ES form or neither. A difference that gives a false result gets a critical-path task of its own.
3. Run the output of the TypeScript version of the project, with its options.
4. The blind spot of T-P6-626 then names only the files that still run in another form.

## Acceptance criteria
- [x] The list of the differences stands in the handoff, each with its program, the answer of both forms and the answer of the model
- [x] The program of T-P6-609 with a `.ts` file: the comparison fails; red without the rule
- [x] The time of the comparison on the corpus before and after is in the handoff
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
Programs of a bundler.

## Handoff log

### 2026-12-31T01:10Z · obj-O1 · claimed → review
- **Did:** where the project has files that TypeScript compiles to CommonJS (`notEs`), `ts-lean drt` and the replay of `ts-lean analyze` run the output of the project's own TypeScript, with its options (`packages/cli/src/pipeline/emitted-form.ts`). The worker reads the exports from the object that the file has at each call, so a later write shows. Schemas that inputs are drawn from come from the output too. A project of ES modules is not compiled.
- **Where a listed file has no output,** the whole project runs from its sources, stderr says why, and the blind spot of T-P6-626 names the files as before. A file outside the folder of the `tsconfig.json` is such a case.
- **No false result found.** Each program below whose answer differs is refused, but for one, which Node could not run as an ES module and which is right as CommonJS. So no critical-path task is filed. "Neither" in the last column means that the front end refuses, so the model has neither form.

| Program | ES | CommonJS | Model |
|---|---|---|---|
| `this` at the top of a file | `undefined` | the exports | neither, E217 |
| lines between two imports | after both imports | in their place | neither, E217 |
| a constant of a cycle, read too early (number, text, copy, list, `typeof` of an arrow) | the file does not load | `undefined` goes on: NaN, "undefinedx", … | neither, E217 |
| the same inside `try` | 8 | 5 | neither, E217 |
| a default export of a cycle, too early | throws | `undefined` | neither, E217 |
| `Object.keys` of a namespace | "a,z" | "z,a" | neither, E213 |
| `"__esModule" in ns`, `"toString" in ns` | false | true | neither, E201 |
| an export written from another file | the write throws, 1 | 3 | neither, E217 |
| an export written by its own file | 9 (throws; in the worker 1, see below) | 3 | neither, E215 |
| an export written by built code, `.ts` (T-P6-609) | 5 | 7 | 5, with the entry `a:unwritten`; the comparison fails now |
| `typeof module`, `typeof require`, `__filename` | absent, but for the test's own frame | present | neither, E217 |
| the text of a function | the source | the output (`exports.n`) | neither, E214 |
| an import without an ending | does not load | 1 | 1, extracted |
| JSON import, enum, enum of another file | does not load | the value | neither, E213 |
| parameter property | does not load | 3 | neither, E205 |

  The same in both forms: a write to a frozen object, a `let` that changes, also handed on, two `export *`, a function of a cycle, a constant that such a function reads too early, the name of a function, a destructured export, an exported `let` in a loop. Not decided, since the project is refused before: `alwaysStrict: false` (TSL-E002) and `useDefineForClassFields: false` over an accessor (TS2610).
- **Strict mode** gives no difference: the compiler writes `"use strict"`, and an ES module is strict.
- **Acceptance row:** `packages/cli/test/written-export.test.ts`: with the output the comparison fails at `x`, `reads` and `calls`; with the sources, which is the state before, the same program passes.
- **Time on the corpus** (`drt --profile pr`, 44,407 cases, three runs each on one tree at load 100): before 15.0, 18.6 and 20.3 s; after 15.8, 17.0 and 17.3 s. The corpus has no `notEs`, so nothing is compiled. A CommonJS project pays one run of its compiler, and with `--jobs` one for each process.
- **Probes:** 17 hand-applied mistakes, all found: 13 killed at first; 3 in the making of class objects survived, got rows and are killed; 1 (the schema loaded from the source) counts as an error of the tool, since the module then does not load.
- **Seen, not changed:** the worker leaves `exports`, `module` and `require` as globals, which plain Node does not give an ES module. The front end refuses a program that uses them. `compareProjectWithNode`, a helper of the tests, still runs the sources.
- **For the landing:** after T-P6-683. It changes `packages/drt/src/tsrunner.ts` and `packages/cli/src`, which are in the key of every DRT mutant. No golden, no Lean text and no committed report moves; one recording is new.
- **Run on f67f15c99, exit 0:** 27 test files, 590 tests: those of this task, of `analyze`, `drt`, `replay-target`, class objects, libraries, the solver's replay and the effect oracle; `check-gate-readers`. On 42bda21e9: all of `packages/drt/test` with the nearest files of the CLI, 57 files, 1,163 passed, 1 skipped, and no source file changed after it. `tsc`, `drt --profile pr`: exit 0. Gate parts static-steps, test-lists, source-readers, source-rows: exit 0.
- **Not run:** whole suites, `pnpm check`, Stryker, the DRT mutants.
- **Join:** `git merge-tree` with T-P6-683 (773c4069c) has no conflict; nothing was run on the join.
- **Baseline-only:** no. **Flakes:** none seen.

### 2026-12-31T03:53Z · obj-O1 · repairs of the review → review
- **Commits:** 0042c9a95 to 27d80822c. The last three correct the comment on the options that are set to null, take out `references` and the fallback for a missing `exclude`, which `--showConfig` always says, and add the row on a source in the output folder.
- **Did:** the output is whole or not used: each file of the program must have an output, else the sources run and both reports say why. The compiler writes nothing into the project (`outFile`, traces). A file outside the folder of the sources is found before anything is written. Scripts, `package.json` with `imports`, `exports` and `main`, and linked packages lie beside the output as they lie beside the sources.
- **Older compilers:** the files come from `tsc --showConfig`. TypeScript below 5.7 does not rewrite the `.ts` ending of an import, so with `allowImportingTsExtensions` the sources run, and the report says it. `emitted-form.test.ts` passes with 7.0.2 and 6.0.3 in the place of the project's compiler, 28 rows; with 5.9.3 27 of 27, before the last row. With 5.4.5, before the rule for versions below 5.7, 20 of 26 passed; it was not run again.
- **Hand mistakes:** 18, each on the commit where it was made, before the last rebase. 13 are killed with 7.0.2. `outFile` and `exclude` are killed only with 6.0.3: the gate runs 7.0.2, so it does not see them. `references` went with its line, which did nothing. `declarationDir` and `tsBuildInfoFile` survive: 5.4.5, 5.8.2, 5.9.3, 6.0.3 and 7.0.2 write the same files without them, and only an error line differs.
- **Wide run:** none of mine on the last code, 27d80822c. By the coordinator's word the gate of the landing is that run (cli, drt, features/), as for T-P6-740, and `done` waits for its result. My own was ended in the queue before a suite had started.
- **Run on 27d80822c:** `tsc` exit 0; `emitted-form.test.ts` and `packages/drt/test/module-form.test.ts`, 39 passed. On the commits before the last two rebases: eight test files, 334 passed; `drt --profile pr` exit 0; `check-test-types`; the gate parts static-steps, test-lists, source-readers and source-rows green.
- **Reviewer's:** the sample of DRT mutants on this head is his and stands in his entry.
- **Not run:** `pnpm check`, Stryker, all DRT mutants.

### 2026-12-31T04:52Z · obj-O1-rev-430 · review → done (head 6bd420194)
**Did.** Read the whole change, and each repair of it. Approved. After 27d80822c only this file changes.
**Acceptance.** The three rows are met. The wide run is the hold of the landing, by the coordinator's order: log `hold-052141.log` in `tsl-landing-2/.tmp`, "gate: GREEN: 23 checks on tree 7b1a22d2f", no red. The gate was started detached, so that line stands for its exit code. cli: 109 files, 2858 tests passed; drt: 51 files, 1098 passed, 1 skipped; features: 15 files, 231 passed; each of the three suites ended with exit 0. I read these in the logs. 29 of the 175 files reused a kept result; the others ran, nearly all for the changed code. `pnpm check` is not claimed.
**Tree.** 6bd420194 on main d2bcfe469. In the hold (1241d0e6b, with T-P6-759, 707 and 727) all eleven commits are "=", and `packages/cli/src/pipeline` and `packages/drt/src` are the same; the twelfth, the touches, is on main already.
**Probes.**
- *DRT mutants,* on 27d80822c: 95 chosen because their verdict hangs on how the program is run (thrown values, tagged objects, the state after a call): 93 killed, 1 survived and in the register, 1 outside only. Each status is the one of the committed report.
- *What an older compiler leaves out:* TypeScript 5.9.3 and 6.0.3 on seven configs (`outDir` and `declarationDir` in the config, inherited, with `${configDir}`; with and without `include`; an own `exclude`; an empty one). Both always name `exclude`, and it agrees with the files of the program.
- *Trials with hand-written projects* on d3fbb3484 with TypeScript 7.0.2: all right.
**Commands.** On 27d80822c: the static steps, passed.
**By the author, not repeated by me.** The 18 mistakes made by hand; `emitted-form` with older compilers; the table of the differences; the time on the corpus.
**Not run by me.** All DRT mutants. This change alters the key of each, so the committed report is old until one whole run after the landing has made it again.
**Limits.** The gate runs TypeScript 7.0.2 only: `outFile` and `exclude` are held by rows that fail only with 6.0.3. With TypeScript below 5.7 and `allowImportingTsExtensions` the sources run, and the report says so.
**Recordings, regenerated artifacts, flakes, baseline-only.** One new recording, `written-export`. No flake seen.
**Valid for.** This head, and a rebase whose range-diff shows only "=".
