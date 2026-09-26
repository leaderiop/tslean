---
id: T-P0-02
title: "Diagnostics, spans, the TS-API adapter stub and the TSL-E code registry"
phase: P0
lane: front
status: review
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

> **Status:** `in-progress` · **Size:** S · **Lane:** front · **Priority:** critical-path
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
- `diagnostics.ts`: a `CODES` const object (code → {block, title, hint}); `refuse(code, node, sf, detail, repoRoot)` returns a Diagnostic; `format(d)`
- `spec/components/008-tsl-diagnostics.md`: registry table (code, block, meaning, example, fix hint), initially the loader codes E001–E010; registered + CCR
- tests: an emoji/em-dash before a node still gives the right column (EV-09 case)

## Instructions

1. Allocate the initial codes: `TSL-E001` ill-typed file (error diagnostic present), `TSL-E002` required compiler option missing (`strict`), `TSL-E003` tsconfig not found/invalid, `TSL-E004` file outside the project.
2. A vitest test builds a tiny temp project (tsconfig + file with `// em—dash → 😀` before the node) and asserts the column.

## Acceptance criteria

- [x] `pnpm vitest run packages/front/test/diagnostics.test.ts` passes
- [x] the spec gates exit 0
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- `node.pos` includes leading trivia. Always use `getStart`.

## Out of scope

- Emitting diagnostics from lowering (later tasks add codes to the registry as they go)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-26T08:47Z · codex-root · in-progress → review
- Did: added the sole TypeScript unstable-API adapter; native UTF-16, first-token, repository-relative span conversion; the central E001–E004 loader-code registry with refusal construction and stable formatting; EL-COMP-008 with E001–E010 allocations; and a real TS 7 temp-project regression covering emoji, an em dash, leading trivia, offsets, line, column, and formatted output. Rebased after CCR-EL-096 and preserved master history order as CCR-EL-096 then CCR-EL-097 at revision 1.102.
- Acceptance: `pnpm vitest run packages/front/test/diagnostics.test.ts` → exit 0, 1 file / 1 test; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0, 5 registries / 116 links / 97 CCRs; `node scripts/check-plan.mjs` → exit 0, 146 tasks; `pnpm typecheck:packages` → exit 0; `PATH="$HOME/.nvm/versions/node/v22.22.0/bin:$PATH" pnpm check` → exit 0, Node 22.22.0, 54 test files / 281 tests.
- Evidence: implementation commit `24d4852`; `packages/front/test/diagnostics.test.ts`; `spec/components/008-tsl-diagnostics.md`.
- Deviations: none.
- Open: none. No Lean files or generators changed, so the Lean-axiom and generator byte-identity checks are not applicable; the full gate still revalidated the existing Lean and deterministic report checks.
- Next: an independent reviewer should verify that `tsapi.ts` remains the only `typescript/unstable/*` import site, inspect the path containment and first-token semantics, rerun the focused test plus the Node 22.22.0 full gate, and then merge under the main lock if satisfied.

### 2026-09-26T08:51Z · codex-review-root · review → in-progress
- Did: independently inspected the complete diff from a fresh detached worktree and reran the focused diagnostics test, all specification gates, plan lint, the unstable-TypeScript-import boundary check, and the full Node 22.22.0 repository gate.
- Acceptance: focused Vitest → 1 file / 1 test passed; registries → 5 OK; links → 116 OK; CCR → 97 registered / 97 cited; plan → 146 tasks valid; full `pnpm check` → 54 files / 281 tests and package typecheck passed; `typescript/unstable/*` imports occur only in `packages/front/src/tsapi.ts`.
- Evidence: `refuse(code, node, sf, detail)` defaults `repoRoot` to `containingDirectory(sf.fileName)`, so an absolute source `/repo/src/input.ts` produces `input.ts` instead of the required repository-relative `src/input.ts`.
- Deviations: none.
- Open: [ ] require or otherwise propagate the actual repository root into `refuse`; [ ] extend the real TS 7 temp-project regression to place the source below a nested directory and assert the preserved `src/input.ts` path; [ ] rerun focused, specification, plan and full Node 22.22.0 gates.
- Next: return the corrected branch to review; the reviewer will recheck the focused fix and full gate before approval.

### 2026-09-26T08:54Z · codex-root · in-progress → review
- Did: removed the source-directory inference fallback and made the actual repository root a required `refuse` argument. The real TS 7 regression now creates and loads nested `src/input.ts`, passes the temp repository root explicitly, and asserts both the `SourceSpan.file` value and formatted diagnostic preserve the exact `src/input.ts` path.
- Acceptance: `pnpm vitest run packages/front/test/diagnostics.test.ts` → exit 0, 1 file / 1 test; `pnpm typecheck:packages` → exit 0; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0, 5 registries / 116 links / 97 CCRs; `node scripts/check-plan.mjs` → exit 0, 146 tasks; `PATH="$HOME/.nvm/versions/node/v22.22.0/bin:$PATH" pnpm check` → exit 0, Node 22.22.0, 54 test files / 281 tests.
- Evidence: fix commit `4249f3b`; `packages/front/test/diagnostics.test.ts` asserts `src/input.ts` at both span and formatter boundaries.
- Deviations: the helper now takes the required `repoRoot` as a fifth argument, superseding the original four-argument shorthand because that shorthand cannot preserve repository-relative directory context for absolute TypeScript source paths.
- Open: none.
- Next: an independent reviewer should confirm the required argument has no fallback, rerun the nested-path focused regression and full Node 22.22.0 gate, then merge under the main lock if satisfied.

### 2026-09-26T08:55Z · codex-review-root · review → approved
- Did: independently re-reviewed the corrected implementation from a fresh detached worktree; confirmed `repoRoot` is required with no inference fallback and the TS 7 regression preserves nested `src/input.ts` through both span creation and formatting.
- Acceptance: focused Vitest → 1 file / 1 test passed; registries → 5 OK; links → 116 OK; CCR → 97 registered / 97 cited; plan → 146 tasks valid; full Node 22.22.0 `pnpm check` → exit 0 with 54 files / 281 tests and package typecheck passing; `git diff --check main...HEAD` → exit 0.
- Evidence: corrected implementation commit `4249f3b`; review-ready head `295b505`; complete diff remains within the declared task paths.
- Deviations: accepted the documented five-argument helper because an explicit repository root is necessary to satisfy the normative path contract for absolute TypeScript source paths.
- Open: none.
- Next: merge under the main lock, mark T-P0-02 done, regenerate the tracker, then proceed to T-M0-04 before T-P0-03.
