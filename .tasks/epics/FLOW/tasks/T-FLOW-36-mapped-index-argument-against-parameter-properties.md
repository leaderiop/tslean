---
id: T-FLOW-36
title: "R7 relates a mapped record argument against every member of an index-signature parameter, not its index signatures alone (`{ a: [1, 2] }` into `{ readonly a?: Len; readonly [k: string]: unknown }`)"
phase: FLOW
lane: front
status: in-progress
owner: wf17-impl-T-FLOW-36
claimed_at: "2026-12-01T03:18:41Z"
size: S
priority: critical-path
depends_on: [T-FLOW-33, T-FLOW-34]
human_gate: null
touches:
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/test/call-flows.test.ts"
  - "packages/front/test/fixtures/call-flows/**"
  - "packages/front/test/fixtures/generic-constraint/package/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02, D-09]
findings: [C01.30]
fulfils: []
relates: [T-FLOW-11, T-FLOW-33]
---

# T-FLOW-36 — R7 relates a mapped record against the parameter's properties too

> **Filed 2026-12-01 under PROTOCOL §6 step 5** (`[wf16-impl-T-FLOW-33]`) from the T-FLOW-33 review (finding F3). Pre-existing on main (T-FLOW-11's `indexRule`); not T-FLOW-33's code. **Checked first:** `rg -n "indexRule|takesOptLenIdx|beside its index" .tasks/epics .plan/phases` finds only the T-FLOW-11 / T-FLOW-29 handoff mentions of `indexRule`, none open.

## Goal
A mapped record argument handed to a parameter that has properties beside its index signatures is related against every property, as against every index signature: `takesOptLenIdx({ a: [1, 2] })` and `(o: { readonly a: ReadonlyArray<number> }) => takesOptLenIdx(o)`, with `declare function takesOptLenIdx(x: { readonly a?: Len; readonly [k: string]: unknown }): void`, are refused TSL-E305 at the argument (at `a`).

## Why
`indexRule` (R7, `packages/front/src/lower/call-flows.ts`) relates the argument's property values against each of the parameter's index signatures only, and ignores the parameter's own properties. With `unknown` as the index value, every field is related vacuously, so `related R7` is answered while the callee reads `x.a` as a `Len`. The T-FLOW-33 reviewer reproduced it: both calls `related R7`, an end-to-end package probe extracts `p.takesOptLenIdx({ a: [1, 2] } satisfies Readonly<Record<string, ReadonlyArray<number>>>)`, and Node loses `length` (`({ ...x.a }).length === undefined`). T-FLOW-33 fixed the same shape for an argument the mapper does NOT map (its review F1: `relateUnmapped` relates an index-signature argument's values against every index signature and every property of the parameter).

## Findings addressed
- C01.30: closed.

## Decision
- D-02 (one relation, total) and D-09.

## Read first
- `indexRule`, `fieldRule` and `relateUnmapped`'s keyed branch (T-FLOW-33) in `call-flows.ts`; the T-FLOW-33 review rows `optLenIdxArrays` / `numIdxArrays` (`call-flows.test.ts`, "review round 1 of T-FLOW-33") and the fixture's `takesOptLenIdx` / `takesNumIdx`.

## Deliverables
- `call-flows.ts`: R7 relates each field of a mapped record argument against the parameter's property of that name (when it has one) as well as against its index signatures (a numeric index: the index fields only, as today).
- Rows (refused, with an accepted control and a Node witness): the two calls above; a `Len` control (`{ a: { length: 2 } }`) accepted.

## Acceptance criteria
- [ ] `takesOptLenIdx({ a: [1, 2] })` and the `(o: { readonly a: ReadonlyArray<number> })` form are refused TSL-E305 at the argument, at `a`, with a Node witness; the `Len` control stays accepted
- [ ] Every T-FLOW-11/22/29/33 row unchanged otherwise
- [ ] `node scripts/check-plan.mjs` exits 0; the full `pnpm check` exits 0 with the known baseline failures only

## Out of scope
- An argument the mapper does not map (T-FLOW-33).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
