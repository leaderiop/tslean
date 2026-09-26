/-!
# PermissionProvenance — INV-PILOT-035 (CCR-EL-089, SUB-R-206/207)

Hand-authored proofs over the GENERATED model in `EL.PermissionProvenance`
(`fixtures/apps/permission-provenance.ts` — real qadi's own Role.ts
`permissionProvenance`, curated). See the fixture's own doc comment for
the full reformulation argument (structural-vs-identity equality
coinciding for any `resolveRoleGraph`-produced graph). Cheap structural
facts only — full behavioral equivalence, including the deliberately-
adversarial divergence case, is the differential test's job
(`tests/differential/permission-provenance.differential.test.ts`), the
same division of labor `SimplifyPolicy.lean`'s own doc comment states.

Proof recipe note: `visit`/`roleEq` are both well-founded-recursive, which
does NOT reduce via plain `rfl`/`decide` (confirmed by hand: both get
stuck at the `WellFounded.fix` unfolding regardless of how small the
concrete input is — the same lesson `RolePermissions.lean`'s own
`three_level_witness` comment already records for `flattenPermissions`).
The working recipe, staged per recursion level (mirroring
`SimplifyPolicy.lean`'s own "prove each sub-term separately" discipline):
`unfold visit`, then `simp only` with each field's own concrete projection
supplied as an explicit `have` (never re-deriving `grandparent`/`parentA`/
etc. as LITERALS inside the same `simp` call as a `roleEq`-comparison
fact — the two rewrite in incompatible directions and the comparison fact
silently goes unused), closing string-literal concatenation with a
trailing `rfl`, and composing multi-level goals by `rw`/`simp`-ing in the
next level's own already-proven fact.
-/

open EL.PermissionProvenance

/-- A leaf role (no permissions, no parents) produces no grants. -/
theorem visit_leaf_smoke :
    visit { name := "leaf", permissions := [], inherits := [] } [] [] =
      { seen := [{ name := "leaf", permissions := [], inherits := [] }], grants := [] } := by
  unfold visit
  rfl

/-- A role with exactly one permission and no parents produces exactly one
grant, attributed to itself, at the path `[role.name]`. -/
theorem visit_own_permission_smoke :
    (visit { name := "r", permissions := [{ resource := "doc", action := "read" }], inherits := [] } [] []).grants =
      [{ permission := "doc:read", grantedBy := "r", path := ["r"] }] := by
  unfold visit
  rfl

/-- The load-bearing dedup guard itself: a role already in `seen`
contributes no new grants. This proves Lean's own STRUCTURAL equality
guards correctly — the separate claim that structural equality coincides
with real qadi's reference-identity `Set.has` for any `resolveRoleGraph`-
produced graph is a DOMAIN claim about the LEAN TRANSLATION specifically
(see the fixture's own doc comment), not something this file proves. It
is also not something the differential test can check empirically: that
test runs the curated TypeScript source directly as JavaScript, where
`===` is ALREADY reference equality, byte-identical to real qadi's own —
the divergence only exists between Lean's structural `roleEq` and JS
reference identity, a gap no JS-level test can observe (see the
differential test's own closing note). -/
theorem visit_seen_guard (role : Role) (seen : List Role) (path : List String) (h : seen.contains role) :
    visit role seen path = { seen := seen, grants := [] } := by
  unfold visit
  simp [h]

/-- Any two `Role`s with different own `name`s are unequal under `roleEq` —
the base case every concrete "not already seen" fact in this file reduces
to (every role below has a distinct `name`, so this alone is enough; no
case here needs to distinguish two same-named-but-structurally-different
roles). -/
theorem role_beq_false_of_name_ne (a b : Role) (h : a.name ≠ b.name) : (a == b) = false := by
  show roleEq a b = false
  unfold roleEq
  simp [h]

-- The shared-diamond witness: `grandparent` reachable via two DISTINCT
-- parents (`parentA`/`parentB`) that both inherit the literal SAME
-- `grandparent` value — Lean has no reference identity at all, so this is
-- the only way "the same role reached twice" is expressible, exactly the
-- point the fixture's own doc comment makes.
def grandparent : Role := { name := "grand", permissions := [{ resource := "doc", action := "read" }], inherits := [] }
def parentA : Role := { name := "pa", permissions := [], inherits := [grandparent] }
def parentB : Role := { name := "pb", permissions := [], inherits := [grandparent] }
def child : Role := { name := "child", permissions := [], inherits := [parentA, parentB] }

theorem role_beq_refl_grandparent : (grandparent == grandparent) = true := by
  show roleEq grandparent grandparent = true
  unfold roleEq
  simp [grandparent]
  decide

theorem hgp1 : visit grandparent [child, parentA] ["child", "pa"] =
    { seen := [child, parentA, grandparent],
      grants := [{ permission := "doc:read", grantedBy := "grand", path := ["child", "pa", "grand"] }] } := by
  have h1 : (grandparent == child) = false := role_beq_false_of_name_ne grandparent child (by decide)
  have h2 : (grandparent == parentA) = false := role_beq_false_of_name_ne grandparent parentA (by decide)
  have hgi : grandparent.inherits = [] := rfl
  have hgpm : grandparent.permissions = [{ resource := "doc", action := "read" }] := rfl
  have hgn : grandparent.name = "grand" := rfl
  unfold visit
  simp only [List.elem, h1, h2, Bool.false_eq_true, ite_false]
  rw [hgi]
  simp [hgpm, hgn]
  rfl

theorem hpa : visit parentA [child] ["child"] =
    { seen := [child, parentA, grandparent],
      grants := [{ permission := "doc:read", grantedBy := "grand", path := ["child", "pa", "grand"] }] } := by
  have h1 : (parentA == child) = false := role_beq_false_of_name_ne parentA child (by decide)
  have hai : parentA.inherits = [grandparent] := rfl
  have han : parentA.name = "pa" := rfl
  have hap : parentA.permissions = [] := rfl
  unfold visit
  simp only [List.elem, h1, Bool.false_eq_true, ite_false]
  rw [hai]
  simp [hap, han, hgp1]

theorem hgp2 : visit grandparent [child, parentA, grandparent, parentB] ["child", "pb"] =
    { seen := [child, parentA, grandparent, parentB], grants := [] } := by
  have h1 : (grandparent == child) = false := role_beq_false_of_name_ne grandparent child (by decide)
  have h2 : (grandparent == parentA) = false := role_beq_false_of_name_ne grandparent parentA (by decide)
  unfold visit
  simp only [List.elem, h1, h2, role_beq_refl_grandparent, Bool.false_eq_true, ite_false, ite_true]

theorem hpb : visit parentB [child, parentA, grandparent] ["child"] =
    { seen := [child, parentA, grandparent, parentB], grants := [] } := by
  have h1 : (parentB == child) = false := role_beq_false_of_name_ne parentB child (by decide)
  have h2 : (parentB == parentA) = false := role_beq_false_of_name_ne parentB parentA (by decide)
  have h3 : (parentB == grandparent) = false := role_beq_false_of_name_ne parentB grandparent (by decide)
  have hbi : parentB.inherits = [grandparent] := rfl
  have hbn : parentB.name = "pb" := rfl
  have hbp : parentB.permissions = [] := rfl
  unfold visit
  simp only [List.elem, h1, h2, h3, Bool.false_eq_true, ite_false]
  rw [hbi]
  simp [hbp, hbn, hgp2]

/-- The real "point" of this fixture: a role reachable via two DISTINCT
parents that both inherit the SAME grandparent contributes the
grandparent's own grant exactly ONCE — via the FIRST parent reached
(`inherits` array order), not twice. -/
theorem permission_provenance_absorbs_shared_diamond :
    permissionProvenance child = [{ permission := "doc:read", grantedBy := "grand", path := ["child", "pa", "grand"] }] := by
  have hci : child.inherits = [parentA, parentB] := rfl
  have hcn : child.name = "child" := rfl
  have hcp : child.permissions = [] := rfl
  unfold permissionProvenance visit
  simp only [List.contains, List.elem, hcn, hcp]
  rw [hci]
  simp [hpa, hpb]

-- The repeated-parent witness: the SAME role appearing TWICE in one
-- node's own `inherits` list.
def leaf : Role := { name := "leaf", permissions := [{ resource := "doc", action := "read" }], inherits := [] }
def dup : Role := { name := "dup", permissions := [], inherits := [leaf, leaf] }

theorem role_beq_refl_leaf : (leaf == leaf) = true := by
  show roleEq leaf leaf = true
  unfold roleEq
  simp [leaf]
  decide

theorem hleaf1 : visit leaf [dup] ["dup"] =
    { seen := [dup, leaf], grants := [{ permission := "doc:read", grantedBy := "leaf", path := ["dup", "leaf"] }] } := by
  have h1 : (leaf == dup) = false := role_beq_false_of_name_ne leaf dup (by decide)
  have hli : leaf.inherits = [] := rfl
  have hln : leaf.name = "leaf" := rfl
  have hlp : leaf.permissions = [{ resource := "doc", action := "read" }] := rfl
  unfold visit
  simp only [List.elem, h1, Bool.false_eq_true, ite_false]
  rw [hli]
  simp [hlp, hln]
  rfl

theorem hleaf2 : visit leaf [dup, leaf] ["dup"] = { seen := [dup, leaf], grants := [] } := by
  have h1 : (leaf == dup) = false := role_beq_false_of_name_ne leaf dup (by decide)
  unfold visit
  simp only [List.elem, h1, role_beq_refl_leaf, Bool.false_eq_true, ite_false, ite_true]

/-- The sequential-fold-not-independent-map distinction, sharpest form: the
SAME role appearing TWICE in one node's own `inherits` list still
contributes its grant only once — the second occurrence's `visit` call
sees the FIRST occurrence's updated `seen`, because `foldAttach` threads
the accumulator sequentially rather than processing each element
independently and merging afterward. -/
theorem permission_provenance_dedups_repeated_parent :
    permissionProvenance dup = [{ permission := "doc:read", grantedBy := "leaf", path := ["dup", "leaf"] }] := by
  have hdi : dup.inherits = [leaf, leaf] := rfl
  have hdn : dup.name = "dup" := rfl
  have hdp : dup.permissions = [] := rfl
  unfold permissionProvenance visit
  simp only [List.contains, List.elem, hdn, hdp]
  rw [hdi]
  simp [hleaf1, hleaf2]

#print axioms visit_leaf_smoke
#print axioms visit_own_permission_smoke
#print axioms visit_seen_guard
#print axioms permission_provenance_absorbs_shared_diamond
#print axioms permission_provenance_dedups_repeated_parent
