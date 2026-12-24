---
id: D-29
title: "Does a task wait for a full check before it merges?"
status: decided
decided_by: "orchestrator, on the human owner's instruction of 2026-12-24 (\"make the developement the fastest possible\", no waiting for tests to finish); open to the human owner's veto"
date: 2026-12-24
epics: [TRK]
adrs: []
reopens: []
human_gate: null
---

# D-29 — Merge on a short gate; one sentinel runs the full check on `main` afterwards

## Question

The owner asked for the fastest possible development. Must a task still wait for a full check before it merges?

## Findings (2026-12-24)

- 37 agent runs since 10:34 took 1,325 agent-minutes: 37 % waiting for a full check, 34 % waiting for other test runs, 21 % running short commands, 7 % thinking and writing.
- One full check runs at a time and took 26 to 35 min. Five tasks had two of them.
- Five of the 11 reviewed tasks went back to the implementer, mostly for a missing test row.

## Options considered

- **A. Keep the full check before the merge, and make it shorter.** `main` is never red, but every task still queues for one slot.
- **B. Merge on the pre-merge gate; check `main` afterwards (chosen).** No task waits for a full check. `main` can be red for a while.

## Decision

Option B, as PROTOCOL §9.2 states it. The D-numbers 23 to 28 are left free for the programme that has reserved them (T-P6-121).

## Consequences

- A defect that only the full check sees reaches the local `main` and stays there until the sentinel finds it, about one full check later, or two when a check was already running. Then it is fixed or reverted by a new commit.
- `origin/main` receives only commits the sentinel found green, so what is published is still fully checked.
- No test is removed or weakened, and the phase and epic exits keep their full check before the merge.
- **Way back:** if more than 1 sentinel run in 4 is red because of a merged task, the orchestrator tells the owner and §9.1 applies again.
