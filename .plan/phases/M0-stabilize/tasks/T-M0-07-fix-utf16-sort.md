---
id: T-M0-07
title: "Fix string sort order (UTF-16) in the legacy emitter"
phase: M0
lane: legacy
status: claimed
owner: omp-proc-m0-06
claimed_at: 2026-09-27T05:33:04Z
size: M
priority: normal
depends_on: [T-M0-01, T-M0-05, T-M0-06]
human_gate: null
touches:
  - "src/emitLean.ts"
  - "lean/EffectLean/Core.lean"
  - "fixtures/golden/*"
  - "proof/Proof/*.lean"
  - "tests/differential/sort-utf16.differential.test.ts"
  - "spec/subset/002-supported-subset-v1.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: []
evidence: [EV-11]
ccr: CCR-EL-111
---

# T-M0-07 — Fix string sort order (UTF-16) in the legacy emitter

> **Status:** `todo` · **Size:** M · **Lane:** legacy · **Priority:** normal
> **Depends on:** [T-M0-01](T-M0-01-baseline-and-freeze.md), [T-M0-05](T-M0-05-fix-ill-typed-fixtures.md), [T-M0-06](T-M0-06-declare-number-assumption.md)
> **Unblocks:** [T-M0-08](T-M0-08-audit-object-identity.md), [T-M0-EXIT](T-M0-EXIT-m0-exit.md)

## Goal

JS `array.sort()` on strings is modelled with **UTF-16 code-unit** order in the legacy pipeline, and a test proves `["！","😀"]` sorts to `["😀","！"]` in both JS and the Lean model.

## Why

EV-11: `src/emitLean.ts:410-411` (at HEAD `590c3de`) emits `mergeSort (· ≤ ·)`, which is Lean `String` code-point order. JS sorts by UTF-16 code units, so the orders differ for astral characters vs U+E000–U+FFFF. Any theorem about sorted strings is then about a different order.

## Read first

- [EV-11](../../../../.research/evidence/EVIDENCE-LOG.md)
- `src/emitLean.ts` (`case "sortStrings"`)
- `lean/EffectLean/Core.lean`
- `grep -l mergeSort fixtures/golden/*.lean`

## Deliverables

- the emitter emits a **module-level helper** `utf16Le` (with `utf16Units`) into each generated module that uses `sortStrings`, the same way `dedupStrings` is emitted (review B8: `cli check` concatenates generated + prelude + proof, so a reference to `EffectLean.utf16Le` from `Core.lean` would be an unknown identifier in legs without `--prelude`), and `sortStrings` emits `mergeSort utf16Le`
- a copy of `utf16Units`/`utf16Le` in `lean/EffectLean/Core.lean` **only** for `#guard` tests
- regenerated goldens; proofs fixed where they relied on `≤`
- `tests/differential/sort-utf16.differential.test.ts` (the JS order for a table of pairs)
- a note on the sort rule in `spec/subset/002-supported-subset-v1.md` citing a new CCR row

## Instructions

1. Implement `utf16Units` via `Char.val`: `c < 0x10000 → [c]`; otherwise `[0xD800 + ((c − 0x10000) >>> 10), 0xDC00 + ((c − 0x10000) &&& 0x3FF)]`.
2. Implement `utf16Le` as lexicographic `≤` on the unit lists. Add `#guard utf16Le "😀" "！" = true` and `#guard utf16Le "！" "😀" = false`.
3. Change the emitter case to emit the helper (a pattern like `dedupStrings` in `src/emitLean.ts`) and `mergeSort utf16Le`. Regenerate the goldens of every fixture that uses `sortStrings` (at HEAD `590c3de`: find them with `grep -l sortStrings fixtures/golden/*.elir.json`), and review the diffs.
4. Fix any proof that used `String` order lemmas: prove the needed facts about `utf16Le` (it's a total preorder), or restate them.
5. Write the differential test (JS side) and a Lean `#guard` table (model side) from the same pairs.

## Acceptance criteria

- [ ] `~/.elan/bin/lake build EffectLean` passes, including the new `#guard`s
- [ ] `pnpm vitest run tests/differential/sort-utf16.differential.test.ts` passes
- [ ] the `visible-fields` check leg (and every other sortStrings user) still PROVEN in `pnpm check`
- [ ] `grep -rn "mergeSort (· ≤ ·)" src/emitLean.ts` returns nothing
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Lean `String` can't contain lone surrogates, so this fix is exact for well-formed strings only. Full fidelity comes with `JsString` (T-P1-06).

## Out of scope

- Other string operations (T-P1-06)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
