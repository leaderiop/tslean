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
  - "packages/cli/src/lean/"
  - "packages/cli/src/pipeline/target.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/test/axiom-audit.test.ts"
  - "packages/cli/test/judge-build.test.ts"
  - "packages/cli/test/library-takes-no-part.test.ts"
  - "packages/cli/test/verdict.test.ts"
  - "packages/cli/test/verify-matcher-deps.test.ts"
  - "packages/cli/test/verify-shipped-build.test.ts"
  - "scripts/check-lean-axioms.mjs"
  - "scripts/check-lean-seam.mjs"
  - "scripts/gen-judge.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "spec/components/013-tsl-report.md"
  - "vitest.config.ts"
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

## Acceptance criteria
- [ ] A table: each changed file, processor seconds and elapsed seconds before and after, measured in the same way.
- [ ] Every row that was there is there; the mistakes that the changed rows find are planted before and after, with the same result.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
