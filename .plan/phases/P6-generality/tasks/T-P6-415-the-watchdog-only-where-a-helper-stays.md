---
id: T-P6-415
title: "A change of the watchdog of the Lean helpers makes 356 test files run again: who only starts Lean and reads its answer does not load it"
phase: P6
lane: process
status: done
owner: obj-O2
claimed_at: 2026-12-27T19:53Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/cli/src/model-stops.ts"
  - "spec/changes/CCR-EL-457.md"
  - ".plan/ARCHITECTURE.md"
  - ".plan/GLOSSARY.md"
  - "packages/cli/src/claims.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/lean/adapter.ts"
  - "packages/cli/src/lean/diagnostics.ts"
  - "packages/cli/src/lean/helper-watch.ts"
  - "packages/cli/src/lean/index.ts"
  - "packages/cli/src/lean/judge.ts"
  - "packages/cli/src/lean/recording.ts"
  - "packages/cli/src/lean/start.ts"
  - "packages/cli/src/lean/toolchain.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/test/axiom-audit.test.ts"
  - "packages/cli/test/compiled-fixpoint.test.ts"
  - "packages/cli/test/fixtures/lean/drivers.ts"
  - "packages/cli/test/helper-ends.test.ts"
  - "packages/cli/test/lean-audit.test.ts"
  - "packages/cli/test/lean-scenarios.test.ts"
  - "packages/cli/test/lean-toolchain.test.ts"
  - "packages/cli/test/oracle-build.test.ts"
  - "packages/cli/test/pipeline.test.ts"
  - "packages/cli/test/verify-matcher-deps.test.ts"
  - "packages/front/test/adapter-effect.test.ts"
  - "packages/translate/test/lean-probe-cache.test.ts"
  - "packages/translate/test/spread-merge.test.ts"
  - "packages/translate/test/support/lean-probe-cache.ts"
  - "packages/translate/test/support/lean-probe.ts"
  - "scripts/check-lean-axioms.mjs"
  - "scripts/check-lean-seam.mjs"
  - "scripts/check-steps/82-lean-seam.mjs"
  - "scripts/lean-scenarios.mjs"
  - "scripts/lib/module-loads.mjs"
  - "spec/README.md"
  - "spec/process/definitions-of-done.md"
  - "tests/drt-mutation-key.test.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-457
---

# T-P6-415 — The watchdog only where a helper stays

> **Filed 2026-12-27T19:15Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order.

## Goal
A change of one module of `packages/cli/src/lean` makes only the test files run again that need this module for what they judge.

## Why
Ten lines in `helper-watch.ts` (T-P6-404) made 356 test files run again, 8,731 s of run time. 361 of 888 test files load `packages/cli/src/lean`, which had 7 commits between 2026-12-24 and 2026-12-27.

## Read first
- `packages/cli/src/lean/toolchain.ts`, `helper-watch.ts`, `index.ts`; `scripts/check-lean-seam.mjs`; `packages/translate/test/support/lean-probe.ts`.

## Instructions
1. Measure, from the records: per module of `packages/cli/src/lean`, how many test files load it, and how many need it.
2. Amend `touches` with what the cut changes. Who starts Lean once and reads its answer gets a small module, without the watchdog, the pool and the report. The watchdog is loaded only where a helper stays alive.
3. Nothing loses its protection: a Lean process that hangs in a test is still ended by somebody.
4. A guard that holds the numbers.

## Acceptance criteria
- [x] The numbers of item 1 before and after, for `helper-watch.ts` (356) and for each other module
- [x] A row where a Lean process hangs, for each way a test starts Lean: it is ended
- [x] The guard is red when a module that only starts Lean loads the watchdog again
- [x] The merge is announced to the coordinator: it makes the same files run once more
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T20:19Z · obj-O2 (first cut: obj-O3-375) · claimed → review
- Did: the Lean module had one door, `index.ts`, that loaded all of it. It has four now, each with a closed list: `index.ts` runs Lean (watched), `start.ts` starts it once and waits, `judge.ts` has the audit, the scan and the introspection, `recording.ts` the recorded runs. `harnessFiles()` of the probe cache read the whole folder, which alone kept it an input of every probe; it follows the imports of `start.ts` now.
- **Test files that run again after a change of a module, before → after** (905 test files; the records, and the static imports of the branch; the 29 files that start a program or scan the sources are counted for all):

  | Module | Before | After |
  |---|---|---|
  | `helper-watch.ts` | 369, 10,771 s | 93, 3,678 s |
  | `toolchain.ts`, `version.ts`, `workspace.ts`, `index.ts` | 368 | 93 |
  | `audit.ts`, `introspect.ts`, `kernel-audit.ts`, `source-scan.ts` | 368 | 53, 2,350 s |
  | `recorded.ts`, `scenario.ts` | 368 | 32, 784 s |
  | `adapter.ts` (the start itself, new), `diagnostics.ts`, `discovery.ts` | 368 | 365 |
  | `lakefile.ts` | 368 | 368 |

- The last two rows stay: every probe starts Lean and reads its answer with these files, and the key of a probe reads the lakefile.
- **Who ends a Lean that hangs.** `index.ts`: the watchdog, as before. `start.ts`: `setpriv --pdeathsig` and `timeout`: the kernel tells `timeout` when the caller is gone, which ends the whole group; the time limit is not optional and holds without the caller too. Where the two programs are missing (no Linux), only the limit of the caller holds, as before T-P6-391.
- One difference of `start.ts`: a lake that a signal ended is exit code 128 + n with its output, not an exception without it. Such a run is never recorded as a verdict.
- Guard: `check-lean-seam.mjs` (step 82) L6: a door loads exactly its list; L7: no test file outside `packages/cli` loads the watchdog at any distance, except four of `packages/drt/test` that need it. L1, that nobody else starts Lean, is unchanged. EL-PROC-02 row 37, CCR-EL-457.
- Verified: 24 test files → 830 passed, both doors in `helper-ends.test.ts` among them; `lean-scenarios --check` → 12 equal; `check-lean-axioms TsLean` → clean; `tsc`, `check-lean-seam`, the spec checks → exit 0. 16 test files measured under the tracer: the probe users read the five files of `start.ts` and nothing else of the module.
- Probes: 16 changes, all red.
- `pnpm check`: not run (PROTOCOL §9.2).
- **At the merge:** the 369 files run once more, and every probe asks Lean again once, because its key holds the harness files. Announce it, and let it land with others.
- Next: a review, with a look at `start.ts`.

### 2026-12-27T21:21Z · obj-O2 · review → review (second round)
- F1, repaired at both doors: a code above 128 is no result but a `LeanToolchainError`, with the end of the output in it (`adapter.ts`, `requireAnswer`; `run` and `runAsync`). It replaces the "one difference of `start.ts`" of the entry above. `ts-lean verify` says of such a build that lake gave no answer; before, it read the output as a failed build.
- Checked with a lake that kills itself, and with the real lake whose child is killed, over all 186 test files of `packages/translate/test` that ask for a code other than 0 (probe cache off): 1,282 tests, 468 fail, all with "ended by signal 9", the same ones in both runs. Against a third run without any lake, two tests more pass in both: the two of `oracle.test.ts`, which start the linked oracle and never ask for `env lean`. So no test passes that needed Lean's answer.
- New rows: codes 129, 134, 137, 139 and 255 throw and 128 does not, at both doors, blocking and not; a killed child of lake, for `build`, `elaborate` and `version`; `lean()` throws for a killed lake, a killed child and a crash code, and records nothing.
- F2, repaired: L6 and L7 use TypeScript's parser (`scripts/lib/module-loads.mjs`), in the second process that TypeScript 7 needs for it: 0.3 s for the 1,439 files of the repository, 1.2 s to walk their trees; step 82 takes 3.6 s in place of 1.4 s. A first version read the tokens only and lost loads after some regular expressions and divisions; it is gone, and the cases of the review stay as rows. A file with a syntax error stops the gate. A door may not load a module by a name that only a run knows. L7 cannot ask that: 260 test files load the fixture they run by a computed name. The header says so. `harnessFiles()` keeps its expression; a row holds it equal to the parser.
- F3: the header and row 37 say `packages/*/test`. `tests/` is not covered: 17 of its files test scripts that use `index.ts`.
- `build` says that lake hides a killed `lean`: it exits 1 and prints the code (found in the review).
- `setsid`: a sentence in `start.ts`, a line under O9. The class behind F1 is T-P6-428.
- Verified: 22 test files (all of `packages/cli/test` that use the module, the probe cache, `tests/pipe-1*`, the gates on the repository) → passed; `tsc`, the seam gate, the spec checks → exit 0. Probes: 3 changes of the repair, all red.

### 2026-12-27T21:30Z · a091f9b5d6dddef27 · review → done (approved)
- Judged at b823ad278 (not ready), 854a3ba05 (one repair left) and 169a869cd (approved), by another agent than the author.
- **A killed Lean is no verdict.** At b823ad278 a lake killed by signal 9 left 103 negative controls in 98 files green. The same 98 files at 854a3ba05, probe cache off: every one of the 103 is red with "ended by signal 9". `requireAnswer` did not change after that. `verify`, the introspection and the build of the oracle turn the error into a failed step (read, not run).
- **The end of a helper** held in round 1 for killed, exiting and terminated callers. What calls `setsid` is not ended, here as before (a line under O9).
- **The seam gate.** The reader by tokens lost loads after some regular expressions and divisions, without a word. At 169a869cd TypeScript's parser reads them: against Babel's parser the same loads for all 3,080 files that both read, no difference. Babel cannot read `literal-node-text/input.ts`; TypeScript refuses `tests/test-record.test.ts` at line 331 (an octal escape), which L6 and L7 do not load. None of 97 written cases loses a load.
- **`lake build` hides a killed `lean`:** a real one, killed: lake exits 1 and prints "Lean exited with code 137". `verify` reports that line; no live build control that asks only for "not 0" was found. The comment at `build` says it.
- Acceptance: `vitest run lean-toolchain lean-probe-cache` → 207 of 207; `tsc --noEmit -p packages/tsconfig.json` → exit 0; `node scripts/check-lean-seam.mjs` → exit 0, 3.1 s.
- Open: T-P6-428 ("not 0" as the only assertion).
- Next: it lands with the joint merge that ends the saved results once; the gate and its results go in an entry there. `pnpm check` → deferred to the sentinel (§9.2).

### 2026-12-28T09:22Z · a091-successor · landed with T-P6-422, 419, 409, 416 and 444
- **Merged** as 255a5a8ef on 113b53c3c, 57 commits. Gate on bd3f31494: 24 checks green, among them `drt-mutation`, the features and the suites of front, translate, cli and drt; after the rebase over plan commits the three quick checks again, green.
- **New in the rebase:** `IntrospectedStops` of T-P6-429 is exported by `lean/judge.ts`, with the other types of the introspection, and `model-stops.ts` takes it from there.
- **Deferred:** `pnpm check`, to the sentinel (§9.2). Stryker was not run (D-21).
