/-!
# IterativeRoleNames — INV-PILOT-030 (CCR-EL-083, SUB-R-198/199)

`roleNames`/`roleNamesRec` — real qadi's OWN `roleNames` (`Role.ts`), copied
byte-faithful this time (unlike `RolePermissions.lean`'s CCR-EL-055 curated
reformulation): the iterative, explicit-stack-plus-identity-Set idiom now
extracts DIRECTLY, via a narrow structural recognizer
(`iterativeRoleSetWalk`, `src/extract.ts`) that matches this EXACT shape and
resynthesizes it as the SAME already-proven recursive form
`RolePermissions.lean` proves — never a new `while`/mutable-stack
capability, which stays unbuilt.

`roleNamesRec` is the pure (possibly-duplicate) recursive walk; `roleNames`
wraps it with `dedupStrings` (SUB-R-135) — the exact boundary the real
function's `Set`-typed return draws. `mem_dedupStrings` below lifts every
`roleNamesRec` membership fact up to `roleNames` itself.
-/

open EL.IterativeRoleNames

/-- `dedupStrings` preserves membership — the same lemma `SecurityLabel.lean`
proves against its own generated `dedupStrings`, re-proven here against
THIS fixture's own copy (each generated module is self-contained). -/
theorem mem_dedupStrings (xs : List String) (y : String) : y ∈ dedupStrings xs ↔ y ∈ xs := by
  induction xs with
  | nil => simp [dedupStrings]
  | cons x xs ih =>
    simp only [dedupStrings]
    split
    · rename_i hx
      simp [ih, hx]
      rintro rfl
      exact hx
    · simp [ih]

/-- A leaf role's name set is exactly itself. -/
theorem names_rec_leaf (name : String) (permissions : List Permission) :
    roleNamesRec (Role.mk name permissions []) = [name] := by
  unfold roleNamesRec
  simp

/-- A role always names itself. -/
theorem names_rec_self_mem (self : Role) : self.name ∈ roleNamesRec self := by
  cases self with
  | mk name permissions inherits =>
    unfold roleNamesRec
    simp

/-- Every DIRECT parent's own name is among the child's `roleNamesRec` — the
transitive-closure promise `roleNames` exists to keep, over an arbitrary
number of parents. -/
theorem names_rec_inherits_parent (self : Role) (parent : Role)
    (hp : parent ∈ self.inherits) (n : String) (hn : n ∈ roleNamesRec parent) :
    n ∈ roleNamesRec self := by
  cases self with
  | mk name permissions inherits =>
    unfold roleNamesRec
    simp only [List.mem_append, List.mem_flatten, List.mem_map]
    exact Or.inl ⟨roleNamesRec parent, ⟨parent, hp, rfl⟩, hn⟩

/-- The load-bearing corollary at the exported entry point real qadi calls
directly: a role always names itself, through the `dedupStrings` boundary. -/
theorem names_self_mem (self : Role) : self.name ∈ roleNames self := by
  unfold roleNames
  exact (mem_dedupStrings _ _).mpr (names_rec_self_mem self)

/-- The load-bearing corollary at the exported entry point: every DIRECT
parent's own name survives into the child's `roleNames` too. -/
theorem names_inherits_parent (self : Role) (parent : Role)
    (hp : parent ∈ self.inherits) (n : String) (hn : n ∈ roleNames parent) :
    n ∈ roleNames self := by
  unfold roleNames at hn ⊢
  exact (mem_dedupStrings _ _).mpr (names_rec_inherits_parent self parent hp n ((mem_dedupStrings _ _).mp hn))

/-- A concrete three-level witness: `grandparent -> parent -> child`, each
contributing its own name, all three surviving into the deduped result —
the recursion actually computes through two full levels of unbounded
fan-out, not just rewrites symbolically. -/
theorem three_level_witness :
    let grandparent : Role := Role.mk "admin" [] []
    let parent : Role := Role.mk "manager" [] [grandparent]
    let child : Role := Role.mk "clerk" [] [parent]
    roleNames child = ["admin", "manager", "clerk"] := by
  unfold roleNames roleNamesRec roleNamesRec roleNamesRec
  simp [dedupStrings]

#print axioms mem_dedupStrings
#print axioms names_rec_self_mem
#print axioms names_rec_inherits_parent
#print axioms names_self_mem
#print axioms names_inherits_parent
#print axioms three_level_witness
