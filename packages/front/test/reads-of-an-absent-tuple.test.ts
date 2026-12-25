import { describe, expect, it } from "vitest"
import type { SourceSpan, TsirExpr, TsirFunction, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { UNKNOWN_TYPE } from "@ts-lean/tsir"
import { extractProgram, type ExtractResult } from "../src/extract.ts"
import { unknownUseRefusal } from "../src/lower/unknown-uses.ts"

/** T-P6-216: the length of a tuple is its arity, so it is admitted whatever `unknown` values the members hold, and the reads of
 * a tuple that may be `undefined`, `null` or both are those of the tuple. The value of each read, against Node:
 * `packages/translate/test/reads-of-an-absent-tuple.test.ts`. */

const DIR = "packages/front/test/fixtures/reads-of-an-absent-tuple"
const REPO = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))

let cached: Promise<ExtractResult> | undefined
const extracted = (): Promise<ExtractResult> => (cached ??= extractProgram(`${DIR}/tsconfig.json`, { repoRoot: REPO }))

const outcomes = (result: ExtractResult, file: string): Record<string, string> =>
  Object.fromEntries(result.outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/${file}#`)).map((o) => [o.decl.split("#")[1]!, [o.status, ...o.codes].join(" ")]))

type Read = Extract<TsirExpr, { readonly k: "field" | "index" }>

/** Every element and field read in the function `name`, outermost first. */
function reads(result: ExtractResult, name: string): readonly Read[] {
  const f = result.program.modules.flatMap((m) => m.functions).find((g: TsirFunction) => g.name === name)!
  const found: Read[] = []
  JSON.stringify(f.body, (_, v: { readonly k?: unknown } | null) => {
    if (v !== null && typeof v === "object" && (v.k === "field" || v.k === "index")) found.push(v as Read)
    return v
  })
  return found
}

const receiverType = (read: Read): TsirType => (read.k === "field" ? read.obj : read.arr).type

describe("the reads of a tuple that holds `unknown` values (T-P6-216)", () => {
  it("every read of the fixture is admitted", async () => {
    expect(Object.entries(outcomes(await extracted(), "input.ts")).filter(([, status]) => status !== "extracted" && status !== "typeOnly")).toEqual([])
  })

  it.each(["length", "member"])("%s: each nil is admitted as no nil is, and the read keeps its receiver's nils", async (form) => {
    const result = await extracted()
    const [plain, ...chained] = ["Plain", "Undefined", "Null", "Both"].map((nil) => receiverType(reads(result, `${form}${nil}`)[0]!))
    expect(plain!.k).toBe("tuple")
    expect(chained).toEqual(["undef", "null", "both"].map((none) => ({ k: "option", some: plain, none })))
  })

  it("a member that is `unknown` is typed `unknown`, or at the kind a test leaves", async () => {
    const result = await extracted()
    const types = (name: string): readonly TsirType[] => reads(result, name).filter((r) => r.k === "index").map((r) => r.type)
    expect(types("memberBoth")).toEqual([UNKNOWN_TYPE])
    expect(types("memberKind")).toEqual([UNKNOWN_TYPE, { k: "str" }])
    expect(types("memberList")).toEqual([UNKNOWN_TYPE, { k: "array", elem: UNKNOWN_TYPE, readonly: false }])
  })

  it("only `length` is admitted, of a tuple whose members are passthrough shapes, spelled through an alias or not", () => {
    const span: SourceSpan = { file: "a.ts", start: 0, end: 1, line: 1, column: 1 }
    const tuple = (elem: TsirType): TsirType => ({ k: "tuple", elems: [{ k: "str" }, elem], readonly: true })
    const id = "t:a.ts#U"
    const decls = new Map([[id, { k: "alias", id, name: "U", target: tuple(UNKNOWN_TYPE), span } as unknown as TsirTypeDecl]])
    const judged = (type: TsirType, name: string): string | undefined => {
      const obj = { k: "var", ref: "l:t", type, span }
      return unknownUseRefusal([], { k: "field", obj, name, optionalChain: true, type: { k: "num" }, span } as unknown as TsirExpr, null, span, decls)?.reason
    }
    for (const type of [tuple(UNKNOWN_TYPE), { k: "ref", decl: id } as TsirType]) {
      for (const held of [type, { k: "option", some: type, none: "both" } as TsirType]) {
        expect(judged(held, "length")).toBeUndefined()
        expect(judged(held, "size")).toContain("the object of the property read `.size`")
      }
    }
    // A set of `unknown` values is no shape a value is passed in: the tuple that holds one is refused where it is read.
    expect(judged(tuple({ k: "set", elem: UNKNOWN_TYPE } as unknown as TsirType), "length")).toContain("the object of the property read `.length`")
  })

  it.each([
    ["lengthOfSet", 6, "the parameter `ts` holds an `unknown` value"],
    ["memberUsed", 7, "used as a condition (truthiness)"],
    ["memberText", 8, "used as the operand of an implicit ToString"],
  ])("%s stays refused at line %i", async (name, line, message) => {
    const result = await extracted()
    expect(outcomes(result, "refused.ts")[name]).toBe("refused TSL-E101")
    const located = result.program.diagnostics.filter((d) => d.span.file.endsWith("reads-of-an-absent-tuple/refused.ts") && d.span.line === line)
    expect(located.map((d) => `${d.code} ${d.message}`).join("\n")).toContain(message)
  })
})
