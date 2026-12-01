---
id: T-P2-68
title: "Mutation runs keep the translate tests that compile with Lean, with the Lean step skipped"
phase: P2
lane: process
status: in-progress
owner: wf30-impl-T-P2-68
claimed_at: 2026-12-01T15:10:15Z
size: S
priority: normal
depends_on: [T-P2-16]
human_gate: null
touches:
  - "stryker.config.vitest.mjs"
  - "packages/translate/test/support/lean-probe.ts"
  - "tests/stryker-lean-skip.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-68 — the Stryker run of @ts-lean/translate sees the text assertions of its Lean-compiling tests

> **Status:** `todo` · **Size:** S · **Lane:** process · **Priority:** normal
> **Found by:** T-P2-65 (wf29-impl-T-P2-65, 2026-12-01, blocked). **Owner decision (2026-12-01):** "Skip-Lean switch, then split": this task first, then the translate raise is split per area (T-P2-69 closes it).

## Goal

`stryker.config.vitest.mjs` leaves every `SPAWNING_TESTS` file out of the mutation run. About 70 translate test files are there only because they compile the output with Lean through `packages/translate/test/support/lean-probe.ts`; most also assert the translated text in-process. T-P2-65's partial run counted 2,790 NoCoverage mutants, largely for that reason. After this task, the mutation run (and only it) includes those files with the Lean step skipped, so their text assertions count toward the score.

## Instructions

1. Add an env switch read by `lean-probe.ts` (name it `TSL_LEAN_PROBE=skip` or similar). When set, the probe's Lean compilation is skipped and the test that would compile is reported **skipped** by vitest (`it.skip`/`ctx.skip()`), never passed. Unset, behaviour is byte-for-byte what it is today.
2. `stryker.config.vitest.mjs` sets the switch and stops excluding the SPAWNING translate files whose **only** process start is the Lean probe. Derive that set mechanically (e.g. a file imports `lean-probe` and nothing that spawns: `child_process`, `execa`, the CLI or lake helpers), not by a hand list; a file that also starts the CLI, lake or node stays excluded. Other packages' runs are unchanged.
3. `tests/stryker-lean-skip.test.ts`: the switch unset runs the probe (a fixture known to fail Lean fails); set, the same test is skipped; the derived set excludes a file that also spawns something else.
4. Re-measure: NoCoverage per translate source file, before and after, with the cheapest method that gives it (a Stryker `--dryRunOnly` run if its report carries coverage; otherwise a time-boxed `TSL_STRYKER_INCREMENTAL=1` run of at most 2 h under the §14 guard). Put the per-file table (killed, survived, no-coverage, untested, worst first) in the handoff: the orchestrator files the per-area tasks from it.

## Acceptance criteria

- [ ] `npx vitest run tests/stryker-lean-skip.test.ts` green
- [ ] `npx vitest run packages/translate` green with the switch unset, and the number of executed Lean probes is unchanged (cite before/after counts)
- [ ] the Stryker dry run of translate with this config passes and lists more test files than before (cite both numbers)
- [ ] per-file table in the handoff
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- Writing kill tests (T-P2-65, the per-area tasks, T-P2-69).
- The break threshold, the `mutate` set, `stryker.config.skip.json`.
- Changing `SPAWNING_TESTS` in `vitest.config.ts`: `pnpm check` must still run every Lean probe.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · orchestrator · created
- Filed on the owner decision for T-P2-65's blocker (option (a) of its proposal).
