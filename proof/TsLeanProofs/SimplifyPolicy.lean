import Lean.Elab.Tactic.RCases
import TsLean
import TsLeanCorpus.External
import TsLeanCorpus.Apps.SimplifyPolicy

/-!
# SimplifyPolicy — proofs over the GENERATED corpus (T-P2-11f)

Theorems about the emitted
`TsLeanCorpus.Apps.SimplifyPolicy.{flattenOneAllOf, flattenAllOf, flattenOneAnyOf,
flattenAnyOf, simplify}` (CCR-EL-088; fixtures/apps/simplify-policy.ts): the
recursive, unmemoized reformulation of qadi's `simplify`.

## What is emitted (read first)

* `Union_Policy` is a nominal mutually inductive union, one constructor per tag
  (`Union_Policy.tsTag` reads the tag from the constructor; the tag is the dispatch key of
  `simplify`, a named union, so the constructor IS the tag).  The nested records are
  `Record_PolicyAllOf {policies, fieldStrategy}` etc.
* `simplify` is a `partial_fixpoint` over `JsResult ε`, generic in the fault type `ε`.
  Lean exposes only the unfolding equation (`simplify.eq_1`) and fixpoint induction,
  no computation rule and no termination proof.  Everything here is derived from the
  unfolding equation and from strong induction on `sizeOf` (a Lean `Union_Policy` is a
  finite tree, so `simplify` DOES terminate on it: `simplify_total`; a cyclic JS object
  graph is not a Lean value and is out of the model).
* The children go through `TsLean.Array.mapM`/`TsLean.Array.flat` (the facade, T-P2-22):
  NO opaque external and NO hypothesis about externals is used in this file.
* `flattened.length === 1 ? flattened[0] : ...` is `JsNum.strictEq (.int len) (.int 1)`
  and `Array.getIndex … (.int 0)`; both are exact on an integer length, so no fault can
  occur: `simplify_total` proves `simplify` never faults on any input (the trailing
  `failModel .unsupported` after the 8-way tag dispatch is unreachable).
* `fieldStrategy` (an enum) is the coarse `JsString`; all facts are stated on field values.

## Divergences from the legacy theorems

* D1: the legacy `simplify` was a total pure Lean function on `Policy` (leaves carried a
  bare string).  The emitted one returns `JsResult ε _`, and the leaf records are
  `{ label : JsString }`.  Each legacy equation `simplify p = q` becomes
  `simplify p = pure q` (total and fault-free), proved for every `ε`.
* D2: the legacy leaf/`AllOf` smoke theorems were about one fixed leaf `"x"`/`"r"`; the
  leaf theorems here quantify over EVERY leaf record (`simplify_hasPermission`,
  `simplify_hasRole`), the concrete legacy statements are instances.
* D3: totality, effect/combining preservation, and the negative witnesses (different
  `fieldStrategy` is not absorbed) are new: the legacy note said full equivalence was left
  to the differential test.

## Conditional on realm assumption 6 (T-P3-11, CCR-EL-162)

The `Rules` case of `simplify` is `{ ...rule, condition: simplify(rule.condition) }`: a
spread, which JavaScript evaluates by copying `rule`'s OWN enumerable properties, while the
emitted Lean copies its declared fields (`{ rule with condition := … }`).  The two agree on
every input on which the declared fields of every value are own, enumerable data properties:
the sixth realm assumption of EL-COMP-007 §10, "declared properties are own, enumerable data
properties" (human gate H-12, option b).  Extraction records the reliance on
`simplify` itself (the TSIR assumption `a:realm.6.simplify.1`, located at the spread,
`fixtures/golden/tsir/manifest.json` `realmReliances`).  So the following 25 theorems, whose
subject is `simplify`, hold for the JavaScript `simplify` under realm assumption 6 (and the
other five, as every result here): `simplify_hasPermission`, `simplify_hasRole`,
`simplify_not_eq`, `simplify_labeled_eq`, `simplify_obliged_eq`, `simplify_rules_eq`,
`simplify_allOf_eq`, `simplify_anyOf_eq`, `simplify_total`, `simplify_not_of`,
`simplify_labeled_of`, `simplify_obliged_of`, `simplify_allOf_of`, `simplify_anyOf_of`,
`mapM_simplify_fixed`, `simplify_rules_preserves`, `simplify_leaf_smoke`,
`simplify_role_smoke`, `simplify_allof_singleton`, `simplify_flat_allof`,
`simplify_allof_flattens_nested`, `simplify_allof_different_strategy_kept`,
`simplify_allof_keeps_anyof_child`, `simplify_anyof_singleton`, `simplify_allof_empty`.
The other six (`flattenOneAllOf_eq`, `flattenOneAnyOf_eq`, `flattenAllOf_eq`,
`flattenAnyOf_eq`, `flattenOneAllOf_absorbs` and the generic `mapM_pure`) do not mention
`simplify`, whose `flatten…` helpers spread nothing, and do not depend on it.
As Lean statements nothing changes: they are about the emitted definitions, and the
assumption is what makes those definitions the model of the JavaScript.  The input it excludes
is an `Object.create` rule with an inherited `effect`, which the JavaScript spread drops
(`packages/front/test/ownership-exact.test.ts` runs it in Node).
-/

namespace TsLeanProofs.SimplifyPolicy

open TsLean TsLean.Spec TsLeanCorpus.Apps.SimplifyPolicy

/-- Text literal as the emitted code writes it. -/
abbrev lit (s : String) : JsString := JsString.ofUtf16 s

/-- A `HasPermission`/`HasRole` leaf carrying a label. -/
abbrev hp (s : JsString) : Union_Policy := Union_Policy.HasPermission { label := s }
abbrev hr (s : JsString) : Union_Policy := Union_Policy.HasRole { label := s }
/-- `allOf(policies, fieldStrategy)` / `anyOf(policies, fieldStrategy)` nodes. -/
abbrev ao (ps : List Union_Policy) (fs : JsString) : Union_Policy :=
  Union_Policy.AllOf { policies := ps, fieldStrategy := fs }
abbrev an (ps : List Union_Policy) (fs : JsString) : Union_Policy :=
  Union_Policy.AnyOf { policies := ps, fieldStrategy := fs }

/-! ## The per-tag unfoldings of `simplify` -/

theorem simplify_hasPermission {ε : Type} (v : Record_PolicyHasPermission) :
    (simplify (Union_Policy.HasPermission v) : JsResult ε Union_Policy) =
      pure (Union_Policy.HasPermission v) := by
  rw [simplify]
  simp (config := {decide := true}) [Union_Policy.tsTag, Union_Policy.tsAs_HasPermission, Option.getDM]

theorem simplify_hasRole {ε : Type} (v : Record_PolicyHasRole) :
    (simplify (Union_Policy.HasRole v) : JsResult ε Union_Policy) =
      pure (Union_Policy.HasRole v) := by
  rw [simplify]
  simp (config := {decide := true}) [Union_Policy.tsTag, Union_Policy.tsAs_HasRole, Option.getDM]

theorem simplify_not_eq {ε : Type} (v : Record_PolicyNot) :
    (simplify (Union_Policy.Not v) : JsResult ε Union_Policy) =
      (do let s ← simplify v.policy; pure (Union_Policy.Not { policy := s })) := by
  rw [simplify]
  simp (config := {decide := true}) [Union_Policy.tsTag, Union_Policy.tsAs_Not, Option.getDM]

theorem simplify_labeled_eq {ε : Type} (v : Record_PolicyLabeled) :
    (simplify (Union_Policy.Labeled v) : JsResult ε Union_Policy) =
      (do let s ← simplify v.policy
          pure (Union_Policy.Labeled { label := v.label, policy := s })) := by
  rw [simplify]
  simp (config := {decide := true}) [Union_Policy.tsTag, Union_Policy.tsAs_Labeled, Option.getDM]

theorem simplify_obliged_eq {ε : Type} (v : Record_PolicyObliged) :
    (simplify (Union_Policy.Obliged v) : JsResult ε Union_Policy) =
      (do let s ← simplify v.policy
          pure (Union_Policy.Obliged { obligation := v.obligation, policy := s })) := by
  rw [simplify]
  simp (config := {decide := true}) [Union_Policy.tsTag, Union_Policy.tsAs_Obliged, Option.getDM]

theorem simplify_rules_eq {ε : Type} (v : Record_PolicyRules) :
    (simplify (Union_Policy.Rules v) : JsResult ε Union_Policy) =
      (do let rs ← TsLean.Array.mapM (fun rule => do
              let s ← simplify rule.condition
              pure ({ rule with condition := s } : Record_PolicyRule)) v.rules
          pure (Union_Policy.Rules { rules := rs, combining := v.combining })) := by
  rw [simplify]
  simp (config := {decide := true}) [Union_Policy.tsTag, Union_Policy.tsAs_Rules, Option.getDM]

/-- The length-one collapse of `simplify`'s `AllOf`/`AnyOf` arms: a singleton is replaced
by its sole element, anything else is rebuilt (`allOf`/`anyOf` respectively via `mk`). -/
def collapse (mk : List Union_Policy → Union_Policy) : List Union_Policy → Union_Policy
  | [x] => x
  | fl => mk fl

/-- Closes the length-one collapse tail of the `AllOf`/`AnyOf` arms for a fixed flattened
list `fl` (`strictEq (.int len) (.int 1)` then `getIndex fl 0`): exact on integer lengths, so
no fault, and the result is `collapse`. -/
local macro "collapse_tail" fl:ident x:ident y:ident ys:ident : tactic =>
  `(tactic| (rcases $fl:ident with _ | ⟨$x, _ | ⟨$y, $ys⟩⟩
             · simp [Array.length, Array.getIndex, Array.canonicalIndex?, JsNum.strictEq, collapse] <;> rfl
             · simp [Array.length, Array.getIndex, Array.canonicalIndex?, JsNum.strictEq, collapse] <;> rfl
             · simp only [Array.length, JsNum.strictEq, pure_bind, List.length_cons, collapse]
               split
               · rename_i h
                 simp only [decide_eq_true_eq] at h
                 omega
               · rfl))

theorem simplify_allOf_eq {ε : Type} (v : Record_PolicyAllOf) :
    (simplify (Union_Policy.AllOf v) : JsResult ε Union_Policy) =
      (do let ss ← TsLean.Array.mapM (fun c => simplify c) v.policies
          let fl ← flattenAllOf ss v.fieldStrategy
          pure (collapse (fun fl => Union_Policy.AllOf { policies := fl, fieldStrategy := v.fieldStrategy }) fl)) := by
  rw [simplify]
  simp (config := {decide := true}) [Union_Policy.tsTag, Union_Policy.tsAs_AllOf, Option.getDM]
  refine bind_congr fun ss => bind_congr fun fl => ?_
  collapse_tail fl x y ys

theorem simplify_anyOf_eq {ε : Type} (v : Record_PolicyAnyOf) :
    (simplify (Union_Policy.AnyOf v) : JsResult ε Union_Policy) =
      (do let ss ← TsLean.Array.mapM (fun c => simplify c) v.policies
          let fl ← flattenAnyOf ss v.fieldStrategy
          pure (collapse (fun fl => Union_Policy.AnyOf { policies := fl, fieldStrategy := v.fieldStrategy }) fl)) := by
  rw [simplify]
  simp (config := {decide := true}) [Union_Policy.tsTag, Union_Policy.tsAs_AnyOf, Option.getDM]
  refine bind_congr fun ss => bind_congr fun fl => ?_
  collapse_tail fl x y ys

/-! ## The flatten helpers -/

/-- What `flattenOneAllOf child fs` returns: an `AllOf` child under the SAME
`fieldStrategy` contributes its own children, every other child (including an `AllOf`
under a different strategy) contributes itself. -/
def flattenOneAllOfSpec (fs : JsString) : Union_Policy → List Union_Policy
  | .AllOf v => if v.fieldStrategy = fs then v.policies else [.AllOf v]
  | c => [c]

/-- Same for `AnyOf`. -/
def flattenOneAnyOfSpec (fs : JsString) : Union_Policy → List Union_Policy
  | .AnyOf v => if v.fieldStrategy = fs then v.policies else [.AnyOf v]
  | c => [c]

theorem flattenOneAllOf_eq {ε : Type} (child : Union_Policy) (fs : JsString) :
    (flattenOneAllOf child fs : JsResult ε (List Union_Policy)) =
      pure (flattenOneAllOfSpec fs child) := by
  cases child with
  | AllOf v =>
    rw [flattenOneAllOf]
    by_cases h : v.fieldStrategy = fs <;>
      simp (config := {decide := true}) [Union_Policy.tsTag, Union_Policy.tsAs_AllOf, Option.getDM,
        flattenOneAllOfSpec, h]
  | _ =>
    rw [flattenOneAllOf]
    simp (config := {decide := true}) [Union_Policy.tsTag, flattenOneAllOfSpec]

theorem flattenOneAnyOf_eq {ε : Type} (child : Union_Policy) (fs : JsString) :
    (flattenOneAnyOf child fs : JsResult ε (List Union_Policy)) =
      pure (flattenOneAnyOfSpec fs child) := by
  cases child with
  | AnyOf v =>
    rw [flattenOneAnyOf]
    by_cases h : v.fieldStrategy = fs <;>
      simp (config := {decide := true}) [Union_Policy.tsTag, Union_Policy.tsAs_AnyOf, Option.getDM,
        flattenOneAnyOfSpec, h]
  | _ =>
    rw [flattenOneAnyOf]
    simp (config := {decide := true}) [Union_Policy.tsTag, flattenOneAnyOfSpec]

/-- `TsLean.Array.mapM` of a callback that always returns is `List.map`. -/
theorem mapM_pure {ε α β : Type} (g : α → β) :
    ∀ xs : List α, TsLean.Array.mapM (fun x => (pure (g x) : JsResult ε β)) xs = pure (xs.map g)
  | [] => by simp [TsLean.Array.mapM]
  | x :: xs => by simp [TsLean.Array.mapM, mapM_pure g xs]

theorem flattenAllOf_eq {ε : Type} (ps : List Union_Policy) (fs : JsString) :
    (flattenAllOf ps fs : JsResult ε (List Union_Policy)) =
      pure (ps.map (flattenOneAllOfSpec fs)).flatten := by
  unfold flattenAllOf
  simp only [flattenOneAllOf_eq]
  rw [mapM_pure (flattenOneAllOfSpec fs) ps]
  rfl

theorem flattenAnyOf_eq {ε : Type} (ps : List Union_Policy) (fs : JsString) :
    (flattenAnyOf ps fs : JsResult ε (List Union_Policy)) =
      pure (ps.map (flattenOneAnyOfSpec fs)).flatten := by
  unfold flattenAnyOf
  simp only [flattenOneAnyOf_eq]
  rw [mapM_pure (flattenOneAnyOfSpec fs) ps]
  rfl

/-! ## Totality: `simplify` never faults and always terminates on a Lean value -/

/-- `simplify` returns a value on EVERY `Union_Policy` (any fault type `ε`): the
trailing `failModel .unsupported` after the 8-way tag dispatch is unreachable and no
`Option.getDM`, `getIndex` or `strictEq` faults.  Strong induction on `sizeOf`, because
`partial_fixpoint` gives no termination proof.  (A cyclic JS object graph is not a
Lean value; there the JS function does not terminate, which this theorem does not
claim to cover.) -/
theorem simplify_total {ε : Type} (p : Union_Policy) :
    ∃ q, (simplify p : JsResult ε Union_Policy) = pure q := by
  have key : ∀ n : Nat, ∀ p : Union_Policy, sizeOf p = n →
      ∃ q, (simplify p : JsResult ε Union_Policy) = pure q := by
    intro n
    induction n using Nat.strongRecOn with
    | _ n ih =>
      intro p hp
      cases p with
      | HasPermission v => exact ⟨_, simplify_hasPermission v⟩
      | HasRole v => exact ⟨_, simplify_hasRole v⟩
      | Not v =>
        obtain ⟨s, hs⟩ := ih (sizeOf v.policy) (by subst hp; cases v; simp; omega) v.policy rfl
        exact ⟨_, by rw [simplify_not_eq, hs]; rfl⟩
      | Labeled v =>
        obtain ⟨s, hs⟩ := ih (sizeOf v.policy) (by subst hp; cases v; simp; omega) v.policy rfl
        exact ⟨_, by rw [simplify_labeled_eq, hs]; rfl⟩
      | Obliged v =>
        obtain ⟨s, hs⟩ := ih (sizeOf v.policy) (by subst hp; cases v; simp; omega) v.policy rfl
        exact ⟨_, by rw [simplify_obliged_eq, hs]; rfl⟩
      | Rules v =>
        obtain ⟨rs, hrs⟩ := mapM_total (fun rule => (do
              let s ← simplify rule.condition
              pure ({ rule with condition := s } : Record_PolicyRule) : JsResult ε Record_PolicyRule))
            v.rules (by
          intro r hr
          have hlt : sizeOf r.condition < n := by
            subst hp
            cases v with
            | mk rs cb =>
              have := List.sizeOf_lt_of_mem hr
              cases r with
              | mk c e => simp at *; omega
          obtain ⟨s, hs⟩ := ih _ hlt r.condition rfl
          exact ⟨_, by simp only [hs]; rfl⟩)
        exact ⟨_, by rw [simplify_rules_eq, hrs]; rfl⟩
      | AllOf v =>
        obtain ⟨ss, hss⟩ := mapM_total (fun c => (simplify c : JsResult ε Union_Policy)) v.policies (by
          intro c hc
          have hlt : sizeOf c < n := by
            subst hp
            cases v with
            | mk ps fs =>
              have := List.sizeOf_lt_of_mem hc
              simp at this ⊢; omega
          exact ih _ hlt c rfl)
        exact ⟨_, by rw [simplify_allOf_eq, hss, pure_bind, flattenAllOf_eq]; rfl⟩
      | AnyOf v =>
        obtain ⟨ss, hss⟩ := mapM_total (fun c => (simplify c : JsResult ε Union_Policy)) v.policies (by
          intro c hc
          have hlt : sizeOf c < n := by
            subst hp
            cases v with
            | mk ps fs =>
              have := List.sizeOf_lt_of_mem hc
              simp at this ⊢; omega
          exact ih _ hlt c rfl)
        exact ⟨_, by rw [simplify_anyOf_eq, hss, pure_bind, flattenAnyOf_eq]; rfl⟩
  exact key _ p rfl

/-! ## Composition laws (never-lost structure) -/

theorem simplify_not_of {ε : Type} (v : Record_PolicyNot) (q : Union_Policy)
    (h : (simplify v.policy : JsResult ε Union_Policy) = pure q) :
    (simplify (Union_Policy.Not v) : JsResult ε Union_Policy) =
      pure (Union_Policy.Not { policy := q }) := by
  rw [simplify_not_eq, h]; rfl

/-- `Labeled` keeps its label and simplifies only the body. -/
theorem simplify_labeled_of {ε : Type} (v : Record_PolicyLabeled) (q : Union_Policy)
    (h : (simplify v.policy : JsResult ε Union_Policy) = pure q) :
    (simplify (Union_Policy.Labeled v) : JsResult ε Union_Policy) =
      pure (Union_Policy.Labeled { label := v.label, policy := q }) := by
  rw [simplify_labeled_eq, h]; rfl

/-- `Obliged` keeps its obligation and simplifies only the body. -/
theorem simplify_obliged_of {ε : Type} (v : Record_PolicyObliged) (q : Union_Policy)
    (h : (simplify v.policy : JsResult ε Union_Policy) = pure q) :
    (simplify (Union_Policy.Obliged v) : JsResult ε Union_Policy) =
      pure (Union_Policy.Obliged { obligation := v.obligation, policy := q }) := by
  rw [simplify_obliged_eq, h]; rfl

/-- The `AllOf` arm given the simplified children `ss`: flatten under the SAME strategy,
then collapse a singleton. -/
theorem simplify_allOf_of {ε : Type} (v : Record_PolicyAllOf) (ss : List Union_Policy)
    (h : TsLean.Array.mapM (fun c => (simplify c : JsResult ε Union_Policy)) v.policies = pure ss) :
    (simplify (Union_Policy.AllOf v) : JsResult ε Union_Policy) =
      pure (collapse (fun fl => Union_Policy.AllOf { policies := fl, fieldStrategy := v.fieldStrategy })
        (ss.map (flattenOneAllOfSpec v.fieldStrategy)).flatten) := by
  rw [simplify_allOf_eq, h, pure_bind, flattenAllOf_eq]; rfl

theorem simplify_anyOf_of {ε : Type} (v : Record_PolicyAnyOf) (ss : List Union_Policy)
    (h : TsLean.Array.mapM (fun c => (simplify c : JsResult ε Union_Policy)) v.policies = pure ss) :
    (simplify (Union_Policy.AnyOf v) : JsResult ε Union_Policy) =
      pure (collapse (fun fl => Union_Policy.AnyOf { policies := fl, fieldStrategy := v.fieldStrategy })
        (ss.map (flattenOneAnyOfSpec v.fieldStrategy)).flatten) := by
  rw [simplify_anyOf_eq, h, pure_bind, flattenAnyOf_eq]; rfl

/-- If every element is a `simplify` fixed point, `mapM simplify` returns the list itself. -/
theorem mapM_simplify_fixed {ε : Type} :
    ∀ xs : List Union_Policy, (∀ x ∈ xs, (simplify x : JsResult ε Union_Policy) = pure x) →
      TsLean.Array.mapM (fun c => (simplify c : JsResult ε Union_Policy)) xs = pure xs
  | [], _ => by simp [TsLean.Array.mapM]
  | x :: xs, h => by
    have hx := h x (by simp)
    have hxs := mapM_simplify_fixed xs (fun y hy => h y (by simp [hy]))
    simp [TsLean.Array.mapM, hx, hxs]

/-- Simplifying rules never changes an effect or the combining algorithm, and keeps the
rule count and order: the security-relevant part of the rewrite (only the conditions are
rewritten). -/
theorem simplify_rules_preserves {ε : Type} (v : Record_PolicyRules) (r : Union_Policy)
    (h : (simplify (Union_Policy.Rules v) : JsResult ε Union_Policy) = pure r) :
    ∃ rs : List Record_PolicyRule, r = Union_Policy.Rules { rules := rs, combining := v.combining } ∧
      Pw (fun a b => b.effect = a.effect ∧ (simplify a.condition : JsResult ε Union_Policy) = pure b.condition)
        v.rules rs := by
  rw [simplify_rules_eq] at h
  obtain ⟨rs, hrs, h2⟩ := (bind_eq_pure_iff _ _ _).1 h
  have hr := (pure_inj).1 h2
  refine ⟨rs, hr.symm, ?_⟩
  refine (mapM_eq_pure _ _ _ hrs).imp ?_
  intro a b hab
  obtain ⟨s, hs, hb⟩ := (bind_eq_pure_iff _ _ _).1 hab
  have := (pure_inj).1 hb
  subst this
  exact ⟨rfl, hs⟩

/-! ## The legacy theorems -/

/-- A `HasPermission` leaf is unchanged (legacy `simplify_leaf_smoke`, now an instance of
the statement for EVERY leaf, `simplify_hasPermission`). -/
theorem simplify_leaf_smoke {ε : Type} :
    (simplify (hp (lit "x")) : JsResult ε Union_Policy) = pure (hp (lit "x")) :=
  simplify_hasPermission _

/-- A `HasRole` leaf is unchanged (legacy `simplify_role_smoke`). -/
theorem simplify_role_smoke {ε : Type} :
    (simplify (hr (lit "r")) : JsResult ε Union_Policy) = pure (hr (lit "r")) :=
  simplify_hasRole _

/-- `flattenOneAllOf` absorbs an `AllOf` child sharing the SAME `fieldStrategy` into its
own children list (legacy `flattenOneAllOf_absorbs`), quantified over any child list and
strategy. -/
theorem flattenOneAllOf_absorbs {ε : Type} (children : List Union_Policy) (fs : JsString) :
    (flattenOneAllOf (ao children fs) fs : JsResult ε (List Union_Policy)) = pure children := by
  rw [flattenOneAllOf_eq]
  simp [flattenOneAllOfSpec]

/-- A singleton `AllOf` collapses to its own sole child (legacy
`simplify_allof_singleton`). -/
theorem simplify_allof_singleton {ε : Type} :
    (simplify (ao [hp (lit "x")] (lit "Union")) : JsResult ε Union_Policy) =
      pure (hp (lit "x")) := by
  rw [simplify_allOf_of _ [hp (lit "x")]
    (mapM_simplify_fixed _ (by simp [simplify_hasPermission]))]
  simp [flattenOneAllOfSpec, collapse]

/-- `simplify` of the flat `allOf([x, y], "Union")` is itself (helper of the nested
witness; `x` a permission leaf, `y` a role leaf). -/
theorem simplify_flat_allof {ε : Type} (fs : JsString) :
    (simplify (ao [hp (lit "x"), hr (lit "y")] fs) : JsResult ε Union_Policy) =
      pure (ao [hp (lit "x"), hr (lit "y")] fs) := by
  rw [simplify_allOf_of _ [hp (lit "x"), hr (lit "y")]
    (mapM_simplify_fixed _ (by simp [simplify_hasPermission, simplify_hasRole]))]
  simp [flattenOneAllOfSpec, collapse]

/-- `simplify`'s own reason to exist: a nested `AllOf` under the SAME `fieldStrategy` is
absorbed into its parent (legacy `simplify_allof_flattens_nested`). -/
theorem simplify_allof_flattens_nested {ε : Type} :
    (simplify (ao [ao [hp (lit "x"), hr (lit "y")] (lit "Union")] (lit "Union")) :
        JsResult ε Union_Policy) =
      pure (ao [hp (lit "x"), hr (lit "y")] (lit "Union")) := by
  rw [simplify_allOf_of _ [ao [hp (lit "x"), hr (lit "y")] (lit "Union")]
    (mapM_simplify_fixed _ (by simpa using simplify_flat_allof (ε := ε) (lit "Union")))]
  simp [flattenOneAllOfSpec, collapse]

/-! ## What the legacy theorems could not say -/

/-- Negative witness (the strategy premise of the absorption is necessary): a nested
`AllOf` under a DIFFERENT `fieldStrategy` is NOT absorbed. -/
theorem simplify_allof_different_strategy_kept {ε : Type} :
    (simplify (ao [ao [hp (lit "x"), hr (lit "y")] (lit "First"), hp (lit "z")] (lit "Union")) :
        JsResult ε Union_Policy) =
      pure (ao [ao [hp (lit "x"), hr (lit "y")] (lit "First"), hp (lit "z")] (lit "Union")) := by
  rw [simplify_allOf_of _ [ao [hp (lit "x"), hr (lit "y")] (lit "First"), hp (lit "z")]
    (mapM_simplify_fixed _ (by
      simp [simplify_hasPermission]
      exact simplify_flat_allof (ε := ε) (lit "First")))]
  have hne : ¬ (lit "First" = lit "Union") := by decide
  simp [flattenOneAllOfSpec, collapse, hne]

/-- An `AnyOf` child is never absorbed by an `AllOf` parent (different constructor,
whatever the strategy): the parent keeps it as an ordinary child. -/
theorem simplify_allof_keeps_anyof_child {ε : Type} :
    (simplify (ao [an [hp (lit "x"), hr (lit "y")] (lit "Union"), hp (lit "z")] (lit "Union")) :
        JsResult ε Union_Policy) =
      pure (ao [an [hp (lit "x"), hr (lit "y")] (lit "Union"), hp (lit "z")] (lit "Union")) := by
  have h3 : (simplify (an [hp (lit "x"), hr (lit "y")] (lit "Union")) : JsResult ε Union_Policy) =
      pure (an [hp (lit "x"), hr (lit "y")] (lit "Union")) := by
    rw [simplify_anyOf_of _ [hp (lit "x"), hr (lit "y")]
      (mapM_simplify_fixed _ (by simp [simplify_hasPermission, simplify_hasRole]))]
    simp [flattenOneAnyOfSpec, collapse]
  rw [simplify_allOf_of _ [an [hp (lit "x"), hr (lit "y")] (lit "Union"), hp (lit "z")]
    (mapM_simplify_fixed _ (by simp [h3, simplify_hasPermission]))]
  simp [flattenOneAllOfSpec, collapse]

/-- The `AnyOf` twin of the singleton collapse: a one-element `AnyOf` is its sole child. -/
theorem simplify_anyof_singleton {ε : Type} :
    (simplify (an [hr (lit "r")] (lit "Union")) : JsResult ε Union_Policy) = pure (hr (lit "r")) := by
  rw [simplify_anyOf_of _ [hr (lit "r")]
    (mapM_simplify_fixed _ (by simp [simplify_hasRole]))]
  simp [flattenOneAnyOfSpec, collapse]

/-- An empty `AllOf` stays an empty `AllOf` (no length-one collapse, no fault): the
degenerate case of the arm. -/
theorem simplify_allof_empty {ε : Type} (fs : JsString) :
    (simplify (ao [] fs) : JsResult ε Union_Policy) = pure (ao [] fs) := by
  rw [simplify_allOf_of _ [] (by simp [TsLean.Array.mapM])]
  simp [collapse]

end TsLeanProofs.SimplifyPolicy
