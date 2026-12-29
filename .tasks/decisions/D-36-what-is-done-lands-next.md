---
id: D-36
title: "Does a finished task wait for the rest of its group?"
status: decided
decided_by: "orchestrator, 2026-12-29, from the study of obj-O3-375 of the last 48 hours; open to the human owner's veto"
date: 2026-12-29
epics: [TRK]
adrs: []
reopens: []
human_gate: null
---

# D-36 — What is done lands with the next landing; two landing places for 48 hours

## Question

39 % of the time between the claim of a task and its merge is finished work that waits for its landing (T-P6-378). What does it wait for, and which one change saves most, without a tree that is checked less?

## Findings (27 December 12:00 to 29 December 12:00)

187 tasks landed, in 70 landings. From `done` written to on `main`: 1.9 h for the middle task, 3.1 h on average, 582 h in all. Read from the agents' transcripts and the reflog of `main`, minute by minute; the rules of the division are those of the study.

| What a finished task waited for | Hours | Share |
|---|---|---|
| Other tasks of its group that were not `done` | 199 | 34 % |
| Repair or rebase after its first gate had begun | 109 | 19 % |
| Its gate, runs that ended red or refused | 73 | 13 % |
| Its gate, runs that ended green | 59 | 10 % |
| Not begun while another landing had its gate | 120 | 21 % |
| Not begun, and nobody ran a gate | 22 | 4 % |

Of the 92 finished tasks that waited for one of their group, 5 lay above an unfinished one in the same branch, 3 of them with a file in common. The others could have landed as they were.

A rough model draws the length of each landing from those that happened. It gives, in hours of waiting:

| | The second landing costs nothing more | 15 min more | 30 min more | 1 h more |
|---|---|---|---|---|
| Two places, six tasks each | 261 | 301 | 324 | 369 |

As it was: 582 h. One place with six tasks: 631 h, more than before. The model does not know that two landings make each other slower.

## Options considered

- **A. As before:** a train of at most four branches (§9.1), and a slice that lands whole (§16).
- **B. What is done lands next, at most six tasks, in two places (chosen; the places as a trial).**
- **C. Three places.** It saves about 60 h more in the model and takes processor time that is short. No.

## Decision

Option B, as PROTOCOL §9.2 states it. It replaces the limit of four branches and the sentence of §16 that a slice merges whole. No check is left out: the tree that reaches `main` was judged whole by its own gate, also when another landing came first.

## Consequences

- A slice can be on `main` in part. Each case was `done` and reviewed by itself, so what is there is complete; two cases that are right only together are done together.
- The landing that comes second runs its gate again on the new tree.
- **Measured until 31 December:** what the second run costs, how often it is red, and the same table again.
- **Way back:** when the second runs eat the gain, there is one place again. Who may go in stays.
