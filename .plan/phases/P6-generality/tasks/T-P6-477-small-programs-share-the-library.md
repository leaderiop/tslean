---
id: T-P6-477
title: "Every small program of a test pays for the check of TypeScript's own library, and for a checker process of its own"
phase: P6
lane: front
status: done
owner: obj-O3-375
claimed_at: 2026-12-28T06:51Z
size: M
priority: critical-path
depends_on: [T-P6-393]
human_gate: null
touches:
  - "packages/front/test/alias-chains.test.ts"
  - "packages/front/test/annotated-pattern.test.ts"
  - "packages/front/test/assumption-lint.test.ts"
  - "packages/front/test/augmented-class.test.ts"
  - "packages/front/test/augmented-functions.test.ts"
  - "packages/front/test/checker-memory.test.ts"
  - "packages/front/test/class-heritage.test.ts"
  - "packages/front/test/class-member-kinds.test.ts"
  - "packages/front/test/computed-key-of-a-class.test.ts"
  - "packages/front/test/deep-flow-relations.test.ts"
  - "packages/front/test/destructuring-declarations.test.ts"
  - "packages/front/test/destructuring-defaults.test.ts"
  - "packages/front/test/destructuring-parameters.test.ts"
  - "packages/front/test/diagnostics.test.ts"
  - "packages/front/test/externals-from-lowered-calls.test.ts"
  - "packages/front/test/externals-params.test.ts"
  - "packages/front/test/extract-cache.test.ts"
  - "packages/front/test/extract-type-valid.test.ts"
  - "packages/front/test/flag-dependent-types.test.ts"
  - "packages/front/test/flow-relations-below.test.ts"
  - "packages/front/test/foreign-calls-in-cycles.test.ts"
  - "packages/front/test/front-hygiene.test.ts"
  - "packages/front/test/generic-union-mapped-once.test.ts"
  - "packages/front/test/instance-into-optional-member.test.ts"
  - "packages/front/test/internal-error-sweep.test.ts"
  - "packages/front/test/kept-functions.test.ts"
  - "packages/front/test/lib-anonymous-param.test.ts"
  - "packages/front/test/library-callback-facts.test.ts"
  - "packages/front/test/merged-class-constructor.test.ts"
  - "packages/front/test/merged-class-records.test.ts"
  - "packages/front/test/module-state-chosen-this.test.ts"
  - "packages/front/test/module-state-doubt.test.ts"
  - "packages/front/test/mono.test.ts"
  - "packages/front/test/mutation-specs-effects-specs.test.ts"
  - "packages/front/test/named-default-export-class.test.ts"
  - "packages/front/test/object-entries-records.test.ts"
  - "packages/front/test/object-prototype-field.test.ts"
  - "packages/front/test/optional-call-lowering.test.ts"
  - "packages/front/test/overload-function-types.test.ts"
  - "packages/front/test/overload-implementations.test.ts"
  - "packages/front/test/overloaded-declaration.test.ts"
  - "packages/front/test/overloaded-functions.test.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/front/test/ownership-params.test.ts"
  - "packages/front/test/ownership-realm.test.ts"
  - "packages/front/test/program-config.test.ts"
  - "packages/front/test/project-outside-root.test.ts"
  - "packages/front/test/project.test.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "packages/front/test/record-class-argument-unobservable.test.ts"
  - "packages/front/test/record-class-literal-extra-members.test.ts"
  - "packages/front/test/record-class-wider-value.test.ts"
  - "packages/front/test/record-plain-map-lowering.test.ts"
  - "packages/front/test/record-wider-value-plain.test.ts"
  - "packages/front/test/recursive-type-of-another-module.test.ts"
  - "packages/front/test/refused-class-record-row.test.ts"
  - "packages/front/test/refused-writers.test.ts"
  - "packages/front/test/result-annotated-variant.test.ts"
  - "packages/front/test/scale-sweep.test.ts"
  - "packages/front/test/scope.test.ts"
  - "packages/front/test/specs-scratch.test.ts"
  - "packages/front/test/specs-wiring.test.ts"
  - "packages/front/test/src-memo-order.test.ts"
  - "packages/front/test/support/extracted-types.ts"
  - "packages/front/test/support/kept-checker.ts"
  - "packages/front/test/support/members-handed-on.ts"
  - "packages/front/test/support/program-config.ts"
  - "packages/front/test/sweep-program-reuse.test.ts"
  - "packages/front/test/switch-clause-exits.test.ts"
  - "packages/front/test/t-p5-15-effect-version-policy.test.ts"
  - "packages/front/test/t-p5-17-effect-sequential-assumption.test.ts"
  - "packages/front/test/t-trk-49-map-read.test.ts"
  - "packages/front/test/tag-of-the-target.test.ts"
  - "packages/front/test/thrown-type-long-chain.test.ts"
  - "packages/front/test/ts-nocheck.test.ts"
  - "packages/front/test/type-arguments-inferred-once.test.ts"
  - "packages/front/test/type-decl-spans.test.ts"
  - "packages/front/test/type-map-checkpoint.test.ts"
  - "packages/front/test/unbuilt-class-initialiser.test.ts"
  - "packages/front/test/unchecked-index-names.test.ts"
  - "packages/front/test/unchecked-index-uses.test.ts"
  - "packages/front/test/wider-record-literals.test.ts"
  - "packages/front/test/wider-record-parts.test.ts"
  - "packages/front/test/write.test.ts"
  - "packages/front/test/empty-list-below-an-operator.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-477 — A small program of a test costs what it asks, not what the library costs

> **Filed 2026-12-28T06:51Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order (the dearest test files first).

## Goal
A test that writes many small programs pays once for what they share, and gives the same answers to the same questions.

## Why
When nearly all test files run, 50 of about 970 take 55 % of the processor time. In `module-state-doubt` 108 of 125 processor seconds are the TypeScript checker, for 271 programs of a few lines. Measured on 2026-12-28 (processor seconds, whole process tree, the machine busy):
- One opening of a one-line program with the default library: 0.53. With `skipDefaultLibCheck`: 0.22. Without `DOM` in `lib`: under 0.10. 85 test files write a `tsconfig.json` without the option; run all together they cost about 3,600.
- Those tests make a new directory per program, and the kept checker process (T-P6-383, T-P6-393) serves one directory only. One process for all of them parses the library once: 40 different programs gave the same 40 results.
- Both, on seven real files, every row green, today against both: `module-state-doubt` 162 → 34, `internal-error-sweep` 113 → 52, `alias-chains` 80 → 53, `ts-nocheck` 42 → 11, `foreign-calls-in-cycles` 40 → 30, `kept-functions` 32 → 20 (only the process), `scale-sweep` 238 → 216. These trials used `skipLibCheck`.

T-P6-393 found that a shared process saves about 13 % for different programs. The check of the library, which every program repeated, probably hid the rest.

## Read first
- `packages/front/test/support/kept-checker.ts`, the logs of T-P6-383 and T-P6-393.

## Instructions
1. `skipDefaultLibCheck`, never `skipLibCheck`: the second hides an error in a `.d.ts` of the test itself. Four kinds of wrong program (an own `.d.ts`, a wrong merge with a library interface, two clashes of a global) give the same errors with the first as without it.
2. The kept process serves programs of several directories. The program before is closed when the next one is open, so that the parsed library stays. The same project twice in a row is a case of its own: closed and opened in one step it comes back empty.
3. For every file moved: the TSIR, the outcomes and the errors of every program, before and after, are equal byte for byte. A file where one differs stays as it is.
4. First the files of the front end, by cost. Then the files of `cli` and of `tests/` that open small programs, with their own touches. Then the four `lower-panic` files (about 650 together), which use the kept process already: say what they repeat.
5. No row goes away.
6. No program sees anything of the one before: the programs of a file also in reverse and in a shuffled order; a row where a program declares a global of its own, and the next must not see it.
7. A guard: a test of the front end that writes its own `tsconfig.json` without the shared helper turns red, but for a short list with reasons. At least one test checks the library in full. The files that had `skipLibCheck` move too.

## Acceptance criteria
- [x] The same rows as before in every file, by name (compared by the reviewer: one renamed on purpose)
- [x] The comparison of instruction 3, with the number of programs
- [x] A row for two directories in one process, for the same project twice, and for a changed file; `TSL_TEST_FRESH=1` still gives each its own process
- [ ] Hand mutants of the changed lines of `kept-checker.ts`: not run, owed in T-P6-452
- [x] Processor seconds of each file before and after (below; `scale-sweep` in the trial only)
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- What the product asks the checker for a user's project.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T07:42Z · obj-O3-375 · claimed → review (the front end's tests; `cli`, `tests/` and `lower-panic` are later slices)
- **What changed:** `support/program-config.ts` writes the configuration of a small program, with `skipDefaultLibCheck`. The kept checker process serves the programs of every directory; `shareChecker()` at the top of a file gives it to all programs of the file. Tests and their helpers only, nothing of the product.
- **Found on the way, on main too:** the kept process of T-P6-383 did not see a file that was ADDED to or REMOVED from a project it had opened before, and my first form did not see a changed text of a project opened earlier. "Everything may have changed" makes the process read the texts again, but not the list of files; naming the configuration does. The new rows change the text, the inherited configuration, an import that appears and goes, and the list of files, for the same project at once and after another one.
- **Comparison:** 1,203 different programs, copied while the unchanged tests opened them. Each alone with the configuration of its test, against one shared process without the check of the library, in order, in reverse and shuffled: errors, outcomes and TSIR equal byte for byte, 0 differ. 44 of them are refused or have errors. Left out of the comparison: the content hash and the entry of the option itself, which must differ. Every program was put at the same path. Not in it: `scale-sweep`, `checker-memory`, and options that a test gives to the extraction beside the configuration.
- **Stricter than before:** the files with `skipLibCheck` check their own `.d.ts` files now. `front-hygiene` keeps it: it loads the declarations of the `typescript` package, which have errors.
- **Guard** (`program-config.test.ts`): a file of the front end's tests that writes a configuration itself is red; four are on the list, each with its reason. The same file checks the library in full once, and shows five kinds of wrong program with the same errors either way.
- **Processor seconds**, each file alone with the tracer, whole process tree, busy machine: 71 files 1,048 → 716, and `module-state-doubt` 162 → 30. The largest: `module-state-chosen-this` 110 → 49, `internal-error-sweep` 106 → 40, `alias-chains` 92 → 47, `generic-union-mapped-once` 78 → 17, `ts-nocheck` 37 → 9, `kept-functions` 37 → 19, `mutation-specs-effects-specs` 26 → 7. Five files looked dearer; measured again three times in turn they are not. Most small files do not change.
- **Tests:** on the base before the rebase all moved files green, 2,886 and 2,511 rows in two runs (one row was red first: that file runs a panic sweep, which takes the kept process itself, so it does not call `shareChecker`). Five files with `TSL_TEST_FRESH=1`: 213 rows. After the rebase: types, `sweep-program-reuse`, `program-config`, `module-state-doubt`. The others have not run on this head.
- **Open:** the hand mutants of `kept-checker.ts` (the owner's answer).

### 2026-12-28T07:57Z · obj-O3-375 · review → review (the guard, on the reviewer's finding)
- **Found by the reviewer:** the guard saw a configuration only where it is written in the call of `JSON.stringify`; 12 of 16 other forms passed.
- **Now:** the balanced calls of `programConfig(…)` are taken out of the text, and any other written `compilerOptions` is red. So a file that uses the helper once and writes another configuration by hand is seen too. The forms of the review are rows. What is still not seen stands in the comment. `write.test.ts` came onto the list: a TSIR document.
- **By the reviewer:** all rows compared by name (14,528 before, 14,548 after; one renamed on purpose, 21 new).
- `program-config.test.ts`: 26 of 26; types.

### 2026-12-28T08:01Z · obj-O1-rev-430 · review → done
- Did: independent review at cc95adb79; the difference to 28862880e (the guard) read whole.
- **Owed: hand mutants of kept-checker.ts not run, owed in T-P6-452.** The comparisons below judge what the shared checker does today, not whether its tests notice a later fault. The coordinator decided that the task lands with that box open.
- Acceptance, by the reviewer: on cc95adb79 the 53 files that call `shareChecker` and eight more → 61 files, 4,245 passed; on 28862880e `program-config` → 26 passed. `pnpm check`: deferred to the sentinel (§9.2).
- Tree: 7bfe42faafcda0d5019a5532df675c203ff5780d; base b39eca05f.
- Baseline-only: no
- Probes:
  - 56 programs that differ by library, module kind, `package.json`, dependency, links, `paths`, globals or a broken configuration, one whose reader throws and one before which the process is killed; in order, reversed, twice each and in four shuffles, in one directory and over five. 896 comparisons with the program alone: in one directory none differs; over five only the name of the directory, in the content hash and in one message.
  - 30 programs with and without `skipDefaultLibCheck`: the same errors. The front end reads the errors of the project's own files only, so it never showed one inside the library.
  - The row names of `packages/front/test`, collected by running the files, on b39eca05f and cc95adb79.
- Regenerated artifacts: none
- Flakes: none
- Deviations: the guard does not see every form; its comment names what is left.
- Open: the hand mutants, T-P6-452.
- Next: front-end tests that other branches add must use `programConfig`, or the guard is red at the landing. The product starts a checker for each opening and closes it, so the fault with added and removed files needs no entry.

### 2026-12-28T16:47Z · obj-O3-375 · done, the owed hand mutants of `kept-checker.ts`
- Did: six rows, new or stronger, in `sweep-program-reuse.test.ts`; one line less in `support/kept-checker.ts`.
- Probes: 18 mutants, one at a time, each in a fresh closed box (no network, no other program, 16 probes before each start), as the user allowed for these alone. The rows as they were caught 10. Not caught: k1, k6, k8, k9, k12, k16, k17, k18.
  - k6 (the last snapshot goes too early), k9 (an inner program takes the kept process), k12 (the process stays in use), k16 and k17 (`shareChecker` does not end it, or does not share), k18 (a new process does not end the one before): each has a row now, and is red with it, again in the box.
  - k1, the call that cleared the nodes: covered by the lines beside it, and taken out. The closed project hands nothing on, and the last snapshot releases the rest before the next program asks for a file. The reviewer asked the checker process itself, with six sequences of projects.
  - **k8 open**, the switch for a run without reuse: by reading red in `extract-cache.test.ts`, "no program is opened in the kept checker"; not run. The user is asked.
- Acceptance: both test files without a mutant, in the box → 28 of 28. By the reviewer: sweep-program-reuse and extract-cache → 52 of 52.
- Review: approved by obj-O1-rev-430 at 3b1f15324, the line of k1 included.
- Open: k8. `clearSourceFileCache` has no caller any more; it can leave the type `CheckerProcess` when somebody has `tsapi.ts` open.

### 2026-12-28T17:38Z · obj-O3-375 · done → done, the rows for the kept checker landed with T-P6-524 (2d0ac4fe9); why `--without f78d177cf`
- The gate named f78d177cf as an earlier landing that may not be whole. It is: its one change (`programConfig` in `empty-list-below-an-operator.test.ts`) stands on main as it was made, and this branch does not touch that file.
- What differs is `kept-checker.ts` and `sweep-program-reuse.test.ts`, changed on purpose here: the call of `clearSourceFileCache` is gone and rows were added (review of a868d9042a7000864).

### 2026-12-29T18:45Z · obj-O3 (a091-successor-2) · done → done, k8 is caught
- **Allowed by the user** on 2026-12-29 at about 18:35, passed on by the coordinator, who had asked for the hand mutants of T-P6-447, 452 and 477 inside the closed box and of T-P6-524 in a work folder of its own, and for nothing beyond that.
- **The box** is the one written in T-P6-452. Its check without a mutant came first: all six lines hold, 52 of 52 tests.
- **k8**, `if (!reuse()) return` taken out of `keepCheckers`: killed by `extract-cache.test.ts`, "no program is opened in the kept checker" (1 started and 2 opened, in place of 0 and 0). No row was needed. Nothing is open here.
