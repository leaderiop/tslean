---
id: T-P6-474
title: 'The compiled files of a proof library are read behind a wall: Lean trusts the pointers in an `.olean`, so a made file can steer the program that says what is proved'
phase: P6
lane: process
status: claimed
owner: obj-O9
claimed_at: 2027-01-01T16:24Z
size: L
priority: critical-path
depends_on: [T-P6-472]
human_gate: H-22
touches:
  - "packages/cli/src/lean/audit.ts"
  - "packages/cli/src/lean/compiled.ts"
  - "packages/cli/src/lean/index.ts"
  - "packages/cli/src/lean/inspect.ts"
  - "packages/cli/src/lean/introspect.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/report.ts"
  - "packages/cli/test/**"
  - "docs/cli.md"
  - "docs/getting-started.md"
  - "spec/README.md"
  - "spec/components/013-tsl-report.md"
  - ".reports/tsl/verify/report.json"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-499
---

# T-P6-474 — The compiled files of a proof library are read behind a wall

> **Filed 2026-12-28T06:24Z under PROTOCOL §16** (O1) by obj-O1, on the coordinator's order, from the study of T-P6-472. An edge of T-P6-316.

## Goal
A compiled file that was not made by Lean cannot make `verify` state something, whatever bytes it has.

## Why
T-P6-472 shuts off the build. What leaves it is the `.olean` of the proof library. Lean maps that file into memory and follows its pointers without a check, in the very program that says what is proved. In the study one word of a file was changed: 14 of 16 times the reader gave the same answer, twice it had not ended after 12 s, and it never refused the file. That a made file can run code in the reader is possible and was not shown.

The coordinator asked for this again on 2026-12-28: it is what stays open of the question who says the verdict. The program that reads the files runs none of their code when they are valid Lean data. One way to look at beside the export: a check of the form of the file (the kinds of its objects, and where its pointers lead) before Lean opens it.

## Read first
- The study in T-P6-472; `packages/cli/src/lean/{inspect,compiled,audit,introspect}.ts`; EL-COMP-013 §3 *What a proof library can change*
- The README of `leanprover/comparator`: the build and the export behind a wall, the check outside

## Instructions
Study first, as in T-P6-472, and send the result before anything is built.
1. The reader of a library's compiled files runs behind the wall of T-P6-472. It does not write the report. What it finds crosses as plain data of a fixed form (the terms of the statements and proofs), and a program of ours that has not opened the file checks that data and gives it to the kernel.
2. A reader that crashes, hangs or sends anything that is not of that form is a failure of the step, with its reason. It is never read as "nothing found".
3. `lake comparator`: Lean 4.34.0 does not have it. Say what it does that ours does not, and compare the two once the pinned Lean has it.
4. A library that was built before, in an editor or by hand: does a build from the sources in a fresh folder close that case, with the compiled files of before left out? What does it cost on a large library? Its code has run already then, with the rights of the user; say what that leaves open.

## Acceptance criteria
- [ ] The first row: an `.olean` with changed words, over a range of places. Each run ends with the right answer or with a failed step
- [ ] Rows: a reader that crashes, one that hangs, one that sends another form, one that sends a true form with a false claim
- [ ] The time on a large library, before and after; the time of a build from the sources in a fresh folder
- [ ] The report and EL-COMP-013 §3 say what is trusted then
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

Paused by the coordinator on 2026-12-29; not to be claimed before the user decides (H-22).

### 2027-01-01T16:24Z · obj-O9 · needs-human → claimed
- H-22 is resolved: the task goes on in its full form.
- The design that the study has to prove or refute, from the coordinator:
  1. No process that has opened a compiled file of a library, or of a proof that imports one, says anything that the report believes. It runs behind the wall, writes only into one pipe, and gives out the declarations as plain data of a fixed form.
  2. A program of ours that never opens such a file reads that data with a strict reader (limits for size and depth; everything unknown is a failure) and gives every declaration to Lean's kernel anew, on top of only what we ship. The statement, the axioms and the verdict come from that environment.
  3. A crash, a hang or another form is a failed step with its reason, never "nothing found".
  4. The library is built from its sources in a fresh folder behind the wall; compiled files of before are left out. That alone is not enough, since the library's own code makes the files during the build.
- The study comes first and is sent before anything is built. It says what this costs, what the plain form cannot carry, what `lean4export` and the comparator do better, and what is still trusted at the end.
- `touches`: the folder of the Lean adapter is now named file by file (D-19 V11), for the study only. What the build needs besides, `wall.ts` above all, comes after the study.
- Protective only: the rows use changed words and small readers of our own.
