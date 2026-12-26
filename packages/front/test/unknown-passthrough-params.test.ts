import { describe, expect, it } from "vitest"
import type { TsirFunction, TsirTypeDecl } from "@ts-lean/tsir"
import { UNKNOWN_TYPE } from "@ts-lean/tsir"
import { extractProgram, type ExtractResult } from "../src/extract.ts"

/** T-P0-46: an `unknown` value that is only PASSED THROUGH (the passthrough slice of H-14's one construct, on T-P0-45's
 * carrier `TsLean.Unknown`). A field typed `unknown` of a plain record of the program (an interface, an alias, an object
 * type), required or optional, is the carrier; a record, a list, an option, a tuple, a callback or a string-keyed map
 * holding it may be a parameter, a result, a local, a call argument, built by a record literal (a conditional spread
 * included) or a spread copy, and read field by field. `fixtures/apps/policy-relationship-signature.ts#hasCustom`
 * (`params?: unknown` stored in `CustomPolicy.params?: unknown`) is the case that filed the task. What stays refused: the
 * read of an OPTIONAL `unknown` field, a field the ES library declares (`Error`'s `cause`), a property no declaration
 * spells (a mapped type's), a generic instance or a data class holding `unknown`, a set (an option or a union holding one
 * included), a module constant, a read of the bag,
 * identity and truthiness. Tested at `extractProgram`. */

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const TSCONFIG = "packages/front/test/fixtures/unknown-passthrough-params/tsconfig.json"

let cached: Promise<ExtractResult> | undefined
const extracted = (): Promise<ExtractResult> => (cached ??= extractProgram(TSCONFIG, { repoRoot: repositoryRoot() }))

function outcomeOf(result: ExtractResult, file: string, name: string): { readonly status: string; readonly codes: readonly string[] } {
  const found = result.outcomes.find((o) => o.decl.endsWith(`unknown-passthrough-params/${file}#${name}`))
  if (found === undefined) throw new Error(`no outcome for ${file}#${name}`)
  return { status: found.status, codes: found.codes.map(String) }
}

function fn(result: ExtractResult, name: string): TsirFunction {
  const found = result.program.modules.flatMap((m) => m.functions).find((f) => f.name === name)
  if (found === undefined) throw new Error(`no function ${name}`)
  return found
}

function record(result: ExtractResult, name: string): Extract<TsirTypeDecl, { k: "record" }> {
  const found = result.program.modules.flatMap((m) => m.types).find((t) => t.name === name)
  if (found?.k !== "record") throw new Error(`no record ${name}`)
  return found
}

/** The message of the one error diagnostic on `line` of `file`. */
function messageAt(result: ExtractResult, file: string, line: number): string {
  const found = result.program.diagnostics.filter((d) => d.category === "error" && d.span.file.endsWith(`unknown-passthrough-params/${file}`) && d.span.line === line)
  expect(found.map((d) => d.code), `${file}:${line}`).toHaveLength(1)
  return found[0]!.message
}

describe("an `unknown` value passed through is extracted (T-P0-46)", () => {
  it.each(["fieldsKey", "hasCustom", "envelope", "payloadOf", "relabel", "payloadIsNull", "batchOf", "firstPayload", "forward", "identity", "stamp", "merged", "fieldsLen", "setPayload"])("%s is extracted", async (name) => {
    expect(outcomeOf(await extracted(), "input.ts", name)).toEqual({ status: "extracted", codes: [] })
  })

  it.each(["FieldOptions", "CustomPolicy", "Envelope", "Batch", "Bag", "Stamped"])("%s is a type-only declaration", async (name) => {
    expect(outcomeOf(await extracted(), "input.ts", name)).toEqual({ status: "typeOnly", codes: [] })
  })

  it("an optional field typed `unknown` is the carrier under the field's optional flag; a required one the carrier itself", async () => {
    const result = await extracted()
    expect(record(result, "CustomPolicy").fields.map((f) => [f.name, f.type, f.optional])).toEqual([
      ["_tag", { k: "str" }, false],
      ["name", { k: "str" }, false],
      ["params", UNKNOWN_TYPE, true],
      ["fields", { k: "array", elem: { k: "str" }, readonly: true }, true],
    ])
    expect(record(result, "Envelope").fields.map((f) => [f.name, f.type, f.optional])).toEqual([
      ["id", { k: "num" }, false],
      ["payload", UNKNOWN_TYPE, false],
    ])
  })

  it("hasCustom's `params?: unknown` parameter is the carrier (an omitted argument is its `undefined`), its result the record", async () => {
    const f = fn(await extracted(), "hasCustom")
    expect(f.params.map((p) => [p.name, p.type])).toEqual([
      ["name", { k: "str" }],
      ["params", UNKNOWN_TYPE],
      ["options", expect.objectContaining({ k: "option" })],
    ])
    expect(f.result).toMatchObject({ k: "ref", decl: record(await extracted(), "CustomPolicy").id })
  })

  it("the bag parameter and field are the map of the carrier", async () => {
    const result = await extracted()
    // A `Record` bag is a string-keyed plain object: the `map` marked `plain` (T-P2-158).
    const bag = { k: "map", key: { k: "str" }, value: UNKNOWN_TYPE, plain: true }
    expect(fn(result, "stamp").params.map((p) => p.type)).toEqual([{ k: "str" }, bag])
    expect(record(result, "Stamped").fields.find((f) => f.name === "attributes")?.type).toEqual(bag)
  })
})

describe("a list literal that stores or copies `unknown` values is extracted since T-P6-218 (it was TSL-E101)", () => {
  it("listed is extracted", async () => {
    expect(outcomeOf(await extracted(), "refused.ts", "listed")).toEqual({ status: "extracted", codes: [] })
  })
})

describe("every other use of a passed-through `unknown` value stays refused (T-P0-46)", () => {
  it.each([
    ["paramsOf", "TSL-E101", 5, "a read of the optional `unknown` field `.params`"],
    ["Failure", "TSL-E101", 8, "`unknown` in field `cause` of a generic instance, a class, a built-in or a mapped type"],
    ["failureCode", "TSL-E101", 8, "`unknown` in field `cause`"],
    ["keyedA", "TSL-E101", 17, "`unknown` in field `a` of a generic instance, a class, a built-in or a mapped type"],
    ["unbox", "TSL-E101", 24, "`unknown` in field `value` of a generic instance, a class, a built-in or a mapped type"],
    ["setSize", "TSL-E101", 27, "the parameter `s` holds an `unknown` value inside a set type"],
    ["defaultEnvelope", "TSL-E101", 30, "the module constant `defaultEnvelope` holds an `unknown` value"],
    // A read of a `Record` bag is a modelled own-property read (T-P2-158; T-P2-143 refused it TSL-E214 at the read), so its
    // `unknown` value is judged by its use again: the object of an element read.
    ["attribute", "TSL-E101", 33, "the object of an element read"],
    ["sameEnvelope", "TSL-E303", 39, "identity comparison on non-primitive operand(s)"],
    ["payloadTruthy", "TSL-E101", 42, "a condition (truthiness)"],
    ["unboxEnvelope", "TSL-E101", 45, "`unknown` in field `value` of a generic instance, a class, a built-in or a mapped type"],
    ["Slot.constructor", "TSL-E101", 52, "the field `value` of an object literal (a stored `unknown` value)"],
    ["FailA", "TSL-E101", 62, "interface FailA is refused, field cause: A value typed `unknown` is used other than by an inspection: `unknown` in field `cause` of a generic instance, a class, a built-in or a mapped type"],
    ["failTag", "TSL-E101", 70, "member A, field cause: A value typed `unknown` is used other than by an inspection: `unknown` in field `cause` of a generic instance, a class, a built-in or a mapped type"],
    ["bothCode", "TSL-E101", 72, "`unknown` in field `cause` of a generic instance, a class, a built-in or a mapped type"],
    // `admittedShape`'s union case asks EVERY variant to be a passthrough record, not one of them.
    ["suTag", "TSL-E101", 85, "the parameter `x` holds an `unknown` value inside a ref type"],
    // A read through an optional chain is judged as the read of the value itself (T-P6-210): `paramsOf` and `attribute` above.
    ["optionalParams", "TSL-E101", 89, "a read of the optional `unknown` field `.params`"],
    ["optionalAttribute", "TSL-E101", 91, "an `unknown` value used as the object of an element read"],
    // An option is a passthrough shape only when its `some` is one: as a parameter, and as a `let` (the local's own check).
    ["optionalHasSet", "TSL-E101", 94, "the parameter `h` holds an `unknown` value inside a option type"],
    ["localHasSet", "TSL-E101", 97, "the local `h` holds an `unknown` value inside a option type"],
    // A spread update's base is admitted only when the literal stores a passthrough record.
    ["makeHasSet", "TSL-E101", 103, "the result holds an `unknown` value inside a ref type"],
    ["spreadHasSet", "TSL-E101", 105, "an `unknown` value used as a spread base"],
    // `admittedShape` asks every element of a tuple, every parameter and the result of a callback, the element of a list
    // and the value of a map to be a passthrough shape: the carrier beside a record holding a set refuses the whole.
    ["tupleHasSet", "TSL-E101", 109, "the parameter `_t` holds an `unknown` value inside a tuple type"],
    ["callbackParamHasSet", "TSL-E101", 111, "the parameter `_f` holds an `unknown` value inside a fn type"],
    ["callbackResultHasSet", "TSL-E101", 113, "the parameter `_f` holds an `unknown` value inside a fn type"],
    ["listHasSet", "TSL-E101", 115, "the parameter `xs` holds an `unknown` value inside a array type"],
    ["localListHasSet", "TSL-E101", 118, "the local `xs` holds an `unknown` value inside a array type"],
    ["mapHasSet", "TSL-E101", 122, "the parameter `_m` holds an `unknown` value inside a map type"],
    // A spread update's field is admitted only when the literal stores a passthrough record (here, under `typeof`).
    ["spreadFieldHasSet", "TSL-E101", 130, "an `unknown` value used as the field `payload` of an object literal (a stored `unknown` value)"],
    // A merged literal that is no passthrough record refuses its spread source holding `unknown` at the source itself.
    ["mergeSpreadHasSet", "TSL-E101", 134, "an `unknown` value used as a spread source"],
    // The `.length` of a list is admitted only when its element is a passthrough shape, also through a call result.
    ["listLen", "TSL-E101", 140, "an `unknown` value used as the object of the property read `.length`"],
  ] as const)("%s is refused %s at line %i", async (name, code, line, message) => {
    const result = await extracted()
    expect(outcomeOf(result, "refused.ts", name)).toEqual({ status: "refused", codes: [code] })
    expect(messageAt(result, "refused.ts", line)).toContain(message)
  })

  it("a tagged data class's field typed `unknown` refuses the class's type, in its own module and where it is imported (`mapObject`)", async () => {
    const result = await extracted()
    expect(outcomeOf(result, "data-class.ts", "Held")).toEqual({ status: "refused", codes: ["TSL-E101"] })
    expect(messageAt(result, "data-class.ts", 4)).toContain("class Held is refused, field value: A value typed `unknown` is used other than by an inspection: `unknown` in field `value` of a generic instance, a class")
    expect(outcomeOf(result, "data-class.ts", "heldN")).toEqual({ status: "refused", codes: ["TSL-E101"] })
    expect(outcomeOf(result, "data-class-use.ts", "importedHeldN")).toEqual({ status: "refused", codes: ["TSL-E101"] })
    expect(messageAt(result, "data-class-use.ts", 4)).toContain("`unknown` in field `value` of a generic instance, a class, a built-in or a mapped type")
  })

  it("a record class's field typed `unknown` refuses the class's type (the record class is no plain record)", async () => {
    expect(messageAt(await extracted(), "refused.ts", 49)).toContain("class Slot is refused, field value: A value typed `unknown` is used other than by an inspection: `unknown` in field `value` of a generic instance, a class")
  })
})
