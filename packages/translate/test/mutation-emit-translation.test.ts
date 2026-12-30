import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { emissionLog, resetEmissionLog, translate } from "../src/translation.ts"
import { MODULE } from "./support/backward-module.ts"
import { functionOf, moduleOf } from "./support/translate-one.ts"
import { defectsOf } from "./support/no-defects.ts"

/** In-process coverage of the translator's one interface (`src/translation.ts`, D-05 Decisions 1 and 5) for the Stryker
 * run of the `emit` area (T-P2-76). Each case states a rule of its doc comments:
 * - a module file is the imports, `open TsLean`, the type block, the module's `Codec` block when it has one, the
 *   definitions (callee-first, mutual groups in `mutual … end`, a refused declaration as its refusal line) and the extern
 *   comments, each block a namespace with its header comment;
 * - every outcome's `leanLine` is the 1-based line of its declaration (or refusal) in that file;
 * - a constant on a reference cycle is refused (`TSL-E500`), naming the other members;
 * - a project the layout cannot hold, or whose type declarations import one another in a cycle, is refused as a whole,
 *   one refusal per module involved, sorted by module;
 * - the root file imports the externals, the shapes and every module; the emission log holds each attempt once. */

const NUM: TsirType = { k: "num" }
const SPAN = { file: "p.ts", start: 0, end: 0, line: 1, column: 1 }
const ret = (value: unknown) => [{ k: "return", value, span: SPAN }] as never
const lit = (value: unknown) => ({ k: "lit", value, type: NUM, span: SPAN })
const callv = (n: string, args: unknown[] = []) => ({ k: "call", callee: `v:p.ts#${n}`, args, type: NUM, span: SPAN })
const v = (n: string) => ({ k: "var", ref: `v:p.ts#${n}`, type: NUM, span: SPAN })
const constant = (name: string, value: unknown) => ({ id: `v:p.ts#${name}`, name, exported: false, type: NUM, value, span: SPAN }) as never
const nope = (arg: unknown) => ({ k: "libCall", model: "lib:es/Math#nope", form: null, receiver: null, args: [arg], type: NUM, span: SPAN })
const CYCLE = "Lean cannot define a constant mutually with other definitions (a value has no `partial_fixpoint`)"

function program(): TsirModule {
  return moduleOf("p.ts", {
    types: [
      { k: "record", id: "t:p.ts#R", name: "R", fields: [{ name: "n", type: NUM, optional: false }], exact: true } as unknown as TsirTypeDecl,
      { k: "alias", id: "t:p.ts#J", name: "J", target: { k: "array", elem: { k: "ref", decl: "t:p.ts#J" }, readonly: true } } as unknown as TsirTypeDecl,
    ],
    functions: [
      functionOf("p.ts", "a", { result: NUM, body: ret(callv("b")) }),
      functionOf("p.ts", "b", { result: NUM, body: ret(callv("a")) }),
      functionOf("p.ts", "x", { result: NUM, body: ret(callv("y")) }),
      functionOf("p.ts", "y", { result: NUM, body: ret(nope(callv("x"))) }),
      functionOf("p.ts", "plain", { result: NUM, body: ret(lit(1)) }),
    ],
    constants: [constant("c", lit(2)), constant("s", v("s")), constant("m", v("n")), constant("n", v("m"))],
    externals: [{ id: "x:pkg/m#e\nz", params: [] } as never],
  })
}

describe("a module file", () => {
  // Translated inside each test: the mutation run activates a mutant per test, not while the suite is collected.
  const run = () => {
    const t = translate([program()])
    return { t, text: t.files["TsLeanCorpus/P.lean"]! }
  }
  it("is assembled block by block", () => {
    const { text } = run()
    const lines = text.split("\n")
    expect(lines.slice(0, 9)).toEqual([
      "import TsLean",
      "import TsLean.Value",
      "import TsLeanCorpus.External",
      "import TsLeanCorpus.Shapes",
      "",
      "open TsLean",
      "",
      "namespace TsLeanCorpus.P",
      "-- generated from p.ts — do not edit",
    ])
    expect(lines.slice(9, 14)).toEqual([
      lines[9],
      lines[10],
      "-- TSL-E503: type alias J is recursive through aliases and containers only; that denotes no inductive family and is not emitted",
      "opaque Alias_J : Type",
      "end TsLeanCorpus.P",
    ])
    expect(lines[10]).toMatch(/^abbrev Record_R := TsLeanCorpus\.Shapes\.Shape_n_[0-9a-f]{8}$/)
    expect(lines[14]).toBe("")
    expect(lines[15]).toBe("namespace TsLeanCorpus.P.Codec")
    expect(lines[25]).toBe("end TsLeanCorpus.P.Codec")
    expect(lines.slice(26, 34)).toEqual([
      "",
      "namespace TsLeanCorpus.P",
      "-- generated from p.ts — do not edit",
      "def c : TsLean.JsNum := (TsLean.JsNum.int 2)",
      `-- TSL-E500: constant s: is on a reference cycle with itself: ${CYCLE}`,
      `-- TSL-E500: constant m: is on a reference cycle with \`n\`: ${CYCLE}`,
      `-- TSL-E500: constant n: is on a reference cycle with \`m\`: ${CYCLE}`,
      "mutual",
    ])
    expect(lines[34]).toBe("  def a {ε : Type} : TsLean.JsResult ε TsLean.JsNum :=")
    expect(lines[40]).toBe("  def b {ε : Type} : TsLean.JsResult ε TsLean.JsNum :=")
    expect(lines.slice(45, 58)).toEqual([
      "  partial_fixpoint",
      "end",
      "-- TSL-E507: function x: uses y, which the translator refused (TSL-E500)",
      "-- TSL-E500: function y: the library call `lib:es/Math#nope` has no facade row",
      "def plain {ε : Type} : TsLean.JsResult ε TsLean.JsNum :=",
      "  do",
      "    return (TsLean.JsNum.int 1)",
      "end TsLeanCorpus.P",
      "",
      "namespace TsLeanCorpus.P",
      "-- extern signatures for p.ts (T-P2-07 regeneration)",
      "-- extern x:pkg/m#e\\nz",
      "end TsLeanCorpus.P",
    ])
    expect(lines.slice(58)).toEqual([""])
  })
  it("places every outcome on its line", () => {
    const { t } = run()
    const at = (id: string): number => t.declarations.get(`${id}`)!.leanLine
    expect([at("t:p.ts#R"), at("t:p.ts#J"), at("v:p.ts#c"), at("v:p.ts#s"), at("v:p.ts#m"), at("v:p.ts#n"), at("v:p.ts#a"), at("v:p.ts#b"), at("v:p.ts#x"), at("v:p.ts#y"), at("v:p.ts#plain")])
      .toEqual([11, 12, 30, 31, 32, 33, 35, 41, 48, 49, 50])
  })
  it("records each outcome", () => {
    const { t } = run()
    expect(t.declarations.get("t:p.ts#R")).toEqual({ id: "t:p.ts#R", module: "p.ts", kind: "type", leanLine: 11, status: "emitted", lean: "TsLeanCorpus.P.Record_R", invented: [], operations: [] })
    expect(t.declarations.get("t:p.ts#J")).toMatchObject({ kind: "type", status: "refused", code: "TSL-E503" })
    expect(t.declarations.get("t:p.ts#J")).not.toHaveProperty("span")
    expect(t.declarations.get("v:p.ts#c")).toEqual({ id: "v:p.ts#c", module: "p.ts", kind: "constant", leanLine: 30, span: SPAN, status: "emitted", lean: "TsLeanCorpus.P.c", invented: [], operations: [{ operation: "lit", span: SPAN, names: ["TsLean.JsNum.int"] }] })
    expect(t.declarations.get("v:p.ts#m")).toEqual({ id: "v:p.ts#m", module: "p.ts", kind: "constant", leanLine: 32, span: SPAN, status: "refused", code: "TSL-E500", detail: `is on a reference cycle with \`n\`: ${CYCLE}` })
    expect(t.declarations.get("v:p.ts#a")).toMatchObject({ kind: "function", status: "emitted", lean: "TsLeanCorpus.P.a", errorType: "generic", recursive: true, invented: ["b_1"] })
    expect(t.declarations.get("v:p.ts#a")).not.toHaveProperty("backward")
    expect(t.declarations.get("v:p.ts#plain")).toMatchObject({ recursive: false, invented: [] })
    expect(t.declarations.get("v:p.ts#x")).toMatchObject({ kind: "function", status: "refused", code: "TSL-E507", because: "v:p.ts#y" })
    expect(t.declarations.get("v:p.ts#y")).not.toHaveProperty("because")
    expect(t.declarations.get("v:p.ts#y")).toMatchObject({ code: "TSL-E500", detail: "the library call `lib:es/Math#nope` has no facade row" })
  })
  it("a constant refused through another's refusal names it", () => {
    const m = moduleOf("p.ts", { constants: [constant("s", v("s")), constant("k", v("s"))] })
    expect(translate([m]).declarations.get("v:p.ts#k")).toMatchObject({ status: "refused", code: "TSL-E507", because: "v:p.ts#s", detail: "uses s, which the translator refused (TSL-E500)" })
  })
  it("the module's identity and imports", () => {
    const { t } = run()
    expect(t.modules.get("p.ts")).toEqual({ path: "p.ts", lean: "TsLeanCorpus.P", file: "TsLeanCorpus/P.lean", imports: ["TsLean", "TsLean.Value", "TsLeanCorpus.External", "TsLeanCorpus.Shapes"] })
  })
  it("the root file imports the externals, the shapes and every module", () => {
    const { t } = run()
    expect(t.files["TsLeanCorpus.lean"]).toBe("import TsLeanCorpus.External\nimport TsLeanCorpus.Shapes\nimport TsLeanCorpus.P\n")
    expect(t.root).toBe("TsLeanCorpus")
    expect(t.projectRefusals).toEqual([])
  })
  it("a module with no codec has no codec block", () => {
    const m = moduleOf("p.ts", { functions: [functionOf("p.ts", "f", { result: NUM, body: ret(lit(1)) })] })
    const tt = translate([m])
    const lines = tt.files["TsLeanCorpus/P.lean"]!.split("\n")
    expect(lines.slice(7, 13)).toEqual(["namespace TsLeanCorpus.P", "-- generated from p.ts — do not edit", "end TsLeanCorpus.P", "", "namespace TsLeanCorpus.P", "-- generated from p.ts — do not edit"])
    expect(tt.declarations.get("v:p.ts#f")!.leanLine).toBe(14)
    expect(lines[13]).toBe("def f {ε : Type} : TsLean.JsResult ε TsLean.JsNum :=")
  })
  it("a module that imports another lists it after the shapes", () => {
    const q = moduleOf("q.ts", { functions: [functionOf("q.ts", "g", { result: NUM, body: ret(lit(1)) })] })
    const m = moduleOf("p.ts", { functions: [functionOf("p.ts", "f", { result: NUM, body: ret({ k: "call", callee: "v:q.ts#g", args: [], type: NUM, span: SPAN }) })] })
    const tt = translate([m, q])
    expect(tt.modules.get("p.ts")!.imports).toEqual(["TsLean", "TsLean.Value", "TsLeanCorpus.External", "TsLeanCorpus.Shapes", "TsLeanCorpus.Q"])
    expect(tt.files["TsLeanCorpus/P.lean"]!.startsWith("import TsLean\nimport TsLean.Value\nimport TsLeanCorpus.External\nimport TsLeanCorpus.Shapes\nimport TsLeanCorpus.Q\n\nopen TsLean\n\n")).toBe(true)
    expect(tt.files["TsLeanCorpus.lean"]).toBe("import TsLeanCorpus.External\nimport TsLeanCorpus.Shapes\nimport TsLeanCorpus.P\nimport TsLeanCorpus.Q\n")
  })
})

describe("the emission log", () => {
  it("holds every declaration attempted, once, in emit order; reset empties it", () => {
    translate([program()])
    expect([...emissionLog]).toEqual(["v:p.ts#c", "v:p.ts#s", "v:p.ts#m", "v:p.ts#n", "v:p.ts#a", "v:p.ts#b", "v:p.ts#x", "v:p.ts#y", "v:p.ts#plain"])
    resetEmissionLog()
    expect(emissionLog).toEqual([])
  })
})

describe("project refusals", () => {
  it("a layout problem refuses the whole project, sorted by module", () => {
    const t = translate([moduleOf("b/9x.ts"), moduleOf("a/1y.ts"), moduleOf("ok.ts")])
    expect(t.projectRefusals.map((r) => [r.code, r.module])).toEqual([["TSL-E510", "a/1y.ts"], ["TSL-E510", "b/9x.ts"]])
    expect(t).toMatchObject({ root: "TsLeanCorpus", files: {}, oracle: [] })
    expect(t.modules.size + t.declarations.size).toBe(0)
  })
  it("a codec clash refuses the project too", () => {
    const rec = (path: string) => ({ k: "record", id: `t:${path}#R`, name: "R", fields: [{ name: "n", type: NUM, optional: false }], exact: true }) as unknown as TsirTypeDecl
    const clash = functionOf("m/codec.ts", "enc_Record_R", { result: NUM, body: ret(lit(1)) })
    const t = translate([moduleOf("m.ts", { types: [rec("m.ts")] }), moduleOf("m/codec.ts", { functions: [clash] })])
    expect(t.projectRefusals.map((r) => [r.code, r.module])).toEqual([["TSL-E510", "m/codec.ts"]])
    expect(t.files).toEqual({})
  })
  it("type declarations in an import cycle: one TSL-E511 per module, naming the cycle", () => {
    const record = (path: string, name: string, other: string) => ({ k: "record", id: `t:${path}#${name}`, name, exact: true, fields: [{ name: "next", type: { k: "option", some: { k: "ref", decl: other }, none: "undef" }, optional: false }] }) as unknown as TsirTypeDecl
    const t = translate([moduleOf("cb.ts", { types: [record("cb.ts", "Q", "t:ca.ts#P")] }), moduleOf("ca.ts", { types: [record("ca.ts", "P", "t:cb.ts#Q")] })], { root: "Other" })
    expect(t.projectRefusals).toEqual([
      { code: "TSL-E511", module: "ca.ts", message: "module ca.ts is on an import cycle through type declarations (ca.ts → cb.ts → ca.ts); a Lean import cannot be cyclic: declare the types the modules share in one of them" },
      { code: "TSL-E511", module: "cb.ts", message: "module cb.ts is on an import cycle through type declarations (ca.ts → cb.ts → ca.ts); a Lean import cannot be cyclic: declare the types the modules share in one of them" },
    ])
    expect(t.root).toBe("Other")
    expect(t.files).toEqual({})
  })
})

describe("the root option", () => {
  it("names every file under the root", () => {
    const m = moduleOf("p.ts", { functions: [functionOf("p.ts", "f", { result: NUM, body: ret(lit(1)) })] })
    const t = translate([m], { root: "My" })
    expect(Object.keys(t.files).sort()).toEqual(["My.lean", "My/External.lean", "My/Oracle.lean", "My/P.lean", "My/P/Oracle.lean", "My/Shapes.lean"])
    expect(t.root).toBe("My")
  })
})

describe("more outcomes", () => {
  it("a constant cycle of three names the two others", () => {
    const m = moduleOf("p.ts", { constants: [constant("a", v("b")), constant("b", v("c")), constant("c", v("a"))] })
    const t = translate([m])
    expect(t.declarations.get("v:p.ts#a")).toMatchObject({ status: "refused", code: "TSL-E500", detail: `is on a reference cycle with \`b\`, \`c\`: ${CYCLE}` })
    expect(t.declarations.get("v:p.ts#a")).not.toHaveProperty("because")
  })
  it("a function emitted in backward mode records its mutated parameters", () => {
    const t = translate([MODULE])
    const bump = [...t.declarations.values()].find((d) => d.id.endsWith("#bump"))!
    expect(bump).toMatchObject({ status: "emitted", backward: { mutated: ["l:c"] } })
    const forward = [...t.declarations.values()].find((d) => d.kind === "function" && d.status === "emitted" && t.oracle.find((o) => o.key === d.id)?.post.length === 0)!
    expect(forward).not.toHaveProperty("backward")
  })
  it("an internal error of the emitter is a refusal of its own code, TSL-E599", () => {
    // A NumOp outside the schema (hand-built): the emitter's table has no row. (The option of both nils was this probe
    // until T-P6-56 gave it a Lean carrier.)
    const bogus = { k: "num", op: "bogus", args: [lit(1), lit(2)], type: NUM, span: SPAN }
    const m = moduleOf("p.ts", { functions: [functionOf("p.ts", "f", { result: NUM, body: ret(bogus) })] })
    const { result, defects } = defectsOf(() => translate([m]))
    expect(result.declarations.get("v:p.ts#f")).toMatchObject({ status: "refused", code: "TSL-E599" })
    expect((defects[0]!.error as Error).message).toMatch(/internal error: NumOp bogus/)
  })
  it("a call of a function the program does not contain is the caller's TSL-E507", () => {
    const m = moduleOf("p.ts", { functions: [functionOf("p.ts", "f", { result: NUM, body: ret(callv("gone", [lit(1)])) })] })
    expect(translate([m]).declarations.get("v:p.ts#f")).toMatchObject({ status: "refused", code: "TSL-E507", because: "v:p.ts#gone" })
  })
  it("an argument is converted at its parameter's site", () => {
    const opt = { k: "option", some: NUM, none: "undef" } as TsirType
    const m = moduleOf("p.ts", {
      functions: [
        functionOf("p.ts", "f", { params: { x: opt }, result: NUM, body: ret(lit(1)) }),
        functionOf("p.ts", "g", { result: NUM, body: ret(callv("f", [lit(1)])) }),
      ],
    })
    const text = translate([m]).files["TsLeanCorpus/P.lean"]!
    expect(text).toMatch(/TsLeanCorpus\.P\.f \(some \(TsLean\.JsNum\.int 1\)\)/)
  })
  it("layout and codec-clash refusals are sorted together by module", () => {
    const rec = (path: string) => ({ k: "record", id: `t:${path}#R`, name: "R", fields: [{ name: "n", type: NUM, optional: false }], exact: true }) as unknown as TsirTypeDecl
    const clash = functionOf("a/codec.ts", "enc_Record_R", { result: NUM, body: ret(lit(1)) })
    const t = translate([moduleOf("z/9x.ts"), moduleOf("a.ts", { types: [rec("a.ts")] }), moduleOf("a/codec.ts", { functions: [clash] })])
    expect(t.projectRefusals.map((r) => [r.code, r.module])).toEqual([["TSL-E510", "a/codec.ts"], ["TSL-E510", "z/9x.ts"]])
  })
})

describe("a module with a layout problem is no codec holder", () => {
  it("its codec namespace module is refused for its own layout only", () => {
    const rec = { k: "record", id: "t:9x.ts#R", name: "R", fields: [{ name: "n", type: NUM, optional: false }], exact: true } as unknown as TsirTypeDecl
    const clash = functionOf("9x/codec.ts", "enc_Record_R", { result: NUM, body: ret(lit(1)) })
    const t = translate([moduleOf("9x.ts", { types: [rec] }), moduleOf("9x/codec.ts", { functions: [clash] })])
    expect(t.projectRefusals.map((r) => [r.code, r.module])).toEqual([["TSL-E510", "9x.ts"], ["TSL-E510", "9x/codec.ts"]])
    expect(t.projectRefusals.every((r) => !r.message.includes("the namespace of the codecs"))).toBe(true)
  })
})
