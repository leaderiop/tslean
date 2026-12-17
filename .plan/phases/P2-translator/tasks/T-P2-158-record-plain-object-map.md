---
id: T-P2-158
title: "TSIR tells a `Record<string, V>` plain object from an ES `Map` (a marker on the `map` type): DRT decodes and encodes it as a plain object, and the translator models its own-property reads (a prototype-chain key a model failure)"
phase: P2
lane: translate
status: in-progress
owner: wf107-impl-T-P2-158
claimed_at: 2026-12-17T11:18Z
size: L
priority: normal
depends_on: [T-P2-143, T-BLT-22]
human_gate: null
touches:
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/src/value.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/types.ts"
  - "packages/drt/src/arbitrary.ts"
  - "lean/TsLean/Map.lean"
  - "packages/tsir/test/record-plain-map*.test.ts"
  - "packages/translate/test/record-plain-map*.test.ts"
  - "packages/drt/test/record-plain-map*.test.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLeanCorpus.lean"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - "packages/tsir/test/version.test.ts"
  - "packages/tsir/test/sample.tsir.json"
  - "packages/front/test/string-relational-comparison.test.ts"
  - "spec/components/005-tsir-v0.md"
  - "packages/translate/test/record-map-reads.test.ts"
  - "packages/drt/test/record-map-values.test.ts"
  - "packages/front/test/flag-dependent-types.test.ts"
  - "packages/front/test/unknown-passthrough-params.test.ts"
  - "packages/front/test/record-plain-map*.test.ts"
  - ".reports/tsl/census/qadi.json"
  - ".reports/tsl/census/generality/**"
  - ".reports/tsl/verify/report.json"
  - "proof/TsLeanProofs/SchemaStructWidening.lean"
  - "packages/front/test/callable-object-types.test.ts"
  - "packages/front/test/record-unknown-widening-model.test.ts"
  - "packages/front/test/types.test.ts"
  - "packages/tsir/test/rest-migration.test.ts"
  - ".reports/tsl/drt/pr.json"
  - "packages/tsir/test/form-migration.test.ts"
kpis: [TSL-S2, TSL-C3]
adrs: [ADR-EL-001, ADR-EL-014]
evidence: []
ccr: CCR-EL-328
---

# T-P2-158 — A Record-sourced `map` is a plain object in TSIR, DRT and the model

> **Found by:** wf85-impl-T-P2-143 (2026-12-15), PROTOCOL §6 step 5.

## Goal

A TSIR `map` type records whether its source is a string-keyed plain object (`Record<string, V>`, a `{ [k: string]: V }`
index signature, T-P2-25) or an ES `Map`. With that marker: the value codec (`packages/tsir/src/value.ts`) decodes a
plain-object `map` to a plain object (own enumerable string keys in ECMA-262 own-key order, §10.1.11.1) and encodes a
plain object back, so DRT hands a `Record`-typed parameter the value its TypeScript type declares; and the plain-object
reads T-P2-143 refuses (`m[k]`, `m.k`, `m?.[k]`, `m?.k`) become modelled own-property reads whose prototype-chain case
(`toString`, `constructor`, `__proto__`, … on a key the object does not own) is a model failure, never `undefined`.

## Why

- T-P2-143 found that TSIR erases the distinction: `mapType` in `packages/front/src/types.ts` maps `Record<string, V>`
  to `{ k: "map", key, value }`, the same as `Map<string, V>`, and `TsirParam`/`DrtFunction` carry no TypeScript type,
  so neither the codec nor `packages/drt` can build a plain object for a `Record` parameter. T-P2-143 therefore refuses
  every plain-object read at the front end (`TSL-E214`, decided on the checker's index signature) and keeps the
  `Map` decode, which no admitted declaration can observe (a `Record` value is only passed through).
- T-P6-46 (`Object.entries` / `Object.fromEntries` over records) needs this distinction first: a plain object's
  `entries` order is not a `Map`'s insertion order.

## Read first

- `.plan/phases/P2-translator/tasks/T-P2-143-record-map-reads.md` (its handoff), `.plan/reports/P2-proof-port/T-P2-25.md`.
- `packages/tsir/src/schema.ts` (`TsirType` `map`), `packages/tsir/src/value.ts` (`decodeChecked`, `encodeAt` `map`),
  `packages/front/src/types.ts` (`refName === "Record"` and the index-signature path), `packages/front/src/lower/expr.ts`
  (`refusePlainObjectRead`, T-P2-143), `lean/TsLean/Map.lean`.

## Instructions

1. Add the marker to the `map` type (schema and version bump, every consumer that compares or prints map types).
2. Decode/encode a plain-object `map` as a plain object in the codec; keep the `Map` form for an ES `Map`.
3. Model the own-property read in Lean (a lookup that fails the model on a key outside the own keys that the prototype
   chain defines) and lift T-P2-143's front refusal for the modelled forms.
4. DRT rows against Node, including the keys `toString`, `constructor`, `__proto__` and array-index keys.

## Acceptance criteria

- [ ] a `Record<string, V>` parameter reaches Node as a plain object and a `Map<K, V>` parameter as a `Map`; a test pins both
- [ ] `m[k]`, `m.k`, `m?.[k]`, `m?.k` on a `Record` are modelled own-property reads that agree with Node, and a prototype-chain key is a model failure; a translator test pins each
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- `Object.entries` / `Object.fromEntries` (T-P6-46). Writes and reflective operations (refused by the front end).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
