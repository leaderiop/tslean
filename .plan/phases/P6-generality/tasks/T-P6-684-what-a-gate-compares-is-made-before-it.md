---
id: T-P6-684
title: "What a check of the gate compares with a fresh run is made before the gate"
phase: P6
lane: process
status: review
owner: obj-O7-rev-421
claimed_at: 2026-12-30T01:46Z
size: S
priority: critical-path
depends_on: [T-P6-670]
human_gate: null
touches:
  - ".plan/PROTOCOL.md"
  - "scripts/check-steps/71-census-freshness.mjs"
  - "scripts/check-steps/81-lean-scenarios.mjs"
  - "scripts/check-steps/88-census-generality-fresh.mjs"
  - "scripts/check-steps/88-qadi-e2e-fresh.mjs"
  - "scripts/check-steps/README.md"
  - "scripts/gate-together.mjs"
  - "scripts/gate.mjs"
  - "scripts/lean-scenarios.mjs"
  - "scripts/lib/census-generality.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/lib/generators.mjs"
  - "scripts/lib/left-files.mjs"
  - "scripts/lib/qadi-figure.mjs"
  - "scripts/lib/qadi-publish.mjs"
  - "scripts/run-check.mjs"
  - "scripts/run-generators.mjs"
  - "scripts/take-made.mjs"
  - "scripts/tsl-census-generality.mjs"
  - "scripts/tsl-census.mjs"
  - "tests/census-generality.test.ts"
  - "tests/gate-table.test.ts"
  - "tests/gate-together-made.test.ts"
  - "tests/gate.test.ts"
  - "tests/qadi-publish.test.ts"
  - "tests/run-generators.test.ts"
  - "tests/step-record.test.ts"
  - "tests/support/gate-world.ts"
  - "tests/take-made.test.ts"
  - "tests/worker-result.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-684 — What a gate compares is made before it

> **Filed and claimed 2026-12-30T01:46Z under PROTOCOL §16** (O3) by obj-O7-rev-421 on the coordinator's order.

## Goal
No gate goes red because a committed file is old that a command of this repository makes.

## Why
In the night of 2026-12-29 to 30 the gate of place 2 was red after 18 minutes: `.reports/tsl/census/qadi-e2e.json` was old. The generators of a landing (`MAKERS` in `scripts/lib/gate-rules.mjs`) do not make it, though the check `qadi-e2e` compares it. And where a generator is there, its check measures all of it a second time.

## Instructions
1. Each committed file that a check of the gate compares with a fresh run is made in the generator step of a landing. Which ones those are follows from the table of the gate; nobody types a second list. A command that takes hours, or a file that no change of ours moves, stays out by name and with its reason.
2. A row that is red when a check compares a committed file and no generator makes it.
3. A generator and the check that compares share one run: what the generator has written is recorded as green under the inputs of the step (`scripts/lib/step-record.mjs`), so that the gate reuses it. A changed input, a red run and a killed run leave no such record.

## Acceptance criteria
- [x] The list of what was missing, with what was done for each
- [x] The row of 2 is red without the generator of `qadi-e2e.json`
- [x] Rows for 3: reused after the generator; not reused after a change of an input, after a red one, and after one that was ended
- [x] The time of the generator and of the check behind it, before and after
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T02:35Z · obj-O7-rev-421 · claimed → review, on top of tsl/O3-final (bd0a9ffaa: T-P6-638, 447, 452, 662, 670)
- What was missing, found from the table of the gate (every `--check` it runs, itself or in a check-step), from the scripts called `gen-*` and from the variables with which a test writes its golden. All five are made now:

| File | Compared by | Command | Alone, at weight 5, load about 70 |
|---|---|---|---|
| `.reports/tsl/census/qadi-e2e.json` and the two documents with its sentence | `qadi-e2e`, step 88 | `tsl-census.mjs --translate` | 198 s |
| `.reports/tsl/census/qadi.json` | `outcomes`, step 71 | `tsl-census.mjs` | 579 s |
| `packages/cli/test/fixtures/lean/*.scenario.json` | `lean-scenarios`, step 81 | `lean-scenarios.mjs --write --build` (new flag: it builds the library first) | 271 s |
| `docs/unsupported-features.md` | `front-suite` | `gen-unsupported-features.mjs` | 9 s |
| `packages/tsir/test/fixtures/mutation-catalogue/` | `tsir-suite` | the test with `TSL_UPDATE_CATALOGUE_GOLDEN=1` | 6 s |

- The generality census had a generator, but only a change of `fixtures/generality/` or of the census itself asked for it, while its check runs for each change of the pipeline. It is asked for as its check is now (356 s).
- Not made, with the reason in `NOT_MADE` or in the test: `drt/mutation.json` (hours), the other evidence of `.reports/` (no check makes it again), the rows of `spec/CHANGES.md` (`gate.mjs --merge` writes them), `lookalikes-table.ts` (from a file of Unicode that is not here).
- Limit of the row: a test that compares a committed file with a fresh one, and has neither a `--check`, a `gen-*` script nor a `TSL_UPDATE_` variable, is not found by it. The goldens of the first extractor (`fixtures/golden/`) are of that kind, and I did not look for others.
- `GENERATED` follows from `MAKERS` and `NOT_MADE` and is no second list. A maker without `reads` is asked for when its check is. That of the number of qadi is asked for by the whole pipeline too: the gate leaves that check to the sentinel, so an old file would turn main red.
- These long ones run once on top of all branches (`gate-together.mjs`). When one moves a file or fails there, it runs behind each branch that asks for it, so that the right branch goes out.
- One run: `scripts/keep-made.mjs <step> -- <command>` records the check-step for what the generator wrote, and the gate runs those four steps with `--step --kept`. The checks behind the four generators took 1 s each and said REUSED.
- `tsl-census.mjs --translate` takes a recorded answer of Lean too, and a stale file is reported with the fields that differ (wish of a7951d5ea849e3dc6).
- Cost to weigh: the long ones run one after the other before the gate, where their checks ran beside others. The work is the same, but the gate begins later. How much at the weight of a landing is not measured.
- Real runs: each of the six commands ran once here. No file moved but `qadi-e2e.json`, which is old on the base; the two changes behind that are in the landings (7abd6192f, bc11bafb5), so it is not in this branch.
- Tests: 40 files, 1,441 of 1,446 green on 02ce16f34; the five red rows were from this change and are repaired; their files and the guards ran green after that. `static-steps`, `guards`, `source-readers`, `source-rows`, `test-lists` and `documents` green on 5252fdf39. `check-test-types` ok.
- Hand mutants, all red: the generator of `qadi-e2e.json` taken out; a record although another input changed; a record after a red command; a record that begins after the command; the top of the stack not asked. Not run: the whole suites and `pnpm check` (the gate, the sentinel).
