---
id: T-P2-01
title: "Translator skeleton: IR loader and the LeanDoc AST + printer"
phase: P2
lane: translate
status: claimed
owner: omp-lean-p1-04
claimed_at: 2026-09-27T19:04:12Z
size: M
priority: critical-path
depends_on: [T-P0-11, T-P1-02]
human_gate: null
touches:
  - "packages/translate/src/load.ts"
  - "packages/translate/src/leandoc.ts"
  - "packages/translate/src/print.ts"
  - "packages/translate/test/print.test.ts"
kpis: []
adrs: [ADR-EL-004]
evidence: []
---

# T-P2-01 — Translator skeleton: IR loader and the LeanDoc AST + printer

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** critical-path
> **Depends on:** [T-P0-11](../../P0-front-end/tasks/T-P0-11-tsir-serialize-determinism.md), [T-P1-02](../../P1-lean-core/tasks/T-P1-02-jsresult.md)
> **Unblocks:** [T-P2-02](T-P2-02-names-layout.md)

## Goal

The translator validates TSIR input (schema + version gate `tsir/0`), and builds Lean output as a small **structured AST** (`LeanDoc`: modules, namespaces, structures, inductives, defs, `do` blocks, match, lambdas, applications, literals). A deterministic printer handles precedence, parenthesization, indentation and escaping.

## Why

The legacy emitter concatenates strings (1,876 LOC), which makes precedence and quoting bugs easy (03 §other levers #2). A LeanDoc AST makes 'one IR construct → one Lean shape' checkable, and the output deterministic.

## Read first

- `src/emitLean.ts` (what the legacy output looks like; don't copy its string style)
- `@ts-lean/tsir` exports
- [CONVENTIONS §3](../../../CONVENTIONS.md)

## Deliverables

- `load.ts` (decode, reject other schema versions with a clear message)
- `leandoc.ts` (types)
- `print.ts` (pure, deterministic; string literals escaped per Lean rules; identifiers escaped with `«»` when needed)
- printer tests: precedence (`a + b * c`, application vs infix), nested `do`, `match` indentation, string escaping (quotes, backslashes, `\n`)

## Instructions

1. Keep the printer free of TS-semantics knowledge. It only prints Lean.
2. Golden-test the printer on hand-built LeanDoc values.

## Acceptance criteria

- [ ] `pnpm vitest run packages/translate/test/print.test.ts` passes
- [ ] `pnpm typecheck:packages` exits 0
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Lean's `do` notation is layout-sensitive. Print with explicit indentation, and test nested `if`/`for` inside `do`.

## Out of scope

- Semantics (T-P2-03…)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
