---
id: T-P0-13
title: "Census v2 and front-end benchmarks"
phase: P0
lane: front
status: review
owner: omp-proc-m0-06
claimed_at: 2026-09-28T03:25:00Z
size: M
priority: normal
depends_on: [T-P0-12, T-P0-19]
human_gate: null
touches:
  - "scripts/tsl-census.mjs"
  - "scripts/bench-front.mjs"
  - ".reports/tsl/census/**"
  - ".reports/tsl/bench/**"
kpis: [TSL-C1, TSL-C2, TSL-P1, TSL-P2]
adrs: []
evidence: [EV-03, EV-19]
---

# T-P0-13 — Census v2 and front-end benchmarks

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P0-12](T-P0-12-cli-extract.md), [T-P0-19](T-P0-19-monomorphization.md)
> **Unblocks:** [T-P0-EXIT](T-P0-EXIT-p0-exit.md), [T-P2-12](../../P2-translator/tasks/T-P2-12-census-e2e-bdd.md)

## Goal

`node scripts/tsl-census.mjs` runs the new front-end over qadi core (`QADI_SRC` / `../qadi`, skipping gracefully if absent) and writes per-declaration outcomes, the refusal-code ranking, timings and a comparison with the legacy census. `bench-front.mjs` measures the 47-fixture corpus.

## Why

TSL-C1/C2/P1/P2 are measured here. EV-19 gives the expectation (≈ 0.69 s for qadi core). The comparison with the legacy census feeds the parity report and shows whether construct-based lowering beats idiom rounds (TSL-M1).

## Read first

- `scripts/qadi-census.mjs` (the output shape to mirror)
- [EV-03, EV-19](../../../../.research/evidence/EVIDENCE-LOG.md)

## Deliverables

- `scripts/tsl-census.mjs` (`--bench`, `--corpus <name>` for P6), writing `.reports/tsl/census/qadi.json` (canonical) and a markdown summary; every census output records the qadi SHA (`git -C $QADI rev-parse HEAD`) and the TypeScript version string (review I4, I12); `--corpus generality` works as soon as T-P6-01 has vendored the corpus (TSL-C3 baseline at P0, if H-4 is resolved by then)
- `scripts/bench-front.mjs` writing `.reports/tsl/bench/front.json`

## Instructions

1. Use qadi's own `tsconfig.src.json` (EV-19). Advisory diagnostics are counted separately (EV-20).
2. The comparison table per module: legacy extracted / new extracted / new refused codes.

## Acceptance criteria

- [x] with a qadi checkout: the census prints `<extracted>/<declared>` and the run is deterministic (two runs, identical JSON)
- [x] the bench prints ms for 47 fixtures (TSL-P1) and ms/kLOC for qadi (TSL-P2)
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Don't commit absolute paths from the qadi checkout. Make them relative to `QADI_SRC`.

## Out of scope

- Improving the numbers (later capability tasks)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-28T05:15Z · omp-proc-m0-06 · in-progress → review
- Did: `scripts/tsl-census.mjs` — census v2 over the NEW pipeline. Worker isolation: each qadi file extracts in a fresh child process (`--worker` mode) because cold extraction can panic/desync the native checker; a failed worker degrades to ONE module row with a stable classification (`native-panic` / `checker-channel-desync` / `worker-failed`) — raw stderr goes to stdout only, so the canonical JSON is deterministic. Per-file ephemeral tsconfigs extend qadi's own `tsconfig.base.json` (tsconfig.src's `composite: true` desyncs the checker channel on files the base config extracts cleanly — probe 2026-09-28: Permission ok via base, broken via src; the EV-19 intent "qadi's real compiler options" is preserved). The generated configs live in `$QADI/node_modules/.cache/tsl-census/` (gitignored, never committed; no absolute qadi paths in tracked outputs — module sources are relative to QADI_SRC). Canonical `.reports/tsl/census/qadi.json` (censusVersion tsl-census/0): per-module declared/extracted/typeOnly/refused + refusal codes, code ranking, per-module LOC, checker advisory count (EV-20, via the new `onLoaded` hook reading `project.advisory`), qadi SHA + TS version, and the legacy-comparison table (legacy extracted / new extracted / new refused codes; legacy runs in-process per the old script's shape). NO wall-clock stamps — determinism verified byte-identical across two full runs. `scripts/bench-front.mjs`: 47-fixture ms (TSL-P1) + qadi ms and ms/kLOC (TSL-P2, via the exported `measureQadiTimings`); writes `.reports/tsl/bench/front.json`. `--corpus generality` skips gracefully (T-P6-01 not vendored). `extractProgram` gained `onlyModule` + `onLoaded` options (effective touches beyond the task list, declared here: packages/front/src/lower/module.ts).
- Acceptance: census prints `22/92 declarations extract across 42 modules (qadi @ dd4d2479…)` — 31 of 42 modules degrade with native-checker panics (PRE-EXISTING: identical on main at claim time; probed — project open is always clean, the panic is in per-declaration lowering; flagged for follow-up); determinism: two runs byte-identical (`cmp` clean). Bench: `47/47 fixtures in 12828 ms` (TSL-P1); qadi 2927 ms / 1345 LOC = 2176 ms/kLOC (TSL-P2). `pnpm check` exit 0 (check-plan 150 valid, golden freshness, front hygiene, determinism steps, assumption lint 47 modules / 0 undeclared).
- Evidence: branch `tsl/T-P0-13-census-v2`; scripts/tsl-census.mjs, scripts/bench-front.mjs, .reports/tsl/census/qadi.json, .reports/tsl/bench/front.json, packages/front/src/lower/module.ts.
- Deviations: (1) packages/front/src/lower/module.ts changed outside `touches` — the `onlyModule`/`onLoaded` extract options the census workers need. (2) Extends `tsconfig.base.json` instead of `tsconfig.src.json` (composite desyncs the checker channel; intent preserved, documented above). (3) Timings are printed and stored ONLY in the bench artifact: the census JSON excludes them so the byte-determinism acceptance can hold at all. (4) The qadi ms/kLOC (2176 ms/kLOC isolated workers) is NOT comparable to EV-19's 59 ms/kLOC batched-probe number — worker-per-file isolation trades speed for panic containment; improving the numbers is out of scope per the task.
- Open: the 31-module native panic set is the big P0-exit risk (it caps the new pipeline's measurable qadi extraction at ~24% of declared). Probe data: open always clean; lowering panics; same-session retries desync the channel (never attempted). Suggest a dedicated hardening task before T-P0-EXIT bisects the first panicking construct.
- Next: Reviewer — rebase onto main before merge; `.reports/tsl/census/qadi.json` is committed deterministic content, `.reports/tsl/bench/front.json` contains durations by design and will differ on regeneration.
- Review round 2 (2026-09-28T06:20Z, omp-proc-m0-06): rebased onto latest main. The reviewer's nondeterministic-sha finding is FIXED at both suspected sources: (a) failure rows now carry ONE stable marker (`panic: "extraction-failed"`) — which mode a worker hits (native panic vs channel desync vs nonzero exit) varies run to run, and recording the mode made the artifact hash vary; raw stderr detail stays on stdout; (b) module rows are explicitly sorted by source path before serialization (defensive canonical order). Schema re-verified: no ms/timing fields in the census JSON (durations live in bench-front only); per-module advisory counts are checker-derived and stable for the pinned TS. Verification: two back-to-back runs byte-identical (sha256 b95856a5…), and a COLD detached worktree regenerates the committed artifact byte-identically (`QADI_SRC=<qadi> node scripts/tsl-census.mjs` — note the cold run needs QADI_SRC when the checkout does not sit beside `../qadi`). `pnpm check` exit 0 (needed one `pnpm install` after rebase for T-PS-01's z3-solver).
