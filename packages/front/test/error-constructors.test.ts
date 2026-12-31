import { beforeEach, describe, expect, it } from "vitest"
import { ERROR_VALUE_TYPE, builtinRef, builtinRow, selectForm } from "@ts-lean/tsir/builtins"
import type { TsirType } from "@ts-lean/tsir"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

/** T-P6-17: `new Error(m)` and the six NativeErrors (ECMA-262 §20.5.1.1, §20.5.6.1), called with `new` and no argument
 * or one string message, are the catalogue form `Error.new`; their value is the ONE modelled error type, so a function
 * that throws a `TypeError` on one path and an `Error` on another has a single thrown type (no `TSL-E240`). A non-string
 * message, an `options` argument, `Error(…)` without `new`, the other error classes, a member read of the value,
 * `instanceof` and `===` stay refused, located. */
const TSCONFIG = "packages/front/test/fixtures/error-constructors/tsconfig.json"
const FILE = "packages/front/test/fixtures/error-constructors/input.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

describe("the error constructors (T-P6-17)", () => {
  // T-P2-121: extracted in the test (`extractCached`, a `memoInTests` memo, from a `beforeEach`), not while the file is collected.
  let program!: Extraction["program"]
  let outcomes!: Extraction["outcomes"]
  let module!: Extraction["program"]["modules"][number]
  beforeEach(async () => {
    ;({ program, outcomes } = await extractCached(TSCONFIG, repositoryRoot()))
    module = program.modules.find((m) => m.path === FILE)!
  })
  const outcome = (name: string) => outcomes.find((o) => o.decl === `v:${FILE}#${name}`)
  const fn = (name: string) => module.functions.find((f) => f.name === name)
  const diagnostic = (name: string) => {
    const span = outcome(name)?.span
    return program.diagnostics.find((d) => d.span.file === FILE && span !== undefined && d.span.start >= span.start && d.span.end <= span.end)
  }
  const libCalls = (name: string): { readonly model: unknown; readonly form: unknown; readonly type: unknown }[] => {
    const found: { model: unknown; form: unknown; type: unknown }[] = []
    const walk = (value: unknown): void => {
      if (value === null || typeof value !== "object") return
      if (Array.isArray(value)) return value.forEach(walk)
      const node = value as Record<string, unknown>
      if (node["k"] === "libCall") found.push({ model: node["model"], form: node["form"], type: node["type"] })
      for (const key of Object.keys(node)) walk(node[key])
    }
    walk(fn(name)?.body)
    return found
  }

  it("the validateAndParse and assertValidOperator shapes extract: a TypeError and an Error are one thrown type", () => {
    for (const name of ["validateShape", "assertShape"]) {
      expect(outcome(name), name).toMatchObject({ status: "extracted" })
      expect(fn(name)?.throws, name).toEqual(ERROR_VALUE_TYPE)
      expect(libCalls(name).map((c) => c.model), name).toEqual(["lib:es/TypeError#constructor", "lib:es/Error#constructor"])
      for (const call of libCalls(name)) expect(call).toMatchObject({ form: "Error.new", type: ERROR_VALUE_TYPE })
    }
    // The only TSL-E240 refusals of the fixture are its two mixed throwers (an error beside a string, beside an external).
    const e240 = program.diagnostics.filter((d) => d.code === "TSL-E240" && d.span.file === FILE).map((d) => d.message.replace(/^.*?: (\w+) throws.*$/, "$1"))
    expect(e240.sort()).toEqual(["errorAndExternal", "stringAndError"])
  })

  it("every NativeError constructor, with or without a message, builds the one error type", () => {
    expect(outcome("family")).toMatchObject({ status: "extracted" })
    expect(fn("family")?.throws).toEqual(ERROR_VALUE_TYPE)
    expect(libCalls("family").map((c) => c.model)).toEqual(
      ["Error", "EvalError", "RangeError", "ReferenceError", "SyntaxError", "TypeError", "URIError"].map((owner) => `lib:es/${owner}#constructor`),
    )
    expect(new Set(libCalls("family").map((c) => JSON.stringify(c.type)))).toEqual(new Set([JSON.stringify(ERROR_VALUE_TYPE)]))
  })

  it("a caller of throwers of different constructors, and a message computed by String(n), extract with the error type", () => {
    for (const name of ["plain", "caller", "computedMessage"]) {
      expect(outcome(name), name).toMatchObject({ status: "extracted" })
      expect(fn(name)?.throws, name).toEqual(ERROR_VALUE_TYPE)
    }
  })

  const refused: readonly (readonly [string, string, string])[] = [
    ["withOptions", "TSL-E205", "new Error: an `options` argument (`cause`) is not modelled"],
    ["maybeMessage", "TSL-E205", "new Error: a message that is not a string"],
    ["withoutNew", "TSL-E213", "callee Error names an ambient declaration"],
    ["aggregate", "TSL-E205", "new AggregateError: no facade row models this call"],
    ["readMessage", "TSL-E214", "a member read (`.message`) of an error value"],
    ["readName", "TSL-E214", "a member read (`.name`) of an error value"],
    ["isTypeError", "TSL-E213", "identifier TypeError names an ambient declaration"],
    ["sameError", "TSL-E303", "opaque and opaque"],
    ["stringAndError", "TSL-E240", 'stringAndError throws 2 distinct types (the literal "negative"; an error built by `new Error(...)` or a NativeError)'],
    ["errorAndExternal", "TSL-E240", "errorAndExternal throws 2 distinct types (an error built by `new Error(...)` or a NativeError; an unknown value (a call that the model does not hold may throw anything))"],
  ]
  for (const [name, code, detail] of refused) {
    it(`${name} stays refused ${code}, located: ${detail}`, () => {
      expect(outcome(name)).toMatchObject({ status: "refused", codes: [code] })
      expect(fn(name)).toBeUndefined()
      const found = diagnostic(name)
      expect(found?.code).toBe(code)
      expect(found?.message).toContain(detail)
    })
  }

  it("the form judges the call: no argument or one string, the error type as result, no receiver", () => {
    const row = builtinRow(builtinRef("lib:es/RangeErrorConstructor#constructor")!)
    const types = { resolve: (t: TsirType) => t }
    const call = (args: readonly TsirType[], result: TsirType = ERROR_VALUE_TYPE, receiver: TsirType | null = null) => selectForm(row, { receiver, args, result }, types)
    expect(call([])).toMatchObject({ k: "form", form: { id: "Error.new" } })
    expect(call([{ k: "str" }])).toMatchObject({ k: "form" })
    expect(call([{ k: "lit", value: "m" }])).toMatchObject({ k: "form" })
    expect(call([{ k: "num" }])).toMatchObject({ k: "unmodelled", reason: expect.stringContaining("not a string") })
    expect(call([{ k: "option", some: { k: "str" }, none: "undef" }])).toMatchObject({ k: "unmodelled", reason: expect.stringContaining("not a string") })
    expect(call([{ k: "str" }, { k: "str" }])).toMatchObject({ k: "unmodelled", reason: expect.stringContaining("`options`") })
    expect(call([{ k: "str" }, { k: "str" }, { k: "str" }])).toMatchObject({ k: "unmodelled", reason: expect.stringContaining("expects 0-2") })
    expect(call([{ k: "str" }], { k: "str" })).toMatchObject({ k: "unmodelled", reason: expect.stringContaining("not the modelled error record") })
    expect(call([], ERROR_VALUE_TYPE, { k: "str" })).toMatchObject({ k: "unmodelled", reason: expect.stringContaining("receiver") })
    // The other error classes have no form.
    expect(builtinRow(builtinRef("lib:es/AggregateErrorConstructor#constructor")!).forms).toEqual([])
  })
})
