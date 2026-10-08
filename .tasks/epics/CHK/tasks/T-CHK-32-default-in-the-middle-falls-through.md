---
id: T-CHK-32
title: "A `default` that is not the last clause and can fall through into the next case is refused (TSL-E235), never silently cut off"
phase: CHK
lane: front
status: in-progress
owner: claude-chk32-implementer
claimed_at: 2026-10-08T11:06Z
size: S
priority: critical-path
depends_on: [T-CHK-22]
human_gate: null
touches:
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/test/switch-default-fallthrough.test.ts"
  - "packages/front/test/fixtures/switch-default-fallthrough/**"
  - "packages/translate/test/loops.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-05]
findings: [C09.32]
fulfils: []
relates: [T-CHK-22]
---

# T-CHK-32 — A `default` in the middle that falls through is refused

> **Filed 2026-10-08 under PROTOCOL §6.5** (`[claude-reviewer-T-CHK-22]`), found by the T-CHK-22 reviewer's probe of a `default:` in the middle of a case-ful switch. **Checked first:** `rg "falls through" packages/front` hits only the case and last-case refusals in `lowerSwitchCases`; no open task covers a non-last default. Pre-existing on `main`; T-CHK-22 did not touch this path (the front lowering is unchanged; the arm chain in the translator is byte-identical).

## Goal
`lowerSwitchCases` (`packages/front/src/lower/stmt.ts`) refuses with `TSL-E235` a `default` clause that is followed by another clause and whose body can complete normally (`completesNormally`, including an EMPTY body: `default:` directly above a `case`), exactly as it already refuses a non-empty `case` that falls through. A non-last default that ends in `break`/`return`/`continue`/`throw` is unchanged.

## Why
**Silent wrong value (Node and Lean disagree).** The clause loop checks `completesNormally` for every case but not for a default: the `DefaultClause` branch only refuses the `case …: default:` grouping (`pending`) and stores the lowered body as `defaults`, the TSIR `switch` having one `default` slot read last. So

```ts
export const defaultMiddleFall = (x: number, c: boolean): number => {
  let r = 0
  if (c) { r = 1000 }
  switch (x) {
    case 1: r += 1; break
    default: r += 9        // falls through into case 2 in JavaScript
    case 2: r += 2; break
  }
  return r
}
```

returns 1011 for `(−1, true)` in Node (and for every x other than 1 and 2 with `c`); the extracted TSIR and the Lean `if x == 1 … else if x == 2 … else r += 9` give 1009: the default never runs `case 2`'s body. 14 of 18 Node-vs-Lean rows disagree (reviewer's probe of 2026-10-08 through `translate()` and real Lean). The same holds for an empty `default:` above a case (`switch (x) { default: case 2: r = 2; break }`: Node sets `r = 2` for every x, the TSIR default is empty; by reading, confirm in step 1). A default that ends in `break` (the common shape) is correct and stays so.

## Findings addressed
- C09.32: closed.

## Decision
- D-05 (a shape the model cannot represent is refused with a located code, not translated to different semantics) and the existing `TSL-E235` rows for case fall-through. No new code, no CCR (read spec 008's `TSL-E235` text first; if it names only case clauses, widen the wording in the same change and say so in the handoff). Real default fall-through support (reordering the chain) is out of scope.

## Deliverables
- `lowerSwitchCases`: in the `DefaultClause` branch, when the clause is not the last of `clauses` and `completesNormally(lowered)` (an empty list completes), return `refuseStmt(ctx, "TSL-E235", clause, "this default falls through into the next case — end it with break, continue, return or throw, or move it last")`. Keep the existing `pending` refusal.
- `packages/front/test/switch-default-fallthrough.test.ts` + fixture `switch-default-fallthrough/input.ts`: refused: a non-terminating default above a case, an empty default above a case, a default whose last statement is an `if` with a completing branch; extracted (controls): the default last with and without `break`; the default in the middle ending in `break`, `return`, `continue` in a loop, `throw`, an `if/else` whose branches all jump; several empty-case groups around a terminating middle default.
- Node-vs-Lean rows for the extracted middle-default controls, in an existing spawning translate test or a new one added to SPAWNING_TESTS (if `vitest.config.ts` is edited, add the order edge to the open tasks that list it: check `rg vitest.config.ts .tasks/epics` first).

## Instructions
1. Reproduce `defaultMiddleFall` (Node 1011 vs Lean 1009) and the empty-default shape; record the baseline on `main`.
2. Add the check in the default branch only; do not change the case branch or `completesNormally`.
3. Front and translate suites, the front sweep/lower-panic tests, five generators `--check`, census `cmp` (report `../qadi` writes, T-TRK-16): a corpus or example default-in-the-middle that flips is an acceptance change to report.

## Acceptance criteria
- [ ] The fall-through shapes are refused `TSL-E235`, located; controls extract and agree with Node in real Lean — `npx vitest run packages/front/test/switch-default-fallthrough.test.ts` exit 0.
- [ ] Mutation: drop the check, check only non-empty defaults, check also the LAST default, use `pending` instead of `completesNormally`, skip the `if`-branch case: each fails a named test; report killed/survivors.
- [ ] Corpus, goldens and census unchanged, or each change justified (R3); generators `--check` exit 0.
- [ ] `node scripts/check-plan.mjs` exits 0.

## Out of scope
- Real default fall-through (reordering). A case label that is not a literal. The arm chain's scrutinee evaluation (T-CHK-31).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
