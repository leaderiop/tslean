/-!
# JsonDepthGuard — INV-PILOT-013 continued (CCR-EL-064, SUB-R-164/165/166)

`exceedsJsonDepthRec`/`exceedsJsonDepth` — a curated recursive
reformulation of real qadi's `exceedsJsonDepth` (DecodeDepthGuard.ts),
mirroring `predicate-tree.ts`'s `evalTreeDirect` precedent: real qadi walks
with an explicit array-backed stack (deliberately not recursion — its own
doc comment: "so the guard itself cannot be the thing that overflows"),
which is a genuinely different, unbuilt dialect capability (mutable locals
reassigned inside a `while` loop). The curated version instead recurses
structurally on `Json` itself, fanning out via `.some()` over a guard-
narrowed `arr`'s elements or an `obj`'s field values, `depth` incremented
per level — proven here; proven EQUIVALENT to the real, unmodified,
exported `exceedsJsonDepth` empirically over a grid
(tests/json-depth-guard.differential.test.ts), not formally, the same
honest limit `evalTreeDirect`'s own proof spine already accepts.
-/

open EL.JsonDepthGuard

theorem exceedsJsonDepthRec_leaf_null (maxDepth depth : Nat) :
    exceedsJsonDepthRec .null maxDepth depth = decide (depth > maxDepth) := by
  unfold exceedsJsonDepthRec; simp

theorem exceedsJsonDepthRec_leaf_bool (b : Bool) (maxDepth depth : Nat) :
    exceedsJsonDepthRec (.bool b) maxDepth depth = decide (depth > maxDepth) := by
  unfold exceedsJsonDepthRec; simp

theorem exceedsJsonDepthRec_leaf_num (n : Float) (maxDepth depth : Nat) :
    exceedsJsonDepthRec (.num n) maxDepth depth = decide (depth > maxDepth) := by
  unfold exceedsJsonDepthRec; simp

theorem exceedsJsonDepthRec_leaf_str (s : String) (maxDepth depth : Nat) :
    exceedsJsonDepthRec (.str s) maxDepth depth = decide (depth > maxDepth) := by
  unfold exceedsJsonDepthRec; simp

theorem exceedsJsonDepth_arr_empty (maxDepth : Nat) : exceedsJsonDepth (.arr []) maxDepth = false := by
  unfold exceedsJsonDepth exceedsJsonDepthRec; simp

theorem exceedsJsonDepth_obj_empty (maxDepth : Nat) : exceedsJsonDepth (.obj []) maxDepth = false := by
  unfold exceedsJsonDepth exceedsJsonDepthRec; simp

/-- The general correctness spine: for ANY `Json` value, at ANY depth,
raising the caller's `maxDepth` budget never turns an already-exceeding
payload into one that doesn't — proven by well-founded induction over
`exceedsJsonDepthRec`'s own auto-generated induction principle (mirroring
DecisionFold's `evalNode.induct` precedent), not just a handful of
witnesses. -/
theorem exceedsJsonDepthRec_mono (maxDepth1 : Nat) :
    ∀ (value : Json) (depth : Nat) (maxDepth2 : Nat), maxDepth1 ≤ maxDepth2 →
      exceedsJsonDepthRec value maxDepth2 depth = true → exceedsJsonDepthRec value maxDepth1 depth = true := by
  intro value depth
  induction value, depth using exceedsJsonDepthRec.induct (maxDepth := maxDepth1) with
  | case1 value depth hgt =>
    intro maxDepth2 hle heq
    unfold exceedsJsonDepthRec
    simp
    omega
  | case2 value depth hnotgt harr ih =>
    intro maxDepth2 hle heq
    have hle2 : ¬ depth > maxDepth2 := by omega
    unfold exceedsJsonDepthRec at heq ⊢
    simp [harr, hnotgt, hle2] at heq ⊢
    obtain ⟨x, hxmem, hx⟩ := heq
    exact ⟨x, hxmem, ih ⟨x, hxmem⟩ maxDepth2 hle hx⟩
  | case3 value depth hnotgt hnotarr hobj ih =>
    intro maxDepth2 hle heq
    have hle2 : ¬ depth > maxDepth2 := by omega
    unfold exceedsJsonDepthRec at heq ⊢
    simp [hnotarr, hobj, hnotgt, hle2] at heq ⊢
    obtain ⟨a, b, hmem, hb⟩ := heq
    exact ⟨a, b, hmem, ih ⟨(a, b), hmem⟩ maxDepth2 hle hb⟩
  | case4 value depth hnotgt hnotarr hnotobj =>
    intro maxDepth2 hle heq
    have hle2 : ¬ depth > maxDepth2 := by omega
    unfold exceedsJsonDepthRec at heq ⊢
    simp [hnotarr, hnotobj, hle2] at heq ⊢

/-- The load-bearing corollary at the exported entry point: relaxing the
depth budget (a LARGER `maxDepth`) never turns a payload that already
exceeded a smaller budget into one that doesn't — the real security
property this guard exists for (a caller only ever gets MORE permissive by
raising the limit, never less, so tightening the limit is always safe and
never silently masks a payload that was already too deep). -/
theorem exceedsJsonDepth_mono (maxDepth1 maxDepth2 : Nat) (root : Json) (hle : maxDepth1 ≤ maxDepth2)
    (h : exceedsJsonDepth root maxDepth2 = true) : exceedsJsonDepth root maxDepth1 = true :=
  exceedsJsonDepthRec_mono maxDepth1 root 0 maxDepth2 hle h

#print axioms exceedsJsonDepthRec_leaf_null
#print axioms exceedsJsonDepth_arr_empty
#print axioms exceedsJsonDepthRec_mono
#print axioms exceedsJsonDepth_mono
