import { describe, expect, it } from "vitest"
import { SCHEMA_VERSION, TSIR_0_13, decodeTsirProgram, encodeTsirProgram, toCanonicalJson, versionAtLeast } from "@ts-lean/tsir"
import type { TsirExpr, TsirModule, TsirType } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"

/** T-P6-20: `<`, `<=`, `>`, `>=` whose operands are not both numbers lower to the `rel` node (`tsir/0.13`) where the front
 * refused TSL-E212: two strings (a `string`, a string literal, a union of string literals), and operands of which one is
 * a union of string and number members (T-P6-08) and the other a string or such a union (the checker rejects
 * `string | number < number`, TS2365). Two numbers keep the `num` comparison. Every other operand (a boolean, a union with
 * a `bigint` or `boolean` member, an optional value, an object) keeps TSL-E212, now with the operand's reason. The Lean
 * meaning and the Node agreement are `packages/translate/test/string-relational-comparison.test.ts`. */

const DIR = "packages/front/test/fixtures/string-relational-comparison"
const INPUT = `${DIR}/input.ts`

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

/** T-P2-121: extracted in the first test that reads it, not while the file is collected (`memoInTests`). */
const extracted = memoInTests(async () => {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: repositoryRoot() })
  const codes = new Map<string, readonly string[]>()
  const spans = new Map<string, { readonly start: number; readonly end: number }>()
  for (const o of outcomes) {
    if (!o.decl.startsWith(`v:${INPUT}#`)) continue
    const name = o.decl.slice(`v:${INPUT}#`.length)
    codes.set(name, o.status === "extracted" ? [] : (JSON.stringify(o).match(/TSL-E\d{3}/g) ?? ["?"]))
    if (o.span !== undefined) spans.set(name, o.span)
  }
  return { program, codes, spans, input: program.modules.find((m) => m.path === INPUT) as TsirModule }
})

/** Every expression node of a value, depth first. */
function nodes(value: unknown, out: TsirExpr[] = []): TsirExpr[] {
  if (Array.isArray(value)) for (const v of value) nodes(v, out)
  else if (value !== null && typeof value === "object") {
    const o = value as Record<string, unknown>
    if (typeof o.k === "string" && "type" in o && "span" in o) out.push(o as unknown as TsirExpr)
    for (const v of Object.values(o)) nodes(v, out)
  }
  return out
}

/** The comparisons of a function body (`rel` nodes and `num` comparisons), in source order. */
function comparisons(mod: TsirModule, fn: string): TsirExpr[] {
  const body = mod.functions.find((f) => f.name === fn)?.body
  if (body === undefined) throw new Error(`no function ${fn}`)
  return nodes(body).filter((e) => e.k === "rel" || (e.k === "num" && ["lt", "le", "gt", "ge"].includes(e.op)))
}

const STR: TsirType = { k: "str" }
const SN: TsirType = { k: "ref", decl: `t:${INPUT}#StringOrNumber` } as TsirType
// The type mapper names a union of string literals by its sorted members (an `enum` declaration).
const LEVEL: TsirType = { k: "ref", decl: `t:${INPUT}#EnumHighLowMid` } as TsirType

/** A `rel` node's shape without spans. */
const relShape = (e: TsirExpr): unknown => (e.k === "rel" ? { k: e.k, op: e.op, l: e.l.type, r: e.r.type, type: e.type } : { k: e.k })

describe("relational comparison on strings and string | number operands lowers to `rel` (T-P6-20)", () => {
  it("the comparisons extract; every operand of no modelled kind keeps TSL-E212", async () => {
    const { codes } = await extracted()
    for (const fn of ["compareStrings", "lessThan", "lt", "le", "gt", "ge", "beforeM", "levelBelow", "compareSegments", "mixedLt", "mixedLe", "mixedGt", "mixedGe", "stringAboveUnion", "between", "maxString", "numLess"]) {
      expect(codes.get(fn), fn).toEqual([])
    }
    for (const fn of ["boolLess", "bigintUnionLess", "optionalLess", "boolUnionLess", "stringLessBoolUnion", "objectLess"]) expect(codes.get(fn), fn).toEqual(["TSL-E212"])
  })

  it("two strings: one `rel` per operator, the operator kept and the operands in source order", async () => {
    const { input } = await extracted()
    const bool = { k: "bool" }
    expect(comparisons(input, "lt").map(relShape)).toEqual([{ k: "rel", op: "lt", l: STR, r: STR, type: bool }])
    expect(comparisons(input, "le").map(relShape)).toEqual([{ k: "rel", op: "le", l: STR, r: STR, type: bool }])
    expect(comparisons(input, "gt").map(relShape)).toEqual([{ k: "rel", op: "gt", l: STR, r: STR, type: bool }])
    expect(comparisons(input, "ge").map(relShape)).toEqual([{ k: "rel", op: "ge", l: STR, r: STR, type: bool }])
    expect(comparisons(input, "compareStrings").map((e) => (e.k === "rel" ? e.op : e.k))).toEqual(["gt", "lt"])
    const [first] = comparisons(input, "lt")
    expect(first?.k === "rel" && first.l.k === "var" && first.l.ref).toBe("l:a")
    expect(first?.k === "rel" && first.r.k === "var" && first.r.ref).toBe("l:b")
  })

  it("a string literal operand and a union of string literals are strings", async () => {
    const { input } = await extracted()
    const [literal] = comparisons(input, "beforeM")
    expect(literal?.k).toBe("rel")
    expect(literal?.k === "rel" && literal.r).toMatchObject({ k: "lit", value: "m" })
    expect(comparisons(input, "levelBelow").map(relShape)).toEqual([{ k: "rel", op: "lt", l: LEVEL, r: LEVEL, type: { k: "bool" } }])
  })

  it("a `string | number` operand: `rel` over the union, against a union or a string", async () => {
    const { input } = await extracted()
    expect(comparisons(input, "compareSegments").map(relShape)).toEqual([
      { k: "rel", op: "gt", l: SN, r: SN, type: { k: "bool" } },
      { k: "rel", op: "lt", l: SN, r: SN, type: { k: "bool" } },
    ])
    for (const [fn, op] of [["mixedLt", "lt"], ["mixedLe", "le"], ["mixedGt", "gt"], ["mixedGe", "ge"]] as const) {
      expect(comparisons(input, fn).map(relShape), fn).toEqual([{ k: "rel", op, l: SN, r: SN, type: { k: "bool" } }])
    }
    expect(comparisons(input, "stringAboveUnion").map(relShape)).toEqual([{ k: "rel", op: "gt", l: STR, r: SN, type: { k: "bool" } }])
  })

  it("comparisons inside `&&` and a conditional test lower in place", async () => {
    const { input } = await extracted()
    expect(comparisons(input, "between").map((e) => (e.k === "rel" ? e.op : e.k))).toEqual(["le", "lt"])
    expect(comparisons(input, "maxString").map((e) => (e.k === "rel" ? e.op : e.k))).toEqual(["ge"])
  })

  it("two numbers keep the `num` comparison, never `rel`", async () => {
    const { input } = await extracted()
    expect(comparisons(input, "numLess").map((e) => ({ k: e.k, op: (e as { op?: string }).op }))).toEqual([{ k: "num", op: "lt" }])
  })

  it("an `unknown` value cast into either operand stays refused at the cast (TSL-E101)", async () => {
    // The cast is the unknown use; it is refused before the comparison's operand positions matter. The positions of `rel`
    // in the unknown-use walk are equivalent on reachable input: an operand that `rel` admits never holds `unknown`.
    const { codes } = await extracted()
    expect(codes.get("castLess")).toEqual(["TSL-E101"])
    expect(codes.get("castGreater")).toEqual(["TSL-E101"])
  })

  it("each refusal names the operand the model does not compare", async () => {
    const { program, spans } = await extracted()
    /** The TSL-E212 message located inside the declaration of `fn`. */
    const message = (fn: string): string | undefined => {
      const span = spans.get(fn)
      return program.diagnostics.find((d) => d.code === "TSL-E212" && d.span.file === INPUT && span !== undefined && d.span.start >= span.start && d.span.end <= span.end)?.message
    }
    expect(message("boolLess")).toMatch(/relational comparison on non-numeric operands: a `boolean` operand/)
    expect(message("bigintUnionLess")).toMatch(/a union with a `bigint` member \(only string and number members are compared\)/)
    expect(message("optionalLess")).toMatch(/an optional operand \(`undefined` or `null` is not compared\)/)
    expect(message("boolUnionLess")).toMatch(/a union with a `boolean` member/)
    // The right operand is judged too: a string on the left does not admit it.
    expect(message("stringLessBoolUnion")).toMatch(/relational comparison on non-numeric operands: a union with a `boolean` member/)
    expect(message("objectLess")).toMatch(/a value of the record `Box`/)
  })

  it("the extracted program is a document of the current spelling, which carries `rel` (tsir/0.13 or later), and decodes and re-encodes byte for byte", async () => {
    const { program } = await extracted()
    // The current spelling is tsir/0.14 since T-P2-158; `rel` belongs to every spelling from tsir/0.13 on.
    expect(program.schemaVersion).toBe(SCHEMA_VERSION)
    expect(versionAtLeast(program.schemaVersion, TSIR_0_13)).toBe(true)
    const json = JSON.parse(toCanonicalJson(encodeTsirProgram(program))) as unknown
    expect(toCanonicalJson(encodeTsirProgram(decodeTsirProgram(json)))).toBe(toCanonicalJson(json))
  })
})
