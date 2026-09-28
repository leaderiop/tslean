// Identity restrictions: primitives only (T-P3-03, R-Identity in
// spec/components/007-ownership-tier1.md §5, ADR-EL-012).
//
// Ground truth is JavaScript reference identity, which the functional
// translation does not preserve under copying: two structurally equal
// records are distinct in JS, and an alias copied at a mutation boundary
// becomes distinct after the copy. Both observations would flip under a
// structural `=` — so identity operations are accepted only on
// primitive-typed values, and refused otherwise (TSL-E303 for `===`/`!==`,
// TSL-E304 for identity-keyed collection membership). This is the soundness
// half of the P-6 `===`-as-`=` audit; T-P3-08 wires the checker into the
// lowering.

import type { TsirType } from "@ts-lean/tsir"

export type IdentityCode = "TSL-E303" | "TSL-E304"

export type IdentityVerdict =
  | { readonly ok: true }
  | { readonly ok: false; readonly code: IdentityCode; readonly reason: string }

export interface IdentityOptions {
  /** The set of discriminated-union declarations that are string enums
   * (their members are primitive strings, so identity is value identity). */
  readonly isEnumDecl?: (decl: string) => boolean
}

/** Whether a static type denotes primitive values for identity purposes:
 * scalars, literals, unions' primitive members via `option` (the
 * undefined/null side is the nullness test), and string enums (via the
 * resolver). Unions of primitives are handled by the checker at the
 * union-decl level through `isEnumDecl`; object kinds are never primitive. */
export function isPrimitiveIdentityType(type: TsirType, opts: IdentityOptions = {}): boolean {
  switch (type.k) {
    case "num":
    case "bigint":
    case "str":
    case "bool":
    case "undef":
    case "null":
    case "lit":
      return true
    case "option":
      return isPrimitiveIdentityType(type.some, opts)
    case "ref":
      return opts.isEnumDecl !== undefined && opts.isEnumDecl(type.decl)
    default:
      return false
  }
}

const PRIMITIVE_NAMES: Record<string, string> = {
  num: "number",
  bigint: "bigint",
  str: "string",
  bool: "boolean",
  undef: "undefined",
  null: "null",
  lit: "literal",
  option: "optional",
  ref: "declared type",
}

function describe(type: TsirType): string {
  return PRIMITIVE_NAMES[type.k] ?? type.k
}

/** True when one side is a pure missing-value type (undefined/null/option):
 * comparing such values is a nullness test, not reference identity. */
function isNullnessSide(type: TsirType): boolean {
  return type.k === "undef" || type.k === "null" || type.k === "option"
}

/** `===` / `!==`: both operands must be primitive-typed. A comparison
 * against undefined/null on an option-typed operand is a nullness test and
 * is allowed (the lowering expresses it as a `typeTest`, not identity). */
export function checkIdentityEquality(l: TsirType, r: TsirType, opts: IdentityOptions = {}): IdentityVerdict {
  if (isNullnessSide(l) && isNullnessSide(r)) return { ok: true }
  if (isNullnessSide(l) && !isPrimitiveIdentityType(r, opts)) {
    // e.g. `record === undefined` — nullness, allowed regardless of the
    // record's shape (the pitfall's case); the lowering refuses a bare
    // non-option value against undefined as a type error instead.
    return { ok: true }
  }
  const lOk = isPrimitiveIdentityType(l, opts)
  const rOk = isPrimitiveIdentityType(r, opts)
  if (lOk && rOk) return { ok: true }
  const side = lOk ? describe(r) : rOk ? describe(l) : `${describe(l)} and ${describe(r)}`
  return {
    ok: false,
    code: "TSL-E303",
    reason: `identity comparison on non-primitive operand(s): ${side} — compare a primitive field or restructure the check`,
  }
}

/** `Map` keys, `Set` elements, and `includes`/`indexOf`/`lastIndexOf`
 * arguments: the value must be primitive-typed (identity-keyed membership). */
export function checkIdentityKey(type: TsirType, opts: IdentityOptions = {}): IdentityVerdict {
  if (isPrimitiveIdentityType(type, opts)) return { ok: true }
  return {
    ok: false,
    code: "TSL-E304",
    reason: `identity-keyed membership on non-primitive value: ${describe(type)} — key by a primitive field of the record`,
  }
}
