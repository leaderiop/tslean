import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule } from "@ts-lean/tsir"
import { builtinRef, builtinRow, conversionKind, selectForm } from "@ts-lean/tsir/builtins"
import type { TypeResolver } from "@ts-lean/tsir/builtins"
import { extractProgram } from "../src/extract.ts"

/** T-P6-18: a call of an ES global function (`parseInt`, `parseFloat`, `isNaN`, `isFinite`) or of a primitive conversion
 * called without `new` (`String(x)`, `Number(x)`, `Boolean(x)`) resolves to its row of the `globalThis` catalogue area by
 * the callee's symbol (ADR-EL-005) and lowers to a `libCall` with its form, instead of `TSL-E213` "names an ambient
 * declaration". `String(o)` / `Number(o)` of an object run its own `toString` / `valueOf` and stay refused, located at
 * the argument (`TSL-E219`, T-P0-41); a global call no form accepts is `TSL-E214`; a local `parseInt` is an ordinary
 * function; a global binding without a form (`encodeURIComponent`) keeps `TSL-E213`. */

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const DIR = "packages/front/test/fixtures/es-global-functions"
const REL = `${DIR}/input.ts`
const decl = (name: string): string => `v:${REL}#${name}`

async function extracted() {
  const result = await extractProgram(`${DIR}/tsconfig.json`, { repoRoot: repositoryRoot() })
  const mod = result.program.modules.find((m) => m.path === REL) as TsirModule
  return { ...result, mod }
}

function callsOf(mod: TsirModule, name: string): unknown[] {
  const found: unknown[] = []
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) return void node.forEach(walk)
    if (typeof node !== "object" || node === null) return
    const n = node as TsirExpr
    if (n.k === "libCall") found.push(["libCall", n.model, n.form])
    if (n.k === "extCall") found.push(["extCall", n.ext])
    if (n.k === "call") found.push(["call", n.callee])
    Object.values(node).forEach(walk)
  }
  walk(mod.functions.find((f) => f.name === name)!.body)
  return found
}

const lib = (member: string): unknown[] => ["libCall", `lib:es/globalThis#${member}`, `globalThis.${member}`]

describe("ES global functions get catalogue rows (T-P6-18)", () => {
  it("each of the seven rows carries its one form, and the other global bindings none", () => {
    for (const member of ["parseInt", "parseFloat", "isNaN", "isFinite", "String", "Number", "Boolean"]) {
      const row = builtinRow(builtinRef(`lib:es/globalThis#${member}`)!)
      expect(row.forms.map((f) => f.id), member).toEqual([`globalThis.${member}`])
      expect(row.facts.throws, member).toEqual({ k: "never" })
      expect(row.facts.retainsArgs, member).toBe(false)
      expect(row.facts.result, member).toEqual({ k: "value" })
    }
    for (const member of ["eval", "encodeURIComponent", "escape", "Date", "Array", "Symbol"]) {
      const row = builtinRow(builtinRef(`lib:es/globalThis#${member}`)!)
      expect(row.forms, member).toEqual([])
      expect(row.spec, member).toMatch(/^ECMA-262 /)
    }
  })

  it("a form accepts exactly the primitive argument kinds its global reads", () => {
    const types: TypeResolver = { resolve: (t) => t }
    const judge = (member: string, args: unknown[]) => selectForm(builtinRow(builtinRef(`lib:es/globalThis#${member}`)!), { receiver: null, args: args as never, result: { k: "num" } }, types).k
    const STR = { k: "str" }
    const NUM = { k: "num" }
    const BOOL = { k: "bool" }
    expect(judge("parseInt", [STR])).toBe("form")
    expect(judge("parseInt", [{ k: "lit", value: "12" }, NUM])).toBe("form")
    expect(judge("parseInt", [NUM])).toBe("unmodelled")
    expect(judge("parseInt", [STR, STR])).toBe("unmodelled")
    expect(judge("parseInt", [STR, { k: "option", some: NUM, none: "undefined" }])).toBe("unmodelled")
    expect(judge("parseFloat", [STR])).toBe("form")
    expect(judge("parseFloat", [NUM])).toBe("unmodelled")
    for (const member of ["isNaN", "isFinite"]) {
      expect(judge(member, [NUM]), member).toBe("form")
      expect(judge(member, [{ k: "lit", value: 3 }]), member).toBe("form")
      expect(judge(member, [STR]), member).toBe("unmodelled")
    }
    for (const member of ["String", "Number", "Boolean"]) {
      for (const arg of [NUM, STR, BOOL, { k: "lit", value: true }, { k: "lit", value: "a" }]) expect(judge(member, [arg]), `${member} ${JSON.stringify(arg)}`).toBe("form")
      for (const arg of [{ k: "option", some: NUM, none: "undefined" }, { k: "array", elem: NUM }, { k: "undef" }]) expect(judge(member, [arg]), `${member} ${JSON.stringify(arg)}`).toBe("unmodelled")
      expect(judge(member, []), member).toBe("unmodelled")
    }
    expect(conversionKind({ k: "lit", value: 1 }, types)).toBe("num")
    expect(conversionKind({ k: "lit", value: false }, types)).toBe("bool")
    expect(conversionKind({ k: "null" }, types)).toBeUndefined()
  })

  it("extracts every call on a primitive argument as a libCall with its form", async () => {
    const { mod, outcomes } = await extracted()
    const status = (name: string) => outcomes.find((o) => o.decl === decl(name))?.status
    const formed: Record<string, unknown[][]> = {
      parseDecimal: [lib("parseInt")],
      parseRadix: [lib("parseInt")],
      parseFloating: [lib("parseFloat")],
      isNotANumber: [lib("isNaN")],
      isFiniteNumber: [lib("isFinite")],
      showNumber: [lib("String")],
      showString: [lib("String")],
      showFlag: [lib("String")],
      showMode: [lib("String")],
      readNumber: [lib("Number")],
      readFlag: [lib("Number")],
      sameNumber: [lib("Number")],
      truthyNumber: [lib("Boolean")],
      truthyString: [lib("Boolean")],
      truthyFlag: [lib("Boolean")],
      tryParse: [lib("parseInt"), lib("isNaN")],
    }
    for (const [name, calls] of Object.entries(formed)) {
      expect(status(name), name).toBe("extracted")
      expect(callsOf(mod, name), name).toEqual(calls)
    }
    // A local binding named `parseInt` is an ordinary local function, never the global's row.
    expect(status("shadowed")).toBe("extracted")
    expect(JSON.stringify(callsOf(mod, "shadowed"))).not.toContain("globalThis")
  })

  it("an object argument of String / Number stays refused at the argument; an unformed global call is located", async () => {
    const { program, outcomes } = await extracted()
    const refusal = (name: string) => outcomes.find((o) => o.decl === decl(name))
    expect(refusal("showBox")?.status).toBe("refused")
    expect((refusal("showBox") as { codes?: readonly string[] }).codes).toEqual(["TSL-E219"])
    expect((refusal("readBox") as { codes?: readonly string[] }).codes).toEqual(["TSL-E219"])
    expect((refusal("showOptional") as { codes?: readonly string[] }).codes).toEqual(["TSL-E214"])
    expect((refusal("encoded") as { codes?: readonly string[] }).codes).toEqual(["TSL-E213"])
    const diagnostics = program.diagnostics.filter((d) => d.span?.file === REL)
    const at = (code: string, text: string) => diagnostics.find((d) => d.code === code && d.message.includes(text))
    const box = at("TSL-E219", "`String(…)` of a record")
    expect(box?.span).toMatchObject({ line: 73, column: 17 })
    expect(at("TSL-E219", "`Number(…)` of a record")?.span).toMatchObject({ line: 77, column: 17 })
    expect(at("TSL-E214", "the global `String` call")?.message).toContain("not a number, a string or a boolean")
    // A union of primitive members converts by the kind it holds (T-P6-08): refused like its implicit ToString.
    expect((refusal("showEither") as { codes?: readonly string[] }).codes).toEqual(["TSL-E219"])
    expect(at("TSL-E219", "`String(…)` of a union of primitive members")?.message).toContain("narrow it to one kind with `typeof` first")
    expect(at("TSL-E213", "encodeURIComponent")?.message).toContain("names an ambient declaration")
  })
})
