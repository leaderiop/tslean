---
id: T-P6-24
title: "`Object.keys`/`values`/`entries` on a `const` object literal that no code writes is exact by construction (TSL-E305 \"runtime key set is not provably the static type\" today)"
phase: P6
lane: front
status: in-progress
owner: wf43-impl-T-P6-24
claimed_at: 2026-12-11T06:52:24Z
size: S
priority: normal
depends_on: [T-P6-02]
human_gate: null
touches:
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/test/reflection-on-const-object-literals.test.ts"
  - "packages/front/test/fixtures/reflection-on-const-object-literals/**"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/front/test/call-flows.test.ts"
  - "packages/translate/test/reflection-on-const-object-literals.test.ts"
  - "packages/translate/test/fixtures/reflection-on-const-object-literals/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-012]
evidence: []
ccr: CCR-EL-290
---

# T-P6-24 — `Object.keys`/`values`/`entries` on a `const` object literal that no code writes is exact by construction

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md)
> **Filed by:** wf17-plan-P6 (plan hygiene after T-P6-03a was blocked, PROTOCOL §10), from the end-to-end measurement of generality library A: `TSL-E305` *reflective operation on <decl>, whose runtime key set is not provably the static type* (census rank 49: 1 declaration, compare-versions 1).
> **Unblocks:** [T-P6-EXIT](T-P6-EXIT-p6-exit.md) (and `assertValidOperator`/`compare`, library A's operator API; not on the minimal path T-P6-03a depends on)

## Goal

A reflective read (`Object.keys`, `Object.values`, `Object.entries`) whose operand is a `const` binding initialised by an object literal with static keys, which the module-state analysis shows no code writes, is admitted as exact (spec 007 R-Exact): its runtime key set is the literal's keys, in the literal's order (ECMA-262 OrdinaryOwnPropertyKeys: integer-like keys first, ascending; then strings in insertion order).

## Why

R-Exact (spec 007 §6, enforced since T-P3-11 under H-12's sixth realm assumption) refuses reflection on a value whose runtime keys are not provably its static type. A `const` object literal that nothing writes is the one case where the keys are known from the source.

Evidence (`ts-lean extract --project … --json`; probe in a scratch copy under `.tmp/`):

- `compare-versions@497a7e0` `v:src/compare.ts#allowedOperators` (L41): `Object.keys(operatorResMap)` → `TSL-E305` reflective operation on `v:src/compare.ts#operatorResMap`, whose runtime key set is not provably the static type.
- Probe: `const opMap2 = { '>': [1], '>=': [0, 1], '=': [0] }` (extracted) and `export const keys2 = Object.keys(opMap2)` → `TSL-E305` on `keys2`. The refusal is therefore not a consequence of `operatorResMap`'s own `TSL-E244`.

## Read first

- `packages/front/src/ownership/exact.ts` (the exactness findings and the `TSL-E305` site), `packages/front/src/lower/call-flows.ts`
- spec 007 §6 (R-Exact) and §10 (the realm assumptions, the sixth one from H-12)
- [DECISIONS-NEEDED H-12](../../../DECISIONS-NEEDED.md) (resolved: option b)

## Deliverables

- the exactness rule for an unwritten `const` object literal, tests (Node agreement on key order, including integer-like keys), the narrowed `TSL-E305` detail, the regenerated census

## Instructions

1. In the exactness analysis, mark exact a `const` binding whose initializer is an object literal with static keys and no spread, and which no code writes (reuse the module-state write analysis of `TSL-E244`).
2. Emit the key list in OrdinaryOwnPropertyKeys order, computed at extraction from the literal.
3. Everything else keeps `TSL-E305`.

## Acceptance criteria

- [ ] `Object.keys` of an unwritten `const` literal extracts and agrees with Node (including `{ b: 1, 2: 0, a: 1, 1: 0 }`); a written or spread-built object stays `TSL-E305` — `pnpm vitest run packages/front/test/<the new test>` → exit 0
- [ ] `v:src/compare.ts#allowedOperators` (compare-versions) no longer carries `TSL-E305` — `node --experimental-strip-types packages/cli/src/main.ts extract --project fixtures/generality/compare-versions@497a7e0/tsconfig.ts-lean.json --json --out .tmp/t24` (codes listed in the handoff)
- [ ] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the declarations that moved per library
- [ ] spec checks for the 007/008 change: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0, with a CCR reserved at claim
- [ ] `pnpm check` exits 0 on the branch (reviewer, §9 step 5), and PROTOCOL §7 Definition of Done is satisfied
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- Integer-like keys (`"1"`, `"2"`) come first in ascending numeric order regardless of where they are written.
- A literal with a `__proto__: x` entry sets the prototype instead of adding a key: refuse it.

## Out of scope

- Reflection on parameters, class instances or spread-built objects (R-Exact stays)
- Element access on the table (T-P6-23)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/reflection-on-const-object-literals.test.ts`, `packages/front/test/fixtures/reflection-on-const-object-literals/**`, `packages/front/test/ownership-exact.test.ts`, `packages/front/test/call-flows.test.ts`; `packages/translate/test/**` → `packages/translate/test/reflection-on-const-object-literals.test.ts`, `packages/translate/test/fixtures/reflection-on-const-object-literals/**`
