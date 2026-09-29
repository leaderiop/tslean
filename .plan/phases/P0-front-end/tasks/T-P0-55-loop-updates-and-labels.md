---
id: T-P0-55
title: "Lower `x++`/`x--` and compound `for` updates (extraction crash), and fix the loop-label stack (spurious TSL-E237)"
phase: P0
lane: front
status: dropped
owner: null
claimed_at: null
size: M
priority: critical-path
depends_on: [T-P2-32]
human_gate: null
touches:
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/test/lower-stmt.test.ts"
  - "packages/front/test/fixtures/**"
  - "spec/components/008-tsl-diagnostics.md"
kpis: [TSL-C1, TSL-S1]
adrs: [ADR-EL-010]
evidence: []
---

# T-P0-55 — `x++`, compound `for` updates, and the loop-label stack

> **Found by:** T-P2-32 (omp-translate-32), 2026-09-29, while writing the loop fixture.

## Goal

`for (let i = 0; i < n; i++)`, `for (…; …; i += 1)` and `k++;` extract, and a `continue L` naming the innermost loop is never refused.

## Why

Measured on `main` + T-P2-32 (probe fixture, `extractProgram`):

1. `i++` / `k--` (statement or `for` update) is refused `TSL-E215` ("assignment desugars at statement level"): the statement lowering desugars `x = …` and `x op= …` but not the update expressions. Every conventional counting loop is refused.
2. `for (…; …; i += 1)` **crashes the whole extraction** (`TypeError: node.getStart is not a function` at `span.ts:42`, from `lowerAssignment` → `span(ctx, node)` on the synthetic statement `syntheticExpressionStatement` builds for the incrementor, which has no `getStart`): not a refusal of one declaration, every declaration of the program is lost.
3. The label bookkeeping (`LabelState.loopStack`) is pushed only by `lowerForLoop` (never popped there) and popped by `lowerLabeled` for every labelled loop (`while`, `do…while`, `for…of` never push): `outer: while (c) { for (…) {…} continue outer }` is refused `TSL-E237` although `outer` is the innermost loop at the `continue`.

The translator (T-P2-32) carries `break`/`continue` of any enclosing loop (`TsLean.Loop.run` outcomes, ADR-EL-010 as amended), so `TSL-E237` (a `continue` past an intermediate loop) is no longer needed by the back end.

## Deliverables

- `lower/stmt.ts`: `x++`, `++x`, `x--`, `--x` at statement position and as a `for` incrementor lower to `x = x ± 1` (the `num` `add`/`sub`); the synthetic incrementor/initialiser nodes carry the span of the real expression (fixes the crash); `loopStack` pushed/popped symmetrically by every loop kind.
- Decide (and record in EL-COMP-008 with a CCR) whether `TSL-E237` is retired now that multi-level `continue` is translated; keep the code's meaning if kept.
- Negative + positive tests in `lower-stmt.test.ts`; a `for (let i = 0; i < n; i++)` row in the T-P2-32 loop fixture (`packages/translate/test/fixtures/loops/input.ts`) once it extracts.

## Acceptance criteria

- [ ] the three probes above extract (`status: extracted`), no `TypeError`
- [ ] `pnpm vitest run packages/front/test/lower-stmt.test.ts packages/translate/test/loops.test.ts` passes
- [ ] `pnpm check` exits 0

## Out of scope

- Update expressions at value position (`a[i++]`): `TSL-E215` stays.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · omp-reviewer · todo → dropped
- Dropped at the T-P2-32 review: it duplicates `main`'s **T-P0-52** (filed 2026-09-29 by omp-smt from T-PS-10: `for (…; …; i += 1)` crashes extraction with `node.getStart is not a function`, `i++` in the update refused `TSL-E215`). Superseded by T-P0-52; the content T-P0-52 did not have was moved there in the T-P2-32 merge commit: statement-level `k++;`/`k--;` (`TSL-E215`), the asymmetric `LabelState.loopStack` push/pop (spurious `TSL-E237` on `outer: while (c) { for (…) {…} continue outer }`), the `TSL-E237` retirement decision now that the translator carries multi-level jumps (ADR-EL-010 as amended), the `for (let i = 0; i < n; i++)` row in the T-P2-32 loop fixture, and a reviewer addition (`TSL-E235` refuses a `switch` case that ends in `continue` or a labelled `break`/`continue`, which cannot fall through).
