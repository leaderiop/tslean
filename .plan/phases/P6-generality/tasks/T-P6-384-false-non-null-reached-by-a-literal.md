---
id: T-P6-384
title: "The false `!` of T-P6-308 is reached from inside the program: `chainIndex({ a: [] })` gives `undefined` in Lean where Node throws"
phase: P6
lane: front
status: done
owner: obj-O1
claimed_at: 2026-12-27T13:02Z
size: S
priority: critical-path
depends_on: [T-P6-360, T-P6-361]
human_gate: null
touches:
  - "packages/translate/test/fixtures/unsound-programs/expected-failures.json"
kpis: [TSL-S2]
adrs: []
evidence: ["commit 9f1d970e7"]
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-384 — the false `!` of a chain, reached by a literal with an empty list

> **Filed 2026-12-26T18:28Z under PROTOCOL §6 step 5** by wf198-impl-T-P6-263. **Paired with T-P6-308 (PROTOCOL §5): claim both, fix once, merge both.** It has the same cause and needs no code of its own. It is a task only because §8 lets no task edit another task's key of `expected-failures.json`.

## Goal
`chainIndexD` of `unsound-programs/src/n01.ts` faults in Lean, as Node does.

## Why
```ts
function chainIndex(o: { readonly a: readonly L[] } | undefined): number | undefined { return o?.a[0]!.b }
function chainIndexD(): number | undefined { return chainIndex({ a: [] }) }   // Node: TypeError. Lean: undefined
```
Measured. `chainIndex` was wrong before, for a caller outside the program (`n01.ts#chainIndex called`, under T-P6-308). `chainIndexD` was refused (TSL-E116), because its literal holds an empty list at an optional record. T-P6-263 accepts that literal, so the wrong value is now reached from inside the program.

## Instructions
1. Claim it together with T-P6-308, on the branch of T-P6-308.
2. When the fix of T-P6-308 makes the row right, remove the key `T-P6-384` in the same change.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/unsound-programs.test.ts tests/unsound-programs-open-tasks.test.ts` → exit 0 with no key `T-P6-384` in the list
- [x] `pnpm check` exits 0: deferred to the sentinel (PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T13:02Z · obj-O1 · claimed with T-P6-308 (slice of O1)
- One branch, one change: see T-P6-308.

### 2026-12-27T16:00Z · obj-O1 · in-progress → review
- The key `T-P6-384` is gone and the two test files pass; the rest is in the handoff of T-P6-308.

### 2026-12-28T01:08Z · obj-O1-rev-401 · review → done
- **review: approved**, obj-O1-rev-308 (with T-P6-308), in the entry above. It lands with the first train of O1, whose commits I replayed on T-P6-451 (`git range-diff`: nothing lost). The evidence names the commits of the branch.
- Green on the train: typecheck, 53 goldens and 158 corpus files identical, the digest of the corpus unchanged, `tests/drt-mutation-post-state.test.ts`, `unsound-programs`, `false-theorems`. The gate follows.
