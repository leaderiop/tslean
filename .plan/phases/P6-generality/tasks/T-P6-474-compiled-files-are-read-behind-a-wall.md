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
  - "tests/t-p5-08-adapter-boundary.test.ts"
  - "tests/source-rows-guard.test.ts"
  - "tests/test-tree-purity.test.ts"
  - "spec/changes/CCR-EL-499.md"
  - "vitest.config.ts"
  - "tests/gate-table.test.ts"
  - "tests/step-record.test.ts"
  - "scripts/check-steps/90-report-claims.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "packages/cli/src/lean/judge.ts"
  - "packages/cli/src/lean/own-library.ts"
  - "lean/TsLeanCarry/Form.lean"
  - "scripts/check-lean-seam.mjs"
  - "lakefile.toml"
  - "lean/TsLeanCarry.lean"
  - "lean/TsLeanCarry/Give.lean"
  - "lean/TsLeanCarry/Take.lean"
  - "packages/cli/src/lean/adapter.ts"
  - "packages/cli/src/lean/carry.ts"
  - "packages/cli/src/lean/judge-build.ts"
  - "packages/cli/src/lean/judge-built.ts"
  - "packages/cli/src/lean/judge-library.ts"
  - "packages/cli/src/lean/kernel-audit.ts"
  - "packages/cli/src/lean/package-copy.ts"
  - "packages/cli/src/lean/proof-build.ts"
  - "packages/cli/src/lean/recorded.ts"
  - "packages/cli/src/lean/repository-built.ts"
  - "packages/cli/src/lean/toolchain.ts"
  - "packages/cli/src/pipeline/target.ts"
  - "scripts/gen-judge.mjs"
  - "tests/support/shared-lean.mjs"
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

### 2027-01-01T16:45Z · obj-O9 · the study (nothing is built yet)
- The design holds. Three programs: a **giver** behind the wall opens the compiled files and writes the declarations as plain data into one pipe; a **taker** of ours, which never opens such a file, reads that data strictly and writes fresh compiled files from it; the **judge** of today reads those, unchanged, and gives every declaration to the kernel.
- Tried with a prototype outside git: 63,528 declarations are the same after the crossing, names of variables and metadata included. On our 47 proof modules the judge says the same of both, byte for byte, but for the time it took.
- Metadata has to be carried: two modules may hold the same equation lemma, and Lean takes both only when the terms are equal with it.
- Cost, processor time of giver and taker together: our proofs 1.5 s (3.3 MB of data), Lean's `Std` 18 s (40 MB). The judge takes 27 to 29 s on our proofs either way. Interpreted, the two need 18 s in the place of 1.5 s, so they are to be native programs.
- A build of our proofs from the sources in a fresh folder: 8.4 s. T-P6-517 builds from copies already.
- `lean4export` and the comparator are not usable as they are: the comparator needs a trusted statement beforehand; the exporter gives two terms that differ only in the names of variables the same names, and writes everything down to `Init` (699 MB for our proofs).
- Still trusted at the end: the kernel and the toolchain, the taker and the judge, the wall, and `TsLean` with the generated library.
- Waits for the coordinator: fresh files for the unchanged judge; native programs; a committed SHA-256 for the compiled files of `TsLean`; what stays the giver's word (line, module, filled extensions) may only make a result worse.

### 2027-01-01T16:51Z · obj-O9 · decided by the coordinator, and being built
- All four points of the study are accepted: fresh files for the judge; a native program (`tsl-carry`, with the two modes `give` and `take`); a committed SHA-256 for the compiled files of `TsLean`, as a second commit; line, module and filled extensions stay the giver's word.
- The repository's own proofs go the same way, so that there is one way and not two.
- An equation lemma that Lean makes again in another module is no redeclaration, as the judge has it: the same statement, and its own proof goes through the kernel.
- `drt` and `analyze` open no compiled file of a proof library: only `verify` can be given one.
