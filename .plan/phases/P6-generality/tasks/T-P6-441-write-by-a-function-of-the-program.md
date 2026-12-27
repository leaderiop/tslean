---
id: T-P6-441
title: 'The report of `read = () => K.x` does not cover a client that calls `w(K)`: the assumption speaks of code outside the program only, and the printed row of `read` does not name it'
phase: P6
lane: front
status: claimed
owner: obj-O1
claimed_at: 2026-12-27T21:59Z
size: S
priority: critical-path
depends_on: [T-P6-302]
human_gate: null
touches:
  - "packages/front/src/foreign-writes.ts"
  - "packages/front/test/reads-across-foreign-code.test.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/function-input-register.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/translate/test/reads-across-foreign-code.test.ts"
  - "packages/translate/test/fixtures/unsound-programs/**"
  - "packages/translate/test/recorded/**"
  - "fixtures/golden/tsir/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/013-tsl-report.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-472
---

# T-P6-441 — a write by a function of the program that code outside calls

> **Filed 2026-12-27T21:59Z under PROTOCOL §16** by obj-O1, from the line on `w(K)` under O1. An edge of T-P6-316.

## Goal
The assumption on a module constant is false of the client that calls `w(K)`, and whoever reads the row of `read` sees it.

## Why
```ts
export const K = { x: 1 }
export const read = (): number => K.x
export const w = (o: { x: number }): void => { o.x = 2 }
```
Run on main at ad51f91a7: `ts-lean verify --project` with the theorem `(read (ε := Empty)).run = some (.ok (.int 1))` by `rfl` gives `verdict pass`, 1 PROVEN. In Node a client that calls `w(K)` makes `read()` 2.
1. The entry `a:unwritten.K.1` is there, and says: "no code **outside the program** is assumed to write it". The write `o.x = 2` is in `w`, which is IN the program (refused, TSL-E314). So the assumption is true of this client and the theorem is false of it.
2. The text `verify` prints for `read` is "1 PROVEN / 1 theorems · assumptions a:realm.1 … a:trust-1", without the entry: the row has the assumptions of `read` itself. The JSON report has `a:unwritten.K.1` on the theorem.

## Read first
- `packages/front/src/foreign-writes.ts`: the note of a module constant
- `packages/cli/src/commands/verify.ts`: `textSummary`
- EL-COMP-007 §9 *A module constant*; EL-COMP-013 §4 *Rests on*

## Instructions
1. The note says that nothing writes the object: no code outside the program, and no function of the program that such code calls, one the report refuses included.
2. The printed row of a declaration names what its theorems rest on beside its own assumptions. No key of the JSON report changes.

## Acceptance criteria
- [ ] `npx vitest run packages/cli/test/function-input-register.test.ts packages/translate/test/reads-across-foreign-code.test.ts` → exit 0, red before
- [ ] The client that calls `w(K)` is a run, in Node and over Lean, that the note covers by its text; without the entry the run is a wrong value
- [ ] Hand-applied mutants are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- To refuse `read`: it would take true theorems away.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T21:59Z · obj-O1 · claim
- Branch `tsl/O1-constant-given-out`, worktree `../tsl-O1-constant-given-out`. Files shared with claimed tasks: `foreign-writes.ts` with T-P6-435, `verify.ts` with T-P6-411, 415, 421 and 439, the goldens with T-P6-412, 434 and 439. The change is one sentence in the first and one line in the second; the goldens and recordings are made again at the rebase.
