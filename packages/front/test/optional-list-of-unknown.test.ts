import { describe, expect, it } from "vitest"
import type { SourceSpan, TsirExpr, TsirFunction, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { UNKNOWN_TYPE } from "@ts-lean/tsir"
import { extractProgram, type ExtractResult } from "../src/extract.ts"
import { unknownUseRefusal } from "../src/lower/unknown-uses.ts"

/** T-P6-210: a read of a value that holds `unknown` values and may be `undefined`, `null` or both (`xs?.[i]`, `xs?.length`,
 * `t?.[1]`, `e?.f`) is judged as the same read of the value itself: admitted where that one is, refused where that one is. The
 * value of each read, against Node: `packages/translate/test/optional-list-of-unknown.test.ts`. */

const DIR = "packages/front/test/fixtures/optional-list-of-unknown"
const REPO = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))

let cached: Promise<ExtractResult> | undefined
const extracted = (): Promise<ExtractResult> => (cached ??= extractProgram(`${DIR}/tsconfig.json`, { repoRoot: REPO }))

const outcomes = (result: ExtractResult, file: string): Record<string, string> =>
  Object.fromEntries(result.outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/${file}#`)).map((o) => [o.decl.split("#")[1]!, [o.status, ...o.codes].join(" ")]))

function fn(result: ExtractResult, name: string): TsirFunction {
  const found = result.program.modules.flatMap((m) => m.functions).find((f) => f.name === name)
  if (found === undefined) throw new Error(`no function ${name}`)
  return found
}

type Read = Extract<TsirExpr, { readonly k: "field" | "index" }>

/** Every element and field read in `f`, outermost first. */
function reads(f: TsirFunction): readonly Read[] {
  const found: Read[] = []
  JSON.stringify(f.body, (_, v: { readonly k?: unknown } | null) => {
    if (v !== null && typeof v === "object" && (v.k === "field" || v.k === "index")) found.push(v as Read)
    return v
  })
  return found
}

const receiverType = (read: Read): TsirType => (read.k === "field" ? read.obj : read.arr).type
/** The first line of the diagnostic at `line` of `refused.ts`. */
const messageAt = (result: ExtractResult, line: number): string =>
  result.program.diagnostics.filter((d) => d.span.file.endsWith("optional-list-of-unknown/refused.ts") && d.span.line === line).map((d) => `${d.code} ${d.message}`).join("\n")

describe("a read of a value that holds `unknown` values and may be absent (T-P6-210)", () => {
  it.each(["element", "length", "member", "field", "id", "tag"])("%s: each nil is admitted as no nil is, and the read keeps its receiver's nils", async (form) => {
    const result = await extracted()
    const declared = outcomes(result, "input.ts")
    expect(["Plain", "Undefined", "Null", "Both"].map((nil) => declared[`${form}${nil}`])).toEqual(["extracted", "extracted", "extracted", "extracted"])
    const [plain, ...chained] = ["Plain", "Undefined", "Null", "Both"].map((nil) => receiverType(reads(fn(result, `${form}${nil}`))[0]!))
    expect(chained).toEqual(["undef", "null", "both"].map((none) => ({ k: "option", some: plain, none })))
  })

  it("an `unknown` field read through `?.` is typed at the kind a test leaves, a list of `unknown` values or `unknown` itself", async () => {
    const result = await extracted()
    const list = { k: "array", elem: UNKNOWN_TYPE, readonly: false }
    const payloads = (name: string): readonly TsirType[] => reads(fn(result, name)).filter((r) => r.k === "field" && r.name === "payload").map((r) => r.type)
    expect(payloads("kindRead")).toEqual([UNKNOWN_TYPE, { k: "str" }])
    expect(payloads("presentRead")).toEqual([UNKNOWN_TYPE, UNKNOWN_TYPE, UNKNOWN_TYPE])
    expect(payloads("listRead")).toEqual([UNKNOWN_TYPE, list])
    expect(payloads("mappedRead")).toEqual([UNKNOWN_TYPE, list])
    expect(payloads("absentRead")).toEqual([UNKNOWN_TYPE, { k: "undef" }])
    expect(Object.entries(outcomes(result, "input.ts")).filter(([, status]) => status !== "extracted")).toEqual([])
  })

  it("a receiver spelled through an alias, of the option or of its payload, is judged as what it names (the type mapper inlines such an alias today)", () => {
    const span: SourceSpan = { file: "a.ts", start: 0, end: 1, line: 1, column: 1 }
    const list: TsirType = { k: "array", elem: UNKNOWN_TYPE, readonly: true }
    const aliased = (name: string, target: TsirType): readonly [TsirType, TsirTypeDecl] => {
      const id = `t:a.ts#${name}`
      return [{ k: "ref", decl: id } as TsirType, { k: "alias", id, name, target, span } as unknown as TsirTypeDecl]
    }
    const [us, usDecl] = aliased("Us", list)
    const [maybe, maybeDecl] = aliased("Maybe", { k: "option", some: us, none: "both" })
    const decls = new Map([usDecl, maybeDecl].map((d) => [d.id as string, d]))
    const judged = (type: TsirType, read: (xs: TsirExpr) => object): string | undefined => {
      const xs = { k: "var", ref: "l:xs", type, span } as unknown as TsirExpr
      return unknownUseRefusal([], { ...read(xs), span } as unknown as TsirExpr, null, span, decls)?.reason
    }
    const element = (arr: TsirExpr): object => ({ k: "index", arr, index: { k: "lit", value: 0, type: { k: "num" }, span }, type: UNKNOWN_TYPE })
    const named = (name: string) => (obj: TsirExpr): object => ({ k: "field", obj, name, optionalChain: true, type: { k: "num" } })
    for (const type of [us, { k: "option", some: us, none: "undef" } as TsirType, maybe]) {
      expect(judged(type, element)).toBeUndefined()
      expect(judged(type, named("length"))).toBeUndefined()
      // Of a list, only the length is a field the model reads.
      expect(judged(type, named("size"))).toContain("the object of the property read `.size`")
    }
  })

  it.each([
    ["optionalField", 6, "TSL-E101", "a read of the optional `unknown` field `.extra`"],
    // A property of a string-keyed plain object of `unknown` values is refused with no nil, so with each.
    ["keyPlain", 7, "TSL-E101", "used as the object of an element read"],
    ["keyUndefined", 8, "TSL-E101", "used as the object of an element read"],
    ["keyNull", 9, "TSL-E101", "used as the object of an element read"],
    ["keyBoth", 10, "TSL-E101", "used as the object of an element read"],
    ["nameBoth", 11, "TSL-E101", "used as the object of the property read `.q`"],
    // The payload holds an `unknown` value in a set: no passthrough shape, whatever is read of it.
    ["setList", 12, "TSL-E101", "used as the object of the property read `.length`"],
    ["setElement", 13, "TSL-E101", "used as the object of an element read"],
    ["setField", 14, "TSL-E101", "used as the object of the property read `.items`"],
    // The value read is an `unknown` value, judged at its own use.
    ["elementUsed", 15, "TSL-E101", "used as a condition (truthiness)"],
    ["elementCompared", 16, "TSL-E303", "identity comparison on non-primitive operand(s)"],
    ["elementText", 17, "TSL-E101", "used as the operand of an implicit ToString"],
    ["fieldUsed", 18, "TSL-E101", "used as a condition (truthiness)"],
    ["orEmpty", 19, "TSL-E101", "used as an operand of `??`"],
    // The length of a tuple that holds an `unknown` value is refused with no nil, so with one.
    ["lengthOfPair", 20, "TSL-E101", "used as the object of the property read `.length`"],
    ["lengthOfPairBoth", 21, "TSL-E101", "used as the object of the property read `.length`"],
  ])("%s stays refused at line %i", async (name, line, code, message) => {
    const result = await extracted()
    expect(outcomes(result, "refused.ts")[name]).toBe(`refused ${code}`)
    expect(messageAt(result, line)).toContain(message)
  })
})
