---
id: T-P0-27
title: "TSIR type declarations carry a source span (synthesized types included)"
phase: P0
lane: front
status: in-progress
owner: wf43-impl-T-P0-27
claimed_at: "2026-12-11T16:18:01Z"
size: M
priority: normal
depends_on: [T-P2-08]
human_gate: null
touches:
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/test/**"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/types/**"
  - "packages/front/src/types.ts"
  - "packages/tsir/src/version.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/translate/src/translation.ts"
  - "packages/cli/src/corpus.ts"
  - "packages/translate/test/mutation-names-sourcemap.test.ts"
  - "packages/translate/test/constant-line-sites.test.ts"
  - "packages/translate/test/program.test.ts"
  - "packages/cli/test/cast-assumption-report.test.ts"
  - "packages/cli/test/cross-module-ref.test.ts"
  - "packages/cli/test/support/drt-post-state-program.ts"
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
  - ".reports/tsl/drt/pr.json"
  - "packages/translate/test/constant-initialiser-16.test.ts"
  - ".reports/tsl/verify/report.json"
kpis: []
adrs: [ADR-EL-005]
evidence: []
ccr: CCR-EL-293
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
- [ ] `.reports/tsl/drt/pr.json` re-pinned in this change, after the other generators it runs (TSIR goldens → Lean corpus → digest) (EL-COMP-009 §8.6, T-P4-14): `pnpm ts-lean drt --profile pr --out .tmp/drt-repin`, copy only `pr.json`; check-step 80 (`node -e 'import("./scripts/check-steps/80-drt-pr.mjs").then(async m=>process.exit(await m.run()))'`) → exit 0 with `0 stale module(s)`, and `pnpm vitest run packages/cli/test/drt-gate.test.ts` ("the committed pin is fresh") → exit 0; every rise and every changed per-declaration count of the re-pin is justified in the handoff

## Pitfalls

- A synthesized type can be used at several sites; pick one deterministically (first in source order) and document it.
- Spans are UTF-16 offsets from the front end, never recomputed in the translator.

## Out of scope

- Externals (`External.lean` is corpus-global, signature-keyed, with no TS declaration).
- Report rendering (T-P2-10).

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-11-30T08:54Z · wf13-hygiene · todo (plan amendment, PROTOCOL §6.3)
- Scope: `.reports/tsl/drt/pr.json` added to `touches`, and one acceptance criterion (the re-pin). Reason: T-P4-14 pin freshness: re-pin after changing corpus TSIR. Since T-P4-14 (EL-COMP-009 revision 1.12 §8.6, CCR-EL-251) `ts-lean drt --pin` (check-step 80) and the drt-gate freshness test fail on a pin whose `modules` (`{path, tsirHash}`) differ from the run's; this task changes corpus TSIR (its `touches` include the TSIR goldens or a new corpus module), so it re-pins in the same change.
- `pr.json` is not a D-11 regenerated artifact (D-11 lists it as excluded; T-P4-14 decision (3) keeps it outside the closed class), so it is listed here and concurrent re-pinning tasks do not run together (§3.4). No ordering edge is added: V8 binds `.tasks` pairs only. On a rebase onto a `main` that re-pinned, regenerate the pin on the rebased tree; never merge it by hand.

### 2026-12-11T16:18Z · wf43-impl-T-P0-27 · todo → claimed (plan amendment, PROTOCOL §6.3, in the claim commit)
- Reserves CCR-EL-293 (EL-COMP-005 and EL-COMP-004 change).
- Touches amended: `packages/front/src/types.ts` (the type mapper is this file; the listed `packages/front/src/types/**` matches nothing), `packages/tsir/src/version.ts` (a new key on `TsirTypeDecl` is a TSIR spelling change, `tsir/0.10`, like every additive change since `tsir/0.1`; the version module is the only place that spells a version), `packages/cli/test/golden/corpus.report.digest.json` (PROTOCOL §8 R3: the task changes TSIR goldens, an input of the corpus verify report).
- V10: `T-TRK-15` (front/test specs tests), `T-BLT-22` (effect-adapter goldens under `packages/tsir/test/fixtures/effect-adapter/`, which the front regenerates with type spans, and `form-migration.test.ts`) and `T-BLT-EXIT` (`packages/tsir/test/fixtures/mutation-catalogue/**`) now depend on in-flight T-P0-27, as check-plan requires.

### 2026-12-11T16:33Z · wf43-impl-T-P0-27 · in-progress (plan amendment, PROTOCOL §6.3)
- Touches amended (8 paths). The deliverable "sourcemap.ts uses the TSIR span for types and drops the manifest `typeSpans` side channel" reaches past `sourcemap.ts`: the type's TSIR span travels on its translation outcome like a function's (`packages/translate/src/translation.ts`, one key on the type outcome), `FrontFacts` loses `typeSpans`, so its one production caller (`packages/cli/src/corpus.ts`, `leanCorpusTranslation`, which now takes `Pick<GoldenManifest, "refused">`) and the tests that pass `{ refused: [], typeSpans: [] }` literals (`packages/translate/test/{mutation-names-sourcemap,constant-line-sites,program}.test.ts`, `packages/cli/test/{cast-assumption-report,cross-module-ref}.test.ts`, `packages/cli/test/support/drt-post-state-program.ts`) change by that key only (`mutation-names-sourcemap.test.ts` also restates the type rules). The manifest's `typeSpans` stay (TSL-C3 reads them, `tsl-c3.ts`).

### 2026-12-11T17:00Z · wf43-impl-T-P0-27 · in-progress (plan amendment, PROTOCOL §6.3)
- Touches amended (2 paths). `packages/translate/test/constant-initialiser-16.test.ts` decodes a freshly extracted module as a `tsir/0.5` and a `tsir/0.4` document; the module now carries type declaration spans, which those versions refuse, so the test strips them first (its subject, `hoisted`, is unchanged). `.reports/tsl/verify/report.json` is regenerated with the digest, as every TSIR spelling change has done (T-P6-14, T-P6-08): the `tsir/0.10` spelling and the module TSIR hashes change, the claims part is identical.
