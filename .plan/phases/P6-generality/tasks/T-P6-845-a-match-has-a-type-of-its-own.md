---
id: T-P6-845
title: "A match has a type of its own: `m.index`, `m.input` and `m.groups` are accepted and proven"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: L
priority: normal
depends_on: [T-P6-840]
human_gate: null
touches:
  - "lean/TsLean/Regex.lean"
  - "packages/tsir/src/builtins/**"
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/lower/expr/field.ts"
  - "packages/front/src/own-keys.ts"
  - "packages/front/src/no-prototype.ts"
  - "packages/translate/src/**"
  - "packages/drt/src/**"
  - "packages/front/test/own-keys.test.ts"
  - "packages/cli/test/own-keys.test.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/changes/CCR-EL-852.md"
kpis: [TSL-S2]
adrs: [ADR-EL-024]
evidence: []
ccr: CCR-EL-852
---

# T-P6-845 — A match has a type of its own

> **Filed 2027-01-01** by obj-O7 on the order of the coordinator, after the study for T-P6-840.

## Why
In the model a match is a plain list of texts from the moment `exec` gives it (`REGEXP_MATCH_ARRAY_TYPE`). So the carrier of `unknown` cannot bring its own keys `index`, `input` and `groups` along, and `m.index` is refused. The refusal of T-P6-839 keeps every theorem sound meanwhile, so this task is no edge of T-P6-316. It is to be done all the same: real programs read `m.index` and `m.groups`.

## Goal
1. The result of `exec`, of `match` without `g` and each element of `matchAll` has a Lean type that holds its elements, `index`, `input` and `groups`.
2. `m.index`, `m.input` and `m.groups` are accepted, compared with Node by drt, and can be proven about.
3. Such a match that becomes an `unknown` has its further own keys there, as T-P6-840 lets an `unknown` hold them. The refusal 1a of T-P6-839 (`TSL-E214`, `own-keys.ts`) falls away.
4. Every use of a match as a list that is accepted today stays accepted, with the same answer.

## Instructions
1. Study first: the programs of qadi's core, the outside projects and our corpus that use a match; how many read one of the three keys; what their generated Lean and their proofs look like afterwards. Send it to the coordinator before the build.
2. `groups` of Node has no prototype, and is `undefined` without a named group. Say what happens when it becomes an `unknown` (`a:prototype.*`, T-P6-421).
3. A match that is written to, sorted or given to code that takes a `string[]` keeps its keys in Node. One row each.

## Handoff
