---
id: T-P3-15
title: "Refuse the structural flow of a non-record value (array, string, Map, function) into a declared record type"
phase: P3
lane: front
status: in-progress
owner: claude-impl-p315
claimed_at: 2026-09-30T22:00Z
size: S
priority: normal
depends_on: [T-P3-11]
human_gate: null
touches:
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/front/test/fixtures/ownership-exact/**"
  - "packages/translate/test/widening-flows.test.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: CCR-EL-177
---

# T-P3-15 — A non-record value flowing into a record type

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P3-11](T-P3-11-exactness-enforcement.md)

## Goal

TypeScript's structural typing lets a value that is not an object record flow into a declared record type whose fields it has: `const v: Len = xs` with `interface Len { readonly length: number }` and `xs: readonly number[]`; likewise a `string` (`length`), a `ReadonlyMap` (`size`, a prototype accessor) and a function (`name`, `length`). Found by the T-P3-11 review (probes `e01`–`e04`, reviewer scratch `r311-probe4.log`):

- the front-end extracts `const v: Len = xs; return { ...v }` and, since T-P3-11, records an `a:realm.6.<name>.1` reliance for the spread, although JavaScript's spread of an array/string/Map/function has none of the record's fields (`{ ...xs }.length` is `undefined`: `length` is own but NON-enumerable on arrays and strings, `size`/`name` are not copied either);
- the translator's `coerceValue` has no conversion from a non-record TSIR type to a record, so it emits `let v := xs` and `({ v with  } : Record_Len)`, which does not type-check. So today the failure is LOUD (the generated Lean does not build), not a silent wrong meaning; but the front-end reports the declaration as extracted and relying on assumption 6, which is false.

## Deliverables

1. Refuse, at every flow `wideningFlows` visits (and at a `let` / `assign` / argument / return where the source TSIR type is `array`, `str`, a `lib` collection type or `fn` and the target is a record `ref`), the flow of a non-record value into a record type, with a located diagnostic (reuse `TSL-E305` with a message naming the source kind, or a registered `TSL-E1xx` if a type refusal fits better; EL-COMP-008 row either way).
2. `realmSixGap` (spec 007 §6 condition 2) states that the value's RUNTIME kind must be an object record: with deliverable 1 a value of record type is one, so say so in §6.
3. Tests: the four probes above refused; a record-to-record flow unchanged; Node witnesses (`{ ...[1, 2] }.length === undefined`, `{ ..."ab" }.length === undefined`, `{ ...new Map([["a", 1]]) }.size === undefined`).

## Acceptance criteria

- [ ] the four probes are refused with a located diagnostic; `fixtures/apps` outcomes unchanged (census recorded)
- [ ] `pnpm check` exits 0; PROTOCOL §7 satisfied

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30T16:00Z · omp-reviewer · (new) → todo
- Filed by the T-P3-11 review (probes e01–e04: array, string, Map, function viewed as a record, then spread).
