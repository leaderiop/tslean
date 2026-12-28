---
id: T-P6-464
title: "A defect of the translator in one declaration ends the run for the whole program"
phase: P6
lane: translate
status: done
owner: obj-O5
claimed_at: 2026-12-28T04:52Z
size: M
priority: normal
depends_on: [T-P6-462, T-P6-459]
human_gate: null
touches:
  - "packages/cli/src/lean-comparison.ts"
  - "packages/cli/test/a-defect-is-loud.test.ts"
  - "packages/cli/test/analyze.test.ts"
  - "packages/cli/test/lean-comparison.test.ts"
  - "packages/translate/test/support/no-defects.ts"
  - "packages/translate/test/support/planted.ts"
  - "spec/components/010-smt-analyzer.md"
  - "packages/translate/src/translation.ts"
  - "packages/translate/src/funs.ts"
  - "spec/changes/CCR-EL-491.md"
  - "packages/translate/src/refusal.ts"
  - "packages/translate/src/defects.ts"
  - "packages/translate/src/index.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/effect-types.ts"
  - "packages/translate/src/lean-key.ts"
  - "packages/translate/src/expr/type-relations.ts"
  - "packages/translate/src/model-run/statements.ts"
  - "packages/translate/test/call-callee-guard.test.ts"
  - "packages/translate/test/concatenation-of-many-parts.test.ts"
  - "packages/translate/test/mutation-emit-translation.test.ts"
  - "packages/translate/test/mutation-emit-types.test.ts"
  - "packages/translate/test/mutation-expr-s06.test.ts"
  - "packages/translate/test/mutation-model-run-stmts.test.ts"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/src/lean-names.ts"
  - "packages/translate/test/emission-throw-sweep.test.ts"
  - "packages/translate/test/a-defect-refuses-one-declaration.test.ts"
  - "packages/translate/test/support/**"
  - "packages/cli/src/corpus.ts"
  - "packages/cli/src/commands/translate.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/src/pipeline/defects.ts"
  - "packages/cli/src/pipeline/target.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/src/pipeline/oracle-build.ts"
  - "packages/cli/test/**"
  - "spec/README.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "vitest.config.ts"
  - "scripts/gen-corpus-lean.mjs"
  - "scripts/gen-loop-examples.mjs"
  - "scripts/check-corpus-sourcemaps.mjs"
  - "scripts/tsl-census-e2e.mjs"
  - "scripts/tsl-census-generality.mjs"
  - "scripts/lib/output-worker.mjs"
  - "tests/compare-outputs.test.ts"
  - "docs/cli.md"
  - "tests/import-layers-translate.test.ts"
  - "tests/tsl-census-e2e.test.ts"
  - "scripts/lib/gate-rules.mjs"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-491
---

# T-P6-464 — A defect of the translator refuses the declaration it is met in, and says so loudly

> **Filed 2026-12-28T03:10Z under PROTOCOL §16** by obj-O5, on the coordinator's order, after T-P6-462.

## Goal
An internal error while one function or constant is emitted refuses that declaration with a code of its own, `TSL-E599`, and its users with `TSL-E507`. The rest of the program is translated as if the declaration were refused for any other reason. Nobody can overlook the code.

## Why
`attempt` in `translation.ts` catches a `TranslatorRefusal` alone. T-P6-462 repaired a throw that a well-typed program reached: one literal, and no declaration of the program was translated.

## Read first
- D-05 (`.tasks/decisions/D-05-translator-linking.md`), "Error modes of `translate`", and its line of T-P6-464
- T-OUT-08: the table of the throws, its correction of T-P6-462, and its decision of no containment, which this task replaces for the emission
- `packages/translate/src/translation.ts` (`attempt`, `emitModule`)

## Instructions
1. One behaviour everywhere: no option, so the tests run what the users do. The test helpers fail on `TSL-E599` by default; a test that wants the code asks for it by name. `emission-throw-sweep.test.ts` expects the code.
2. Loud: on standard error by itself, an exit code that is not 0 also where refusals are allowed, and in the report file. `verify --gate` and `drt` fail on it. The message says that it is a defect of ts-lean and not of the program, and holds the text of the error.
3. What a throw leaves behind (names taken, shapes and helpers begun, caches filled) does not change the rest. Where the state cannot be rolled back, the run ends as today.
4. A stack overflow (`RangeError`) is one of these errors if point 3 holds for it as well; else it ends the run.
5. Not covered, each ends the run as today: the types (`emitTypes`, `collectShapes`), the codecs, the oracle, the passes before the emission (`atKnownVoids`, `atHeldTypes`, `indexProgram`), the layout, the link and the assembly.

## Acceptance criteria
- [x] A sweep: each emission of the corpus throws once, at several depths; what is left is the text of the program in which that declaration is refused by hand
- [x] The same sweep with a `RangeError`, or the run ends for it
- [x] `translate`, `verify`, `verify --gate`, `drt` and `report` on a program with the code: the text on standard error, the exit code, the report
- [x] A test helper that meets the code fails; a test that asks for it by name does not
- [ ] The front end's overflows have the result of point 4 (asked for by the owner of that slice)
- [x] compare-outputs: no program changes
- [x] Hand-applied mutants of each new branch are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The parts of point 5.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T05:40Z · obj-O5 · handoff (review)
- **Tree:** branch `tsl/O5-a-defect-refuses-one-declaration`, worktree `../tsl-O5-intersection-narrows-a-field`, code 5e0f387a8, tree 0dfd95115e95ee601899c070f4d383497233a954, on T-P6-462 at fe51a21c0. Spec: CCR-EL-491, EL-COMP-008 1.137, EL-COMP-010 1.14, `spec/README.md` 1.457 (to renumber at the landing).
- **Rule** (`translate` in `packages/translate/src/translation.ts`): an error that is no refusal, met while a function or a constant is emitted, ends the pass. The program is translated again from its modules, and the declaration is refused `TSL-E599` at once. Every table hangs on the index of one pass, so nothing the error left half done is read, and no place has to roll anything back. The few tables that hang on a node of the program (`flowsOf`, `constLocals`, `siteOf`, the spelling of a union) are filled in one step, when their answer is complete.
- **A stack overflow** is treated alike. Its refusal says that it was the stack, that this is not a missing feature and that another machine may translate the declaration. What is kept takes no translation with the code: the committed corpus and loop examples, the source maps, both censuses, the store of compare-outputs (`withoutDefects`, and the worker's own throw).
- **Many of them:** each costs a part of a translation. Measured on the corpus ten times over (520 modules, 1980 functions and constants, 6.2 s): 20 errors spread over it took 39 s. The 21st ends the run and says so. I did not go on in the same pass to collect more: a later throw could be one that the first caused, and would refuse a sound declaration.
- **Loud** (`packages/cli/src/pipeline/defects.ts`): `translate`, `verify`, `drt` and `analyze` say each on standard error and end with exit code 4, whatever else they found. The translation step of `verify` fails at the declaration, in the report too, so `report` and the gate fail with it. `drt` compares nothing.
- **Two places took an error for an answer** and would have hidden a stack overflow:
  - `leanKey` caught everything and answered "no Lean type", so two equal types counted as different. It catches nothing now.
  - The reference run of a constant ran a `finally` after any error, and what that threw took its place.
- **Acceptance:**
  - [x] The sweep. An emission reads and fills tables from its first step to its last; the nth of those operations throws, after it is done, at the first, the last and two places between. Compared is the whole result with that of the program read anew, in which the declaration is refused `TSL-E500` as soon as it has its names. All of the corpus and the 417 recordings that hold a program (17 are of a project the front end refused), up to 12 declarations of each recording, all of the corpus: 14336 throws, none with a difference.
  - [x] The same with a `RangeError` (the odd shards). The permanent test does both on three modules of the corpus and what they import, at five places of each emission, with a real overflow.
  - [x] `packages/cli/test/a-defect-is-loud.test.ts`: the four commands, `verify` with and without `--gate`, the oracle of a program, three scripts. `report` is not run there: it fails on a `verify` report whose verdict is `fail` (`report.test.ts`).
  - [x] `packages/translate/test/support/no-defects.ts` is the setup of every test file: a test that meets the code and does not ask for it by `defectsOf` or `defectMet` fails. Nine rows of five files expected the throw and ask for it now.
  - [ ] The front end's overflows: the owner of that slice has not asked yet. The result for it: a fresh pass makes an overflow as harmless as any other error, where everything the pass filled hangs on the pass.
  - [x] compare-outputs against fe51a21c0: 0 of 653 programs changed.
  - [x] Mutants: 29 by hand (`scripts/hand-mutants.mjs`), 29 killed (17 more below). One survived the first round and three had no answer; each has a test now.
  - [ ] `pnpm check`: at the landing.
- **Checks:** the 213 test files that build a program by hand, 3010 passed. Steps 53, 60, 70, 74, 79 exit 0. The five spec checks pass. After these runs only the wording of the overflow's refusal changed; its tests and steps 60 and 70 ran again.
- **Known limits:** point 5 of the instructions. A codec, a type or the oracle that throws ends the run as before.
- **Not run:** the gate, a whole package suite, the DRT mutation run, Stryker.
- **Added after the first head sent to the review:** the guard in `scripts/tsl-census-generality.mjs` did nothing: it threw inside a `try` that took any error for "nothing translated". `translationsOf` takes only the refusal of a whole project for that now, and any other error ends the census. The test runs it on a program with an error of the translator, a sound one, a missing one and a refused one.
- **Added after the first review** (a868d9042a7000864): an error that ends the translation, a defect too many or an error outside any declaration, was exit 0 and silent in `analyze`, "TSIR refused" in `verify`, and exit 1 in `translate` and `drt`.
  - `translating` (`packages/cli/src/pipeline/defects.ts`) is the one call of `translate` in the CLI. Whatever becomes of the error, the command says it once on standard error and ends with 4.
  - It stands on T-P6-459, which lands first. Its line and its `translatorFailure` stay, and the line goes to standard error. The analysis goes on, without the Lean side. A program refused as a whole keeps its line and exit code 0. A row for each.
  - Tests: `translate`, `verify` with and without `--gate`, `drt` and `analyze`, each with 21 defects and with one error outside any; `analyze --bench` with the second. Mutants: 17 more, all killed; one of them showed a needless condition, which is gone.
  - Spec: EL-COMP-010 1.14 §7. 22 test files of the commands, 498 passed; steps 53, 60, 70, 74, 79, 84 exit 0.

### 2026-12-28T06:43Z · obj-O1-rev-430 · review → done
- Did: independent review. The first design at dddf48023 and 51f761807; the difference to 06de81ebc read whole in `packages/cli/src` and the spec, and the commands run again on 06de81ebc.
- Acceptance, by the reviewer on 06de81ebc: `a-defect-is-loud`, `analyze`, `lean-comparison` → 102 passed. By the author: 22 test files of the commands, 498 passed. `pnpm check`: deferred to the sentinel (§9.2).
- Tree: 5156e9a21e8504901f1871fbb3d805127a1106cd; base: three picked commits of T-P6-459, which lands first.
- Baseline-only: no
- Probes:
  - Real commands on two projects with an error planted in every declaration, one planted outside any, and none. `analyze` with and without `--bench`, `verify` with and without `--gate`, `translate` and `drt`: each planted run ends with 4 and says so on standard error, and no run without a plant says it.
  - The sweep on dddf48023, which has not been repeated on this head: 417 programs, 2,130 declarations, 15,764 throws (2,938 in a `finally`, 46 in a `catch`); the rest of the program never differs. Its controls were red.
  - On dddf48023 with the real Lean: no theorem of a refused declaration or of its callers was PROVEN.
  - The author's mutants were not repeated.
- Regenerated artifacts: none by the reviewer
- Flakes: none
- Deviations: `check-ccr` prints four entries that are registered and not cited, which came with T-P6-459 from a newer main; to be seen again at the landing.
- Open: none
- Next: at the landing, compare the changed lines with 06de81ebc; new revision numbers of the spec.

### 2026-12-28T11:20Z · obj-O5 · done (moved onto the joint branch; the resolution waits for the reviewer's yes)
- Did: the commits stand on f287cabf3 (`tsl/joint-292-459-486`), branch `tsl/O5-464-on-the-joint`. The rule is the reviewed one; what the joint branch brought is settled as follows.
- **`leanKey` catches nothing** (settled with obj-O1-rev-401 and a6d5d3ccf06a634c7). What T-P6-382 needs, a type without a canonical form, is no error there: `sharedType` answers it itself.
- **The first emission of a function** (`probe` in `packages/translate/src/funs.ts`, from T-P6-358) took any error for "nothing is asked". It takes a `TranslatorRefusal` for that now, which the second emission meets again, and lets every other error out. New row in `a-defect-refuses-one-declaration.test.ts`: an error at each operation of a function that is emitted twice refuses it with `TSL-E599`. The bare catch in place of it: killed by that row, and by no older one.
- `analyze`: the end of T-P6-459 (`leftEnded`) runs inside `failingOnDefects`. `scripts/check-corpus-sourcemaps.mjs`: the decoded modules are translated inside `withoutDefects`.
- Checks: 17 test files on 3085d62cf, 413 passed; 11 on f287cabf3, 277 passed; `tsc` 0; compare-outputs against 3085d62cf: 0 of 697 programs changed (not repeated for f287cabf3 and the new row).
- Not run: `pnpm check`, the 14336 throws of the sweep a second time.

### 2026-12-28T12:55Z · obj-O6-rev-382 · done → done (landing)

- Done: lands together with T-P6-467; its landing entry has the checks and the changed programs.
- Second gate, on 0bd574d90: `gate-readers` red. `a-defect-is-loud`, `a-defect-refuses-one-declaration` and `unknown-questions` (T-P6-434) read the goldens; they stand in `DATA_READERS` now. The first gate could not see it: the tests had no record yet of what they read.
