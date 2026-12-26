import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { isOptionType } from "../../types.ts"
import { present, takesNil } from "../places.ts"
import { at } from "../run.ts"
import type { Run } from "../run.ts"
import { fail } from "../stops.ts"
import { isMap, isNil } from "../values.ts"
import type { MapV, Value } from "../values.ts"

/** The reads of a string-keyed plain object, by a name (`expr/field.ts`) or by a key (`expr/index-read.ts`). */

/** The own names of `Object.prototype` (`TsLean.JsMap.objectPrototypeKeys`), compared with the running Node in
 * `constant-from-plain-object.test.ts`. */
export const OBJECT_PROTOTYPE_KEYS: ReadonlySet<string> = new Set([
  "constructor", "hasOwnProperty", "isPrototypeOf", "propertyIsEnumerable", "toLocaleString", "toString", "valueOf",
  "__proto__", "__defineGetter__", "__defineSetter__", "__lookupGetter__", "__lookupSetter__",
])

/** The string-keyed plain object `v` is, read at the type `type` (`expr.ts#plainObjectOf`). An ES `Map` has the same carrier, and
 * only the type tells them apart: the `map` marked `plain`. */
export function plainObject(run: Run, v: Value, type: TsirType): MapV | undefined {
  const held = present(run, type)
  return isMap(v) && held.k === "map" && held.plain === true ? v : undefined
}

/** `o[k]` / `o.k` of a string-keyed plain object (`expr.ts#emitPlainObjectRead`, `TsLean.JsMap.ownGetM`): the own value, else
 * `undefined`, a model failure for a key the object inherits from `Object.prototype`. Read at a type that is no option (`unwrap`)
 * a key it does not own fails, and so does an own nil at a type without one. */
export function ownRead(run: Run, o: MapV, key: string, e: TsirExpr, unwrap: boolean): Value {
  run.keyed(o, key)
  run.bind()
  const own = o.e.find(([k]) => k === key)
  if (own === undefined && OBJECT_PROTOTYPE_KEYS.has(key)) {
    return fail("unsupported", `reading \`${key}\`, which the object does not own and \`Object.prototype\` defines, at ${at(e)}`)
  }
  const v = own?.[1]
  if (!unwrap || isOptionType(run.types.resolve(e.type))) return v
  run.bind()
  return own === undefined || (isNil(v) && !takesNil(run, e.type)) ? fail("unsupported", `reading the absent property \`${key}\` at ${at(e)}, where its type has no \`undefined\``) : v
}
