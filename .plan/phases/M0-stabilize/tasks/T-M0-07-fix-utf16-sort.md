---
id: T-M0-07
title: "Fix string sort order (UTF-16) in the legacy emitter"
phase: M0
lane: legacy
status: review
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

> **Status:** `review` · **Size:** M · **Lane:** legacy · **Priority:** normal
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

- [x] `~/.elan/bin/lake build EffectLean` passes, including the new `#guard`s
- [x] `pnpm vitest run tests/differential/sort-utf16.differential.test.ts` passes
- [x] the `visible-fields` check leg (and every other sortStrings user) still PROVEN in `pnpm check`
- [x] `grep -rn "mergeSort (· ≤ ·)" src/emitLean.ts` returns nothing
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Lean `String` can't contain lone surrogates, so this fix is exact for well-formed strings only. Full fidelity comes with `JsString` (T-P1-06).

## Out of scope

- Other string operations (T-P1-06)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-27T05:47Z · omp-proc-m0-06 · in-progress → review
- Did: reserved CCR-EL-111 in the claim commit (main `b291bb2`, race check passed). Emitter (`fc4d279`): `sortStrings` now emits `<list>.mergeSort utf16Le` — JS's UTF-16 code-unit order (EV-11's divergence pinned: JS sorts 😀 before ！, Lean `String`'s `≤` the other way) — and a module-level emission block pushes `utf16Units`/`utf16UnitsOf`/`utf16LeUnits`/`utf16Le` once per module, only when used, exactly the `dedupStrings` pattern (review B8: no `EffectLean.` reference — prelude-less legs must still compile); new `exprHasSortStrings`/`stmtHasSortStrings` walkers mirror the `groupByFirst` pair. `lean/EffectLean/Core.lean` gains guard-only copies (`String.toList`-based, no lone surrogates — Lean `String` cannot hold them) plus a `#guard` table row-aligned with the new `tests/differential/sort-utf16.differential.test.ts` PAIRS table (that file additionally covers an unprintable U+E000 row via a JS escape). `proof/Proof/VisibleFields.lean`: the two witness theorems' simp sets now carry `utf16Le, utf16LeUnits, utf16UnitsOf, utf16Units` (`List.mergeSort` is well-founded so `rfl` cannot kernel-reduce; `unionFields_mem` needed no change — `List.mem_mergeSort` is relation-agnostic) and the docstrings state the new relation; all six invariants PROVEN. Spec (`4016c62`): SUB-R-156's lowering cell rewritten (old text claimed code-point order "matches JS's default" — it never did for astral-vs-high-BMP), citing EL-COMP-012's code-unit total order and CCR-EL-111; EL-SUBSET-002 bumped to 1.2 with a Change History row; spec/README.md register row 1.115 + Revision 1.115.
- Acceptance: `~/.elan/bin/lake build EffectLean` → exit 0, all eight `#guard`s pass (only pre-existing Core.lean:70/71 simp-arg warnings); `pnpm vitest run tests/differential/sort-utf16.differential.test.ts` → exit 0, 3/3 tests; `cli check visible-fields.ts --proof VisibleFields.lean` → exit 0 with all six invariants PROVEN (it is the ONLY current sortStrings user — `grep -l sortStrings fixtures/golden/*.elir.json` is empty and visible-fields has no golden triple, so "regenerated goldens" reduces to: every existing golden stays byte-identical, verified by the determinism double-run step in `pnpm check` and by clean `git status`); `grep -rn "mergeSort (· ≤ ·)" src/emitLean.ts` → no matches (exit 1); `pnpm check` → exit 0 in the worktree (determinism 47/47 double-run, all legs PROVEN, Vitest green incl. the new test, TsLean/Examples axiom audits clean, fixture ratchet 0, package typecheck); `node scripts/check-plan.mjs` → exit 0 (1 known §8 append-only overlap warning vs T-P4-01); spec gates: check-subset-rules 0 (128 rules, 31 diagnostics), check-ccr 0 (110 registered, 110 cited), check-registries 0, check-links 0 (148); generator determinism: `cli emit` double run on visible-fields byte-identical (cmp clean); `git diff --stat main...HEAD` → 7 files = touches (goldens unchanged, none contain sortStrings) + this task file; tracked-output hygiene: the gate's dashboard `generatedAt` rewrite and my Core.lean-triggered drift of the TRACKED `.lake/build` EffectLean artifacts were both restored — see Open.
- Evidence: branch `tsl/T-M0-07-utf16-sort` at the review flip; worktree `../tsl-T-M0-07`; CCR-EL-111 registered at spec/README.md revision 1.115, cited in EL-SUBSET-002 revision 1.2 (SUB-R-156 row + Change History); differential table `tests/differential/sort-utf16.differential.test.ts`, guard table `lean/EffectLean/Core.lean`.
- Deviations: none of substance. Two gate-forced wordings: `check-subset-rules` scans the rule doc for `E0\d\d`, so the doc's prose says "high-BMP point" instead of the literal U+E000 (which parses as diagnostic E000); it also rejects duplicate `SUB-R-\d{3}` tokens doc-wide, so the EL-SUBSET-002 history row avoids repeating the rule id. Core.lean uses `String.toList` (the instruction's `Char.val` formula unchanged — `Char.toNat` is `val`'s Nat form) to avoid the deprecated `String.data`.
- Open: the 18 tracked `.lake/build` EffectLean artifacts are now stale relative to the committed Core.lean (my drift was restored — they sit outside this task's touches, and committing them would violate it). They regenerate on any `lake build`; a dedicated task should refresh or untrack them (pre-existing debt since Phase 2, first exposed by this change).
- Next: reviewer re-runs every acceptance command from a clean checkout, checks the emitter diff against Deliverables (module-local helpers, not a Core reference) and Out of scope (no other string ops touched), then merges; TRACKER regenerates on main at merge.
