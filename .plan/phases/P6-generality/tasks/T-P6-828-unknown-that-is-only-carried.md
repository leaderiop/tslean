---
id: T-P6-828
title: "A value typed `unknown` that is only stored or passed on is refused in a field of a data class or a generic instance and in a constant"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: L
priority: normal
depends_on: [T-P6-825, T-P6-827]
human_gate: null
touches:
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/adapters/effect-types.ts"
  - "packages/front/test/unknown-carried.test.ts"
  - "packages/front/test/fixtures/unknown-carried/**"
  - "packages/translate/test/unknown-carried.test.ts"
  - "packages/translate/test/fixtures/unknown-carried/**"
  - "packages/translate/test/recorded/**"
  - "fixtures/provenance/**"
  - "scripts/effect-releases-programs.mjs"
  - "vitest.config.ts"
  - "docs/unsupported-features.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/011-effect-adapter.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/changes/CCR-EL-841.md"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: CCR-EL-841
---

# T-P6-828 — An `unknown` that is only carried

> **Filed 2027-01-01** by obj-O7, on the order of the coordinator. A new feature, no finding. **No code before the coordinator has accepted the rule.**

## Goal
T-P0-46 lets a field of a plain record of the program carry an `unknown`. The same holds for a field of a data class, a field of a generic instance, and a constant whose type holds one. Handing the value to an operation that looks at it (`String(v)`, `JSON.stringify(v)`, `Number.isFinite(v)`) stays refused.

## The rule must answer
What Lean knows of such a value; equality of objects that hold one, `Equal.equals` included; what comes out when it is encoded, thrown or written; a mutable object behind it that somebody changes, and whether a getter or a proxy behind it can run when it is only moved; `cause` of `Error`; how drt draws such values.

## Estimate, to be compared in the handoff
51 declarations of 995 in qadi's core, 31 of them types (T-P15-03). None in the outside projects.

## Instructions
1. The handoff gives the new number of qadi and says what was wrong in the estimate.

## Handoff
