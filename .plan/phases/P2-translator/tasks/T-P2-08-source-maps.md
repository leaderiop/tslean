---
id: T-P2-08
title: "Source maps: Lean declaration ↔ TS span"
phase: P2
lane: translate
status: done
owner: omp-translate-08
claimed_at: 2026-09-29T09:00:00Z
size: S
priority: normal
depends_on: [T-P2-06]
human_gate: null
touches:
  - "packages/translate/src/sourcemap.ts"
  - "packages/translate/test/sourcemap.test.ts"
  - "spec/components/004-source-maps.md"
  - "spec/README.md"
  - "packages/translate/src/index.ts"
  - "scripts/gen-corpus-lean.mjs"
  - "scripts/check-corpus-sourcemaps.mjs"
  - "scripts/check-steps/79-source-maps.mjs"
  - "scripts/gen-tsir-goldens.mjs"
  - "fixtures/golden/tsir/manifest.json"
  - "packages/front/src/extract.ts"
  - "packages/front/src/lower/module.ts"
  - "lean/TsLeanCorpus/Apps/*.sourcemap.json"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-143
---

# T-P2-08 — Source maps: Lean declaration ↔ TS span

> **Status:** `done` · **Size:** S · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-06](T-P2-06-emit-functions.md)
> **Unblocks:** [T-P2-10](T-P2-10-cli-verify-report.md)

## Goal

Every generated Lean declaration has an entry `{ lean: <fully qualified name>, ts: SourceSpan, tsirId }` in `<Module>/SourceMap.json`, so proof failures and reports point at TS source lines.

## Why

PRD §113: failures must surface the source-level reason. The legacy pipeline has source maps (spec/components/004). Carry the concept forward.

## Read first

- `spec/components/004-source-maps.md`
- `spec/scripts/check-source-maps.mjs`

## Deliverables

- `sourcemap.ts` + tests
- 004 updated with a 'ts-lean' section + a CCR row

## Instructions

1. Determinism: sort entries by Lean name.

## Acceptance criteria

- [x] `pnpm vitest run packages/translate/test/sourcemap.test.ts` passes
- [x] spec gates exit 0
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Spans must be the TSIR spans (UTF-16), not recomputed.

## Out of scope

- Report rendering (T-P2-10)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-29T10:00Z · omp-translate-08 · claimed → review
- Did: `packages/translate/src/sourcemap.ts` (`tsl-map/1`: `buildSourceMap`, `renderSourceMap`, `leanToTs`, `tsToLean`, `verifySourceMap`, `summarize`); `scripts/gen-corpus-lean.mjs` writes `lean/TsLeanCorpus/Apps/<Module>.sourcemap.json` (47 files); `scripts/check-corpus-sourcemaps.mjs` + check-step `79-source-maps.mjs` + DoD merge-gate 32 (planned reservations re-pointed 32-37 -> 33-38); EL-COMP-004 rev 1.1 ts-lean section, CCR-EL-143. Front end: `DeclarationOutcome` gains an optional statement `span` (one site, `lowerModuleDeclarations`); the golden manifest gains `typeSpans` and a `span` on each `refused` row (the 47 module goldens are unchanged).
- Acceptance: `pnpm vitest run packages/translate/test/sourcemap.test.ts` -> 15 passed; `node spec/scripts/check-registries.mjs && check-links.mjs && check-ccr.mjs` -> exit 0; `pnpm check` -> exit 0 (two earlier runs failed only on load-induced timeouts, `lower-module.test.ts` 5 s and `smt/inputs.test.ts` solver budget, load average 65; both pass alone; third full run exit 0); `gen-corpus-lean --check` and `gen-tsir-goldens --check` twice -> byte-identical; `lake build TsLeanCorpus` -> success; `check-lean-axioms TsLeanCorpus` -> clean; `check-plan` -> 166 valid.
- Evidence: step 79 output: 47 modules round-trip: 68 functions + 6 constants spanned from TSIR; 95 types (22 with a statement span, 73 synthesized without one); 103 front-end refusals and 0 translator refusals reported. Red gate: shifting one committed span by 1 -> exit 1 ("span says 49:28 but offset 1500 is 49:29"); removing one entry -> exit 1 ("findReceipt is neither mapped nor reported refused"); both reverted (regenerated, `--check` identical).
- Deviations: (1) The task assumes `<Module>/SourceMap.json` beside per-module `Types/Funs` files; the generator merges them into ONE Lean file per module, so the map is `Apps/<Module>.sourcemap.json`. (2) TSIR type declarations carry no span, and 73 of 95 corpus types are synthesized by the type mapper (no source statement): they map with `ts: null`, are counted, and are not hidden; the 22 named types get the top-level statement span from the front end (added to the manifest). "Every extracted declaration maps to a TS span" therefore holds for all functions and constants (TSIR spans) and named types, NOT for synthesized types. (3) A function bound as `const f = (..) =>` has the arrow's TSIR span (identifier precedes it on the line); documented in 004. (4) Refusal spans are top-level statement spans (a `const a, b` statement gives both the statement span). (5) Touched beyond `touches` (added to it): packages/front/src/{extract,lower/module}.ts, scripts/gen-tsir-goldens.mjs, fixtures/golden/tsir/manifest.json, spec/process/definitions-of-done.md (merge-gate row), scripts/check-* files.
- Open: proposed follow-up (not created, needs a TRACKER row on main): TSIR `TsirTypeDecl.span` (EL-COMP-005 change) so synthesized types get the use-site type-node span. Externals are corpus-global (`External.lean`, signature-keyed, no TS declaration), so not mapped. 0 translator refusals in the corpus today; the mechanism (refusal comments) is unit-tested.
- Next: T-P2-10 can render reports from `<Module>.sourcemap.json` (`leanToTs`/`tsToLean`); T-P2-14 builds on the generator's determinism.

### 2026-09-29T05:50Z · omp-reviewer · review → done
- Reviewed against Deliverables/Out of scope/touches: diff = `packages/translate/src/sourcemap.ts` + test + index export, the corpus generator hook, `check-corpus-sourcemaps.mjs`, step 79, 47 committed `Apps/*.sourcemap.json`, EL-COMP-004 rev 1.1, DoD gate 32 (planned reservations 32-37 re-pointed to 33-38; `check-dod-table` agrees: 32 gate rows, 19 step modules), CCR-EL-143 (spec/README rev 1.145, cited in 004 and DoD), and the front-end change (`DeclarationOutcome.span` at one site, manifest `typeSpans` + refused `span`). The touches deviations were declared and are minimal; the 47 module goldens are unchanged. Spans are the TSIR spans, not recomputed.
- Re-ran on the rebased branch: sourcemap unit test 15 passed; `check-corpus-sourcemaps` → 47 modules round-trip; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests` exit 0; `check-lean-axioms` clean for TsLean/TsLeanCorpus/TsLeanProofs; `gen-corpus-lean|gen-tsir-goldens|gen-lean-grids --check` twice → 0; check-registries/links/ccr/dod-table and check-plan exit 0; `pnpm check` exit 0 (step 79 ran).
- Red gate re-verified by the reviewer: (a) shifting the `findReceipt` span start by 1 in `PaymentPort.sourcemap.json` → step exits 1 ("span says 49:28 but offset 1500 is 49:29" + "span differs from its TSIR span"); (b) removing the first entry → exit 1 ("RecordAuthCode is neither mapped nor reported refused"); both reverted by `gen-corpus-lean.mjs` regeneration, `--check` byte-identical, working tree clean.
- Follow-up agreed and created: T-P0-27 (TSIR type declarations carry a source span; 73 of 95 corpus types are synthesized with `ts: null`). It changes EL-COMP-005 so it needs its own CCR at claim. The gap is documented in EL-COMP-004 and counted by `summarize`, not hidden; the task's "every declaration maps" holds for functions, constants and named types.
