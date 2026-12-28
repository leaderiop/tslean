import TsLean
import TsLeanProofs.SecurityLabel
import TsLeanCorpus.Apps.IterativeRoleNames

/-!
# IterativeRoleNames — proofs over the GENERATED corpus (T-P2-24)

Every theorem below is about the emitted definitions
`TsLeanCorpus.Apps.IterativeRoleNames.{roleNames, flattenPermissions, flattenAll}`
(`lean/TsLeanCorpus/Apps/IterativeRoleNames.lean`), extracted since T-P0-31 (`Role<string>` as
`Record_Role__str`), T-P0-74 (the `PermissionKey` template literal type) and T-P0-75 (the explicit-stack walk).
Nothing is restated over a recursive re-synthesis (the legacy `roleNamesRec` / `flattenPermissionsRec` do not exist in
the emitted module).

## The model of the walk

`roleNames` and `flattenPermissions` are the TypeScript `while (stack.length > 0)` loops, emitted as a
`TsLean.Loop.run` over the state `(result set, stack)`: pop the last role, add its name (or its permission keys), push
its parents. The TypeScript identity-keyed `seen: Set<Role>` is not in the emitted loop. `Record_Role__str` is an
inductive type, so every Lean role is a FINITE, ACYCLIC tree: the finite-acyclic premise the legacy model needed is the
type itself, and no theorem below carries an extra premise. Two consequences, both recorded in
`.plan/reports/P2-proof-port/T-P2-24.md`:

* a cyclic TypeScript role graph has no Lean value (the recorded divergence: the TypeScript walk terminates on a cycle
  thanks to `seen`, the model cannot be given one);
* a shared parent (a diamond) is walked again in Lean where TypeScript skips it; re-adding keys already in a `Set` is
  a no-op, so the result is the same set (`roleNames_spec`, `flattenPermissions_spec` characterise it whatever the
  sharing).

The proofs use the `TsLean.Loop` value rule `run_bind_sat_of_wf` with the measure "sum of `sizeOf` over the stack"
(popping a role and pushing its parents decreases it) and the invariant `WalkInv` ("what is already in the set, plus
what the stack can still reach, is exactly what the root reaches"). Reachability is the inductive `Reach`.

## Legacy theorems (`proof/Proof/IterativeRoleNames.lean`)

| Legacy | Here | Status |
| --- | --- | --- |
| `names_rec_leaf` | `names_rec_leaf` | restated: `roleNames` of a leaf is the one-element set |
| `names_rec_self_mem`, `names_self_mem` | same names | restated over `roleNames` (no `Rec` helper is emitted; both are the same fact) |
| `names_rec_inherits_parent`, `names_inherits_parent` | same names | restated over `roleNames` |
| `three_level_witness` | same name | restated: the set in Node's insertion order `clerk, manager, admin` (the legacy list order was an artefact of its re-synthesis) |
| `flatten_rec_leaf` | same name | restated: `flattenPermissions` of a leaf is `new Set(own keys)` |
| `flatten_rec_own_mem`, `flatten_own_mem` | same names | restated over `flattenPermissions` |
| `flatten_rec_inherits_parent`, `flatten_inherits_parent` | same names | restated over `flattenPermissions` |
| `flatten_two_level_witness` | same name | proved, same order as the legacy list and Node |
| `flattenAll_nil` | same name | proved |
| `flattenAll_mem_of_role` | same name | restated over the emitted sets |
| `flattenAll_two_role_witness` | same name | proved, same order as the legacy list and Node |

`mem_dedupStrings` was ported by T-P2-21 (`TsLeanProofs.SecurityLabel.mem_dedupStrings`); this module emits no dedup.
-/

namespace TsLeanProofs.IterativeRoleNames

open TsLean TsLean.Loop TsLeanCorpus.Apps.IterativeRoleNames

variable {ε : Type}

abbrev Role := Record_Role__str

/-! ## Reachability and the walk invariant -/

/-- `Reach r q`: `q` is `r` or reachable from `r` through `inherits` (the roles the TypeScript walk visits). -/
inductive Reach : Role → Role → Prop
  | refl (r : Role) : Reach r r
  | step {r p q : Role} : p ∈ r.inherits → Reach p q → Reach r q

theorem reach_iff (r q : Role) : Reach r q ↔ q = r ∨ ∃ p ∈ r.inherits, Reach p q := by
  constructor
  · intro h
    cases h with
    | refl => exact Or.inl rfl
    | step hp hq => exact Or.inr ⟨_, hp, hq⟩
  · rintro (rfl | ⟨p, hp, hq⟩)
    · exact .refl _
    · exact .step hp hq

theorem sum_sizeOf_lt (l : List Role) : (l.map sizeOf).sum < sizeOf l := by
  induction l with
  | nil => simp
  | cons a l ih => simp; omega

theorem sum_sizeOf_inherits_lt (c : Role) : (c.inherits.map sizeOf).sum < sizeOf c := by
  have := sum_sizeOf_lt c.inherits
  cases c
  simp at *
  omega

/-- The emitted `for (const parent of current.inherits) stack.push(parent)`. -/
theorem foldl_concat (init l : List Role) :
    List.foldl (fun b a => TsLean.Array.concat b [a]) init l = init ++ l := by
  simp only [TsLean.Array.concat]
  induction l generalizing init with
  | nil => simp
  | cons a l ih => simp only [List.foldl]; rw [ih]; simp

/-- The loop measure: the total size of the roles still on the stack. -/
noncomputable def μ (st : JsSet × List Role) : Nat := (st.2.map sizeOf).sum

/-- The walk invariant, for the per-role contribution `f` (its name, or its permission keys): a string key is in the
set or reachable from the stack exactly when the root reaches a role contributing it. -/
def WalkInv (self : Role) (f : Role → List JsString) (keys : JsSet) (stack : List Role) : Prop :=
  ∀ n, (JsKey.str n ∈ keys.entries ∨ ∃ r ∈ stack, ∃ q, Reach r q ∧ n ∈ f q) ↔ ∃ q, Reach self q ∧ n ∈ f q

theorem foldl_add_mem (xs : List JsString) (s : JsSet) (n : JsString) :
    JsKey.str n ∈ (List.foldl JsSet.add s (List.map JsKey.str xs)).entries ↔ JsKey.str n ∈ s.entries ∨ n ∈ xs :=
  TsLeanProofs.SecurityLabel.foldl_add_str_mem xs s n

/-- One iteration (pop `c`, add its contribution, push its parents) keeps the invariant. -/
theorem inv_step (self : Role) (f : Role → List JsString) (keys : JsSet) (init : List Role) (c : Role)
    (h : WalkInv self f keys (init ++ [c])) :
    WalkInv self f (List.foldl JsSet.add keys ((f c).map JsKey.str)) (init ++ c.inherits) := by
  intro n
  rw [← h n, foldl_add_mem]
  constructor
  · rintro ((hk | hk) | ⟨r, hr, q, hq, hn⟩)
    · exact Or.inl hk
    · exact Or.inr ⟨c, by simp, c, .refl c, hk⟩
    · rcases List.mem_append.1 hr with hr | hr
      · exact Or.inr ⟨r, by simp [hr], q, hq, hn⟩
      · exact Or.inr ⟨c, by simp, q, .step hr hq, hn⟩
  · rintro (hk | ⟨r, hr, q, hq, hn⟩)
    · exact Or.inl (Or.inl hk)
    · rcases List.mem_append.1 hr with hr | hr
      · exact Or.inr ⟨r, by simp [hr], q, hq, hn⟩
      · simp at hr
        subst hr
        rcases (reach_iff _ _).1 hq with rfl | ⟨p, hp, hpq⟩
        · exact Or.inl (Or.inr hn)
        · exact Or.inr ⟨p, by simp [hp], q, hpq, hn⟩

theorem μ_step (keys keys' : JsSet) (init : List Role) (c : Role) :
    μ (keys', init ++ c.inherits) < μ (keys, init ++ [c]) := by
  have := sum_sizeOf_inherits_lt c
  simp [μ]
  omega

theorem inv_init (self : Role) (f : Role → List JsString) : WalkInv self f (JsSet.ofValues []) [self] := by
  intro n
  simp [JsSet.ofValues, JsSet.empty]

theorem inv_done (self : Role) (f : Role → List JsString) (keys : JsSet) (h : WalkInv self f keys []) :
    ∀ n, JsKey.str n ∈ keys.entries ↔ ∃ q, Reach self q ∧ n ∈ f q := by
  intro n
  rw [← h n]
  simp

/-! ## `roleNames` -/

/-- **`roleNames` characterised**: it always returns (no fault, no divergence), and a name is in the result exactly
when the role reaches a role of that name. -/
theorem roleNames_spec (self : Role) :
    ∃ s, roleNames (ε := ε) self = pure s ∧ ∀ n, JsKey.str n ∈ s.entries ↔ ∃ q, Reach self q ∧ q.name = n := by
  have h : Sat (fun s : JsSet => ∀ n, JsKey.str n ∈ s.entries ↔ ∃ q, Reach self q ∧ n ∈ [q.name])
      (fun _ => False) False (roleNames (ε := ε) self) := by
    unfold roleNames
    dsimp only
    refine run_bind_sat_of_wf (InvImage.wf μ Nat.lt_wfRel.wf) _ (fun st => WalkInv self (fun q => [q.name]) st.1 st.2)
      (fun v => v.2.2 = [] ∧ WalkInv self (fun q => [q.name]) v.2.1 v.2.2) _ _ _ _ _ ?_ ?_ ?_
    · rintro ⟨keys, stack⟩ hI
      rcases List.eq_nil_or_concat stack with rfl | ⟨init, c, rfl⟩
      · simp [TsLean.Array.length, JsNum.gt, JsNum.lt]
        exact hI
      · simp only [List.concat_eq_append] at hI ⊢
        simp [TsLean.Array.length, JsNum.gt, JsNum.lt, foldl_concat]
        exact ⟨inv_step self _ keys init c hI, μ_step _ _ init c⟩
    · rintro ⟨c, keys, stack⟩ ⟨h1, hI⟩
      simp only at h1 hI
      subst h1
      exact inv_done self _ keys hI
    · exact inv_init self _
  obtain ⟨s, hs, h⟩ := (Sat_total_iff _).1 h
  exact ⟨s, hs, fun n => by rw [h n]; simp [eq_comm]⟩

/-- Legacy `names_rec_leaf`: a leaf role's name set is exactly itself. -/
theorem names_rec_leaf (name : JsString) (permissions : List Record_Permission) :
    roleNames (ε := ε) { name, permissions, inherits := [] } = pure ⟨[.str name]⟩ := by
  unfold roleNames
  dsimp only
  rw [run_unfold]
  simp [TsLean.Array.length, JsNum.gt, JsNum.lt, foldl_concat]
  rw [run_unfold]
  simp
  simp [JsSet.add, JsSet.has, JsSet.ofValues, JsSet.empty]

/-- Legacy `names_self_mem`: a role always names itself. -/
theorem names_self_mem (self : Role) : ∃ s, roleNames (ε := ε) self = pure s ∧ JsKey.str self.name ∈ s.entries := by
  obtain ⟨s, hs, h⟩ := roleNames_spec self
  exact ⟨s, hs, (h _).2 ⟨self, .refl self, rfl⟩⟩

/-- Legacy `names_rec_self_mem`: the same fact (the emitted module has no `roleNamesRec`). -/
theorem names_rec_self_mem (self : Role) : ∃ s, roleNames (ε := ε) self = pure s ∧ JsKey.str self.name ∈ s.entries :=
  names_self_mem self

/-- Legacy `names_inherits_parent`: every name a direct parent stands for is a name of the child. -/
theorem names_inherits_parent (self parent : Role) (hp : parent ∈ self.inherits) (s t : JsSet)
    (hs : roleNames (ε := ε) self = pure s) (ht : roleNames (ε := ε) parent = pure t) (n : JsString)
    (hn : JsKey.str n ∈ t.entries) : JsKey.str n ∈ s.entries := by
  obtain ⟨s', hs', h⟩ := roleNames_spec self
  obtain ⟨t', ht', h'⟩ := roleNames_spec parent
  rw [hs', TsLean.Spec.pure_inj] at hs
  rw [ht', TsLean.Spec.pure_inj] at ht
  subst hs ht
  obtain ⟨q, hq, hqn⟩ := (h' n).1 hn
  exact (h n).2 ⟨q, .step hp hq, hqn⟩

/-- Legacy `names_rec_inherits_parent`: the same fact (no `roleNamesRec` is emitted). -/
theorem names_rec_inherits_parent (self parent : Role) (hp : parent ∈ self.inherits) (s t : JsSet)
    (hs : roleNames (ε := ε) self = pure s) (ht : roleNames (ε := ε) parent = pure t) (n : JsString)
    (hn : JsKey.str n ∈ t.entries) : JsKey.str n ∈ s.entries :=
  names_inherits_parent self parent hp s t hs ht n hn

/-- Legacy `three_level_witness`, `grandparent -> parent -> child`: all three names, in the insertion order Node gives
(`[...roleNames(child)]` is `["clerk","manager","admin"]`). -/
theorem three_level_witness :
    let grandparent : Role := { name := JsString.ofUtf16 "admin", permissions := [], inherits := [] }
    let parent : Role := { name := JsString.ofUtf16 "manager", permissions := [], inherits := [grandparent] }
    let child : Role := { name := JsString.ofUtf16 "clerk", permissions := [], inherits := [parent] }
    roleNames (ε := ε) child = pure ⟨[.str (JsString.ofUtf16 "clerk"), .str (JsString.ofUtf16 "manager"),
      .str (JsString.ofUtf16 "admin")]⟩ := by
  intro grandparent parent child
  unfold roleNames
  dsimp only
  rw [run_unfold]
  simp [TsLean.Array.length, JsNum.gt, JsNum.lt, foldl_concat, child]
  rw [run_unfold]
  simp [parent]
  rw [run_unfold]
  simp [grandparent]
  rw [run_unfold]
  simp
  rfl

/-! ## `flattenPermissions` -/

/-- The key `permissionKey` (`permission-support.ts`) builds: `${resource}:${action}`. -/
def permKey (p : Record_Permission) : JsString :=
  JsString.append (JsString.append p.resource (JsString.ofUtf16 ":")) p.action

/-- The keys a role grants directly. -/
def grants (q : Role) : List JsString := q.permissions.map permKey

/-- **`flattenPermissions` characterised**: it always returns, and a key is in the result exactly when the role
reaches a role owning a permission with that key. -/
theorem flattenPermissions_spec (self : Role) :
    ∃ s, flattenPermissions (ε := ε) self = pure s ∧
      ∀ k, JsKey.str k ∈ s.entries ↔ ∃ q, Reach self q ∧ ∃ p ∈ q.permissions, permKey p = k := by
  have h : Sat (fun s : JsSet => ∀ n, JsKey.str n ∈ s.entries ↔ ∃ q, Reach self q ∧ n ∈ grants q)
      (fun _ => False) False (flattenPermissions (ε := ε) self) := by
    unfold flattenPermissions
    dsimp only
    refine run_bind_sat_of_wf (InvImage.wf μ Nat.lt_wfRel.wf) _ (fun st => WalkInv self grants st.1 st.2)
      (fun v => v.2.2 = [] ∧ WalkInv self grants v.2.1 v.2.2) _ _ _ _ _ ?_ ?_ ?_
    · rintro ⟨keys, stack⟩ hI
      rcases List.eq_nil_or_concat stack with rfl | ⟨init, c, rfl⟩
      · simp [TsLean.Array.length, JsNum.gt, JsNum.lt]
        exact hI
      · simp only [List.concat_eq_append] at hI ⊢
        simp [TsLean.Array.length, JsNum.gt, JsNum.lt, foldl_concat,
          TsLeanCorpus.Apps.PermissionSupport.permissionKey__str_str]
        have e : List.foldl (fun b a => b.add (JsKey.str ((a.resource.append (JsString.ofUtf16 ":")).append a.action)))
            keys c.permissions = List.foldl JsSet.add keys ((grants c).map JsKey.str) := by
          simp [grants, permKey, List.foldl_map]
        rw [e]
        exact ⟨inv_step self _ keys init c hI, μ_step _ _ init c⟩
    · rintro ⟨c, keys, stack⟩ ⟨h1, hI⟩
      simp only at h1 hI
      subst h1
      exact inv_done self _ keys hI
    · exact inv_init self _
  obtain ⟨s, hs, h⟩ := (Sat_total_iff _).1 h
  exact ⟨s, hs, fun n => by rw [h n]; simp [grants]⟩

/-- Legacy `flatten_rec_leaf`: a leaf role grants exactly its own permission keys, as `new Set(keys)` (a duplicated
key keeps its first position, as in Node). -/
theorem flatten_rec_leaf (name : JsString) (permissions : List Record_Permission) :
    flattenPermissions (ε := ε) { name, permissions, inherits := [] } = pure (JsSet.ofValues (permissions.map (fun p => .str (permKey p)))) := by
  unfold flattenPermissions
  dsimp only
  rw [run_unfold]
  simp [TsLean.Array.length, JsNum.gt, JsNum.lt, foldl_concat,
    TsLeanCorpus.Apps.PermissionSupport.permissionKey__str_str]
  rw [run_unfold]
  simp
  simp [JsSet.ofValues, permKey, List.foldl_map]

/-- Legacy `flatten_own_mem`: a role grants every permission it owns directly. -/
theorem flatten_own_mem (self : Role) (p : Record_Permission) (h : p ∈ self.permissions) :
    ∃ s, flattenPermissions (ε := ε) self = pure s ∧ JsKey.str (permKey p) ∈ s.entries := by
  obtain ⟨s, hs, hk⟩ := flattenPermissions_spec self
  exact ⟨s, hs, (hk _).2 ⟨self, .refl self, p, h, rfl⟩⟩

/-- Legacy `flatten_rec_own_mem`: the same fact (no `flattenPermissionsRec` is emitted). -/
theorem flatten_rec_own_mem (self : Role) (p : Record_Permission) (h : p ∈ self.permissions) :
    ∃ s, flattenPermissions (ε := ε) self = pure s ∧ JsKey.str (permKey p) ∈ s.entries :=
  flatten_own_mem self p h

/-- Legacy `flatten_inherits_parent`: every key a direct parent grants (transitively) is granted by the child. -/
theorem flatten_inherits_parent (self parent : Role) (hp : parent ∈ self.inherits) (s t : JsSet)
    (hs : flattenPermissions (ε := ε) self = pure s) (ht : flattenPermissions (ε := ε) parent = pure t) (key : JsString)
    (hkey : JsKey.str key ∈ t.entries) : JsKey.str key ∈ s.entries := by
  obtain ⟨s', hs', h⟩ := flattenPermissions_spec self
  obtain ⟨t', ht', h'⟩ := flattenPermissions_spec parent
  rw [hs', TsLean.Spec.pure_inj] at hs
  rw [ht', TsLean.Spec.pure_inj] at ht
  subst hs ht
  obtain ⟨q, hq, hqk⟩ := (h' key).1 hkey
  exact (h key).2 ⟨q, .step hp hq, hqk⟩

/-- Legacy `flatten_rec_inherits_parent`: the same fact (no `flattenPermissionsRec` is emitted). -/
theorem flatten_rec_inherits_parent (self parent : Role) (hp : parent ∈ self.inherits) (s t : JsSet)
    (hs : flattenPermissions (ε := ε) self = pure s) (ht : flattenPermissions (ε := ε) parent = pure t) (key : JsString)
    (hkey : JsKey.str key ∈ t.entries) : JsKey.str key ∈ s.entries :=
  flatten_inherits_parent self parent hp s t hs ht key hkey

/-- Legacy `flatten_two_level_witness`, `parent -> child`: `["doc:read","doc:approve"]`, the Node value and order. -/
theorem flatten_two_level_witness :
    let parent : Role := { name := JsString.ofUtf16 "manager", permissions := [{ resource := JsString.ofUtf16 "doc", action := JsString.ofUtf16 "approve" }], inherits := [] }
    let child : Role := { name := JsString.ofUtf16 "clerk", permissions := [{ resource := JsString.ofUtf16 "doc", action := JsString.ofUtf16 "read" }], inherits := [parent] }
    flattenPermissions (ε := ε) child = pure ⟨[.str (JsString.ofUtf16 "doc:read"), .str (JsString.ofUtf16 "doc:approve")]⟩ := by
  intro parent child
  unfold flattenPermissions
  dsimp only
  rw [run_unfold]
  simp [TsLean.Array.length, JsNum.gt, JsNum.lt, foldl_concat, child,
    TsLeanCorpus.Apps.PermissionSupport.permissionKey__str_str]
  rw [run_unfold]
  simp [parent]
  rw [run_unfold]
  simp
  rfl

/-! ## `flattenAll` -/

/-- The set `flattenPermissions r` returns (it always returns one: `flattenPermissions_spec`); the choice names the error type. -/
noncomputable def flatOf (ε : Type) (r : Role) : JsSet := Classical.choose (flattenPermissions_spec (ε := ε) r)

theorem flattenPermissions_eq (r : Role) : flattenPermissions (ε := ε) r = pure (flatOf ε r) :=
  (Classical.choose_spec (flattenPermissions_spec (ε := ε) r)).1

theorem flatOf_mem (r : Role) (k : JsString) :
    JsKey.str k ∈ (flatOf ε r).entries ↔ ∃ q, Reach r q ∧ ∃ p ∈ q.permissions, permKey p = k :=
  (Classical.choose_spec (flattenPermissions_spec (ε := ε) r)).2 k

theorem foldl_add_str_eq (b : JsSet) (xs : List JsString) :
    List.foldl (fun b a => b.add (JsKey.str a)) b xs = List.foldl JsSet.add b (xs.map JsKey.str) := by
  simp [List.foldl_map]

theorem mem_filterMap_str (g : JsKey → Option JsString) (hg : ∀ a k, g a = some k ↔ a = JsKey.str k)
    (l : List JsKey) (k : JsString) : k ∈ l.filterMap g ↔ JsKey.str k ∈ l := by
  simp only [List.mem_filterMap, hg]
  constructor
  · rintro ⟨a, ha, rfl⟩
    exact ha
  · intro h
    exact ⟨_, h, rfl⟩

/-- The emitted `for (const r of roles) for (const k of flattenPermissions(r)) keys.add(k)`, once every
`flattenPermissions r` is known to return `flatOf ε r`. -/
theorem flattenAll_fold_mem (g : JsKey → Option JsString) (hg : ∀ a k, g a = some k ↔ a = JsKey.str k)
    (roles : List Role) (init : JsSet) (k : JsString) :
    JsKey.str k ∈ (List.foldl (fun b a => List.foldl (fun b a => b.add (JsKey.str a)) b
        (List.filterMap g (flatOf ε a).values))
        init roles).entries ↔ JsKey.str k ∈ init.entries ∨ ∃ r ∈ roles, JsKey.str k ∈ (flatOf ε r).entries := by
  induction roles generalizing init with
  | nil => simp
  | cons r rs ih =>
    simp only [List.foldl_cons]
    rw [ih, foldl_add_str_eq, foldl_add_mem, mem_filterMap_str g hg]
    simp [JsSet.values, or_assoc]

/-- **`flattenAll` characterised**: it always returns, and a key is in the result exactly when one of the roles
reaches a role owning a permission with that key. -/
theorem flattenAll_spec (roles : List Role) :
    ∃ s, flattenAll (ε := ε) roles = pure s ∧
      ∀ k, JsKey.str k ∈ s.entries ↔ ∃ r ∈ roles, ∃ q, Reach r q ∧ ∃ p ∈ q.permissions, permKey p = k := by
  unfold flattenAll
  simp only [flattenPermissions_eq, pure_bind]
  simp
  refine ⟨_, rfl, fun k => ?_⟩
  rw [flattenAll_fold_mem _ (fun a k => by cases a <;> simp)]
  simp [JsSet.ofValues, JsSet.empty, flatOf_mem]

/-- Legacy `flattenAll_nil`: no roles grant nothing. -/
theorem flattenAll_nil : flattenAll (ε := ε) [] = pure ⟨[]⟩ := by
  unfold flattenAll
  simp [JsSet.ofValues, JsSet.empty]

/-- Legacy `flattenAll_mem_of_role`: every key any one of the roles grants is in the union. -/
theorem flattenAll_mem_of_role (roles : List Role) (r : Role) (hr : r ∈ roles) (s t : JsSet)
    (hs : flattenAll (ε := ε) roles = pure s) (ht : flattenPermissions (ε := ε) r = pure t) (key : JsString)
    (hkey : JsKey.str key ∈ t.entries) : JsKey.str key ∈ s.entries := by
  obtain ⟨s', hs', h⟩ := flattenAll_spec roles
  obtain ⟨t', ht', h'⟩ := flattenPermissions_spec r
  rw [hs', TsLean.Spec.pure_inj] at hs
  rw [ht', TsLean.Spec.pure_inj] at ht
  subst hs ht
  exact (h key).2 ⟨r, hr, (h' key).1 hkey⟩

/-- Legacy `flattenAll_two_role_witness`: two sibling roles, `["doc:read","doc:write"]`, the Node value and order. -/
theorem flattenAll_two_role_witness :
    let a : Role := { name := JsString.ofUtf16 "a", permissions := [{ resource := JsString.ofUtf16 "doc", action := JsString.ofUtf16 "read" }], inherits := [] }
    let b : Role := { name := JsString.ofUtf16 "b", permissions := [{ resource := JsString.ofUtf16 "doc", action := JsString.ofUtf16 "write" }], inherits := [] }
    flattenAll (ε := ε) [a, b] = pure ⟨[.str (JsString.ofUtf16 "doc:read"), .str (JsString.ofUtf16 "doc:write")]⟩ := by
  intro a b
  unfold flattenAll
  simp [a, b, flatten_rec_leaf]
  rfl

end TsLeanProofs.IterativeRoleNames
