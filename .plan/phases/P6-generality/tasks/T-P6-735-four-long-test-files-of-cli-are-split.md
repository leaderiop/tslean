---
id: T-P6-735
title: "Four long test files of cli become about thirteen, with the same rows"
phase: P6
lane: process
status: in-progress
owner: obj-O7-rev-421
claimed_at: 2026-12-30T21:18Z
size: M
priority: critical-path
depends_on: [T-P6-720]
human_gate: null
touches:
  - "packages/cli/test/**"
  - "packages/translate/test/recorded/requests/cli/analyze-lean-replay-real.json"
  - "vitest.config.ts"
  - "scripts/lib/gate-rules.mjs"
  - "tests/translate-front-free-guard.test.ts"
  - "tests/source-rows-guard.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-735 — Four long test files of cli are split

> **Filed 2026-12-30 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order. ab8aa09ce4c03d8c2 (obj-O7-rev-421) builds it after T-P6-720.

## Goal
No single file decides how long the cli suite of a gate takes, and no row is lost.

## Why
The rows of one file run one after the other. In the gate of 8402a5d78 the cli suite took 574 s, and 517 s of that was one file.

| File | In a gate | Its best | Rows | Longest row | Memory at its peak |
|---|---|---|---|---|---|
| `verify-shipped-build` | 515 s | 201 s | 7 | 30 % | 2.8 GiB |
| `walled-build` | 418 s | 135 s | 22 | 32 % | 4.7 GiB |
| `lean-compiled-files` | 388 s | 168 s | 14, one shared `beforeAll` | 35 % | 2.4 GiB |
| `analyze-lean-replay` | 305 s | 95 s | 38 | | 1.35 GiB |

**Calculated gain: the cli suite goes from 574 s to 340 to 415 s**, with the five or six places that 16 GiB give these files. A gate gains that only down to its next longest suite; script-tests took 426 s there.

**The limit stays 16 GiB** (the coordinator, 2026-12-30). With 24 the suite would take about 280 s, but by measured peaks one gate would then take 18 GiB for cli, 7.9 for script-tests and 11.3 for the largest suite beside them, so 37. §9.2 lets the gates of both landing places run beside each other: two gates and the check of main, at 22.7, are about 97 of the 93 GiB of the machine.

## Scope
1. Split the four files along their rows. A shared `beforeAll` is made once for each new file; when that costs more than the split gives, the file stays whole.
2. The new files get their rows in `SPAWNING_TESTS`, and what names an old file names the new ones.
3. No row changes its name, its body or its timeout.

## Acceptance
- [ ] The rows of the four files before and of the new files after, listed by vitest and compared by full name: the same set, each once, none skipped that was not
- [ ] The clock of the cli suite before and after, measured on one tree with these files not reused, beside the calculated gain. It lands only with at least half of that
- [ ] `pnpm check` exits 0

### 2026-12-30T21:18Z · obj-O7-rev-421 · todo → in-progress
- The coordinator puts it before T-P6-727. Added conditions: both clocks under the same load; how many places the memory really allowed; one more measurement with 24 GiB (one gate at a time, PROTOCOL §9.2).

### 2026-12-31T08:00Z · obj-O7-rev-421 · in-progress, the scope by the coordinator's order
- A fifth file: `proven-needs-every-step`. In it and in `verify-shipped-build` a result is shared first where the inputs are equal by content, and only what is still too large is split.
- There is no quiet window for a clock. The task is judged by processor seconds, memory peak and the number of builds and verifies, and by the clock of the first gates after it. This takes the place of the second acceptance line. The run with 24 GiB is dropped with it.
