import TsLean
import TsLeanCorpus.Apps.CombiningAlgorithms

/-!
# CombiningAlgorithms — proofs over the GENERATED corpus (T-P2-11b)

Theorems about the emitted `TsLeanCorpus.Apps.CombiningAlgorithms.{soloDecision,
batchDecide, denyOverrides, firstApplicable}` (INV-QD-017, INV-QD-016).

## Assumptions (named, never silent)

None.  `denyOverrides`/`firstApplicable` call `Array.prototype.find` and
`batchDecide` calls `Array.prototype.map`; since T-P2-22 they are the monadic
facade `TsLean.Array.findM` / `TsLean.Array.mapM` (before it, opaque externals
and the hypotheses `FindSpec` and `MapSpec`; what those assumed is the
definition of the facade forms, see `findM_pure` and `mapM_pure`).  The emitted
functions no longer throw, so they are generic in the fault type `ε` and the
theorems are stated for every `ε` (the old statements were the instance
`ε := TslValue`).

Rule `effect` is a `JsString`: the shape type does not restrict it to
Deny/Permit (tags collapse), so no theorem relies on the record's Lean type
for it; every statement quantifies over arbitrary strings.
-/

namespace TsLeanProofs.CombiningAlgorithms

open TsLean TsLeanCorpus.Apps.CombiningAlgorithms

/-- `TsLean.Array.findM` (the emitted `find`) on a total pure predicate is `List.find?`. -/
theorem findM_pure {ε α : Type} (xs : List α) (f : α → Bool) :
    TsLean.Array.findM (ε := ε) (fun x => pure (f x)) xs = pure (xs.find? f) := by
  induction xs with
  | nil => simp [TsLean.Array.findM]
  | cons x xs ih =>
    simp only [TsLean.Array.findM, pure_bind, List.find?_cons]
    cases f x <;> simp [ih]

/-- `TsLean.Array.mapM` (the emitted `map`) on a total pure callback is `List.map`. -/
theorem mapM_pure {ε α β : Type} (xs : List α) (f : α → β) :
    TsLean.Array.mapM (ε := ε) (fun x => pure (f x)) xs = pure (xs.map f) := by
  induction xs with
  | nil => simp [TsLean.Array.mapM]
  | cons x xs ih => simp [TsLean.Array.mapM, ih]

/-- The rule walk of `firstApplicable`, in closed form (all rule lists). -/
theorem firstApplicable_eq {ε : Type} (rules : List Record_Rule) :
    (firstApplicable rules : JsResult ε Enum_EnumDenyPermit) =
      pure (match rules.find? (fun r => r.applies) with
            | none => JsString.ofUtf16 "Deny"
            | some r => r.effect) := by
  unfold firstApplicable
  simp only [findM_pure]
  cases rules.find? (fun r => r.applies) <;> simp [Option.getDM]

/-- INV-QD-017, FirstApplicable's stopping condition: with an applying rule at
the head the walk decides with ITS effect and never consults the tail
(symbolic in the effect and the tail). -/
theorem first_applicable_stops_at_first {ε : Type} (e : JsString)
    (tail : List Record_Rule) :
    (firstApplicable (({ applies := true, effect := e } : Record_Rule) :: tail)
      : JsResult ε Enum_EnumDenyPermit) = pure e := by
  rw [firstApplicable_eq]; simp

/-- The `denyOverrides` verdict in closed form. -/
theorem denyOverrides_eq {ε : Type} (rules : List Record_Rule) :
    (denyOverrides rules : JsResult ε Enum_EnumDenyPermit) =
      pure (if rules.any (fun r => r.applies && r.effect == JsString.ofUtf16 "Deny")
              then JsString.ofUtf16 "Deny"
            else if rules.any (fun r => r.applies) then JsString.ofUtf16 "Permit"
            else JsString.ofUtf16 "Deny") := by
  unfold denyOverrides
  simp only [findM_pure, pure_bind]
  simp [List.find?_isSome]
  by_cases h1 : ∃ x, x ∈ rules ∧ x.applies = true ∧ x.effect = JsString.ofUtf16 "Deny" <;>
    by_cases h2 : ∃ x, x ∈ rules ∧ x.applies = true <;> simp [h1, h2]

/-- INV-QD-017, DenyOverrides' stopping condition: with an applying Deny at the
head the verdict is Deny regardless of everything after it (symbolic tail). -/
theorem deny_overrides_stops_at_first_deny {ε : Type}
    (tail : List Record_Rule) :
    (denyOverrides (({ applies := true, effect := JsString.ofUtf16 "Deny" } :
      Record_Rule) :: tail) : JsResult ε Enum_EnumDenyPermit) = pure (JsString.ofUtf16 "Deny") := by
  rw [denyOverrides_eq]; simp

/-- The fail-closed default carried into both algorithms: no rule denies. -/
theorem no_applying_rule_denies {ε : Type} :
    (firstApplicable [] : JsResult ε Enum_EnumDenyPermit) = pure (JsString.ofUtf16 "Deny")
      ∧ (denyOverrides [] : JsResult ε Enum_EnumDenyPermit) = pure (JsString.ofUtf16 "Deny") := by
  exact ⟨by rw [firstApplicable_eq]; simp, by rw [denyOverrides_eq]; simp⟩

/-- Fail-closed, general form: if no rule applies, both algorithms deny. -/
theorem no_rule_applies_denies {ε : Type} (rules : List Record_Rule)
    (h : ∀ r ∈ rules, r.applies = false) :
    (firstApplicable rules : JsResult ε Enum_EnumDenyPermit) = pure (JsString.ofUtf16 "Deny")
      ∧ (denyOverrides rules : JsResult ε Enum_EnumDenyPermit) = pure (JsString.ofUtf16 "Deny") := by
  have h1 : rules.find? (fun r => r.applies) = none := by
    simp only [List.find?_eq_none]; intro x hx; simp [h x hx]
  have h2 : rules.any (fun r => r.applies) = false := by
    simp only [List.any_eq_false]; intro x hx; simp [h x hx]
  have h3 : rules.any (fun r => r.applies && r.effect == JsString.ofUtf16 "Deny") = false := by
    simp only [List.any_eq_false]; intro x hx; simp [h x hx]
  exact ⟨by rw [firstApplicable_eq, h1], by rw [denyOverrides_eq, h2, h3]; simp⟩

/-- INV-QD-017's cost-profile content as a witness: a Permit followed by an
applying Deny — FirstApplicable permits, DenyOverrides denies. -/
def permitRule : Record_Rule := { applies := true, effect := JsString.ofUtf16 "Permit" }
def denyRule : Record_Rule := { applies := true, effect := JsString.ofUtf16 "Deny" }

theorem algorithms_distinguish_permit_then_deny {ε : Type} :
    (firstApplicable [permitRule, denyRule] : JsResult ε Enum_EnumDenyPermit)
        = pure (JsString.ofUtf16 "Permit")
      ∧ (denyOverrides [permitRule, denyRule] : JsResult ε Enum_EnumDenyPermit)
        = pure (JsString.ofUtf16 "Deny") := by
  exact ⟨first_applicable_stops_at_first _ [denyRule],
    by rw [denyOverrides_eq]; simp [permitRule, denyRule]⟩

/-- `soloDecision` is total and is the `admin` test. -/
theorem soloDecision_eq {ε : Type} (role : JsString) :
    (soloDecision role : JsResult ε Enum_EnumDenyPermit) =
      pure (if role == JsString.ofUtf16 "admin" then JsString.ofUtf16 "Permit"
            else JsString.ofUtf16 "Deny") := by
  unfold soloDecision; split <;> simp_all

/-- INV-QD-016: the batch decision is the pointwise map of the solo policy
(closed form for every role list). -/
theorem batchDecide_eq {ε : Type} (roles : List JsString) :
    (batchDecide roles : JsResult ε (List Enum_EnumDenyPermit)) = pure (roles.map fun r =>
      if r == JsString.ofUtf16 "admin" then JsString.ofUtf16 "Permit"
      else JsString.ofUtf16 "Deny") := by
  unfold batchDecide
  simp only [soloDecision_eq]
  exact mapM_pure roles _

/-- INV-QD-016, per-element structure: the batch of a cons is the solo decision
of the head consed onto the batch of the tail. -/
theorem batch_cons_per_element {ε : Type} (r : JsString) (rs : List JsString) :
    (batchDecide (r :: rs) : JsResult ε (List Enum_EnumDenyPermit)) = (do
      let d ← (soloDecision r : JsResult ε Enum_EnumDenyPermit)
      let ds ← batchDecide rs
      pure (d :: ds)) := by
  rw [batchDecide_eq, batchDecide_eq, soloDecision_eq]; simp

/-- INV-QD-016, the mutation form: evaluating every element as the first
subject yields a different batch — refuted on a witness. -/
theorem batch_mutation_distinguished {ε : Type} :
    (batchDecide [JsString.ofUtf16 "admin", JsString.ofUtf16 "guest"]
        : JsResult ε (List Enum_EnumDenyPermit))
        = pure [JsString.ofUtf16 "Permit", JsString.ofUtf16 "Deny"]
      ∧ (batchDecide [JsString.ofUtf16 "admin", JsString.ofUtf16 "guest"]
          : JsResult ε (List Enum_EnumDenyPermit))
          ≠ pure [JsString.ofUtf16 "Permit", JsString.ofUtf16 "Permit"] := by
  have e := batchDecide_eq (ε := ε) [JsString.ofUtf16 "admin", JsString.ofUtf16 "guest"]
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
