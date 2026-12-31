---
id: T-P6-789
title: "A gate can be told to take whole suites: the cli and drt suites of a wide task no longer wait behind the gate"
phase: P6
lane: process
status: claimed
owner: obj-landing-1
claimed_at: 2026-12-31T18:58Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/gate.mjs"
  - "scripts/gate-together.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "tests/gate-table.test.ts"
  - "tests/gate.test.ts"
  - "tests/gate-merge.test.ts"
  - "tests/gate-together.test.ts"
  - "tests/support/gate-world.ts"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-789 — A gate can be told to take whole suites

> **Filed 2026-12-31 under PROTOCOL §16** (O3) by landing place 1, on the coordinator's order. The proposal is of landing place 2, who read the code for it.

## Goal
`node scripts/gate.mjs --suite cli --suite drt` runs those suites as checks of the gate, and a merge waits for them.

## Why
A changed path asks for the checks of the gate. A change of `packages/front` alone asks for no `cli-suite` and no `drt-suite`; the gate says so (`NOT RUN HERE`). For a task that its reviewer calls wide, the landing places run both by hand. The queue of `scripts/heavy.mjs` holds such a run back while a landing runs, so it begins when the gate has ended. In the last landing, T-P6-787, the gate was green at 19:02 and the run beside it had only begun. A script at each landing place, and no rule of the gate, then kept the merge from going without it.

## Plan
1. `--suite <name>`, more than once, for `front`, `translate`, `cli` and `drt`. `pick` adds those rows to the ones that the paths ask for. As checks of the gate they go before a run that can wait.
2. What was asked is kept with the records of the gate, for each task. A later gate of that task and its `--merge` ask for the same suites; without a green record the merge is refused.
3. `scripts/gate-together.mjs` hands the option on, also when it looks for the branch at fault.
4. One sentence in PROTOCOL §9.2: a wide task names its suites with `--suite`.

## Rules
- The option only adds checks. It never takes one away.
- A name that is no suite is an error (exit 2), before anything runs.
- A gate without the option, for a task that never had it, does what it did.

## Acceptance
- [ ] `tests/gate-table.test.ts`: a row for each rule above
- [ ] A test of the merge: refused while an asked suite has no green record, also when the merge does not name the suite
- [ ] A test of `gate-together.mjs`: the option reaches the gate, the merge and the question for one check
- [ ] Hand-applied mutants of each rule are killed
- [ ] `node scripts/check-gate-readers.mjs --any`, `node scripts/check-test-types.mjs` and the tests that read `gate-rules.mjs` are green
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
