---
id: T-P6-845
title: "A match has a type of its own: `m.index`, `m.input` and `m.groups` are accepted and proven"
phase: P6
lane: front
status: claimed
owner: obj-O1
claimed_at: 2027-01-02T01:08Z
size: L
priority: normal
depends_on: [T-P6-840]
human_gate: null
touches:
  - "lean/TsLean/Regex.lean"
  - "packages/tsir/src/builtins/regex.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/lower/expr/field.ts"
  - "lean/TsLean/Tests/Regex.lean"
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/test/regex.test.ts"
  - "packages/translate/src/regex-term.ts"
  - "packages/translate/test/regex-literal.test.ts"
  - "packages/translate/test/fixtures/regex-literal/input.ts"
  - "packages/front/test/regex-literal.test.ts"
  - "packages/front/test/fixtures/regex-literal/input.ts"
  - "tests/list-places.test.ts"
  - "tests/list-places.json"
  - "spec/components/012-jsstring-semantics.md"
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

### 2027-01-02T01:08Z · obj-O1 · claim
- Taken over from obj-O7 on the order of the coordinator while T-P6-840 is in review: first the study and the plan, then the parts that no file of T-P6-840 needs. `touches` names only files that no open task holds; `own-keys.ts`, `no-prototype.ts`, EL-COMP-007 and the tests of T-P6-840 come in when that task has landed.
- It lands only after Gate 0 (T-P6-316), since it widens what is accepted (D-31).

### 2027-01-02T01:35Z · obj-O1 · what the coordinator agreed to
- The TSIR marks the list type of a match, the Lean type stays separate. Every place in the source that asks for a list gets one line in a table: right for a match as it is, converts first, or refuses; a test counts the places.
- One program per list operation of the table of built-ins has a match as receiver and as argument, through to Lean.
- Becoming a `string[]` is another name of the same value, never a copy. At `string[]` the refusal of T-P6-839 stays for a list that may come from a match.
- Named groups `(?<name>…)` come from T-P11-13 into this task, since `m.groups` has no content without them.
