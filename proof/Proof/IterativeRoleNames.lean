/-!
# IterativeRoleNames — INV-PILOT-030/031 (CCR-EL-083, extended CCR-EL-084,
CCR-EL-085, SUB-R-198/199/200/201)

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

`flattenPermissions`/`flattenPermissionsRec` (CCR-EL-084) is the FOR-OF/
cross-module-call sibling: `current.permissions`'s own for-of fan-out calls
`permissionKey` (`Permission.ts`) per element — INLINED at the call site
(`permissionKeyInlineOf`, `src/extract.ts`), never a cross-module Lean
reference, since this dialect emits one self-contained module per fixture.

`flattenAll` (CCR-EL-085) is a genuinely DIFFERENT shape from either
above: a PLAIN nested for-of over an ORDINARY array parameter, no `while`,
no stack, no `seen` Set at all — folding each element through
`flattenPermissions`'s OWN already-extracted result
(`plainForOfSetFold`, `src/extract.ts`). No separate `Rec` helper: `roles.map
(fun r => flattenPermissions r)).flatten` needs no termination proof of its
own, since `List.map` over a finite, non-recursive parameter is total by
construction.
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

/-- A leaf role's flattened permission set is exactly its own permissions,
formatted as keys. -/
theorem flatten_rec_leaf (name : String) (permissions : List Permission) :
    flattenPermissionsRec (Role.mk name permissions []) =
      permissions.map (fun p => toString p.resource ++ ":" ++ toString p.action) := by
  unfold flattenPermissionsRec
  simp

/-- A role always grants every permission it owns directly — inheritance
can only add, never hide, an own grant. -/
theorem flatten_rec_own_mem (self : Role) (p : Permission) (h : p ∈ self.permissions) :
    (toString p.resource ++ ":" ++ toString p.action) ∈ flattenPermissionsRec self := by
  cases self with
  | mk name permissions inherits =>
    unfold flattenPermissionsRec
    simp only [List.mem_append, List.mem_map]
    exact Or.inl ⟨p, h, rfl⟩

/-- Every permission key a DIRECT parent grants (transitively) is granted
by the child too — the actual inheritance promise `Role.ts` exists to
keep, over an arbitrary number of parents. -/
theorem flatten_rec_inherits_parent (self : Role) (parent : Role)
    (hp : parent ∈ self.inherits) (key : String) (hkey : key ∈ flattenPermissionsRec parent) :
    key ∈ flattenPermissionsRec self := by
  cases self with
  | mk name permissions inherits =>
    unfold flattenPermissionsRec
    simp only [List.mem_append, List.mem_flatten, List.mem_map]
    exact Or.inr ⟨flattenPermissionsRec parent, ⟨parent, hp, rfl⟩, hkey⟩

/-- The load-bearing corollary at the exported entry point: a role always
grants every permission it owns directly, through the `dedupStrings`
boundary. -/
theorem flatten_own_mem (self : Role) (p : Permission) (h : p ∈ self.permissions) :
    (toString p.resource ++ ":" ++ toString p.action) ∈ flattenPermissions self := by
  unfold flattenPermissions
  exact (mem_dedupStrings _ _).mpr (flatten_rec_own_mem self p h)

/-- The load-bearing corollary at the exported entry point: every DIRECT
parent's own granted permissions survive into the child's
`flattenPermissions` too. -/
theorem flatten_inherits_parent (self : Role) (parent : Role)
    (hp : parent ∈ self.inherits) (key : String) (hkey : key ∈ flattenPermissions parent) :
    key ∈ flattenPermissions self := by
  unfold flattenPermissions at hkey ⊢
  exact (mem_dedupStrings _ _).mpr (flatten_rec_inherits_parent self parent hp key ((mem_dedupStrings _ _).mp hkey))

/-- A concrete two-level witness: `parent -> child`, each contributing its
own permission, both surviving into the deduped result. -/
theorem flatten_two_level_witness :
    let parent : Role := Role.mk "manager" [Permission.mk "doc" "approve"] []
    let child : Role := Role.mk "clerk" [Permission.mk "doc" "read"] [parent]
    flattenPermissions child = ["doc:read", "doc:approve"] := by
  unfold flattenPermissions flattenPermissionsRec flattenPermissionsRec
  decide

/-- `flattenAll` on no roles at all grants nothing. -/
theorem flattenAll_nil : flattenAll [] = [] := by
  unfold flattenAll
  simp [dedupStrings]

/-- The load-bearing promise at `flattenAll`'s own exported entry point:
every permission key ANY one of the given roles grants (transitively,
through `flattenPermissions`) survives into the union over the whole
list — over an arbitrary list of roles, not just the two-role witness
below. -/
theorem flattenAll_mem_of_role (roles : List Role) (r : Role) (hr : r ∈ roles)
    (key : String) (hkey : key ∈ flattenPermissions r) : key ∈ flattenAll roles := by
  unfold flattenAll
  apply (mem_dedupStrings _ _).mpr
  simp only [List.mem_flatten, List.mem_map]
  exact ⟨flattenPermissions r, ⟨r, hr, rfl⟩, hkey⟩

/-- A concrete two-role witness: two SIBLING roles (neither inheriting from
the other), each granting a distinct permission, both surviving into
`flattenAll`'s own union — the actual "any of the given roles" promise
`flattenAll`'s own doc comment makes, computed through two full calls to
`flattenPermissions`, not just rewritten symbolically. -/
theorem flattenAll_two_role_witness :
    let a : Role := Role.mk "a" [Permission.mk "doc" "read"] []
    let b : Role := Role.mk "b" [Permission.mk "doc" "write"] []
    flattenAll [a, b] = ["doc:read", "doc:write"] := by
  unfold flattenAll flattenPermissions flattenPermissionsRec flattenPermissionsRec
  decide

#print axioms mem_dedupStrings
#print axioms names_rec_self_mem
#print axioms names_rec_inherits_parent
#print axioms names_self_mem
#print axioms names_inherits_parent
#print axioms three_level_witness
#print axioms flatten_rec_own_mem
#print axioms flatten_rec_inherits_parent
#print axioms flatten_own_mem
#print axioms flatten_inherits_parent
#print axioms flatten_two_level_witness
#print axioms flattenAll_nil
#print axioms flattenAll_mem_of_role
#print axioms flattenAll_two_role_witness
