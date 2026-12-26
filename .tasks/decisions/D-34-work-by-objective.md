---
id: D-34
title: "Single tasks or objectives?"
status: decided
decided_by: "human owner, 2026-12-26: \"you can drop this organisation and work with teh way you find effective. for example you can turn the tasks to objectives\"; the form is the orchestrator's"
date: 2026-12-26
epics: [TRK]
adrs: []
reopens: []
human_gate: null
---

# D-34 — P6 is worked by objective

## Question

Does the split of P6 into 133 open tasks help the work, or does it slow it down?

## Measured (24 hours before 2026-12-26 21:30 CET)

| Agent hours | Use |
|---|---|
| 182 | implementing, 65 runs |
| 108 | reviews, 83 runs |
| 64 | 19 runs that waited for a file or a task and gave the task back |
| 27 | fixes after a review, 28 runs |

51 merges came out of it. 74 of the 133 open P6 tasks have size S, and many are forms of one rule: T-P6-293 came back three times with another form of the same defect. Each small task pays for its own reading, claim, worktree, review and gate, and waits for its neighbour in the same file.

## Decision

1. The open tasks of P6 are grouped in 9 objectives, `.plan/OBJECTIVES.md`. An objective says what is true when it is reached.
2. One agent owns an objective at a time, and works on it in **slices**. A slice is one general rule with all the cases it closes: one worktree, one branch, one review, one merge.
3. What a slice finds on the way is fixed in the slice when it has the same cause. Otherwise it is one line under the objective that owns it, not a new task file.
4. Not changed: an independent review of every slice, the gate before a merge, the sentinel, D-19 for two different owners, the acceptance criteria of every case, the gates T-P6-316 and T-P6-332. A false result still gets a critical-path task file and the edge of T-P6-316, so that no gate can pass over it.

## Rejected

- **Drop the task files.** Each holds a measured example and its acceptance criteria; without them a case is lost silently.
- **One agent for everything, no review.** Reviews found the unsound forms of T-P6-293.

## How we know it works

After two weeks or 20 slices (T-P6-378): agent hours per closed case, and hours of runs that gave their work back. If the hours per case did not fall, this decision is reopened.
