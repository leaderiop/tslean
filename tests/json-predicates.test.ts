/**
 * §93 pilot (CCR-EL-062, CCR-EL-063) — standalone behavioral verification of
 * fixtures/apps/json-predicates.ts's `isPlainObject`/`isObject`/`lengthOf`/
 * `containsValue`, NOT a differential test: all four of real qadi's own
 * originals (`isPlainObject` — DecodeDepthGuard.ts, FieldPath.ts; `isObject`/
 * `lengthOf`/`containsValue` — Matcher.ts) are private, non-exported
 * helpers — checked directly, this is genuinely the closest byte-faithful
 * mirror of their bodies possible, but there is no accessible real-qadi
 * export to import and compare against. The model's behavior is instead
 * fully pinned by proof/Proof/JsonPredicates.lean (isPlainObject_iff,
 * isObject_iff, isObject_arr_true, lengthOf_none_iff, containsValue_arr,
 * containsValue_str_iff — general theorems over ALL Json values, not just
 * this file's grid).
 *
 * Deterministic: fixed grid, no randomness (DP-M16 discipline).
 */
import { describe, expect, it } from "vitest"
import { containsValue, isObject, isPlainObject, lengthOf } from "../fixtures/apps/json-predicates.ts"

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

  it("lengthOf reads .length off arrays and strings, undefined otherwise", () => {
    expect(lengthOf([1, 2, 3])).toBe(3)
    expect(lengthOf([])).toBe(0)
    expect(lengthOf("hello")).toBe(5)
    expect(lengthOf("")).toBe(0)
    expect(lengthOf(null)).toBeUndefined()
    expect(lengthOf(undefined)).toBeUndefined()
    expect(lengthOf(42)).toBeUndefined()
    expect(lengthOf(true)).toBeUndefined()
    expect(lengthOf({ a: 1 })).toBeUndefined()
  })

  it("containsValue checks array membership or string substring, false otherwise", () => {
    expect(containsValue([1, 2, 3], 2)).toBe(true)
    expect(containsValue([1, 2, 3], 4)).toBe(false)
    expect(containsValue([], 1)).toBe(false)
    expect(containsValue("hello world", "world")).toBe(true)
    expect(containsValue("hello world", "xyz")).toBe(false)
    expect(containsValue("hello", "")).toBe(true)
    expect(containsValue("", "")).toBe(true)
    expect(containsValue("hello", 5)).toBe(false)
    expect(containsValue(42, 42)).toBe(false)
    expect(containsValue(null, null)).toBe(false)
    expect(containsValue({ a: 1 }, 1)).toBe(false)
  })
})
