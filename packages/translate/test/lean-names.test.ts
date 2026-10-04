import { readFileSync, readdirSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirType } from "@ts-lean/tsir"
import { translateModules } from "../src/emit.ts"
import { DEFAULT_LEAN_ROOT, leanNames } from "../src/lean-names.ts"
import { mangleIdent } from "../src/names.ts"
import { indexProgram } from "../src/program.ts"

/** T-NAME-01: `LeanNames`, the one owner of every Lean spelling. The committed
 * corpus (the source maps hold every declaration's qualified Lean name) is the
 * independent oracle for the default root; the other expectations are written
 * out by hand. */

const REPO = resolve(import.meta.dirname, "../../..")
const GOLDEN = resolve(REPO, "fixtures/golden/tsir")

const goldens = (): readonly TsirModule[] =>
  readdirSync(GOLDEN)
    .filter((f) => f.endsWith(".tsir.json"))
    .map((f) => JSON.parse(readFileSync(resolve(GOLDEN, f), "utf8")) as TsirModule)
    .filter((m) => m.path.startsWith("apps/"))

const NUM: TsirType = { k: "num" }
const SPAN = { file: "p.ts", start: 0, end: 0, line: 1, column: 1 }
const e = (k: Record<string, unknown>, type: TsirType = NUM): TsirExpr => ({ type, span: SPAN, ...k }) as unknown as TsirExpr
const lit = (value: number): TsirExpr => e({ k: "lit", value })
const variable = (ref: string): TsirExpr => e({ k: "var", ref })
const num = (op: string, ...args: TsirExpr[]): TsirExpr => e({ k: "num", op, args })

function fn(path: string, name: string, params: readonly string[], body: readonly unknown[]): TsirModule["functions"][number] {
  return {
    id: `v:${path}#${name}`, name, exported: true, typeParams: [],
    params: params.map((p) => ({ id: `l:${p}`, name: p, type: NUM })),
    result: NUM, throws: null,
    effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] },
    ownership: null, body, span: SPAN, specs: null,
  } as unknown as TsirModule["functions"][number]
}
const constant = (path: string, name: string, value: TsirExpr): TsirModule["constants"][number] =>
  ({ id: `v:${path}#${name}`, name, exported: true, type: NUM, value, span: SPAN }) as unknown as TsirModule["constants"][number]
const mod = (path: string, parts: { functions?: TsirModule["functions"]; constants?: TsirModule["constants"]; types?: TsirModule["types"] } = {}): TsirModule =>
  ({ path, types: parts.types ?? [], functions: parts.functions ?? [], constants: parts.constants ?? [], externals: [], assumptions: [] }) as unknown as TsirModule
const ret = (value: TsirExpr): unknown => ({ k: "return", value })
const decl = (k: string, id: string, extra: Record<string, unknown> = {}): TsirModule["types"][number] =>
  ({ k, id, name: id.slice(id.indexOf("#") + 1), ...extra }) as unknown as TsirModule["types"][number]

const pascal = (segment: string): string => segment.split(/[-_.]/).map((w) => (w === "" ? "" : w[0]!.toUpperCase() + w.slice(1))).join("")
const lowerModule = (path: string): string => path.replace(/\.ts$/, "").split("/").map(pascal).join(".")

describe("LeanNames spellings", () => {
  const modules = goldens()
  const ROOTS = [DEFAULT_LEAN_ROOT, "MyProj"] as const

  it("qualifies a declaration by its module under every root: <Root>.<Module>.<name>", () => {
    for (const root of ROOTS) {
      const names = leanNames(indexProgram(modules), root)
      for (const m of modules) {
        const prefix = `${root}.${lowerModule(m.path)}`
        expect(names.module(m.path)).toEqual({ lean: prefix, file: `${root}/${lowerModule(m.path).split(".").join("/")}.lean` })
        for (const f of m.functions) expect(names.ref(f.id as string)).toBe(`${prefix}.${names.site(f.id as string)}`)
        for (const c of m.constants) expect(names.ref(c.id as string)).toBe(`${prefix}.${names.site(c.id as string)}`)
        for (const t of m.types) expect(names.ref(t.id as string, t.k)).toBe(`${prefix}.${names.site(t.id as string, t.k)}`)
      }
    }
  })

  it("spells every declaration the way the committed corpus does (the source maps)", () => {
    const names = leanNames(indexProgram(modules), DEFAULT_LEAN_ROOT)
    let checked = 0
    for (const m of modules) {
      const map = JSON.parse(readFileSync(resolve(REPO, "lean", names.module(m.path).file.replace(/\.lean$/, ".sourcemap.json")), "utf8")) as { entries: { lean: string; tsirId: string; kind: string }[] }
      const kinds = new Map(m.types.map((t) => [t.id as string, t.k]))
      for (const entry of map.entries) {
        expect(names.ref(entry.tsirId, kinds.get(entry.tsirId)), entry.tsirId).toBe(entry.lean)
        checked += 1
      }
    }
    expect(checked).toBeGreaterThan(200)
  })

  it("ref is injective over the program's declarations, under two roots", () => {
    for (const root of ROOTS) {
      const names = leanNames(indexProgram(modules), root)
      const seen = new Map<string, string>()
      for (const m of modules) {
        const ids = [...m.functions.map((f) => [f.id as string, undefined] as const), ...m.constants.map((c) => [c.id as string, undefined] as const), ...m.types.map((t) => [t.id as string, t.k] as const)]
        for (const [id, kind] of ids) {
          const spelled = names.ref(id, kind)
          expect(seen.get(spelled), `${spelled} spells ${id} and ${seen.get(spelled)}`).toBeUndefined()
          seen.set(spelled, id)
        }
      }
      expect(seen.size).toBeGreaterThan(200)
    }
  })

  it("is independent of the root: no spelling under one root mentions the other", () => {
    const mine = leanNames(indexProgram(modules), "MyProj")
    for (const m of modules) {
      for (const f of m.functions) expect(mine.ref(f.id as string).startsWith("MyProj.")).toBe(true)
      for (const t of m.types) expect(mine.ref(t.id as string, t.k)).not.toContain(DEFAULT_LEAN_ROOT)
    }
    expect(mine.external).toBe("MyProj.External")
  })

  it("names a declaration spelled like the vocabulary or the root apart, never as itself", () => {
    const m = mod("lib/v.ts", { functions: [fn("lib/v.ts", "none", [], [ret(lit(1))]), fn("lib/v.ts", "MyProj", [], [ret(lit(1))]), fn("lib/v.ts", "from", [], [ret(lit(2))])] })
    const names = leanNames(indexProgram([m]), "MyProj")
    expect(names.site("v:lib/v.ts#none")).toBe("none'")
    expect(names.site("v:lib/v.ts#MyProj")).toBe("MyProj'")
    expect(names.site("v:lib/v.ts#from")).toBe("«from»")
    expect(names.ref("v:lib/v.ts#none")).toBe("MyProj.Lib.V.none'")
  })

  it("spells a type by its kind, its name escaped injectively", () => {
    const m = mod("m.ts", { types: [decl("record", "t:m.ts#A-b"), decl("record", "t:m.ts#A_b"), decl("enum", "t:m.ts#Kind"), decl("union", "t:m.ts#U")] })
    const names = leanNames(indexProgram([m]), DEFAULT_LEAN_ROOT)
    expect(names.site("t:m.ts#A-b")).toBe("Record_Aᵤ002Db")
    expect(names.site("t:m.ts#A_b")).toBe("Record_A_b")
    expect(names.ref("t:m.ts#Kind")).toBe("TsLeanCorpus.M.Enum_Kind")
    expect(names.ref("t:m.ts#U")).toBe("TsLeanCorpus.M.Union_U")
    // The caller's kind wins over the program's (a type declared elsewhere).
    expect(names.ref("t:other.ts#X", "alias")).toBe("TsLeanCorpus.Other.Alias_X")
    expect(names.ref("t:other.ts#X")).toBe("TsLeanCorpus.Other.Record_X")
  })

  it("spells a local by its scoped name: l:x#2 is «x#2», never the source name x", () => {
    const m = mod("p.ts", { functions: [fn("p.ts", "f", ["x"], [ret(variable("l:x"))])] })
    const names = leanNames(indexProgram([m]), DEFAULT_LEAN_ROOT)
    const declared = names.forDeclaration("v:p.ts#f")
    expect(declared.local("l:x")).toBe("x")
    expect(declared.local("l:x#2")).toBe("x#2")
    expect(mangleIdent(declared.local("l:x#2"))).toBe("«x#2»")
    expect(names.ref("l:x#2")).toBe("«x#2»")
  })

  it("translateModules spells every file under the root it is given, and under no other", () => {
    const a = mod("lib/a.ts", { constants: [constant("lib/a.ts", "K", lit(3))], functions: [fn("lib/a.ts", "f", ["n"], [ret(num("add", variable("l:n"), variable("v:lib/a.ts#K")))])] })
    const b = mod("lib/b.ts", { functions: [fn("lib/b.ts", "g", ["n"], [ret(e({ k: "call", callee: "v:lib/a.ts#f", args: [variable("l:n")] }))])] })
    const mine = translateModules([a, b], { root: "MyProj" })
    expect(mine.projectRefusals).toEqual([])
    const text = mine.modules.flatMap((t) => t.files.map((f) => f.content)).join("\n")
    expect(text).toContain("namespace MyProj.Lib.A")
    expect(text).toContain("MyProj.Lib.A.f")
    expect(text).toContain("MyProj.Lib.A.K")
    expect(text).not.toContain(DEFAULT_LEAN_ROOT)
    // Another translation, after it, is spelled under its own root.
    const corpus = translateModules([a, b], { root: DEFAULT_LEAN_ROOT })
    expect(corpus.modules.flatMap((t) => t.files.map((f) => f.content)).join("\n")).not.toContain("MyProj")
    expect(Object.keys(mine.oracle.files).sort()).toEqual(Object.keys(corpus.oracle.files).sort())
    expect(mine.oracle.files["Oracle.lean"]).toContain("namespace MyProj.Oracle")
  })
})

describe("LeanNames.forDeclaration", () => {
  const P = "p.ts"
  const program = (): TsirModule =>
    mod(P, {
      constants: [constant(P, "A", lit(1)), constant(P, "B", lit(2))],
      functions: [
        fn(P, "callee", ["x"], [ret(variable("l:x"))]),
        fn(P, "caller", ["y"], [ret(e({ k: "call", callee: "v:p.ts#callee", args: [variable("l:y")] }))]),
      ],
    })
  // Constants in source order, then functions callee-first.
  const IN_ORDER = ["v:p.ts#A", "v:p.ts#B", "v:p.ts#callee", "v:p.ts#caller"]

  it("hands out each declaration once, in emission order", () => {
    const names = leanNames(indexProgram([program()]), DEFAULT_LEAN_ROOT)
    for (const id of IN_ORDER) expect(names.forDeclaration(id).source.id).toBe(id)
  })

  it("throws an internal error for a declaration asked twice", () => {
    const names = leanNames(indexProgram([program()]), DEFAULT_LEAN_ROOT)
    names.forDeclaration("v:p.ts#A")
    expect(() => names.forDeclaration("v:p.ts#A")).toThrow(/ts-lean internal error.*twice/)
  })

  it("throws an internal error for a declaration out of emission order", () => {
    const names = leanNames(indexProgram([program()]), DEFAULT_LEAN_ROOT)
    expect(() => names.forDeclaration("v:p.ts#callee")).toThrow(/ts-lean internal error.*out of emission order/)
    const later = leanNames(indexProgram([program()]), DEFAULT_LEAN_ROOT)
    for (const id of IN_ORDER.slice(0, 2)) later.forDeclaration(id)
    expect(() => later.forDeclaration("v:p.ts#caller")).toThrow(/out of emission order/)
  })

  it("throws for an id that is not a function or a constant of the program", () => {
    const names = leanNames(indexProgram([program()]), DEFAULT_LEAN_ROOT)
    expect(() => names.forDeclaration("v:p.ts#missing")).toThrow(/ts-lean internal error/)
    expect(() => names.forDeclaration("l:x")).toThrow(/ts-lean internal error/)
  })

  it("keeps the order of each module apart: modules may be asked in any order", () => {
    const names = leanNames(indexProgram([program(), mod("q.ts", { functions: [fn("q.ts", "h", [], [ret(lit(1))])] })]), DEFAULT_LEAN_ROOT)
    expect(() => names.forDeclaration("v:q.ts#h")).not.toThrow()
    expect(() => names.forDeclaration("v:p.ts#A")).not.toThrow()
  })

  it("shares one fresh counter across the declarations of a module, in the order they are asked", () => {
    const names = leanNames(indexProgram([program()]), DEFAULT_LEAN_ROOT)
    const taken: string[] = []
    for (const id of IN_ORDER) taken.push(names.forDeclaration(id).fresh("t"))
    expect(taken).toEqual(["t_1", "t_2", "t_3", "t_4"])
    // The counter of another module starts afresh.
    const two = leanNames(indexProgram([program(), mod("q.ts", { functions: [fn("q.ts", "h", [], [ret(lit(1))])] })]), DEFAULT_LEAN_ROOT)
    expect(two.forDeclaration("v:q.ts#h").fresh("t")).toBe("t_1")
  })

  it("never invents a name of the declaration's source, nor one derived from it", () => {
    // `add_1` is a local of the function: the supply skips the candidate `add_1`.
    const m = mod(P, { functions: [fn(P, "f", ["add_1"], [ret(variable("l:add_1"))])] })
    const names = leanNames(indexProgram([m]), DEFAULT_LEAN_ROOT)
    const declared = names.forDeclaration("v:p.ts#f")
    expect(declared.fresh("add")).toBe("add_2")
    expect(declared.invented).toEqual(new Set(["add_2"]))
    // A name `g_…` of the source rules the candidate `g` out: no name derived from `g` by appending `_…` is the source's.
    const derived = mod(P, { functions: [fn(P, "f", ["tmp_1_x"], [ret(variable("l:tmp_1_x"))])] })
    const supply = leanNames(indexProgram([derived]), DEFAULT_LEAN_ROOT).forDeclaration("v:p.ts#f")
    expect(supply.fresh("tmp")).toBe("tmp_2")
  })

  it("never invents the vocabulary, under the root of the translation", () => {
    const m = mod(P, { functions: [fn(P, "f", [], [ret(lit(1))])] })
    const names = leanNames(indexProgram([m]), "MyProj")
    const declared = names.forDeclaration("v:p.ts#f")
    const supply = (base: string): string => declared.fresh(base)
    // The vocabulary is `none`, `some`, the root…: a base whose first candidate is one is skipped.
    expect(supply("MyProj")).not.toBe("MyProj")
    expect(names.isVocabulary("MyProj")).toBe(true)
  })

  it("renames shadowing locals apart, and a vocabulary spelling by its unique id", () => {
    const body = [
      { k: "let", id: "l:x", name: "x", type: NUM, mutable: false, init: variable("l:a") },
      { k: "let", id: "l:none", name: "none", type: NUM, mutable: false, init: variable("l:a") },
      ret(variable("l:none")),
    ]
    const m = mod(P, { functions: [fn(P, "f", ["a"], body)] })
    const declared = leanNames(indexProgram([m]), DEFAULT_LEAN_ROOT).forDeclaration("v:p.ts#f")
    const source = declared.source as TsirModule["functions"][number]
    expect(JSON.stringify(source.body)).toContain('"l:none#0"')
    expect(declared.local("l:none#0")).toBe("none#0")
  })
})
