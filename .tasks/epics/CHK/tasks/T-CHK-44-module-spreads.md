---
id: T-CHK-44
title: "lower/module.ts appends its per-function and per-module lists in a loop, never as a call spread (nine sites)"
phase: CHK
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-CHK-14, T-CHK-16, T-CHK-25, T-CHK-37, T-CHK-39, T-OUT-16]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/tsir/test/spread-calls.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09]
findings: [C09.47]
fulfils: []
relates: [T-CHK-16, T-CHK-14]
---

# T-CHK-44 — module.ts stops spreading its lists into calls

> **Filed 2026-10-10 under PROTOCOL §6.5** from the T-CHK-16 implementation (`[impl-chk16]`).

## Goal
The nine `push(...list)` sites of `packages/front/src/lower/module.ts` (`moduleDiagnostics.push(...lowered.diagnostics)`, `programDiagnostics.push(...moduleDiagnostics)`, `diagnostics.push(...ctx.diagnostics.slice(before))`, six `externals.push(...lowered.externals)` / `constExternals`) use `pushAll` from `@ts-lean/tsir`, and the `BOUNDED` entries that name them in `packages/tsir/test/spread-calls.test.ts` are deleted.

## Why
T-CHK-16 converted every other call spread of an input-sized array in `packages/*/src` (a spread of about 125,000 elements throws `RangeError: Maximum call stack size exceeded`; the repo-level guard `spread-calls.test.ts` now fails on a new one). `lower/module.ts` is T-CHK-14's file while that task is in flight (PROTOCOL §3.4, V8), so its nine sites were listed in the guard as pending with this task's id. `programDiagnostics.push(...moduleDiagnostics)` is the reachable one: a module with about 125,000 refused declarations carries that many diagnostics (a module of that size is large but generated code reaches it), and the lists per function are bounded only by the size of one function.

## Findings addressed
- C09.47: closed.

## Decision
- D-09: the front refuses or lowers, never throws on type-valid TypeScript.

## Read first
- `packages/tsir/src/bulk.ts`, `packages/tsir/test/spread-calls.test.ts` (the `BOUNDED` list and its `module.ts` entries), T-CHK-16.

## Deliverables
- The nine sites rewritten with `pushAll`; the five `module.ts` entries of `BOUNDED` deleted (the test fails while one is listed and gone, and while one site is neither converted nor listed).
- A sweep case in `packages/front/test/scale-sweep.test.ts` is NOT required (a module of 125,000 declarations takes minutes in the checker); the static guard is the proof, with the mutation "restore one `push(...)`" failing it.

## Acceptance criteria
- [ ] `pnpm vitest run packages/tsir/test/spread-calls.test.ts` passes with no `module.ts` entry in `BOUNDED`
- [ ] `rg -n "\.push\(\.\.\." packages/*/src` → no match
- [ ] `pnpm check` exits 0
- [ ] `node scripts/check-plan.mjs` exits 0

## Out of scope
- Other call spreads (T-CHK-16 did them); the quadratic checkpoint in `containFailure` (T-CHK-45).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
