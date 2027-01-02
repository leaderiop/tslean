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
  - "docs/unsupported-features.md"
  - "fixtures/golden/tsir/manifest.json"
  - "lean/TsLean.lean"
  - "lean/TsLean/Match.lean"
  - "lean/TsLean/Regex.lean"
  - "lean/TsLean/Tests/Regex.lean"
  - "packages/cli/src/key-order.ts"
  - "packages/cli/test/drt-matches.test.ts"
  - "packages/cli/test/fixtures/drt-matches/matches.node.ts"
  - "packages/cli/test/fixtures/drt-matches/matches.ts"
  - "packages/cli/test/fixtures/drt-matches/tsconfig.json"
  - "packages/cli/test/order-of-assumed-keys.test.ts"
  - "packages/cli/test/own-keys.test.ts"
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/src/own-keys.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/src/lower/expr/array.ts"
  - "packages/front/src/lower/expr/assume-cast.ts"
  - "packages/front/src/lower/expr/field.ts"
  - "packages/front/src/lower/expr/unknown-elements.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/mono.ts"
  - "packages/front/src/no-prototype.ts"
  - "packages/front/src/own-keys.ts"
  - "packages/front/src/specs.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/unknown-holders.ts"
  - "packages/front/test/fixtures/construct-coverage/rows/expressions.ts"
  - "packages/front/test/fixtures/library-member-by-key/input.ts"
  - "packages/front/test/fixtures/regex-literal/input.ts"
  - "packages/front/test/fixtures/regex-match/input.ts"
  - "packages/front/test/instance-id-schema.test.ts"
  - "packages/front/test/library-member-by-key.test.ts"
  - "packages/front/test/match-aliases.test.ts"
  - "packages/front/test/no-prototype.test.ts"
  - "packages/front/test/own-keys.test.ts"
  - "packages/front/test/regex-literal.test.ts"
  - "packages/front/test/regex-match.test.ts"
  - "packages/front/test/specs-wiring.test.ts"
  - "packages/front/test/string-or-array-unions.test.ts"
  - "packages/smt/src/encode.ts"
  - "packages/smt/test/encode.test.ts"
  - "packages/translate/src/builders.ts"
  - "packages/translate/src/codec.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/expr/array.ts"
  - "packages/translate/src/expr/claims.ts"
  - "packages/translate/src/expr/declared-types.ts"
  - "packages/translate/src/expr/element-narrowing.ts"
  - "packages/translate/src/expr/ext-call.ts"
  - "packages/translate/src/expr/field.ts"
  - "packages/translate/src/expr/index-read.ts"
  - "packages/translate/src/expr/iteration.ts"
  - "packages/translate/src/expr/lib-call.ts"
  - "packages/translate/src/expr/match-items.ts"
  - "packages/translate/src/expr/rebinding.ts"
  - "packages/translate/src/external-operands.ts"
  - "packages/translate/src/externals.ts"
  - "packages/translate/src/facade.ts"
  - "packages/translate/src/held-types.ts"
  - "packages/translate/src/lean-parts.ts"
  - "packages/translate/src/regex-term.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/types.ts"
  - "packages/translate/test/fixtures/library-member-by-key/input.ts"
  - "packages/translate/test/fixtures/match-keys/input.ts"
  - "packages/translate/test/fixtures/match-keys/tsconfig.json"
  - "packages/translate/test/fixtures/match-operations/input.ts"
  - "packages/translate/test/fixtures/match-operations/tsconfig.json"
  - "packages/translate/test/fixtures/regex-literal/input.ts"
  - "packages/translate/test/held-types-compared-once.test.ts"
  - "packages/translate/test/library-member-by-key.test.ts"
  - "packages/translate/test/match-keys.test.ts"
  - "packages/translate/test/match-operations.test.ts"
  - "packages/translate/test/regex-literal.test.ts"
  - "packages/tsir/src/builtins/external-operands.ts"
  - "packages/tsir/src/builtins/regex.ts"
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/value.ts"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/test/match-type.test.ts"
  - "packages/tsir/test/regex.test.ts"
  - "packages/tsir/test/sample.tsir.json"
  - "packages/tsir/test/spread-calls.test.ts"
  - "packages/tsir/test/version.test.ts"
  - "spec/changes/CCR-EL-852.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/009-drt-encoding.md"
  - "spec/components/012-jsstring-semantics.md"
  - "tests/list-places-guard.test.ts"
  - "tests/list-places.json"
  - "packages/translate/test/recorded/**"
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
