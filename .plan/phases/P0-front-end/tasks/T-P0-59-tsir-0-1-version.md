---
id: T-P0-59
title: "Move TSIR to the tsir/0.1 spelling: additive changes since tsir/0 declared, consumers state their accepted range, unknown keys refused"
phase: P0
lane: front
status: in-progress
owner: omp-tsir-59
claimed_at: 2026-09-30T00:00:00Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/tsir/src/**"
  - "packages/tsir/test/**"
  - "packages/front/src/lower/module.ts"
  - "packages/translate/src/load.ts"
  - "packages/translate/src/guard.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "scripts/gen-corpus-lean.mjs"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
  - "spec/behaviors/002-p0-extract-pipeline.md"
  - "spec/invariants.md"
  - "scripts/gen-tsir-goldens.mjs"
  - "scripts/check-corpus-sourcemaps.mjs"
  - "fixtures/README.md"
  - "packages/front/test/lower-module.test.ts"
  - "packages/front/test/ownership-params.test.ts"
  - "packages/front/test/ownership-realm.test.ts"
  - "packages/front/test/scope.test.ts"
  - "packages/front/test/support/tsir-positions.ts"
  - "packages/front/test/write.test.ts"
  - "packages/smt/test/reify.test.ts"
  - "packages/translate/test/funs.test.ts"
  - "packages/translate/test/guard.test.ts"
  - "packages/translate/test/load.test.ts"
  - "packages/translate/test/oracle.test.ts"
  - "packages/translate/test/sourcemap.test.ts"
  - "packages/cli/test/analyze.test.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-161
---

# T-P0-59 — Move TSIR to the `tsir/0.1` spelling

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** critical-path
> **Depends on:** —

## Goal

The human owner decided (2026-09-30, resolution log in `.plan/DECISIONS-NEEDED.md`) to follow spec 005 §8's own rule instead of the carve-outs added since: backward-compatible additive changes take a **minor spelling**. Since `tsir/0` the format gained `extCall.receiver` (CCR-EL-141), `spreadMerge` (CCR-EL-142), populated `ownership`/`realm` facts (CCR-EL-152) and further changes; a consumer that predates them could silently read a receiver-carrying document as receiver-less (the default decoder ignores unknown keys). Move producers to `tsir/0.1` and make every consumer state its accepted range, so no consumer silently reinterprets a document.

## Instructions

1. Reserve a CCR at claim. `SCHEMA_VERSION` becomes `tsir/0.1`; replace every hard-coded `"tsir/0"` literal (today: `packages/cli/src/commands/analyze.ts`, `packages/front/src/lower/module.ts`, `packages/translate/src/{load,guard}.ts`, `packages/tsir/src/schema.ts`, `scripts/gen-corpus-lean.mjs`; grep again at claim time — include tests and scripts) by the shared constant or an explicit accepted range.
2. Decoders: accept exactly the versions they understand (`tsir/0.1`; `tsir/0` only if it can be read without loss — decide and justify: a `tsir/0` document has no receivers/spreadMerge, so reading it as 0.1 is lossless) and **reject unknown keys** (`onExcessProperty: "error"` or equivalent) so a future additive key fails loudly in an older consumer instead of being dropped. Consumers never silently reinterpret an unknown version (spec 005 §8).
3. Rewrite spec 005 §8: remove the three "keeps the `tsir/0` spelling" carve-out paragraphs (receiver, spreadMerge, ownership) and replace them with the version history (what 0.1 adds) and the accepted-range rule; update each Change History row that cites the carve-out. Register the CCR.
4. Regenerate goldens and corpus with the generators (`node scripts/gen-tsir-goldens.mjs`, `node scripts/gen-corpus-lean.mjs`) — the content hash changes with the version string; verify only the version (and hash) change, field by field.
5. Tests: a `tsir/0.1` document with an unknown key is refused; a `tsir/0` document is accepted or refused exactly as step 2 decides; an unknown version is refused; the sample round-trips.

## Acceptance criteria

- [ ] no `"tsir/0"` literal outside the version module, its tests and the spec's history (`grep`)
- [ ] unknown keys and unknown versions are refused by every decoder (tests fail on the old code)
- [ ] goldens/corpus differ from main only in the version string and content hash
- [ ] spec 005 §8 carries no carve-out; CCR registered; `check-registries`/`check-links`/`check-ccr` exit 0
- [ ] `pnpm check` exits 0

## Pitfalls

- Several in-flight branches (T-P2-32, T-P0-54, T-P0-32, T-P2-27, T-PS-11) regenerate goldens; rebase and regenerate, never hand-merge.
- The oracle, source maps and DRT runner read TSIR too — include them in the grep.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
