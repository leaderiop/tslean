---
id: T-P6-388
title: "`claimsTag` compares a pair of records again on every path to it: the translation of recursive tagged unions does not end"
phase: P6
lane: translate
status: review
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
- [x] `npx vitest run packages/translate/test/claimed-tags-once.test.ts` → exit 0, red before the fix
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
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

### 2026-12-27T01:56Z · obj-O7 · claimed → review
- **Done:** three walks over pairs of records look at a pair once.
  - `claimsTag`: the search ends at the first tag, so one set of ordered pairs serves the whole search.
  - `lackedField`: the same, with the key (type claimed, record stored, place it lands at).
  - `#heldAt`: its answer depended on the path. The pairs that lead back to each other are now answered together (`#heldPair`, Tarjan's components; `#settle`), and every answer is kept, so none depends on which pair is asked first.
- **A false result of main, mended here:** `lackedField` stopped at a stored record met again, also where another record was claimed of it. With `R { next?: R; v }`, `C2 { next?: R; v; z?: number }`, `C1 { next?: C2; v }` and `isC1(r: R): r is C1`, `return isC1(r) ? r : undefined` was emitted with `z := none`, and Node returns the `z` that is there. It is now refused (TSL-E500), as the same claim one level up already was. It is a test of `claimed-tags-once.test.ts`.
- **Evidence:**
  - `npx vitest run packages/translate/test/claimed-tags-once.test.ts packages/translate/test/held-types-compared-once.test.ts` → 25 passed. Red before the fix: 9 of the 15 tests there were then.
  - `node scripts/gen-corpus-lean.mjs --check` (with `--experimental-strip-types`) → 158 files byte-identical, exit 0. `check-translate-imports` ok. `tsc -p packages/tsconfig.json --noEmit` clean.
  - Six neighbouring claim tests and `tests/translate-front-free-guard.test.ts` → 27 passed.
  - compare-outputs: 1 of 615 programs changed (outcome 1, TSIR 0, Lean 1); 0 new, 0 gone; 1 with an error thrown on both sides; 6d23b74b1 → worktree. The one is `nil-key-at-open-union/recursive`, which did not end before.
  - Old against new on 60,000 random graphs of records (not committed): `claimsTag` always the same; without cycles all three the same. With cycles `lackedField` finds a field that main missed in 180 graphs and names another one in 5. The type of a value differs in 254: in 248 only by the number of a `…Held` name, because main also declared records nobody used; in 6 the types differ, each with a union of kinds in a cycle. This was run before the last edit, which removed one line without effect.
- **The fixture `recursive`:** translated in about 0.3 s of processor time. No other walk is slow there. Its four functions are refused (TSL-E512, a recursive union is not rebuilt as another one), so there is **no function whose answer could be compared with Node**; the test pins the four refusals. The emitted types and codecs, 6,271 lines, elaborate in real Lean: exit 0, no message, 222 s of processor time. That run was by hand and is not a test, for its price. No list of exceptions names this fixture.
- **Mutants:** 26 applied by hand, 24 killed. `claimsTag` without the short cut for the same record is equivalent: a record claims nothing of itself. `#unsettled.delete` had no effect and was removed.
- **Bound that is not constant:** `#heldAt` asks `sameType` once for each pair, and that walks what is below the pair, so the reads of one record grow with the depth (68 at 16 levels, 36 at 8), not with the number of paths.
- **Not done:** `pnpm check` (the sentinel, §9.2). T-P6-274 needs another rule than the walks and is a slice of its own.
- **Found on the way:** `elementNarrowing` writes the term of a record out on every path (one line under O7).
