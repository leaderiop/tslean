---
id: T-P6-388
title: "`claimsTag` compares a pair of records again on every path to it: the translation of recursive tagged unions does not end"
phase: P6
lane: translate
status: claimed
owner: obj-O7
claimed_at: 2026-12-27T01:34Z
size: S
priority: critical-path
depends_on: [T-P6-360]
human_gate: null
touches:
  - "packages/translate/src/expr/type-relations.ts"
  - "packages/translate/src/held-types.ts"
  - "packages/translate/test/held-types-compared-once.test.ts"
  - "packages/translate/test/claimed-tags-once.test.ts"
  - "packages/translate/test/recorded/**"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-388 — the tags a claim adds, once per pair of records

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf198-impl-T-P6-361, found while hashing the output of every fixture for the split of `lower/expr.ts` (the same on `main` at 72722d424, without the split).

## Goal
Whether a claimed type says a tag that the held type does not is found in a time linear in the number of pairs of records.

## Why
`packages/front/test/fixtures/nil-key-at-open-union/recursive` (T-P6-297) is extracted in 0.5 s, and `translate` of its modules had not ended after 60 s, nor after 17 minutes of processor time in the run of all fixtures. The stack is `claimsTag` and `claimsRecordTag` (`packages/translate/src/expr.ts`), each inside the other. `open` holds the pairs on the path only, so a pair that was compared to its end is compared again on every other path to it. No test translates that fixture, so nothing is red. T-P6-348 mended the same shape of walk in the front end, and T-P6-335 is the one of `restMarks`.

## Read first
- `packages/translate/src/expr.ts`: `claimsTag`, `claimsRecordTag`, `recordTags` (in the module T-P6-360 moves them to)
- `packages/front/src/unknown-holders.ts` (T-P6-348: a declaration that was met stays in the set)

## Instructions
1. Red first: the walk over the types of `recursive`, with a bound on the number of pairs compared, not on the time.
2. The search ends at the first tag found, so a pair that was met needs no second look: it is on the path, or it was compared to its end and claims nothing. A function compares its parameters the other way round, so a pair is ordered.
3. After it, translate the fixture to its end and see whether another walk is as slow.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/claimed-tags-once.test.ts` → exit 0, red before the fix
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Which tags a claim must check.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/type-relations.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-27T01:34Z · obj-O7 · todo → claimed
- Touches: `packages/translate/src/held-types.ts` and its test, for `lackedField` and `#heldAt`, the same walk (the line under O7 "Found on the way").

### 2026-12-27T01:56Z · obj-O7 · plan amendment (PROTOCOL §6.3)
- `touches` += `packages/translate/test/recorded/**`: the recorded TSIR of the programs of the test (D-33), only new files.

### 2026-12-27T02:21Z · orchestrator · plan amendment (PROTOCOL §16)
- A false result on main has its cause here: `lackedField` stops at a stored record met again, so an optional field claimed one level down is emitted as `none` where Node returns its value. The fix is on `tsl/O7-claims-once`. The task is critical-path and an edge of T-P6-316 until it merges.
