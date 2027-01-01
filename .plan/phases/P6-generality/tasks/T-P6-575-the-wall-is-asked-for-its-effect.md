---
id: T-P6-575
title: 'The probe of the wall tries the calls that the filter forbids, instead of counting filters'
phase: P6
lane: process
status: review
owner: obj-O9
claimed_at: 2027-01-01T07:35Z
size: S
priority: normal
depends_on: [T-P6-472, T-P6-517]
human_gate: null
ccr: CCR-EL-828
touches:
  - "packages/cli/src/lean/wall.ts"
  - "packages/cli/src/lean/node-lean.d.ts"
  - "packages/cli/test/lean-wall.test.ts"
  - "spec/components/013-tsl-report.md"
  - "spec/changes/CCR-EL-828.md"
  - "docs/cli.md"
  - "docs/getting-started.md"
  - "scripts/lib/test-record-trace.c"
  - "tests/test-record.test.ts"
  - "scripts/lib/test-record.mjs"
  - "scripts/lib/declared-inputs.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/test-record.mjs"
  - "tests/declared-inputs.test.ts"
  - "tests/test-reuse.test.ts"
  - ".github/workflows/wall-arm.yml"
  - "tests/wall-arm-workflow.test.ts"
  - "packages/cli/test/lean-wall-trial.test.ts"
  - "vitest.config.ts"
  - "scripts/lib/gate-rules.mjs"
  - ".plan/phases/P6-generality/tasks/T-P6-816-the-wall-is-tried-on-an-arm-runner.md"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-575 — The probe of the wall tries the calls that the filter forbids

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O1, for O1 (no false result), on the coordinator's order after the repair of T-P6-472 (85b81a346).

## Goal
`verify` says that the wall holds only when each call that the filter forbids was tried behind it and refused.

## Why
The probe counts the filters of calls: behind the wall there must be more than `verify` has itself. One more filter need not be ours. A `bwrap` that drops ours and adds another passes. No run is known where this happens: the `bwrap` of the system sets the filter that it is given.

What is claimed is the effect. When a container around `verify` refuses these calls already, that is as good.

## Instructions
1. No shell can make such a call, and nothing of the system that can (perl, `keyctl`) is there for sure. A way that needs neither: a program of a few hundred bytes that `wall.ts` writes itself, as it writes the filter, for x86-64 and for AArch64. It makes `add_key`, `request_key` and `keyctl` with arguments that do nothing, on x86-64 also by the second table of numbers (x32), and says what each answered. Only "not permitted" (EPERM) holds the wall.
2. It lies in the folder that the probe may write. Where programs of that folder may not be started (`noexec`), say so in the reason, and look for another place before that costs anyone the wall.
3. Whether the count stays beside it is to be decided: it may not refuse a container that forbids the calls itself.

## Acceptance criteria
- [x] A row: a `bwrap` that drops our filter and sets one that allows everything gives no wall; it gives one today
- [x] A row: under an outer filter that refuses the calls, and under one that allows them, the right `bwrap` gives a wall
- [x] A row for each call: a filter that lets this one through gives no wall
- [x] Hand-applied mutants of each new branch are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T08:58Z · obj-O9 · claimed → review
- Did: the probe no longer counts filters. `wall.ts` writes one small program for each call that the filter forbids (`add_key`, `request_key`, `keyctl`), and the probe runs them behind the wall. Only "not permitted" (EPERM) holds the wall; "answered" and a program that did not start give no wall, each with its own reason. On x86-64 each call is also made by the x32 numbers and by the 32-bit way (`int 0x80`), which the filter forbids too. A kernel without the 32-bit calls stops that program (exit 139); this is taken as good only when the program said "at the call" just before, so a crash for another reason gives no wall. On AArch64 there is one way, and there is **no wall there** until somebody has run the trial on such a machine (order of the coordinator). `docs/cli.md` and `docs/getting-started.md` say so. Spec: EL-COMP-013 §1.2 (CCR-EL-828).
- The count is gone (instruction 3): a container that forbids the calls itself is as good, and the count would have refused it.
- Acceptance:
  - A `bwrap` that drops our filter and sets one that allows everything gives no wall. With the `wall.ts` of 10ffcdb3b it gives one.
  - Under an outer filter that refuses the calls, and under one that allows them, the right `bwrap` gives a wall.
  - For each call and each way to make it, a filter that lets only this one through gives no wall.
  - `npx vitest run packages/cli/test/lean-wall.test.ts packages/cli/test/walled-build.test.ts packages/cli/test/kept-library.test.ts tests/spec-changes.test.ts tests/import-layers.test.ts` exit 0, 173 tests; type check of packages and tests green. The rule for AArch64 came after that run: `lean-wall.test.ts -t "the wall"` ran again, 39 tests green, and once more after the program of the 32-bit call got its line.
- Tree: 44def98f83b54c9e170c81127a305a9ba623135f; base 10ffcdb3b
- Baseline-only: no
- Probes: 24 mutants by hand on the new lines, 23 killed. One lives: without `2>/dev/null` around a program, the words of the shell about a program that died would stand in the output; no answer changes.
- Cost: one trial of the wall took about 115 ms, and about 180 ms before, on the loaded machine.
- Where programs of the folder may not be started: the programs lie in the `/tmp` of the wall, which the wall makes itself, so `noexec` on the folder outside takes the wall from nobody.
- Regenerated artifacts: none
- Not run: the AArch64 programs. They were never run on such a machine, only read with a disassembler; a row holds the bytes. The whole cli suite and `pnpm check` come from the gate.
- Flakes: none
- Evidence: b822a58f8
- Deviations: none
- Open:
  - An outer container whose filter kills the program instead of refusing the call gives no wall now: "killed" is taken as good only for the 32-bit way, where a kernel without it does the same. It errs on the safe side.
  - AArch64 had a wall before this change and has none now: `verify` fails there in the build step with this reason, unless it gets `--trust-proof-build`. Who has such a machine runs `lean-wall.test.ts` with `arm64` added to `SHOWN_ON`. The calls of a 32-bit ARM program are not tried there.
  - On a processor that is neither of the two there is no wall, as the filter knows no numbers for it.
- Next: review, then the gate.

### 2027-01-01T11:44Z · obj-O9 · review → review, the wall under the recorder of the tests
- Did: the gate of place 2 found no wall in tests that run under `scripts/lib/test-record-trace.c`, because its filter killed every x32 and 32-bit call (exit 159), and of two filters a kill wins. Now it answers **only `add_key`, `request_key` and `keyctl`** by those two tables with ENOSYS. **Every other x32 or 32-bit call still ends the program.** Of two filters that both answer with an error the later one counts (seccomp(2)), which is the EPERM of the wall. `wall.ts` is the same and knows of no recorder.
- Why not every such call: a 32-bit program gets ENOSYS for its `exit` too. One with a loop after it never ended, one with `hlt` there crashed.
- Acceptance:
  - A new row in `tests/test-record.test.ts` asks the three numbers, both neighbours, an open and an exit of each table.
  - Under the recorder the wall holds, a `bwrap` that allows everything gives none, and without a wall all nine programs say "answered".
  - Under the recorder (`node scripts/test-record.mjs measure`), on 0ea052555: the tests of the wall 41, `lean-wall.test.ts` 8, `walled-build.test.ts` 19, `kept-library.test.ts` 13, none red at the end. **`kept-library.test.ts` was red at its first try, and the cause is not known: see below.** The first and the second have no reusable record: the disk is asked how full it is, as before, and two rows run `bwrap` in `bwrap`.
- Found by that run: the trial copied its programs to the fixed name `/tmp/call`. Where `bwrap` makes no wall, that is the `/tmp` of the machine, and the file stayed there. Now it has the random name of the wall and is taken away (0ea052555, with a row).
- **The red first try of `kept-library.test.ts`, not explained.** It ran from 11:42:04 to about 11:55:16, with the date moved ahead, beside `lean-wall.test.ts` and then `walled-build.test.ts`, at a load of about 100 to 120. `measure` threw its output away because the second try was green, so nobody knows which row was red. Tried after that on the same commit, with the date moved ahead, 13 rows green each time:

  | Condition | Time |
  |---|---|
  | alone | 526 s and 257 s |
  | beside `lean-wall` and `walled-build` | 365 s |
  | beside 63 small Lean builds in the same folder | 282 s |
  | three corpus modules marked as not built, then built during the run | 243 s |

  Excluded besides: a kill for memory in the scope of the run (journal), a change of the marks in the store of the user, a record of an older recorder (own folder, own tracer). That a row met its time limit is possible and not shown; a rare fault of this change is not excluded.
- So that the next one explains itself (0dc4a4086): the output of a red first try goes to `red-outputs`, with the file, the commit, the load and how it ran, within the same bounds as the others (200 files). The record says "red first, with the date moved ahead, and green at a second try with the right date: it may depend on the date", and no longer that the date is the cause. Such a file has no key, as before, and one that is red twice is red. If it goes red again, its output is read before anybody repeats it.
- Every test record ends once with this change: the text of the recorder is in the key of every test file.
- Tree: code of 4b52822b3, 0ea052555 and 0dc4a4086 (the five older commits are the same patches, on 039dde16b).
- Reviews: a92d7a85af4dcdf1b read the filter, no finding; ab8aa09ce4c03d8c2 followed the jumps, ran a program of its own, no finding. Nobody but the author has read 0dc4a4086 yet.
- Tests of 0dc4a4086: `tests/declared-inputs.test.ts`, `tests/test-reuse.test.ts` and `tests/test-record.test.ts` whole, 419 passed.
- Regenerated artifacts: none
- Not run: the whole suites and `pnpm check`; they come from the gate.
- Next: the review of 0dc4a4086, then the gate.
