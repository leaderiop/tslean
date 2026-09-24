/-!
# RolePermissions — proof obligations for INV-QD (role-permissions tranche, CCR-EL-055)

Hand-authored proofs over the GENERATED model in `EL.RolePermissions`
(fixtures/apps/role-permissions.ts — qadi's Role.ts `flattenPermissions`/
`roleNames`, dropped of their `Set`-based identity dedup: real qadi's
result is a `Set` because a duplicate key from a diamond is harmless, not
because its absence is required, so this corpus proves list-membership
properties rather than exact-Set equality). Checked unit = concatenation
(Generated ++ this file).

This is the unbounded-fan-out sibling of CCR-EL-041's fixed-arity
recursion: `RNode.inherits : List RNode` lets a node have any number of
parents, recursed into through `.map(...).flatten`, not a fixed 1-2
Option-wrapped field. Termination is machine-checked the same way — proved
feasible by hand-spiking a standalone Lean file before writing any
extractor/emitter code, per this project's standing discipline.
-/

open EL.RolePermissions

/-- A leaf role (no parents) grants exactly its own permissions — nothing
more, nothing less.

`flattenPermissions`/`roleNames` are well-founded (not structural)
recursive defs, so their auto-generated `.eq_1` equation lemma does not
simplify safely under plain `simp` — Lean warns it as a possibly-looping
rewrite and hits `maxRecDepth`. `unfold` performs the single controlled
rewrite step every proof here needs instead. -/
theorem flatten_leaf (name : String) (perms : List String) :
    flattenPermissions (RNode.mk name perms []) = perms := by
  unfold flattenPermissions
  simp

/-- A leaf role's name set is exactly itself. -/
theorem names_leaf (name : String) (perms : List String) :
    roleNames (RNode.mk name perms []) = [name] := by
  unfold roleNames
  simp

/-- A role always grants every permission it owns directly — inheritance
can only add, never hide, an own grant. -/
theorem flatten_own_subset (self : RNode) (p : String) (h : p ∈ self.perms) :
    p ∈ flattenPermissions self := by
  cases self with
  | mk name perms inherits =>
    unfold flattenPermissions
    simp
    exact Or.inl h

/-- A role always names itself. -/
theorem names_self_mem (self : RNode) : self.name ∈ roleNames self := by
  cases self with
  | mk name perms inherits =>
    unfold roleNames
    simp

/-- Every permission a DIRECT parent grants (transitively, through that
parent's own `flattenPermissions`) is granted by the child too — this is
the actual inheritance promise Role.ts exists to keep, over an arbitrary
number of parents, not just a fixed one or two. -/
theorem flatten_inherits_parent (self : RNode) (parent : RNode)
    (hp : parent ∈ self.inherits) (perm : String) (hperm : perm ∈ flattenPermissions parent) :
    perm ∈ flattenPermissions self := by
  cases self with
  | mk name perms inherits =>
    unfold flattenPermissions
    simp only [List.mem_append, List.mem_flatten, List.mem_map]
    exact Or.inr ⟨flattenPermissions parent, ⟨parent, hp, rfl⟩, hperm⟩

/-- Every DIRECT parent's own name is among the child's `roleNames` — the
transitive-closure promise for names, symmetric with the permissions one. -/
theorem names_inherits_parent (self : RNode) (parent : RNode)
    (hp : parent ∈ self.inherits) (n : String) (hn : n ∈ roleNames parent) :
    n ∈ roleNames self := by
  cases self with
  | mk name perms inherits =>
    unfold roleNames
    simp only [List.mem_append, List.mem_flatten, List.mem_map]
    exact Or.inl ⟨roleNames parent, ⟨parent, hp, rfl⟩, hn⟩

/-- A concrete three-level witness: `grandparent -> parent -> child`, each
contributing its own permission, all three surviving in the flattened
result and the name closure — the recursion actually computes through two
full levels of unbounded fan-out, not just rewrites symbolically. Three
`unfold`s (one per level) then `simp` normalizes the resulting list
arithmetic — `decide`/`native_decide` were tried first and don't apply
here: well-founded recursion doesn't reduce definitionally, so `decide`
gets stuck at the `Decidable` instance rather than computing an answer. -/
theorem three_level_witness :
    let grandparent := RNode.mk "admin" ["audit"] []
    let parent := RNode.mk "manager" ["approve"] [grandparent]
    let child := RNode.mk "clerk" ["read"] [parent]
    flattenPermissions child = ["read", "approve", "audit"]
      ∧ roleNames child = ["admin", "manager", "clerk"] := by
  refine ⟨?_, ?_⟩
  · unfold flattenPermissions
    unfold flattenPermissions
    unfold flattenPermissions
    simp
  · unfold roleNames
    unfold roleNames
    unfold roleNames
    simp
