/-!
# JsonGetByPath — INV-PILOT-013 continued (CCR-EL-065, SUB-R-167..171)

`getByPathAt`/`getByPath` — a curated recursive reformulation of real
qadi's `getByPath` (Matcher.ts), the `predicate-tree.ts`/`evalTreeDirect`
and `exceedsJsonDepthRec` pattern once more: real qadi's own version walks
with a mutable `let current`/`let start` inside a `for(;;)` loop over
`path`'s own dot-separated substrings, the same unbuilt mutable-loop
capability `exceedsJsonDepth` needed (CCR-EL-064). The curated version
instead pre-splits `path` (`String.split`, already supported) and recurses
over an explicit bounded index `i` rather than shrinking anything
structurally — `getByPath` IS genuinely exported in real qadi, unlike
`isPlainObject`/`isObject`/`lengthOf`/`containsValue`, so
tests/differential/json-get-by-path.differential.test.ts is a true
differential test, not a standalone behavioral one.
-/

open EL.JsonGetByPath

/-- The base case, general over ANY current value once the index has
reached the end of the path: the walk has arrived, and the CURRENT value
(whatever it turned out to be) is the answer. -/
theorem getByPathAt_base (current : Json) (parts : List String) (i : Nat) (h : i ≥ parts.length) :
    getByPathAt current parts i = some current := by
  unfold getByPathAt
  simp [h]

theorem getByPath_empty (input : Json) : getByPath input "" = some input := by
  unfold getByPath; simp

/-- A scalar leaf (`null`) has no children to navigate into — any
NONEMPTY remaining path fails, for any `parts`/`i`. -/
theorem getByPathAt_null (parts : List String) (i : Nat) (h : i < parts.length) :
    getByPathAt .null parts i = none := by
  unfold getByPathAt
  simp
  omega

/-- An `arr` has no NAMED children either (`getByPath` never indexes by
position) — same denial as the scalar case, general over any elements. -/
theorem getByPathAt_arr (xs : List Json) (parts : List String) (i : Nat) (h : i < parts.length) :
    getByPathAt (.arr xs) parts i = none := by
  unfold getByPathAt
  simp
  omega

/-- An `obj` whose fields don't carry the CURRENT path segment's key
denies — general over any fields/parts/i satisfying the miss. -/
theorem getByPathAt_obj_miss (fields : List (String × Json)) (parts : List String) (i : Nat)
    (h : i < parts.length) (hmiss : fields.lookup (parts.getD i "") = none) :
    getByPathAt (.obj fields) parts i = none := by
  unfold getByPathAt
  have hnot : ¬ (i ≥ parts.length) := by omega
  simp only [hnot, ite_false, hmiss, Option.isSome_none]
  rfl

/-- The positive case: a one-level path that DOES resolve returns the
looked-up value — general over any `fields`/`part`/`v` satisfying the hit
(not just a concrete witness). -/
theorem getByPathAt_obj_found_one_level (fields : List (String × Json)) (part : String) (v : Json)
    (hfound : fields.lookup part = some v) :
    getByPathAt (.obj fields) [part] 0 = some v := by
  unfold getByPathAt
  simp [hfound]
  constructor
  · rfl
  · exact getByPathAt_base v [part] 1 (by simp)

#print axioms getByPathAt_base
#print axioms getByPath_empty
#print axioms getByPathAt_null
#print axioms getByPathAt_arr
#print axioms getByPathAt_obj_miss
#print axioms getByPathAt_obj_found_one_level
