import TsLean
import TsLeanCorpus.Apps.PermissionProvenance

/-!
# PermissionProvenance — proofs over the GENERATED corpus (T-P2-27)

Every theorem is about the emitted `TsLeanCorpus.Apps.PermissionProvenance.visit`
and `permissionProvenance` (`lean/TsLeanCorpus/Apps/PermissionProvenance.lean`),
never about a re-derived model.  The report is
`.plan/reports/P2-proof-port/T-P2-27.md`.

## The program these theorems are about (gate H-11, option A)

Since T-P0-32 the fixture's `visit` keys its `seen` guard on the role NAME
(`seen.some((r) => r.name === role.name)`), no longer on the `Role` reference
that qadi's `Set<Role>` uses.  The emitted guard is
`TsLean.Array.someM (fun r => pure (r.name == role.name)) seen`, a comparison
of two `JsString`s (UTF-16 code units, `DecidableEq`): exactly the JS `===`
on two strings.  So these theorems are about the fixture AS CHANGED, and they
differ from qadi on one kind of input: a graph holding two DISTINCT roles with
the same name.  `permission_provenance_twins_drops_second` states that case in
the model (qadi would report both grants).  On a graph where names identify
roles (every graph qadi's `resolveRoleGraph` produces) the two agree.

## What is proved, and what is not

* `visit` is a `partial_fixpoint`: `visit.eq_1` (the unfolding equation) is
  the only computation rule.  `visit_seen_guard` / `visit_step` are that
  equation with the guard decided.
* Totality holds on every Lean value (`visit_total`, strong induction on
  `sizeOf`): a `Record_Role` is a finite tree.  A cyclic TS graph (possible
  in JS through a mutable alias of `inherits`) is NOT representable, so no
  theorem here says anything about one (the TS program does terminate on the
  two cyclic graphs tried under Node, by the name guard; see the report).
  Sharing is not observable either: the name guard never looks at identity.
* No hypothesis, no external: the module has no `ext_*` declaration.  No
  number is involved (no `JsNum`).
-/

namespace TsLeanProofs.PermissionProvenance

open TsLean TsLean.Spec TsLeanCorpus.Apps.PermissionProvenance

attribute [local simp] TsLean.Spec.pure_inj

abbrev lit (s : String) : JsString := JsString.ofUtf16 s

/-! ## The guard and the own grants, as pure functions -/

/-- The `seen` guard of `visit` (`seen.some((r) => r.name === role.name)`). -/
def nameSeen (seen : List Record_Role) (n : JsString) : Bool :=
  seen.any (fun r => r.name == n)

/-- The grants a role records for itself at path `here`. -/
def ownGrants (role : Record_Role) (here : List JsString) : List Record_PermissionGrant :=
  role.permissions.map (fun p =>
    { grantedBy := role.name, path := here,
      permission := (p.resource.append (JsString.ofUtf16 ":")).append p.action })

/-- The fold step of `visit`, over a given recursive call. -/
def step {ε : Type} (here : List JsString) (state : Record_WalkState) (parent : Record_Role) :
    JsResult ε Record_WalkState := do
  let c ← visit parent state.seen here
  pure { seen := c.seen, grants := state.grants ++ c.grants }

theorem someM_pure {ε α : Type} (f : α → Bool) :
    ∀ xs : List α, TsLean.Array.someM (ε := ε) (fun x => pure (f x)) xs = pure (xs.any f) := by
  intro xs
  induction xs with
  | nil => rfl
  | cons x xs ih =>
    simp only [TsLean.Array.someM, pure_bind]
    cases hx : f x <;> simp [hx, ih]

theorem mapM_pure {ε α β : Type} (g : α → β) :
    ∀ xs : List α, TsLean.Array.mapM (ε := ε) (fun x => pure (g x)) xs = pure (xs.map g) := by
  intro xs
  induction xs with
  | nil => rfl
  | cons x xs ih => simp [TsLean.Array.mapM, ih]

/-! ## Unfolding (`partial_fixpoint`: the equation is all there is) -/

theorem visit_seen_guard {ε : Type} (role : Record_Role) (seen : List Record_Role)
    (path : List JsString) (h : nameSeen seen role.name = true) :
    visit (ε := ε) role seen path = pure { seen := seen, grants := [] } := by
  rw [visit.eq_1, someM_pure (fun r : Record_Role => r.name == role.name)]
  simp only [nameSeen] at h
  simp [h, TsLean.List.ofArray]

theorem visit_step {ε : Type} (role : Record_Role) (seen : List Record_Role)
    (path : List JsString) (h : nameSeen seen role.name = false) :
    visit (ε := ε) role seen path =
      TsLean.Array.reduceM (step (path ++ [role.name]))
        { seen := seen ++ [role], grants := ownGrants role (path ++ [role.name]) } role.inherits := by
  rw [visit.eq_1, someM_pure (fun r : Record_Role => r.name == role.name)]
  simp only [nameSeen] at h
  simp only [mayNotEnd_eq, h, pure_bind, Bool.false_eq_true, ite_false, TsLean.List.ofArray]
  rw [mapM_pure]
  simp only [pure_bind]
  rfl

theorem nameSeen_false_iff (seen : List Record_Role) (n : JsString) :
    nameSeen seen n = false ↔ ∀ r ∈ seen, r.name ≠ n := by
  simp [nameSeen]

theorem nameSeen_of_mem (seen : List Record_Role) (role : Record_Role) (h : role ∈ seen) :
    nameSeen seen role.name = true := by
  simp only [nameSeen, List.any_eq_true]
  exact ⟨role, h, by simp⟩

/-- A role already in `seen` (or any role of the same name) adds nothing. -/
theorem visit_of_mem {ε : Type} (role : Record_Role) (seen : List Record_Role)
    (path : List JsString) (h : role ∈ seen) :
    visit (ε := ε) role seen path = pure { seen := seen, grants := [] } :=
  visit_seen_guard role seen path (nameSeen_of_mem seen role h)

/-! ## Termination on every Lean value -/

theorem inherits_lt (role : Record_Role) (p : Record_Role) (hp : p ∈ role.inherits) :
    sizeOf p < sizeOf role := by
  have h1 := List.sizeOf_lt_of_mem hp
  have h2 : sizeOf role.inherits < sizeOf role := by
    cases role with
    | mk name permissions inherits => simp; omega
  omega

/-- The invariant `visit` keeps: `seen` only grows at the end, a name list with
no repeats stays without repeats, and the visited role's name is in it. -/
def Inv (seen : List Record_Role) (st : Record_WalkState) : Prop :=
  (∃ extra, st.seen = seen ++ extra) ∧
    ((seen.map (·.name)).Nodup → (st.seen.map (·.name)).Nodup)

theorem reduceM_inv {ε : Type} (here : List JsString) (xs : List Record_Role)
    (hx : ∀ p ∈ xs, ∀ seen, ∃ st, visit (ε := ε) p seen here = pure st ∧ Inv seen st) :
    ∀ (init : Record_WalkState), ∃ st,
      TsLean.Array.reduceM (step (ε := ε) here) init xs = pure st ∧ Inv init.seen st := by
  induction xs with
  | nil => intro init; exact ⟨init, rfl, ⟨[], by simp⟩, id⟩
  | cons p ps ih =>
    intro init
    obtain ⟨c, hc, ⟨e1, he1⟩, hn1⟩ := hx p (by simp) init.seen
    obtain ⟨st, hst, ⟨e2, he2⟩, hn2⟩ :=
      ih (fun q hq => hx q (by simp [hq])) { seen := c.seen, grants := init.grants ++ c.grants }
    refine ⟨st, ?_, ⟨e1 ++ e2, ?_⟩, ?_⟩
    · simp only [TsLean.Array.reduceM, step, hc, pure_bind]
      exact hst
    · rw [he2]; simp [he1]
    · intro h; exact hn2 (hn1 h)

/-- `visit` returns on every Lean input (a Lean `Record_Role` is a finite tree:
a cyclic TS graph is not representable), and keeps `Inv`. -/
theorem visit_total_inv {ε : Type} :
    ∀ (role : Record_Role) (seen : List Record_Role) (path : List JsString),
      ∃ st, visit (ε := ε) role seen path = pure st ∧ Inv seen st ∧
        role.name ∈ st.seen.map (·.name) := by
  have key : ∀ n : Nat, ∀ role : Record_Role, sizeOf role = n →
      ∀ (seen : List Record_Role) (path : List JsString),
        ∃ st, visit (ε := ε) role seen path = pure st ∧ Inv seen st ∧
          role.name ∈ st.seen.map (·.name) := by
    intro n
    induction n using Nat.strongRecOn with
    | _ n ih =>
      intro role hrole seen path
      cases hs : nameSeen seen role.name with
      | true =>
        refine ⟨_, visit_seen_guard role seen path hs, ⟨⟨[], by simp⟩, id⟩, ?_⟩
        simp only [nameSeen, List.any_eq_true, beq_iff_eq] at hs
        obtain ⟨r, hr, hn⟩ := hs
        exact List.mem_map.2 ⟨r, hr, hn⟩
      | false =>
        rw [visit_step role seen path hs]
        have hx : ∀ p ∈ role.inherits, ∀ seen', ∃ st,
            visit (ε := ε) p seen' (path ++ [role.name]) = pure st ∧ Inv seen' st := by
          intro p hp seen'
          obtain ⟨st, h1, h2, _⟩ :=
            ih (sizeOf p) (by subst hrole; exact inherits_lt role p hp) p rfl seen' (path ++ [role.name])
          exact ⟨st, h1, h2⟩
        obtain ⟨st, hst, ⟨e, he⟩, hn⟩ := reduceM_inv (path ++ [role.name]) role.inherits hx
          { seen := seen ++ [role], grants := ownGrants role (path ++ [role.name]) }
        refine ⟨st, hst, ⟨⟨role :: e, by simp [he]⟩, ?_⟩, by simp [he]⟩
        intro hnd
        apply hn
        have hnot := (nameSeen_false_iff seen role.name).1 hs
        simp only [List.map_append, List.map_cons, List.map_nil]
        refine List.nodup_append.2 ⟨hnd, by simp, ?_⟩
        intro a ha b hb
        simp at hb
        subst hb
        obtain ⟨r, hr, rfl⟩ := List.mem_map.1 ha
        exact hnot r hr
  intro role seen path
  exact key (sizeOf role) role rfl seen path

theorem visit_total {ε : Type} (role : Record_Role) (seen : List Record_Role) (path : List JsString) :
    ∃ st, visit (ε := ε) role seen path = pure st := by
  obtain ⟨st, h, _⟩ := visit_total_inv (ε := ε) role seen path
  exact ⟨st, h⟩


/-- Any result of `visit` from an empty `seen` names each role at most once. -/
theorem visit_names_nodup {ε : Type} (role : Record_Role) (path : List JsString)
    (st : Record_WalkState) (h : visit (ε := ε) role [] path = pure st) :
    (st.seen.map (·.name)).Nodup := by
  obtain ⟨st', h', ⟨_, hn⟩, _⟩ := visit_total_inv (ε := ε) role [] path
  rw [h] at h'
  have := pure_inj.1 h'
  subst this
  exact hn (by simp)

theorem permissionProvenance_eq {ε : Type} (self : Record_Role) :
    permissionProvenance (ε := ε) self = (visit self [] [] >>= fun st => pure st.grants) := by
  rw [permissionProvenance]
  rfl

theorem permissionProvenance_total {ε : Type} (self : Record_Role) :
    ∃ gs, permissionProvenance (ε := ε) self = pure gs := by
  obtain ⟨st, h⟩ := visit_total (ε := ε) self [] []
  exact ⟨st.grants, by rw [permissionProvenance_eq, h]; simp⟩

/-- `` `${p.resource}:${p.action}` `` on the literals used below (JS template
concatenation of UTF-16 code units, decided on the units). -/
theorem doc_read : ((lit "doc").append (JsString.ofUtf16 ":")).append (lit "read") = lit "doc:read" := by decide

/-! ## Smoke tests (legacy `visit_leaf_smoke`, `visit_own_permission_smoke`) -/

def leafRole : Record_Role := { name := lit "leaf", permissions := [], inherits := [] }
def ownRole : Record_Role := { name := lit "r", permissions := [{ resource := lit "doc", action := lit "read" }], inherits := [] }

theorem visit_leaf_smoke {ε : Type} :
    visit (ε := ε) leafRole [] [] = pure { seen := [leafRole], grants := [] } := by
  rw [visit_step _ _ _ rfl]
  simp [TsLean.Array.reduceM, ownGrants, leafRole]

theorem visit_own_permission_smoke {ε : Type} :
    visit (ε := ε) ownRole [] [] =
      pure { seen := [ownRole], grants := [{ permission := lit "doc:read", grantedBy := lit "r", path := [lit "r"] }] } := by
  rw [visit_step _ _ _ rfl]
  have hon : ownRole.name = lit "r" := rfl
  have hoi : ownRole.inherits = [] := rfl
  have hoo : ownGrants ownRole [lit "r"] =
      [{ permission := lit "doc:read", grantedBy := lit "r", path := [lit "r"] }] := by
    simp [ownGrants, ownRole, doc_read]
  rw [hon, hoi]
  simp [TsLean.Array.reduceM, hoo]

/-! ## The shared diamond (legacy `hgp1`, `hpa`, `hgp2`, `hpb`, `permission_provenance_absorbs_shared_diamond`) -/

def grandparent : Record_Role := { name := lit "grand", permissions := [{ resource := lit "doc", action := lit "read" }], inherits := [] }
def parentA : Record_Role := { name := lit "pa", permissions := [], inherits := [grandparent] }
def parentB : Record_Role := { name := lit "pb", permissions := [], inherits := [grandparent] }
def child : Record_Role := { name := lit "child", permissions := [], inherits := [parentA, parentB] }

def gpGrant : Record_PermissionGrant :=
  { permission := lit "doc:read", grantedBy := lit "grand", path := [lit "child", lit "pa", lit "grand"] }

theorem hgp1 {ε : Type} : visit (ε := ε) grandparent [child, parentA] [lit "child", lit "pa"] =
    pure { seen := [child, parentA, grandparent], grants := [gpGrant] } := by
  rw [visit_step grandparent [child, parentA] _ (by decide)]
  have hgi : grandparent.inherits = [] := rfl
  have hgn : grandparent.name = lit "grand" := rfl
  have hgo : ownGrants grandparent [lit "child", lit "pa", lit "grand"] = [gpGrant] := by
    simp [ownGrants, grandparent, gpGrant, doc_read]
  rw [hgi, hgn]
  simp [TsLean.Array.reduceM, hgo]

theorem hpa {ε : Type} : visit (ε := ε) parentA [child] [lit "child"] =
    pure { seen := [child, parentA, grandparent], grants := [gpGrant] } := by
  rw [visit_step parentA [child] _ (by decide)]
  have hai : parentA.inherits = [grandparent] := rfl
  have han : parentA.name = lit "pa" := rfl
  have hao : ownGrants parentA [lit "child", lit "pa"] = [] := rfl
  rw [hai, han]
  simp [TsLean.Array.reduceM, step, hao, hgp1]

theorem hgp2 {ε : Type} : visit (ε := ε) grandparent [child, parentA, grandparent, parentB] [lit "child", lit "pb"] =
    pure { seen := [child, parentA, grandparent, parentB], grants := [] } :=
  visit_of_mem _ _ _ (by simp)

theorem hpb {ε : Type} : visit (ε := ε) parentB [child, parentA, grandparent] [lit "child"] =
    pure { seen := [child, parentA, grandparent, parentB], grants := [] } := by
  rw [visit_step parentB [child, parentA, grandparent] _ (by decide)]
  have hbi : parentB.inherits = [grandparent] := rfl
  have hbn : parentB.name = lit "pb" := rfl
  have hbo : ownGrants parentB [lit "child", lit "pb"] = [] := rfl
  rw [hbi, hbn]
  simp [TsLean.Array.reduceM, step, hbo, hgp2]

/-- The grandparent reached through two parents is granted once, through the
first parent in `inherits` order. -/
theorem permission_provenance_absorbs_shared_diamond {ε : Type} :
    permissionProvenance (ε := ε) child = pure [gpGrant] := by
  rw [permissionProvenance_eq, visit_step _ _ _ rfl]
  have hci : child.inherits = [parentA, parentB] := rfl
  have hcn : child.name = lit "child" := rfl
  have hco : ownGrants child [lit "child"] = [] := rfl
  rw [hci, hcn]
  simp [TsLean.Array.reduceM, step, hco, hpa, hpb]

/-! ## The repeated parent (legacy `hleaf1`, `hleaf2`, `permission_provenance_dedups_repeated_parent`) -/

def leaf : Record_Role := { name := lit "leaf", permissions := [{ resource := lit "doc", action := lit "read" }], inherits := [] }
def dup : Record_Role := { name := lit "dup", permissions := [], inherits := [leaf, leaf] }

def leafGrant : Record_PermissionGrant :=
  { permission := lit "doc:read", grantedBy := lit "leaf", path := [lit "dup", lit "leaf"] }

theorem hleaf1 {ε : Type} : visit (ε := ε) leaf [dup] [lit "dup"] =
    pure { seen := [dup, leaf], grants := [leafGrant] } := by
  rw [visit_step leaf [dup] _ (by decide)]
  have hli : leaf.inherits = [] := rfl
  have hln : leaf.name = lit "leaf" := rfl
  have hlo : ownGrants leaf [lit "dup", lit "leaf"] = [leafGrant] := by
    simp [ownGrants, leaf, leafGrant, doc_read]
  rw [hli, hln]
  simp [TsLean.Array.reduceM, hlo]

theorem hleaf2 {ε : Type} : visit (ε := ε) leaf [dup, leaf] [lit "dup"] =
    pure { seen := [dup, leaf], grants := [] } :=
  visit_of_mem _ _ _ (by simp)

/-- The same role listed twice in `inherits` is granted once: the fold threads
`seen` from the first occurrence into the second. -/
theorem permission_provenance_dedups_repeated_parent {ε : Type} :
    permissionProvenance (ε := ε) dup = pure [leafGrant] := by
  rw [permissionProvenance_eq, visit_step _ _ _ rfl]
  have hdi : dup.inherits = [leaf, leaf] := rfl
  have hdn : dup.name = lit "dup" := rfl
  have hdo : ownGrants dup [lit "dup"] = [] := rfl
  rw [hdi, hdn]
  simp [TsLean.Array.reduceM, step, hdo, hleaf1, hleaf2]

/-! ## The H-11 option A deviation, in the model -/

def grandRead : Record_Role := { name := lit "grand", permissions := [{ resource := lit "doc", action := lit "read" }], inherits := [] }
def grandWrite : Record_Role := { name := lit "grand", permissions := [{ resource := lit "doc", action := lit "write" }], inherits := [] }
def twins : Record_Role := { name := lit "child", permissions := [], inherits := [grandRead, grandWrite] }

/-- Two DIFFERENT roles sharing the name `grand`: the second one's grant is
dropped, because the guard compares names. This is what the fixture does under
Node since T-P0-32; qadi's reference-keyed `Set<Role>` reports both grants. -/
theorem permission_provenance_twins_drops_second {ε : Type} :
    permissionProvenance (ε := ε) twins =
      pure [{ permission := lit "doc:read", grantedBy := lit "grand", path := [lit "child", lit "grand"] }] := by
  rw [permissionProvenance_eq, visit_step _ _ _ rfl]
  have hti : twins.inherits = [grandRead, grandWrite] := rfl
  have htn : twins.name = lit "child" := rfl
  have hto : ownGrants twins [lit "child"] = [] := rfl
  have h1 : visit (ε := ε) grandRead [twins] [lit "child"] =
      pure { seen := [twins, grandRead],
             grants := [{ permission := lit "doc:read", grantedBy := lit "grand", path := [lit "child", lit "grand"] }] } := by
    rw [visit_step grandRead [twins] _ (by decide)]
    have hgi : grandRead.inherits = [] := rfl
    have hgn : grandRead.name = lit "grand" := rfl
    have hgo : ownGrants grandRead [lit "child", lit "grand"] =
        [{ permission := lit "doc:read", grantedBy := lit "grand", path := [lit "child", lit "grand"] }] := by
      simp [ownGrants, grandRead, doc_read]
    rw [hgi, hgn]
    simp [TsLean.Array.reduceM, hgo]
  have h2 : visit (ε := ε) grandWrite [twins, grandRead] [lit "child"] =
      pure { seen := [twins, grandRead], grants := [] } :=
    visit_seen_guard grandWrite [twins, grandRead] _ (by decide)
  rw [hti, htn]
  simp [TsLean.Array.reduceM, step, hto, h1, h2]

#print axioms someM_pure
#print axioms mapM_pure
#print axioms visit_seen_guard
#print axioms visit_step
#print axioms nameSeen_false_iff
#print axioms nameSeen_of_mem
#print axioms visit_of_mem
#print axioms inherits_lt
#print axioms reduceM_inv
#print axioms visit_total_inv
#print axioms visit_total
#print axioms visit_names_nodup
#print axioms permissionProvenance_eq
#print axioms permissionProvenance_total
#print axioms doc_read
#print axioms visit_leaf_smoke
#print axioms visit_own_permission_smoke
#print axioms hgp1
#print axioms hpa
#print axioms hgp2
#print axioms hpb
#print axioms permission_provenance_absorbs_shared_diamond
#print axioms hleaf1
#print axioms hleaf2
#print axioms permission_provenance_dedups_repeated_parent
#print axioms permission_provenance_twins_drops_second

end TsLeanProofs.PermissionProvenance
