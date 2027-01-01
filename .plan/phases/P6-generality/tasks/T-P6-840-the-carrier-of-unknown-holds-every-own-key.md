---
id: T-P6-840
title: "`TsLean.Unknown` holds what is there: the further own keys of a list, and which keys of an object are hidden"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: L
priority: critical-path
depends_on: [T-P6-839]
human_gate: null
touches:
  - "lean/TsLean/Value.lean"
  - "packages/translate/src/convert.ts"
  - "packages/drt/test/**"
  - "packages/front/src/no-prototype.ts"
  - "proof/TsLeanProofs/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/013-tsl-report.md"
  - "spec/changes/CCR-EL-849.md"
  - "packages/drt/src/own-keys.ts"
  - "packages/drt/src/as-called.ts"
  - "packages/drt/src/run.ts"
  - "packages/tsir/src/value.ts"
  - "packages/front/src/own-keys.ts"
  - "packages/cli/test/own-keys.test.ts"
  - "lean/TsLean/Oracle.lean"
  - "lean/TsLean/Tests/**"
  - "lean/TsLean/Lib/Json.lean"
  - "lean/TsLeanCorpus/Apps/**"
  - "packages/cli/src/caller-inputs.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/theorem-words.ts"
  - "packages/cli/test/list-with-a-hole.test.ts"
  - "packages/cli/test/proven-limits.test.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/test/drt-blind-spots.test.ts"
  - "packages/cli/test/fixtures/drt-blind-spots/**"
  - "packages/drt/src/tsrunner.ts"
  - "packages/front/test/dictionary-prototype.test.ts"
  - "packages/front/test/kept-functions.test.ts"
  - "packages/front/test/own-keys.test.ts"
  - "packages/front/test/fixtures/own-keys/**"
  - "packages/translate/src/unknown-match.ts"
  - "packages/translate/test/**"
  - "spec/components/009-drt-encoding.md"
  - "spec/components/015-jscollections-semantics.md"
  - "docs/getting-started.md"
  - "fixtures/golden/tsir/**"
  - ".reports/tsl/**"
  - "packages/cli/test/golden/**"
kpis: [TSL-S2]
adrs: [ADR-EL-024]
evidence: []
ccr: CCR-EL-849
---

# T-P6-840 — The carrier of `unknown` holds every own key

> **Filed 2027-01-01** by obj-O7 on the order of the coordinator: step 2 of T-P6-839, the clean form.

## Goal
In `TsLean.Unknown` a list carries its further own keys, and an object says which of its keys are hidden. A theorem over an `unknown` parameter then speaks of all such values. The entries of T-P6-839 for an `unknown` fall away. The refusal of a match stays until the match has a type of its own (T-P6-845). A typed list keeps its entry, since its Lean type has no room for them.

## Instructions
1. **Study first, and send it to the coordinator before anything is built:** what changes in `Value.lean`, in the theorems over `unknown` that exist, in the reader and writer of drt, and in the time that Lean takes.
2. Then the change, with the rows of T-P6-839 as they must read after it.

3. **Conditions of the coordinator for the build (2027-01-01):**
   1. *Values that Node cannot have.* A further key `1` beside two items, a further key `length`, the same key twice, also in fields and hidden. Say how each is excluded or read, so that no theorem is false for a real value and none is PROVEN only because of an impossible one. The order of `keys` is Node's, whole-number keys first.
   2. *The model failure where a record with a hidden key narrows to a dictionary:* Node goes on there. A row shows that no theorem about that failure, such as "this call fails" or "this never returns", can be PROVEN. If one can, it needs an entry or a refusal.
   3. *What the carrier still does not hold:* a function with fields, a getter, a symbol key, a hole in a list. One row each, with an entry, a refusal or the right answer. T-P6-843 sends people from `object` to `unknown`; check with its author that this is right for a function with fields and a list with fields.
   4. *The three proof files* are repaired with statements that name the wider values. No statement gets weaker without a line in the change note that says what it no longer says.
   5. *drt* draws further and hidden keys for every `unknown` parameter. The comparison of qadi and the four theorems of `getByPath` run with them.
4. Start after the merge of T-P6-450, which changes `packages/tsir/src/value.ts` too.

T-P6-828 stands on the same carrier and comes after this task.

## Handoff
- **Study (obj-O7, sent and agreed on 2027-01-01).** `Unknown.list items further hidden` and `Unknown.record fields hidden` take the place of `arr` and `obj`; `.arr xs` and `.obj fs` stay as names for the value without such keys, also in patterns. Tried in a scratch worktree, not committed.
  - `Value.lean`: three lemmas change (`isArray_eq_true`, `typeTag_eq_object`, `hasOwn_obj`). The generated corpus builds unchanged.
  - Proofs: `JsonPredicates`, `JsonDepthGuard` and `IterativeJsonDepthGuard` must be repaired (cases over the value, and "if and only if" theorems). `JsonGetByPath` builds unchanged, and its four theorems are true as they stand.
  - drt: two new wire forms, written only when there is such a key, so the recordings stay.
  - Time of Lean: `Value` 2.9 to 3.1 s, `Oracle` 1.4 to 2.6 s of processor time; four other files the same within 0.1 s.
  - An entry stays for a typed list or dictionary, and for an `unknown` that `Array.isArray` narrowed and that is asked as a typed list afterwards.
