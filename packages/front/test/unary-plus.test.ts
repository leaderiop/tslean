import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"

/** T-P6-30: unary `+` (ECMA-262 §13.5.4, ToNumber of the operand's value) lowers to the ToNumber model shared with
 * `Number(x)` called as a function (T-P6-18): on a string, a boolean or a string enum it is the same `globalThis.Number`
 * `libCall` (one construct, one model: StringToNumber §7.1.4.1.1, never `parseFloat`), and on a number it is the operand
 * itself. Any other operand (a record, an array, a union of primitive members, an option, a bigint) stays `TSL-E214`,
 * located at the `+`, its detail naming the operand's kind. `@std/semver`'s `parse_range.ts` builds comparators with
 * `major: +leftGroup.major` (D-13 §5): the `comparator` row. */

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const DIR = "packages/front/test/fixtures/unary-plus"
const REL = `${DIR}/input.ts`
const decl = (name: string): string => `v:${REL}#${name}`

async function extracted(config = "tsconfig.json") {
  const result = await extractProgram(`${DIR}/${config}`, { repoRoot: repositoryRoot() })
  const mod = result.program.modules.find((m) => m.path === REL) as TsirModule
  return { ...result, mod }
}

const returned = (mod: TsirModule, name: string): TsirExpr => {
  const body = mod.functions.find((f) => f.name === name)!.body
  const first = body[0] as { k: string; value: TsirExpr }
  expect(first.k, name).toBe("return")
  return first.value
}

/** The expression without its source positions: `+s` and `Number(s)` differ only in where they are spelled. */
const unspanned = (value: unknown): unknown =>
  JSON.parse(JSON.stringify(value, (key, v: unknown) => (key === "span" ? undefined : v)))

const NUMBER = { k: "libCall", model: "lib:es/globalThis#Number", form: "globalThis.Number", receiver: null }

describe("unary `+` lowers to the ToNumber model of `Number(x)` (T-P6-30)", () => {
  it("`+s` and `Number(s)` lower to the same libCall on a string, and on a boolean", async () => {
    const { mod, outcomes } = await extracted()
    for (const name of ["plusString", "numberString", "plusFlag", "numberFlag", "plusLiteral", "plusLevel", "plusNumber", "plusLiteralNumber", "comparator"]) {
      expect(outcomes.find((o) => o.decl === decl(name))?.status, name).toBe("extracted")
    }
    expect(returned(mod, "plusString")).toMatchObject({ ...NUMBER, args: [{ k: "var", ref: "l:s", type: { k: "str" } }], type: { k: "num" } })
    expect(unspanned(returned(mod, "plusString"))).toEqual(unspanned(returned(mod, "numberString")))
    expect(unspanned(returned(mod, "plusFlag"))).toEqual(unspanned(returned(mod, "numberFlag")))
    expect(returned(mod, "plusFlag")).toMatchObject({ ...NUMBER, args: [{ k: "var", type: { k: "bool" } }] })
    // a string literal operand and a string enum are strings to the form, as for `Number(x)`
    expect(returned(mod, "plusLiteral")).toMatchObject({ ...NUMBER, args: [{ k: "lit", value: "  12  " }] })
    expect(returned(mod, "plusLevel")).toMatchObject({ ...NUMBER, args: [{ k: "var", type: { k: "ref", decl: `t:${REL}#Level` } }] })
  })

  it("the libCall is located at the whole `+e`", async () => {
    const { mod } = await extracted()
    const call = returned(mod, "plusString") as TsirExpr & { span: { line: number; column: number; start: number; end: number } }
    expect(call.span).toMatchObject({ line: 3, column: 50 })
    expect(call.span.end - call.span.start).toBe(2)
  })

  it("`+n` on a number is the operand itself (no conversion: ToNumber of a number is the number)", async () => {
    const { mod } = await extracted()
    expect(returned(mod, "plusNumber")).toMatchObject({ k: "var", ref: "l:n", type: { k: "num" } })
    expect(returned(mod, "plusLiteralNumber")).toMatchObject({ k: "lit", value: 7 })
  })

  it("the `@std/semver` comparator shape: each `+group` field is the Number libCall", async () => {
    const { mod } = await extracted()
    const value = returned(mod, "comparator") as unknown as { k: string; fields: { name: string; value: TsirExpr }[] }
    expect(value.k).toBe("object")
    for (const f of value.fields) expect(f.value, f.name).toMatchObject({ ...NUMBER, args: [{ k: "field", name: f.name }] })
  })

  it("any other operand is refused TSL-E214 at the `+`, naming its kind", async () => {
    const { program, outcomes } = await extracted()
    const refused: Record<string, { line: number; column: number; detail: string }> = {
      plusRecord: { line: 20, column: 50, detail: "unary `+` on a record: its ToPrimitive calls its `valueOf` / `toString`, which the model does not run" },
      plusArray: { line: 21, column: 52, detail: "unary `+` on an array: its ToPrimitive calls its `valueOf` / `toString`, which the model does not run" },
      plusUnion: { line: 22, column: 58, detail: "unary `+` on a union of primitive members: its conversion depends on the kind of value it holds; narrow it to one kind with `typeof` first" },
      plusOptional: { line: 23, column: 64, detail: "unary `+`: a `Number` argument that is not a number, a string or a boolean" },
    }
    const diagnostics = program.diagnostics.filter((d) => d.span.file === REL && d.code === "TSL-E214" && d.span.line <= 23)
    for (const [name, { line, column, detail }] of Object.entries(refused)) {
      expect(outcomes.find((o) => o.decl === decl(name)), name).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
      const found = diagnostics.filter((d) => d.span.line === line)
      expect(found.map((d) => [d.code, d.span.column]), name).toEqual([["TSL-E214", column]])
      expect(found[0]!.message, name).toBe(`This expression form is outside the verified subset: ${detail}`)
    }
    expect(diagnostics).toHaveLength(Object.keys(refused).length)
  })

  it("an operand whose type has no TSIR form keeps the type mapper's own refusal, reported once", async () => {
    const { program, outcomes } = await extracted()
    expect(outcomes.find((o) => o.decl === decl("plusParsed"))).toMatchObject({ status: "refused", codes: ["TSL-E100"] })
    // `+(s as unknown)`: `unknown` now maps (the carrier, T-P0-45); unary `+` is no inspection of it, refused at the operator.
    expect(outcomes.find((o) => o.decl === decl("plusUnknown"))).toMatchObject({ status: "refused", codes: ["TSL-E101"] })
    const found = program.diagnostics.filter((d) => d.span.file === REL && d.span.line >= 27 && d.span.line <= 28)
    expect(found.map((d) => [d.code, d.span.line, d.span.column])).toEqual([
      ["TSL-E100", 27, 51],
      ["TSL-E101", 28, 51],
    ])
  })

  it("an operand refused by its own lowering keeps that refusal, located at the operand, reported once (never TSL-E241)", async () => {
    const { program, outcomes } = await extracted()
    // `+~n`: the operand `~n` is refused TSL-E214, a bitwise operator; `+/a/.source`: the member read of the regular expression
    // (T-P6-07: the literal lowers, its value is read only by its call forms) is refused TSL-E214.
    // The `+` adds no refusal of its own and does not judge a refused operand's (absent) type.
    expect(outcomes.find((o) => o.decl === decl("plusBitNot"))).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
    expect(outcomes.find((o) => o.decl === decl("plusRegexSource"))).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
    const found = program.diagnostics.filter((d) => d.span.file === REL && d.span.line >= 30)
    expect(found.map((d) => [d.code, d.span.line, d.span.column, d.span.end - d.span.start, d.message])).toEqual([
      ["TSL-E214", 32, 51, 2, "This expression form is outside the verified subset: `~` works on the bits of a number, and the model has no bits: where arithmetic does the same, write that (`*`, `%`, `Math.trunc`)"],
      ["TSL-E214", 33, 47, 10, "This expression form is outside the verified subset: a member read (`.source`) of a regular expression: the modelled value is read only by its call forms (`test`, and `replace`/`split` taking it)"],
    ])
    expect(program.diagnostics.filter((d) => d.code === "TSL-E241")).toEqual([])
  })

  it("a bigint operand (TS2736; `+1n` throws a TypeError) is refused TSL-E214 by the lowering itself", async () => {
    const { program, outcomes } = await extracted("tsconfig.bigint.json")
    expect(outcomes.find((o) => o.decl === `v:${DIR}/bigint.ts#plusBig`)).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
    const found = program.diagnostics.filter((d) => d.span.file === `${DIR}/bigint.ts`)
    expect(found.map((d) => [d.code, d.span.line, d.span.column, d.message])).toEqual([
      ["TSL-E214", 4, 47, "This expression form is outside the verified subset: unary `+` on a bigint (ToNumber of a bigint throws a TypeError)"],
    ])
  })

  it("Node: `+s` and `Number(s)` agree on the grid (StringToNumber, not parseFloat), and `+b` throws on a bigint", async () => {
    const f = (await import(pathToFileURL(join(repositoryRoot(), REL)).href)) as Record<string, (x: unknown) => number>
    const grid = ["", " ", "  12  ", "\t\n 7 \r", "0x1F", "0b101", "0o17", "1e3", "-1e3", "Infinity", "-Infinity", "-0", "1_000", "1.5", ".5", "5.", "12abc", "abc", "+3", "9007199254740993", "0x", "1e", " 7 "]
    for (const s of grid) expect(Object.is(f.plusString!(s), f.numberString!(s)), JSON.stringify(s)).toBe(true)
    // the Pitfalls row: StringToNumber, not parseFloat
    expect(f.plusString!("  12  ")).toBe(12)
    expect(f.plusString!("")).toBe(0)
    expect(f.plusString!("1_000")).toBeNaN()
    expect(f.plusString!("0x1F")).toBe(31)
    expect(Object.is(f.plusString!("-0"), -0)).toBe(true)
    for (const b of [true, false]) expect(f.plusFlag!(b)).toBe(f.numberFlag!(b))
    const big = (await import(pathToFileURL(join(repositoryRoot(), `${DIR}/bigint.ts`)).href)) as Record<string, (x: unknown) => number>
    expect(() => big.plusBig!(1n)).toThrow(TypeError)
  })
})
