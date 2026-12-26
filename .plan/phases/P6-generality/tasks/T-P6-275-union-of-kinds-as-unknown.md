---
id: T-P6-275
title: "A value of a union of kinds (`string | number`) is refused TSL-E512 at a place typed `unknown`"
phase: P6
lane: translate
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P11-14]
human_gate: null
touches:
  - "packages/translate/src/convert.ts"
  - "packages/translate/test/union-of-kinds-as-unknown.test.ts"
  - "packages/translate/test/fixtures/union-of-kinds-as-unknown/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-275 — a union of kinds at an `unknown` place

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf177-rev-T-P6-217, from a probe of that review. The same on `main` before T-P6-217, with `noUncheckedIndexedAccess` on. Loud: a located refusal.

## Goal
A value of a union of kinds is the `unknown` value of the member it holds, wherever each member alone would be.

## Why
```ts
export function a(x: string | number): unknown { return x }
export function b(c: boolean): unknown { return c ? "a" : 1 }
export function e(x: string | undefined, b: boolean): unknown { return b ? x : 1 }
export function f(x: string | number): unknown { const y: unknown = x; return y }
export function i(x: string | number): string { return j(x) }
function j(x: unknown): string { return typeof x }
```
Each is extracted, and the translator refuses it `TSL-E512`: "StringOrNumber → an opaque type has no conversion". A `string` and a `string | undefined` at the same places are emitted. The union is an inductive with one constructor per kind, and each member has its conversion to the carrier.

## Read first
- `packages/translate/src/convert.ts`: the conversion to the carrier, and the ones between unions of kinds
- `packages/translate/src/typeof-unions.ts`

## Instructions
1. Red first: each form above, returned, passed, declared, in a member of a literal and in an arm, with and without `undefined` and `null`; and with the flag off, `xs[0] ? xs[0] : 5`.
2. Convert member by member, with the conversion each member has. A member that has none refuses the union, as it is refused alone.
3. Probe a union of tagged records and a list or a map of such a union: cover them here if they share the cause, else file them.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/union-of-kinds-as-unknown.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each form of instruction 1
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A literal that holds an `unknown` value (T-P6-218), an operator over one (T-P6-219).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T12:28Z · orchestrator · plan amendment (PROTOCOL §6.3, D-31)
- `depends_on` += T-P11-14, and this task leaves the `depends_on` of T-P6-EXIT. It is a special case of the general rule that T-P11-14 builds; doing it alone would be written twice. Its red samples are acceptance rows of T-P11-14. When that is done, this task needs only a short review that its own acceptance holds.
