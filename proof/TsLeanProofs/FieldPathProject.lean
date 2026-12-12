import TsLean
import TsLean.Spec
import TsLeanCorpus.Apps.FieldPathProject
import TsLeanProofs.GroupByHead

/-!
# FieldPathProject — proofs over the GENERATED corpus (T-P2-11m)

Every theorem below is stated over the emitted definition
`TsLeanCorpus.Apps.FieldPathProject.grantsWhole` and
`TsLeanCorpus.Apps.FieldPathProject.groupByHead`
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
`grantsWhole`, proved completely below (no legacy theorem existed for it), and
`groupByHead` (T-P2-31: its local `Map` builder is emitted as a rebinding), the
same emitted body as `TsLeanCorpus.Apps.GroupByHead.groupByHead`
(`groupByHead_eq_app`), so the port of the legacy `GroupByHead` theorems in
`TsLeanProofs.GroupByHead` carries over (`groupByHead_mem`, `groupByHead_witness`).

History (superseded: fixed by refusal in T-P0-47).  Before T-P0-47 this
module's `groupByHead` (a second copy of the `group-by-head` builder) was
emitted with the `Map#set` / `Array#push` results dropped, so it could only
return the empty map; T-P2-11m proved that divergence (as T-P2-11k did for
`TsLeanProofs.GroupByHead`).  T-P0-47 refuses the declaration (TSL-E313,
CCR-EL-151), so those theorems were about a declaration that no longer exists
and were retired at merge; the analysis is kept in
`.plan/reports/P2-proof-port/T-P2-11m.md`.  T-P2-31 re-ports them once the
builder extracts as a rebinding, which it now does.

## Assumptions

None for `grantsWhole` (the array facade and `JsNum`/`JsString` only).  The
`groupByHead` theorems that run a `Map#get` take
`TsLeanProofs.GroupByHead.MapGetSpec` (the opaque `Map.prototype.get` external
is the model's `JsMap.get`; satisfiable, `mapGetSpec_satisfiable`).
-/
namespace TsLeanProofs.FieldPathProject

open TsLean TsLeanCorpus.Apps.FieldPathProject

variable {ε : Type}

theorem getIndex_zero {α : Type} (xs : List α) :
    Array.getIndex xs (JsNum.int 0) = xs[0]? := by
  cases xs <;> simp [Array.getIndex, Array.canonicalIndex?]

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
  · simp only [Bool.false_eq_true, ite_false]
    rw [someM_pure _ isStarStarTail]
    · simp
    · intro t
      rcases t with _ | ⟨s, _ | ⟨s', t'⟩⟩
      · simp [isStarStarTail, JsNum.strictEq, Array.length, empty_ne_starstar]
      · simp [isStarStarTail, JsNum.strictEq, Array.length, getIndex_zero]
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

/-! ## `groupByHead` (T-P2-31) -/

/-- This module's `groupByHead` (a byte-faithful copy of qadi's) is emitted exactly as `apps/group-by-head.ts`'s. -/
theorem groupByHead_eq_app : groupByHead = TsLeanCorpus.Apps.GroupByHead.groupByHead := rfl

/-- Every non-empty tail `h :: t` is reachable in the group of `h`. -/
theorem groupByHead_mem (hget : TsLeanProofs.GroupByHead.MapGetSpec) (tails : List (List JsString)) (h : JsString)
    (t : List JsString) (hin : (h :: t) ∈ tails) :
    ∃ m vs, groupByHead tails = pure m ∧ m.get (.str h) = some vs ∧ t ∈ vs := by
  rw [groupByHead_eq_app]; exact TsLeanProofs.GroupByHead.groupByHead_mem hget tails h t hin

/-- An empty tail is dropped (no hypothesis). -/
theorem groupByHead_drops_empty (rest : List (List JsString)) :
    groupByHead ([] :: rest) = groupByHead rest := by
  rw [groupByHead_eq_app]; exact TsLeanProofs.GroupByHead.groupByHead_drops_empty rest

/-- Node: `groupByHead([["a","x"],["b","y"],["a","z"]])` is `Map {"a" => [["x"],["z"]], "b" => [["y"]]}`. -/
theorem groupByHead_witness (hget : TsLeanProofs.GroupByHead.MapGetSpec) :
    groupByHead [[JsString.ofUtf16 "a", JsString.ofUtf16 "x"], [JsString.ofUtf16 "b", JsString.ofUtf16 "y"],
        [JsString.ofUtf16 "a", JsString.ofUtf16 "z"]] =
      pure ⟨[(.str (JsString.ofUtf16 "a"), [[JsString.ofUtf16 "x"], [JsString.ofUtf16 "z"]]),
        (.str (JsString.ofUtf16 "b"), [[JsString.ofUtf16 "y"]])]⟩ := by
  rw [groupByHead_eq_app]; exact TsLeanProofs.GroupByHead.groupByHead_witness hget

end TsLeanProofs.FieldPathProject
