/**
 * §93 pilot — INV-PILOT-013 (CCR-EL-062): the dialect's first real JSON
 * value domain. Real qadi's `isPlainObject` (DecodeDepthGuard.ts,
 * FieldPath.ts) and `isObject` (Matcher.ts) both narrow an `unknown` value
 * via `typeof`/`Array.isArray`/`=== null` checks — genuinely different
 * infrastructure from CCR-EL-061's opaque `Unknown` axiom (which models a
 * value NEVER inspected, e.g. `hasCustom`'s `params`). Here the value IS
 * inspected, so it needs an actual constructible Lean type: `inductive
 * Json | null | bool | num | str | arr (List Json) | obj (List (String ×
 * Json))` (SUB-R-159/160), generated once per module, only when used.
 *
 * `isPlainObject` and `isObject` are byte-faithful to real qadi, including
 * the documented JS `typeof` quirk `isObject` inherits (real qadi's own
 * comment on `isPlainObject`, DecodeDepthGuard.ts: "the predicate's own
 * type claim... was false for the arrays it admitted, and a future caller
 * reusing this name without that call-order discipline would have
 * inherited a lying narrowing" — `isObject` IS that lying narrowing,
 * documented here rather than silently reproduced: `typeof v === "object"
 * && v !== null` is true for arrays too, a genuine JS quirk this dialect's
 * `jsonTagIs` recognizer reconstructs exactly via set intersection, not by
 * special-casing either function.
 *
 * `lengthOf` and `containsValue` (also Matcher.ts, also private — SUB-R-162
 * jsonUnwrap, SUB-R-163 `.includes()`) narrow a single-tag Json variant out
 * of a guarded `if` and read ITS payload: `lengthOf` unwraps to `List Json`
 * or `String` depending on which arm matched; `containsValue` additionally
 * narrows a SECOND identifier (`needle`) in the same `&&`-combined guard,
 * so array membership uses `List.contains` (needs `BEq Json`) and string
 * membership needs its own substring formula — `splitOn`, with the
 * `needle == ""` case handled specially since Lean's `splitOn ""` does not
 * agree with JS's `"x".includes("")`.
 *
 * `getByPath` (exported in real qadi) and `exceedsJsonDepth`
 * (DecodeDepthGuard.ts) both still need further capability (dynamic
 * property lookup on a narrowed `obj` variant; a `for(;;)`/while-loop to
 * recursion conversion) — pursued as their own increment below.
 */
export const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

export const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null

export const lengthOf = (value: unknown): number | undefined => {
  if (Array.isArray(value)) return value.length;
  if (typeof value === "string") return value.length;
  return undefined;
};

export const containsValue = (value: unknown, needle: unknown): boolean => {
  if (Array.isArray(value)) return value.includes(needle);
  if (typeof value === "string" && typeof needle === "string") return value.includes(needle);
  return false;
};
