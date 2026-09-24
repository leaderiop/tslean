/**
 * §93 pilot (CCR-EL-062) — standalone behavioral verification of
 * fixtures/apps/json-predicates.ts's `isPlainObject`/`isObject`, NOT a
 * differential test: real qadi's own `isPlainObject` (DecodeDepthGuard.ts,
 * FieldPath.ts) and `isObject` (Matcher.ts) are both private, non-exported
 * helpers — checked directly, this is genuinely the closest byte-faithful
 * mirror of their bodies possible, but there is no accessible real-qadi
 * export to import and compare against. The model's behavior is instead
 * fully pinned by proof/Proof/JsonPredicates.lean (isPlainObject_iff,
 * isObject_iff, isObject_arr_true — general theorems over ALL Json values,
 * not just this file's grid).
 *
 * Deterministic: fixed grid, no randomness (DP-M16 discipline).
 */
import { describe, expect, it } from "vitest"
import { isObject, isPlainObject } from "../fixtures/apps/json-predicates.ts"

describe("CCR-EL-062: json-predicates.ts's isPlainObject/isObject", () => {
  it("isPlainObject is true only for plain objects — false for null, arrays, and scalars", () => {
    expect(isPlainObject({})).toBe(true)
    expect(isPlainObject({ a: 1 })).toBe(true)
    expect(isPlainObject({ a: { b: [1, { c: "x" }] } })).toBe(true)
    expect(isPlainObject(null)).toBe(false)
    expect(isPlainObject(undefined)).toBe(false)
    expect(isPlainObject([])).toBe(false)
    expect(isPlainObject([1, 2, 3])).toBe(false)
    expect(isPlainObject("x")).toBe(false)
    expect(isPlainObject(42)).toBe(false)
    expect(isPlainObject(true)).toBe(false)
  })

  it("isObject inherits the JS typeof quirk: true for objects AND arrays, unlike isPlainObject", () => {
    expect(isObject({})).toBe(true)
    expect(isObject({ a: 1 })).toBe(true)
    expect(isObject([])).toBe(true)
    expect(isObject([1, 2, 3])).toBe(true)
    expect(isObject(null)).toBe(false)
    expect(isObject("x")).toBe(false)
    expect(isObject(42)).toBe(false)
  })
})
