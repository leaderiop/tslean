import TsLean
import TsLean.Spec
import TsLeanCorpus.Apps.FieldPathProject
import TsLeanProofs.GroupByHead

/-!
# FieldPathProject — proofs over the GENERATED corpus (T-P2-11m, T-P2-31, T-P2-28)

Every theorem below is stated over the emitted definitions of
`lean/TsLeanCorpus/Apps/FieldPathProject.lean`: `grantsWhole`, `groupByHead`, `projectRec` and `project`
(`TsLeanCorpus.Apps.FieldPathProject.*`).

## What is extracted

Since T-P6-74, `fixtures/golden/tsir/manifest.json` lists nothing of `apps/field-path-project.ts` under `refused`:
`isPlainObject`, `grantsWhole`, `groupByHead`, `projectRec` (a `partial_fixpoint` over `JsMap Unknown`) and `project`
all extract.  The refusals this module used to record (`isPlainObject` TSL-E101, `projectRec`/`project` TSL-E106, later
E230/E116/E101) are history: T-P2-11m and T-P2-28's handoff log keep them.

## Legacy counterparts (`proof/Proof/FieldPathProject.lean`)

| Legacy | Here |
| --- | --- |
| `project_empty_specs` (`project (Json.obj [("a", Json.str "x")]) [] = Json.obj []`) | `project_empty_specs` (that input), `project_nil` (every input) |

The rest is new (T-P2-28): the structural facts the differential tests leave open, i.e. the order of the per-entry
branches of `projectRec` (`childTails === undefined` → `grantsWhole` → non-object → recurse), each pinned by a theorem
whose input reaches exactly that branch:

| Branch | Theorem |
| --- | --- |
| the whole value is granted (`grantsWhole(tails)`) | `projectRec_of_grantsWhole`, `project_starstar` |
| `childTails === undefined`: dropped, or kept under `*` (a plain object emptied) | `project_drops_unrequested`, `project_star` |
| `grantsWhole(childTails)` before the object test: an object child is kept whole | `project_grant_before_object` |
| a non-object child with deeper tails is dropped | `project_non_object_dropped` |
| a plain-object child is projected recursively | `project_recurse` (through `projectRec_one_segment`) |

`grantsWhole` is proved completely (`grantsWhole_eq`, no hypothesis).  `groupByHead` is the same emitted body as
`TsLeanCorpus.Apps.GroupByHead.groupByHead` (`groupByHead_eq_app`), so the port of the legacy `GroupByHead` theorems in
`TsLeanProofs.GroupByHead` carries over (`groupByHead_mem`, `groupByHead_witness`).

History (superseded: fixed by refusal in T-P0-47).  Before T-P0-47 this module's `groupByHead` was emitted with the
`Map#set` / `Array#push` results dropped, so it could only return the empty map; T-P2-11m proved that divergence.
T-P0-47 refused the declaration (TSL-E313, CCR-EL-151) and T-P2-31 re-ported the theorems once the builder extracted
as a rebinding; the analysis is kept in `.plan/reports/P2-proof-port/T-P2-11m.md`.

## Assumptions

None for `grantsWhole`, `projectRec_of_grantsWhole`, `project_starstar` and `project_nil_empty_data`.  Two opaque
externals stay unmodelled by the facade, so the theorems that run them take named hypotheses, each satisfiable by the
model's own `JsMap.get`:

- `TsLeanProofs.GroupByHead.MapGetSpec`: `Map.prototype.get` inside `groupByHead` (`mapGetSpec_satisfiable`);
- `ReadonlyMapGetSpec`: `ReadonlyMap.prototype.get` (`deeper.get(key)` in `projectRec`), the external
  `ext_es_ReadonlyMap_prototype_get_f5d10786` is the model's `JsMap.get` on a string key, without fault
  (`readonlyMapGetSpec_satisfiable`).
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

/-! ## `projectRec` and `project` (T-P2-28) -/

/-- `ReadonlyMap.prototype.get` (the `deeper.get(key)` of `projectRec`) is the model's `JsMap.get` on a string key,
without fault. The external is opaque in the corpus; this is the one hypothesis the `projectRec` theorems add. -/
def ReadonlyMapGetSpec : Prop :=
  ∀ {ε : Type} (m : JsMap (List (List JsString))) (k : JsString),
    TsLeanCorpus.External.ext_es_ReadonlyMap_prototype_get_f5d10786 (ε := ε) m k = pure (m.get (.str k))

/-- `ReadonlyMapGetSpec`'s equation has a solution: the model's own `get`. -/
theorem readonlyMapGetSpec_satisfiable :
    ∃ g : ∀ {ε : Type}, JsMap (List (List JsString)) → JsString → JsResult ε (Option (List (List JsString))),
      ∀ {ε : Type} (m : JsMap (List (List JsString))) (k : JsString), g (ε := ε) m k = pure (m.get (.str k)) :=
  ⟨fun m k => pure (m.get (.str k)), fun _ _ => rfl⟩

/-- `TsLean.Array.mapM` with a callback that returns a pure value is the pure `List.map`. -/
theorem mapM_pure {α β : Type} (f : α → JsResult ε β) (g : α → β) (h : ∀ x, f x = pure (g x)) :
    ∀ xs : List α, TsLean.Array.mapM f xs = pure (xs.map g) := by
  intro xs; induction xs with
  | nil => rfl
  | cons x xs ih => simp [TsLean.Array.mapM, h, ih]

/-- `TsLean.Array.filterM` with a predicate that returns a pure boolean is the pure `List.filter`. -/
theorem filterM_pure {α : Type} (p : α → JsResult ε Bool) (q : α → Bool) (h : ∀ x, p x = pure (q x)) :
    ∀ xs : List α, TsLean.Array.filterM p xs = pure (xs.filter q) := by
  intro xs; induction xs with
  | nil => rfl
  | cons x xs ih => simp only [TsLean.Array.filterM, h, ih, pure_bind, List.filter_cons]

/-- The `.filter(e => e !== undefined)` then `!` of `projectRec`: the present values, in order. -/
theorem mapM_getDM_filter_isSome {β : Type} (e : JsResult ε β) :
    ∀ l : List (Option β), TsLean.Array.mapM (fun o => o.getDM e) (l.filter Option.isSome) = pure (l.filterMap id) := by
  intro l; induction l with
  | nil => rfl
  | cons o l ih =>
    cases o with
    | none => simpa only [List.filter_cons, Option.isSome_none, Bool.false_eq_true, ite_false, List.filterMap_cons,
        id] using ih
    | some b =>
      have hf : (some b :: l).filter Option.isSome = some b :: l.filter Option.isSome := by simp
      rw [hf]; simp only [TsLean.Array.mapM]; rw [ih]; simp [Option.getDM]

/-- The first branch: when the tails grant the whole value, `projectRec` returns it unchanged, before any entry is
read. No hypothesis. -/
theorem projectRec_of_grantsWhole (value : JsMap Unknown) (tails : List (List JsString))
    (h : grantsWhole (ε := TslValue) tails = pure true) : projectRec value tails = pure (some value) := by
  rw [projectRec.eq_1, h]; rfl

/-- No tails: nothing is granted, every entry is dropped (its `childTails` is `undefined` and no `*` is present), so
`projectRec` returns `undefined`, for every value. -/
theorem projectRec_nil (hget : ReadonlyMapGetSpec) (value : JsMap Unknown) :
    projectRec value [] = pure none := by
  rw [projectRec.eq_1, grantsWhole_nil]
  simp only [pure_bind, Bool.false_eq_true, ite_false]
  simp [TsLean.Array.filterM, TsLean.Array.someM, groupByHead_eq_app, TsLeanProofs.GroupByHead.groupByHead_nil]
  rw [mapM_pure _ (fun _ => none)]
  · simp only [pure_bind]
    rw [filterM_pure _ Option.isSome (fun _ => rfl)]
    have : (value.ownEntries.map (fun _ => (none : Option (JsString × Unknown)))).filter Option.isSome = [] := by
      simp [List.filter_map, Function.comp_def]
    rw [this]; rfl
  · intro x; rw [hget]; simp [JsMap.get, JsMap.empty]

/-- An empty object needs no hypothesis: no entry, so no `get` runs. -/
theorem projectRec_nil_empty_data : projectRec JsMap.empty [] = pure none := by
  rw [projectRec.eq_1]; rfl

/-- One single-segment spec `k` (neither `*` nor `**`) keeps exactly the entries with key `k`, each whole (its
`childTails` is `[[]]`, which `grantsWhole` grants), in their order; `undefined` when there is none. -/
theorem projectRec_one_segment (hget : ReadonlyMapGetSpec) (hm : TsLeanProofs.GroupByHead.MapGetSpec)
    (v : JsMap Unknown) (k : JsString) (h1 : k ≠ JsString.ofUtf16 "*") (h2 : k ≠ JsString.ofUtf16 "**") :
    projectRec v [[k]] =
      pure (if (v.ownEntries.filter (fun p => p.1.units == k.units)).isEmpty then none
        else some (JsMap.fromEntries (v.ownEntries.filter (fun p => p.1.units == k.units)))) := by
  have hg : ∀ m k, TsLeanCorpus.External.ext_es_ReadonlyMap_prototype_get_f5d10786 (ε := TslValue) m k
      = pure (m.get (.str k)) := fun m k => hget m k
  rw [projectRec.eq_1]
  simp [hg, groupByHead_eq_app, TsLeanProofs.GroupByHead.groupByHead_eq hm, grantsWhole_eq, isEmptyTail,
    isStarStarTail, h1, h2, TsLean.Array.filterM, TsLean.Array.someM, JsNum.strictEq, Array.length, getIndex_zero,
    TsLeanProofs.GroupByHead.model, TsLeanProofs.GroupByHead.step, JsMap.get, JsMap.empty, JsMap.set, JsMap.has,
    JsKey.sameValueZero]
  rw [mapM_pure _ (fun p => if p.1.units == k.units then some p else none)]
  · simp only [pure_bind]
    rw [filterM_pure _ Option.isSome (fun _ => rfl)]
    simp only [pure_bind]
    rw [mapM_getDM_filter_isSome]
    have hfm : ∀ l : List (JsString × Unknown),
        (l.map (fun p => if (p.1.units == k.units) = true then some p else none)).filterMap id
          = l.filter (fun p => p.1.units == k.units) := by
      intro l; induction l with
      | nil => rfl
      | cons q l ih =>
        cases hq : (q.1.units == k.units) <;>
          simp only [List.map_cons, List.filter_cons, hq, List.filterMap_cons, id_eq, ih, Bool.false_eq_true,
            ite_false, ite_true]
    rw [hfm]
    cases (List.filter (fun p => p.fst.units == k.units) v.ownEntries) <;> rfl
  · intro p
    by_cases hk : k.units = p.1.units
    · simp [hk, Option.getDM]
    · have hk' : ¬ p.1.units = k.units := fun h => hk h.symm
      simp [hk, hk']

/-- Legacy `project_empty_specs`, for every object: `project(data, [])` is `Object.fromEntries([])`, the empty
object (`projectRec` returns `undefined`). -/
theorem project_nil (hget : ReadonlyMapGetSpec) (data : JsMap Unknown) :
    project data [] = pure JsMap.empty := by
  unfold project
  simp [TsLean.Array.mapM, projectRec_nil hget]

/-- Legacy `project_empty_specs`: `project({a: "x"}, [])` is `{}`. -/
theorem project_empty_specs (hget : ReadonlyMapGetSpec) :
    project ⟨[(.str (JsString.ofUtf16 "a"), Unknown.str (JsString.ofUtf16 "x"))]⟩ [] = pure JsMap.empty :=
  project_nil hget _

/-- `project({}, [])` is `{}`, with no hypothesis (no entry, no `get`). -/
theorem project_nil_empty_data : project JsMap.empty [] = pure JsMap.empty := by
  unfold project
  simp [TsLean.Array.mapM, projectRec_nil_empty_data]

theorem split_a : JsString.split (ε := TslValue) (JsString.ofUtf16 "a") (some (JsString.ofUtf16 ".")) none
    = pure [JsString.ofUtf16 "a"] := by rfl

theorem split_ab : JsString.split (ε := TslValue) (JsString.ofUtf16 "a.b") (some (JsString.ofUtf16 ".")) none
    = pure [JsString.ofUtf16 "a", JsString.ofUtf16 "b"] := by rfl

theorem split_star : JsString.split (ε := TslValue) (JsString.ofUtf16 "*") (some (JsString.ofUtf16 ".")) none
    = pure [JsString.ofUtf16 "*"] := by rfl

theorem split_starstar : JsString.split (ε := TslValue) (JsString.ofUtf16 "**") (some (JsString.ofUtf16 ".")) none
    = pure [JsString.ofUtf16 "**"] := by rfl

/-- `project(data, ["**"])` is `data`, whatever `data` is: the recursive wildcard grants the whole value in the first
branch. No hypothesis. -/
theorem project_starstar (data : JsMap Unknown) : project data [JsString.ofUtf16 "**"] = pure data := by
  unfold project
  simp only [TsLean.Array.mapM, split_starstar, pure_bind]
  rw [projectRec_of_grantsWhole _ _ (grantsWhole_of_starstar _ (by simp))]
  rfl

/-- `project({a: "x", b: "y"}, ["a"])` is `{a: "x"}`: `b`'s `childTails` is `undefined` (dropped, no `*`), `a`'s
is `[[]]` (granted whole). -/
theorem project_drops_unrequested (hget : ReadonlyMapGetSpec) (hm : TsLeanProofs.GroupByHead.MapGetSpec) :
    project ⟨[(.str (JsString.ofUtf16 "a"), Unknown.str (JsString.ofUtf16 "x")),
        (.str (JsString.ofUtf16 "b"), Unknown.str (JsString.ofUtf16 "y"))]⟩ [JsString.ofUtf16 "a"]
      = pure (JsMap.fromEntries [(JsString.ofUtf16 "a", Unknown.str (JsString.ofUtf16 "x"))]) := by
  have hg : ∀ m k, TsLeanCorpus.External.ext_es_ReadonlyMap_prototype_get_f5d10786 (ε := TslValue) m k
      = pure (m.get (.str k)) := fun m k => hget m k
  unfold project
  simp only [TsLean.Array.mapM, split_a, pure_bind]
  rw [projectRec.eq_1]
  simp only [hg, groupByHead_eq_app, TsLeanProofs.GroupByHead.groupByHead_eq hm]
  rfl

/-- `project({a: {b: "x"}}, ["a"])` is `{a: {b: "x"}}`: `grantsWhole(childTails)` is tested before the object test,
so an object child is kept whole, not projected. -/
theorem project_grant_before_object (hget : ReadonlyMapGetSpec) (hm : TsLeanProofs.GroupByHead.MapGetSpec) :
    project ⟨[(.str (JsString.ofUtf16 "a"), Unknown.obj [(JsString.ofUtf16 "b", Unknown.str (JsString.ofUtf16 "x"))])]⟩
        [JsString.ofUtf16 "a"]
      = pure (JsMap.fromEntries
          [(JsString.ofUtf16 "a", Unknown.obj [(JsString.ofUtf16 "b", Unknown.str (JsString.ofUtf16 "x"))])]) := by
  have hg : ∀ m k, TsLeanCorpus.External.ext_es_ReadonlyMap_prototype_get_f5d10786 (ε := TslValue) m k
      = pure (m.get (.str k)) := fun m k => hget m k
  unfold project
  simp only [TsLean.Array.mapM, split_a, pure_bind]
  rw [projectRec.eq_1]
  simp only [hg, groupByHead_eq_app, TsLeanProofs.GroupByHead.groupByHead_eq hm]
  rfl

/-- `project({a: "x"}, ["a.b"])` is `{}`: a non-object child asked for deeper is dropped (no `*`), so `projectRec`
returns `undefined` and `project` falls back to `Object.fromEntries([])`. -/
theorem project_non_object_dropped (hget : ReadonlyMapGetSpec) (hm : TsLeanProofs.GroupByHead.MapGetSpec) :
    project ⟨[(.str (JsString.ofUtf16 "a"), Unknown.str (JsString.ofUtf16 "x"))]⟩ [JsString.ofUtf16 "a.b"]
      = pure (JsMap.fromEntries []) := by
  have hg : ∀ m k, TsLeanCorpus.External.ext_es_ReadonlyMap_prototype_get_f5d10786 (ε := TslValue) m k
      = pure (m.get (.str k)) := fun m k => hget m k
  unfold project
  simp only [TsLean.Array.mapM, split_ab, pure_bind]
  rw [projectRec.eq_1]
  simp only [hg, groupByHead_eq_app, TsLeanProofs.GroupByHead.groupByHead_eq hm]
  rfl

/-- `project({a: {b: "x"}, c: "y"}, ["*"])` is `{a: {}, c: "y"}`: under `*` every key's `childTails` is `undefined`;
a plain-object child becomes the empty object, any other child is kept. -/
theorem project_star (hget : ReadonlyMapGetSpec) (hm : TsLeanProofs.GroupByHead.MapGetSpec) :
    project ⟨[(.str (JsString.ofUtf16 "a"), Unknown.obj [(JsString.ofUtf16 "b", Unknown.str (JsString.ofUtf16 "x"))]),
        (.str (JsString.ofUtf16 "c"), Unknown.str (JsString.ofUtf16 "y"))]⟩ [JsString.ofUtf16 "*"]
      = pure (JsMap.fromEntries
          [(JsString.ofUtf16 "a", Unknown.obj (JsMap.fromEntries ([] : List (JsString × Unknown))).ownEntries),
           (JsString.ofUtf16 "c", Unknown.str (JsString.ofUtf16 "y"))]) := by
  have hg : ∀ m k, TsLeanCorpus.External.ext_es_ReadonlyMap_prototype_get_f5d10786 (ε := TslValue) m k
      = pure (m.get (.str k)) := fun m k => hget m k
  unfold project
  simp only [TsLean.Array.mapM, split_star, pure_bind]
  rw [projectRec.eq_1]
  simp only [hg, groupByHead_eq_app, TsLeanProofs.GroupByHead.groupByHead_eq hm]
  rfl

/-- `project({a: {b: "x", c: "y"}}, ["a.b"])` is `{a: {b: "x"}}`: a plain-object child with deeper tails is projected
by the recursive `projectRec` call (the last branch), here `projectRec_one_segment`. -/
theorem project_recurse (hget : ReadonlyMapGetSpec) (hm : TsLeanProofs.GroupByHead.MapGetSpec) :
    project ⟨[(.str (JsString.ofUtf16 "a"), Unknown.obj [(JsString.ofUtf16 "b", Unknown.str (JsString.ofUtf16 "x")),
        (JsString.ofUtf16 "c", Unknown.str (JsString.ofUtf16 "y"))])]⟩ [JsString.ofUtf16 "a.b"]
      = pure (JsMap.fromEntries [(JsString.ofUtf16 "a",
          Unknown.obj (JsMap.fromEntries [(JsString.ofUtf16 "b", Unknown.str (JsString.ofUtf16 "x"))]).ownEntries)]) := by
  have hg : ∀ m k, TsLeanCorpus.External.ext_es_ReadonlyMap_prototype_get_f5d10786 (ε := TslValue) m k
      = pure (m.get (.str k)) := fun m k => hget m k
  -- the inner call `projectRec child [["b"]]`, by `projectRec_one_segment`; every other call unchanged
  have hrec : projectRec = fun v t => if t = [[JsString.ofUtf16 "b"]] then
      pure (if (v.ownEntries.filter (fun p => p.1.units == (JsString.ofUtf16 "b").units)).isEmpty then none
        else some (JsMap.fromEntries (v.ownEntries.filter (fun p => p.1.units == (JsString.ofUtf16 "b").units))))
      else projectRec v t := by
    funext v t
    split
    · subst t; exact projectRec_one_segment hget hm v _ (by decide) (by decide)
    · rfl
  unfold project
  simp only [TsLean.Array.mapM, split_ab, pure_bind]
  rw [projectRec.eq_1]
  simp only [hg, groupByHead_eq_app, TsLeanProofs.GroupByHead.groupByHead_eq hm]
  rw [hrec]
  rfl

end TsLeanProofs.FieldPathProject
