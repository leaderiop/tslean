import { describe, expect, it } from "vitest"
import type { TsirType } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"

/** T-P6-323: a bigint literal, `new Map()` where a map is taken and `let x;` were refused as `any` (TSL-E100), and none is one. The values
 * are compared with Node in `packages/translate/test/false-any.test.ts`. */

const REPO = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const extract = (dir: string) => extractProgram(`${dir}/tsconfig.json`, { repoRoot: REPO })
const own = extract("packages/front/test/fixtures/false-any")
const num: TsirType = { k: "num" }

describe("what is refused as `any` and is none (T-P6-323)", () => {
  it("every function of the runtime fixture is extracted", async () => {
    const { outcomes } = await extract("packages/translate/test/fixtures/false-any")
    expect(outcomes.filter((o) => o.status === "refused").map((o) => o.decl)).toEqual([])
  })

  it("an `any` of the program or of the library stays refused", async () => {
    const { outcomes } = await own
    const codes = Object.fromEntries(outcomes.flatMap((o) => (o.status === "refused" ? [[o.decl.slice(o.decl.indexOf("#") + 1), o.codes] as const] : [])))
    const any = ["TSL-E100"]
    expect(codes).toEqual({ parsed: any, anyValues: any, anyArguments: any, noPlace: any, anyLet: any, anyWritten: any, deadWrite: any, builtList: ["TSL-E116"], unknownPlace: any, inferred: any, bigintKey: ["TSL-E113"], bigintKeyOrNone: ["TSL-E113"], anyLater: any, anyRead: any, pushed: ["TSL-E116"], pushedAtOnce: ["TSL-E116"], noEntries: ["TSL-E205"], noType: ["TSL-E213"], closureBefore: ["TSL-E302"], closureBeforeTest: ["TSL-E302"], closureInPlace: any })
  })

  it("each has the type of its place, and of its reads", async () => {
    const [module] = (await own).program.modules
    const fn = (name: string) => module!.functions.find((f) => f.name === name)!
    const big: TsirType = { k: "bigint" }
    expect(fn("literal")).toMatchObject({ params: [{ type: big }], result: big })
    expect(fn("literals").params[0]!.type).toEqual(big)
    const declared = (name: string) => JSON.parse(JSON.stringify(fn(name).body), (_, v) => (v?.k === "let" ? { let: v.type } : v)).flatMap((s: { let?: TsirType }) => (s.let === undefined ? [] : [s.let]))
    expect(declared("numbers")).toEqual([num])
    expect(declared("optional")).toEqual([{ k: "option", some: num, none: "undef" }])
    expect(declared("unread")).toEqual([num])
    expect(declared("inShorthand")[0]).toEqual({ k: "option", some: num, none: "undef" })
    expect(declared("readFirst")[0]).toEqual({ k: "option", some: num, none: "undef" })
    expect(declared("readFirstNull")[0]).toEqual({ k: "option", some: num, none: "both" })
    // Only an empty map without type arguments is at the type of its place: the checker types these, and the conditional around them.
    for (const name of ["entries", "typed"]) expect(JSON.stringify(fn(name).body), name).toMatch(/"k":"cond".*"none":"undef"/)
    for (const name of ["entries", "typed"]) expect(JSON.stringify(fn(name).body), name).not.toContain('"none":"both"')
    // A written type and the type of an initializer are the declaration's own.
    expect(declared("annotated")).toEqual([{ k: "option", some: num, none: "undef" }])
    expect(declared("initialized")).toEqual([{ k: "option", some: { k: "str" }, none: "undef" }])
    expect(fn("beside").params[0]!.type).toMatchObject({ k: "ref" })
    expect(declared("kinds")).toMatchObject([{ k: "ref", decl: "t:packages/front/test/fixtures/false-any/input.ts#StringOrNumber" }])
    expect(JSON.stringify(fn("awaited").body)).toContain('"type":{"k":"map","key":{"k":"str"},"value":{"k":"num"}}')
  })
})
