---
id: T-PS-01
title: "Z3 dependency and the TSIR → SMT encoder (pure, bounded subset)"
phase: PS
lane: smt
status: claimed
owner: omp-lean-p1-06
claimed_at: 2026-09-27T19:03Z
size: L
priority: normal
depends_on: [T-P0-11, T-P1-03]
human_gate: null
touches:
  - "packages/smt/src/encode.ts"
  - "packages/smt/test/encode.test.ts"
  - "packages/smt/package.json"
  - "pnpm-lock.yaml"
  - "spec/components/010-smt-analyzer.md"
  - "spec/components/index.yaml"
  - "spec/README.md"
kpis: [TSL-E5]
adrs: [ADR-EL-015]
evidence: [EV-13, EV-14, EV-17]
ccr: CCR-EL-123
---

# T-PS-01 — Z3 dependency and the TSIR → SMT encoder (pure, bounded subset)

> **Status:** `todo` · **Size:** L · **Lane:** smt · **Priority:** normal
> **Depends on:** [T-P0-11](../../P0-front-end/tasks/T-P0-11-tsir-serialize-determinism.md), [T-P1-03](../../P1-lean-core/tasks/T-P1-03-jsnum-spec.md)
> **Unblocks:** [T-PS-03](T-PS-03-smt-planner.md)

## Goal

`encodeFunction(tsir, fn, N)` produces Z3 terms (via `z3-solver`, the official wasm/TS bindings, pinned) for pure TSIR functions: JsNum as an algebraic datatype (`int` with an Int payload, plus `frac`/`nan`/`posInf`/`negInf`) with the spec's operator semantics, strings as sequences of 16-bit bitvectors (UTF-16), records/unions as datatypes, arrays as sequences with length ≤ N, loops and recursion unrolled to depth N (with a `bound-exceeded` flag).

## Why

Role 1 of doc 11: find spec errors before anyone spends days proving a false theorem (TSL-E5). The encoding follows the same normative semantics as Lean (spec 006/012), so both tools answer the same question.

## Read first

- [11-smt-z3](../../../../.research/11-smt-z3.md)
- `spec/components/006-jsnum-semantics.md`
- z3-solver JS API docs (https://z3prover.github.io/api/html/js/index.html)
- the EV-13 Python spike encoding of `transfer` (EVIDENCE-LOG)

## Deliverables

- `encode.ts` + tests (re-encode the EV-13 `transfer` model from TSIR and reproduce the counterexample)
- `z3-solver` pinned exactly
- spec 010 (encoding rules, bounds, what BOUNDED means) + a CCR row

## Instructions

1. Don't use Z3's native string theory. It's code-point based (doc 11 risks); use `Seq (BitVec 16)`.

## Acceptance criteria

- [ ] `pnpm vitest run packages/smt/test/encode.test.ts` passes and reproduces the EV-13a counterexample shape (duplicate names)
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Keep solver timeouts short (default 5 s) and report `unknown` honestly (EV-17b/c).

## Out of scope

- Specs from annotations (PS-02)
- Floating point (refused)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
