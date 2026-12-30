---
id: T-P6-708
title: "The run of a constant asks the same questions about the functions it calls again for each constant: 853,361 where 7,033 are enough"
phase: P6
lane: translate
status: claimed
owner: obj-O7
claimed_at: 2026-12-30T15:28Z
size: S
priority: normal
depends_on: [T-P6-690]
human_gate: null
touches:
  - "packages/translate/src/model-run/run.ts"
  - "packages/translate/src/model-run/claims.ts"
  - "packages/translate/src/model-run/questions.ts"
  - "packages/translate/src/model-run/statements.ts"
  - "packages/translate/src/model-run/expr/call.ts"
  - "packages/front/test/support/calls-made.ts"
  - "packages/translate/test/initialiser-reach.test.ts"
  - "packages/translate/test/recorded/**"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-708 — What the run of a constant asks of an expression is asked once

## Goal
The translator asks once for each expression of the program what the emission checks of it, however many constants run it when the file loads.

## Why
The translator runs each constant that calls something, to know that Lean can finish it. In the seventh shape of T-P6-690 (`const u<i> = r<i>(1)`, where `r<i>` calls `r<i-1>`) the last of n constants makes n calls. Those calls are the program's own. The handoff of T-P6-690 says that all of the growth above 4 is that. It is not. Counted on its code (e0775d3cd), and with a trial that keeps the answers of `claimsOn` for the program:

| Constants `u<i>` | Calls the program makes | Questions asked (`checkedClaims`) | with the trial | Steps | with the trial |
|---|---|---|---|---|---|
| 60 | 1,830 | 7,440 | 537 | 4,540,369 | 3,529,868 |
| 240 | 28,920 | 116,160 | 2,157 | 42,091,217 | 25,436,018 |
| 960 | 381,480 | 853,361 | 7,033 | 302,186,826 | 168,062,402 |

At 960 the budget of the run ends some of them early: 401 of 2,880 declarations are refused, before and with the trial.

- Processor time of the translation at 960, once the program was warm: 11.2 s, and 8.8 s with the trial (one measurement each, busy machine).
- The answers of the translator are equal at 240 and 960, by a digest of all declarations.

`claimsOn` (`model-run/claims.ts`) keeps its answers in `Run.claimed`, and each constant is a `Run` of its own. Its comment already says that the answer is that of the expression.

A second one of the same kind, seen in the code and not measured: `narrowed` asks `ofHeldKind` again at each read of a local or a constant, and makes a scope for the question each time.

From 240 to 960 the trial still takes 6.61 times the steps, because the calls of the program grow 13.2 times. No limit of 5 can hold for this shape with the run in it.

## Instructions
1. The answers of `claimsOn` are kept for the program, not for the run.
2. `ofHeldKind` in `narrowed`: kept in the same way if its answer depends on the expression and its declared type alone. Show that first; if it does not hold, say why and leave it.
3. A row that counts with the run enabled: the questions grow with the expressions of the program, not with its calls.

## Acceptance criteria
- [ ] The row is red on the old source
- [ ] Questions and steps at 60, 240 and 960 are given, before and after
- [ ] The answers are equal on all our programs and on random ones with constants that call functions

## Handoff log
