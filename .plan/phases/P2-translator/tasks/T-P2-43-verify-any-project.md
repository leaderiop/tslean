---
id: T-P2-43
title: "`ts-lean verify` / `translate` for a project other than the corpus: a generated Lake workspace, and a manifest from `extract --out`"
phase: P2
lane: evidence
status: in-progress
owner: claude-impl-p243
claimed_at: 2026-09-30T00:00:00Z
size: M
priority: normal
depends_on: [T-P2-10]
human_gate: null
touches:
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/commands/translate.ts"
  - "packages/cli/src/commands/extract.ts"
  - "packages/cli/src/corpus.ts"
  - "packages/cli/test/verify.test.ts"
  - "packages/cli/test/extract.test.ts"
  - "spec/components/013-tsl-report.md"
  - "spec/README.md"
  - "packages/cli/src/introspect.ts"
  - "packages/cli/src/node-cli.d.ts"
  - "packages/translate/src/layout.ts"
  - "packages/translate/src/externals.ts"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/src/fresh-names.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/names.test.ts"
  - "features/ts_lean_extract.feature"
  - "features/ts_lean_extract.steps.test.ts"
  - "features/step-definitions/ExtractSteps.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/invariants.md"
kpis: [TSL-S4, TSL-C3]
adrs: [ADR-EL-015]
evidence: []
ccr: CCR-EL-170
---

# T-P2-43 — `verify` / `translate` beyond the repository corpus

> **Status:** `in-progress` · **Size:** M · **Lane:** evidence · **Priority:** normal
> **Found by:** T-P2-10 (omp-drt-cli), 2026-09-30.

## Goal

`ts-lean verify --project <tsconfig>` on any project runs every step (extract → translate → build → audit → theorems) in a generated Lake workspace, and `ts-lean translate` consumes the output of `ts-lean extract --out`.

## Why

T-P2-10 verifies the repository corpus, the only project with committed TSIR goldens, a Lean corpus and proofs. For any other project `verify` extracts it and reports translate/build/audit/theorems `skipped` (exit 1, never a pass): honest, but a user project cannot be checked end to end. Two gaps:

1. `extract --out` writes `program.tsir.json` + module documents but no manifest (front refusals, type statement spans, realm reliances), which `translate` needs for the source maps and the report's refused rows.
2. The translator's output is namespaced `TsLeanCorpus.*`, which collides with this repository's own `TsLeanCorpus` library when a generated workspace requires it. A per-project root namespace (or a workspace that does not require the corpus) is needed before `lake build` can run on generated output.

## Deliverables

- `extract --out` writes the `tsir-goldens/1` manifest next to the modules (`tsirGoldenFiles`), with the scope stated.
- `translate --tsir <extract out>` works on it; a configurable root namespace for the generated Lean (default `TsLeanCorpus`, byte-identical corpus).
- `translate --out` in write mode removes the files under the `TsLeanCorpus/` tree it owns that it no longer produces (today they stay, and a later `--check` reports them as orphans; found by the T-P2-10 review).
- `verify --project` generates a Lake workspace (lakefile requiring this repository for `TsLean`, the translated modules, an optional proof library), builds and audits it, and reports theorems (none unless a proof library is given).

## Acceptance criteria

- [ ] `verify --project <tmp project>` exits 0 on a well-typed project with every step `pass` and no theorem claimed
- [ ] an ill-typed project exits 2 with the diagnostic located
- [ ] the corpus report and golden are unchanged
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
