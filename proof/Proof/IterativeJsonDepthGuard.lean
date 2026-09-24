/-!
# IterativeJsonDepthGuard — INV-PILOT-029 (CCR-EL-082, SUB-R-193)

`exceedsJsonDepth`/`exceedsJsonDepthRec`/`isPlainObject` — real qadi's OWN
`exceedsJsonDepth` (`DecodeDepthGuard.ts`), copied byte-faithful this time
(unlike `JsonDepthGuard.lean`'s CCR-EL-064 curated reformulation): the
iterative, explicit array-backed-stack idiom now extracts DIRECTLY, via a
narrow structural recognizer (`iterativeJsonDepthWalk`, `src/extract.ts`)
that matches this EXACT shape and resynthesizes it as the SAME already-
proven recursive form `JsonDepthGuard.lean` proves — never a new
`while`/mutable-stack capability, which stays unbuilt (a genuinely harder,
still-open problem: an arbitrary imperative walk needs its own termination-
proof strategy this dialect doesn't have).

The theorem spine below is the exact analogue of `JsonDepthGuard.lean`'s
own — same shape, same monotonicity property, this time over the byte-
faithful extraction rather than a curated stand-in.
-/

open EL.IterativeJsonDepthGuard

theorem isPlainObject_arr (xs : List Json) : isPlainObject (.arr xs) = false := rfl

theorem isPlainObject_obj (fields : List (String × Json)) : isPlainObject (.obj fields) = true := rfl

theorem exceedsJsonDepthRec_leaf_null (maxDepth depth : Nat) :
    exceedsJsonDepthRec .null maxDepth depth = decide (depth > maxDepth) := by
  unfold exceedsJsonDepthRec; simp

theorem exceedsJsonDepth_arr_empty (maxDepth : Nat) : exceedsJsonDepth (.arr []) maxDepth = false := by
  unfold exceedsJsonDepth exceedsJsonDepthRec; simp

theorem exceedsJsonDepth_obj_empty (maxDepth : Nat) : exceedsJsonDepth (.obj []) maxDepth = false := by
  unfold exceedsJsonDepth exceedsJsonDepthRec; simp

/-- The general correctness spine, mirroring `JsonDepthGuard.lean`'s own:
for ANY `Json` value, at ANY depth, raising the caller's `maxDepth` budget
never turns an already-exceeding payload into one that doesn't. -/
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

/-- The load-bearing corollary at the exported entry point real qadi calls
directly: relaxing the depth budget never turns a payload that already
exceeded a smaller budget into one that doesn't. -/
theorem exceedsJsonDepth_mono (maxDepth1 maxDepth2 : Nat) (root : Json) (hle : maxDepth1 ≤ maxDepth2)
    (h : exceedsJsonDepth root maxDepth2 = true) : exceedsJsonDepth root maxDepth1 = true :=
  exceedsJsonDepthRec_mono maxDepth1 root 0 maxDepth2 hle h

#print axioms isPlainObject_obj
#print axioms exceedsJsonDepthRec_leaf_null
#print axioms exceedsJsonDepth_arr_empty
#print axioms exceedsJsonDepthRec_mono
#print axioms exceedsJsonDepth_mono
