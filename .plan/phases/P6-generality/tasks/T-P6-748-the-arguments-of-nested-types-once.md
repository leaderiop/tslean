---
id: T-P6-748
title: "The arguments of nested generic types are listed once, not once for each type around them"
phase: P6
lane: front
status: claimed
owner: obj-O7
claimed_at: 2026-12-30T23:25Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/types/mapped-once.ts"
  - "packages/front/test/long-programs.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-748 — The arguments of nested generic types are listed once

> **Filed 2026-12-30T23:25Z under PROTOCOL §16** (O7), from the line "Types of one generic nested in each other" of O7 in `.plan/OBJECTIVES.md`, measured again on main.

## Goal
Four times as many levels of one generic type in another take about four times the steps of the extraction, also when a level names the next one twice.

## Why
Processor time of the extraction, 2026-12-31, one run each on a full machine:

| the types | levels | time |
|---|---|---|
| `interface B<T> { readonly v: T }`, `type A0 = B<A1>`, … | 25, 60, 100, 200 | 0.2, 2.3, 5.0 and 12.0 s |
| `interface B<T, U> { readonly v: T; readonly w: U }`, `type A0 = B<A1, A1>`, … | 14, 18, 22 | 0.6, 4.2 and 31.7 s: exponential |

`repeatedExpansion` of `types/mapped-once.ts` asks whether a type argument holds an argument of an instantiation of the same generic around it. It walks all that the argument holds again for each instantiation around it, 16 levels deep and on every path, and asks the checker at each step: 5.1 of the 5.7 s that the types of 60 levels take.

## Scope
What a type holds in its type arguments, up to the same depth, is listed once by type. Which types are refused does not change.

## Acceptance criteria
- [ ] Both shapes are rows of `long-programs.test.ts`, red before the change.
- [ ] A generic that enters itself at a larger argument is refused as before.
- [ ] The committed TSIR of the corpus and of the recorded programs is the same.

## Log
