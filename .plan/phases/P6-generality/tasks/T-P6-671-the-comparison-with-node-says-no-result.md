---
id: T-P6-671
title: "A TypeScript server that ends under the comparison with Node stops the generality census"
phase: P6
lane: process
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-29T23:40Z
size: S
priority: normal
depends_on: [T-P6-314, T-P6-632, T-P6-625]
human_gate: null
touches:
  - "scripts/tsl-census-against-node.mjs"
  - "scripts/tsl-census-generality.mjs"
  - "tests/worker-result.test.ts"
  - "tests/census-generality.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-671 — A TypeScript server that ends under the comparison with Node stops the generality census

> **Filed 2026-12-29T23:40Z under PROTOCOL §16** (O3) by obj-O7-rev-421: landing place 2 found it where T-P6-625 meets T-P6-314.

## Goal
When the TypeScript server ends early under `scripts/tsl-census-against-node.mjs`, the census stops and writes no file, as T-P6-625 has it for `verify` and `extract`.

## Why
`compareLibrary` asks `requireEnded` only, and the script ends with 1 for every error. So the census takes `null`, writes pages that say "not compared", and then exits 1. It is red and never a false green, but the pages say something about the library where only the run failed.

## Instructions
1. `tsl-census-against-node.mjs` ends with `NO_RESULT_EXIT` on a `NoResult` of `packages/cli/src/pipeline/defects.ts`, and so when the run of another zone ended with that code.
2. `compareLibrary` asks `requireResult`.
3. A run of another zone that a signal or the memory ended says nothing about the library either.

## Acceptance criteria
- [x] A row each: the server ends in the UTC run, and in the run of a zone; the census throws `WorkerStopped` and writes nothing
- [x] Every other error of the script still ends with 1
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T03:02Z · obj-O7-rev-421 · claimed → review
- Did: `tsl-census-against-node.mjs` ends with `NO_RESULT_EXIT` when the TypeScript server ended (`NoResult`), and when the run of a zone ended so or was ended from outside; `compareLibrary` asks `requireResult`, so the census throws `WorkerStopped` and writes nothing. Every other error still ends with 1.
- Acceptance: `vitest run` over worker-result, census-generality and census-against-node: 83 of 83; `check-test-types`: ok. Not run: `pnpm check` (the sentinel, §9.2) and the real census.
- Tree: rebased onto 5447ffa53, which has T-P6-625; `git range-diff` shows the commit as equal to 371c2155a
- Baseline-only: no
- Probes: three mutants by hand, each red in `tests/worker-result.test.ts`: the exit code always 1 (3 rows); `requireEnded` in `compareLibrary` as before (1); the run of a zone not asked (2)
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: 9097b9e8b
- Deviations: none
- Open: T-P6-684 changes `tsl-census-generality.mjs` and `worker-result.test.ts` too, in other lines
- Next: review by obj-O1-rev-430

### 2026-12-30T03:04Z · obj-O1-rev-430 · review → done (head fd982b3e8)
- **Did:** read the change against `requireResult`, `requireEnded` and `NoResult`; followed the comparison from `compareProjectWithNode` to the census. The extraction of the CLI throws `NoResult` when the TypeScript server ended, the script gives its own exit code for that, for a zone's run that ended so and for one that a signal ended, and `compareLibrary` stops the census before a file is written.
- **Acceptance:** a row for each of the two places and for a killed zone; the census row "compared with Node" writes no file; the rows "any other error" end with 1. Whole suites: in the gate.
- **Tree:** fd982b3e8 on main 5447ffa53, code in 9097b9e8b. Clean after the run.
- **Commands:** `vitest run` over `worker-result`, `census-generality` and `census-against-node`: 3 files, 83 passed.
- **By the author, not repeated by me:** three mutants by hand, each red in the rows meant for it; `check-test-types`; static steps.
- **Not run by me:** the real census, with a server that is really ended (the rows use stand-ins); static steps; `pnpm check`.
- **Limits:** three other children of the comparison still end the script with 1 when a signal or the memory ends them, so the page says "not compared": `tsc` in `emitJavaScript`, the programs of `ownCalls`, and the build of the oracle. Main has the same and this change makes none of it worse. The census goes on there; what it does with such a row was not looked at here.
- **Recordings, regenerated artifacts, flakes, baseline-only:** none.
- **Valid for:** fd982b3e8, and a move of it whose range-diff shows only "=".
