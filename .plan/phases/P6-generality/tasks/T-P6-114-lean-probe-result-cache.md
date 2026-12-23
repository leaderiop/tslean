---
id: T-P6-114
title: "A Lean probe of a test whose inputs did not change reuses its recorded result"
phase: P6
lane: process
status: todo
owner: null
claimed_at: null
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/translate/test/support/lean-probe.ts"
  - "packages/translate/test/support/lean-probe-cache.ts"
  - "packages/translate/test/lean-probe-cache.test.ts"
  - "scripts/run-check.mjs"
  - "scripts/check-steps/README.md"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-114 — A Lean probe of a test whose inputs did not change reuses its recorded result

> **Filed 2026-12-23 by the orchestrator** after the owner's message of the same day ("a better solution to have a better developement experience, we are wasting a lot of time").

## Goal
Tests that ask the real Lean compiler about a text get the recorded answer when the text, the compiler and every imported library file are the ones of the recording, in any worktree.

## Why
Measured from the agent logs of waves wf132 to wf136 (87 agents, 57.0 agent-hours; each call is counted once, by its main command): full checks 14.2 h, targeted tests 9.4 h, whole package suites 8.9 h, waits for load 6.4 h, other waits 6.8 h, thinking and writing 4.4 h.

157 test sources under `packages` and `tests` name `lean-probe`. In the full check of train wf136-train-4 the first 130 finished spawning test files (of 257) summed to 6,862 s of file time, on an overloaded machine. Most of the texts are the same on every branch.

## Decision
- This is finding T4 of `.tasks/FINDINGS.md` again (the full check is slow and oversubscribes the machine). It is filed in P6 so that the running programme exit T-TRK-EXIT is not reopened. Related: T-TRK-02, T-P2-68.
- D-01 (the full check stays a gate every task can rely on). No assertion is removed and no merge skips the full check.

## Read first
- `packages/translate/test/support/lean-probe.ts` (`lean`, `leanBuild`), `packages/cli/src/lean/` (the port), T-P2-68 (`TSL_LEAN_PROBE`), `keptElaborations` in `packages/cli/test/verify.test.ts`

## Instructions
1. Measure first: the share of probe time in elaboration, in `lake build`, and in the rest; record it. If elaboration is not the main cost, say so and cache what is.
2. Key each result by a hash of: the probe text and file name, the Lean toolchain version, the options, and the content of every library file the text can import (sources and build configuration of the workspace). Anything unknown is a miss.
3. Store results outside the worktrees (`${XDG_CACHE_HOME:-~/.cache}/tslean/lean-probe`), written by rename so that parallel workers are safe, with a size bound. A damaged entry is a miss. Never record a timeout, a signal or a failure to start.
4. Only the test harness reads the cache: `ts-lean verify`, the audit, the oracle and every check-step keep running Lean.
5. A switch turns it off (`TSL_LEAN_PROBE_CACHE=off`). GitHub CI and `TSL_CHECK_PROFILE=local` run with it off, so a run without recordings happens regularly.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/lean-probe-cache.test.ts` → exit 0: hit, and a miss for each key part changed on its own (text, toolchain, options, one imported file); a timeout is not recorded; a damaged entry is a miss; two writers at once
- [ ] `npx vitest run packages/translate` twice, second run with the cache: the same tests pass; both wall times and loads are in the handoff
- [ ] Hand-applied mutants: each key part dropped, each killed
- [ ] `node scripts/check-plan.mjs` exits 0
- [ ] `TSL_CHECK_PROFILE=ci pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- A wrong hit hides a real failure: when in doubt, miss.
- `.lake` differs between worktrees; key by content, never by path or time.

## Out of scope
- Caching inside the product.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
