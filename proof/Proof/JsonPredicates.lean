/-!
# JsonPredicates — INV-PILOT-013 (CCR-EL-062, SUB-R-159/160)

The dialect's first real JSON value domain (`inductive Json`, generated
once per module by emitLean.ts, only when used) — a genuine upgrade from
CCR-EL-061's opaque `Unknown` axiom for values that ARE inspected
(`typeof`/`Array.isArray`/`=== null`), as opposed to purely passed through.

`isObject` inherits a real, DOCUMENTED JS quirk from `typeof`: `typeof v
=== "object"` is true for arrays too, so `isObject` (real qadi's own
Matcher.ts helper) answers `true` for a `Json.arr` just as much as a
`Json.obj` — its own type claim (`v is Record<string,unknown>`) is a lying
narrowing for that case, matching DecodeDepthGuard.ts's own documented
concern about `isPlainObject`. `isObject_arr_true` below states this
explicitly rather than leaving it implicit.
-/

open EL.JsonPredicates

theorem isPlainObject_obj (fields : List (String × Json)) :
    isPlainObject (.obj fields) = true := rfl

theorem isPlainObject_null : isPlainObject .null = false := rfl
theorem isPlainObject_arr (xs : List Json) : isPlainObject (.arr xs) = false := rfl
theorem isPlainObject_str (s : String) : isPlainObject (.str s) = false := rfl

/-- The general correctness statement: `isPlainObject` answers `true` iff
the value is EXACTLY the `obj` variant — for any `Json` value, not just a
handful of witnesses. -/
theorem isPlainObject_iff (v : Json) : isPlainObject v = true ↔ ∃ fields, v = .obj fields := by
  cases v <;> simp [isPlainObject]

theorem isObject_obj (fields : List (String × Json)) : isObject (.obj fields) = true := rfl
theorem isObject_null : isObject .null = false := rfl
theorem isObject_str (s : String) : isObject (.str s) = false := rfl

-- SUB-R-159's own quirk, stated explicitly: `isObject` also answers `true`
-- for arrays — it is NOT the same predicate as `isPlainObject` despite the
-- near-identical name and doc comment, a real qadi hazard recorded here
-- rather than left implicit.
theorem isObject_arr_true (xs : List Json) : isObject (.arr xs) = true := rfl

theorem isObject_iff (v : Json) : isObject v = true ↔ (∃ xs, v = .arr xs) ∨ (∃ fields, v = .obj fields) := by
  cases v <;> simp [isObject]

/-!
## lengthOf / containsValue — CCR-EL-063 (SUB-R-162/163, INV-PILOT-013)

`lengthOf` and `containsValue` (real qadi's Matcher.ts, both private) are the
first functions extracted via `jsonUnwrap`: a guard-narrowed identifier's
read inside the `if`-then branch that narrowed it now sees the variant's
OWN Lean payload (`List Json` / `String`), not the bare `Json` wrapper.
-/

theorem lengthOf_arr (xs : List Json) : lengthOf (.arr xs) = some xs.length := rfl
theorem lengthOf_str (s : String) : lengthOf (.str s) = some s.length := rfl
theorem lengthOf_null : lengthOf .null = none := rfl
theorem lengthOf_bool (b : Bool) : lengthOf (.bool b) = none := rfl
theorem lengthOf_num (n : Float) : lengthOf (.num n) = none := rfl
theorem lengthOf_obj (fields : List (String × Json)) : lengthOf (.obj fields) = none := rfl

/-- The general correctness statement: `lengthOf` answers `none` iff the
value is neither `arr` nor `str` — for any `Json` value. -/
theorem lengthOf_none_iff (v : Json) :
    lengthOf v = none ↔ (¬∃ xs, v = .arr xs) ∧ (¬∃ s, v = .str s) := by
  cases v <;> simp [lengthOf]

theorem containsValue_arr (xs : List Json) (needle : Json) :
    containsValue (.arr xs) needle = xs.contains needle := rfl

theorem containsValue_str_str (s needle : String) :
    containsValue (.str s) (.str needle) = (needle = "" || (s.splitOn needle).length > 1) := rfl

theorem containsValue_null (needle : Json) : containsValue .null needle = false := rfl
theorem containsValue_bool (b : Bool) (needle : Json) : containsValue (.bool b) needle = false := rfl
theorem containsValue_num (n : Float) (needle : Json) : containsValue (.num n) needle = false := rfl
theorem containsValue_obj (fields : List (String × Json)) (needle : Json) :
    containsValue (.obj fields) needle = false := rfl

/-- The general correctness statement for the string branch: `containsValue`
on a `str` subject answers `true` iff `needle` is ITSELF a `str` whose
payload is empty or a genuine substring — never for a non-`str` needle,
matching real qadi's `typeof needle === "string"` guard. (No analogous
`∈`-membership statement is given for the `arr` branch: `Json`'s derived
`BEq` inherits `Float`'s IEEE equality, under which `NaN ≠ NaN`, so
`List.contains`/`∈` genuinely disagree there — `containsValue_arr` above
already pins the exact, honest behavior instead.) -/
theorem containsValue_str_iff (s : String) (needle : Json) :
    containsValue (.str s) needle = true ↔
      ∃ t, needle = .str t ∧ (t = "" ∨ (s.splitOn t).length > 1) := by
  cases needle <;> simp [containsValue]

#print axioms isPlainObject_obj
#print axioms isPlainObject_iff
#print axioms isObject_arr_true
#print axioms isObject_iff
#print axioms lengthOf_none_iff
#print axioms containsValue_arr
#print axioms containsValue_str_iff
