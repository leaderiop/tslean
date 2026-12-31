---
id: T-P6-766
title: "An optional field that also admits null (`precision?: number | null`) is refused TSL-E123, and with it each function that takes the record"
phase: P6
lane: front
status: claimed
owner: obj-O5
claimed_at: 2026-12-31T05:02Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/codes.ts"
  - "packages/front/test/**"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/codec.ts"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/src/expr/spread-merge.ts"
  - "packages/translate/src/expr/object.ts"
  - "packages/translate/src/expr/field.ts"
  - "packages/translate/src/expr/narrowing.ts"
  - "packages/translate/src/expr/declared-types.ts"
  - "packages/translate/test/**"
  - "packages/tsir/src/value.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/src/declared-values.ts"
  - "packages/tsir/test/**"
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/src/compare.ts"
  - "packages/drt/test/**"
  - "fixtures/provenance/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/009-discriminated-unions.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/changes/CCR-EL-766.md"
  - "docs/unsupported-features.md"
  - "packages/front/src/lower/expr/binary.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/translate/src/types.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/src/program.ts"
  - "packages/cli/test/optional-null-against-node.test.ts"
  - ".reports/tsl/census/generality/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "scripts/lib/census-against-node.mjs"
  - "fixtures/golden/tsir/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/drt/pr.json"
  - "lean/TsLeanCorpus/**"
  - ".reports/tsl/census/qadi-e2e.json"
  - ".reports/tsl/drt/mutation.json"
  - "vitest.config.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-766
---

# T-P6-766 — An optional field that also admits null

> **Filed 2026-12-31T05:02Z under PROTOCOL §16** (O5) by obj-O5, by order of the coordinator: the reason for refusal in O5 that the real programs hit most often.

## Goal
A record with a field `x?: T | null` is extracted, and a read of the field tells an absent field, `null` and a value apart as Node does.

## Why
TSL-E123 refuses 5 declarations of 2 of the 3 scored libraries: `RelativeOptions` and `relative` of tempo, `timeRegexSource`, `timeRegex` and `datetimeRegex` of zod. "No common literal tag property" has 7 in the census, but these are four causes, none with more than 3.

T-P6-56 gave `T | null | undefined` a type with two absent values (`TsLean.Nilable`) for parameters, locals and required fields. It left the optional field open, because the flag of the field and one `none` cannot tell the two apart.

## Instructions
1. The type of such a field is the option whose `none` is `both`, under the flag of the field. An absent key reads as `undefined`.
2. Look at each place that decides by the flag alone: the literal that leaves the field out, spreads and conditional spreads, a record handed to a wider or narrower type, the default in a pattern, the codec, `drt`'s generator and comparator, `analyze`.
3. What cannot be told apart in the model is refused, by a reason that names it. No emitted Lean that fails to elaborate.
4. Say how many of the 5 declarations are extracted afterwards, and what refuses the others.

## Acceptance criteria
- [ ] Node against the real Lean for absent, `undefined`, `null` and a value: `===` and `==` with both nils, truthiness, `??`, `?.`, a default in a pattern, the literal, the spread, the update
- [ ] `drt` draws all of them for such a field, and a wrong emission of one is found
- [ ] A form without an emission is refused, by a row for each
- [ ] A mutant for each new condition is killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
