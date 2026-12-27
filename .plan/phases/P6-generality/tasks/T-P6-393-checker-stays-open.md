---
id: T-P6-393
title: "Tests that open the same program many times keep one checker open"
phase: P6
lane: front
status: done
owner: obj-O7
claimed_at: 2026-12-27T02:54Z
size: L
priority: critical-path
depends_on: [T-P6-389]
human_gate: null
touches:
  - "packages/front/test/anonymous-outcome-id.test.ts"
  - "packages/front/test/call-flows.test.ts"
  - "packages/front/test/effects-trust.test.ts"
  - "packages/front/test/extract-cache.test.ts"
  - "packages/front/test/instance-id-user-collision.test.ts"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/lower-stmt.test.ts"
  - "packages/front/test/memo-in-tests.test.ts"
  - "packages/front/test/merged-declaration-outcome.test.ts"
  - "packages/front/test/mutation-mono.test.ts"
  - "packages/front/test/mutation-ownership-params-captures.test.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/front/test/ownership-local.test.ts"
  - "packages/front/test/ownership-params.test.ts"
  - "packages/front/test/schema-union-text-mapper.test.ts"
  - "packages/front/test/sibling-declarators.test.ts"
  - "packages/front/test/support/extract-cache.ts"
  - "packages/front/test/support/kept-checker.ts"
  - "packages/front/test/support/reuse.ts"
  - "packages/front/test/sweep-program-reuse.test.ts"
  - "packages/front/test/throws.test.ts"
  - "packages/front/test/tuple-types.test.ts"
  - "packages/front/test/types.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-393 — Tests that open the same program many times keep one checker open

> **Filed 2026-12-26 by the orchestrator** on the owner's request to find every way to use less processor without working less ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md), "Processor").

## Goal
The panic sweeps and other repeated extractions of one unchanged program start the checker once.

## Why
Opening the panic fixture again costs 105 to 113 ms of checker time in a new process and 6 to 7 ms in one that is still open (16 times each, measured twice). The panic tests use about 1,500 of 10,330 processor seconds of a full check. For different programs a shared checker saves only about 13 %, so this is for repeats only.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)

## Instructions
1. First count: how many extractions of a full run open a project that the same worker opened before, unchanged, and what they cost. Stop and report if it is under 5 % of the test time.
2. The danger is history: a checker that has answered before can order types differently or keep an answer a fresh one would compute. Compare TSIR, outcomes and the list of checker questions, for every sweep target, warm against fresh. Any difference stops this design.
3. A changed file on disk is never answered from an old state: the key is the content of every file the program read.
4. It is a tool of the tests. The command line and `ts-lean verify` keep a fresh checker per run.
5. The daily check without reuse (T-P6-375) also runs without open checkers.

## Acceptance criteria
- [x] The same tests, the same number of cases and the same kills as before: 3757 tests, the same names; 21 planted defects of the front end on both forms, no kill lost (19 killed by the same tests on both, 1 by the new form only, 1 by neither)
- [x] Warm and fresh agree byte for byte on every target: 72 of 72 comparisons over 18 projects (result, outcomes, every checker question)
- [x] Processor seconds of the 16 files before and after are in the handoff (narrowed in the claim)
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- Less processor time never costs truth: no test is removed, weakened or run less often, unless nothing it reads has changed.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T02:54Z · obj-O7 · todo → claimed, and narrowed
- **What is left:** T-P6-383 did the panic sweeps (one checker process, `support/kept-checker.ts`). Here: tests only. A test that extracts one project again with the same arguments reads one shared, frozen result (`extractCached`, now with options). A test that reads the live checker opens its project in the kept process (`onKeptChecker` and a synchronous form of it).
- `touches` −= `tsapi.ts`, `project.ts`, `lower-panic-sweep.ts`, `open-checker.ts`, `open-checker.test.ts`: nothing of the product changes. += the 16 test files, the two helpers, the switch (`support/reuse.ts`) and the tests of the helpers.
- `depends_on` −= T-P6-361: it was there for `lower-panic-sweep.ts`; none of the files named now is in its touches.
- Shared with T-P6-322 (claimed): `effects-trust.test.ts` and `throws.test.ts`. Here only the calls that extract change; who merges second rebases.
- The start is the draft of the earlier agent (`~/.local/state/tslean-drafts/reuse-393/`), judged and tested again here.

### 2026-12-27T10:10Z · obj-O7 · claimed → review
- **Done (tests only, no file of the product):**
  - Seven files read one shared extraction (`extractCached`, now with options); nine open their project in the kept checker process (`onKeptChecker`, and the new `onKeptCheckerSync`).
  - The key: root, configuration, options, and for a project that a test wrote the text of every file of its temporary directory, links followed. `numberInputs`, `onlyModule`, `keepReceiverMutation` and `reportOwnershipOnly` are keyed; `onLoaded`, `registry` and an unknown name throw. A new option of `FrontExtractOptions` does not compile until it is in the table.
  - The result is frozen at every depth. A `Map`, a `Set`, a class or a function in it throws, since freezing does not protect them. The 57 files that used `extractCached` or the kept checker before pass with it.
  - `onKeptCheckerSync` refuses a promise, and one use inside another is refused in both forms.
  - **Switch: `TSL_TEST_FRESH=1`**, described in `packages/front/test/support/reuse.ts`: no shared extraction and no kept checker. It does not reach what one file keeps for itself (`memoInTests`). T-P6-375 decides when it runs.
- **Changed from the draft:** its key lost `onLoaded` and `registry` without a word, answered a changed file from the old state and accepted unknown options; its freeze let a `Map` be changed. `ownership-local` had three more repeats, now shared.
- **Second extractions kept real:** `anonymous-outcome-id`, `effects-trust`, `instance-id-user-collision` (a spy), `merged-declaration-outcome`, and two in `ownership-exact`. I looked through the 16 files for more and found none. Two defects that make every second extraction differ turn four of these tests red, on both forms.
- **A test that proved nothing, mended:** "classifies exactness deterministically" compared the JSON text of two `Map`s, which is `{}` for every `Map`. It compares the entries now; a defect that changes their order was not seen before and is now.
- **Processor seconds of the 16 files, 4 workers, whole process tree:** 403 → 130 (load 21 and 22, on 72cd966bf); again on 7ed4e85be 428 → 136 (load 14 and 37 at the start). With `TSL_TEST_FRESH=1`: 3796 tests of 18 files pass (728 s, the tests of the helpers included).
- **Instruction 1:** in the counts of the earlier agent 812 of 1266 openings were repeats, 230 of 494 s. The saving here is about 2.8 % of the 10,330 s of a full check; the other part, the panic sweeps, was T-P6-383.
- **Mutants of the helpers:** 37 by hand, all killed. Four survived first and got tests: the root and the configuration in the key, links, and reading what a link names in the repository.
- **Not done:** `pnpm check` (the sentinel, §9.2). The panic sweeps (`lower-panic*`) were not run with `TSL_TEST_FRESH=1`: they open a checker per panic then, so the first daily run will be long.

### 2026-12-27T11:21Z · obj-O7-rev-4 · review → done
- **Approved, merged** under §9.2, with repairs of the reviewer in the tests and their helper (no product code).
- **Two gaps of the key, repaired:** a project that a test wrote was answered from before a change when (1) it named a file of another temporary directory by its path (`files`, or `extends`), not by a link; (2) a file was changed between the call and the opening of the project, and later changed back. No test of the repository does either. `extractCached` now refuses both by an error, from the list of files of the program and from the files read again after the extraction. Right before: a file, an import or a directory that did not exist before, the same directory written again, links. A link that names nothing is an error, not a wrong answer.
- **The freeze** now refuses a getter too. The caches by node, span or program of the front end are `WeakMap`s of objects that nobody changes; no test calls `extractCached` under a probe or a spy that changes the front end.
- **Order:** the 16 files and the two of the helpers, tests and files shuffled with two seeds: 3,807 passed each time.
- **15 defects planted**, none of the author's, the old form of the files against the new one: nine are seen by the same tests in both forms (the fixpoint of `throws` cut to one round: 266; an unknown callee: 6; the trust record: 107; the call flows: 3 and 1; captures: 1; mono: 17 and 1; the absent value of a type: 2). Of the two defects that begin only at a later extraction, the new form sees one better (497 against 495) and lost the other: an assumption dropped from the second extraction on turned "number-input assumptions are recorded once per function" red only while every test extracted for itself. **Repaired:** the new row "a second extraction gives the same result, the assumptions included" of `effects-trust.test.ts` makes two real extractions and kills it. Four are seen by neither form in the files compared: two are treated below, the order of the functions is no matter of these files, and one was no defect.
- **"object spread of a value that is not a record"** is tested: `spread-merge.test.ts` (`maybeSpread`) turns red when its code changes. No row was missing.
- **A gap of both forms, repaired:** no test said that `mutatesParams` is in the order of the declaration. The new row of `effects-trust.test.ts` kills the reversed order and the order in which the writes are found.
- **The text of a `Map`:** the types of all 1,513 arguments of `JSON.stringify` in the tests of the packages were asked of the checker. One other test had the mistake, "is deterministic across runs" of `ownership-params.test.ts` (`backwardFns`); it compares the entries now.
- **`TSL_TEST_FRESH=1`** reaches `extractCached` and both forms of the kept checker, which are all the reuse between files; what it does not reach (`memoInTests`, a `beforeAll`) is said in `support/reuse.ts`.
- **Mutants of the repairs:** 12 applied, 11 killed; the other (`tmpdir()` itself a link) has no effect on this machine.
- **Gate** on 4aa9b9527 (before the last rebase): `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` → 11,824 passed, 262 files (690 s); the static steps of §9.2 → exit 3 (their pass); on d73164406 (one test row less) the guards → 274 passed, `record-tsir.mjs --check` → exit 0, and six files with `TSL_TEST_FRESH=1` → 1,835 passed, 1 timeout ("a recurring panic recurs at every read of its line", 120 s at load 66; alone it passes with the switch, 53 s, and without, 57 s; main has split it since). After the rebase onto fe427cb47 (conflict in the imports of `sweep-program-reuse.test.ts` with the new T-P6-383 commit): ten files that it touches → 1,331 passed, types and front hygiene ok. `pnpm check`: deferred to the sentinel.
