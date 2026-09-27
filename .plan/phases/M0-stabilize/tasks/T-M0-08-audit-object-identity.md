---
id: T-M0-08
title: "Audit `===` on object-typed operands in the legacy subset"
phase: M0
lane: legacy
status: claimed
owner: omp-proc-m0-06
claimed_at: 2026-09-27T06:02:54Z
size: M
priority: normal
depends_on: [T-M0-01, T-M0-07]
human_gate: null
touches:
  - "fixtures/corpus/negative/*"
  - "src/extract.ts"
  - "spec/subset/002-supported-subset-v1.md"
  - "docs/unsupported-features.md"
  - "spec/README.md"
  - "fixtures/README.md"
  - ".reports/data/extraction-dashboard.json"
  - "spec/process/definitions-of-done.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-112
---

# T-M0-08 — Audit `===` on object-typed operands in the legacy subset

> **Status:** `todo` · **Size:** M · **Lane:** legacy · **Priority:** normal
> **Depends on:** [T-M0-01](T-M0-01-baseline-and-freeze.md), [T-M0-07](T-M0-07-fix-utf16-sort.md)
> **Unblocks:** [T-M0-EXIT](T-M0-EXIT-m0-exit.md)

## Goal

It's known and pinned by a test whether the legacy extractor accepts `===`/`!==` between object-typed operands (which `src/emitLean.ts:363` lowers to structural `=`). If it does, it's refused with a new E-code.

## Why

JS `===` on objects is reference identity; Lean `=` on structures is structural equality. Two equal-looking distinct objects compare `false` in JS and `true` in the model (08 P-6 / review T3). This is a potential unsound acceptance in the current subset.

## Read first

- `src/emitLean.ts` (binop emission, `===`)
- `src/extract.ts` (`BINOP_TOKENS`, `condOf`)
- `fixtures/corpus/negative/` naming convention (`E0NN-<slug>.ts`)

## Deliverables

- a probe fixture comparing two interface-typed values with `===`
- either: a negative corpus file pinning the existing refusal code; or: a new refusal (next free legacy E-code) + negative corpus file + subset rule + docs row + CCR

## Instructions

1. Write `fixtures/corpus/negative/<code>-object-identity-eq.ts` with `a === b` where both are interface-typed records.
2. Run the legacy extractor on it: `node --experimental-strip-types src/cli.ts extract <file>` (and the corpus runner `node --experimental-strip-types spec/scripts/extraction-dashboard.ts`).
3. If it's refused, record which code and keep the file as a pinning test.
4. If it's accepted, add a refusal in `condOf`/binop lowering: when either operand's declared type is a non-primitive (interface/type-literal/array), fail with the new E-code. Register the code in the subset spec and docs. Regenerate the extraction dashboard.

## Acceptance criteria

- [ ] the negative corpus file exists and the dashboard reports it as a correct rejection (`misfires: []`)
- [ ] `pnpm check` green
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Primitive `===` (string/number/boolean/literal unions) must keep working. Those are most of the corpus.

## Out of scope

- Identity semantics in the new pipeline (T-P3-03)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
