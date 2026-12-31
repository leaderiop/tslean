---
id: T-P6-781
title: "The setup of every test file loads the whole translator, and a recorded door at translate does not pay"
phase: P6
lane: process
status: done
owner: obj-O3
claimed_at: 2026-12-31T12:14Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/defects.ts"
  - "packages/translate/src/defect-log.ts"
  - "packages/translate/test/support/no-defects.ts"
  - "packages/translate/src/translation.ts"
  - "packages/translate/test/a-defect-refuses-one-declaration.test.ts"
  - "packages/cli/test/support/verify-run.ts"
  - "tests/import-layers-translate.test.ts"
  - "tests/tests-of-packages.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-781 — The setup of every test file loads the whole translator, and a recorded door at `translate` does not pay

> **Filed 2026-12-31 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order: the design first, no code. No open task of O7 fits.

## Goal
A change of the translator runs no test file that does not use the translator.

## The answer in short
- **Advice: do not build the door.** Counted over the last twenty landings it saves about 4 % of the running time of all suites with the small exports, and about 3 % without them. Over sixty landings it is 1.5 % and 1 %. The bar was 5 %.
- **Do this instead:** `packages/translate/test/support/no-defects.ts` is a setup file of every test file (T-P6-464). For one array, `defectLog`, it loads `defects.ts`, with it `print.ts`, `refusal.ts`, `names.ts` and `packages/tsir`. So a change there runs all 1,271 test files again, those of front, tsir and smt too. With the array in a module that imports nothing, that ends. It saves 6.5 % over the twenty landings (1.9 % over the sixty) and needs no rule that can be wrong.

## The count
From the newest record of each of 1,271 test files (30,831 s of running time together), against what each landing changed. A file runs when a path of its list changed. In seconds of running time; `vitest.config.ts` is left out, since its rows are judged one by one.

| | 20 landings | 60 landings |
|---|---|---|
| all that ran | 396,976 | 1,273,831 |
| after the split of `defectLog` | 371,209 (−6.5 %) | 1,249,220 (−1.9 %) |
| of these, run for `packages/translate/src` alone | 30,716 | 37,723 |
| … and reach a changed module only through `translate` | 18,476 | 23,420 |
| … or through the small exports too | 26,827 | 31,792 |

- **The last two rows are a ceiling: they take every answer as unchanged.** ae1bee9ebdd48c5d7 compared the translations of 676 programs for T-P6-770 and T-P6-774: 78 of 105 cli files, 62 % of their time, had known programs and only equal answers. The others have no key, an extraction that cannot be asked again, or no known program. With that share for all suites, less about 270 s for each landing to ask again, about 15,600 s are left of 371,209 (4.2 %), and about 10,400 s (2.8 %) with `translate` alone.
- **It is rare.** Only 4 of the 20 landings have such files at all, and T-P6-770 and T-P6-774 hold 24,000 of the 26,827 s. The others change the front end, `packages/tsir` or the Lean library as well.
- **Which other suites gain** (ceiling with the small exports, 20 landings): cli 18,559 s, translate 3,188, front 1,908, tests 1,442, features 1,071, drt 649, smt and tsir nearly nothing. The tests of translate gain little, for most of them take inner modules directly.
- **Limits of the count.** The lists are those of today, so older landings are less exact. It is running time, not processor time: for cli and front the last large gate used 0.7 s of processor time for each second, for the others I have no sound factor. The share of 62 % is of the cli suite and of one run of it. That the small exports give equal answers was not compared, apart from the source maps.

## The door, as it would be
1. **Note.** `translate` looks for a function that notes, as `extract.ts` does. A note holds the hash of the input (all modules, the root, `gaveUp`) and the hash of the whole answer: files, outcomes, oracle, refusals and what was added to `defectLog`, by `canonicalText`. The input itself is kept once by its hash, so that asking again needs no front end. The small exports (`servicesOf`, `leanRootProblem`, `reachedDeclarations`, `buildSourceMap`, `renderSourceMap`, `declarationsAt`) get the same.
2. **Ask again.** When only `packages/translate/src` changed, each noted input is asked once for a change. The test file runs when an input is missing, an answer differs, throws or passes its limit, or holds something that has no text (a function, a class).
3. **Reached by anything else.** All doors stand in one module, and whoever outside takes another module of the translator takes it beside the doors. Can the record see that for certain?
   - **A subprocess:** yes. The tracer sees that a process opened the translator, and a process without notes has no answers, so the file runs. A hook of Node's loader in that process names who loads what, computed paths too.
   - **A module that is only loaded:** that it was loaded, yes. What loading it did to the process, no: a changed line at its top can change a global and give the same answers. That needs a rule that such modules have no effect at the top.
   - **The process of the test itself:** no. vitest loads the modules there and not Node, so the tracer sees the file and not who asked for it. Today this is read from the text of the imports, which has known gaps. Certain would be a plugin in vitest, or V8's coverage for each call outside a door, and coverage does not see a constant that is read (`DEFAULT_LEAN_ROOT`, `LEAN_IDENT_TOKENS`).
   - **Threads:** no. The tracer does not tell them apart; the front end has a list by hand for that.
   - **Time, memory, being ended:** only by looking for words in the test, as the front door does.
4. **When most answers do change,** a landing pays for asking and for the runs too: for the 676 programs 42 to 69 s, about 107 s of processor time, and two programs took longer than 25 s each. That is little beside a cli suite of 7,953 s. The notes cost every run, also without such a landing; for the front end that was 0.1 to 0.7 %.
5. **The net of T-P6-749** runs every test file without reuse within 36 hours and compares it with its record. It finds a wrong reuse when the file is red now, or has other counts, and then the reuse is off and the sentinel stops. It finds it after the landing. It does not find a wrong reuse whose file is still green; that one does no harm on that day. Records that stand by a door would have to go first in the net.

**What speaks against it beside the number:** the same rule for the front end was dropped yesterday (T-P6-580). By then 39 of 42 noted runs had something against them. Its shadow mode still counts, and says today: 371 runs after a change of the front end alone, 75 could have been asked, 70 of these would have stood, none wrongly. So four of five runs were out of its reach. Point 3 leaves three things that no record sees for certain, and what they miss is a test that should have run.

**What would change the advice:** ten landings in a row of which more than half change `packages/translate/src` and nothing else that the cli files read.

## Plan
1. `packages/translate/src/defect-log.ts` holds `defectLog` and imports nothing but the type. `translation.ts` and `no-defects.ts` take it from there.
2. A row in `tests/tests-of-packages.test.ts`: what the setup file reaches by imports is that one module of `packages/*/src`. Red with the setup file of today.
3. The guard of T-P6-464 is as strict as before: the array is the same object, and a test file that never loads the translator can have met no defect.
4. **The other shared modules** (the coordinator's order of 2026-12-31: the same look, in this task, only where one import takes a whole package for one small thing). For each module of `test/`, `tests/` and `scripts/` that at least eight test files use, and each of its imports of a package: what would the landings have run less without it? Counted after step 1.

   | import | files that need it for nothing else | 20 landings | 60 landings |
   |---|---|---|---|
   | `packages/cli/test/support/verify-run.ts` → `verify.ts` (`runVerify`, for `verifyInProcess` alone) | 21 by their imports, 2 when measured | 1,113 s, 0.3 % | 1,855 s, 0.15 % |
   | `translate/test/support/lean-probe.ts` → `translation.ts` | 109 | 741 s, 0.2 % | 1,462 s, 0.1 % |
   | `front/test/support/extract-cache.ts` → `extract.ts` | 64 | 392 s, 0.1 % | 2,031 s, 0.2 % |
   | `translate/test/support/recorded-program.ts` → `packages/tsir` | 17 | 386 s, 0.1 % | 772 s, 0.1 % |
   | every other one | | below 0.1 % | below 0.1 % |

   Only the first is cut: `verifyInProcess` loads the command when it is called. A record lists such a module when the run opened it, and each file is measured in a process of its own, so the files that call it keep it on their list. `verify.ts` itself stays on every list, for Vite asks about the target of each `import("x")`; what lies behind it does not, and the numbers above count that.

   **Corrected on 2026-12-31, after measuring all 21 files:** 19 of them really run the command, in a process of their own or by `verifyInProcess`, so their lists stay as long as before. Only `walled-build` (156 s) and `build-store` (3 s) got shorter ones. The count had taken away what a file reaches by its imports, also where its run opened it; it had said 1.9 % and 1.0 %. The rows below the first have the same fault, so they are upper bounds. The cut stays, since it is one line.

   **The first cut has the same fault, in 45 files.** With their lists kept whole it saves 5.2 % over 20 landings (398,127 → 377,488 s) and 1.6 % over 60 (1,279,675 → 1,259,036 s), counted on the landings up to today, and not the 6.5 % and 1.9 % above. `scripts/lib/leftovers-setup.mjs`, the other setup file, takes nothing of a package. A gate chooses its files as before; that they need not run, only the record says.

## Acceptance
- [x] In the record of a test file that takes only a folder from `verify-run.ts`, no module of the translator but `defect-log.ts` and none of `packages/tsir`; in the record of one that calls `verifyInProcess` they are there
- [x] `packages/cli/test/a-defect-is-loud.test.ts` and `packages/translate/test/a-defect-refuses-one-declaration.test.ts` green; a test that meets a defect and does not ask for it is still red
- [x] The new row, red before and green after
- [x] In the record of a test file of front, tsir and smt no source of `packages/translate/src` but the new module
- [x] The time of one short test file alone, before and after: loading `defects.ts` in a bare Node took 0.5 s of processor time, in vitest it is not measured

## Out of scope
- The door at `translate`, unless the coordinator decides otherwise
- The front end's own notes, which go with T-P6-728

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

## Handoffs

### 2026-12-31T12:43Z · a091-successor-2 · claimed → review
- Did: `defectLog` stands in `packages/translate/src/defect-log.ts`, which imports only a type; `translation.ts`, `no-defects.ts` and one test take it from there. `verifyInProcess` of `packages/cli/test/support/verify-run.ts` loads the command when it is called. Two rows in `tests/tests-of-packages.test.ts`: what the two setup files take of a package, and what `verify-run.ts` takes when nobody calls it.
- No door at `translate`: agreed by the coordinator, 2026-12-31. The page above stays as the reason.
- Red before, with the old `no-defects.ts` and `verify-run.ts`: the setup file reached 49 modules of the packages, `verify-run.ts` 259.
- The records, in sources before → after. smt `bindings`: translate 5 → 1. tsir `base-type`: 5 → 1. front `absent-receivers`: 5 → 1. cli `build-store`: translate 143 → 1, tsir 44 → 0, cli 55 → 19. cli `walled-build` as `build-store`: translate 1, tsir 0, cli 21. The other 19 files that had looked like a gain run the command and list all of it as before.
- A defect that a test does not ask for is still red: shown once with a throwaway test file, which is not committed (1 red, 1 green).
- Time of one short file (smt `bindings`, three runs each in vitest): processor time in user mode 2.6 to 2.8 s before, 2.4 to 2.6 s after. No gain worth naming: that file loads `packages/tsir` itself. The gain is in what need not run.
- Calculated gain: 5.2 % of the running time over 20 landings for the first cut, 0.3 % for the second (60 landings: 1.6 % and 0.15 %). An earlier count said more for both; what was wrong with it stands in the plan above. The counted one follows after the next landings.
- Acceptance, on 03115f77d: the gate parts `static-steps`, `source-readers`, `guards` and `source-rows` green; 660 tests in 33 files, all run alone, none reused (17 of the files on the same code after a rebase). 11503e1b7 is that code on newer commits of main.
- `static-steps` was red once: a type error in the new row. The row says the type now, since a change of `test-record.mjs` would end every record.
- Not run: `pnpm check`, no gate of the merged tree, and 9 of the 19 test files that call `verifyInProcess` (10 ran).
- Tree: 11503e1b7 before this entry; base 5b066adc6
- Baseline-only: no
- Probes: none
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: 11503e1b7
- Deviations: none
- Open: 1. The counted gain, by obj-O3 after the next landings.
- Next: review, then landing place 2. The first landing runs every test file once more, since the setup file is on every list.

### 2026-12-31T13:09Z · obj-O1-rev-430 · review → done (head 48e45f915)
- **Verdict:** approved. One small thing may follow later (below); it does not block.
- **The guard is as strict as before.** `translation.ts` and the setup file take the array from one module, so it is one object. I planted an error in one emission, in a throwaway test of `packages/translate` and in one of `packages/cli`, both through `@ts-lean/translate`: each was red with "a test met an error of the translator and did not ask for it". The tests are not committed.
- **Loading the command inside the call:** a record follows an `import()` only when the run opened its target, and the run is in a process of its own. Whether `verifyInProcess` is called is decided by files that are on the list. No test file that calls it resets modules, fakes the clock or changes the folder, and no source of a package reads the environment into a constant as it is loaded, so the later loading changes nothing that a test sees.
- **Run by me on this head, each file alone through `low.mjs`, all green:** `tests-of-packages`, `import-layers-translate`, `a-defect-refuses-one-declaration`, `a-defect-is-loud`; the eight callers of `verifyInProcess` that do not load the command at the top themselves: `lean-wall-reach`, `walled-build-twice`, `walled-build-without`, `verify-shipped-build`, `compiled-fixpoint`, `kept-library`, `list-with-a-hole`, `two-numbers`, and `lean-wall`, which does; the static steps and the guard part of the gate.
- **With T-P6-630:** a trial join has no conflict and no type error.
- **May follow:** T-P6-630 gives `staticImports` its types. Then `opened as null` in `tests-of-packages.test.ts` and the comment above it ("The script has no types") are needless. Without the cast the types are green too (tried on the join).
- **Not run:** `pnpm check` (the sentinel, PROTOCOL §9.2). Whole suites: in the gate. The gain is calculated and not measured, as the author says.

### 2026-12-31T20:06Z · a091-successor-2 · note: the effect in the first landing of the translator
- The gate of T-P6-766: 105 test files did not have to run. Their records add up to 529 s. The front end was changed too, so most of the front tests ran.
