import TsLean
import TsLeanCorpus.External
import TsLeanCorpus.Apps.CombiningAlgorithms

/-!
# CombiningAlgorithms — proofs over the GENERATED corpus (T-P2-11b)

Theorems about the emitted `TsLeanCorpus.Apps.CombiningAlgorithms.{soloDecision,
batchDecide, denyOverrides, firstApplicable}` (INV-QD-017, INV-QD-016).

## Assumptions (named, never silent)

`denyOverrides`/`firstApplicable` call `Array.prototype.find` and
`batchDecide` calls `Array.prototype.map`; the facade does not model them, so
they are `opaque` in `TsLeanCorpus.External` and uninterpreted.  Theorems use
them ONLY through:

* `FindSpec` — `ext_es_ReadonlyArray_prototype_find` (instantiated at the
  rule record type) is `Array.prototype.find` (§23.1.3.9): first element whose
  callback returns true, callback faults propagate.
* `MapSpec` — `ext_es_ReadonlyArray_prototype_map` (instantiated at
  `string → Deny|Permit`) is `Array.prototype.map` (§23.1.3.21).

Rule `effect` is a `JsString`: the shape type does not restrict it to
Deny/Permit (tags collapse), so no theorem relies on the record's Lean type
for it; every statement quantifies over arbitrary strings.
-/

namespace TsLeanProofs.CombiningAlgorithms

open TsLean TsLeanCorpus.Apps.CombiningAlgorithms

/-- Reference semantics of `Array.prototype.find` over `JsResult`. -/
def findM {ε α : Type} : List α → (α → JsResult ε Bool) → JsResult ε (Option α)
  | [], _ => pure none
  | x :: xs, p => do
      let b ← p x
      if b then pure (some x) else findM xs p

/-- Reference semantics of `Array.prototype.map` over `JsResult`. -/
def mapM' {ε α β : Type} : List α → (α → JsResult ε β) → JsResult ε (List β)
  | [], _ => pure []
  | x :: xs, f => do
      let y ← f x
      let ys ← mapM' xs f
      pure (y :: ys)

/-- ASSUMPTION: `find` at the rule record type agrees with `findM`. -/
def FindSpec : Prop :=
  ∀ (xs : List Record_RecordAppliesEffect)
    (p : Record_RecordAppliesEffect → JsResult TslValue Bool),
    TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_find_97d8dff4 xs p = findM xs p

/-- ASSUMPTION: `map` at `string → Deny|Permit` agrees with `mapM'`. -/
def MapSpec : Prop :=
  ∀ (xs : List JsString) (f : JsString → JsResult TslValue Enum_EnumDenyPermit),
    TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_map_27d183f0 xs f = mapM' xs f

theorem findM_pure {ε α : Type} (xs : List α) (f : α → Bool) :
    findM (ε := ε) xs (fun x => pure (f x)) = pure (xs.find? f) := by
  induction xs with
  | nil => simp [findM]
  | cons x xs ih =>
    simp only [findM, pure_bind, List.find?_cons]
    cases f x <;> simp [ih]

theorem mapM'_pure {ε α β : Type} (xs : List α) (f : α → β) :
    mapM' (ε := ε) xs (fun x => pure (f x)) = pure (xs.map f) := by
  induction xs with
  | nil => simp [mapM']
  | cons x xs ih => simp [mapM', ih]

/-- The rule walk of `firstApplicable`, in closed form (all rule lists). -/
theorem firstApplicable_eq (hF : FindSpec) (rules : List Record_RecordAppliesEffect) :
    firstApplicable rules =
      pure (match rules.find? (fun r => r.applies) with
            | none => JsString.ofUtf16 "Deny"
            | some r => r.effect) := by
  have hF' : ∀ (xs : List Record_RecordAppliesEffect)
      (p : Record_RecordAppliesEffect → JsResult TslValue Bool),
      TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_find_97d8dff4 xs p = findM xs p := hF
  unfold firstApplicable
  simp only [hF', findM_pure]
  cases rules.find? (fun r => r.applies) <;> simp [Option.getDM]

/-- INV-QD-017, FirstApplicable's stopping condition: with an applying rule at
the head the walk decides with ITS effect and never consults the tail
(symbolic in the effect and the tail). -/
theorem first_applicable_stops_at_first (hF : FindSpec) (e : JsString)
    (tail : List Record_RecordAppliesEffect) :
    firstApplicable (({ applies := true, effect := e } : Record_RecordAppliesEffect) :: tail)
      = pure e := by
  rw [firstApplicable_eq hF]; simp

/-- The `denyOverrides` verdict in closed form. -/
theorem denyOverrides_eq (hF : FindSpec) (rules : List Record_RecordAppliesEffect) :
    denyOverrides rules =
      pure (if rules.any (fun r => r.applies && r.effect == JsString.ofUtf16 "Deny")
              then JsString.ofUtf16 "Deny"
            else if rules.any (fun r => r.applies) then JsString.ofUtf16 "Permit"
            else JsString.ofUtf16 "Deny") := by
  have hF' : ∀ (xs : List Record_RecordAppliesEffect)
      (p : Record_RecordAppliesEffect → JsResult TslValue Bool),
      TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_find_97d8dff4 xs p = findM xs p := hF
  unfold denyOverrides
  simp only [hF', findM_pure, pure_bind]
  simp [List.find?_isSome]
  by_cases h1 : ∃ x, x ∈ rules ∧ x.applies = true ∧ x.effect = JsString.ofUtf16 "Deny" <;>
    by_cases h2 : ∃ x, x ∈ rules ∧ x.applies = true <;> simp [h1, h2]

/-- INV-QD-017, DenyOverrides' stopping condition: with an applying Deny at the
head the verdict is Deny regardless of everything after it (symbolic tail). -/
theorem deny_overrides_stops_at_first_deny (hF : FindSpec)
    (tail : List Record_RecordAppliesEffect) :
    denyOverrides (({ applies := true, effect := JsString.ofUtf16 "Deny" } :
      Record_RecordAppliesEffect) :: tail) = pure (JsString.ofUtf16 "Deny") := by
  rw [denyOverrides_eq hF]; simp

/-- The fail-closed default carried into both algorithms: no rule denies. -/
theorem no_applying_rule_denies (hF : FindSpec) :
    firstApplicable [] = pure (JsString.ofUtf16 "Deny")
      ∧ denyOverrides [] = pure (JsString.ofUtf16 "Deny") := by
  exact ⟨by rw [firstApplicable_eq hF]; simp, by rw [denyOverrides_eq hF]; simp⟩

/-- Fail-closed, general form: if no rule applies, both algorithms deny. -/
theorem no_rule_applies_denies (hF : FindSpec) (rules : List Record_RecordAppliesEffect)
    (h : ∀ r ∈ rules, r.applies = false) :
    firstApplicable rules = pure (JsString.ofUtf16 "Deny")
      ∧ denyOverrides rules = pure (JsString.ofUtf16 "Deny") := by
  have h1 : rules.find? (fun r => r.applies) = none := by
    simp only [List.find?_eq_none]; intro x hx; simp [h x hx]
  have h2 : rules.any (fun r => r.applies) = false := by
    simp only [List.any_eq_false]; intro x hx; simp [h x hx]
  have h3 : rules.any (fun r => r.applies && r.effect == JsString.ofUtf16 "Deny") = false := by
    simp only [List.any_eq_false]; intro x hx; simp [h x hx]
  exact ⟨by rw [firstApplicable_eq hF, h1], by rw [denyOverrides_eq hF, h2, h3]; simp⟩

/-- INV-QD-017's cost-profile content as a witness: a Permit followed by an
applying Deny — FirstApplicable permits, DenyOverrides denies. -/
def permitRule : Record_RecordAppliesEffect := { applies := true, effect := JsString.ofUtf16 "Permit" }
def denyRule : Record_RecordAppliesEffect := { applies := true, effect := JsString.ofUtf16 "Deny" }

theorem algorithms_distinguish_permit_then_deny (hF : FindSpec) :
    firstApplicable [permitRule, denyRule] = pure (JsString.ofUtf16 "Permit")
      ∧ denyOverrides [permitRule, denyRule] = pure (JsString.ofUtf16 "Deny") := by
  exact ⟨first_applicable_stops_at_first hF _ [denyRule],
    by rw [denyOverrides_eq hF]; simp [permitRule, denyRule]⟩

/-- `soloDecision` is total and is the `admin` test. -/
theorem soloDecision_eq {ε : Type} (role : JsString) :
    (soloDecision role : JsResult ε Enum_EnumDenyPermit) =
      pure (if role == JsString.ofUtf16 "admin" then JsString.ofUtf16 "Permit"
            else JsString.ofUtf16 "Deny") := by
  unfold soloDecision; split <;> simp_all

/-- INV-QD-016: the batch decision is the pointwise map of the solo policy
(closed form for every role list). -/
theorem batchDecide_eq (hM : MapSpec) (roles : List JsString) :
    batchDecide roles = pure (roles.map fun r =>
      if r == JsString.ofUtf16 "admin" then JsString.ofUtf16 "Permit"
      else JsString.ofUtf16 "Deny") := by
  have hM' : ∀ (xs : List JsString) (f : JsString → JsResult TslValue Enum_EnumDenyPermit),
      TsLeanCorpus.External.ext_es_ReadonlyArray_prototype_map_27d183f0 xs f = mapM' xs f := hM
  unfold batchDecide
  simp only [hM', soloDecision_eq]
  exact mapM'_pure roles _

/-- INV-QD-016, per-element structure: the batch of a cons is the solo decision
of the head consed onto the batch of the tail. -/
theorem batch_cons_per_element (hM : MapSpec) (r : JsString) (rs : List JsString) :
    batchDecide (r :: rs) = (do
      let d ← (soloDecision r : JsResult TslValue Enum_EnumDenyPermit)
      let ds ← batchDecide rs
      pure (d :: ds)) := by
  rw [batchDecide_eq hM, batchDecide_eq hM, soloDecision_eq]; simp

/-- INV-QD-016, the mutation form: evaluating every element as the first
subject yields a different batch — refuted on a witness. -/
theorem batch_mutation_distinguished (hM : MapSpec) :
    batchDecide [JsString.ofUtf16 "admin", JsString.ofUtf16 "guest"]
        = pure [JsString.ofUtf16 "Permit", JsString.ofUtf16 "Deny"]
      ∧ batchDecide [JsString.ofUtf16 "admin", JsString.ofUtf16 "guest"]
          ≠ pure [JsString.ofUtf16 "Permit", JsString.ofUtf16 "Permit"] := by
  have e := batchDecide_eq hM [JsString.ofUtf16 "admin", JsString.ofUtf16 "guest"]
  have g : (JsString.ofUtf16 "guest" == JsString.ofUtf16 "admin") = false := by decide
  simp only [List.map_cons, List.map_nil, beq_self_eq_true, ite_true, g] at e
  refine ⟨by simpa using e, ?_⟩
  rw [e]
  intro h
  have h3 := congrArg ExceptT.run h
  have h4 := Except.ok.inj (Option.some.inj h3)
  have : (JsString.ofUtf16 "Deny" : JsString) ≠ JsString.ofUtf16 "Permit" := by decide
  simp at h4
  exact this (by simpa using h4)

end TsLeanProofs.CombiningAlgorithms
