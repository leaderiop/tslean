import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

import type { TsirExpr, TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { emitTypeDecls } from "../src/emit.ts"
import { collectShapes, renderShapesFile, shapeOfRecord } from "../src/shapes.ts"
import { emitExpr } from "../src/expr.ts"
import { emitFunctions } from "../src/funs.ts"
import { namespacePrefix } from "../src/layout.ts"
import { print } from "../src/print.ts"
import { scopeNames } from "../src/lean-names.ts"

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

function moduleText(m: TsirModule): string[] {
  const decls = new Map(m.types.map((d) => [d.id as string, d]))
  let counter = 0
  const ctx = { fresh: (base: string) => `${base}_${++counter}`, decls, modulePath: m.path, fnSigs: new Map(m.functions.map((f) => [f.name, { params: f.params.map((p) => p.type), result: f.result }])) }
  const prefix = namespacePrefix(m.path)
  return [`namespace ${prefix}`, ...emitTypeDecls(m, decls), ...emitFunctions(m, ctx), `end ${prefix}`]
}

const CHECKS = `
open TsLeanCorpus.App.B in
#guard (half (ε := Empty)).run = some (.ok .frac)
open TsLeanCorpus.App.B in
#guard (big (ε := Empty)).run = some (.ok (.int 1000000000000000000000))
open TsLeanCorpus.App.B in
#guard (neg (ε := Empty)).run = some (.ok (.int (-3)))
open TsLeanCorpus.App.B in
#guard (viaTwin (ε := Empty) ⟨[], .int 7⟩).run = some (.ok (.int 7))
`

function leanFile(nominal: boolean): string {
  const { a, b } = program()
  const shapes = collectShapes([a, b], scopeNames({}))
  let body = [...moduleText(a), ...moduleText(b)].join("\n")
  if (nominal) {
    // The pre-F4 design: one `structure` per declaration.
    for (const shape of shapes) {
      body = body.replaceAll(new RegExp(`abbrev (Record_\\w+) := ${shape.qualified.replaceAll(".", "\\.")}\\b`, "g"), (_m, name: string) =>
        shape.lines.join("\n").replace(`structure ${shape.name}`, `structure ${name}`),
      )
    }
  }
  const header = renderShapesFile(nominal ? [] : shapes, scopeNames({})).split("\n").filter((l) => !l.startsWith("import ")).join("\n")
  return `import TsLean\nimport TsLean.Value\nopen TsLean\n${header}\n${body}\n${CHECKS}`
}

async function lean(text: string): Promise<{ readonly status: number | null; readonly output: string }> {
  const dir = mkdtempSync(join(tmpdir(), "shapes-"))
  const file = join(dir, "Probe.lean")
  writeFileSync(file, text)
  try {
    const cp = (await import("node:child_process")) as unknown as {
      spawnSync: (
        cmd: string,
        args: readonly string[],
        opts: { readonly encoding: "utf8"; readonly cwd: string; readonly timeout: number },
      ) => { readonly status: number | null; readonly stdout: string; readonly stderr: string }
    }
    const lake = join(((process as unknown as { env?: { HOME?: string } }).env?.HOME) ?? "", ".elan/bin/lake")
    const repo = join(import.meta.dirname, "../../..")
    const build = cp.spawnSync(lake, ["build", "TsLean"], { encoding: "utf8", cwd: repo, timeout: 240000 })
    expect(build.status).toBe(0)
    const run = cp.spawnSync(lake, ["env", "lean", file], { encoding: "utf8", cwd: repo, timeout: 100000 })
    return { status: run.status, output: `${run.stdout}${run.stderr}` }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

describe("canonical record shapes", () => {
  it("one shape for the same fields, whatever the module, name or field order", () => {
    const { a, b } = program()
    const shapeOf = (m: TsirModule, name: string) => {
      const decls = new Map(m.types.map((d) => [d.id as string, d]))
      return shapeOfRecord(decls.get(`t:${m.path}#${name}`) as never, decls, scopeNames({}))!.qualified
    }
    const label = shapeOf(a, "Label")
    expect(shapeOf(b, "Tag")).toBe(label)
    expect(shapeOf(b, "Twin")).toBe(label)
    expect(collectShapes([a, b], scopeNames({}))).toHaveLength(1)
    const decls = emitTypeDecls(b, new Map(b.types.map((d) => [d.id as string, d]))).join("\n")
    expect(decls).toContain(`abbrev Record_Tag := ${label}`)
    expect(decls).toContain(`abbrev Record_Twin := ${label}`)
  })

  it("different shapes stay different types", () => {
    const one = mod("m.ts", [record("m.ts", "A", [["x", NUM]]), record("m.ts", "B", [["x", STR]]), record("m.ts", "C", [["y", NUM]])], [])
    expect(collectShapes([one], scopeNames({}))).toHaveLength(3)
  })

  it("a shape mentioning another record names it by ITS shape (dependencies first)", () => {
    const inner = record("m.ts", "Inner", [["v", NUM]])
    const outer = record("m.ts", "Outer", [["in", { k: "ref", decl: "t:m.ts#Inner" } as TsirType]])
    const shapes = collectShapes([mod("m.ts", [outer, inner], [])], scopeNames({}))
    expect(shapes.map((s) => s.deps.length)).toEqual([0, 1])
    expect(shapes[1]!.lines.join("\n")).toContain(shapes[0]!.qualified)
  })

  it("a recursive record has no canonical shape and stays a nominal structure", () => {
    const node = record("m.ts", "Node", [["next", { k: "option", some: { k: "ref", decl: "t:m.ts#Node" }, none: "undef" } as TsirType]])
    const m = mod("m.ts", [node], [])
    expect(collectShapes([m], scopeNames({}))).toHaveLength(0)
    expect(emitTypeDecls(m, new Map([[node.id as string, node]])).join("\n")).toContain("structure Record_Node where")
  })

  it("the real cross-module and same-module calls type-check in Lean", { timeout: 360000 }, async () => {
    const result = await lean(leanFile(false))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: with one structure per declaration (pre-F4) the same program is rejected", { timeout: 360000 }, async () => {
    const result = await lean(leanFile(true))
    expect(result.status).not.toBe(0)
    expect(result.output).toMatch(/type mismatch|Application type mismatch/)
  })
})

describe("numeric literals", () => {
  const ctx = { fresh: (b: string) => b }
  const text = (value: number) => print(emitExpr(e({ k: "lit", value }), ctx).doc)

  it("emits integers as JsNum.int with plain decimal digits", () => {
    expect(text(42)).toBe("(TsLean.JsNum.int 42)")
    expect(text(-3)).toBe("(TsLean.JsNum.int (-3))")
    expect(text(1e21)).toBe("(TsLean.JsNum.int 1000000000000000000000)")
  })

  it("emits a non-integral literal as the model's value-erased JsNum.frac, and the specials by name", () => {
    expect(text(0.5)).toBe("TsLean.JsNum.frac")
    expect(text(-2.25)).toBe("TsLean.JsNum.frac")
    expect(text(Number.NaN)).toBe("TsLean.JsNum.nan")
    expect(text(Infinity)).toBe("TsLean.JsNum.posInf")
    expect(text(-Infinity)).toBe("TsLean.JsNum.negInf")
  })
})
