import TsLean
import TsLeanCorpus.Apps.JsonGetByPath

/-!
# JsonGetByPath — proofs over the GENERATED corpus (T-P2-23)

Theorems about the emitted `TsLeanCorpus.Apps.JsonGetByPath` (`fixtures/apps/json-get-by-path.ts`): `getByPathAt`, the
recursive own-key walk, and its entry point `getByPath`, which T-P2-11h found refused (TSL-E101) and T-P0-45 brought into
the corpus over the `unknown` carrier `TsLean.Unknown`.

## What is emitted (read first)

* `getByPathAt current parts i` is a `partial_fixpoint` over `JsResult ε Unknown`. Lean exposes its unfolding equation
  (`getByPathAt.eq_1`) and fixpoint induction, no computation rule: every statement below is derived from one or two
  unfoldings. The recursion goes forward on the index `i`, which is a `JsNum`.
* `i >= parts.length` is `JsNum.ge i (Array.length parts)`, a JS comparison: `false` for a NaN index and a model fault
  for an erased `frac`. The base and step premises are stated as JS outcomes (`... = pure true|false`), never with
  `omega` or trichotomy on `JsNum`.
* `parts[i]!` is `(Array.getIndex parts i).getDM failModel`: the non-null assertion is a model failure when the index is
  not a canonical in-range index (see G4), never a fabricated key.
* `Object.hasOwn(current, part)` and `current[part]` are the facade's `Unknown.hasOwn` / `Unknown.getProp` over the own
  fields (`Unknown.ownFields`); a miss is `undefined` (`Unknown.undef`), the result type being `unknown | undefined`.
* No external is called (`grep ext_ lean/TsLeanCorpus/Apps/JsonGetByPath.lean` is empty): no hypothesis anywhere.

## Divergences from the legacy theorems (G1-G3, `.plan/reports/P2-proof-port/T-P2-11h.md`, Node-checked; G4 new)

* G1: a present key whose value is `undefined` is indistinguishable from a miss (`getByPath_undefined_value_is_miss`),
  so `getByPathAt_obj_found_one_level` returns the value itself, not a "found" flag.
* G2: objects have unique own keys; the hit theorem takes the `Nodup` premise on the keys (the facade's
  `Unknown.WellFormed` invariant at the top level) and the miss theorem the own-key test. The prototype chain never
  answers: `getByPath({}, "toString")` is `undefined` (`getByPathAt_no_prototype`).
* G3: an `other` object (a `Date`, a `Map`) is a plain object for `isPlainObject`, and JavaScript then finds no own key
  (`undefined`). The carrier does not model its properties, so the model FAILS (`getByPath_other_object_fails`) instead of
  answering: sound (a model failure is never a value), but not the JS result.
* G4 (new): `parts[i]!` with a non-canonical index (NaN; `NaN >= len` is `false`) reads `parts[NaN]`, `undefined`, which
  JavaScript then uses as the key `"undefined"`. The model fails there (`getByPathAt_nan_index_fails`). `getByPath` only
  ever starts at `0` and adds `1`, so this is unreachable from the entry point.

## What a hidden key breaks (T-P6-839, Node-checked)

`Object.hasOwn` also finds an own key that is not enumerable, and `TsLean.Unknown` holds none: with
`o = Object.defineProperty({}, "a", { value: 5 })`, which the model holds as `{}`, `getByPath(o, "a")` is `5` in Node.
So four theorems are false of such an object, `getByPathAt_obj_step`, `getByPathAt_obj_miss`,
`getByPathAt_no_prototype` and `getByPath_undefined_value_is_miss`. They rest on the entries
`a:own-keys.getByPathAt.1` and `a:own-keys.getByPath.1` of the report, which exclude it. T-P6-840 gives `Unknown` its
hidden keys; then the theorems speak of these objects too and the entries fall away.
-/

namespace TsLeanProofs.JsonGetByPath

open TsLean TsLean.Spec TsLeanCorpus.Apps.JsonGetByPath

attribute [local simp] TsLean.Spec.pure_inj

/-! ## Unfolding lemmas -/

/-- One unfolding when the index is past the end: the current value is returned. -/
theorem getByPathAt_of_ge {ε : Type} (current : Unknown) (parts : List JsString) (i : JsNum)
    (h : (JsNum.ge i (Array.length parts) : JsResult ε Bool) = pure true) :
    (getByPathAt current parts i : JsResult ε Unknown) = pure current := by
  rw [getByPathAt.eq_1, h]; rfl

/-- One unfolding when the index is in range and the current value is not a plain object: `undefined`. -/
theorem getByPathAt_not_plain {ε : Type} (current : Unknown) (parts : List JsString) (i : JsNum)
    (h : (JsNum.ge i (Array.length parts) : JsResult ε Bool) = pure false)
    (hp : (isPlainObject current : JsResult ε Bool) = pure false) :
    (getByPathAt current parts i : JsResult ε Unknown) = pure .undef := by
  rw [getByPathAt.eq_1, h]
  simp only [mayNotEnd_eq, pure_bind, Bool.false_eq_true, ↓reduceIte]
  rw [hp]; rfl

/-- One unfolding on an ordinary object at an in-range canonical index: the own-key test, then the recursive call on
the own value at `i + 1`. -/
theorem getByPathAt_obj_step {ε : Type} (fs : List (JsString × Unknown)) (parts : List JsString) (i : JsNum)
    (part : JsString)
    (h : (JsNum.ge i (Array.length parts) : JsResult ε Bool) = pure false)
    (hi : Array.getIndex parts i = some part) :
    (getByPathAt (.obj fs) parts i : JsResult ε Unknown) =
      if fs.any (fun p => decide (p.1 = part)) then do
        let prop ← Unknown.getProp (.obj fs) part
        let next ← JsNum.add i (JsNum.int 1)
        getByPathAt prop parts next
      else pure .undef := by
  rw [getByPathAt.eq_1, h]
  simp only [mayNotEnd_eq, pure_bind, Bool.false_eq_true, ↓reduceIte]
  rw [show (isPlainObject (.obj fs) : JsResult ε Bool) = pure true from rfl]
  simp only [pure_bind, ↓reduceIte, hi, Option.getDM, Unknown.hasOwn_obj]
  rw [show ((Unknown.obj fs).typeOf == JsString.ofUtf16 "object" && !(Unknown.obj fs).isNull &&
      !(Unknown.obj fs).isArray) = true from rfl]
  simp only [↓reduceIte]
  cases fs.any (fun p => decide (p.1 = part)) <;> rfl

/-! ## Legacy theorems -/

/-- Legacy `getByPathAt_base`: past the end of the path, the current value. The premise is the JS outcome of
`i >= parts.length` (a NaN index makes it `false`, so it is excluded by the premise, not assumed away). -/
theorem getByPathAt_base {ε : Type} (current : Unknown) (parts : List JsString) (i : JsNum)
    (h : (JsNum.ge i (Array.length parts) : JsResult ε Bool) = pure true) :
    (getByPathAt current parts i : JsResult ε Unknown) = pure current :=
  getByPathAt_of_ge current parts i h

/-- The legacy `Nat` form of the base case: an integer index at or past the length. -/
theorem getByPathAt_base_nat {ε : Type} (current : Unknown) (parts : List JsString) (k : Nat)
    (h : parts.length ≤ k) :
    (getByPathAt current parts (.int k) : JsResult ε Unknown) = pure current :=
  getByPathAt_of_ge current parts _ (by
    simp only [JsNum.ge, JsNum.le, Array.length]
    simp [h])

/-- Legacy `getByPath_empty`: the empty path returns the input unchanged. -/
theorem getByPath_empty {ε : Type} (input : Unknown) :
    (getByPath input (JsString.ofUtf16 "") : JsResult ε Unknown) = pure input := by
  simp [getByPath]

/-- Legacy `getByPathAt_null`: at an in-range index, `null` has no key: `undefined`. -/
theorem getByPathAt_null {ε : Type} (parts : List JsString) (i : JsNum)
    (h : (JsNum.ge i (Array.length parts) : JsResult ε Bool) = pure false) :
    (getByPathAt .null parts i : JsResult ε Unknown) = pure .undef :=
  getByPathAt_not_plain _ _ _ h rfl

/-- Legacy `getByPathAt_arr`: an array is never indexed by a path segment (Node: `getByPath({a:[7]}, "a.0")` is
`undefined`, `getByPath_array_segment`). -/
theorem getByPathAt_arr {ε : Type} (xs : List Unknown) (parts : List JsString) (i : JsNum)
    (h : (JsNum.ge i (Array.length parts) : JsResult ε Bool) = pure false) :
    (getByPathAt (.arr xs) parts i : JsResult ε Unknown) = pure .undef :=
  getByPathAt_not_plain _ _ _ h rfl

/-- Legacy `getByPathAt_obj_miss`, restated (G2): the premise is the own-key test `Object.hasOwn`, i.e. no own field
has the key; a key found only on the prototype chain is a miss too. -/
theorem getByPathAt_obj_miss {ε : Type} (fs : List (JsString × Unknown)) (parts : List JsString) (i : JsNum)
    (part : JsString)
    (h : (JsNum.ge i (Array.length parts) : JsResult ε Bool) = pure false)
    (hi : Array.getIndex parts i = some part)
    (hmiss : fs.any (fun p => decide (p.1 = part)) = false) :
    (getByPathAt (.obj fs) parts i : JsResult ε Unknown) = pure .undef := by
  rw [getByPathAt_obj_step fs parts i part h hi, hmiss]; rfl

/-- With unique keys, the first field with key `k` is the one that holds it. -/
theorem find_key_of_nodup (fs : List (JsString × Unknown)) (k : JsString) (v : Unknown)
    (hnd : (fs.map (·.1)).Nodup) (hmem : (k, v) ∈ fs) :
    fs.find? (fun p => decide (p.1 = k)) = some (k, v) := by
  induction fs with
  | nil => cases hmem
  | cons p rest ih =>
    rw [List.map_cons, List.nodup_cons] at hnd
    rcases List.mem_cons.mp hmem with heq | hrest
    · subst heq; simp
    · have hne : p.1 ≠ k := by
        intro hk
        apply hnd.1
        rw [hk]
        exact List.mem_map.mpr ⟨(k, v), hrest, rfl⟩
      simp [hne, ih hnd.2 hrest]

/-- One step down an ordinary object with unique keys that owns `part`: the walk continues on the stored value at the
next index. -/
theorem getByPathAt_obj_hit {ε : Type} (fs : List (JsString × Unknown)) (parts : List JsString) (i j : JsNum)
    (part : JsString) (v : Unknown)
    (h : (JsNum.ge i (Array.length parts) : JsResult ε Bool) = pure false)
    (hi : Array.getIndex parts i = some part)
    (hnd : (fs.map (·.1)).Nodup) (hmem : (part, v) ∈ fs)
    (hj : (JsNum.add i (JsNum.int 1) : JsResult ε JsNum) = pure j) :
    (getByPathAt (.obj fs) parts i : JsResult ε Unknown) = getByPathAt v parts j := by
  have hfind := find_key_of_nodup fs part v hnd hmem
  have hany : fs.any (fun p => decide (p.1 = part)) = true := by
    rw [List.any_eq_true]; exact ⟨(part, v), hmem, by simp⟩
  have hprop : (Unknown.getProp (.obj fs) part : JsResult ε Unknown) = pure v := by
    simp [Unknown.getProp, Unknown.ownFields, hfind]
  rw [getByPathAt_obj_step fs parts i part h hi, hany]
  simp only [ite_true, hprop, hj, pure_bind]

/-- Legacy `getByPathAt_obj_found_one_level`, restated (G1, G2): an object with unique keys that owns `part` gives
the value stored there, whatever it is (an `undefined` value included, G1). -/
theorem getByPathAt_obj_found_one_level {ε : Type} (fs : List (JsString × Unknown)) (part : JsString) (v : Unknown)
    (hnd : (fs.map (·.1)).Nodup) (hmem : (part, v) ∈ fs) :
    (getByPathAt (.obj fs) [part] (.int 0) : JsResult ε Unknown) = pure v := by
  rw [getByPathAt_obj_hit fs [part] (.int 0) (.int 1) part v rfl rfl hnd hmem rfl]
  exact getByPathAt_base_nat v [part] 1 (by simp)

/-! ## The entry point on a non-empty path -/

/-- `getByPath` on a non-empty path: split at `"."`, then walk from index `0`. -/
theorem getByPath_split {ε : Type} (input : Unknown) (path : JsString)
    (h : (path == JsString.ofUtf16 "") = false) :
    (getByPath input path : JsResult ε Unknown) =
      (JsString.split path (some (JsString.ofUtf16 ".")) none >>= fun parts => getByPathAt input parts (.int 0)) := by
  simp [getByPath, h]

/-! ## Divergence witnesses (Node-checked against the fixture) -/

/-- G1 witness: a key present with the value `undefined` and an absent key give the same result
(Node: `Object.is(getByPath({a: undefined}, "a"), getByPath({}, "a"))` is `true`). -/
theorem getByPath_undefined_value_is_miss {ε : Type} :
    (getByPath (.obj [(JsString.ofString "a", .undef)]) (JsString.ofString "a") : JsResult ε Unknown) =
      getByPath (.obj []) (JsString.ofString "a") := by
  have hs : (JsString.split (JsString.ofString "a") (some (JsString.ofUtf16 ".")) none : JsResult ε _) =
      pure [JsString.ofString "a"] := rfl
  rw [getByPath_split _ _ rfl, getByPath_split _ _ rfl, hs, pure_bind, pure_bind,
    getByPathAt_obj_found_one_level _ _ Unknown.undef (by simp) (by simp),
    getByPathAt_obj_miss [] _ _ _ rfl rfl rfl]

/-- G2 witness: the prototype chain never answers: the segment `toString` is a miss on `{}` (Node:
`getByPath({}, "toString")` is `undefined`; stated on the walk, the split of a one-segment path being `[path]`). -/
theorem getByPathAt_no_prototype {ε : Type} :
    (getByPathAt (.obj []) [JsString.ofString "toString"] (.int 0) : JsResult ε Unknown) = pure .undef :=
  getByPathAt_obj_miss [] _ _ _ rfl rfl rfl

/-- The array case at the entry point (Node: `getByPath({a: [7]}, "a.0")` is `undefined`). -/
theorem getByPath_array_segment {ε : Type} :
    (getByPath (.obj [(JsString.ofString "a", .arr [.num (.int 7)])]) (JsString.ofString "a.0") :
      JsResult ε Unknown) = pure .undef := by
  have hs : (JsString.split (JsString.ofString "a.0") (some (JsString.ofUtf16 ".")) none : JsResult ε _) =
      pure [JsString.ofString "a", JsString.ofString "0"] := rfl
  rw [getByPath_split _ _ rfl, hs, pure_bind,
    getByPathAt_obj_hit _ _ (.int 0) (.int 1) _ (.arr [.num (.int 7)]) rfl rfl (by simp) (by simp) rfl]
  exact getByPathAt_arr _ _ _ rfl

/-- A two-level hit through the entry point (`getByPath({a: {b: 1}}, "a.b")` is `1`). -/
theorem getByPath_two_levels {ε : Type} :
    (getByPath (.obj [(JsString.ofString "a", .obj [(JsString.ofString "b", .num (.int 1))])])
      (JsString.ofString "a.b") : JsResult ε Unknown) = pure (.num (.int 1)) := by
  have hs : (JsString.split (JsString.ofString "a.b") (some (JsString.ofUtf16 ".")) none : JsResult ε _) =
      pure [JsString.ofString "a", JsString.ofString "b"] := rfl
  rw [getByPath_split _ _ rfl, hs, pure_bind,
    getByPathAt_obj_hit _ _ (.int 0) (.int 1) _ (.obj [(JsString.ofString "b", .num (.int 1))]) rfl rfl
      (by simp) (by simp) rfl,
    getByPathAt_obj_hit _ _ (.int 1) (.int 2) _ (.num (.int 1)) rfl rfl (by simp) (by simp) rfl]
  exact getByPathAt_base_nat _ _ 2 (by simp)

/-- G3 witness: an `other` object (a `Date`) passes `isPlainObject`, and its own keys are not modelled: the model
fails where JavaScript returns `undefined`. -/
theorem getByPath_other_object_fails {ε : Type} :
    (getByPath (.other .object) (JsString.ofString "a") : JsResult ε Unknown) = failModel .unsupported := by
  have hs : (JsString.split (JsString.ofString "a") (some (JsString.ofUtf16 ".")) none : JsResult ε _) =
      pure [JsString.ofString "a"] := rfl
  rw [getByPath_split _ _ rfl, hs, pure_bind, getByPathAt.eq_1]; rfl

/-- G4 witness: a NaN index is not past the end (`NaN >= 1` is `false`) and `parts[NaN]!` is a model failure. -/
theorem getByPathAt_nan_index_fails {ε : Type} :
    (getByPathAt (.obj []) [JsString.ofString "a"] .nan : JsResult ε Unknown) = failModel .unsupported := by
  rw [getByPathAt.eq_1]; rfl

end TsLeanProofs.JsonGetByPath
