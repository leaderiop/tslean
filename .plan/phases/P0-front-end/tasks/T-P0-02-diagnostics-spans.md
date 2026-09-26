---
id: T-P0-02
title: "Diagnostics, spans, the TS-API adapter stub and the TSL-E code registry"
phase: P0
lane: front
status: in-progress
owner: codex-root
claimed_at: 2026-09-26T08:36:10Z
size: S
priority: critical-path
depends_on: [T-P0-01]
human_gate: null
touches:
  - "packages/front/src/diagnostics.ts"
  - "packages/front/src/span.ts"
  - "packages/front/test/diagnostics.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/index.yaml"
  - "spec/README.md"
  - "packages/front/src/tsapi.ts"
kpis: []
adrs: [ADR-EL-006]
evidence: [EV-09]
ccr: CCR-EL-097
---

# T-P0-02 — Diagnostics, spans, the TS-API adapter stub and the TSL-E code registry

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** critical-path
> **Depends on:** [T-P0-01](T-P0-01-tsir-schema.md)
> **Unblocks:** [T-P0-03](T-P0-03-project-loader.md)

## Goal

There's one place that allocates `TSL-E###` codes, builds `Diagnostic` values with repo-relative UTF-16 spans and 1-based line/column, and formats them as `file:line:col: TSL-E### message`.

## Why

Every later front-end task emits refusals. A shared helper keeps codes unique (CONVENTIONS §5) and spans correct. The legacy bridge needed a byte→UTF-16 fix-up after a real bug (CCR-EL-052); the TS 7 API is UTF-16 already (EV-09).

## Read first

- [CONVENTIONS §5](../../../CONVENTIONS.md)
- [TS7 cookbook › walking the AST](../../../reference/TS7-API-cookbook.md)
- `src/parseTree.ts` (the historical byte-offset bug)

## Deliverables

- `tsapi.ts` (the **only** module importing `typescript/unstable/*`): created here, with just what spans and the test need (`API`, `SyntaxKind`, `skipTrivia`); T-P0-03 extends it (review I8)
- `span.ts`: `spanOf(node, sf, repoRoot)` using `node.getStart(sf)`, `node.end`, `sf.getLineAndCharacterOfPosition`
- `diagnostics.ts`: a `CODES` const object (code → {block, title, hint}); `refuse(code, node, sf, detail)` returns a Diagnostic; `format(d)`
- `spec/components/008-tsl-diagnostics.md`: registry table (code, block, meaning, example, fix hint), initially the loader codes E001–E010; registered + CCR
- tests: an emoji/em-dash before a node still gives the right column (EV-09 case)

## Instructions

1. Allocate the initial codes: `TSL-E001` ill-typed file (error diagnostic present), `TSL-E002` required compiler option missing (`strict`), `TSL-E003` tsconfig not found/invalid, `TSL-E004` file outside the project.
2. A vitest test builds a tiny temp project (tsconfig + file with `// em—dash → 😀` before the node) and asserts the column.

## Acceptance criteria

- [ ] `pnpm vitest run packages/front/test/diagnostics.test.ts` passes
- [ ] the spec gates exit 0
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- `node.pos` includes leading trivia. Always use `getStart`.

## Out of scope

- Emitting diagnostics from lowering (later tasks add codes to the registry as they go)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
