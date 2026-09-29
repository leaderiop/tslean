import TsLean
import TsLeanCorpus.External
import TsLeanCorpus.Apps.RolePermissions

/-!
# RolePermissions — proofs over the GENERATED corpus (T-P2-19)

Every theorem is stated over the emitted definitions
`TsLeanCorpus.Apps.RolePermissions.{Record_RNode, flattenPermissions, roleNames}`
(`lean/TsLeanCorpus/Apps/RolePermissions.lean`), not over a re-derived model.

## What the emitted functions are

Both are `partial_fixpoint` functions over `JsResult`.  Their `ReadonlyArray`
callbacks (`self.inherits.map(...)`, `.flat()`) are interpreted through the
facade (`TsLean.Array.mapM`, `TsLean.Array.flat`), NOT through opaque
`ext_es_ReadonlyArray_*` externals: **no external hypothesis is used here**.
`partial_fixpoint` yields the unfolding equation only (no computation rule),
so every proof rewrites with it; there is no `decide`/`rfl` on a recursive call.

## Totality is provable here (divergence D1 from the plan, sharpened)

In TypeScript an `RNode` graph can be cyclic (`a.inherits = [a]`) and the JS
function then never returns.  A Lean `Record_RNode` is a finite inductive value,
so a cyclic input is **unrepresentable**; on every representable input the
function terminates.  `flattenPermissions_total`/`roleNames_total` prove this by
strong induction on `sizeOf`, so the legacy "always contains its own grants"
theorems below hold with NO "inherited results are ok" premise (the plan
anticipated one).  The statements say nothing about cyclic TS graphs (the
legacy claim about ALL TS `RNode` graphs is false for them: divergence witness
`a.inherits = [a]`, not a Lean value).

The membership theorems are stated in the "if it returns `ps'`" form (which
needs nothing) and combined with totality into the legacy "∃ result" form.
-/

namespace TsLeanProofs.RolePermissions

open TsLean TsLeanCorpus.Apps.RolePermissions

/-! ## Monadic helpers (JsResult = ExceptT (JsFault ε) Option) -/

/-- Pointwise relation between two lists (`List.Forall₂` is not in core). -/
inductive Pw {α β : Type} (R : α → β → Prop) : List α → List β → Prop
  | nil : Pw R [] []
  | cons {a b as bs} : R a b → Pw R as bs → Pw R (a :: as) (b :: bs)

theorem Pw.imp {α β : Type} {R S : α → β → Prop} (h : ∀ a b, R a b → S a b) :
    ∀ {xs ys}, Pw R xs ys → Pw S xs ys
  | _, _, .nil => .nil
  | _, _, .cons hab t => .cons (h _ _ hab) (Pw.imp h t)

/-- `pure` is injective. -/
theorem pure_inj {ε α : Type} {a b : α} (h : (pure a : JsResult ε α) = pure b) : a = b := by
  have := congrArg run h
  simp only [run_pure, Option.some.injEq, Except.ok.injEq] at this
  exact this

/-- Inversion of a bind that returned a value. -/
theorem bind_eq_pure {ε α β : Type} {m : JsResult ε α} {k : α → JsResult ε β} {z : β}
    (h : (m >>= k) = pure z) : ∃ y, m = pure y ∧ k y = pure z := by
  have h' := congrArg run h
  rw [run_bind] at h'
  cases hm : run m with
  | none => simp [hm] at h'
  | some r =>
    cases r with
    | error f => simp [hm] at h'
    | ok y =>
      refine ⟨y, ?_, ?_⟩
      · exact ExceptT.ext (by simpa [run] using hm)
      · simp only [hm, Option.bind_some] at h'
        exact ExceptT.ext (by simpa [run] using h')

/-- `mapM` that returned a list, pointwise. -/
theorem mapM_eq_pure {ε α β : Type} (f : α → JsResult ε β) :
    ∀ (xs : List α) (ys : List β), TsLean.Array.mapM f xs = pure ys →
      Pw (fun x y => f x = pure y) xs ys := by
  intro xs
  induction xs with
  | nil =>
    intro ys h
    have : ys = [] := (pure_inj (a := ([] : List β)) (b := ys) h).symm
    subst this; exact .nil
  | cons x xs ih =>
    intro ys h
    simp only [TsLean.Array.mapM] at h
    obtain ⟨y, hy, h2⟩ := bind_eq_pure h
    obtain ⟨ys', hys', h3⟩ := bind_eq_pure h2
    have := pure_inj h3
    subst this
    exact .cons hy (ih _ hys')

/-- `mapM` with a pointwise-total callback returns. -/
theorem mapM_total {ε α β : Type} (f : α → JsResult ε β) :
    ∀ (xs : List α), (∀ x ∈ xs, ∃ y, f x = pure y) → ∃ ys, TsLean.Array.mapM f xs = pure ys := by
  intro xs
  induction xs with
  | nil => intro _; exact ⟨[], rfl⟩
  | cons x xs ih =>
    intro h
    obtain ⟨y, hy⟩ := h x (by simp)
    obtain ⟨ys, hys⟩ := ih (fun z hz => h z (by simp [hz]))
    exact ⟨y :: ys, by simp [TsLean.Array.mapM, hy, hys]⟩

/-- `mapM` over a singleton. -/
theorem mapM_singleton {ε α β : Type} (f : α → JsResult ε β) (x : α) (y : β)
    (h : f x = pure y) : TsLean.Array.mapM f [x] = (pure [y] : JsResult ε (List β)) := by
  simp [TsLean.Array.mapM, h]

/-- A member of the input has a matching member of the output. -/
theorem forall₂_mem_left {α β : Type} {R : α → β → Prop} :
    ∀ {xs : List α} {ys : List β}, Pw R xs ys → ∀ x ∈ xs, ∃ y ∈ ys, R x y := by
  intro xs ys h
  induction h with
  | nil => intro x hx; simp at hx
  | cons hab _ ih =>
    rename_i a b as bs
    intro x hx
    rcases List.mem_cons.mp hx with rfl | hx
    · exact ⟨_, by simp, hab⟩
    · obtain ⟨y, hy, hr⟩ := ih x hx
      exact ⟨y, by simp [hy], hr⟩

/-! ## Unfolding equations (`partial_fixpoint` gives only these) -/

theorem flatten_unfold {ε : Type} (self : Record_RNode) :
    flattenPermissions (ε := ε) self =
      (do
        let mapM_2 ← TsLean.Array.mapM (fun (r : Record_RNode) => do
            let flattenPermissions_1 ← flattenPermissions r
            pure flattenPermissions_1) self.inherits
        let inherited := (TsLean.Array.flat mapM_2)
        return (self.perms ++ inherited)) := by
  rw [flattenPermissions]

theorem names_unfold {ε : Type} (self : Record_RNode) :
    roleNames (ε := ε) self =
      (do
        let mapM_4 ← TsLean.Array.mapM (fun (r : Record_RNode) => do
            let roleNames_3 ← roleNames r
            pure roleNames_3) self.inherits
        let fromParents := (TsLean.Array.flat mapM_4)
        return (fromParents ++ (TsLean.List.ofArray [self.name]))) := by
  rw [roleNames]

/-- The whole `flattenPermissions` result, given that it returned `ps`. -/
theorem flatten_returns {ε : Type} (self : Record_RNode) (ps : List JsString)
    (h : flattenPermissions (ε := ε) self = pure ps) :
    ∃ rs : List (List JsString),
      Pw (fun r q => flattenPermissions (ε := ε) r = pure q) self.inherits rs ∧
        ps = self.perms ++ TsLean.Array.flat rs := by
  rw [flatten_unfold] at h
  obtain ⟨rs, hrs, h2⟩ := bind_eq_pure h
  refine ⟨rs, ?_, (pure_inj h2).symm⟩
  refine Pw.imp ?_ (mapM_eq_pure _ _ _ hrs)
  intro x y hxy
  simpa using hxy

theorem names_returns {ε : Type} (self : Record_RNode) (ns : List JsString)
    (h : roleNames (ε := ε) self = pure ns) :
    ∃ rs : List (List JsString),
      Pw (fun r q => roleNames (ε := ε) r = pure q) self.inherits rs ∧
        ns = TsLean.Array.flat rs ++ TsLean.List.ofArray [self.name] := by
  rw [names_unfold] at h
  obtain ⟨rs, hrs, h2⟩ := bind_eq_pure h
  refine ⟨rs, ?_, (pure_inj h2).symm⟩
  refine Pw.imp ?_ (mapM_eq_pure _ _ _ hrs)
  intro x y hxy
  simpa using hxy

/-! ## Totality on Lean values (D1) -/

private theorem sizeOf_inherits_lt (self r : Record_RNode) (hr : r ∈ self.inherits) :
    sizeOf r < sizeOf self := by
  obtain ⟨n, p, i⟩ := self
  have h2 : sizeOf r < sizeOf i := List.sizeOf_lt_of_mem hr
  rw [Record_RNode.mk.sizeOf_spec]; omega

/-- `flattenPermissions` returns on every (finite) `Record_RNode`.  Cyclic TS
graphs are not Lean values, see the module docstring. -/
theorem flattenPermissions_total {ε : Type} (self : Record_RNode) :
    ∃ ps, flattenPermissions (ε := ε) self = pure ps := by
  rw [flatten_unfold]
  have hm : ∃ ys, TsLean.Array.mapM (fun (r : Record_RNode) => do
        let q ← flattenPermissions (ε := ε) r
        pure q) self.inherits = pure ys := by
    apply mapM_total
    intro r hr
    have := sizeOf_inherits_lt self r hr
    obtain ⟨q, hq⟩ := flattenPermissions_total (ε := ε) r
    exact ⟨q, by simp [hq]⟩
  obtain ⟨ys, hys⟩ := hm
  exact ⟨_, by simp only [hys, pure_bind]; rfl⟩
termination_by sizeOf self

theorem roleNames_total {ε : Type} (self : Record_RNode) :
    ∃ ns, roleNames (ε := ε) self = pure ns := by
  rw [names_unfold]
  have hm : ∃ ys, TsLean.Array.mapM (fun (r : Record_RNode) => do
        let q ← roleNames (ε := ε) r
        pure q) self.inherits = pure ys := by
    apply mapM_total
    intro r hr
    have := sizeOf_inherits_lt self r hr
    obtain ⟨q, hq⟩ := roleNames_total (ε := ε) r
    exact ⟨q, by simp [hq]⟩
  obtain ⟨ys, hys⟩ := hm
  exact ⟨_, by simp only [hys, pure_bind]; rfl⟩
termination_by sizeOf self

/-! ## The legacy theorems -/

/-- Legacy `flatten_leaf`: a leaf role grants exactly its own permissions. -/
theorem flatten_leaf {ε : Type} (name : JsString) (perms : List JsString) :
    flattenPermissions (ε := ε) ⟨name, perms, []⟩ = pure perms := by
  rw [flatten_unfold]
  simp [TsLean.Array.mapM, TsLean.Array.flat]

/-- Legacy `names_leaf`: a leaf role's name set is exactly itself. -/
theorem names_leaf {ε : Type} (name : JsString) (perms : List JsString) :
    roleNames (ε := ε) ⟨name, perms, []⟩ = pure [name] := by
  rw [names_unfold]
  simp [TsLean.Array.mapM, TsLean.Array.flat, TsLean.List.ofArray]

/-- Legacy `flatten_own_subset`, "if it returns" form: every own grant is in
the result.  Needs no premise on the parents. -/
theorem flatten_own_subset {ε : Type} (self : Record_RNode) (ps : List JsString)
    (h : flattenPermissions (ε := ε) self = pure ps) :
    ∀ p ∈ self.perms, p ∈ ps := by
  obtain ⟨rs, -, hps⟩ := flatten_returns self ps h
  intro p hp
  rw [hps]; exact List.mem_append_left _ hp

/-- Legacy `flatten_own_subset` in the legacy (total) form: the call returns
AND contains every own grant.  Holds for every Lean value (totality, D1). -/
theorem flatten_own_subset_total {ε : Type} (self : Record_RNode) :
    ∃ ps, flattenPermissions (ε := ε) self = pure ps ∧ ∀ p ∈ self.perms, p ∈ ps := by
  obtain ⟨ps, h⟩ := flattenPermissions_total (ε := ε) self
  exact ⟨ps, h, flatten_own_subset self ps h⟩

/-- Legacy `names_self_mem`, "if it returns" form. -/
theorem names_self_mem {ε : Type} (self : Record_RNode) (ns : List JsString)
    (h : roleNames (ε := ε) self = pure ns) : self.name ∈ ns := by
  obtain ⟨rs, -, hns⟩ := names_returns self ns h
  rw [hns]; simp [TsLean.List.ofArray]

/-- Legacy `names_self_mem`, total form. -/
theorem names_self_mem_total {ε : Type} (self : Record_RNode) :
    ∃ ns, roleNames (ε := ε) self = pure ns ∧ self.name ∈ ns := by
  obtain ⟨ns, h⟩ := roleNames_total (ε := ε) self
  exact ⟨ns, h, names_self_mem self ns h⟩

/-- Legacy `flatten_inherits_parent`: every permission a direct parent grants is
granted by the child.  Stated with the parent's result `ps` and the child's
`ps'` as returned values (both exist, by `flattenPermissions_total`). -/
theorem flatten_inherits_parent {ε : Type} (self parent : Record_RNode)
    (hp : parent ∈ self.inherits) (ps ps' : List JsString)
    (hparent : flattenPermissions (ε := ε) parent = pure ps)
    (hself : flattenPermissions (ε := ε) self = pure ps')
    (perm : JsString) (hperm : perm ∈ ps) : perm ∈ ps' := by
  obtain ⟨rs, hF, hps'⟩ := flatten_returns self ps' hself
  obtain ⟨q, hq, hpq⟩ := forall₂_mem_left hF parent hp
  have hqps : q = ps := pure_inj (hpq.symm.trans hparent)
  subst hqps
  rw [hps']
  refine List.mem_append_right _ ?_
  simp only [TsLean.Array.flat, List.mem_flatten]
  exact ⟨q, hq, hperm⟩

/-- Legacy `flatten_inherits_parent`, total form: no result is assumed. -/
theorem flatten_inherits_parent_total {ε : Type} (self parent : Record_RNode)
    (hp : parent ∈ self.inherits) :
    ∃ ps ps', flattenPermissions (ε := ε) parent = pure ps ∧
      flattenPermissions (ε := ε) self = pure ps' ∧ ∀ perm ∈ ps, perm ∈ ps' := by
  obtain ⟨ps, h1⟩ := flattenPermissions_total (ε := ε) parent
  obtain ⟨ps', h2⟩ := flattenPermissions_total (ε := ε) self
  exact ⟨ps, ps', h1, h2, fun perm hperm =>
    flatten_inherits_parent self parent hp ps ps' h1 h2 perm hperm⟩

/-- Legacy `names_inherits_parent`. -/
theorem names_inherits_parent {ε : Type} (self parent : Record_RNode)
    (hp : parent ∈ self.inherits) (ns ns' : List JsString)
    (hparent : roleNames (ε := ε) parent = pure ns)
    (hself : roleNames (ε := ε) self = pure ns')
    (n : JsString) (hn : n ∈ ns) : n ∈ ns' := by
  obtain ⟨rs, hF, hns'⟩ := names_returns self ns' hself
  obtain ⟨q, hq, hpq⟩ := forall₂_mem_left hF parent hp
  have hqns : q = ns := pure_inj (hpq.symm.trans hparent)
  subst hqns
  rw [hns']
  refine List.mem_append_left _ ?_
  simp only [TsLean.Array.flat, List.mem_flatten]
  exact ⟨q, hq, hn⟩

theorem names_inherits_parent_total {ε : Type} (self parent : Record_RNode)
    (hp : parent ∈ self.inherits) :
    ∃ ns ns', roleNames (ε := ε) parent = pure ns ∧
      roleNames (ε := ε) self = pure ns' ∧ ∀ n ∈ ns, n ∈ ns' := by
  obtain ⟨ns, h1⟩ := roleNames_total (ε := ε) parent
  obtain ⟨ns', h2⟩ := roleNames_total (ε := ε) self
  exact ⟨ns, ns', h1, h2, fun n hn => names_inherits_parent self parent hp ns ns' h1 h2 n hn⟩

/-- One-parent step: the result is own grants followed by the parent's result. -/
theorem flatten_one_parent {ε : Type} (name : JsString) (perms : List JsString)
    (parent : Record_RNode) (q : List JsString)
    (h : flattenPermissions (ε := ε) parent = pure q) :
    flattenPermissions (ε := ε) ⟨name, perms, [parent]⟩ = pure (perms ++ q) := by
  rw [flatten_unfold]
  simp [mapM_singleton _ parent q (by simpa using h), TsLean.Array.flat]

theorem names_one_parent {ε : Type} (name : JsString) (perms : List JsString)
    (parent : Record_RNode) (q : List JsString)
    (h : roleNames (ε := ε) parent = pure q) :
    roleNames (ε := ε) ⟨name, perms, [parent]⟩ = pure (q ++ [name]) := by
  rw [names_unfold]
  simp [mapM_singleton _ parent q (by simpa using h), TsLean.Array.flat, TsLean.List.ofArray]

/-- Legacy `three_level_witness` (`grandparent → parent → child`), both
functions, over `JsString` literals.  Each level rewrites with the unfolding
equation once (`partial_fixpoint` has no computation rule). -/
theorem three_level_witness {ε : Type} :
    let grandparent : Record_RNode :=
      ⟨JsString.ofUtf16 "admin", [JsString.ofUtf16 "audit"], []⟩
    let parent : Record_RNode :=
      ⟨JsString.ofUtf16 "manager", [JsString.ofUtf16 "approve"], [grandparent]⟩
    let child : Record_RNode :=
      ⟨JsString.ofUtf16 "clerk", [JsString.ofUtf16 "read"], [parent]⟩
    flattenPermissions (ε := ε) child =
        pure [JsString.ofUtf16 "read", JsString.ofUtf16 "approve", JsString.ofUtf16 "audit"]
      ∧ roleNames (ε := ε) child =
        pure [JsString.ofUtf16 "admin", JsString.ofUtf16 "manager", JsString.ofUtf16 "clerk"] := by
  intro grandparent parent child
  constructor
  · have g := flatten_leaf (ε := ε) (JsString.ofUtf16 "admin") [JsString.ofUtf16 "audit"]
    have p := flatten_one_parent (ε := ε) (JsString.ofUtf16 "manager")
      [JsString.ofUtf16 "approve"] grandparent _ g
    have c := flatten_one_parent (ε := ε) (JsString.ofUtf16 "clerk")
      [JsString.ofUtf16 "read"] parent _ p
    simpa using c
  · have g := names_leaf (ε := ε) (JsString.ofUtf16 "admin") [JsString.ofUtf16 "audit"]
    have p := names_one_parent (ε := ε) (JsString.ofUtf16 "manager")
      [JsString.ofUtf16 "approve"] grandparent _ g
    have c := names_one_parent (ε := ε) (JsString.ofUtf16 "clerk")
      [JsString.ofUtf16 "read"] parent _ p
    simpa using c

end TsLeanProofs.RolePermissions
