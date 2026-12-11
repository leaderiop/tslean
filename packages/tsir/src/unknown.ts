import type { TsirType } from "./schema.ts"

/** The TSIR spelling of a value typed `unknown` (T-P0-45, H-14): the opaque type of library origin `unknown`, the
 * spelling TSIR already gave a thrown value and a local whose type it cannot know (`throws.ts`, `flows.ts`). No schema
 * change: an `unknown` value is the one ADR-EL-001 boundary construct whose Lean carrier is `TsLean.Unknown`
 * (`null | undef | bool | num | str | arr | obj | other`, `lean/TsLean/Value.lean`). The front end admits it only where
 * every use of the value inspects it (`typeof`, `Array.isArray`, `=== null`/`=== undefined`, `Object.hasOwn/keys/values`,
 * an element read after narrowing, `.includes`, a pass to another function that accepts it); every other use stays
 * TSL-E101, naming the use. */
export const UNKNOWN_TYPE: TsirType = { k: "opaque", origin: { k: "lib", name: "unknown" } }

/** Is `type` the `unknown` carrier ({@link UNKNOWN_TYPE})? */
export function isUnknownType(type: TsirType): boolean {
  return type.k === "opaque" && type.origin?.k === "lib" && type.origin.name === "unknown"
}

/** Does `type` mention the `unknown` carrier anywhere inside it (an element, a field of a structural type, a parameter
 * or the result of a function type, a library type argument)? References are not followed. */
export function mentionsUnknown(type: TsirType): boolean {
  switch (type.k) {
    case "opaque":
      return isUnknownType(type)
    case "array":
    case "set":
      return mentionsUnknown(type.elem)
    case "tuple":
      return type.elems.some(mentionsUnknown)
    case "option":
      return mentionsUnknown(type.some)
    case "map":
      return mentionsUnknown(type.key) || mentionsUnknown(type.value)
    case "fn":
      return type.params.some(mentionsUnknown) || mentionsUnknown(type.result) || (type.throws !== null && mentionsUnknown(type.throws))
    case "lib":
      return type.args.some(mentionsUnknown)
    default:
      return false
  }
}
