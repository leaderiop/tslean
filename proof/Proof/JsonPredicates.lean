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

#print axioms isPlainObject_obj
#print axioms isPlainObject_iff
#print axioms isObject_arr_true
#print axioms isObject_iff
