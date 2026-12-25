---
id: T-P6-178
title: "The `in` operator on records with no tag (tempo's `styleParts`)"
phase: P6
lane: front
status: claimed
owner: wf169-impl-T-P6-178
claimed_at: 2026-12-25T08:24Z
size: M
priority: normal
depends_on: [T-P6-160]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/untagged-record-union.test.ts"
  - "packages/front/test/fixtures/untagged-record-union/input.ts"
  - "packages/front/test/untagged-presence-test.test.ts"
  - "packages/front/test/fixtures/untagged-presence-test/**"
  - "packages/translate/test/untagged-presence-test.test.ts"
  - "packages/translate/test/fixtures/untagged-presence-test/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/009-discriminated-unions.md"
  - "fixtures/README.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: CCR-EL-394
---

# T-P6-178 — `in` on records with no tag

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf159-impl-T-P6-160` (instruction 3 of T-P6-160: does the `in` operator belong there or in a task of its own).

## Goal
`"date" in x`, where `x` is typed as records with no tag, is the presence of the field in the open record of T-P6-160, and a read the test narrows (`x.date`) is the field's value.

## Why
T-P6-160 maps the union and refuses every read of a field some member leaves out, so the program's own way to read one is `TSL-E201`. In tempo it is the first refusal of `getOffsetFormat` and `styleParts`. No function is extracted by this alone: `styleParts` also assigns `options.dateStyle` (`TSL-E215`) and builds an `Intl.DateTimeFormat` (`TSL-E205`). Measure both functions again before the claim.

## Read first
- `mapUntaggedRecords` in `packages/front/src/types/map-type.ts`; `undeclaredField` and `narrowedOpenRecord` in `packages/front/src/ownership/exact.ts`; EL-COMP-007 §6, *Records with no tag*; the `in` of an `unknown` local in `packages/front/src/lower/expr.ts` (T-P0-76)

## Instructions
1. A value typed `{ time: S }` may hold a `date` of any type: `"date" in x` is then `true` in Node, and the checker's narrowing gives `x.date` the type `S`. Decide what covers it: a flow into the union is refused unless exact (T-P6-160), so what is left is the program's boundary, a located reliance at the test. State the assumption, or refuse.
2. Take the narrowed read as the present field (a wrong narrowing is a model failure), and the `else` branch too: the checker narrows it to the members that do not require the field.
3. An assignment narrows as well (`const x: StyleObj = { date: "full" }`, then `x.date` or `f(x)`), refused `TSL-E305` today. The same reading of a narrowed place may admit it.
4. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/untagged-presence-test.test.ts packages/translate/test/untagged-presence-test.test.ts` → exit 0: Node-vs-Lean rows for the test and the narrowed read in both branches, and a use that stays refused
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the regenerated census
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- `in` on any other record; `TSL-E215`, `TSL-E205`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
