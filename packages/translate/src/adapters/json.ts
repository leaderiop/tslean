import { jsonStringifyShape } from "@ts-lean/tsir/builtins"
import type { JsonShape } from "@ts-lean/tsir/builtins"
import type { FacadeCall, FacadeEmission, FacadeLean, FacadeRow } from "../facade.ts"
import { leanStringLiteral } from "../print.ts"
import { TranslatorRefusal } from "../refusal.ts"

/** The JSON adapter's translator half (T-P5-06, T-P5-10, ADR-EL-016): the facade row of the `JSON.stringify` form.
 *
 * The front end recorded the form only for a value `jsonStringifyShape` admits (`@ts-lean/tsir/builtins`), judged on the
 * argument's type AND on how the value was built (a record's key order is the order of the object literal that built it);
 * this row re-derives the same shape from the same inputs and spells its ENCODER, one `TsLean.Json` combinator per node,
 * then emits `TsLean.Json.stringify <encoder> <value>`, fallible (a number can leave the model: `unsafeNumber`,
 * `nonIntegral`). A value the front would not have admitted is a translator refusal here, never a guess. */

const J = "TsLean.Json"

/** Every Lean name `encoderOf` and the row may emit (`facade.test.ts` checks each one exists). */
export const JSON_NAMES: readonly string[] = ["stringify", "num", "str", "bool", "nil", "nullable", "array", "tuple", "tupleCons", "tupleLast", "tupleEmpty", "object", "member", "optMember"].map((n) => `${J}.${n}`)

/** The encoder term of a JSON shape (`α → JsResult ε JsString`). A record's members are listed in the shape's order (the
 * runtime key order), each reading its field through a typed projection. */
export function encoderOf(shape: JsonShape, lean: FacadeLean, binder?: string): string {
  switch (shape.k) {
    case "num":
    case "str":
    case "bool":
    case "nil":
      return `${J}.${shape.k}`
    case "nullable":
      return `(${J}.nullable ${encoderOf(shape.some, lean, binder)})`
    case "array":
      return `(${J}.array ${encoderOf(shape.elem, lean, binder)})`
    case "tuple": {
      // Lean's `×` is right-nested (`A × B × C` is `A × (B × C)`): the items encoder conses each member onto the rest.
      if (shape.elems.length === 0) return `${J}.tupleEmpty`
      const members = shape.elems.map((e) => encoderOf(e, lean, binder))
      const items = members.slice(0, -1).reduceRight((rest, member) => `(${J}.tupleCons ${member} ${rest})`, `(${J}.tupleLast ${members.at(-1)!})`)
      return `(${J}.tuple ${items})`
    }
    case "object": {
      // One member per key, in the runtime key order; an optional or `T | undefined` field omits its `none`.
      // The projection's binder comes from the declaration's name supply (one per encoder: no projection is nested in
      // another, so every one may reuse it).
      const r = binder ?? lean.fresh("r")
      const record = lean.type(shape.record)
      const members = shape.members.map((m) => {
        const get = `(fun (${r} : ${record}) => ${r}.${lean.field(m.key)})`
        return `(${J}.${m.omitNone ? "optMember" : "member"} ${leanStringLiteral(m.key)} ${encoderOf(m.value, lean, r)} ${get})`
      })
      return `(${J}.object [${members.join(", ")}])`
    }
  }
}

/** Lean names for a shape that holds no record (never read: only a record member spells a type or a field). */
const NO_NAMES: FacadeLean = { type: () => "_", field: (name) => name, fresh: (base) => base }

export const JSON_STRINGIFY_ROW: FacadeRow = {
  names: JSON_NAMES,
  emit: (call: FacadeCall): FacadeEmission | TranslatorRefusal => {
    const type = call.argTypes[0]
    const value = call.args[0]
    if (type === undefined || value === undefined) return new TranslatorRefusal("TSL-E500", "`JSON.stringify` with no argument has no emission")
    // Without the resolver and the argument expressions (a caller that has only the types) no record is admitted.
    const shape = jsonStringifyShape(type, false, call.argExprs?.[0] ?? "unknown", call.types ?? { resolve: (t) => t })
    if (typeof shape === "string") return new TranslatorRefusal("TSL-E500", `\`JSON.stringify\` of ${shape} has no emission`)
    if (call.lean === undefined && JSON.stringify(shape).includes('"k":"object"')) return new TranslatorRefusal("TSL-E500", "`JSON.stringify` of a record has no emission without its Lean names")
    return { fn: `${J}.stringify`, monadic: true, args: [encoderOf(shape, call.lean ?? NO_NAMES), value] }
  },
}
