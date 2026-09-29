---
id: T-P0-27
title: "TSIR type declarations carry a source span (synthesized types included)"
phase: P0
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P2-08]
human_gate: null
touches:
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/test/**"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/types/**"
  - "packages/front/test/**"
  - "packages/translate/src/sourcemap.ts"
  - "packages/translate/test/sourcemap.test.ts"
  - "scripts/gen-corpus-lean.mjs"
  - "scripts/gen-tsir-goldens.mjs"
  - "scripts/check-corpus-sourcemaps.mjs"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/004-source-maps.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-005]
evidence: []
ccr: null
---

# T-P0-27 — TSIR type declarations carry a source span

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P2-08](../../P2-translator/tasks/T-P2-08-source-maps.md)
> **Unblocks:** full "every Lean declaration maps to a TS span" (T-P2-10 reports)

## Goal

Every `TsirTypeDecl` has a `span`: the top-level statement for a named type, and the use-site type node (first occurrence) for a type the type mapper synthesizes. The T-P2-08 source maps then map all 95 corpus types (today 73 have `ts: null`, `spanSource: null`) and `summarize` reports `typesWithoutSpan: 0`.

## Why

T-P2-08 (CCR-EL-143) found the gap: TSIR type declarations are span-less (EL-COMP-005), and 73 of 95 corpus types are synthesized (inline object types, string-literal unions), so their Lean declarations cannot be traced to TypeScript. PRD §113 wants failures to surface the source-level reason; a proof or type error inside a synthesized shape currently points nowhere. The T-P2-08 spec (EL-COMP-004 ts-lean section) records the gap as a TSIR contract change, out of its scope.

## Read first

- `spec/components/004-source-maps.md` (ts-lean section), `spec/components/005-tsir-v0.md` (§2 spans, the `TsirTypeDecl` union)
- `packages/translate/src/sourcemap.ts` (`typeSpans`, `spanSource`, `summarize`), `scripts/check-corpus-sourcemaps.mjs`
- T-P2-08 handoff log (deviation 2, Open)

## Deliverables

- `TsirTypeDecl` gains `span` (decide required vs optional: a required field changes every golden; prefer required and regenerate; if optional is chosen, justify it in the CCR). The front end fills it (statement span for named types, first use-site type node for synthesized ones).
- `sourcemap.ts` uses the TSIR span for types (`spanSource: "tsir"`), drops the manifest `typeSpans` side channel, and `check-corpus-sourcemaps.mjs` asserts every type entry has a span.
- Goldens, corpus and source maps regenerated; EL-COMP-005 and EL-COMP-004 revised; CCR row (reserve the next free `CCR-EL-NNN` in the claim commit). This changes EL-COMP-005, so tsir schema consumers (front, translate, drt, smt) must all compile: `pnpm check` is the arbiter.

## Instructions

1. Extend the schema and decode/encode; keep canonical JSON key order.
2. Fill spans in the type-mapping path in `packages/front`, one site per declaration.
3. Regenerate: `node scripts/gen-tsir-goldens.mjs`, `node scripts/gen-corpus-lean.mjs`. Never hand-edit goldens.

## Acceptance criteria

- [ ] `node --experimental-strip-types scripts/check-corpus-sourcemaps.mjs` reports `0 synthesized without one` (all types spanned)
- [ ] red gate: dropping a type span from a committed map, or shifting one by 1, exits 1; regeneration restores it
- [ ] spec gates and `node spec/scripts/check-dod-table.mjs` exit 0
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- A synthesized type can be used at several sites; pick one deterministically (first in source order) and document it.
- Spans are UTF-16 offsets from the front end, never recomputed in the translator.

## Out of scope

- Externals (`External.lean` is corpus-global, signature-keyed, with no TS declaration).
- Report rendering (T-P2-10).

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
