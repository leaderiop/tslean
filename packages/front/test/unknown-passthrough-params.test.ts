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
 * spells (a mapped type's), a generic instance holding `unknown`, a set, a module constant, a read of the bag, an array
 * literal of bare `unknown` values, identity and truthiness. Tested at `extractProgram`. */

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
  it.each(["fieldsKey", "hasCustom", "envelope", "payloadOf", "relabel", "payloadIsNull", "batchOf", "firstPayload", "forward", "identity", "stamp", "merged"])("%s is extracted", async (name) => {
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
    const bag = { k: "map", key: { k: "str" }, value: UNKNOWN_TYPE }
    expect(fn(result, "stamp").params.map((p) => p.type)).toEqual([{ k: "str" }, bag])
    expect(record(result, "Stamped").fields.find((f) => f.name === "attributes")?.type).toEqual(bag)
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
    ["attribute", "TSL-E101", 33, "the object of an element read"],
    ["listed", "TSL-E101", 36, "an element of an array literal (a stored `unknown` value)"],
    ["sameEnvelope", "TSL-E303", 39, "identity comparison on non-primitive operand(s)"],
    ["payloadTruthy", "TSL-E101", 42, "a condition (truthiness)"],
    ["unboxEnvelope", "TSL-E101", 45, "`unknown` in field `value` of a generic instance, a class, a built-in or a mapped type"],
    ["Slot.constructor", "TSL-E101", 52, "the field `value` of an object literal (a stored `unknown` value)"],
    ["FailA", "TSL-E101", 62, "interface FailA is refused, field cause: A value typed `unknown` is used other than by an inspection: `unknown` in field `cause` of a generic instance, a class, a built-in or a mapped type"],
    ["failTag", "TSL-E101", 70, "member A, field cause: A value typed `unknown` is used other than by an inspection: `unknown` in field `cause` of a generic instance, a class, a built-in or a mapped type"],
    ["bothCode", "TSL-E101", 72, "`unknown` in field `cause` of a generic instance, a class, a built-in or a mapped type"],
  ] as const)("%s is refused %s at line %i", async (name, code, line, message) => {
    const result = await extracted()
    expect(outcomeOf(result, "refused.ts", name)).toEqual({ status: "refused", codes: [code] })
    expect(messageAt(result, "refused.ts", line)).toContain(message)
  })

  it("a record class's field typed `unknown` refuses the class's type (the record class is no plain record)", async () => {
    expect(messageAt(await extracted(), "refused.ts", 49)).toContain("class Slot is refused, field value: A value typed `unknown` is used other than by an inspection: `unknown` in field `value` of a generic instance, a class")
  })
})
