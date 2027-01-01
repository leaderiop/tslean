import TsLean.Num
import TsLean.String
import TsLean.Array
import TsLean.DistinctKeys
import TsLean.Result
/-!
The v0 model of ECMAScript `Map` (and the shared key vocabulary) over
primitive keys — EL-COMP-015, ADR-EL-012. `Set` lives in `TsLean.Set` on top
of the `JsKey` type defined here.

A `Map` is an insertion-ordered association list: `new Map(entries)` keeps the
first position of a duplicated key while its value is overwritten,
`delete`-then-`set` moves the key to the end, and iteration follows insertion
order (ECMA-262 §24.1.2, Table: [[MapData]] is an ordered list). Map mutation
is modeled as functional updates; whether a call may mutate a given map is
the front-end's ownership decision (ADR-EL-012).

Node-derived grid tests (`lean/TsLean/Tests/GridCollections.lean`, generated
by `scripts/grids/collections.mjs`) validate the executable model against
JavaScript.
-/
namespace TsLean

/-- The vocabulary of primitive map/set keys (ADR-EL-012: identity on
primitives only). Object keys are refused by the front-end (§1 of
EL-COMP-015). -/
inductive JsKey where
  | num (v : JsNum)
  | str (v : JsString)
  | bool (v : Bool)
  deriving Repr, DecidableEq

/-- The key that a map or set keeps (ECMA-262 §24.5.1 CanonicalizeKeyedCollectionKey): 0 for -0. -/
def JsKey.canonical : JsKey → JsKey
  | .num .negZero => .num (.int 0)
  | k => k

@[simp] theorem JsKey.canonical_str (s : JsString) : (JsKey.str s).canonical = .str s := rfl
@[simp] theorem JsKey.canonical_bool (b : Bool) : (JsKey.bool b).canonical = .bool b := rfl
@[simp] theorem JsKey.canonical_int (i : Int) : (JsKey.num (.int i)).canonical = .num (.int i) := rfl

/-- SameValueZero key equality (ECMA-262 §7.2.11): NaN equals NaN, either
zero sign matches, and only same-typed keys can ever be equal.

PURE: two fractions are compared by their value here, which the model does
not do for a program until T-P11-05 (EL-COMP-006 §4). Use `JsKey.sameValueZeroM`
(and the `…M` operations of `JsMap`/`JsSet`) for `number` keys; the translator
does. String and boolean keys are exact here. -/
def JsKey.sameValueZero (a b : JsKey) : Bool :=
  match a, b with
  | .num x, .num y => (match x, y with | .nan, .nan => true | .negZero, .int i | .int i, .negZero => decide (i = 0) | _, _ => x == y)
  | .str x, .str y => x == y
  | .bool x, .bool y => x == y
  | _, _ => false

/-- SameValueZero key equality with the `frac` fault (ECMA-262 §7.2.11):
number keys go through `Array.sameValueZeroNumM`, so two `.num .frac` keys
fail `nonIntegral` instead of being guessed equal; every other pair is decided
exactly like `JsKey.sameValueZero`. -/
def JsKey.sameValueZeroM {ε : Type} (a b : JsKey) : JsResult ε Bool :=
  match a, b with
  | .num x, .num y => Array.sameValueZeroNumM x y
  | _, _ => pure (a.sameValueZero b)

/-- An insertion-ordered `Map` from primitive keys to values of type `α`.
The `entries` list is duplicate-free in keys and ordered by first
insertion. -/
structure JsMap (α : Type) where
  entries : List (JsKey × α)
  deriving Repr, DecidableEq

namespace JsMap

variable {ε α : Type}

/-- The empty map (`new Map()`). -/
def empty : JsMap α := ⟨[]⟩

/-- Whether `k` is present (SameValueZero). Pure: see `JsKey.sameValueZero`
for the `.num .frac` caveat; number keys use `hasM`. -/
def has (m : JsMap α) (k : JsKey) : Bool :=
  m.entries.any (fun p => p.1.sameValueZero k)

/-- JS `m.get(k)` (§2): the value at the first entry with key `k`, else
`none` (undefined). PURE: exact only for string/boolean keys and integral, NaN or infinite number keys; a `.num .frac` key must use `getM` (see `JsKey.sameValueZero`). -/
def get (m : JsMap α) (k : JsKey) : Option α :=
  match m.entries.find? (fun p => p.1.sameValueZero k) with
  | some p => some p.2
  | none => none

/-- JS `m.set(k, v)` (§2) as a functional update: an existing key keeps its
position and receives the new value; a fresh key is appended. PURE: exact only for string/boolean keys and integral, NaN or infinite number keys; a `.num .frac` key must use `setM` (see `JsKey.sameValueZero`). -/
def set (m : JsMap α) (k : JsKey) (v : α) : JsMap α :=
  if m.has k then
    ⟨m.entries.map (fun p => if p.1.sameValueZero k then (p.1, v) else p)⟩
  else
    ⟨m.entries ++ [(k.canonical, v)]⟩

/-- JS `m.delete(k)` (§2) as a functional update. A later `set` of the
deleted key appends it at the end — the instruction-1 ordering row. PURE: exact only for string/boolean keys and integral, NaN or infinite number keys; a `.num .frac` key must use `deleteM` (see `JsKey.sameValueZero`). -/
def delete (m : JsMap α) (k : JsKey) : JsMap α :=
  ⟨m.entries.filter (fun p => !p.1.sameValueZero k)⟩

/-- `m.has(k)` with the `frac` fault (§2): a comparison of two `frac` keys
reached before a hit fails `nonIntegral`. -/
def hasM (m : JsMap α) (k : JsKey) : JsResult ε Bool :=
  Array.someM (fun p => p.1.sameValueZeroM k) m.entries

/-- `m.get(k)` with the `frac` fault (§2). -/
def getM (m : JsMap α) (k : JsKey) : JsResult ε (Option α) := do
  let hit ← Array.findM (fun p => p.1.sameValueZeroM k) m.entries
  pure (hit.map (·.2))

/-- `m.set(k, v)` with the `frac` fault (§2): the same functional update as
`set`, deciding key equality by `sameValueZeroM`. -/
def setM (m : JsMap α) (k : JsKey) (v : α) : JsResult ε (JsMap α) := do
  let present ← m.hasM k
  if present then
    let entries ← Array.mapM (fun p => do
      let same ← p.1.sameValueZeroM k
      pure (if same then (p.1, v) else p)) m.entries
    pure ⟨entries⟩
  else
    pure ⟨m.entries ++ [(k.canonical, v)]⟩

/-- `m.delete(k)` with the `frac` fault (§2). -/
def deleteM (m : JsMap α) (k : JsKey) : JsResult ε (JsMap α) := do
  let entries ← Array.filterM (fun p => do
    let same ← p.1.sameValueZeroM k
    pure !same) m.entries
  pure ⟨entries⟩

/-- JS `m.size` (§2): the number of entries as `int`. -/
def size (m : JsMap α) : JsNum := .int m.entries.length

/-- JS `m.keys()` (§2): the keys in insertion order (the snapshot `for…of`
iterates, ADR-EL-010). -/
def keys (m : JsMap α) : List JsKey := m.entries.map (·.1)

/-- JS `m.values()` (§2): the values in insertion order. -/
def values (m : JsMap α) : List α := m.entries.map (·.2)

/-- JS `m.entries()` (§2): the key/value pairs in insertion order. -/
def entriesOf (m : JsMap α) : List (JsKey × α) := m.entries

/-- JS `new Map(entries)` (§2): seeds the map by `set`-ting each pair in
order, so a duplicated key keeps its first position while its value is
overwritten — the instruction-1 rule. PURE: exact only for string/boolean keys and integral, NaN or infinite number keys; a `.num .frac` key must use `ofEntriesM` (see `JsKey.sameValueZero`). -/
def ofEntries (xs : List (JsKey × α)) : JsMap α :=
  xs.foldl (fun acc p => set acc p.1 p.2) empty

/-- `new Map(entries)` with keys that are texts: `ofEntries` (`ofTexts_eq`, for every list). Where the keys are all different the entries are the map, and
Lean does not compare each key with those before it; a list with a key twice is built by `ofEntries`. -/
def ofTexts (xs : List (JsString × α)) : JsMap α :=
  bif DistinctKeys.allDifferent DistinctKeys.unitsBefore (xs.map (·.1.units.toList)) then ⟨xs.map fun p => (.str p.1, p.2)⟩ else ofEntries (xs.map fun p => (.str p.1, p.2))

/-- `ofTexts` is `ofEntries`, whether a key stands there twice or not. -/
theorem ofTexts_eq (xs : List (JsString × α)) : ofTexts xs = ofEntries (xs.map fun p => (.str p.1, p.2)) := by
  unfold ofTexts
  cases h : DistinctKeys.allDifferent DistinctKeys.unitsBefore (xs.map (·.1.units.toList)) with
  | false => rfl
  | true =>
    have nd := DistinctKeys.allDifferent_nodup _ DistinctKeys.unitsBefore_irrefl DistinctKeys.unitsBefore_trans h
    have go (ys acc : List (JsString × α)) (nd : ((acc ++ ys).map (·.1.units.toList)).Nodup) :
        (ys.map fun p => (JsKey.str p.1, p.2)).foldl (fun m p => set m p.1 p.2) ⟨acc.map fun p => (.str p.1, p.2)⟩ = ⟨(acc ++ ys).map fun p => (.str p.1, p.2)⟩ := by
      induction ys generalizing acc with
      | nil => simp
      | cons y ys ih =>
        have fresh : has ⟨acc.map fun p => (JsKey.str p.1, p.2)⟩ (.str y.1) = false := by
          simp only [has, List.any_map, List.any_eq_false, Function.comp, JsKey.sameValueZero]
          intro z hz e
          simp only [List.map_append, List.map_cons, List.nodup_append, List.mem_map] at nd
          exact nd.2.2 _ ⟨z, hz, rfl⟩ _ (by simp; exact .inl rfl) (by rw [eq_of_beq e])
        simp only [List.map_cons, List.foldl_cons]
        rw [show set ⟨acc.map fun p => (JsKey.str p.1, p.2)⟩ (.str y.1) y.2 = ⟨(acc ++ [y]).map fun p => (.str p.1, p.2)⟩ by simp [set, fresh]]
        rw [ih (acc ++ [y]) (by simpa using nd)]; simp
    exact (go xs [] (by simpa using nd)).symm

/-- `new Map(entries)` with the `frac` fault (§2): seeds by `setM`, failing as
soon as two `frac` keys are compared. -/
def ofEntriesM (xs : List (JsKey × α)) : JsResult ε (JsMap α) :=
  Array.reduceM (fun acc p => acc.setM p.1 p.2) empty xs

/-- Nothing in a list passes a test that each element fails. -/
theorem someM_none {β : Type} (p : β → JsResult ε Bool) (l : List β) (h : ∀ x ∈ l, p x = pure false) : Array.someM p l = pure false := by
  induction l with
  | nil => rfl
  | cons x l ih =>
    rw [Array.someM, h x (.head _), pure_bind]
    exact ih fun y hy => h y (.tail _ hy)

/-- Two different whole numbers are different keys. -/
theorem sameValueZeroM_int {a b : Int} (h : a ≠ b) : JsKey.sameValueZeroM (ε := ε) (.num (.int a)) (.num (.int b)) = pure false :=
  congrArg pure (decide_eq_false h)

/-- `new Map(entries)` with keys that are numbers: `ofEntriesM` (`ofNumbersM_eq`, for every list). Where the keys are whole numbers and all different the
entries are the map (see `ofTexts`); every other list, with NaN, -0, a fraction or a key twice, is built by `ofEntriesM`, and fails where that fails. -/
def ofNumbersM (xs : List (JsNum × α)) : JsResult ε (JsMap α) := match DistinctKeys.wholeNumbers (xs.map (·.1)) with
  | some l => bif DistinctKeys.allDifferent DistinctKeys.intBefore l then pure ⟨xs.map fun p => (.num p.1, p.2)⟩ else ofEntriesM (xs.map fun p => (.num p.1, p.2))
  | none => ofEntriesM (xs.map fun p => (.num p.1, p.2))

/-- `ofNumbersM` is `ofEntriesM`, whatever the keys are. -/
theorem ofNumbersM_eq (xs : List (JsNum × α)) : ofNumbersM (ε := ε) xs = ofEntriesM (xs.map fun p => (.num p.1, p.2)) := by
  unfold ofNumbersM
  split
  · rename_i l whole
    cases h : DistinctKeys.allDifferent DistinctKeys.intBefore l with
    | false => rfl
    | true =>
      have nd := DistinctKeys.allDifferent_nodup _ DistinctKeys.intBefore_irrefl DistinctKeys.intBefore_trans h
      obtain ⟨ps, rfl, rfl⟩ : ∃ ps : List (Int × α), xs = ps.map (fun p => (.int p.1, p.2)) ∧ l = ps.map (·.1) := by
        have e := DistinctKeys.wholeNumbers_eq _ whole
        clear whole h nd
        induction xs generalizing l with
        | nil => cases l with
          | nil => exact ⟨[], rfl, rfl⟩
          | cons _ _ => simp at e
        | cons x xs ih => cases l with
          | nil => simp at e
          | cons i l =>
            simp only [List.map_cons, List.cons.injEq] at e
            obtain ⟨ps, h, k⟩ := ih l e.2
            exact ⟨(i, x.2) :: ps, by rw [h, List.map_cons, ← e.1], by rw [k]; rfl⟩
      have go (ys acc : List (Int × α)) (nd : ((acc ++ ys).map (·.1)).Nodup) :
          Array.reduceM (ε := ε) (fun (m : JsMap α) p => m.setM p.1 p.2) ⟨acc.map fun p => (JsKey.num (.int p.1), p.2)⟩ (ys.map fun p => (JsKey.num (.int p.1), p.2)) =
            pure ⟨(acc ++ ys).map fun p => (JsKey.num (.int p.1), p.2)⟩ := by
        induction ys generalizing acc with
        | nil => simp [Array.reduceM]
        | cons y ys ih =>
          have fresh : y.1 ∉ acc.map (·.1) := by
            simp only [List.map_append, List.map_cons, List.nodup_append] at nd
            exact fun m => nd.2.2 _ m _ (.head _) rfl
          have missing : hasM (ε := ε) ⟨acc.map fun p => (JsKey.num (.int p.1), p.2)⟩ (.num (.int y.1)) = pure false := by
            refine someM_none _ _ fun p hp => ?_
            obtain ⟨q, hq, rfl⟩ := List.mem_map.mp hp
            exact sameValueZeroM_int fun e => fresh (List.mem_map.mpr ⟨q, hq, e⟩)
          rw [List.map_cons, Array.reduceM, setM, missing]
          simp only [pure_bind, JsKey.canonical]
          have := ih (acc ++ [y]) (by simpa using nd)
          simpa using this
      simp only [Bool.cond_true, List.map_map]
      exact (go ps [] (by simpa using nd)).symm
  · rfl

/-- JS `new Map(m)` over a `Map` argument (§2; ECMA-262 §24.1.1.1): the source is iterated in insertion order and
every entry is `set` into a fresh map, so the copy has the same entries in the same order. Under value semantics
the copy is the same value, hence an identity definition; it is a named function so the translator's facade row
(`Map.new:copy`) has a name to emit and the lemma below states why it is faithful. -/
def copy (m : JsMap α) : JsMap α := m

@[simp] theorem copy_eq (m : JsMap α) : copy m = m := rfl

/-! ### A string-keyed plain object (T-P2-158)

A `Record<string, V>` (or an index signature `{ [k: string]: V }`) is a plain object, carried as the `JsMap` of its own
enumerable string keys (the TSIR `map` marked `plain`). Its property read `o[k]` / `o.k` (ECMA-262 §10.1.8.1
OrdinaryGet) reads an own key or, for a key the object does not own, walks the prototype chain to `Object.prototype`. -/

/-- The own properties of `Object.prototype` (ECMA-262 §20.1.3, with the Annex B members §B.2.2): what a read of a key a
plain object does not own finds on the prototype chain (`o["toString"]` is a function, `o["__proto__"]` the prototype).
The same list as `TsLean.Unknown.objectPrototypeKeys`. -/
def objectPrototypeKeys : List String :=
  ["constructor", "hasOwnProperty", "isPrototypeOf", "propertyIsEnumerable", "toLocaleString", "toString", "valueOf",
   "__proto__", "__defineGetter__", "__defineSetter__", "__lookupGetter__", "__lookupSetter__"]

/-- Whether `Object.prototype` defines the key `k` (`objectPrototypeKeys`). -/
def isPrototypeKey (k : JsString) : Bool :=
  objectPrototypeKeys.any (fun s => decide (JsString.ofString s = k))

/-- `o[k]` of a string-keyed plain object `o` (T-P2-158): the own value at `k` (`some v`); for a key `o` does not own,
`none` (`undefined`) when the prototype chain has no such key either, and a model failure when `Object.prototype` defines
it (the read would be a function or the prototype, never a value of the record's type). An own key shadows the
prototype's: an own `"__proto__"` or `"toString"` reads its own value. Keys are compared as strings, exactly. -/
def ownGetM (m : JsMap α) (k : JsString) : JsResult ε (Option α) :=
  match m.entries.find? (fun p => p.1 == .str k) with
  | some p => pure (some p.2)
  | none => if isPrototypeKey k then failModel .unsupported else pure none

theorem ownGetM_own {m : JsMap α} {k : JsString} {v : α} (h : m.entries.find? (fun p => p.1 == .str k) = some (.str k, v)) :
    (ownGetM m k : JsResult ε (Option α)) = pure (some v) := by
  simp [ownGetM, h]

theorem ownGetM_absent {m : JsMap α} {k : JsString} (h : m.entries.find? (fun p => p.1 == .str k) = none)
    (hk : isPrototypeKey k = false) : (ownGetM m k : JsResult ε (Option α)) = pure none := by
  simp [ownGetM, h, hk]

theorem ownGetM_prototype {m : JsMap α} {k : JsString} (h : m.entries.find? (fun p => p.1 == .str k) = none)
    (hk : isPrototypeKey k = true) : (ownGetM m k : JsResult ε (Option α)) = failModel .unsupported := by
  simp [ownGetM, h, hk]

/-! ### `Object.entries` and `Object.fromEntries` over a plain object (T-P6-46)

A plain object's own string keys are in [[OwnPropertyKeys]] order (ECMA-262 §10.1.11.1 OrdinaryOwnPropertyKeys): the
array-index names first, ascending by value, then the other names in creation order. The carrier keeps that order: the
`tsl-value/0` codec checks it on every plain object it encodes (T-P2-158), and `fromEntries` establishes it
(`fromEntries_ordered`). So `ownEntries` reads the entries as they are: re-ordering on read would be the identity on
every carrier (`ownKeyOrder_idem`). -/

/-- The value of an array-index name (ECMA-262 §6.1.7: the canonical numeric string of an integer in [0, 2³² − 2]):
`"0"`, `"7"`, `"4294967294"`; `none` for `""`, `"01"`, `"-1"`, `"1.5"`, `"4294967295"` and every other string. -/
def arrayIndex? (k : JsString) : Option Nat :=
  let us := k.units.toList
  if us.isEmpty || us.any (fun u => u < 48 || u > 57) || (us.length > 1 && us.head? == some 48) then none
  else
    let n := us.foldl (fun acc u => acc * 10 + (u.toNat - 48)) 0
    if n ≤ 4294967294 then some n else none

/-- Whether an entry's key is an array-index name (only a string key can be one). -/
def isIndexEntry (p : JsKey × α) : Bool :=
  match p.1 with
  | .str s => (arrayIndex? s).isSome
  | _ => false

/-- The index an entry's key names (`0` for a key that names none: `isIndexEntry` tells them apart). -/
def entryIndex (p : JsKey × α) : Nat :=
  match p.1 with
  | .str s => (arrayIndex? s).getD 0
  | _ => 0

/-- The order of the array-index entries: ascending by the index. -/
def indexLe (a b : JsKey × α) : Bool := decide (entryIndex a ≤ entryIndex b)

/-- Insert the entry `p` before the first entry of `es` whose index is not below its own. -/
def insertByIndex (p : JsKey × α) : List (JsKey × α) → List (JsKey × α)
  | [] => [p]
  | q :: rest => if indexLe p q then p :: q :: rest else q :: insertByIndex p rest

/-- The entries ascending by index, entries of one index in their given order. An insertion sort, by structural
recursion: the proof of a module constant evaluates it, and the well-founded recursion of `List.mergeSort` does not
always reduce there (T-P6-209). Linear on a list that is already in order. -/
def sortByIndex (es : List (JsKey × α)) : List (JsKey × α) := es.foldr insertByIndex []

/-- [[OwnPropertyKeys]] order (ECMA-262 §10.1.11.1) of a plain object's entries: the array-index entries ascending by
index, then the others in their given (creation) order. -/
def ownKeyOrder (es : List (JsKey × α)) : List (JsKey × α) :=
  sortByIndex (es.filter isIndexEntry) ++ es.filter (fun p => !isIndexEntry p)

theorem indexLe_trans (a b c : JsKey × α) : indexLe a b → indexLe b c → indexLe a c := by
  simp only [indexLe, decide_eq_true_eq]; omega

theorem indexLe_total (a b : JsKey × α) : (indexLe a b || indexLe b a) = true := by
  simp only [indexLe, Bool.or_eq_true, decide_eq_true_eq]; omega

theorem insertByIndex_perm (p : JsKey × α) (es : List (JsKey × α)) : (insertByIndex p es).Perm (p :: es) := by
  induction es with
  | nil => exact .refl _
  | cons q rest ih =>
    unfold insertByIndex
    split
    · exact .refl _
    · exact (ih.cons q).trans (.swap p q rest)

/-- `sortByIndex` drops, adds and duplicates no entry. -/
theorem sortByIndex_perm (es : List (JsKey × α)) : (sortByIndex es).Perm es := by
  induction es with
  | nil => exact .refl _
  | cons p rest ih => exact (insertByIndex_perm p _).trans (ih.cons p)

theorem insertByIndex_pairwise (p : JsKey × α) {es : List (JsKey × α)} (h : es.Pairwise (indexLe · ·)) :
    (insertByIndex p es).Pairwise (indexLe · ·) := by
  induction es with
  | nil => simp [insertByIndex]
  | cons q rest ih =>
    have hq := List.pairwise_cons.mp h
    unfold insertByIndex
    split
    · rename_i hp
      refine List.pairwise_cons.mpr ⟨fun x hx => ?_, h⟩
      rcases List.mem_cons.mp hx with rfl | hx
      · exact hp
      · exact indexLe_trans _ _ _ hp (hq.1 x hx)
    · rename_i hp
      refine List.pairwise_cons.mpr ⟨fun x hx => ?_, ih hq.2⟩
      rcases List.mem_cons.mp ((insertByIndex_perm p rest).mem_iff.mp hx) with rfl | hx
      · simpa [hp] using indexLe_total x q
      · exact hq.1 x hx

/-- `sortByIndex` answers the entries ascending by index. -/
theorem sortByIndex_pairwise (es : List (JsKey × α)) : (sortByIndex es).Pairwise (indexLe · ·) := by
  induction es with
  | nil => exact .nil
  | cons p rest ih => exact insertByIndex_pairwise p ih

/-- `sortByIndex` leaves entries already in order as they are. -/
theorem sortByIndex_of_pairwise {es : List (JsKey × α)} (h : es.Pairwise (indexLe · ·)) : sortByIndex es = es := by
  induction es with
  | nil => rfl
  | cons p rest ih =>
    have hp := List.pairwise_cons.mp h
    show insertByIndex p (sortByIndex rest) = p :: rest
    rw [ih hp.2]
    cases rest with
    | nil => rfl
    | cons q rest => simp [insertByIndex, hp.1 q (by simp)]

/-- The order lemma: [[OwnPropertyKeys]] order is a normal form, so a carrier already in it is left as it is. -/
theorem ownKeyOrder_idem (es : List (JsKey × α)) : ownKeyOrder (ownKeyOrder es) = ownKeyOrder es := by
  have hS : ∀ p ∈ sortByIndex (es.filter isIndexEntry), isIndexEntry p = true := by
    intro p hp
    exact (List.mem_filter.mp ((sortByIndex_perm _).mem_iff.mp hp)).2
  have hR : ∀ p ∈ es.filter (fun p => !isIndexEntry p), isIndexEntry p = false := by
    intro p hp
    simpa using (List.mem_filter.mp hp).2
  have hSorted : sortByIndex (sortByIndex (es.filter isIndexEntry)) = sortByIndex (es.filter isIndexEntry) :=
    sortByIndex_of_pairwise (sortByIndex_pairwise _)
  have h1 : (sortByIndex (es.filter isIndexEntry)).filter isIndexEntry = sortByIndex (es.filter isIndexEntry) :=
    List.filter_eq_self.mpr hS
  have h2 : (es.filter (fun p => !isIndexEntry p)).filter isIndexEntry = [] :=
    List.filter_eq_nil_iff.mpr (fun p hp => by simp [hR p hp])
  have h3 : (sortByIndex (es.filter isIndexEntry)).filter (fun p => !isIndexEntry p) = [] :=
    List.filter_eq_nil_iff.mpr (fun p hp => by simp [hS p hp])
  have h4 : (es.filter (fun p => !isIndexEntry p)).filter (fun p => !isIndexEntry p) = es.filter (fun p => !isIndexEntry p) :=
    List.filter_eq_self.mpr (fun p hp => by simp [hR p hp])
  simp only [ownKeyOrder, List.filter_append, h1, h2, h3, h4, List.append_nil, List.nil_append, hSorted]

/-- JS `Object.entries(o)` of a string-keyed plain object `o` (ECMA-262 §20.1.2.5, EnumerableOwnProperties with
`key+value`): the `[key, value]` pairs of its own enumerable string keys, in the carrier's [[OwnPropertyKeys]] order. A
plain object's carrier has only string keys; any other key (none) is skipped. Pure: a well-typed operand is an object
(ToObject does not throw) whose own properties are data properties (realm assumption 6). -/
def ownEntries (m : JsMap α) : List (JsString × α) :=
  m.entries.filterMap (fun p => match p.1 with
    | .str s => some (s, p.2)
    | _ => none)

/-- JS `Object.fromEntries(xs)` over an array of `[string, value]` pairs (ECMA-262 §20.1.2.7, AddEntriesFromIterable
with CreateDataPropertyOrThrow, §7.3.7): each pair is defined in order on a fresh plain object, so a later duplicate key
overwrites the value and keeps the first key's position (`ofEntries`, string keys compared exactly), and the object's
keys are then in [[OwnPropertyKeys]] order: array-index names first, ascending. A key `"__proto__"` is an own data
property like any other (CreateDataProperty, never the `__proto__` setter). Pure: an entry of a well-typed array is a
pair, an object. -/
def fromEntries (xs : List (JsString × α)) : JsMap α :=
  ⟨ownKeyOrder (ofEntries (xs.map (fun p => (JsKey.str p.1, p.2)))).entries⟩

/-- `fromEntries` without a comparison of each key with those before it where all are different (see `ofTexts`). -/
def fromTexts (xs : List (JsString × α)) : JsMap α := ⟨ownKeyOrder (ofTexts xs).entries⟩

/-- `fromTexts` is `fromEntries`, whether a key stands there twice or not. -/
theorem fromTexts_eq (xs : List (JsString × α)) : fromTexts xs = fromEntries xs := by rw [fromTexts, ofTexts_eq, fromEntries]

/-- `fromEntries` builds a carrier in [[OwnPropertyKeys]] order, the order `ownEntries` reads. -/
theorem fromEntries_ordered (xs : List (JsString × α)) : ownKeyOrder (fromEntries xs).entries = (fromEntries xs).entries :=
  ownKeyOrder_idem _

/-- `Object.fromEntries([])` is the empty object. -/
@[simp] theorem fromEntries_nil : (fromEntries ([] : List (JsString × α))) = empty := by
  simp [fromEntries, ofEntries, ownKeyOrder, sortByIndex, empty]

end JsMap
end TsLean
