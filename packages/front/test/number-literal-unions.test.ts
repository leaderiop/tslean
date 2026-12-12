import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirStmt, TsirType } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"

/** T-P6-21: a union whose members are all number literal types (`1 | -1 | 0`, the inferred result of a comparator) maps
 * to the `number` model at every position (return, parameter, local, field, array element, option), instead of TSL-E103
 * "non-string literal union has no enum form in v0"; `switch`, `===` and arithmetic on it lower as on a `number`. A union
 * mixing number literals with string or boolean literals, a bigint literal union, and a union of numeric `enum` members
 * (collected or ambient) stay refused. The Lean side and the Node agreement are
 * `packages/translate/test/number-literal-unions.test.ts`. */

const DIR = "packages/front/test/fixtures/number-literal-unions"
const INPUT = `${DIR}/input.ts`
const ENUMS = `${DIR}/enums.ts`
const MIXED = `${DIR}/mixed.ts`

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

/** T-P2-121: extracted in the first test that reads it, not while the file is collected (`memoInTests`). */
const extracted = memoInTests(async () => {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: repositoryRoot() })
  const codes = new Map<string, readonly string[]>()
  for (const o of outcomes) {
    for (const file of [INPUT, ENUMS, MIXED]) {
      if (o.decl.startsWith(`v:${file}#`)) codes.set(o.decl.slice(`v:${file}#`.length), o.status === "extracted" ? [] : (JSON.stringify(o).match(/TSL-E\d{3}/g) ?? ["?"]))
    }
  }
  /** The TSL-E103 messages reported in a file. */
  const e103 = (file: string): string[] => program.diagnostics.filter((d) => d.code === "TSL-E103" && d.span.file === file).map((d) => d.message)
  return { codes, e103, input: program.modules.find((m) => m.path === INPUT) as TsirModule }
})

const NUM: TsirType = { k: "num" }
const fn = (mod: TsirModule, name: string) => {
  const f = mod.functions.find((g) => g.name === name)
  if (f === undefined) throw new Error(`no function ${name}`)
  return f
}

type Node = TsirExpr | TsirStmt

/** Every node of a function body that has a kind (expressions, statements, and the types they carry), depth first. */
function nodes(value: unknown, out: Node[] = []): Node[] {
  if (Array.isArray(value)) for (const v of value) nodes(v, out)
  else if (value !== null && typeof value === "object") {
    const o = value as Record<string, unknown>
    if (typeof o.k === "string") out.push(o as unknown as Node)
    for (const v of Object.values(o)) nodes(v, out)
  }
  return out
}

const NO_ENUM_FORM = "The union is not discriminated: non-string literal union has no enum form in v0"

describe("a union of number literal types maps to the number model (T-P6-21)", () => {
  it("an unannotated comparator returning 1/-1/0 extracts with a `number` result, and so do its callers", async () => {
    const { codes, input } = await extracted()
    for (const name of ["compareNumbers", "compareSegments", "descending", "isLess"]) expect(codes.get(name), name).toEqual([])
    expect(fn(input, "compareNumbers").result).toEqual(NUM)
    // The caller's inferred result is the same union (`r`, or the callee's result).
    expect(fn(input, "compareSegments").result).toEqual(NUM)
  })

  it("every position maps to `number`: parameter, field, array element, option, local", async () => {
    const { codes, input } = await extracted()
    for (const name of ["signName", "isOne", "rankOf", "total", "rankOrZero", "pick", "zeroes"]) expect(codes.get(name), name).toEqual([])
    expect(fn(input, "signName").params[0]?.type).toEqual(NUM)
    expect(fn(input, "isOne").params[0]?.type).toEqual(NUM)
    expect(fn(input, "total").params[0]?.type).toEqual({ k: "array", elem: NUM, readonly: true })
    expect(fn(input, "rankOrZero").params[0]?.type).toEqual({ k: "option", some: NUM, none: "undef" })
    const ranked = input.types.find((t) => t.name === "Ranked")
    expect(ranked?.k === "record" && ranked.fields.find((f) => f.name === "rank")?.type).toEqual(NUM)
    // The local `const v: 2 | 4`.
    const v = nodes(fn(input, "pick").body).find((n) => n.k === "let" && n.name === "v")
    expect(v?.k === "let" && v.type).toEqual(NUM)
    // `0 | -0` is one literal type on the checker (`0`): a literal, as before this task.
    expect(fn(input, "zeroes").params[0]?.type).toEqual({ k: "lit", value: 0 })
  })

  it("`switch`, `===`, `!==` and unary minus on such a value lower as on a `number` (no enum, no tag test)", async () => {
    const { input } = await extracted()
    const body = (name: string) => nodes(fn(input, name).body)
    // `switch (x) { case 0: … case -1: … }`: the scrutinee is a number and the cases are number literals.
    const sw = body("signName").find((n) => n.k === "switch")
    expect(sw?.k === "switch" && sw.scrutinee.type).toEqual(NUM)
    expect(sw?.k === "switch" && sw.cases.map((c) => c.match.values)).toEqual([[0], [-1]])
    // `compareNumbers(a, b) === -1`, `r !== 0`, `x === 1`: the number comparison (`num` `eq`/`ne`, JsNum strict
    // equality), never the `eq` of an enum or a sum; its first operand is the union value, typed `number`.
    for (const [fn_, op] of [["isLess", "eq"], ["compareSegments", "ne"], ["isOne", "eq"]] as const) {
      const cmp = body(fn_).flatMap((n) => (n.k === "num" && "op" in n && n.op === op ? [n] : []))
      expect(cmp.length, fn_).toBeGreaterThan(0)
      for (const e of cmp) expect(e.args[0]?.type, fn_).toEqual(NUM)
      expect(body(fn_).some((n) => n.k === "eq"), fn_).toBe(false)
    }
    // `-compareNumbers(a, b)` is a number negation.
    expect(body("descending").some((n) => n.k === "num" && "op" in n && n.op === "neg")).toBe(true)
    expect(body("signName").some((n) => n.k === "typeTest")).toBe(false)
  })

  it("an all-number-literal union is one number model, and number literals mixed with another kind stay TSL-E103 with the existing detail", async () => {
    const { codes, e103 } = await extracted()
    expect(codes.get("mixedString")).toEqual(["TSL-E103"])
    expect(codes.get("mixedBoolean")).toEqual(["TSL-E103"])
    expect(codes.get("bigLiterals")).toEqual(["TSL-E103"])
    // `"a" | 1 | 2` and `true | 1 | 2` keep the existing detail; `1n | 2n` names its members.
    expect([...e103(INPUT)].sort()).toEqual(["The union is not discriminated: 1n | 2n", NO_ENUM_FORM, NO_ENUM_FORM])
  })

  it("a union of numeric enum members follows the enum's rules, collected (TSL-E114) or ambient (TSL-E103)", async () => {
    const { codes, e103 } = await extracted()
    expect(codes.get("lowOrHigh")).toEqual(["TSL-E114"])
    // An ambient enum is never collected, so the refused-enum check does not know it: only the enum test keeps it out.
    expect(codes.get("remoteAOrB")).toEqual(["TSL-E103"])
    // A number literal next to an ambient enum member: not every member is a plain number literal.
    expect(codes.get("remoteAOrThree")).toEqual(["TSL-E103"])
    expect(e103(ENUMS)).toEqual([NO_ENUM_FORM, NO_ENUM_FORM])
  })

  it("number literals mixed with an object member stay TSL-E117, and with a unique symbol TSL-E103 (every member, not some)", async () => {
    const { codes, e103 } = await extracted()
    // Were these the number model, `typeof x === "number" ? x : x.a` would translate to `if true then x else x.a`.
    expect(codes.get("mixObj")).toEqual(["TSL-E117"])
    expect(codes.get("mixOneObj")).toEqual(["TSL-E117"])
    expect(codes.get("mixSym")).toEqual(["TSL-E103"])
    expect(e103(MIXED).length).toBe(1)
  })
})
