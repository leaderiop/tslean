---
id: T-P6-363
title: "Translator tests read a recorded TSIR document instead of starting the TypeScript front end"
phase: P6
lane: translate
status: in-progress
owner: wf198-impl-T-P6-363
claimed_at: 2026-12-26T18:12Z
size: L
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/translate/test/support/recorded-tsir.ts"
  - "packages/translate/test/recorded-tsir.test.ts"
  - "packages/translate/test/recorded/**"
  - "scripts/record-tsir.mjs"
  - "tests/recorded-tsir-fresh.test.ts"
  - "tests/translate-front-free.json"
  - "fixtures/README.md"
  - "packages/translate/test/support/recorded-program.ts"
  - "packages/translate/test/constant-line-sites.test.ts"
  - "packages/translate/test/generic-type-declarations.test.ts"
  - "packages/translate/test/unnamed-union-across-modules.test.ts"
  - "scripts/check-extract-callers.mjs"
  - "tests/check-extract-callers.test.ts"
  - "packages/translate/test/support/node-recorded.d.ts"
  - "tests/translate-front-free-guard.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-363 — Translator tests read a recorded TSIR document instead of starting the TypeScript front end

> **Filed 2026-12-26 by the orchestrator** on the owner's instruction to apply the recommendations of the speed study first ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)).

## Goal
A test asks for the TSIR of its program and gets a committed document, named by the hash of the program and its options. The front end does not run.

## Why
241 translator test files import the front end. They hold most of the package's test time and rerun on every front-end change, although only 6 of 81 front-end tasks changed any of the 53 golden TSIR documents.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md): the target design, the order and the rules that bind this work

## Instructions
1. `recorded(program, options)` hashes the source files, the options and the names of installed declarations it needs, and reads `packages/translate/test/recorded/<hash>.json`. No recording: the test fails and prints the one command that makes it. It never falls back to the front end in silence.
2. `node scripts/record-tsir.mjs` makes missing recordings, `--all` regenerates every one, `--check` fails on a difference, a missing file or a recording nobody asks for. File names by hash mean two tasks do not conflict.
3. The freshness test regenerates all recordings in parallel parts and compares them byte for byte. It is part of the full check and of the pre-merge gate of every task that changes `packages/front`, `packages/tsir` or the TypeScript version. Without it a stale recording would make a green test a lie, so its own test plants a stale document and sees red.
4. Move three test files of different kinds as the example: one plain, one with Lean, one with several modules.
5. `tests/translate-front-free.json` lists the 241 files that still import the front end; its test lets the list only shrink.
6. A test about the step from TypeScript to TSIR keeps the front end and says end-to-end in its name; list those with a reason.

## Acceptance criteria
- [x] A planted stale, missing and unused recording each fail with a message that names the command
- [x] The three moved files give the same assertions and pass with the front end made to throw
- [x] The time of the freshness test is in the handoff, and it is under 60 s on a quiet machine
- [x] Total size of the recordings per file and an estimate for all files are in the handoff; above 50 MB, store them compressed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- Speed never costs truth: no test is removed, weakened or run less often than before, unless nothing it reads has changed.
- `touches` was derived on 2026-12-26; list files, not globs, in the claim commit (PROTOCOL §5.1), except for a directory this task creates.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:43Z · wf198-impl-T-P6-363 · claimed → in-progress → review
- Note: the assignment said "a reviewer requested changes" and that a worktree existed. Neither did: the task was `todo` with an empty log. It was worked as the new claim its notes also name.
- Did:
  - `packages/translate/test/support/recorded-program.ts`: what a request is, the hash that names a recording, how it is stored. Runs no compiler.
  - `packages/translate/test/support/recorded-tsir.ts`: the reader, `const recorded = recordings(import.meta.url)`, then `await recorded(tsconfig)`. No recording: the test fails with the command. No way back to the front end.
  - `scripts/record-tsir.mjs`: no argument (missing and unused), `<test file> ...`, `--all`, `--check`.
  - `tests/recorded-tsir-fresh.test.ts`: every recording again, compared as text, and each planted fault.
  - `tests/translate-front-free-guard.test.ts` + `.json`: the list that only shrinks. Named `-guard`, so the pre-merge gate of §9.2 rule 3 already runs it.
  - `scripts/check-extract-callers.mjs`: a test that asks for an ill-typed recording is held to its list like an importer.
  - Moved: `constant-line-sites` (plain), `generic-type-declarations` (Lean), `unnamed-union-across-modules` (three modules, Lean).
- Design:
  - The name is the sha256 of the config chain, the options, the text of every file the program can read, and `name@version` of each package it names. The files are found without TypeScript by a rule that takes too many. The writer compares them with what TypeScript loaded and refuses to record a program that read more. All 345 programs passed that comparison.
  - Each test file has a list, `recorded/requests/<package>/<test>.json`, of what it asks for. That is how "nobody asks for it" is decided without running the tests. A request off the list fails, and a whole green run that did not ask for an entry fails.
  - A program a test writes itself is `recorded(tsconfig, { root: dir })`: its recording holds its files. Other options: `onlyModule`, `keepReceiverMutation`, `illTyped`.
- Acceptance:
  - planted stale, missing, unused, damaged, misnamed: `npx vitest run tests/recorded-tsir-fresh.test.ts` → exit 0; each message is asserted with its command
  - front end made to throw (a `throw` as first line of `packages/front/src/extract.ts`, taken out again, `git status` clean): the three moved files → 3 files, 9 tests passed; control `number-predicates-interpreted` (not moved) → failed with the planted error. 4 + 2 + 3 tests as before; the diff of the three files has no assertion in it
  - freshness time: 345 programs (all 316 configs of `packages/translate/test/fixtures` and the 29 of `packages/front/test/fixtures` its tests name): `--check` 54.1 s with 8 threads at a 1-minute load of 64, 61.3 s with 12 threads at 68 to 75. Not measured on a quiet machine, which was not to be had; 54.1 s is the figure under load. The three committed ones take seconds
  - size: 27 KB for the three (2.4, 5.6 and 18.8 KB). All 345: 65.3 MB as JSON, so compressed: 4.25 MB, median 4.9 KB, largest 633 KB (12.4 MB as JSON)
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Same input for the translator: for 584 programs (all configs of `packages/translate/test/fixtures`, `packages/front/test/fixtures`, `fixtures/`), `translate()` on the front end's own objects and on the decoded recording give the same hash of files, declarations and refusals; 0 differences
- Trial of the forms of the batches, not committed: `record-map-reads` (a program of its own), `module-statements` (an installed package, `onlyModule`), `constant-initialiser-17` (ill-typed, `ProjectErrors`) moved by a mechanical edit: 16 recordings made, all green, `--check` and `check-extract-callers` green; then reverted, and the script dropped all of it
- Gates: on the rebased tree
  - `node scripts/run-check.mjs --step` with the 17 static steps of §9.2 rule 3 → exit 3, its pass, all ok
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0
  - `npx vitest run --maxWorkers=4` with `tests/*guard*`, `packages/translate/test/*guard*`, `recorded-tsir`, `recorded-tsir-fresh`, `check-extract-callers`, `vitest-projects`, `test-tree-purity`, `longest-first-order`, `suite-record` and the three moved files → exit 0, 22 files, 358 tests
  - generators: none run, no input of one is changed; whole package suites: the reviewer's (§9.2)
- Baseline-only: not applicable (no full check, §9.2)
- Probes: 57 hand-made mutants of the reader, the writer, the gate and the list; 57 killed. Seven survived a first run and got a row or a move of the check (a file outside the root, `extends` a package, patterns of `paths`, a foreign file name, an unchanged text written again, a program that cannot be recorded, a lossy document). Not mutated: the bound of 30 runs in `recordTests`, which only ends an endless loop
- Regenerated artifacts: unchanged; no source of a package is touched
- hub: none held
- Flakes: none
- Deviations:
  1. The files are `<hash>.json.gz`, not `.json`: above 50 MB, as the acceptance asks.
  2. PROTOCOL has no line yet that puts the freshness test in the gate before a merge: T-P6-376 held the file. Filed as T-P6-385. Until then a front-end task that makes a recording stale is caught by the sentinel, not before its merge.
  3. `package.json` is not changed: the command needs no alias.
- Open: T-P6-385
- Next, for the batches (T-P6-364 to 369):
  - Take out the import of the front end, add `import { recordings } from "./support/recorded-tsir.ts"` and `const recorded = recordings(import.meta.url)`; `extractTypeValid(x, { repoRoot: REPO })` becomes `recorded(x)`, `{ repoRoot: dir }` becomes `{ root: dir }`, `extractProgram(…)` becomes `recorded(x, { illTyped: true })`, `ProjectErrors` comes from the same helper.
  - Then `node scripts/record-tsir.mjs <the files>` once, and take the files off `toMove`.
  - `arriving` holds seven files of branches that were open; the last batch takes them too.
  - `literal-node-text` uses an option only the lowering has (`keepEffectComputations`), and `opaque-entries` reads the registry of the front end: end-to-end, or a new option.
  - `name-capture` walks every fixture directory, so each new fixture would need a recording from it: decide that in its batch.

### 2026-12-26T19:01Z · wf198-rev-T-P6-363 · review → in-progress (changes requested)
- Verdict: changes requested. The design and the three moved files are right. The defects below are in the code of the writer and of the name, and the batches would build on them. Base: `main` 6a5a4fea4, the branch is 0 behind.
- Findings, each reproduced:
  - [ ] **F1. A recording can hold the absolute path of the checkout or of a random directory, so it is stale everywhere else.** All 551 configs of `packages/{translate,front}/test/fixtures` recorded in two worktrees of the same commit: 549 equal, 2 differ under one name. `project-outside-root/paths-import`: any accepted program with `paths` records `compilerOptions.pathsBasePath: "/home/…/<worktree>/…"`. `mono-faults`: the message of a refusal names the file by its absolute path (TS6053). A program of a test's own differs in every run: `import * as b from "./b.js"; export const a: number = b` gives `Type 'typeof import("/tmp/record-tsir-nbll0U/program/b")'…`, then another random name, so its freshness is red for ever. `paths` is supported by `programInputs` and has a test row, but no recording of it survives a second worktree (the sentinel's). Wanted: the root is written in one neutral form, in the options and in the messages, and turned back by the reader where a test can see it; and the writer refuses a text that still holds the root or its scratch directory. Tests: a program with `paths` and a refusal that names a file, each recorded from two roots, give one text.
  - [ ] **F2. A program with files of its own is recorded in whatever surrounds TMPDIR.** The same request, the same name, TMPDIR in `/tmp` and in `<worktree>/.tmp` (the one the protocol prescribes): `import { Option } from "effect"` is refused with TS2307 in the first and accepted in the second, where the lookup climbs to the `node_modules` of the checkout; `import.meta.url` under `nodenext` without a package.json is refused with TS1470 in the first and accepted in the second, where the `"type": "module"` of the checkout counts. `checkInputs` skips the package check when `request.files` is there, and the name has `packages: []`. The test "the same text from any place" writes a package.json and imports nothing, so it does not see it. Wanted: what is read above the root is part of the request, or its place is fixed and the writer refuses a program that read above it.
  - [ ] **F3. `filesOfRoot` drops a symbolic link in silence.** `readdirSync` gives a linked `node_modules` neither as a file nor as a directory. `writeAlone` of `support/unsound-programs.ts` links the checkout's `node_modules`, and `s05.ts` and `s05b.ts` import `effect`: `unsound-programs` is on `toMove`. The recording is then made of another program than the test wrote: refused, or right by the accident of F2. Wanted: a link to installed packages is named by the packages used and their versions and is there when the recording is made; any other link is an error.
  - [ ] **F4. The name does not hold package.json, and the writer does not see that.** Program of the repository, `"type": "module"` against `"commonjs"` in the package.json beside the config: one name (7461767c06…), once accepted and once TS1470. The header says "an edited program has another name and its old recording answers for nothing". So does a change of `imports` or `exports` there. Wanted: every package.json from the files of the program up to the root is an input.
  - [ ] **F5. The check of installed packages only asks whether ANY package is named.** `import { p } from "p"; import { q } from /* c */ "q"` records with `packages: ["p@1.0.0"]`; another version of `q` keeps the name. With one package it is refused, which is all the test covers. Wanted: compare the packages TypeScript loaded with the named ones, one by one (the dependencies of a named one apart, or named too).
  - [ ] **F6. Mutants that survive** (the five test files of the diff's machinery run for each):
    - `afterAll` of `recordings()` never calls `checkAsked` (`if (false)`): the end-of-file check is tested only as a function, not that a real test file has it;
    - `if (run.status !== 0 && existsSync(file))` → `if (false)` in `recordTests`: after a red run the old entries of the list are lost;
    - `selects = config(file) || selects` → `selects = config(file)`: a config with its own `files` that extends a base without any then takes everything beside it;
    - `|| (request !== undefined && !isDeepStrictEqual(own, request))` removed in `check`: a test, or why the comparison of the names covers it.
- For the record, no change asked: a file that moved stays in `AT_START`, so its name can go back to `toMove` without a red test. No static list can prevent that; the reviewer of a batch reads the diff of the JSON.
- Deviations: 1 (no earlier review), 3 (`.json.gz`), 4 (touches), 5 (`check-extract-callers`) accepted. 2 accepted: T-P6-385 is filed and T-P6-EXIT waits on it. 6 (bound of 30 runs) accepted.
- Run by the reviewer:
  - `node scripts/check-plan.mjs --touches-diff T-P6-363` → exit 0, 22 paths; tracker diff empty; `check-plan`, `check-front-hygiene`, `typecheck:packages` → ok
  - a `throw` as first line of `packages/front/src/extract.ts`: the three moved files and `recorded-tsir` → 39 passed; `array-sort` (not moved) → failed with it
  - `recorded-tsir-fresh`, `translate-front-free-guard`, `check-extract-callers`, `vitest-projects` → 35 passed; `record-tsir.mjs --check` → exit 0, 1.6 s; the 17 static steps → exit 3, their pass
  - 16 mutants of the reviewer: 12 killed, 4 survived (F6)
  - not run: the suite of `packages/translate` (taken out of the queue when F1 was found); the rest of the pre-merge gate
- Baseline-only: not applicable (no full check, §9.2)
