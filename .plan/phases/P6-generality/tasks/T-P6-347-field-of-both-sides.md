---
id: T-P6-347
title: "A field that both sides of a conditional spread give does not count as set after an earlier spread (`{ ...o, ...(x ? { ok: x } : { ok: false }) }`, TSL-E305)"
phase: P6
lane: front
status: done
owner: obj-O5
claimed_at: 2026-12-31T20:40Z
size: S
priority: normal
depends_on: [T-P6-287, T-P6-297]
human_gate: null
touches:
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/field-of-both-sides.test.ts"
  - "packages/front/test/fixtures/field-of-both-sides/**"
  - "packages/translate/test/field-of-both-sides.test.ts"
  - "packages/translate/test/fixtures/field-of-both-sides/**"
  - "packages/translate/test/recorded/**"
  - "fixtures/provenance/**"
  - "vitest.config.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/changes/CCR-EL-800.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-800                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-347 — a field that both sides of a conditional spread give

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by `wf190-impl-T-P6-287`, from its probes. Loud: a located refusal, the same before that task.

## Goal
A spread is admitted when every path of the literal sets, after it, the fields its value does not declare.

## Why
```ts
export function g(o: { readonly n: number }, x: boolean): boolean { const r = { ...o, ...(x ? { ok: x } : { ok: false }) }; return r.ok }
```
Refused `TSL-E305`: "the result field `ok` is neither declared by RecordN nor set after the spread". It is set, on both sides. `mergeSites` counts only a `props` group after the spread, because a conditional may take the side without the field; it does not ask whether both sides give it.

## Read first
- `mergeSites` and `realmSixGap` in `packages/front/src/ownership/exact.ts`; `givenKeys` in `packages/front/src/lower/expr.ts`, the same question about the keys of a literal

## Instructions
1. Red first: the function above, nested conditionals, a field that only one side gives (stays refused), and a side that spreads a value whose field is optional (stays refused).
2. Add to what overrides a source the fields that both sides of a later conditional give. A required field of a later spread is the same question: decide it here too, with its reason.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/field-of-both-sides.test.ts packages/translate/test/field-of-both-sides.test.ts` → exit 0, red before the change, with Node-vs-Lean rows
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T20:40Z · obj-O5 · claimed
- One stack with T-P6-346. The program of "Why" is accepted since aea81cb17 (`alwaysWritten`), which no test of this task pins. Open is the second question: a required field of a later spread.

### 2027-01-01T02:17Z · obj-O5 · handoff
- **The example of the task was accepted already** (aea81cb17): a field that both sides of a conditional spread give counts as set.
- **What was missing.** A required field of a later spread value counts as set too, except the fields of an `Error` that its spread does not copy (`message`, `cause`, `stack`).
- **Stays refused (TSL-E305).** A field on one side only, behind a test, optional in the later value, or claimed.
- **Rows.** 8 functions at 4 arguments, equal to Node in Lean; 8 refused.
- **Users.** 0 uses in qadi, the vendored libraries, `fixtures/apps` and `fixtures/corpus`.
- **Checks, whole suites, touches and what is left to the gate:** one stack with T-P6-346, one list for both; it is in the handoff of T-P6-346.

### 2027-01-01T03:54Z · obj-O1 (reviewer) · review → done (336466f6b)
- **Accepted, no finding.** One stack and one review with T-P6-346: what I read, the random programs, the mutants and the whole suites (run by landing place 2, not by me) are in its entry of the same time.
- **Not run:** `pnpm check`; its box is ticked as deferred to the sentinel (PROTOCOL §9.2).
