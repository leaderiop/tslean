---
id: T-P6-593
title: "The screen of `verify` leaves out that the model may have stopped where Node goes on"
phase: P6
lane: process
status: done
owner: obj-O9
claimed_at: 2026-12-29T01:14Z
size: S
priority: critical-path
depends_on: []
human_gate: null
ccr: CCR-EL-593
touches:
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/claims.ts"
  - "packages/cli/src/theorem-words.ts"
  - "packages/cli/src/commands/report.ts"
  - "packages/cli/src/lean/introspect.ts"
  - "packages/cli/src/lean/answers.ts"
  - "packages/cli/src/lean/judge.ts"
  - "packages/cli/test/**"
  - "docs/getting-started.md"
  - "docs/cli.md"
  - "spec/components/013-tsl-report.md"
  - "spec/changes/CCR-EL-593.md"
  - "scripts/check-lean-seam.mjs"
  - "vitest.config.ts"
  - ".reports/tsl/verify/report.json"
  - "packages/cli/src/caller-inputs.ts"
  - "packages/translate/test/recorded/*.json.gz"
  - "packages/translate/test/recorded/requests/cli/function-input-register.json"
  - "scripts/lib/gate-rules.mjs"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-593 — Every boundary of a theorem is on the screen

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O7 on the coordinator's order (objective O9), for a506a7f575ffdb1ad.

## Goal
Whoever reads only the screen does not take a theorem about the model for one about Node.

## Why
The program and the theorem `caught_never_one` of T-P6-592, or the same with `xs[0]!` in place of the predicate: Node answers 1, and the theorem `… ≠ some (.ok 1)` is PROVEN, because the model stops where Node throws, and Node goes on in the `catch`. The report file has `boundaries: ["model-fault", "not-compared"]` for it. The line on the screen has neither:

```
MyProofs.caught_never_one: PROVEN · rests on a:nonNull.1 a:realm.1 … c:callers · every caller of bang, caught passes values of the declared types
```

## Instructions
1. Each entry of `boundaries` is said on the line of its theorem, in plain words and not by its name alone. One table holds the words, so a new boundary without words is an error.
2. Words for `model-fault`: "in this theorem the model may have stopped where Node throws and goes on".
3. In gate mode as well, where the table is left out: the theorems with `model-fault` are counted in one line, and those of instruction 4 are named.
4. Which theorems can say something false of Node for that reason can be told from the form of the statement, if only the harmless forms are recognised and every other one gets the note. "The call answered", `run (f …) = some (.ok …)` or `= some (.error (.thrown …))`, is harmless where the theorem claims it, because the model did not stop there. Where the theorem assumes it, it gets the note: `run (caught []) = some (.ok 1) → 1 = 2` is proven because the model stopped. For `≠` it is the other way round. The sides change behind `→`, `¬` and `≠`; `∧`, `∨` and `∃` need all their parts harmless, `↔` both parts in both directions. A definition is looked through. An equation of two calls, and one that says itself that the model stopped, get the note. (Corrected by obj-O9 with the author's agreement: the first text called such an assumption harmless.)
5. Only a theorem that reaches a function with a place where the model may stop gets the note, whatever its form: the others stay clean, or people learn to skip the line. `model-fault` stands in the report file exactly for those today.
6. The form is read from the elaborated statement in the environment, not from its text. Where a statement cannot be read to its end, it is noted.

## Acceptance criteria
- [x] Both programs are rows of a test that reads the screen: the note is on the line of the theorem.
- [x] Every boundary in the report file is on the screen; a boundary taken out of the line makes a test red.
- [x] For each form of instruction 4 a theorem that is PROVEN, with and without the note, among them one behind a definition.
- [x] A theorem `≠` about a function that cannot stop has no note.
- [x] How many theorems of the corpus get the note, by name, in the handoff. Counted: of 956 theorems 427 reach no place that can stop; of the other 529, 302 are harmless and 227 get the note. (The first rough count, over the printed text, was 357 and 172.)
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
(append-only)

### 2026-12-29T05:04Z · obj-O9 · in-progress → review
- Did: `packages/cli/src/theorem-words.ts` holds the words of every boundary and kind of assumption, typed by the kinds of the report; the row of a theorem says them, and in gate mode each boundary has a line. The new boundary `stop-unseen` ("MAY BE FALSE IN NODE") is decided by `packages/cli/src/lean/answers.ts` on the elaborated statement; the gate mode names its theorems.
- Departs from the first text of instruction 4, which called an assumption "the call answered" harmless: `run (caught []) = some (.ok 1) → 1 = 2` is proven only because the model stopped. The author agreed; the instruction is corrected above.
- Found by a16a6959638695214 before the review: `run (g y) *> some …` of `Option` leaves the stop aside and had no note. A stop in a state, or as a value inside another result, is the same; all have rows.
- Count: of 956 theorems 427 reach no place that can stop; of the other 529, 302 are clean and 227 have the note: 101 say that two calls are equal (or another equation), 84 assume that a call answered, 27 say themselves that the model stops, 12 are a ≠ or ¬, 2 an ↔, 1 an ∨. The 84 are counted by a run with that rule off, the rest by the text of the statement. By name, below `TsLeanProofs`:
  - ChainSafety (14): chain_eq_defers chain_eq_grants chain_gte_defers_of_le_false chain_gte_grants chain_gte_unsatisfied_defers chain_lt_grants chain_lt_unsatisfied_defers chain_neq_defers chain_neq_grants chain_two_agrees_nested_or chain_two_denies chain_two_short_circuit chain_unknown_op_defers eq_nan_defers
  - ClassServicePort (1): lookupName_matches_directory
  - DecisionFold (24): FaultFree.ok allOf_commutes_fails_without_ok_premise allOf_decides_conjunction allOf_denies_on_child_deny allOf_short_circuit anyOf_decides_disjunction anyOf_grants_on_child_grant anyOf_short_circuit evalNode_allOf evalNode_allOf_absent_right_denies evalNode_allOf_absent_right_never_grants evalNode_allOf_commutes evalNode_allOf_idempotent evalNode_anyOf evalNode_anyOf_absent_left_defers evalNode_anyOf_commutes evalNode_levelGte_some evalNode_level_monotone evalNode_outcome evalNode_permission_monotone evalNode_role_monotone evalNode_run_ne_none level_leaf_frac_bound_faults permission_monotone_fails_without_fault_freedom
  - FieldPathProject (3): groupByHead_drops_empty groupByHead_eq_app projectRec_of_grantsWhole
  - FieldPathShape (10): compareFieldPaths_of_shapes compareFieldPaths_symm compareShapes_frac_reach_refl compareShapes_nan_symm_fails compareShapes_symm compareShapes_unfold isStrictPrefix_not_both samePath_symm shapeOf_of_split shapeOf_reach
  - GroupByHead (1): groupByHead_drops_empty
  - IterativeJsonDepthGuard (8): exceedsJsonDepth_arr_empty exceedsJsonDepth_mono exceedsJsonDepth_null exceedsJsonDepth_obj_empty exceedsJsonDepth_other_fails exceedsJsonDepth_terminates exceeds_root unfold_eq
  - IterativeRoleNames (8): flatOf_mem flattenAll_fold_mem flattenAll_mem_of_role flattenPermissions_eq flatten_inherits_parent flatten_rec_inherits_parent names_inherits_parent names_rec_inherits_parent
  - JsonDepthGuard (17): exceedsJsonDepthRec_leaf_bool exceedsJsonDepthRec_leaf_null exceedsJsonDepthRec_leaf_num exceedsJsonDepthRec_leaf_str exceedsJsonDepthRec_leaf_undef exceedsJsonDepthRec_mono exceedsJsonDepth_arr_empty exceedsJsonDepth_eq exceedsJsonDepth_mono exceedsJsonDepth_obj_empty exceedsJsonDepth_other_fails rec_arr rec_leaf rec_mono_core rec_obj rec_other_object rec_posInf_never_true
  - JsonGetByPath (12): getByPathAt_arr getByPathAt_base getByPathAt_nan_index_fails getByPathAt_not_plain getByPathAt_null getByPathAt_obj_hit getByPathAt_obj_miss getByPathAt_obj_step getByPathAt_of_ge getByPath_other_object_fails getByPath_split getByPath_undefined_value_is_miss
  - JsonPredicates (4): containsValue_arr containsValue_obj_identity_fails containsValue_str_iff containsValue_str_str
  - LabelLattice (7): covers_of_labelDominates dom_false_iff dom_iff frac_level_faults label_dominates_transitive mutual_dominance_forces_equal_level mutual_dominance_forces_mutual_covers
  - LedgerAccounting (8): applyCredit_absent applyCredit_present count_map_credit credit_count_absent credit_count_present credit_total transfer_conserves_general transfer_duplicate_names_break_conservation
  - MatcherEval (10): eval_every eval_every_unfolds eval_gte eval_gte_frac_faults eval_gte_singleton eval_some eval_some_unfolds evaluateMExpr_outcome every_gte_same_as_gte some_gte_flattens
  - MatcherRefs (3): references_triple_wrap_defers references_wrap references_wrap_defers
  - MatcherUnion (6): matcherDepth_everyMatch matcherDepth_everyMatch_rec matcherDepth_fieldMatch matcherDepth_fieldMatch_rec matcherDepth_someMatch matcherDepth_someMatch_rec
  - NumberGuardErasure (4): isBoundedValue_frac_faults isBoundedValue_of_finite isInvalidPermits_is_negation isValidPermits_frac
  - PaymentIdempotency (3): no_additional_charge_on_stored no_additional_charge_on_stored_key processPayment_stored
  - PaymentPort (3): checkout_charge_bounds checkout_decline_propagates checkout_receipt_backed
  - PolicyFieldOptions (1): hasRole_empty_restriction_ne_omitted
  - PolicyHistoryOptions (1): hasActed_scope_iff
  - PredicateAgreement (19): all2_agrees all2_agrees_bind all2_explains_every_node any2_agrees any2_agrees_bind any2_explains_every_node compile_leaf_agrees compile_leaf_agrees_bind explainAll2_fragments_nonempty explainAny2_fragments_nonempty explainCompare_eq explainCompare_frac_faults explainCompare_frag_nonempty explainCompare_unsafe_faults explainNegate_fragments_nonempty explanations_nonempty negate_agrees negate_agrees_bind negate_explains_every_node
  - PredicateTree (31): evalDirect_and_general evalDirect_negate_general evalDirect_negate_true_iff evalDirect_or_fault_witness evalDirect_or_general evalDirect_or_true_iff evalTreeDirect_and evalTreeDirect_compare_eq evalTreeDirect_compare_gte evalTreeDirect_compare_neq evalTreeDirect_compare_other evalTreeDirect_negate evalTreeDirect_or evalTreeDirect_outcome evalTree_and evalTree_compare_eq evalTree_compare_gte evalTree_compare_neq evalTree_compare_other evalTree_imp_direct evalTree_negate evalTree_or evalTree_outcome eval_and_general eval_negate_general eval_negate_true_iff eval_or_eager_fault_witness eval_or_general eval_or_true_iff faultyDirect_faults faulty_faults
  - SchemaStructWidening (2): describeSignature_eq describeSignature_frac_faults
  - SecurityLabel (2): join_frac_level_fails subset_of_covers
  - ServicePort (1): activate_returns_requested_user
  - SignatureHistory (1): signatureCount_matches_signaturesFor
  - SimplifyPolicy (13): mapM_simplify_fixed simplify_allOf_eq simplify_allOf_of simplify_anyOf_eq simplify_anyOf_of simplify_labeled_eq simplify_labeled_of simplify_not_eq simplify_not_of simplify_obliged_eq simplify_obliged_of simplify_rules_eq simplify_rules_preserves
  - TransferSafety (7): reject_insufficient_funds_on_empty_ledger reject_invalid_amount_leaves_accounts runTransfers_conserves_total transfer_conserves_two_account transfer_two_exact transfer_two_rejected transfer_two_success
  - VisibleFields (2): unionFields_comm unionFields_comm_witness
  - VoidAndReturnRecord (1): fieldsKey_empty_ne_none
- Acceptance: `npx vitest run packages/cli/test/theorem-notes-on-screen.test.ts` → exit 0. The 30 test files that read a report or Lean's answer → 1594 of 1595; the red one expected no note on `pwrap n = pwrap n`, two equal calls, and now names it. After that commit: it, verify, report, theorem-notes, spread-calls → exit 0, 273. Types 0; source-readers, source-rows, static-steps, guards, gate-readers, vitest-projects, touches-diff, affected-tests --run → exit 0. `pnpm check` not run (§9.2).
- Tree: 5aeea6525bec700d30ba7a8bf13d97c83c5bd694; base 9e4e4a4217292c0cddce71a719677b7a647abc9d
- Baseline-only: no
- Probes: 45 mutants by hand of the Lean rule, all killed; those that lived on the way gave rows, or showed code that was not needed and is gone.
- Regenerated artifacts: changed: the corpus report and its digest (the boundary `stop-unseen` and the words; no status changed), 12 recorded Lean scenarios.
- Flakes: none
- Evidence: branch `tsl/T-P6-593`, 005a3c464
- Deviations: 1. a theorem that only looks at a field of a record with functions gets the note though it is harmless; the corpus has none that lacks another reason that I know of, and the note is on the safe side.
- Open: a branch that adds a kind of boundary or assumption (T-P6-553, T-P6-592, `proof-build` in O1) has to give it words, or the types are red.
- Next: the reviewer a16a6959638695214.

### 2026-12-29T05:53Z · obj-O1-rev-262 · review → done
- **Approved** on `tsl/T-P6-593-reviewed`: 9c6c6d12f, rebased by the author onto 976ffae07 (gate B, then T-P6-598). The rule and its test are the same bytes as at 005a3c464, which I had approved. All changes of source, docs and spec read.
- **My finding before that**: `run (g y) *> …` of `Option` left a stop aside without a note. Closed, with a state and an outcome kept as a value too.
- **Ten theorems of mine that hide a stop**, all noted, on 005a3c464: in a structure, a pair, a list, a subtype and a list of functions given to a block; behind a type variable; behind a definition of the type; the first part of a pair; the length of a list; a thrown outcome that is caught.
- **Six mistakes of mine** in the rule, on 005a3c464. Five are red: every monad accepted; the type of the value not compared; an outcome as a value accepted; functions as values counted; records of the program counted. The sixth lives: `!given` left out of `runs`. By reading it can only give more notes; the author found no statement where it matters and keeps it.
- **The corpus**: the committed report has 956 theorems and 227 notes, the names of the entry above exactly. Against 976ffae07 nothing in it differs but the new boundary.
- **The words for `proof-build`**, new with the rebase, are right.
- **Run on 9c6c6d12f, Node 26.13.0**: `theorem-notes-on-screen.test.ts` 102, `verify-shipped-build.test.ts` 7, the types.
- **Not checked by me**: the split of the 227 by reason, and the 30 files that read a report; those figures are the author's.

### 2026-12-29T12:48Z · obj-O2 · done, a row for the gate
- **Found by gate E:** `gate-readers` was red. `packages/cli/test/theorem-notes-on-screen.test.ts` of this task reads `.reports/tsl/verify/report.json`, and the gate did not run it for a change of that report. It stands in the row of `DATA_READERS` now (`scripts/lib/gate-rules.mjs`). `scripts/check-gate-readers.mjs` is green for it, and was red before.
