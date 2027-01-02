---
id: T-P6-840
title: "`TsLean.Unknown` holds what is there: the further own keys of a list, and which keys of an object are hidden"
phase: P6
lane: front
status: claimed
owner: obj-O7
claimed_at: 2027-01-01T18:30Z
size: L
priority: critical-path
depends_on: [T-P6-839]
human_gate: null
touches:
  - "packages/front/src/ownership/value-kind.ts"
  - "lean/TsLean/Value.lean"
  - "packages/translate/src/convert.ts"
  - "packages/drt/test/**"
  - "packages/front/src/no-prototype.ts"
  - "proof/TsLeanProofs/IterativeJsonDepthGuard.lean"
  - "proof/TsLeanProofs/JsonDepthGuard.lean"
  - "proof/TsLeanProofs/JsonGetByPath.lean"
  - "proof/TsLeanProofs/JsonPredicates.lean"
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
  - "lean/TsLean/Tests/MinusZero.lean"
  - "lean/TsLean/Tests/Unknown.lean"
  - "lean/TsLean/Lib/Json.lean"
  - "lean/TsLeanCorpus/Apps/**"
  - "packages/cli/src/caller-inputs.ts"
  - "scripts/lib/gate-rules.mjs"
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
  - "lean/TsLean/String.lean"
  - "packages/front/src/unknown-holders.ts"
  - "packages/tsir/src/merged-values.ts"
  - "packages/cli/src/lean/repository-built.ts"
  - "packages/cli/test/merged-values.test.ts"
  - "packages/cli/test/assumption-texts.test.ts"
  - "packages/front/test/long-programs.test.ts"
  - "packages/tsir/src/graph.ts"
  - "packages/front/test/fixtures/wider-types.main.json"
  - "packages/front/test/support/wider-types.ts"
  - "packages/front/test/wider-types.test.ts"
  - "packages/front/src/extract.ts"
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

### 2027-01-01T22:55Z · obj-O7 · built, for the review at 3fb4d761d on main a1d938680
Three commits: the change, the generated files, one gate row.

**What is different**
- `TsLean.Unknown.list items further hidden` and `.record fields hidden`. `.arr` and `.obj` are names for the values without such keys.
- A match that becomes an `unknown` and leaves a function so, or is thrown, is refused (`TSL-E214`). The comparison with Node found this: the model's `unknown` now says which keys it has, so `f(xs): unknown => xs` said "none" of a match.
- A typed list or dictionary from outside that is given back as an `unknown` gets `a:own-keys.<name>.<n>`. In our corpus 3 such entries came and 10 of the old ones fell away.
- `c:callers` says two things more: a `constructor` of its own counts as a method of a list, and no list has a key that is a number and no index. `v[-1]` reads the key `"-1"` in Node. Both were found by the comparison, and both were a gap before this task.

**The conditions**
| No. | Where |
|---|---|
| 1 | `listed`, `firstBindings`, `besideItems`, `tidy` in `Value.lean`; rows in `lean/TsLean/Tests/Unknown.lean` |
| 2 | `stops_at_a_dictionary` in `packages/cli/test/own-keys.test.ts`: PROVEN with the mark `stop-unseen` |
| 3 | `NOT_HELD`, `HELD` and `STOPS` in the same file: getter `a:realm.3`, hole `c:callers`, function stops, symbol key right. The author of T-P6-843 says that his words need no change |
| 4 | `JsonGetByPath.lean` and CCR-EL-849, which names the lemmas that say less |
| 5 | `giveUnknownKeys` in `packages/drt/src/own-keys.ts`. Corpus: 1,167 cases with further keys, 1,660 with hidden ones, no difference |

**Green:** Lean build of all targets; drt of the corpus, 44,407 cases, no difference; verify of the corpus; 1,159 tests of front and cli, 3,922 of drt and tsir, 219 of translate, all in files near the change; the three censuses equal to the committed ones; quick checks `documents`, `plan-state`, `test-lists`, `source-rows`, `source-readers`, `outcomes`.

**Red, and known:** `static-steps` by step 86 alone, since 284 of the 717 drt mutants are stale. They run once, after the review. `guards` was red for the gate row, which is the third commit; that file is green now, and `guards` as a whole did not run again.

**Still running at this moment:** qadi's core against Node, the gate-0 sets `t23`, `programs`, `programs2`, `programs3`, and `throw-free`.

**Known to be too many entries:** an `unknown` that is narrowed to a list or dictionary and then given back has the entry, although Node gives the same object.

**Not in this task:** a value without its keys that is handed to a function from outside. That function could ask for them. It is so for a typed list today too.
