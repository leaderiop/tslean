import TsLean
import TsLean.Map
import TsLean.Spec
import TsLeanCorpus.Apps.FieldPathProject

/-!
# FieldPathProject — proofs over the GENERATED corpus (T-P2-11m)

Every theorem below is stated over the emitted definitions
`TsLeanCorpus.Apps.FieldPathProject.{grantsWhole, groupByHead}`
(`lean/TsLeanCorpus/Apps/FieldPathProject.lean`).

## What is extracted, and what is not

`fixtures/golden/tsir/manifest.json` (`refused`) holds, for
`apps/field-path-project.ts`:

| Declaration | Code | Blocked by |
| --- | --- | --- |
| `isPlainObject` (type predicate `value is Record<string, unknown>`) | `TSL-E101` | T-P2-25 / T-P2-28 |
| `projectRec` (`Record<string, unknown>` value, `Object.entries`) | `TSL-E106` | T-P2-25 / T-P2-28 |
| `project` | `TSL-E106` | T-P2-25 / T-P2-28 |

so the only legacy theorem of the module, `project_empty_specs` (about
`project`), is BLOCKED (nothing to state it over).  Two helpers ARE extracted:
`grantsWhole` (proved completely, below; no legacy theorem existed for it) and
`groupByHead`, a second copy of the `group-by-head` builder (T-P2-11k).

## `groupByHead` here is silently wrong too

The emitted body drops the results of `Map#set` / `Array#push` (receiver
mutation is not threaded, T-P2-23): it can only return `JsMap.empty`
(`groupByHead_ok_empty`, no hypothesis), whereas the TypeScript returns the
grouped map.  Same divergence as `TsLeanProofs.GroupByHead`; the theorems are
repeated here because this module's definition is a separate constant.

## Assumptions (named, satisfiable)

`grantsWhole` needs none (array facade + `JsNum`/`JsString` only).  For
`groupByHead`, `SliceSpec`, `MapGetSpec`, `MapSetSpec` on the three reachable
opaque externals, as in `TsLeanProofs.GroupByHead` (each satisfiable, `specs_satisfiable`).
-/

namespace TsLeanProofs.FieldPathProject

open TsLean TsLeanCorpus.Apps.FieldPathProject
open TsLeanCorpus.External

variable {ε : Type}

theorem atIndex_zero {α : Type} (xs : List α) :
    Array.atIndex xs (JsNum.int 0) = (pure xs[0]? : JsResult ε _) := by
  cases xs <;> simp [Array.atIndex]

/-! ## `grantsWhole` -/

/-- `tail.length === 0`. -/
def isEmptyTail (t : List JsString) : Bool := t.isEmpty

/-- `(tail.length === 1 ? tail[0] : "") === "**"`: exactly the singleton
`["**"]` (any other length gives `""`, which is not `"**"`). -/
def isStarStarTail (t : List JsString) : Bool :=
  match t with
  | [s] => s == JsString.ofUtf16 "**"
  | _ => false

theorem empty_ne_starstar :
    (JsString.ofUtf16 "" == JsString.ofUtf16 "**") = false := by decide

theorem star_ne_starstar :
    (JsString.ofUtf16 "*" == JsString.ofUtf16 "**") = false := by decide

/-- `TsLean.Array.someM` with a callback that returns a pure boolean is the
pure `List.any`. -/
theorem someM_pure {α : Type} (p : α → JsResult ε Bool) (q : α → Bool)
    (h : ∀ x, p x = pure (q x)) :
    ∀ xs : List α, Array.someM p xs = pure (xs.any q) := by
  intro xs
  induction xs with
  | nil => rfl
  | cons x xs ih =>
    simp only [Array.someM, h, List.any_cons]
    cases hq : q x <;> simp [ih]

/-- `grantsWhole` is total and pure, for every list of tails: `true` exactly
when some tail is empty (the spec ended here) or some tail is `["**"]`
(recursive wildcard).  No faults, no hypothesis. -/
theorem grantsWhole_eq (tails : List (List JsString)) :
    grantsWhole (ε := ε) tails = pure (tails.any isEmptyTail || tails.any isStarStarTail) := by
  unfold grantsWhole
  rw [someM_pure _ isEmptyTail (fun t => by
      cases t with
      | nil => simp [isEmptyTail, JsNum.strictEq, Array.length]
      | cons a t =>
        have : ¬ ((t.length : Int) + 1 = 0) := by omega
        simp [isEmptyTail, JsNum.strictEq, Array.length, this])]
  simp only [pure_bind]
  cases h1 : tails.any isEmptyTail
  · simp only [Bool.false_eq_true, if_false]
    rw [someM_pure _ isStarStarTail]
    · simp
    · intro t
      rcases t with _ | ⟨s, _ | ⟨s', t'⟩⟩
      · simp [isStarStarTail, JsNum.strictEq, Array.length, empty_ne_starstar]
      · simp [isStarStarTail, JsNum.strictEq, Array.length, atIndex_zero]
      · have : ¬ ((t'.length : Int) + 1 + 1 = 1) := by omega
        simp [isStarStarTail, JsNum.strictEq, Array.length, this, empty_ne_starstar]
  · simp

/-- No tails, nothing granted. -/
theorem grantsWhole_nil : grantsWhole (ε := ε) [] = pure false := by
  simp [grantsWhole_eq]

/-- An empty tail (the spec ended exactly at this level) grants the whole
subtree, wherever it sits and whatever the other tails are. -/
theorem grantsWhole_of_empty_tail (tails : List (List JsString)) (h : [] ∈ tails) :
    grantsWhole (ε := ε) tails = pure true := by
  rw [grantsWhole_eq]
  have : tails.any isEmptyTail = true := List.any_eq_true.2 ⟨[], h, rfl⟩
  simp [this]

/-- A bare `"**"` (recursive wildcard) grants the whole subtree. -/
theorem grantsWhole_of_starstar (tails : List (List JsString))
    (h : [JsString.ofUtf16 "**"] ∈ tails) : grantsWhole (ε := ε) tails = pure true := by
  rw [grantsWhole_eq]
  have : tails.any isStarStarTail = true :=
    List.any_eq_true.2 ⟨_, h, by simp [isStarStarTail]⟩
  simp [this]

/-- A non-terminal `"**"` (`["a", "**"]`) and a single `"*"` do not grant the
whole subtree by themselves: only the exact `["**"]` singleton does. -/
theorem grantsWhole_false_example :
    grantsWhole (ε := ε) [[JsString.ofUtf16 "a", JsString.ofUtf16 "**"], [JsString.ofUtf16 "*"]]
      = pure false := by
  rw [grantsWhole_eq]
  simp [isEmptyTail, isStarStarTail, star_ne_starstar]

/-- `grantsWhole` distributes over concatenation of the tail lists. -/
theorem grantsWhole_append (a b : List (List JsString)) :
    grantsWhole (ε := ε) (a ++ b) =
      pure ((a.any isEmptyTail || a.any isStarStarTail) || (b.any isEmptyTail || b.any isStarStarTail)) := by
  rw [grantsWhole_eq]
  simp [List.any_append]
  cases a.any isEmptyTail <;> cases b.any isEmptyTail <;> cases a.any isStarStarTail <;>
    cases b.any isStarStarTail <;> rfl

/-! ## `groupByHead` (second copy of the T-P2-11k builder) -/

/-- `tail.slice(1)` (ECMA-262 §23.1.3.28) on the only index the module uses. -/
def SliceSpec (f : List JsString → JsNum → JsResult ε (List JsString)) : Prop :=
  ∀ xs, f xs (.int 1) = pure (xs.drop 1)

/-- `Map#get` on a string key (§24.1.3.6): the model's `JsMap.get`. -/
def MapGetSpec (g : JsMap (List (List JsString)) → JsString →
    JsResult ε (Option (List (List JsString)))) : Prop :=
  ∀ m k, g m k = pure (m.get (.str k))

/-- `Map#set` on a string key (§24.1.3.9) as a functional update: `JsMap.set`. -/
def MapSetSpec (s : JsMap (List (List JsString)) → JsString → List (List JsString) →
    JsResult ε (JsMap (List (List JsString)))) : Prop :=
  ∀ m k v, s m k v = pure (m.set (.str k) v)

theorem sliceSpec_satisfiable :
    ∃ f : List JsString → JsNum → JsResult ε (List JsString), SliceSpec f :=
  ⟨fun xs _ => pure (xs.drop 1), fun _ => rfl⟩

theorem mapGetSpec_satisfiable :
    ∃ g : JsMap (List (List JsString)) → JsString → JsResult ε (Option (List (List JsString))),
      MapGetSpec g :=
  ⟨fun m k => pure (m.get (.str k)), fun _ _ => rfl⟩

theorem mapSetSpec_satisfiable :
    ∃ s : JsMap (List (List JsString)) → JsString → List (List JsString) →
      JsResult ε (JsMap (List (List JsString))), MapSetSpec s :=
  ⟨fun m k v => pure (m.set (.str k) v), fun _ _ _ => rfl⟩

/-- The three reachable externals of `groupByHead`, constrained
(`ext_es_Array_prototype_push_…` sits in an unreachable branch). -/
def Specs : Prop :=
  SliceSpec (ε := TslValue) ext_es_ReadonlyArray_prototype_slice_fe09fd66 ∧
  MapGetSpec (ε := TslValue) ext_es_Map_prototype_get_f5d10786 ∧
  MapSetSpec (ε := TslValue) ext_es_Map_prototype_set_4366b6c9

theorem specs_satisfiable :
    ∃ (f : List JsString → JsNum → JsResult TslValue (List JsString))
      (g : JsMap (List (List JsString)) → JsString → JsResult TslValue (Option (List (List JsString))))
      (s : JsMap (List (List JsString)) → JsString → List (List JsString) →
        JsResult TslValue (JsMap (List (List JsString)))),
      SliceSpec f ∧ MapGetSpec g ∧ MapSetSpec s := by
  obtain ⟨f, hf⟩ := sliceSpec_satisfiable (ε := TslValue)
  obtain ⟨g, hg⟩ := mapGetSpec_satisfiable (ε := TslValue)
  obtain ⟨s, hs⟩ := mapSetSpec_satisfiable (ε := TslValue)
  exact ⟨f, g, s, hf, hg, hs⟩

/-- No tails, no groups. -/
theorem groupByHead_nil : groupByHead [] = pure JsMap.empty := rfl

/-- An empty tail (no head) is skipped, with no hypothesis. -/
theorem groupByHead_cons_nil (rest : List (List JsString)) :
    groupByHead ([] :: rest) = groupByHead rest := by
  unfold groupByHead
  simp [atIndex_zero]

/-- **The emitted function can only ever return the empty map** (no
hypothesis on the externals): `groups` is never rebound, the `Map#set` /
`Array#push` results are dropped (T-P2-23).  TypeScript returns the grouped
map. -/
theorem groupByHead_ok_empty (tails : List (List JsString))
    (m : JsMap (List (List JsString))) (h : groupByHead tails = pure m) :
    m = JsMap.empty := by
  unfold groupByHead at h
  simp only [] at h
  obtain ⟨_, _, h2⟩ := (Spec.bind_eq_pure_iff _ _ _).1 h
  exact (Spec.pure_inj.1 h2).symm

theorem forIn_unit_pure {α : Type} (l : List α)
    (f : α → PUnit → JsResult ε (ForInStep PUnit))
    (hf : ∀ a ∈ l, f a PUnit.unit = pure (ForInStep.yield PUnit.unit)) :
    forIn l PUnit.unit f = pure PUnit.unit := by
  induction l with
  | nil => rfl
  | cons a l ih =>
    have h1 := hf a (List.mem_cons_self)
    have h2 := ih (fun b hb => hf b (List.mem_cons_of_mem _ hb))
    simp [h1, h2]

/-- Under `Specs` the emitted function terminates normally on every input and
returns the empty map. -/
theorem groupByHead_eq_empty (hs : Specs) (tails : List (List JsString)) :
    groupByHead tails = pure JsMap.empty := by
  obtain ⟨hs, hg, hset⟩ := hs
  unfold SliceSpec at hs
  unfold MapGetSpec at hg
  unfold MapSetSpec at hset
  unfold groupByHead
  dsimp only
  rw [forIn_unit_pure]
  · simp
  · intro t _
    cases t with
    | nil => simp [atIndex_zero]
    | cons h tl =>
      simp [atIndex_zero, hs, hg, hset, JsMap.get, JsMap.empty]

/-- The grouping promise is false of the emitted function: for the single tail
`["a"]` the model returns no group for `"a"` (TypeScript: `Map {a => [[]]}`). -/
theorem groupByHead_mem_false (hs : Specs) :
    ¬ (∀ (tails : List (List JsString)) (h : JsString) (t : List JsString),
        (h :: t) ∈ tails →
        ∃ m, groupByHead tails = pure m ∧
          ∃ vs, m.get (.str h) = some vs ∧ t ∈ vs) := by
  intro hall
  obtain ⟨m, hm, vs, hvs, _⟩ :=
    hall [[JsString.ofUtf16 "a"]] (JsString.ofUtf16 "a") [] (by simp)
  have hm' := groupByHead_eq_empty hs [[JsString.ofUtf16 "a"]]
  rw [hm'] at hm
  have := Spec.pure_inj.1 hm
  subst this
  simp [JsMap.get, JsMap.empty] at hvs

end TsLeanProofs.FieldPathProject
