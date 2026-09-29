import TsLean
import TsLean.Map
import TsLeanCorpus.Apps.GroupByHead

/-!
# GroupByHead — proofs over the GENERATED corpus (T-P2-11k)

Every theorem below is stated over the emitted definition
`TsLeanCorpus.Apps.GroupByHead.groupByHead`
(`lean/TsLeanCorpus/Apps/GroupByHead.lean`), not over a re-derived model.

## What is emitted (read first)

```
def groupByHead (tails) : JsResult TslValue (JsMap (List (List JsString))) :=
  let groups := JsMap.empty
  do forIn tails () fun tail _ => do
       let idx ← Array.atIndex tail (.int 0)
       if idx.isNone then yield ()
       else
         rest ← ext_slice tail (.int 1); head ← idx.getDM ..;
         existing ← ext_Map_get groups head
         if existing.isNone then (_ ← ext_Map_set groups head [rest]; yield ())
         else                    (_ ← ext_Array_push existing_some rest; yield ())
  pure groups
```

`groups` is an immutable `let` and the loop state is `Unit`: the emitted
`Map#set` / `Array#push` calls are opaque externals whose results are bound to
`_` and DROPPED (receiver mutation is not threaded: T-P0-23 open item 2,
T-P3-02, T-P3-08).  The function therefore returns `JsMap.empty` on every normal
completion, whereas the TypeScript function returns the grouped map
(`groupByHead([["a","x"],["b","y"],["a","z"]])` is
`Map {a => [[x],[z]], b => [[y]]}`, Node on `fixtures/apps/group-by-head.ts`).
**Every legacy theorem about the grouping itself (`groupByHead_mem`,
`groupByFirstGo_mem`, `groupByHead_witness`, ...) is true of the TypeScript
program and FALSE of the emitted Lean**: `legacy_groupByHead_mem_false` and
`groupByHead_witness_diverges` prove that.  What can be proved about the
emitted function is proved below.  See `.plan/reports/P2-proof-port/T-P2-11k.md`.

## Assumptions (named, satisfiable)

Three of the four `opaque ext_*` externals of this module can be reached
(`Array#push` sits in the `else` branch, unreachable because `groups` is always
empty: `groupByHead_eq_empty` needs no push hypothesis).  They are constrained
only by `SliceSpec`, `MapGetSpec`, `MapSetSpec`: predicates over an arbitrary
function, each proved satisfiable (`*_satisfiable`).  `groupByHead_nil`,
`groupByHead_cons_nil`, `groupByHead_ok_empty` and `groupByHead_only_empty_tails`
need no hypothesis.
-/

namespace TsLeanProofs.GroupByHead

open TsLean TsLeanCorpus.Apps.GroupByHead
open TsLeanCorpus.External

/-! ## Hypotheses on the opaque externals -/

section Specs

variable {ε : Type}

/-- `tail.slice(1)` (ECMA-262 §23.1.3.28) on the only index the module uses. -/
def SliceSpec (f : List JsString → JsNum → JsResult ε (List JsString)) : Prop :=
  ∀ xs, f xs (.int 1) = pure (xs.drop 1)

/-- `Map#get` on a string key (ECMA-262 §24.1.3.6): the model's `JsMap.get`. -/
def MapGetSpec (g : JsMap (List (List JsString)) → JsString →
    JsResult ε (Option (List (List JsString)))) : Prop :=
  ∀ m k, g m k = pure (m.get (.str k))

/-- `Map#set` on a string key (§24.1.3.9) as a functional update: the model's
`JsMap.set` (whether the receiver may be mutated is the front-end's decision). -/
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

end Specs

/-- The three reachable externals of `groupByHead`, constrained. -/
def Specs : Prop :=
  SliceSpec (ε := TslValue) ext_es_ReadonlyArray_prototype_slice_fe09fd66 ∧
  MapGetSpec (ε := TslValue) ext_es_Map_prototype_get_f5d10786 ∧
  MapSetSpec (ε := TslValue) ext_es_Map_prototype_set_4366b6c9

/-- The hypotheses are jointly satisfiable: they constrain three independent
functions, and each has a model. (The emitted constants are `opaque`; the
predicates are about an arbitrary function of the same type.) -/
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

/-! ## Unconditional facts -/

variable {ε : Type}

theorem atIndex_zero {α : Type} (xs : List α) :
    Array.atIndex xs (JsNum.int 0) = (pure xs[0]? : JsResult ε _) := by
  cases xs <;> simp [Array.atIndex]

/-- No tails, no groups (legacy `groupByFirst_nil`, restated over the emitted
function). -/
theorem groupByHead_nil : groupByHead [] = pure JsMap.empty := rfl

/-- An empty tail (no head) is skipped: `if (head === undefined) continue`
(legacy `groupByFirst_drops_empty`), with no hypothesis and for the whole
result (faults and divergence included). -/
theorem groupByHead_cons_nil (rest : List (List JsString)) :
    groupByHead ([] :: rest) = groupByHead rest := by
  unfold groupByHead
  simp [atIndex_zero]

/-- **The emitted function can only ever return the empty map.**  No
hypothesis on the externals: whatever they do, a normal completion carries
`JsMap.empty`, because `groups` is never rebound.  This is the divergence from
the TypeScript program (module docstring). -/
theorem groupByHead_ok_empty (tails : List (List JsString))
    (m : JsMap (List (List JsString))) (h : groupByHead tails = pure m) :
    m = JsMap.empty := by
  unfold groupByHead at h
  simp only [] at h
  obtain ⟨_, _, h2⟩ := (Spec.bind_eq_pure_iff _ _ _).1 h
  exact (Spec.pure_inj.1 h2).symm

/-- The loop helper: a loop whose body always yields `()` returns `()`. -/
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

/-- Tails that are all empty never reach an external: the result is the empty
map, unconditionally. -/
theorem groupByHead_only_empty_tails (tails : List (List JsString))
    (h : ∀ t ∈ tails, t = []) : groupByHead tails = pure JsMap.empty := by
  unfold groupByHead
  dsimp only
  rw [forIn_unit_pure]
  · simp
  · intro t ht
    have := h t ht
    subst this
    simp [atIndex_zero]

/-! ## Under the (satisfiable) hypotheses on the externals -/

/-- Under `Specs` the emitted function terminates normally on every input, and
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

theorem failModel_bind {α β : Type} (e : ModelError) (f : α → JsResult ε β) :
    (failModel e >>= f) = failModel e := rfl

theorem failModel_map {α β : Type} (e : ModelError) (f : α → β) :
    (f <$> (failModel e : JsResult ε α)) = failModel e := rfl

/-- The first tail with a head that makes the `slice` external fault makes the
whole call fault the same way (the loop body runs in order, `for…of`,
ECMA-262 §14.7.5); no other external is consulted. -/
theorem groupByHead_first_slice_fault (h : JsString) (tl : List JsString)
    (rest : List (List JsString)) (e : ModelError)
    (hf : ext_es_ReadonlyArray_prototype_slice_fe09fd66 (ε := TslValue) (h :: tl) (JsNum.int 1)
      = failModel e) :
    groupByHead ((h :: tl) :: rest) = failModel e := by
  unfold groupByHead
  simp [atIndex_zero, hf, failModel_bind, failModel_map]

/-- The value the TypeScript program returns on the legacy witness input
`[["a","x"],["b","y"],["a","z"]]`, as a model map (`node` on
`fixtures/apps/group-by-head.ts`:
`[["a",[["x"],["z"]]],["b",[["y"]]]]`, insertion order). -/
def tsWitnessResult : JsMap (List (List JsString)) :=
  ⟨[(.str (JsString.ofUtf16 "a"), [[JsString.ofUtf16 "x"], [JsString.ofUtf16 "z"]]),
    (.str (JsString.ofUtf16 "b"), [[JsString.ofUtf16 "y"]])]⟩

/-- The legacy witness (`groupByHead_witness`) is FALSE of the emitted Lean:
the emitted function returns the empty map, which is not what TypeScript
returns. -/
theorem groupByHead_witness_diverges (hs : Specs) :
    groupByHead [[JsString.ofUtf16 "a", JsString.ofUtf16 "x"],
                 [JsString.ofUtf16 "b", JsString.ofUtf16 "y"],
                 [JsString.ofUtf16 "a", JsString.ofUtf16 "z"]] = pure JsMap.empty ∧
    JsMap.empty ≠ tsWitnessResult := by
  refine ⟨groupByHead_eq_empty hs _, ?_⟩
  simp [tsWitnessResult, JsMap.empty]

/-- The legacy load-bearing promise (`groupByHead_mem`: every non-empty tail
`h :: t` ends up grouped under `h` with `t` in the group) is refuted for the
emitted function: it fails already for the single tail `["a"]`. -/
theorem legacy_groupByHead_mem_false (hs : Specs) :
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

end TsLeanProofs.GroupByHead
