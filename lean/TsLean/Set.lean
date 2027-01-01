import TsLean.Map
/-!
The v0 model of ECMAScript `Set` over primitive keys — EL-COMP-015, ADR-EL-012
(identity on primitives only). Built on `JsKey`/SameValueZero from
`TsLean.Map`.

A `Set` is an insertion-ordered duplicate-free list of keys: `new Set(values)`
keeps the first position of a duplicated value, `add` on a present value is a
no-op that preserves order, `delete`-then-`add` moves the value to the end,
and iteration follows insertion order (ECMA-262 §24.2). Set mutation is
modeled as functional updates; whether a call may mutate a given set is the
front-end's ownership decision (ADR-EL-012).

Node-derived grid tests (`lean/TsLean/Tests/GridCollections.lean`, generated
by `scripts/grids/collections.mjs`) validate the executable model against
JavaScript.
-/
namespace TsLean

/-- An insertion-ordered duplicate-free set of primitive keys. -/
structure JsSet where
  entries : List JsKey
  deriving Repr, DecidableEq

namespace JsSet

variable {ε : Type}

/-- The empty set (`new Set()`). -/
def empty : JsSet := ⟨[]⟩

/-- Whether `k` is present (SameValueZero). Pure: see `JsKey.sameValueZero`
for the `.num .frac` caveat; number keys use `hasM`. -/
def has (s : JsSet) (k : JsKey) : Bool :=
  s.entries.any (·.sameValueZero k)

/-- JS `s.add(v)` (§3) as a functional update: a present value keeps its
position and the set is unchanged; a fresh value is appended. PURE: exact only for string/boolean keys and integral, NaN or infinite number keys; a `.num .frac` key must use `addM` (see `JsKey.sameValueZero`). -/
def add (s : JsSet) (k : JsKey) : JsSet :=
  if s.has k then s else ⟨s.entries ++ [k.canonical]⟩

/-- JS `s.delete(v)` (§3) as a functional update. A later `add` of the
deleted value appends it at the end. PURE: exact only for string/boolean keys and integral, NaN or infinite number keys; a `.num .frac` key must use `deleteM` (see `JsKey.sameValueZero`). -/
def delete (s : JsSet) (k : JsKey) : JsSet :=
  ⟨s.entries.filter (·.sameValueZero k |>.not)⟩

/-- `s.has(v)` with the `frac` fault (§3): a comparison of two `frac` keys
reached before a hit fails `nonIntegral`. -/
def hasM (s : JsSet) (k : JsKey) : JsResult ε Bool :=
  Array.someM (fun e => e.sameValueZeroM k) s.entries

/-- `s.add(v)` with the `frac` fault (§3). It decides before it goes on: a set handed on as an undecided `if`
holds that of each element before it, and the kernel takes the square of their number. -/
def addM (s : JsSet) (k : JsKey) : JsResult ε JsSet := do
  let present ← s.hasM k
  if present then pure s else pure ⟨s.entries ++ [k.canonical]⟩

/-- `addM` is the same step written with one end: it only decides sooner. -/
theorem addM_eq (s : JsSet) (k : JsKey) :
    s.addM (ε := ε) k = (do let present ← s.hasM k; pure (if present then s else ⟨s.entries ++ [k.canonical]⟩)) := by
  unfold addM
  congr 1
  funext present
  cases present <;> rfl

/-- `s.delete(v)` with the `frac` fault (§3). -/
def deleteM (s : JsSet) (k : JsKey) : JsResult ε JsSet := do
  let entries ← Array.filterM (fun e => do
    let same ← e.sameValueZeroM k
    pure !same) s.entries
  pure ⟨entries⟩

/-- JS `s.size` (§3): the number of values as `int`. -/
def size (s : JsSet) : JsNum := .int s.entries.length

/-- JS `s.values()` (§3): the values in insertion order (the snapshot
`for…of` iterates, ADR-EL-010). -/
def values (s : JsSet) : List JsKey := s.entries

/-- JS `new Set(values)` (§3): seeds the set by `add`-ing each value in
order, so a duplicated value keeps its first position — the insertion-order
rule. PURE: exact only for string/boolean keys and integral, NaN or infinite number keys; a `.num .frac` key must use `ofValuesM` (see `JsKey.sameValueZero`). -/
def ofValues (xs : List JsKey) : JsSet :=
  xs.foldl add empty

/-- `new Set(values)` of texts: `ofValues` (`ofTexts_eq`, for every list), without a comparison of each text with those before it where all are
different (see `JsMap.ofTexts`). -/
def ofTexts (xs : List JsString) : JsSet :=
  bif DistinctKeys.allDifferent DistinctKeys.unitsBefore (xs.map (·.units.toList)) then ⟨xs.map .str⟩ else ofValues (xs.map .str)

/-- `ofTexts` is `ofValues`, whether a text stands there twice or not. -/
theorem ofTexts_eq (xs : List JsString) : ofTexts xs = ofValues (xs.map .str) := by
  unfold ofTexts
  cases h : DistinctKeys.allDifferent DistinctKeys.unitsBefore (xs.map (·.units.toList)) with
  | false => rfl
  | true =>
    have nd := DistinctKeys.allDifferent_nodup _ DistinctKeys.unitsBefore_irrefl DistinctKeys.unitsBefore_trans h
    have go (ys : List JsString) (acc : List JsString) (nd : ((acc ++ ys).map (·.units.toList)).Nodup) :
        (ys.map JsKey.str).foldl add ⟨acc.map .str⟩ = ⟨(acc ++ ys).map .str⟩ := by
      induction ys generalizing acc with
      | nil => simp
      | cons y ys ih =>
        have fresh : has ⟨acc.map .str⟩ (.str y) = false := by
          simp only [has, List.any_map, List.any_eq_false, Function.comp, JsKey.sameValueZero]
          intro z hz e
          simp only [List.map_append, List.map_cons, List.nodup_append, List.mem_map] at nd
          exact nd.2.2 _ ⟨z, hz, rfl⟩ _ (by simp; exact .inl rfl) (by rw [eq_of_beq e])
        simp only [List.map_cons, List.foldl_cons]
        rw [show add ⟨acc.map .str⟩ (.str y) = ⟨(acc ++ [y]).map .str⟩ by simp [add, fresh]]
        rw [ih (acc ++ [y]) (by simpa using nd)]; simp
    exact (go xs [] (by simpa using nd)).symm

/-- `new Set(values)` with the `frac` fault (§3): seeds by `addM`, failing as
soon as two `frac` keys are compared (JavaScript would tell `0.5` from `0.7`;
the model does not compare them). This is the form the translator emits for a `Set` of
numbers; `ofValues` is emitted for string and boolean elements only. -/
def ofValuesM (xs : List JsKey) : JsResult ε JsSet :=
  Array.reduceM (fun acc k => acc.addM k) empty xs

/-- `new Set(values)` of numbers: `ofValuesM` (`ofNumbersM_eq`, for every list), without a comparison of each number with those before it where all are whole
and different (see `JsMap.ofNumbersM`). -/
def ofNumbersM (xs : List JsNum) : JsResult ε JsSet := match DistinctKeys.wholeNumbers xs with
  | some l => bif DistinctKeys.allDifferent DistinctKeys.intBefore l then pure ⟨xs.map .num⟩ else ofValuesM (xs.map .num)
  | none => ofValuesM (xs.map .num)

/-- `ofNumbersM` is `ofValuesM`, whatever the numbers are. -/
theorem ofNumbersM_eq (xs : List JsNum) : ofNumbersM (ε := ε) xs = ofValuesM (xs.map .num) := by
  unfold ofNumbersM
  split
  · rename_i l whole
    cases h : DistinctKeys.allDifferent DistinctKeys.intBefore l with
    | false => rfl
    | true =>
      have nd := DistinctKeys.allDifferent_nodup _ DistinctKeys.intBefore_irrefl DistinctKeys.intBefore_trans h
      cases DistinctKeys.wholeNumbers_eq _ whole
      have go (ys acc : List Int) (nd : (acc ++ ys).Nodup) :
          Array.reduceM (ε := ε) (fun (s : JsSet) k => s.addM k) ⟨acc.map fun i => .num (.int i)⟩ (ys.map fun i => .num (.int i)) =
            pure ⟨(acc ++ ys).map fun i => .num (.int i)⟩ := by
        induction ys generalizing acc with
        | nil => simp [Array.reduceM]
        | cons y ys ih =>
          have missing : hasM (ε := ε) ⟨acc.map fun i => .num (.int i)⟩ (.num (.int y)) = pure false := by
            refine JsMap.someM_none _ _ fun k hk => ?_
            obtain ⟨i, hi, rfl⟩ := List.mem_map.mp hk
            exact JsMap.sameValueZeroM_int fun e => (List.nodup_append.mp nd).2.2 i hi y (.head _) e
          rw [List.map_cons, Array.reduceM, addM, missing]
          simp only [pure_bind, JsKey.canonical]
          have := ih (acc ++ [y]) (by simpa using nd)
          simpa using this
      simp only [Bool.cond_true, List.map_map]
      exact (go l [] (by simpa using nd)).symm
  · rfl

/-- JS `new Set(s)` over a `Set` argument (§3; ECMA-262 §24.2.1.1): the source is iterated in insertion order and
every value is `add`ed to a fresh set, so the copy has the same values in the same order. Under value semantics the
copy is the same value, hence an identity definition; it is a named function so the translator's facade row
(`Set.new:copy`) has a name to emit and the lemma below states why it is faithful. -/
def copy (s : JsSet) : JsSet := s

@[simp] theorem copy_eq (s : JsSet) : copy s = s := rfl

end JsSet
end TsLean
