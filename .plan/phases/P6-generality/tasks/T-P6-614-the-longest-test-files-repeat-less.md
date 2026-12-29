---
id: T-P6-614
title: "The longest test files do no work twice: they set the length of every gate and of the check of main"
phase: P6
lane: process
status: in-progress
owner: obj-O7
claimed_at: 2026-12-29T10:36Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "lakefile.toml"
  - "lean/TsLeanJudge.lean"
  - "packages/cli/src/lean/adapter.ts"
  - "packages/cli/src/lean/audit.ts"
  - "packages/cli/src/lean/index.ts"
  - "packages/cli/src/lean/inspect.ts"
  - "packages/cli/src/lean/introspect.ts"
  - "packages/cli/src/lean/judge-build.ts"
  - "packages/cli/src/lean/judge-built.ts"
  - "packages/cli/src/lean/judge-library.ts"
  - "packages/cli/src/lean/judge.ts"
  - "packages/cli/src/lean/kernel-audit.ts"
  - "packages/cli/src/lean/recorded.ts"
  - "packages/cli/src/lean/toolchain.ts"
  - "packages/cli/src/lean/verdict.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/pipeline/target.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/test/axiom-audit.test.ts"
  - "packages/cli/test/fixtures/lean/**"
  - "packages/cli/test/kept-library.test.ts"
  - "packages/cli/test/lean-judge-build.test.ts"
  - "packages/cli/test/lean-toolchain.test.ts"
  - "packages/cli/test/library-takes-no-part.test.ts"
  - "packages/cli/test/pipeline.test.ts"
  - "packages/cli/test/verdict.test.ts"
  - "packages/cli/test/verify-matcher-deps.test.ts"
  - "packages/cli/test/verify-project.test.ts"
  - "packages/cli/test/verify-shipped-build.test.ts"
  - "scripts/check-lean-axioms.mjs"
  - "scripts/check-lean-seam.mjs"
  - "scripts/gen-judge.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "spec/changes/CCR-EL-614.md"
  - "spec/components/013-tsl-report.md"
  - "tests/gate-table.test.ts"
  - "tests/test-tree-purity.test.ts"
  - "tests/translate-front-free-guard.test.ts"
  - "vitest.config.ts"
  - "tests/source-rows-guard.test.ts"
  - ".reports/tsl/verify/report.json"
kpis: []
adrs: []
evidence: []
---

# T-P6-614 — The longest test files repeat less

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O7 (objective O7) on the coordinator's order (the owner's first priority).

## Goal
The test files that take the most processor time, and those that end last, do each piece of work once. No row is lost, and no mistake that a row finds today stays unseen.

## Why
A file runs in one process, so the longest one sets how long a gate and the check of main take, whatever the machine has free. Measured on 214a9c092 in the check of main, each file alone under load: `verify-shipped-build` 398 s (592 s in another run), `verdict` 310 s and 4.4 GB, `axiom-audit` 213 s, `kept-library` 208 s, `verify-project` 193 s.

## Instructions
1. From the check of main: the ten files with the most processor time and the ten that end last.
2. For each: what its time is spent on (builds of Lean, Node, the checker), and what it does more than once.
3. Remove the repeated work, first in `verify-shipped-build` and `verdict`. A file whose rows need nothing of each other may be divided too: that shortens the check, not the processor time, and the two are given apart.
4. T-P6-517 (a store of built packages) and T-P6-520 (records by the results of the extractions) come first where they bring the same gain.
5. When `packages/cli/src/pipeline/verify.ts` is touched: the refusal "was changed after the generated library was built" also says that starting `verify` again is safe.

## Decision (coordinator, 2026-12-29)
Measured: nearly all of the time of each Lean run of `verify` goes into reading our own audit program, the same 1,970 lines each time. Decision C of T-P6-419 ("the audit as a compiled program: no") is replaced by this task, because the hash condition there (instruction 3) can be met. The conditions:
1. The SHA-256 of the compiled program is committed, for each Lean version, and compared in every run before the file is used, on the same bytes that are then loaded (copy first, hash the copy, load the copy). Lake's trace is not enough: it lies beside the file. If the hash differs or there is none, the text is read, and the report says which of the two was used.
2. The committed hash can only come from a build of the committed text: a row builds it afresh and compares, and the gate asks for that row when the text, its imports or the Lean version change.
3. The compiled part and the text give the same report, over the corpus and over the rows with cheating libraries, and a row shows that the compiled one was really used.
4. A library with a constant named like one of ours gets the same answer from both forms, without the false sentence that Lean's compiler declares it.
5. Nothing else of the judge moves: where `verify` distrusts compiled files, the text is read.

Where another machine makes other bytes, it only loses the gain; look at GitHub's run and say it in the handoff log. The reviewer writes `done` only when all five hold.

## Acceptance criteria
- [ ] A table: each changed file, processor seconds and elapsed seconds before and after, measured in the same way.
- [ ] Every row that was there is there; the mistakes that the changed rows find are planted before and after, with the same result.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
