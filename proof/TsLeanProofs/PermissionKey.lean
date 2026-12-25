import TsLean
import TsLeanCorpus.External
import TsLeanCorpus.Apps.PermissionKey

/-!
# PermissionKey — proofs over the GENERATED corpus (T-P2-11d)

Theorems about the emitted `TsLeanCorpus.Apps.PermissionKey.{permissionKey, grantOf}`
(INV-PILOT-001; fixtures/apps/permission-key.ts): the lookup key is
`` `${p.resource}:${p.action}` `` and two permissions whose segments contain no colon
can never collide.

## What is emitted (read first)

* `permissionKey p` is `JsString.append (JsString.append p.resource ":") p.action`,
  a plain UTF-16 code-unit concatenation; no external, no callback, no fault: the
  proof needs NO hypothesis about externals.
* Strings are `JsString` (an `Array UInt16` of code units).  The legacy `colonFree`
  ("the character list contains no `:`") becomes "the code-unit list contains no
  0x3A" (`colonFree`): `:` is ASCII, so it can only be a whole unit, never half of
  a surrogate pair; the two notions coincide on every valid string, and the unit
  form is also right for strings with lone surrogates (which Lean `String` cannot
  hold).

## Divergences from the legacy theorems

* D1: the emitted function returns `JsResult ε _` (always `pure`), so the legacy
  `permissionKey p1 = permissionKey p2` becomes `… = pure k ∧ … = pure k` (both
  ok, same key).
* D2: the legacy `key_list_injective` needed colon-freedom of all four segments;
  the true statement needs it only of the two FIRST segments (the split is at the
  first colon).  `key_units_injective` is the four-hypothesis form kept for the
  legacy name; `key_units_injective'` is the strengthening, and
  `permission_key_injective'` its consequence (only `resource` validated).  The
  hypotheses are necessary: `permission_key_collision_witness` exhibits a collision
  once a `resource` contains a colon.
-/

namespace TsLeanProofs.PermissionKey

open TsLean TsLeanCorpus.Apps.PermissionKey

/-- Validity: the segment carries no colon (0x3A) code unit — qadi's `SEGMENT_PATTERN`
at the trust boundary, as a proposition over the unit list (CCR-EL-048). -/
def colonFree (s : JsString) : Prop := (58 : UInt16) ∉ s.units.toList

instance (s : JsString) : Decidable (colonFree s) :=
  inferInstanceAs (Decidable ((58 : UInt16) ∉ s.units.toList))

/-- The separator: `":"` is the single code unit 0x3A. -/
theorem colon_units : (JsString.ofUtf16 ":").units = #[58] := by decide

/-- The strengthened list-level collision lemma: splitting at the FIRST separator is
unique, so only the first segments need be separator-free. -/
theorem key_units_injective' {α : Type} (c : α) :
    ∀ (l1 m1 l2 m2 : List α), c ∉ l1 → c ∉ l2 →
      l1 ++ [c] ++ m1 = l2 ++ [c] ++ m2 → l1 = l2 ∧ m1 = m2 := by
  intro l1
  induction l1 with
  | nil =>
    intro m1 l2 m2 _ h2 heq
    cases l2 with
    | nil => simpa using heq
    | cons y ys =>
      simp only [List.nil_append, List.cons_append, List.cons.injEq] at heq
      exact absurd (by simp [heq.1]) h2
  | cons x xs ih =>
    intro m1 l2 m2 h1 h2 heq
    cases l2 with
    | nil =>
      simp only [List.cons_append, List.nil_append, List.cons.injEq] at heq
      exact absurd (by simp [heq.1]) h1
    | cons y ys =>
      simp only [List.cons_append, List.cons.injEq] at heq
      obtain ⟨hxy, hrest⟩ := heq
      have := ih m1 ys m2 (fun h => h1 (List.mem_cons_of_mem _ h))
        (fun h => h2 (List.mem_cons_of_mem _ h)) hrest
      subst hxy
      exact ⟨by rw [this.1], this.2⟩

/-- The legacy `key_list_injective` (all four segments separator-free), over the
UTF-16 unit lists the emitted concatenation builds. -/
theorem key_units_injective
    (l1 m1 l2 m2 : List UInt16)
    (h1 : (58 : UInt16) ∉ l1) (_h2 : (58 : UInt16) ∉ m1)
    (h3 : (58 : UInt16) ∉ l2) (_h4 : (58 : UInt16) ∉ m2)
    (heq : l1 ++ [58] ++ m1 = l2 ++ [58] ++ m2) :
    l1 = l2 ∧ m1 = m2 :=
  key_units_injective' 58 l1 m1 l2 m2 h1 h3 heq

/-- `permissionKey` computes: never faults; its code units are
`resource ++ [0x3A] ++ action`. -/
theorem permissionKey_eq {ε : Type} (p : Record_Permission) :
    (permissionKey p : JsResult ε JsString) =
      pure ⟨p.resource.units ++ #[58] ++ p.action.units⟩ := by
  simp [permissionKey, JsString.append_eq, colon_units]

/-- The key's unit list (list view of `permissionKey_eq`). -/
theorem permissionKey_units {ε : Type} (p : Record_Permission) :
    ∃ k : JsString, (permissionKey p : JsResult ε JsString) = pure k ∧
      k.units.toList = p.resource.units.toList ++ [58] ++ p.action.units.toList :=
  ⟨_, permissionKey_eq p, by simp⟩

private theorem jsString_ext {a b : JsString} (h : a.units = b.units) : a = b := by
  cases a; cases b; simp_all

/-- Strengthening: only the RESOURCE segment needs validating (the action may contain
colons); the key still determines both. -/
theorem permission_key_injective' {ε : Type}
    (p1 p2 : Record_Permission) (h1 : colonFree p1.resource) (h3 : colonFree p2.resource)
    (heq : (permissionKey p1 : JsResult ε JsString) = permissionKey p2) :
    p1.resource = p2.resource ∧ p1.action = p2.action := by
  rw [permissionKey_eq, permissionKey_eq] at heq
  have hk := congrArg JsString.units (TsLean.Spec.pure_inj.1 heq)
  have hl := congrArg Array.toList hk
  have hl' : p1.resource.units.toList ++ [58] ++ p1.action.units.toList =
      p2.resource.units.toList ++ [58] ++ p2.action.units.toList := by
    simpa using hl
  have := key_units_injective' (58 : UInt16) _ _ _ _ h1 h3 hl'
  exact ⟨jsString_ext (Array.toList_inj.mp this.1), jsString_ext (Array.toList_inj.mp this.2)⟩

/-- INV-PILOT-001 — the collision-freedom invariant of qadi's permission-key
boundary (the module's documented reason to exist; the predecessor shipped the
collision): two valid (colon-free) permission segments can never produce the same
lookup key.  Legacy statement (all four segments validated). -/
theorem permission_key_injective {ε : Type}
    (p1 p2 : Record_Permission)
    (h1 : colonFree p1.resource) (_h2 : colonFree p1.action)
    (h3 : colonFree p2.resource) (_h4 : colonFree p2.action)
    (heq : (permissionKey p1 : JsResult ε JsString) = permissionKey p2) :
    p1.resource = p2.resource ∧ p1.action = p2.action :=
  permission_key_injective' p1 p2 h1 h3 heq

/-! ## What the legacy theorems could not say -/

/-- The unit-level view of a JS string literal: `"a"` etc. (helper for witnesses). -/
private def lit (s : String) : JsString := JsString.ofUtf16 s

/-- The colon-freedom hypotheses are necessary: `("a:b", "c")` and `("a", "b:c")`
produce the same key `"a:b:c"` (a real JS collision), so `permission_key_injective`
is not vacuous and not improvable to arbitrary segments. -/
theorem permission_key_collision_witness {ε : Type} :
    (permissionKey ({ resource := lit "a:b", action := lit "c" } : Record_Permission) :
        JsResult ε JsString) =
      permissionKey ({ resource := lit "a", action := lit "b:c" } : Record_Permission) ∧
    lit "a:b" ≠ lit "a" := by
  refine ⟨?_, by decide⟩
  rw [permissionKey_eq, permissionKey_eq]
  congr 1

/-- Satisfiability of the premises: colon-free segments exist, and distinct
colon-free permissions get distinct keys (`("a","b")` vs `("b","a")`). -/
theorem permission_key_distinct_witness {ε : Type} :
    colonFree (lit "a") ∧ colonFree (lit "b") ∧
    (permissionKey ({ resource := lit "a", action := lit "b" } : Record_Permission) :
        JsResult ε JsString) ≠
      permissionKey ({ resource := lit "b", action := lit "a" } : Record_Permission) := by
  refine ⟨by decide, by decide, ?_⟩
  rw [permissionKey_eq, permissionKey_eq]
  intro h
  have := TsLean.Spec.pure_inj.1 h
  revert this
  decide

/-- `grantOf` computes: never faults; its key is `permissionKey p` and `allowed` is
the argument. -/
theorem grantOf_eq {ε : Type} (p : Record_Permission) (allowed : Bool) :
    (grantOf p allowed : JsResult ε Record_Grant) =
      pure { key := ⟨p.resource.units ++ #[58] ++ p.action.units⟩, allowed := allowed } := by
  simp [grantOf, permissionKey_eq]

/-- Grants inherit the collision-freedom: equal grant records for valid permissions
imply equal permissions. -/
theorem grantOf_injective {ε : Type} (p1 p2 : Record_Permission) (a1 a2 : Bool)
    (h1 : colonFree p1.resource) (h3 : colonFree p2.resource)
    (heq : (grantOf p1 a1 : JsResult ε Record_Grant) = grantOf p2 a2) :
    p1.resource = p2.resource ∧ p1.action = p2.action ∧ a1 = a2 := by
  rw [grantOf_eq, grantOf_eq] at heq
  have hg := TsLean.Spec.pure_inj.1 heq
  have hk := congrArg (fun g : Record_Grant => g.key) hg
  have ha := congrArg (fun g : Record_Grant => g.allowed) hg
  have hl := congrArg Array.toList (congrArg JsString.units hk)
  have hl' : p1.resource.units.toList ++ [58] ++ p1.action.units.toList =
      p2.resource.units.toList ++ [58] ++ p2.action.units.toList := by
    simpa using hl
  have := key_units_injective' (58 : UInt16) _ _ _ _ h1 h3 hl'
  exact ⟨jsString_ext (Array.toList_inj.mp this.1), jsString_ext (Array.toList_inj.mp this.2), ha⟩

end TsLeanProofs.PermissionKey
