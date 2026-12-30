import { describe, expect, it } from "vitest"

import type { TsirExpr, TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { translate } from "../src/index.ts"
import { lean } from "./support/lean-probe.ts"
import { NOT_RUN, expectRejected } from "./support/rejected.ts"
import { translateOne } from "./support/translate-one.ts"

/** Structural record identity (T-P2-09-F4): a record declared twice with the
 * same shape (two modules, or two names in one module) is ONE Lean type, so a
 * value crosses the boundary. The Lean-level tests type-check a real
 * cross-module call, and a nominal control proves they would fail without the
 * shared shape. */

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }

function e(k: Record<string, unknown>, type: TsirType = NUM): TsirExpr {
  return { type, span: SPAN, ...k } as unknown as TsirExpr
}

const record = (path: string, name: string, fields: readonly [string, TsirType][]): TsirTypeDecl =>
  ({
    k: "record",
    id: `t:${path}#${name}`,
    name,
    fields: fields.map(([n, type]) => ({ name: n, type, optional: false })),
    exact: true,
  }) as TsirTypeDecl

function fn(path: string, name: string, params: [string, TsirType][], result: TsirType, body: readonly unknown[]) {
  return {
    id: `v:${path}#${name}`,
    name,
    exported: true,
    typeParams: [],
    params: params.map(([p, type]) => ({ id: `l:${p}`, name: p, type })),
    result,
    throws: null,
    effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] },
    ownership: null,
    body,
    span: SPAN,
    specs: null,
  } as unknown as TsirModule["functions"][number]
}

const mod = (path: string, types: TsirTypeDecl[], functions: TsirModule["functions"]): TsirModule =>
  ({ path, types, functions, constants: [], externals: [], assumptions: [], diagnostics: [] }) as unknown as TsirModule

const LABEL_FIELDS: [string, TsirType][] = [["level", NUM], ["compartments", { k: "array", elem: STR, readonly: true } as TsirType]]

/** lib/a.ts: `bump(x: Label): number` reads a field; app/b.ts declares its OWN
 * structurally identical `Tag` (fields in another order), calls `bump` across
 * the module boundary, and declares a second same-shape name `Twin` used by a
 * same-module call. */
function program(): { readonly a: TsirModule; readonly b: TsirModule } {
  const LABEL = { k: "ref", decl: "t:lib/a.ts#Label" } as TsirType
  const TAG = { k: "ref", decl: "t:app/b.ts#Tag" } as TsirType
  const TWIN = { k: "ref", decl: "t:app/b.ts#Twin" } as TsirType
  const a = mod("lib/a.ts", [record("lib/a.ts", "Label", LABEL_FIELDS)], [
    fn("lib/a.ts", "bump", [["x", LABEL]], NUM, [{ k: "return", value: e({ k: "field", optionalChain: false, obj: e({ k: "var", ref: "l:x" }, LABEL), name: "level" }) }]),
  ])
  const reordered: [string, TsirType][] = [LABEL_FIELDS[1]!, LABEL_FIELDS[0]!]
  const b = mod("app/b.ts", [record("app/b.ts", "Tag", reordered), record("app/b.ts", "Twin", LABEL_FIELDS)], [
    fn("app/b.ts", "run", [["y", TAG]], NUM, [{ k: "return", value: e({ k: "call", callee: "v:lib/a.ts#bump", args: [e({ k: "var", ref: "l:y" }, TAG)] }) }]),
    fn("app/b.ts", "viaTwin", [["z", TWIN]], NUM, [{ k: "return", value: e({ k: "call", callee: "v:app/b.ts#run", args: [e({ k: "var", ref: "l:z" }, TWIN)] }) }]),
    fn("app/b.ts", "half", [], NUM, [{ k: "return", value: e({ k: "lit", value: 1.5 }) }]),
    fn("app/b.ts", "big", [], NUM, [{ k: "return", value: e({ k: "lit", value: 1e21 }) }]),
    fn("app/b.ts", "neg", [], NUM, [{ k: "return", value: e({ k: "lit", value: -3 }) }]),
  ])
  return { a, b }
}

/** The canonical shapes `translate()` wrote into `<Root>/Shapes.lean`, in file order: the structure name, its
 * qualified name and its lines, plus the file text before the first shape. */
function shapesOf(modules: readonly TsirModule[]): { readonly shapes: readonly { readonly name: string; readonly qualified: string; readonly lines: readonly string[]; readonly deps: readonly string[] }[]; readonly empty: string } {
  const text = translate(modules).files["TsLeanCorpus/Shapes.lean"]!
  const open = "namespace TsLeanCorpus.Shapes\n\n"
  const body = text.slice(text.indexOf(open) + open.length, text.indexOf("\nend TsLeanCorpus.Shapes"))
  const blocks = body.split("\n\n").filter((block) => block.trim() !== "").map((block) => ({ name: /^structure (\S+)/m.exec(block)![1]!, lines: block.split("\n") }))
  // A dependency is another shape of the file that this one's lines mention by its qualified name.
  const shapes = blocks.map((b) => ({
    ...b,
    qualified: `TsLeanCorpus.Shapes.${b.name}`,
    deps: blocks.filter((o) => o.name !== b.name && b.lines.join("\n").includes(`TsLeanCorpus.Shapes.${o.name}`)).map((o) => o.name),
  }))
  return { shapes, empty: `${text.slice(0, text.indexOf(open) + open.length)}end TsLeanCorpus.Shapes\n` }
}

/** The namespace blocks of each module file of the program, after its imports. */
function moduleBodies(modules: readonly TsirModule[]): string[] {
  const translation = translate(modules)
  return modules.flatMap((m) => {
    const lines = translation.files[translation.modules.get(m.path)!.file]!.split("\n")
    return lines.slice(lines.findIndex((l) => l.startsWith("namespace "))).filter((l, i, all) => i < all.length - 1 || l !== "")
  })
}

/** The type namespace block of a module file (without the header comment). */
function typeBlock(modules: readonly TsirModule[], path: string): string {
  const translation = translate(modules)
  const identity = translation.modules.get(path)!
  const lines = translation.files[identity.file]!.split("\n")
  return lines.slice(lines.findIndex((l) => l.startsWith("namespace ")) + 2, lines.indexOf(`end ${identity.lean}`)).join("\n")
}

const CHECKS = `
open TsLeanCorpus.App.B in
#guard (half (ε := Empty)).run = some (.ok (.frac ⟨false, 1, 0⟩))
open TsLeanCorpus.App.B in
#guard (big (ε := Empty)).run = some (.ok (.int 1000000000000000000000))
open TsLeanCorpus.App.B in
#guard (neg (ε := Empty)).run = some (.ok (.int (-3)))
open TsLeanCorpus.App.B in
#guard (viaTwin (ε := Empty) ⟨[], .int 7⟩).run = some (.ok (.int 7))
`

function leanFile(nominal: boolean): string {
  const { a, b } = program()
  const { shapes, empty } = shapesOf([a, b])
  let body = moduleBodies([a, b]).join("\n")
  if (nominal) {
    // The pre-F4 design: one `structure` per declaration.
    for (const shape of shapes) {
      body = body.replaceAll(new RegExp(`abbrev (Record_\\w+) := ${shape.qualified.replaceAll(".", "\\.")}\\b`, "g"), (_m, name: string) =>
        shape.lines.join("\n").replace(`structure ${shape.name}`, `structure ${name}`),
      )
    }
  }
  const header = (nominal ? empty : translate([a, b]).files["TsLeanCorpus/Shapes.lean"]!).split("\n").filter((l) => !l.startsWith("import ")).join("\n")
  return `import TsLean\nimport TsLean.Value\nopen TsLean\n${header}\n${body}\n${CHECKS}`
}

describe("canonical record shapes", () => {
  it("one shape for the same fields, whatever the module, name or field order", () => {
    const { a, b } = program()
    const shapeOf = (m: TsirModule, name: string) => new RegExp(`abbrev Record_${name} := (\\S+)`).exec(typeBlock([a, b], m.path))![1]!
    const label = shapeOf(a, "Label")
    expect(shapeOf(b, "Tag")).toBe(label)
    expect(shapeOf(b, "Twin")).toBe(label)
    expect(shapesOf([a, b]).shapes).toHaveLength(1)
    const decls = typeBlock([a, b], b.path)
    expect(decls).toContain(`abbrev Record_Tag := ${label}`)
    expect(decls).toContain(`abbrev Record_Twin := ${label}`)
  })

  it("different shapes stay different types", () => {
    const one = mod("m.ts", [record("m.ts", "A", [["x", NUM]]), record("m.ts", "B", [["x", STR]]), record("m.ts", "C", [["y", NUM]])], [])
    expect(shapesOf([one]).shapes).toHaveLength(3)
  })

  it("a shape mentioning another record names it by ITS shape (dependencies first)", () => {
    const inner = record("m.ts", "Inner", [["v", NUM]])
    const outer = record("m.ts", "Outer", [["in", { k: "ref", decl: "t:m.ts#Inner" } as TsirType]])
    const { shapes } = shapesOf([mod("m.ts", [outer, inner], [])])
    expect(shapes.map((s) => s.deps.length)).toEqual([0, 1])
    expect(shapes[1]!.lines.join("\n")).toContain(shapes[0]!.qualified)
  })

  it("a recursive record has a canonical shape, which names itself (T-P6-458; it stayed a nominal structure)", () => {
    const node = record("m.ts", "Node", [["next", { k: "option", some: { k: "ref", decl: "t:m.ts#Node" }, none: "undef" } as TsirType]])
    const m = mod("m.ts", [node], [])
    const { shapes } = shapesOf([m])
    expect(shapes.map((s) => s.lines.filter((line) => line !== ""))).toEqual([[`structure ${shapes[0]!.name} where`, `  next : (Option ${shapes[0]!.qualified})`]])
    expect(typeBlock([m], "m.ts")).toContain(`abbrev Record_Node := ${shapes[0]!.qualified}`)
  })

  it("the real cross-module and same-module calls type-check in Lean", { timeout: 360000 }, async () => {
    const result = await lean(leanFile(false))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: with one structure per declaration (pre-F4) the same program is rejected", { timeout: 360000 }, async () => {
    const result = await lean(leanFile(true))
    expectRejected(result, ["Application type mismatch", NOT_RUN])
    expect(result.output).toMatch(/type mismatch|Application type mismatch/)
  })
})

describe("numeric literals", () => {
  const text = (value: number) => translateOne({ expr: e({ k: "lit", value }) }).bodyLines[0]!.replace(/^return /, "")

  it("emits integers as JsNum.int with plain decimal digits", () => {
    expect(text(42)).toBe("(TsLean.JsNum.int 42)")
    expect(text(-3)).toBe("(TsLean.JsNum.int (-3))")
    expect(text(1e21)).toBe("(TsLean.JsNum.int 1000000000000000000000)")
  })

  it("emits a non-integral literal as the JsNum.frac of its value, and the specials by name", () => {
    expect(text(0.5)).toBe("(TsLean.JsNum.frac ⟨false, 0, 0⟩)")
    expect(text(-2.25)).toBe("(TsLean.JsNum.frac ⟨true, 4, 1⟩)")
    expect(text(Number.NaN)).toBe("TsLean.JsNum.nan")
    expect(text(Infinity)).toBe("TsLean.JsNum.posInf")
    expect(text(-Infinity)).toBe("TsLean.JsNum.negInf")
  })
})
