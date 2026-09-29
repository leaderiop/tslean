import TsLean
import TsLeanCorpus.External
import TsLeanCorpus.Apps.PolicyHistoryOptions

/-!
# PolicyHistoryOptions — proofs over the GENERATED corpus (T-P2-11d)

Theorems about the emitted `TsLeanCorpus.Apps.PolicyHistoryOptions.{fieldsKey, hasActed}`
(INV-PILOT-003; fixtures/apps/policy-history-options.ts): `HistoryOptions.scope`
defaults to `"Resource"` only when omitted (`options?.scope ?? "Resource"`), and the
`fields` restriction survives whichever way the scope goes.

## What is emitted (read first)

* `fieldsKey` and `hasActed` are non-recursive `JsResult ε` programs, generic in the
  fault type `ε`; no external and no callback, so no external hypothesis is needed.
* `??` is `TsLean.Logic.nullish` over an `Option JsString` (`none` = `undefined`).
  It is decidable by cases on the option: no JS-number reasoning is involved.
* `scope` in the emitted record is a `JsString` (the `Any | Resource` enum is the
  coarse `JsString` shape), so the tag/scope facts are stated on field VALUES.

## Divergences from the legacy theorems

* D1: legacy functions were total pure Lean functions; the emitted ones return
  `JsResult ε _`.  Each legacy equation `f x = v` is stated as `f x = pure v` (total
  and fault-free), with the legacy field-projection form kept as `∃ r, _ = pure r ∧ _`.
* D2: `JsString` replaces Lean `String` (statements are unchanged in shape).
-/

namespace TsLeanProofs.PolicyHistoryOptions

open TsLean TsLeanCorpus.Apps.PolicyHistoryOptions

/-- `fieldsKey fields` never faults and returns `{ fields := fields }`. -/
theorem fieldsKey_eq {ε : Type} (fields : Option (List JsString)) :
    (fieldsKey fields : JsResult ε Record_FieldOptions) = pure { fields := fields } := by
  cases fields <;> simp [fieldsKey, Option.getDM]

/-- `fieldsKey` is a pure passthrough of its own optionality (legacy
`fieldsKey_preserves`, now total and fault-free). -/
theorem fieldsKey_preserves {ε : Type} (fields : Option (List JsString)) :
    ∃ r : Record_FieldOptions, (fieldsKey fields : JsResult ε Record_FieldOptions) = pure r ∧
      r.fields = fields :=
  ⟨_, fieldsKey_eq fields, rfl⟩

/-- `hasActed` computes: never faults; the tagged record carries the event, the
`fields` passthrough and `scope = options?.scope ?? "Resource"`. -/
theorem hasActed_eq {ε : Type} (event : JsString) (options : Option Record_HistoryOptions) :
    (hasActed event options : JsResult ε Record_HistoryPolicy) =
      pure { _tag := JsString.ofUtf16 "HasActed", event := event,
             fields := options.bind (fun o => o.fields),
             scope := Logic.nullish (options.bind (fun o => o.scope))
                        (fun () => JsString.ofUtf16 "Resource") } := by
  simp [hasActed, fieldsKey_eq]

/-- Omitting `options` entirely means exactly `"Resource"`. -/
theorem hasActed_omitted_defaults_to_resource {ε : Type} (event : JsString) :
    ∃ r : Record_HistoryPolicy, (hasActed event none : JsResult ε Record_HistoryPolicy) = pure r ∧
      r.scope = JsString.ofUtf16 "Resource" :=
  ⟨_, hasActed_eq event none, rfl⟩

/-- Omitting `scope` within a present `options` means exactly `"Resource"`. -/
theorem hasActed_scope_field_omitted_defaults_to_resource {ε : Type} (event : JsString)
    (o : Record_HistoryOptions) (h : o.scope = none) :
    ∃ r : Record_HistoryPolicy, (hasActed event (some o) : JsResult ε Record_HistoryPolicy) = pure r ∧
      r.scope = JsString.ofUtf16 "Resource" :=
  ⟨_, hasActed_eq event (some o), by simp [h, Logic.nullish, Logic.Nullish.unwrap]⟩

/-- An explicit scope is never silently overridden by the default. -/
theorem hasActed_explicit_scope_preserved {ε : Type} (event : JsString)
    (o : Record_HistoryOptions) (s : JsString) (h : o.scope = some s) :
    ∃ r : Record_HistoryPolicy, (hasActed event (some o) : JsResult ε Record_HistoryPolicy) = pure r ∧
      r.scope = s :=
  ⟨_, hasActed_eq event (some o), by simp [h, Logic.nullish, Logic.Nullish.unwrap]⟩

/-- INV-PILOT-003 — the fields-visibility restriction survives regardless of which
scope branch `hasActed` took, for every possible caller. -/
theorem hasActed_field_visibility_preserved {ε : Type} (event : JsString)
    (options : Option Record_HistoryOptions) :
    ∃ r : Record_HistoryPolicy, (hasActed event options : JsResult ε Record_HistoryPolicy) = pure r ∧
      r.fields = options.bind (fun o => o.fields) :=
  ⟨_, hasActed_eq event options, rfl⟩

/-! ## What the legacy theorems could not say -/

/-- Tag and event survive the spread: read from field values. -/
theorem hasActed_tag_event {ε : Type} (event : JsString) (options : Option Record_HistoryOptions) :
    ∃ r : Record_HistoryPolicy, (hasActed event options : JsResult ε Record_HistoryPolicy) = pure r ∧
      r._tag = JsString.ofUtf16 "HasActed" ∧ r.event = event :=
  ⟨_, hasActed_eq event options, rfl, rfl⟩

/-- The scope is a total function of `options?.scope`: exactly the caller's scope if
present, else `"Resource"` (the two legacy halves combined, both directions). -/
theorem hasActed_scope_iff {ε : Type} (event : JsString) (options : Option Record_HistoryOptions)
    (s : JsString) :
    (∃ r : Record_HistoryPolicy, (hasActed event options : JsResult ε Record_HistoryPolicy) = pure r ∧
      r.scope = s) ↔
      (match options.bind (fun o => o.scope) with
        | some t => s = t
        | none => s = JsString.ofUtf16 "Resource") := by
  constructor
  · rintro ⟨r, hr, hs⟩
    rw [hasActed_eq] at hr
    have := TsLean.Spec.pure_inj.1 hr
    subst this
    cases h : options.bind (fun o => o.scope) <;> simp [h, Logic.nullish, Logic.Nullish.unwrap] at hs ⊢ <;> exact hs.symm
  · intro h
    refine ⟨_, hasActed_eq event options, ?_⟩
    cases hh : options.bind (fun o => o.scope) <;> simp [hh, Logic.nullish, Logic.Nullish.unwrap] at h ⊢ <;> exact h.symm

/-- Witness (satisfiability of the explicit-scope premise): an explicit scope `"Any"`
is kept, and is different from the default. -/
theorem hasActed_any_scope_witness {ε : Type} (event : JsString) :
    ∃ r : Record_HistoryPolicy,
      (hasActed event (some { fields := none, scope := some (JsString.ofUtf16 "Any") }) :
        JsResult ε Record_HistoryPolicy) = pure r ∧
      r.scope = JsString.ofUtf16 "Any" ∧ r.scope ≠ JsString.ofUtf16 "Resource" := by
  refine ⟨_, hasActed_eq _ _, rfl, ?_⟩
  show JsString.ofUtf16 "Any" ≠ JsString.ofUtf16 "Resource"
  decide

end TsLeanProofs.PolicyHistoryOptions
