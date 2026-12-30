import TsLean
import TsLeanCorpus.External
import TsLeanCorpus.Apps.JsonPredicates

/-!
# JsonPredicates — proofs over the GENERATED corpus (T-P2-23)

Theorems about the emitted `TsLeanCorpus.Apps.JsonPredicates` (`fixtures/apps/json-predicates.ts`): `isPlainObject`,
`isObject`, `lengthOf` and `containsValue`, the four functions T-P2-11g found refused (TSL-E101) and T-P0-45 brought into
the corpus over the `unknown` carrier `TsLean.Unknown`.

## What is emitted (read first)

* The argument is a `TsLean.Unknown`: `null`, `undef`, `bool`, `num` (a `JsNum`), `str` (a `JsString`, UTF-16 units),
  `arr`, `obj` (an ordinary object, its own fields) and `other tag` (every other object or primitive, by its `typeof` tag:
  a `Date`, a `Map`, a class instance, a function, a symbol, a bigint). No theorem below is about a re-derived `Json` type.
* `typeof v === "object"` is emitted as the string comparison `Unknown.typeOf v == JsString.ofUtf16 "object"`; the bridge
  lemmas `typeOf_eq_object` / `typeOf_eq_string` turn it into the facade's tag (`Unknown.typeTag`).
* Narrowed reads are `(Unknown.asArr v).getDM failModel` (T-P0-45; the constructor match is T-P0-76): on the branch where
  the test holds the extractor is `some`, so the failure branch is never taken (each statement shows it by computation).
* `value.includes(needle)` on the array branch is the facade `Unknown.includes` (SameValueZero, ECMA-262 §23.1.3.16);
  on the string branch it is the facade `JsString.includes s t none` (the call form `String.includes`, T-P0-78: a search
  over UTF-16 code units, ECMA-262 §22.1.3.8, EL-COMP-012 §8), where T-P0-45 emitted an opaque external. No hypothesis
  anywhere in this module.
* All four functions are fault-polymorphic (`{ε : Type}`).
* No axiom, no `sorry`, no `native_decide`; equalities are `rfl` (definitional computation) or `simp` over the facade.

## Divergences from the legacy theorems (D1-D5, `.plan/reports/P2-proof-port/T-P2-11g.md`, Node-checked)

* D1: the `_iff` theorems range over every JavaScript value, not six `Json` variants: `isPlainObject` is `true` of an
  `other` object (`isPlainObject(new Date())`, `isPlainObject_date_like`), `isObject` is `false` of a function
  (`isObject_function`).
* D2: `lengthOf` of a string counts UTF-16 units (`lengthOf_str`; `lengthOf("😀") = 2`, `lengthOf_astral`).
* D3: `includes` is SameValueZero: `NaN` is found (`containsValue_nan`); `0` is found where `-0`
  stands, and `-0` where `0` stands (`containsValue_zero`, EL-COMP-006 §4).
* D4: two objects are compared by identity in JavaScript; the carrier has none, so the model FAILS rather than answer
  structurally (`containsValue_obj_identity_fails`, R-Identity, EL-COMP-007 §5). Node: `containsValue([{}], {})` is
  `false`, legacy `BEq` said `true`; the model says neither.
* D5: `undefined` is a value (`lengthOf_undef`, `isPlainObject_undef`, `containsValue_undef`).
-/

namespace TsLeanProofs.JsonPredicates

open TsLean TsLean.Spec TsLeanCorpus.Apps.JsonPredicates

attribute [local simp] TsLean.Spec.pure_inj

/-! ## Bridge: the emitted `typeof` string test is the facade's tag test -/

/-- `typeof v === "object"` (the emitted string comparison) is the tag test `typeTag v = .object`. -/
theorem typeOf_eq_object (v : Unknown) :
    (Unknown.typeOf v == JsString.ofUtf16 "object") = decide (Unknown.typeTag v = .object) := by
  cases v with
  | other t => cases t <;> rfl
  | _ => rfl

/-- `typeof v === "string"` (the emitted string comparison) is the tag test `typeTag v = .string`. -/
theorem typeOf_eq_string (v : Unknown) :
    (Unknown.typeOf v == JsString.ofUtf16 "string") = decide (Unknown.typeTag v = .string) := by
  cases v with
  | other t => cases t <;> rfl
  | _ => rfl

/-! ## `isPlainObject` (legacy 1-5) -/

/-- `isPlainObject` is the facade's three tests: `typeof` object, not `null`, not an array. -/
theorem isPlainObject_eq {ε : Type} (v : Unknown) :
    (isPlainObject v : JsResult ε Bool) =
      pure (decide (Unknown.typeTag v = .object) && !Unknown.isNull v && !Unknown.isArray v) := by
  simp only [isPlainObject, typeOf_eq_object]

/-- Legacy `isPlainObject_obj`. -/
theorem isPlainObject_obj {ε : Type} (fs : List (JsString × Unknown)) :
    (isPlainObject (.obj fs) : JsResult ε Bool) = pure true := rfl

/-- Legacy `isPlainObject_null`. -/
theorem isPlainObject_null {ε : Type} : (isPlainObject .null : JsResult ε Bool) = pure false := rfl

/-- Legacy `isPlainObject_arr`. -/
theorem isPlainObject_arr {ε : Type} (xs : List Unknown) :
    (isPlainObject (.arr xs) : JsResult ε Bool) = pure false := rfl

/-- Legacy `isPlainObject_str`. -/
theorem isPlainObject_str {ε : Type} (s : JsString) :
    (isPlainObject (.str s) : JsResult ε Bool) = pure false := rfl

/-- D5: `isPlainObject(undefined)` is `false`. -/
theorem isPlainObject_undef {ε : Type} : (isPlainObject .undef : JsResult ε Bool) = pure false := rfl

/-- D1 witness: an object the carrier does not look into (`new Date()`, `new Map()`, a class instance) IS a plain
object for this predicate (Node: `isPlainObject(new Date())` is `true`). -/
theorem isPlainObject_date_like {ε : Type} :
    (isPlainObject (.other .object) : JsResult ε Bool) = pure true := rfl

/-- Legacy `isPlainObject_iff`, restated (D1): `true` exactly of an ordinary object or an `other` object; never of
`null`, an array, a primitive or a function. -/
theorem isPlainObject_iff {ε : Type} (v : Unknown) :
    (isPlainObject v : JsResult ε Bool) = pure true ↔ (∃ fs, v = .obj fs) ∨ v = .other .object := by
  rw [isPlainObject_eq]
  cases v with
  | other t => cases t <;> simp [Unknown.typeTag, Unknown.isNull, Unknown.isArray]
  | _ => simp [Unknown.typeTag, Unknown.isNull, Unknown.isArray]

/-! ## `isObject` (legacy 6-10) -/

/-- Legacy `isObject_obj`. -/
theorem isObject_obj {ε : Type} (fs : List (JsString × Unknown)) :
    (isObject (.obj fs) : JsResult ε Bool) = pure true := rfl

/-- Legacy `isObject_null`. -/
theorem isObject_null {ε : Type} : (isObject .null : JsResult ε Bool) = pure false := rfl

/-- Legacy `isObject_str`. -/
theorem isObject_str {ε : Type} (s : JsString) : (isObject (.str s) : JsResult ε Bool) = pure false := rfl

/-- Legacy `isObject_arr_true`: the `typeof` quirk, an array is an object (Node: `isObject([])` is `true`). -/
theorem isObject_arr_true {ε : Type} (xs : List Unknown) :
    (isObject (.arr xs) : JsResult ε Bool) = pure true := rfl

/-- D1 witness: a function is not an object for `typeof` (Node: `isObject(() => 1)` is `false`). -/
theorem isObject_function {ε : Type} : (isObject (.other .function) : JsResult ε Bool) = pure false := rfl

/-- Legacy `isObject_iff`, restated (D1): `true` exactly of an array, an ordinary object or an `other` object. -/
theorem isObject_iff {ε : Type} (v : Unknown) :
    (isObject v : JsResult ε Bool) = pure true ↔
      (∃ xs, v = .arr xs) ∨ (∃ fs, v = .obj fs) ∨ v = .other .object := by
  have h : (isObject v : JsResult ε Bool) = pure (decide (Unknown.typeTag v = .object) && !Unknown.isNull v) := by
    simp only [isObject, typeOf_eq_object]
  rw [h]
  cases v with
  | other t => cases t <;> simp [Unknown.typeTag, Unknown.isNull]
  | _ => simp [Unknown.typeTag, Unknown.isNull]

/-! ## `lengthOf` (legacy 11-17) -/

/-- Legacy `lengthOf_arr`: an array's length, as a `JsNum` integer. -/
theorem lengthOf_arr {ε : Type} (xs : List Unknown) :
    (lengthOf (.arr xs) : JsResult ε (Option JsNum)) = pure (some (.int xs.length)) := rfl

/-- Legacy `lengthOf_str`, restated (D2): the number of UTF-16 code units, not of code points. -/
theorem lengthOf_str {ε : Type} (s : JsString) :
    (lengthOf (.str s) : JsResult ε (Option JsNum)) = pure (some (.int s.units.size)) := rfl

/-- D2 witness: one astral code point is two UTF-16 units (Node: `lengthOf("😀")` is `2`; legacy `String.length`: 1). -/
theorem lengthOf_astral {ε : Type} :
    (lengthOf (.str (JsString.ofString "😀")) : JsResult ε (Option JsNum)) = pure (some (.int 2)) := rfl

/-- Legacy `lengthOf_null`. -/
theorem lengthOf_null {ε : Type} : (lengthOf .null : JsResult ε (Option JsNum)) = pure none := rfl

/-- Legacy `lengthOf_bool`. -/
theorem lengthOf_bool {ε : Type} (b : Bool) : (lengthOf (.bool b) : JsResult ε (Option JsNum)) = pure none := rfl

/-- Legacy `lengthOf_num`: any `JsNum`, NaN and `frac` included, no premise. -/
theorem lengthOf_num {ε : Type} (n : JsNum) : (lengthOf (.num n) : JsResult ε (Option JsNum)) = pure none := rfl

/-- Legacy `lengthOf_obj`: an object's own `length` field is not read (Node: `lengthOf({length: 3})` is `undefined`). -/
theorem lengthOf_obj {ε : Type} (fs : List (JsString × Unknown)) :
    (lengthOf (.obj fs) : JsResult ε (Option JsNum)) = pure none := rfl

/-- D5: `lengthOf(undefined)` is `undefined`. -/
theorem lengthOf_undef {ε : Type} : (lengthOf .undef : JsResult ε (Option JsNum)) = pure none := rfl

/-- Legacy `lengthOf_none_iff`: `undefined` exactly when the value is neither an array nor a string. -/
theorem lengthOf_none_iff {ε : Type} (v : Unknown) :
    (lengthOf v : JsResult ε (Option JsNum)) = pure none ↔ (¬∃ xs, v = .arr xs) ∧ (¬∃ s, v = .str s) := by
  cases v with
  | arr xs => simp [lengthOf_arr]
  | str s => simp [lengthOf_str]
  | other t => cases t <;> exact ⟨fun _ => by simp, fun _ => rfl⟩
  | _ => exact ⟨fun _ => by simp, fun _ => rfl⟩

/-! ## `containsValue` (legacy 18-24) -/

/-- Legacy `containsValue_arr`, restated (D3, D4): the array branch is the facade's SameValueZero `includes`. -/
theorem containsValue_arr {ε : Type} (xs : List Unknown) (needle : Unknown) :
    (containsValue (.arr xs) needle : JsResult ε Bool) = Unknown.includes xs needle := by
  simp [containsValue]

/-- D3 witness: `NaN` is found (SameValueZero; Node: `containsValue([NaN], NaN)` is `true`, legacy `BEq` said `false`). -/
theorem containsValue_nan {ε : Type} : (containsValue (.arr [.num .nan]) (.num .nan) : JsResult ε Bool) = pure true := rfl

/-- D3: `[0].includes(-0)` and `[-0].includes(0)`: SameValueZero does not tell the two zeros apart. -/
theorem containsValue_zero {ε : Type} :
    (containsValue (.arr [.num (.int 0)]) (.num .negZero) : JsResult ε Bool) = pure true ∧
    (containsValue (.arr [.num .negZero]) (.num (.int 0)) : JsResult ε Bool) = pure true := ⟨rfl, rfl⟩

/-- D4 witness: two objects are compared by identity in JavaScript, which the carrier erases, so the model fails
instead of answering (Node: `containsValue([{}], {})` is `false`; the legacy structural `BEq` said `true`). -/
theorem containsValue_obj_identity_fails {ε : Type} :
    (containsValue (.arr [.obj []]) (.obj []) : JsResult ε Bool) = failModel .unsupported := rfl

/-- Legacy `containsValue_str_str`, restated (T-P0-78): two strings reach the facade's UTF-16 search
`JsString.includes s n none` (the call form `String.includes`), with no hypothesis. -/
theorem containsValue_str_str {ε : Type} (s n : JsString) :
    (containsValue (.str s) (.str n) : JsResult ε Bool) = JsString.includes s n none := by
  simp [containsValue, typeOf_eq_string]

/-- T-P0-78 witness: the search is over UTF-16 code units, so the low surrogate of an astral character is found inside
it (Node: `containsValue("😀", "\uDE00")` is `true`; a code-point search would say `false`). -/
theorem containsValue_str_low_surrogate {ε : Type} :
    (containsValue (.str (JsString.ofUnits #[0xD83D, 0xDE00])) (.str (JsString.ofUnits #[0xDE00])) : JsResult ε Bool) =
      pure true := rfl

/-- T-P0-78 witness: the empty needle is found, even in the empty string (Node: `"".includes("")` is `true`). -/
theorem containsValue_str_empty {ε : Type} :
    (containsValue (.str (JsString.ofUnits #[])) (.str (JsString.ofUnits #[])) : JsResult ε Bool) = pure true := rfl

/-- T-P0-78 witness: a needle longer than the string is not found (Node: `containsValue("a", "ab")` is `false`). -/
theorem containsValue_str_absent {ε : Type} :
    (containsValue (.str (JsString.ofUnits #[0x61])) (.str (JsString.ofUnits #[0x61, 0x62])) : JsResult ε Bool) =
      pure false := rfl

/-- Legacy `containsValue_null`. -/
theorem containsValue_null {ε : Type} (needle : Unknown) : (containsValue .null needle : JsResult ε Bool) = pure false := rfl

/-- Legacy `containsValue_bool`. -/
theorem containsValue_bool {ε : Type} (b : Bool) (needle : Unknown) :
    (containsValue (.bool b) needle : JsResult ε Bool) = pure false := rfl

/-- Legacy `containsValue_num`. -/
theorem containsValue_num {ε : Type} (n : JsNum) (needle : Unknown) :
    (containsValue (.num n) needle : JsResult ε Bool) = pure false := rfl

/-- Legacy `containsValue_obj`. -/
theorem containsValue_obj {ε : Type} (fs : List (JsString × Unknown)) (needle : Unknown) :
    (containsValue (.obj fs) needle : JsResult ε Bool) = pure false := rfl

/-- D5: `undefined` contains nothing. -/
theorem containsValue_undef {ε : Type} (needle : Unknown) : (containsValue .undef needle : JsResult ε Bool) = pure false := rfl

/-- A string with a needle that is not a string: `false`, whatever the needle. -/
theorem containsValue_str_nonstr {ε : Type} (s : JsString) (needle : Unknown) (h : ∀ t, needle ≠ .str t) :
    (containsValue (.str s) needle : JsResult ε Bool) = pure false := by
  cases needle with
  | str t => exact absurd rfl (h t)
  | other t => cases t <;> rfl
  | _ => rfl

/-- Legacy `containsValue_str_iff`, restated without any hypothesis (T-P0-78): a string contains a needle exactly when the
needle is a string and the facade's UTF-16 search `JsString.includes s t none` answers `true`. -/
theorem containsValue_str_iff {ε : Type} (s : JsString) (needle : Unknown) :
    (containsValue (.str s) needle : JsResult ε Bool) = pure true ↔
      ∃ t, needle = .str t ∧ (JsString.includes s t none : JsResult ε Bool) = pure true := by
  constructor
  · intro h
    cases needle with
    | str t => exact ⟨t, rfl, by rw [← containsValue_str_str]; exact h⟩
    | _ =>
      rw [containsValue_str_nonstr s _ (fun t ht => by cases ht)] at h
      simp at h
  · rintro ⟨t, rfl, ht⟩
    rw [containsValue_str_str]; exact ht

end TsLeanProofs.JsonPredicates
