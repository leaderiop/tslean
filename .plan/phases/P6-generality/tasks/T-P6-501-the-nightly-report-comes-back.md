---
id: T-P6-501
title: "Every nightly run is red and its report never reaches the repository: the committed one is a month old, although each night compares a million cases"
phase: P6
lane: process
status: claimed
owner: obj-O1-rev-401
claimed_at: 2026-12-28T11:39Z
size: M
priority: normal
depends_on: [T-P6-500]
human_gate: null
touches:
  - ".github/workflows/nightly.yml"
  - "tests/nightly-workflow.test.ts"
  - "scripts/mutation-runner.mjs"
  - "scripts/fetch-nightly-report.mjs"
  - "tests/fetch-nightly-report.test.ts"
  - ".reports/tsl/drt/nightly.json"
  - ".reports/tsl/nightly/README.md"
  - ".plan/KPI-GATES.md"
  - "scripts/lean-canary.sh"
  - "scripts/lean-canary-known.txt"
  - "tests/lean-canary.test.ts"
  - "scripts/ts-canary.sh"
  - "scripts/ts-canary-known.txt"
  - "scripts/canary-known.mjs"
  - "tests/ts-canary.test.ts"
  - "vitest.config.ts"
kpis: [TSL-S3]
adrs: []
evidence: []
ccr: null
---

# T-P6-501 — The nightly report comes back into the repository

> **Filed 2026-12-28T11:39Z under PROTOCOL §16** by obj-O1-rev-401, a slice of O9, on the coordinator's order. It takes instruction 4 of T-P6-313, whose assumption was wrong: the nightly does run.

## Goal
A red night means that something is wrong, and `.reports/tsl/drt/nightly.json` is the report of the newest night whose differential job was green.

## Why
`.github/workflows/nightly.yml` ran in each of the 16 nights from 2026-12-13 to 2026-12-28, and every run is red. In the six that were opened the job `drt` is green; the last: 1,000,157 cases, 0 divergences. Three other jobs make the night red: `mutation-liveness`, whose runner is stopped on purpose (D-21), and the two canaries (T-P6-500, T-P6-502). The report stays an artifact of the run, so the committed one is of 2026-11-29. A run that is red every night tells nobody anything.

## Instructions
1. `mutation-liveness` says "deferred by D-21" and is green with that notice as long as `MUTATION_DEFERRED` of `scripts/lib/check-profile.mjs` is true. When it is false, the job judges as before, without another change.
2. The report comes from the job `drt` and is judged by that job alone.
3. `scripts/fetch-nightly-report.mjs` fetches the report of the newest run whose job `drt` is green. It checks that the run belongs to this repository and this workflow, that its commit is on `main`, and the number of cases and the verdict. It is run once a day and commits only the report file, under the main lock. The sentinel only calls it; the coordinator reads the text of that call before it is used.
5. `lean-canary` has a known failure, like the ratchet for tests: `scripts/lean-canary-known.txt` names T-P6-502, the version, the modules and their errors. The job is green with a notice only while exactly that fails. Another version, module or error is red, and so is a candidate that builds, with the text "T-P6-502 can start".
4. The age is shown in KPI-GATES, and it is red only at a phase exit or a release. No daily check turns red by time alone.

## Acceptance criteria
- [ ] The step of the liveness job, run as GitHub runs it: green with the notice while deferred, and with the constant at false red on the same ledger
- [ ] Rows for the script, each refused with its reason: another repository, another workflow, a commit that is not on `main`, too few cases, a verdict that is not `pass`, a run whose `drt` is not green; and a run that is red for another job is taken
- [ ] The script changes and commits one file, and nothing when the report is the one it has
- [ ] The report of the newest green night is committed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- What the generator draws (T-P6-313), and the canaries.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T11:56Z · obj-O1-rev-401 · plan amendment
- Instruction 5 and its three files, by the coordinator's word: the Lean canary alone would keep every night red until the upgrade.

### 2026-12-28T12:07Z · obj-O1-rev-401 · plan amendment
- One rule for the known failure of both canaries, by the coordinator's word: the TypeScript canary names T-P6-505. Stands on T-P6-500's branch; both land together.
