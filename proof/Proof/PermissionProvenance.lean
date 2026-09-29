/-!
# PermissionProvenance — INV-PILOT-035 (CCR-EL-089, SUB-R-206; T-P0-32)

Hand-authored proofs over the GENERATED model in `EL.PermissionProvenance`
(`fixtures/apps/permission-provenance.ts` — real qadi's own Role.ts
`permissionProvenance`, curated). Cheap structural facts only — full
behavioral agreement is the differential test's job
(`tests/differential/permission-provenance.differential.test.ts`).

**T-P0-32 (gate H-11, option A, 2026-09-30).** The fixture's `visit` now keys
its `seen` guard on the role NAME (`seen.some((r) => r.name === role.name)`),
no longer on the `Role` reference. The legacy extractor emits that guard as
`seen.any (fun r => decide (r.name = role.name))`, so the structural `roleEq`
and its `BEq Role` instance are gone from the generated model, and with them
the three lemmas about `==` on `Role` (`role_beq_false_of_name_ne`,
`role_beq_refl_grandparent`, `role_beq_refl_leaf`): every "already seen / not
seen" step below is now a string comparison of two literal names.
`visit_seen_guard` is restated with the name guard. The model is the program
as changed: it differs from qadi's reference comparison exactly on a graph
holding two DISTINCT roles with one name (see the fixture's doc comment and
`fixtures/README.md`).

Proof recipe: `visit` is well-founded-recursive, so it does not reduce by
`rfl` at the call site; `unfold visit` exposes one level, the guard is
decided on literal names, and each multi-level goal composes the next
level's already-proven fact.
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

/-- The load-bearing dedup guard: a role whose NAME is already in `seen`
contributes no new grants and leaves `seen` unchanged (T-P0-32: the guard
compares names, so this holds for any role of that name, not only for the
same object). -/
theorem visit_seen_guard (role : Role) (seen : List Role) (path : List String)
    (h : seen.any (fun r => decide (r.name = role.name)) = true) :
    visit role seen path = { seen := seen, grants := [] } := by
  unfold visit
  simp only [h, ite_true]

/-- The guard fails when no role of `seen` has `role`'s name. -/
theorem seen_any_false_of_names_ne (role : Role) (seen : List Role)
    (h : ∀ r ∈ seen, r.name ≠ role.name) :
    seen.any (fun r => decide (r.name = role.name)) = false := by
  simpa using h

-- The shared-diamond witness: `grandparent` reachable via two DISTINCT
-- parents (`parentA`/`parentB`) that both inherit the SAME `grandparent`.
def grandparent : Role := { name := "grand", permissions := [{ resource := "doc", action := "read" }], inherits := [] }
def parentA : Role := { name := "pa", permissions := [], inherits := [grandparent] }
def parentB : Role := { name := "pb", permissions := [], inherits := [grandparent] }
def child : Role := { name := "child", permissions := [], inherits := [parentA, parentB] }

theorem hgp1 : visit grandparent [child, parentA] ["child", "pa"] =
    { seen := [child, parentA, grandparent],
      grants := [{ permission := "doc:read", grantedBy := "grand", path := ["child", "pa", "grand"] }] } := by
  unfold visit
  simp [grandparent, child, parentA]
  rfl

theorem hpa : visit parentA [child] ["child"] =
    { seen := [child, parentA, grandparent],
      grants := [{ permission := "doc:read", grantedBy := "grand", path := ["child", "pa", "grand"] }] } := by
  have hcn : child.name = "child" := rfl
  have han : parentA.name = "pa" := rfl
  have hap : parentA.permissions = [] := rfl
  have hai : parentA.inherits = [grandparent] := rfl
  unfold visit
  rw [hai]
  simp [hcn, han, hap, hgp1]

theorem hgp2 : visit grandparent [child, parentA, grandparent, parentB] ["child", "pb"] =
    { seen := [child, parentA, grandparent, parentB], grants := [] } := by
  apply visit_seen_guard
  simp

theorem hpb : visit parentB [child, parentA, grandparent] ["child"] =
    { seen := [child, parentA, grandparent, parentB], grants := [] } := by
  have hcn : child.name = "child" := rfl
  have han : parentA.name = "pa" := rfl
  have hgn : grandparent.name = "grand" := rfl
  have hbn : parentB.name = "pb" := rfl
  have hbp : parentB.permissions = [] := rfl
  have hbi : parentB.inherits = [grandparent] := rfl
  unfold visit
  rw [hbi]
  simp [hcn, han, hgn, hbn, hbp, hgp2]

/-- The real "point" of this fixture: a role reachable via two DISTINCT
parents that both inherit the SAME grandparent contributes the
grandparent's own grant exactly ONCE — via the FIRST parent reached
(`inherits` array order), not twice. -/
theorem permission_provenance_absorbs_shared_diamond :
    permissionProvenance child = [{ permission := "doc:read", grantedBy := "grand", path := ["child", "pa", "grand"] }] := by
  have hcn : child.name = "child" := rfl
  have hcp : child.permissions = [] := rfl
  have hci : child.inherits = [parentA, parentB] := rfl
  unfold permissionProvenance visit
  rw [hci]
  simp [hcn, hcp, hpa, hpb]

-- The repeated-parent witness: the SAME role appearing TWICE in one
-- node's own `inherits` list.
def leaf : Role := { name := "leaf", permissions := [{ resource := "doc", action := "read" }], inherits := [] }
def dup : Role := { name := "dup", permissions := [], inherits := [leaf, leaf] }

theorem hleaf1 : visit leaf [dup] ["dup"] =
    { seen := [dup, leaf], grants := [{ permission := "doc:read", grantedBy := "leaf", path := ["dup", "leaf"] }] } := by
  unfold visit
  simp [leaf, dup]
  rfl

theorem hleaf2 : visit leaf [dup, leaf] ["dup"] = { seen := [dup, leaf], grants := [] } := by
  apply visit_seen_guard
  simp

/-- The sequential-fold distinction: the SAME role appearing TWICE in one
node's own `inherits` list still contributes its grant only once — the
second occurrence's `visit` call sees the FIRST occurrence's updated
`seen`. -/
theorem permission_provenance_dedups_repeated_parent :
    permissionProvenance dup = [{ permission := "doc:read", grantedBy := "leaf", path := ["dup", "leaf"] }] := by
  have hdn : dup.name = "dup" := rfl
  have hdp : dup.permissions = [] := rfl
  have hdi : dup.inherits = [leaf, leaf] := rfl
  unfold permissionProvenance visit
  rw [hdi]
  simp [hdn, hdp, hleaf1, hleaf2]

#print axioms visit_leaf_smoke
#print axioms visit_own_permission_smoke
#print axioms visit_seen_guard
#print axioms permission_provenance_absorbs_shared_diamond
#print axioms permission_provenance_dedups_repeated_parent
