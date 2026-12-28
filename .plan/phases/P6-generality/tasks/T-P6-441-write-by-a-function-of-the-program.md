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
  - "packages/front/src/foreign-reach.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/test/reads-across-foreign-code.test.ts"
  - "packages/front/test/foreign-calls-in-cycles.test.ts"
  - "packages/front/test/ways-out-of-a-program.test.ts"
  - "packages/front/test/refused-writers.test.ts"
  - "packages/front/test/fixtures/refused-writers/**"
  - "packages/front/test/fixtures/refused-writer-forms/**"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/function-input-register.test.ts"
  - "packages/cli/test/drt-nothing-compared.test.ts"
  - "packages/cli/test/verify.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/drt/pr.json"
  - "packages/translate/test/reads-across-foreign-code.test.ts"
  - "packages/translate/test/fixtures/unsound-programs/**"
  - "packages/translate/test/recorded/**"
  - "fixtures/golden/tsir/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/013-tsl-report.md"
  - "spec/README.md"
  - "docs/getting-started.md"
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
1. The note names each function of the program that is not verified and can write the value, by name, file and line, and says that it is never called on this value. The code outside the program has a sentence of its own. Writers it does not name are counted.
2. Each theorem has a printed row with every assumption it rests on, the same set as in the JSON report. No key of the JSON report changes.
3. Each other kind of entry is looked at for the same words: a refused function of the program must not break a claim without breaking an entry.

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

### 2026-12-27T22:28Z · obj-O1 · plan amendment (PROTOCOL §6.3)
- The coordinator set the conditions above. The writers are found by the scan that already reads the module state (`module-init.ts`), so the four source files are in `touches`; each change in `extract.ts` and `module.ts` is a few lines, shared with T-P6-321, T-P6-371, T-P6-382, T-P6-407, T-P6-410, T-P6-413 and T-P6-421.

### 2026-12-27T22:54Z · obj-O1 · plan amendment (PROTOCOL §6.3)
- `touches`: the corpus report holds the text of two entries (`ERROR_CODES`, `initialPaymentState`), and its digest the hash of it.

### 2026-12-28T00:14Z · obj-O1 · plan amendment (PROTOCOL §6.3)
- `touches`: the 41 writers of the reviewer, each a module of its own. The branch stands on T-P6-449.

### 2026-12-28T01:11Z · obj-O1 · plan amendment (PROTOCOL §6.3)
- `touches`: the comparison with Node counts only for the TSIR it ran on. The new text changes the hash of two modules, so `ts-lean drt --profile pr` runs again; without it 13 theorems count as never compared.

### 2026-12-28T01:53Z · obj-O1 · plan amendment (PROTOCOL §6.3)
- `touches`: `verify` names the modules whose comparison with Node is of another TSIR and says what to run; without it the report only has more theorems that were never compared (asked by the coordinator).
