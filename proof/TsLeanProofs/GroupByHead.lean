import TsLean
import TsLeanCorpus.Apps.GroupByHead

/-!
# GroupByHead — proofs over the GENERATED corpus (T-P2-31)

Every theorem below is stated over the emitted definition
`TsLeanCorpus.Apps.GroupByHead.groupByHead`
(`lean/TsLeanCorpus/Apps/GroupByHead.lean`, from `fixtures/apps/group-by-head.ts`).

## The emission

T-P2-31 emits an owned, non-escaping local builder as a rebinding of the local: `groups.set(head, [rest])` is
`groups := JsMap.set groups head [rest]`, and the get-then-push idiom (`const existing = groups.get(head); …
existing.push(rest)`) is the update of the map it writes through,
`groups := JsMap.set groups head (existing ++ [rest])`.  Before T-P2-31 the declaration was refused (TSL-E313,
T-P0-47; see `.plan/reports/P2-proof-port/T-P2-11k.md` for the history).

## The one assumption: `MapGetSpec`

`Map.prototype.get` is still an opaque external of the corpus
(`TsLeanCorpus.External.ext_es_Map_prototype_get_f5d10786`): no facade row identifies it with the model's
`JsMap.get`.  The theorems that run a `get` take the named hypothesis `MapGetSpec` (the external is `JsMap.get` on a
string key, without fault); `mapGetSpec_satisfiable` shows the equation has a solution (the model itself), and
`groupByHead_nil` and `groupByHead_drops_empty` need no hypothesis.

## Legacy counterparts (`proof/Proof/GroupByHead.lean`)

| Legacy | Here |
| --- | --- |
| `mem_mapUpsertAppend_self` | `mem_step_self` |
| `mem_mapUpsertAppend_mono` | `mem_step_mono` |
| `groupByFirstGo_mono` | `foldl_step_mono` |
| `groupByFirstGo_mem` | `foldl_step_mem` |
| `groupByFirst_nil` | `groupByHead_nil` (no hypothesis) |
| `groupByFirst_drops_empty` | `groupByHead_drops_empty` (no hypothesis) |
| `groupByFirst_mem` | `model_mem` |
| `groupByHead_mem` | `groupByHead_mem` |
| `groupByHead_witness` | `groupByHead_witness` |

The legacy `mapUpsertAppend`/`groupByFirstGo` were an emitter-internal primitive; here `step` is the loop body's
meaning and `model` the loop's, and `groupByHead_eq` proves that the emitted loop IS `model` (under `MapGetSpec`), so
every statement about `model` is one about the emitted function.  Membership is read through `JsMap.get`, the
JavaScript `Map#get` (SameValueZero on string keys), not through `List` membership of an association list.
-/
namespace TsLeanProofs.GroupByHead

open TsLean TsLeanCorpus.Apps.GroupByHead

/-- The map the builder fills. -/
abbrev Groups := JsMap (List (List JsString))

/-- The `Map.prototype.get` external over this map type is the model's `JsMap.get` on a string key, without fault. -/
def MapGetSpec : Prop :=
  ∀ {ε : Type} (m : Groups) (k : JsString),
    TsLeanCorpus.External.ext_es_Map_prototype_get_f5d10786 (ε := ε) m k = pure (m.get (.str k))

/-- `mapGetSpec`'s equation has a solution: the model's own `get`. -/
theorem mapGetSpec_satisfiable :
    ∃ g : ∀ {ε : Type}, Groups → JsString → JsResult ε (Option (List (List JsString))),
      ∀ {ε : Type} (m : Groups) (k : JsString), g (ε := ε) m k = pure (m.get (.str k)) :=
  ⟨fun m k => pure (m.get (.str k)), fun _ _ => rfl⟩

/-- One iteration of the loop: an empty tail is skipped (`continue`); a tail `h :: t` appends `t` to the group of
`h`, creating it at the end of the map when absent. -/
def step (m : Groups) : List JsString → Groups
  | [] => m
  | h :: t =>
    match m.get (.str h) with
    | none => m.set (.str h) [t]
    | some vs => m.set (.str h) (vs ++ [t])

/-- The loop: `step` threaded left to right from the empty map (the JavaScript `for…of`). -/
def model (tails : List (List JsString)) : Groups := tails.foldl step JsMap.empty

theorem slice_one {ε : Type} (h : JsString) (t : List JsString) :
    Array.slice (ε := ε) (h :: t) (JsNum.int 1) (Array.length (h :: t)) = pure t := by
  have h1 : min (1:Int) (↑t.length + 1) = 1 := by omega
  have h2 : ¬ ((t.length:Int) + 1 < 0) := by omega
  simp [Array.slice, Array.clampedBound, Array.length, h1, h2]

theorem getIndex_zero_cons (h : JsString) (t : List JsString) :
    Array.getIndex (h :: t) (JsNum.int 0) = some h := by
  simp [Array.getIndex, Array.canonicalIndex?]

theorem forIn_step {ε : Type} (f : List JsString → Groups → JsResult ε (ForInStep Groups))
    (hf : ∀ tail m, f tail m = pure (ForInStep.yield (step m tail))) :
    ∀ (tails : List (List JsString)) (m : Groups), forIn tails m f = pure (tails.foldl step m) := by
  intro tails
  induction tails with
  | nil => intro m; rfl
  | cons tail rest ih => intro m; simp [List.forIn_cons, hf, ih]

/-- The emitted function is the model. -/
theorem groupByHead_eq (hget : MapGetSpec) (tails : List (List JsString)) :
    groupByHead tails = pure (model tails) := by
  unfold groupByHead model
  simp only []
  rw [forIn_step]
  · rfl
  · intro tail m
    cases tail with
    | nil => simp [Array.getIndex, Array.canonicalIndex?, step]
    | cons h t =>
      simp only [getIndex_zero_cons, Option.isNone_some, slice_one, Option.getDM, pure_bind, Bool.false_eq_true, ite_false]
      rw [hget]
      cases hm : m.get (.str h) <;> simp [step, hm, List.ofArray]

theorem svz_str (k : JsKey) (b : JsString) : k.sameValueZero (.str b) = true ↔ k = .str b := by
  cases k with
  | str a => cases a; cases b; simp [JsKey.sameValueZero]
  | num _ => simp [JsKey.sameValueZero]
  | bool _ => simp [JsKey.sameValueZero]

theorem get_set_self {α : Type} (m : JsMap α) (b : JsString) (v : α) :
    (m.set (.str b) v).get (.str b) = some v := by
  unfold JsMap.set
  split
  · rename_i hhas
    simp only [JsMap.has, List.any_eq_true] at hhas
    obtain ⟨q, hq, hqk⟩ := hhas
    simp only [JsMap.get, List.find?_map]
    have : (m.entries.find? ((fun p => p.1.sameValueZero (.str b)) ∘ fun p => if p.1.sameValueZero (.str b) then (p.1, v) else p)) = m.entries.find? (fun p => p.1.sameValueZero (.str b)) := by
      congr 1; funext p; by_cases hp : p.1.sameValueZero (.str b) <;> simp [hp]
    rw [this]
    cases hf : m.entries.find? (fun p => p.1.sameValueZero (.str b)) with
    | none => simp [List.find?_eq_none] at hf; exact absurd hqk (by simp [hf q.1 q.2 hq])
    | some r => have := List.find?_some hf; simp [this]
  · rename_i hhas
    simp only [JsMap.has, List.any_eq_true, not_exists, not_and, Bool.not_eq_true] at hhas
    have hn : m.entries.find? (fun p => p.1.sameValueZero (.str b)) = none := by
      simp only [List.find?_eq_none]; intro x hx; simp [hhas x hx]
    simp [JsMap.get, List.find?_append, hn, (svz_str (.str b) b).2 rfl]

theorem get_set_ne {α : Type} (m : JsMap α) (a b : JsString) (hab : a ≠ b) (v : α) :
    (m.set (.str a) v).get (.str b) = m.get (.str b) := by
  have hne : ∀ k : JsKey, k.sameValueZero (.str b) = true → k.sameValueZero (.str a) = false := by
    intro k hk; rw [(svz_str k b).1 hk]; cases hb : (JsKey.str b).sameValueZero (.str a)
    · rfl
    · exact absurd (JsKey.str.inj ((svz_str _ a).1 hb)).symm hab
  unfold JsMap.set
  split
  · simp only [JsMap.get, List.find?_map]
    have : (m.entries.find? ((fun p => p.1.sameValueZero (.str b)) ∘ fun p => if p.1.sameValueZero (.str a) then (p.1, v) else p)) = m.entries.find? (fun p => p.1.sameValueZero (.str b)) := by
      congr 1; funext p; by_cases hp : p.1.sameValueZero (.str a) <;> simp [hp]
    rw [this]
    cases hf : m.entries.find? (fun p => p.1.sameValueZero (.str b)) with
    | none => rfl
    | some r => have := List.find?_some hf; simp [hne r.1 this]
  · have hab' : (JsKey.str a).sameValueZero (.str b) = false := by
      cases h : (JsKey.str a).sameValueZero (.str b)
      · rfl
      · exact absurd (JsKey.str.inj ((svz_str _ b).1 h)) hab
    simp only [JsMap.get, List.find?_append]
    cases hf : m.entries.find? (fun p => p.1.sameValueZero (.str b)) <;> simp [hab']

/-- `step` leaves the tail it grouped reachable under its head. -/
theorem mem_step_self (m : Groups) (h : JsString) (t : List JsString) :
    ∃ vs, (step m (h :: t)).get (.str h) = some vs ∧ t ∈ vs := by
  unfold step
  cases hm : m.get (.str h) with
  | none => exact ⟨[t], by simp [hm, get_set_self]⟩
  | some vs => exact ⟨vs ++ [t], by simp [hm, get_set_self]⟩

/-- `step` never drops a tail already grouped. -/
theorem mem_step_mono (m : Groups) (tail : List JsString) (k : JsString) (vs : List (List JsString))
    (hk : m.get (.str k) = some vs) (x : List JsString) (hx : x ∈ vs) :
    ∃ vs', (step m tail).get (.str k) = some vs' ∧ x ∈ vs' := by
  cases tail with
  | nil => exact ⟨vs, hk, hx⟩
  | cons h t =>
    simp only [step]
    by_cases hkh : h = k
    · subst hkh
      rw [hk]; exact ⟨vs ++ [t], by simp [get_set_self, hx]⟩
    · cases hh : m.get (.str h) <;> exact ⟨vs, by rw [get_set_ne _ _ _ hkh, hk], hx⟩

theorem foldl_step_mono (tails : List (List JsString)) :
    ∀ (m : Groups) (k : JsString) (vs : List (List JsString)), m.get (.str k) = some vs →
      ∀ x, x ∈ vs → ∃ vs', (tails.foldl step m).get (.str k) = some vs' ∧ x ∈ vs' := by
  induction tails with
  | nil => intro m k vs hk x hx; exact ⟨vs, hk, hx⟩
  | cons tail rest ih =>
    intro m k vs hk x hx
    obtain ⟨vs', hk', hx'⟩ := mem_step_mono m tail k vs hk x hx
    exact ih (step m tail) k vs' hk' x hx'

theorem foldl_step_mem (tails : List (List JsString)) :
    ∀ (m : Groups) (h : JsString) (t : List JsString), (h :: t) ∈ tails →
      ∃ vs, (tails.foldl step m).get (.str h) = some vs ∧ t ∈ vs := by
  induction tails with
  | nil => intro m h t hin; cases hin
  | cons tail rest ih =>
    intro m h t hin
    rcases List.mem_cons.mp hin with heq | hrest
    · subst heq
      obtain ⟨vs, hk, hx⟩ := mem_step_self m h t
      exact foldl_step_mono rest _ h vs hk t hx
    · exact ih (step m tail) h t hrest

/-- Every non-empty tail is grouped under its head, from the empty map (legacy `groupByFirst_mem`). -/
theorem model_mem (tails : List (List JsString)) (h : JsString) (t : List JsString) (hin : (h :: t) ∈ tails) :
    ∃ vs, (model tails).get (.str h) = some vs ∧ t ∈ vs :=
  foldl_step_mem tails JsMap.empty h t hin

/-- No tails, no groups. -/
theorem groupByHead_nil : groupByHead [] = pure JsMap.empty := rfl

/-- An empty tail (no head) is dropped, never grouped under a placeholder key. -/
theorem groupByHead_drops_empty (rest : List (List JsString)) :
    groupByHead ([] :: rest) = groupByHead rest := by
  unfold groupByHead
  simp [List.forIn_cons, Array.getIndex, Array.canonicalIndex?]

/-- The load-bearing promise at the entry point: every non-empty tail `h :: t` is reachable in the group of `h`. -/
theorem groupByHead_mem (hget : MapGetSpec) (tails : List (List JsString)) (h : JsString) (t : List JsString)
    (hin : (h :: t) ∈ tails) :
    ∃ m vs, groupByHead tails = pure m ∧ m.get (.str h) = some vs ∧ t ∈ vs := by
  obtain ⟨vs, hk, hx⟩ := foldl_step_mem tails JsMap.empty h t hin
  exact ⟨_, vs, groupByHead_eq hget tails, hk, hx⟩

/-- A string literal. -/
def sx (x : String) : JsString := JsString.ofUtf16 x

/-- Node: `groupByHead([["a","x"],["b","y"],["a","z"]])` is `Map {"a" => [["x"],["z"]], "b" => [["y"]]}`: the shared
head accumulates both tails in encounter order, the new head is appended after it. -/
theorem groupByHead_witness (hget : MapGetSpec) :
    groupByHead [[sx "a", sx "x"], [sx "b", sx "y"], [sx "a", sx "z"]] =
      pure ⟨[(.str (sx "a"), [[sx "x"], [sx "z"]]), (.str (sx "b"), [[sx "y"]])]⟩ := by
  rw [groupByHead_eq hget]
  congr 1


/-- Node: `groupByHead([["a"],[],["a","q"]])` is `Map {"a" => [[], ["q"]]}`: a one-segment tail groups the empty rest,
the empty tail is dropped. -/
theorem groupByHead_witness_empty_rest (hget : MapGetSpec) :
    groupByHead [[sx "a"], [], [sx "a", sx "q"]] = pure ⟨[(.str (sx "a"), [[], [sx "q"]])]⟩ := by
  rw [groupByHead_eq hget]
  congr 1

end TsLeanProofs.GroupByHead

#print axioms TsLeanProofs.GroupByHead.mem_step_self
#print axioms TsLeanProofs.GroupByHead.mem_step_mono
#print axioms TsLeanProofs.GroupByHead.foldl_step_mono
#print axioms TsLeanProofs.GroupByHead.foldl_step_mem
#print axioms TsLeanProofs.GroupByHead.groupByHead_nil
#print axioms TsLeanProofs.GroupByHead.groupByHead_drops_empty
#print axioms TsLeanProofs.GroupByHead.model_mem
#print axioms TsLeanProofs.GroupByHead.groupByHead_mem
#print axioms TsLeanProofs.GroupByHead.groupByHead_witness
