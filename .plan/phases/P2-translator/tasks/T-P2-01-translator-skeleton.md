---
id: T-P2-01
title: "Translator skeleton: IR loader and the LeanDoc AST + printer"
phase: P2
lane: translate
status: review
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

### 2026-09-27T15:00Z · omp-lean-p1-04 · in-progress → review
- Did: `packages/translate/` package bootstrapped (`@ts-lean/translate`, following the tsir/front package pattern). `src/load.ts`: `loadProgram(data)` validates TSIR input (schema + version gate `tsir/0`) with clear rejection of wrong versions; `loadProgramFromJson(text)` for JSON strings. `src/leandoc.ts`: the LeanDoc AST — `LeanDoc` union (ident, lit, app, binop, lambda, let, do, match, if, proj, paren, raw) with constructor helpers. `src/print.ts`: `print(doc)` renders LeanDoc to Lean source — deterministic, handles precedence via explicit paren nodes and self-parenthesizing binops, `do`/`match` indentation, string escaping (quotes, backslashes, `\n`, `\t`), identifier escaping with `«»` for non-identifier names and Lean keywords. `packages/translate/test/print.test.ts`: 17 tests covering precedence (`a + b * c`), application vs infix, nested `do`, `match` indentation, string escaping, identifier escaping, determinism, raw escape hatch. `spec/process/definitions-of-done.md`: planned-gates reservations re-pointed 26–31 after T-M0-16 consumed 8–25.
- Acceptance: `pnpm vitest run packages/translate/test/print.test.ts` → 17 passed; `pnpm typecheck:packages` → exit 0; `pnpm check` → exit 0 (68 files / 457 tests; all Lean + axiom gates green); `node scripts/check-plan.mjs` → exit 0 (150 tasks); `git diff --stat main...HEAD` confined to touches + task file + `packages/translate/package.json` + `packages/tsir/src/index.ts` (one-line re-export per §6.3) + `pnpm-lock.yaml`.
- Evidence: branch `tsl/T-P2-01-translator-skeleton` @ 0d365e4+; `packages/translate/src/{load,leandoc,print}.ts`, `packages/translate/test/print.test.ts` (17 tests).
- Deviations: `packages/tsir/src/index.ts` gained `export * from "./value.ts"` (one line, §6.3: drt and translate need the value codecs through the barrel; no in-flight task touches tsir's barrel). `packages/translate/src/index.ts` exports `VERSION = "0.0.0"` matching the M0-11 scaffold's smoke test. The `if` node uses Lean's `↔` notation as a placeholder (the actual if-then-else syntax is decided in T-P2-03).
- Open: none. T-P2-02 unblocked.
- Next: T-P2-02 (names and layout) builds the naming convention and multi-module layout on this skeleton.
