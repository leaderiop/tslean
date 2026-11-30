---
id: T-FLOW-33
title: "An opaque-site argument the type mapper does not map is related by its checker type, not skipped (`Readonly<Record<string, ReadonlyArray<number>>>` into `Readonly<Record<string, Len>>`)"
phase: FLOW
lane: front
status: in-progress
owner: wf16-impl-T-FLOW-33
claimed_at: 2026-11-30T22:09:21Z
size: M
priority: critical-path
depends_on: [T-FLOW-29]
human_gate: null
touches:
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/test/call-flows.test.ts"
  - "packages/front/test/fixtures/call-flows/**"
  - "packages/front/test/fixtures/generic-constraint/package/**"
  - ".reports/tsl/census/qadi.json"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02, D-09]
findings: [C01.27]
fulfils: []
relates: [T-FLOW-11, T-FLOW-22, T-FLOW-29]
---

# T-FLOW-33 — relate an argument the mapper does not map

> **Filed 2026-11-30 under PROTOCOL §6 step 5** (`[wf10-impl-T-FLOW-29]`) from the T-FLOW-29 review (finding F3). Pre-existing on main; not T-FLOW-29's reading. **Checked first:** `rg -n "Record<string, Len>|does not map|argMapped === undefined" .tasks/epics .plan/phases` finds nothing open.

## Goal
A library or package call whose argument the detached mapper does not map is related (or refused TSL-E305), never silently accepted: `takesLenRecord(r)` with `takesLenRecord(r: Readonly<Record<string, Len>>)` and `r: Readonly<Record<string, ReadonlyArray<number>>>` is refused, as `takesLenIndex(x)` with `{ readonly [k: string]: ReadonlyArray<number> }` is.

## Why
`libraryCallFlowRefusal` (`packages/front/src/lower/call-flows.ts`) maps each argument with `scratch.map(argType, at)` and `continue`s when that is `undefined`: the argument is never related. The pinned rows (T-FLOW-29 branch, `call-flows.test.ts`, "a pinned gap or its control, filed"): `lenRecordArrays` (non-generic `Readonly<Record<string, Len>>`) and `nestedRecord` (`Readonly<Record<string, T>>`, `T extends Len`) are ACCEPTED, while a callee that spreads a value as a `Len` reads `({ ...[1, 2] }).length === undefined` in Node. A `relationOf("lenRecordArrays")` probe throws "argument 1 does not map". The same skip accepts `ReadonlyMap<ReadonlyArray<number>, string>` into `ReadonlyMap<Len, string>` (record keys: the mapper refuses the argument), while `ReadonlyMap<string, string>` there is refused (R9b).

## Findings addressed
- C01.27: closed (no argument is skipped unrelated).

## Decision
- D-02 (one relation, total) and D-09 (checker reads through the adapter, `certain`-wrapped).

## Read first
- `libraryCallFlowRefusal`, `relateArgument`, R9a/R9b and `holdsNoRecord` in `call-flows.ts`; why the mapper refuses `Readonly<Record<string, X>>` (a mapped type) as an argument but maps `{ readonly [k: string]: X }`.

## Deliverables
- `call-flows.ts`: an argument the mapper does not map is related by its checker type (R9a when no value in it can be a non-record, else a located residual or flow), with no change to any mapped argument's row.
- Rows (refused, with an accepted control and a Node witness): `lenRecordArrays`, `nestedRecord` (flip both pinned rows), a Map with record keys.

## Acceptance criteria
- [ ] `lenRecordArrays` and `nestedRecord` are refused TSL-E305 at the argument; controls with `Len` values stay accepted
- [ ] Every T-FLOW-11, T-FLOW-22 and T-FLOW-29 row is unchanged otherwise
- [ ] `node scripts/check-plan.mjs` exits 0; the full `pnpm check` exits 0 with the known baseline failures only

## Out of scope
- Mapping `Record`-shaped mapped types in the type mapper itself (a mapper change belongs to the CHK epic).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
