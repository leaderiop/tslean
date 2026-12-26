---
id: D-32
title: "What does TSL-C3 count, and where is 60 % required?"
status: decided
decided_by: "human owner, 2026-12-26 (H-20): the recommendation of study section 7.3 is applied with all others"
date: 2026-12-26
epics: [TRK]
adrs: []
reopens: []
human_gate: null
---

# D-32 — Count the code that runs, only when it agrees with Node; 60 % at the exit of P14

## Question

H-15 made 60 % of 525 declarations a hard gate of P6. With the present rules at most 251 can ever count (no `any`), or 266 (no heap). What replaces it?

## Decision

One decision with three parts; none is valid alone.

1. **Rows.** Values and own class members: 558 at 71744b2c2. Inherited copies and re-exports are no rows. Types are reported beside the score.
2. **When a row counts.** Level L3: Lean accepts it, no opaque built-in is in its answer, and it was compared with Node with no difference. While a false statement is open the score is published as "not valid".
3. **Where.** The hard row "at least 60 %" (335 of 558) moves from the P6 exit to the **P14 exit**. On the way there are two hard floors at the P11 exit: at least 60 % in std-semver and in tempo, each on its own.

The H-15 score is printed beside the new one until the P11 exit.

## Why this is not a lower bar

Today's value falls from 23.6 % to 17.4 %, and to about 15.4 % without the functions that rest on opaque built-ins. The distance to the goal grows from 191 rows to at least 238. The upper bound after P13 is 264 (47.3 %), so an earlier date would be a promise nobody can keep.

## Consequences

- H-15's rule "a stricter definition never moves the threshold" is changed by its owner for this one case.
- P6 closes on truth: no false statement, no accepted program that Lean rejects, a level for each declaration.
- The number is not called "TypeScript coverage" before the second corpus (T-P9-22) exists.
- Built by T-P6-320. Until it lands, the census prints the H-15 score.
