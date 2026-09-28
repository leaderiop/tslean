---
id: T-P0-13
title: "Census v2 and front-end benchmarks"
phase: P0
lane: front
status: claimed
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

- [ ] with a qadi checkout: the census prints `<extracted>/<declared>` and the run is deterministic (two runs, identical JSON)
- [ ] the bench prints ms for 47 fixtures (TSL-P1) and ms/kLOC for qadi (TSL-P2)
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Don't commit absolute paths from the qadi checkout. Make them relative to `QADI_SRC`.

## Out of scope

- Improving the numbers (later capability tasks)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
