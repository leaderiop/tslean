import { jsonStringifyRejection } from "@ts-lean/tsir/builtins"
import type { TsirType } from "@ts-lean/tsir"
import type { FacadeCall, FacadeEmission, FacadeRow } from "../facade.ts"
import { TranslatorRefusal } from "../refusal.ts"

/** The JSON adapter's translator half (T-P5-06, ADR-EL-016): the facade row of the `JSON.stringify` form.
 *
 * The front end recorded the form only for a value `jsonStringifyRejection` admits (`@ts-lean/tsir/builtins`); this row
 * spells that value's ENCODER from the same type, one `TsLean.Json` combinator per type constructor, and emits
 * `TsLean.Json.stringify <encoder> <value>`, fallible (a number can leave the model: `unsafeNumber`, `nonIntegral`). A
 * type the front would not have admitted is a translator refusal here, never a guess. */

const J = "TsLean.Json"

/** Every Lean name `encoderOf` and the row may emit (`facade.test.ts` checks each one exists). */
export const JSON_NAMES: readonly string[] = ["stringify", "num", "str", "bool", "nil", "nullable", "array", "tuple", "tupleCons", "tupleLast", "tupleEmpty"].map((n) => `${J}.${n}`)

/** The encoder term of a value of `type` (`α → JsResult ε JsString`); `element`: inside an array or tuple. */
export function encoderOf(type: TsirType, element: boolean): string {
  const reason = jsonStringifyRejection(type, element)
  if (reason !== undefined) throw new TranslatorRefusal("TSL-E500", `\`JSON.stringify\` of ${reason} has no emission`)
  switch (type.k) {
    case "num":
      return `${J}.num`
    case "str":
      return `${J}.str`
    case "bool":
      return `${J}.bool`
    case "null":
    case "undef":
      return `${J}.nil`
    case "lit":
      return typeof type.value === "string" ? `${J}.str` : typeof type.value === "number" ? `${J}.num` : `${J}.bool`
    case "option":
      return `(${J}.nullable ${encoderOf(type.some, element)})`
    case "array":
      return `(${J}.array ${encoderOf(type.elem, true)})`
    case "tuple": {
      // Lean's `×` is right-nested (`A × B × C` is `A × (B × C)`): the items encoder conses each member onto the rest.
      if (type.elems.length === 0) return `${J}.tupleEmpty`
      const members = type.elems.map((e) => encoderOf(e, true))
      const items = members.slice(0, -1).reduceRight((rest, member) => `(${J}.tupleCons ${member} ${rest})`, `(${J}.tupleLast ${members.at(-1)!})`)
      return `(${J}.tuple ${items})`
    }
    default:
      throw new TranslatorRefusal("TSL-E500", `\`JSON.stringify\` of a \`${type.k}\` value has no emission`)
  }
}

export const JSON_STRINGIFY_ROW: FacadeRow = {
  names: JSON_NAMES,
  emit: (call: FacadeCall): FacadeEmission | TranslatorRefusal => {
    const type = call.argTypes[0]
    const value = call.args[0]
    if (type === undefined || value === undefined) return new TranslatorRefusal("TSL-E500", "`JSON.stringify` with no argument has no emission")
    try {
      return { fn: `${J}.stringify`, monadic: true, args: [encoderOf(type, false), value] }
    } catch (error) {
      if (error instanceof TranslatorRefusal) return error
      throw error
    }
  },
}
