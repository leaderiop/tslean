import TsLean
import TsLeanCorpus.External
import TsLeanCorpus.Apps.RulePolicyMutual

/-!
# RulePolicyMutual — proofs over the GENERATED corpus (T-P2-19)

Statements over the emitted `TsLeanCorpus.Apps.RulePolicyMutual.{hasRole, not,
allOf, rules, makeRule, ruleEffect, isRules, ruleCount}`, the mutual
`Union_Policy` inductive (constructors `HasRole | Not | AllOf | Rules`) and the
structures `Record_Rule`, `Record_PolicyRules`, ….

## What is proved and how tag facts are stated

* None of the eight functions is recursive, so there is no `partial_fixpoint`
  here; the equations are `rfl`/`simp` after unfolding.  No external is called
  (`length` is `TsLean.Array.length`, the facade), so **no hypothesis** is used.
* The tag is a real constructor: the TS `_tag` test is `Union_Policy.tsTag p == "Rules"`,
  and every tag fact below goes through `tsTag`/the constructors, never through
  a record's Lean type (the shapes are coarse; `Record_PolicyHasRole` is the
  shared shape `Shape_role_78e75285`).
* The functions return `JsResult ε _`.  The legacy statements about the pure
  value `f (g x) = y` become `g x >>= f = pure y` (composition in the monad) and,
  more directly, `f v = pure y` on the constructed value.
* `ruleCount` reads a `List Record_Rule` field through
  `(Union_Policy.tsAs_Rules p).getDM failModel`; `ruleCount_eq` shows the
  `failModel` branch never fires (the tag test guarantees `some`).
* `ruleCount` returns a `JsNum` (`length` is `JsNum.int`); no 2^53 side condition
  arises in this model.
-/

namespace TsLeanProofs.RulePolicyMutual

open TsLean TsLeanCorpus.Apps.RulePolicyMutual

/-- `_tag` of each constructor, as the emitted helper computes it. -/
theorem tsTag_HasRole (v) : Union_Policy.tsTag (.HasRole v) = JsString.ofUtf16 "HasRole" := rfl
theorem tsTag_Not (v) : Union_Policy.tsTag (.Not v) = JsString.ofUtf16 "Not" := rfl
theorem tsTag_AllOf (v) : Union_Policy.tsTag (.AllOf v) = JsString.ofUtf16 "AllOf" := rfl
theorem tsTag_Rules (v) : Union_Policy.tsTag (.Rules v) = JsString.ofUtf16 "Rules" := rfl

/-- The tags differ from `"Rules"` (so a `_tag ==` test picks one variant). -/
theorem tags_distinct :
    JsString.ofUtf16 "HasRole" ≠ JsString.ofUtf16 "Rules" ∧
    JsString.ofUtf16 "Not" ≠ JsString.ofUtf16 "Rules" ∧
    JsString.ofUtf16 "AllOf" ≠ JsString.ofUtf16 "Rules" := by
  refine ⟨?_, ?_, ?_⟩ <;> decide

/-! ## Constructors -/

/-- The constructors build the intended variant (field values). -/
theorem hasRole_eq {ε : Type} (role : JsString) :
    hasRole (ε := ε) role = pure (Union_Policy.HasRole ⟨role⟩) := rfl

theorem not_eq {ε : Type} (p : Union_Policy) :
    not (ε := ε) p = pure (Union_Policy.Not ⟨p⟩) := rfl

theorem allOf_eq {ε : Type} (ps : List Union_Policy) :
    allOf (ε := ε) ps = pure (Union_Policy.AllOf ⟨ps⟩) := rfl

theorem rules_eq {ε : Type} (rs : List Record_Rule) :
    rules (ε := ε) rs = pure (Union_Policy.Rules ⟨rs⟩) := rfl

theorem makeRule_eq {ε : Type} (c : Union_Policy) (e : Enum_EnumDenyPermit) :
    makeRule (ε := ε) c e = pure { condition := c, effect := e } := rfl

/-! ## The legacy theorems -/

/-- Legacy `ruleEffect_makeRule`: reading the effect of a freshly built rule
gives the effect back (the record now has both fields, T-P0-29). -/
theorem ruleEffect_makeRule {ε : Type} (c : Union_Policy) (e : Enum_EnumDenyPermit) :
    (makeRule (ε := ε) c e >>= ruleEffect) = pure e := rfl

/-- The `Rule` built by `makeRule` keeps its condition too (the field the old
T-P0-28 obstacle dropped). -/
theorem makeRule_condition {ε : Type} (c : Union_Policy) (e : Enum_EnumDenyPermit) :
    (makeRule (ε := ε) c e >>= fun r => pure r.condition) = pure c := rfl

/-- Closed form of `isRules`: true exactly on the `Rules` variant, for every policy. -/
theorem isRules_eq {ε : Type} (p : Union_Policy) :
    isRules (ε := ε) p = pure (match p with | .Rules _ => true | _ => false) := by
  obtain ⟨h1, h2, h3⟩ := tags_distinct
  cases p <;> simp [isRules, Union_Policy.tsTag, h1, h2, h3]

/-- Legacy `isRules_true`. -/
theorem isRules_true {ε : Type} (rs : List Record_Rule) :
    (rules (ε := ε) rs >>= isRules) = pure true := by
  rw [rules_eq, pure_bind, isRules_eq]

/-- Legacy `isRules_hasRole`. -/
theorem isRules_hasRole {ε : Type} (role : JsString) :
    (hasRole (ε := ε) role >>= isRules) = pure false := by
  rw [hasRole_eq, pure_bind, isRules_eq]

/-- Legacy `isRules_not`. -/
theorem isRules_not {ε : Type} (p : Union_Policy) :
    (not (ε := ε) p >>= isRules) = pure false := by
  rw [not_eq, pure_bind, isRules_eq]

/-- `isRules` also rejects `AllOf` (not in the legacy file; completes the table). -/
theorem isRules_allOf {ε : Type} (ps : List Union_Policy) :
    (allOf (ε := ε) ps >>= isRules) = pure false := by
  rw [allOf_eq, pure_bind, isRules_eq]

/-- `isRules p` is `pure true` iff `p` is a `Rules` value (tag fact through the constructor). -/
theorem isRules_iff {ε : Type} (p : Union_Policy) :
    isRules (ε := ε) p = pure true ↔ ∃ v, p = .Rules v := by
  rw [isRules_eq]
  cases p <;> simp <;> (intro h; have := congrArg TsLean.run h; simp at this)

/-- Closed form of `ruleCount`; shows the `getDM failModel` never fires. -/
theorem ruleCount_eq {ε : Type} (p : Union_Policy) :
    ruleCount (ε := ε) p =
      pure (match p with
        | .Rules v => TsLean.JsNum.int (v.rules.length : Int)
        | _ => TsLean.JsNum.int 0) := by
  obtain ⟨h1, h2, h3⟩ := tags_distinct
  cases p <;> simp [ruleCount, Union_Policy.tsTag, Union_Policy.tsAs_Rules, h1, h2, h3,
    TsLean.Array.length]

/-- Legacy `ruleCount_empty`. -/
theorem ruleCount_empty {ε : Type} :
    (rules (ε := ε) [] >>= ruleCount) = pure (TsLean.JsNum.int 0) := by
  rw [rules_eq, pure_bind, ruleCount_eq]; rfl

/-- Legacy `ruleCount_hasRole`. -/
theorem ruleCount_hasRole {ε : Type} (role : JsString) :
    (hasRole (ε := ε) role >>= ruleCount) = pure (TsLean.JsNum.int 0) := by
  rw [hasRole_eq, pure_bind, ruleCount_eq]

/-- Legacy `ruleCount_matches_length`: `ruleCount (rules rs)` is `rs.length`, for
every list of rules (`JsNum.int` of the length). -/
theorem ruleCount_matches_length {ε : Type} (rs : List Record_Rule) :
    (rules (ε := ε) rs >>= ruleCount) = pure (TsLean.JsNum.int (rs.length : Int)) := by
  rw [rules_eq, pure_bind, ruleCount_eq]

/-- Legacy `nested_rule_policy_cycle`: a `Rule` embedding a `Rules` policy
embedding another `Rule`, two levels through the mutual cycle; the outer
`ruleCount` is `1`. -/
theorem nested_rule_policy_cycle {ε : Type} (innerCondition : Union_Policy) :
    (do
      let inner ← makeRule (ε := ε) innerCondition (JsString.ofUtf16 "Permit")
      let innerPolicy ← rules (ε := ε) [inner]
      let outer ← makeRule (ε := ε) innerPolicy (JsString.ofUtf16 "Deny")
      let outerPolicy ← rules (ε := ε) [outer]
      ruleCount (ε := ε) outerPolicy) = pure (TsLean.JsNum.int 1) := by
  simp only [makeRule_eq, rules_eq, pure_bind]
  rw [ruleCount_eq]; rfl

/-- The nested rule really carries the inner policy as its condition (the cycle
round-trips through both sides, not only the count). -/
theorem nested_rule_policy_roundtrip {ε : Type} (innerCondition : Union_Policy) :
    (do
      let inner ← makeRule (ε := ε) innerCondition (JsString.ofUtf16 "Permit")
      let innerPolicy ← rules (ε := ε) [inner]
      let outer ← makeRule (ε := ε) innerPolicy (JsString.ofUtf16 "Deny")
      isRules (ε := ε) outer.condition) = pure true := by
  simp only [makeRule_eq, rules_eq, pure_bind]
  rw [isRules_eq]

end TsLeanProofs.RulePolicyMutual
