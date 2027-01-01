import { isUnknownType } from "@ts-lean/tsir"
import type { MemberKind, TsirType } from "@ts-lean/tsir"
import { jsonParseShape, jsonStringifyShape } from "@ts-lean/tsir/builtins"
import type { JsonParseShape, JsonShape } from "@ts-lean/tsir/builtins"
import type { FacadeCall, FacadeEmission, FacadeLean, FacadeRow } from "../facade.ts"
import { leanStringLiteral } from "../print.ts"
import { TranslatorRefusal } from "../refusal.ts"
import { termOnce } from "../term-once.ts"
import { tagTerm } from "../unions.ts"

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

/** The constructor of a union of kinds that holds a value of this shape (`typeof-unions.ts#typeofCtorName`). */
const KIND_OF_SHAPE: Readonly<Record<Exclude<JsonShape["k"], "nil" | "nullable" | "tuple" | "union">, MemberKind>> = { str: "string", num: "number", bool: "boolean", array: "object", object: "record" }

/** The encoder term of a JSON shape (`α → JsResult ε JsString`). A record's members are listed in the shape's order (the
 * runtime key order), each reading its field through a typed projection. */
export function encoderOf(shape: JsonShape, lean: FacadeLean): string {
  // One projection binder for a record and the records in it: no projection is nested in another, so every one may reuse it.
  let binder: string | undefined
  return termOnce(shape, {
    term: (part, inner) => {
      const outer = binder
      if (part.k === "object") binder ??= lean.fresh("r")
      const text = encoderTerm(part, lean, inner, binder)
      binder = outer
      return text
    },
    typeOf: typeOfShape,
    name: () => lean.fresh("enc"),
    annotation: (type) => ` : ${lean.type(type)} → TsLean.JsResult _ TsLean.JsString`,
  })
}

/** The type of a shape that can hold several. */
function typeOfShape(shape: JsonShape | JsonParseShape): TsirType | undefined {
  switch (shape.k) {
    case "tuple": return shape.type
    case "object": return shape.record
    case "union": return shape.union
    default: return undefined
  }
}

function encoderTerm(shape: JsonShape, lean: FacadeLean, inner: (part: JsonShape) => string, r: string | undefined): string {
  switch (shape.k) {
    case "num":
    case "str":
    case "bool":
    case "nil":
      return `${J}.${shape.k}`
    case "nullable":
      return `(${J}.nullable ${inner(shape.some)})`
    case "array":
      return `(${J}.array ${inner(shape.elem)})`
    case "tuple": {
      // Lean's `×` is right-nested (`A × B × C` is `A × (B × C)`): the items encoder conses each member onto the rest.
      if (shape.elems.length === 0) return `${J}.tupleEmpty`
      const structures = lean.structures?.(shape.type) ?? []
      const members = shape.elems.map(inner)
      // A structure is taken apart here and not by a function of the library, as in a codec: that one would take the two fields' types as arguments,
      // which are products written out, and Lean then gives the whole function up (T-P6-450).
      const items = members.slice(0, -1).reduceRight((rest, member, i) => (structures[i] === undefined
        ? `(${J}.tupleCons ${member} ${rest})`
        : `(fun (tuple : ${structures[i]}) => do let first ← ${member} tuple.fst; let rest ← ${rest} tuple.snd; pure (first :: rest))`), `(${J}.tupleLast ${members.at(-1)!})`)
      return `(${J}.tuple ${items})`
    }
    case "union": {
      const [x, v] = [lean.fresh("x"), lean.fresh("v")]
      const arms = shape.members.map((m) => `| .${KIND_OF_SHAPE[m.k as keyof typeof KIND_OF_SHAPE]} ${v} => ${inner(m)} ${v}`)
      return `(fun (${x} : ${lean.type(shape.union)}) => match ${x} with ${arms.join(" ")})`
    }
    case "object": {
      // One member per key, in the runtime key order; an optional or `T | undefined` field omits its `none`.
      const record = lean.type(shape.record)
      const members = shape.members.map((m) => {
        const get = `(fun (${r} : ${record}) => ${m.constant === undefined ? `${r}.${lean.field(m.key)}` : tagTerm(m.constant)})`
        return `(${J}.${m.omitNone ? "optMember" : "member"} ${leanStringLiteral(m.key)} ${inner(m.value)} ${get})`
      })
      return `(${J}.object [${members.join(", ")}])`
    }
  }
}

/** Lean names for a shape that holds no record and no union: only those two spell a type that Lean does not find itself. */
function noNames(): FacadeLean {
  let names = 0
  return { type: () => "_", field: (name) => name, fresh: (base) => `${base}_${(names += 1)}` }
}

export const JSON_STRINGIFY_ROW: FacadeRow = {
  names: JSON_NAMES,
  emit: (call: FacadeCall): FacadeEmission | TranslatorRefusal => {
    const type = call.argTypes[0]
    const value = call.args[0]
    if (type === undefined || value === undefined) return new TranslatorRefusal("TSL-E500", "`JSON.stringify` with no argument has no emission")
    // Without the resolver and the argument expressions (a caller that has only the types) no record is admitted.
    const shape = jsonStringifyShape(type, false, call.argExprs?.[0] ?? "unknown", call.types ?? { resolve: (t) => t })
    if (typeof shape === "string") return new TranslatorRefusal("TSL-E500", `\`JSON.stringify\` of ${shape} has no emission`)
    if (call.lean === undefined && /"k":"(object|union)"/.test(JSON.stringify(shape))) return new TranslatorRefusal("TSL-E500", "`JSON.stringify` of a record or a union has no emission without its Lean names")
    return { fn: `${J}.stringify`, monadic: true, args: [encoderOf(shape, call.lean ?? noNames()), value] }
  },
}

/** Every Lean name the `JSON.parse` row and `decoderOf` may emit (`facade.test.ts` checks each one exists). */
export const JSON_PARSE_NAMES: readonly string[] = ["parse", "parseAs", "syntaxError", "dNum", "dStr", "dBool", "dNil", "dNullable", "dArray", "dObject", "dField", "dOptField", "dTag"].map((n) => `${J}.${n}`)

/** The decoder term of a cast target's shape (`TsLean.Json.Decoder α`, T-P5-09): one combinator per node. A record reads
 * each declared field of the JSON object in declaration order (`dField`, or `dOptField` for a field an absent key may
 * leave out) and builds the structure from the decoded values; any other key of the object is dropped (the cast value is
 * not exact, EL-COMP-007 §6). The tags of the record come first: a reader takes them from the type, so an object with another
 * one, or none, is no value of it (T-P6-340). */
export const decoderOf = (shape: JsonParseShape, lean: FacadeLean): string =>
  termOnce(shape, {
    term: (part, inner) => decoderTerm(part, lean, inner),
    typeOf: typeOfShape,
    name: () => lean.fresh("dec"),
    annotation: (type) => ` : ${J}.Decoder ${lean.type(type)}`,
  })

function decoderTerm(shape: JsonParseShape, lean: FacadeLean, inner: (part: JsonParseShape) => string): string {
  switch (shape.k) {
    case "num":
      return `${J}.dNum`
    case "str":
      return `${J}.dStr`
    case "bool":
      return `${J}.dBool`
    case "nil":
      return `${J}.dNil`
    case "nullable":
      return `(${J}.dNullable ${inner(shape.some)})`
    case "array":
      return `(${J}.dArray ${inner(shape.elem)})`
    case "object": {
      const fs = lean.fresh("fs")
      const record = lean.type(shape.record)
      const values = shape.fields.map(() => lean.fresh("v"))
      const built = `some ({ ${shape.fields.map((f, i) => `${lean.field(f.key)} := ${values[i]!}`).join(", ")} } : ${record})`
      const body = shape.fields.reduceRight(
        (rest, f, i) => `(${J}.${f.optional ? "dOptField" : "dField"} ${fs} ${leanStringLiteral(f.key)} ${inner(f.value)}).bind (fun ${values[i]!} => ${rest})`,
        built,
      )
      if (shape.tags === undefined) throw new TranslatorRefusal("TSL-E500", "`JSON.parse` cast to a record has no emission without the tags of its type")
      const checked = [...shape.tags].reduceRight((rest, [name, tag]) => `(${J}.dField ${fs} ${leanStringLiteral(name)} (${J}.dTag (${typeof tag === "string" ? ".str" : ".bool"} ${tagTerm(tag)}))).bind (fun _ => ${rest})`, body)
      return `(${J}.dObject (fun ${fs} => ${checked}))`
    }
  }
}

/** The facade row of the `JSON.parse` form (T-P5-09): the front end typed the call at its site, so the result type says
 * which meaning it has. The carrier `unknown` (a guarded result): `TsLean.Json.parse`. A cast target `T` (the ASSUMED
 * cast `JSON.parse(s) as T`): `TsLean.Json.parseAs <decoder of T>`, a model failure where the parsed value is no `T`.
 * Both are fallible (a `SyntaxError` is thrown, `TsLean.Json.syntaxError` under the opaque thrown type; a number can
 * leave the model). A target the front would not have admitted is a translator refusal, never a guess. */
export const JSON_PARSE_ROW: FacadeRow = {
  names: JSON_PARSE_NAMES,
  passesThrown: true,
  emit: (call: FacadeCall): FacadeEmission | TranslatorRefusal => {
    const text = call.args[0]
    if (text === undefined) return new TranslatorRefusal("TSL-E500", "`JSON.parse` with no argument has no emission")
    if (isUnknownType(call.resultType)) return { fn: `${J}.parse`, monadic: true, args: [`${J}.syntaxError`, text] }
    const shape = jsonParseShape(call.resultType, call.types ?? { resolve: (t) => t })
    if (typeof shape === "string") return new TranslatorRefusal("TSL-E500", `\`JSON.parse\` cast to ${shape} has no emission`)
    if ((call.lean === undefined || call.types?.tags === undefined) && JSON.stringify(shape).includes('"k":"object"')) return new TranslatorRefusal("TSL-E500", "`JSON.parse` cast to a record has no emission without its Lean names and its tags")
    return { fn: `${J}.parseAs`, monadic: true, args: [decoderOf(shape, call.lean ?? noNames()), `${J}.syntaxError`, text] }
  },
}
