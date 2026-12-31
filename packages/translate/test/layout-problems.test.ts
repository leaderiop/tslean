import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { translate } from "../src/translation.ts"
import { DEFAULT_LEAN_ROOT, leanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"

/** T-NAME-01: the TSL-E510 layout check lives in the translator
 * (`LeanNames.layoutProblems`) and reaches the caller as `projectRefusals`.
 * The message text is user-visible and pinned (the CLI tests); each case here
 * runs through `translate(…, { root })`. */

const mod = (path: string): TsirModule => ({ path, types: [], functions: [], constants: [], externals: [], assumptions: [] }) as unknown as TsirModule
const refusals = (paths: readonly string[], root?: string): string[] =>
  translate(paths.map(mod), root === undefined ? {} : { root }).projectRefusals.map((r) => `${r.module}: ${r.code}: ${r.message}`)

describe("TSL-E510 through translate()", () => {
  it("accepts the layout of ordinary modules, and refuses nothing", () => {
    const translation = translate(["apps/a.ts", "lib/b-c.ts", "x/y/z.ts"].map(mod), { root: DEFAULT_LEAN_ROOT })
    expect(translation.projectRefusals).toEqual([])
    expect([...translation.modules.keys()]).toEqual(["apps/a.ts", "lib/b-c.ts", "x/y/z.ts"])
  })

  it("refuses a module-name component that is not a Lean identifier", () => {
    expect(refusals(["apps/2fa.ts", "../x.ts", "a+b.ts"])).toEqual([
      '../x.ts: TSL-E510: module ../x.ts maps to the Lean module <Root>..X, and "" is not a Lean module name component (a letter, then letters and digits): rename the file',
      'a+b.ts: TSL-E510: module a+b.ts maps to the Lean module <Root>.A+b, and "A+b" is not a Lean module name component (a letter, then letters and digits): rename the file',
      'apps/2fa.ts: TSL-E510: module apps/2fa.ts maps to the Lean module <Root>.Apps.2fa, and "2fa" is not a Lean module name component (a letter, then letters and digits): rename the file',
    ])
  })

  it("gives a keyword of Lean, and a part that the layout has for itself, a `_` (T-P6-325)", () => {
    const lean = (path: string): string => {
      const translation = translate([mod(path)])
      expect(translation.projectRefusals).toEqual([])
      return translation.modules.get(path)!.lean.slice(DEFAULT_LEAN_ROOT.length + 1)
    }
    expect(["lib/type.ts", "prop.ts", "sort/a.ts"].map(lean)).toEqual(["Lib.Type_", "Prop_", "Sort_.A"])
    expect(["external.ts", "shapes.ts", "oracle.ts", "lib/oracle.ts", "oracle/x.ts", "ORACLE.ts", "lib/ORACLE.ts", "SHAPES.ts"].map(lean)).toEqual(
      ["External_", "Shapes_", "Oracle_", "Lib.Oracle_", "Oracle_.X", "ORACLE_", "Lib.ORACLE_", "SHAPES_"])
    // Where the layout has nothing of that name the part stays as it is.
    expect(["lib/shapes.ts", "shapes/a.ts", "external/a.ts", "lib/oracle/x.ts", "types.ts", "shape.ts", "myOracle.ts", "TYPE.ts"].map(lean)).toEqual(
      ["Lib.Shapes", "Shapes.A", "External.A", "Lib.Oracle.X", "Types", "Shape", "MyOracle", "TYPE"])
  })

  it("two files that come to one name are refused, with the `_` too (T-P6-325)", () => {
    // A `_` of the source is left out, so `shapes_.ts` asks for the same name.
    expect(refusals(["shapes.ts", "shapes_.ts"])).toEqual([expect.stringContaining("maps to the Lean module <Root>.Shapes_, as does module shapes.ts")])
    expect(refusals(["shapes.ts", "Shapes.ts"])).toEqual([expect.stringContaining("maps to the Lean module <Root>.Shapes_, as does module Shapes.ts")])
    expect(refusals(["oracle/a.ts", "ORACLE/a.ts"])).toEqual([expect.stringContaining("as does module ORACLE/a.ts")])
  })

  it("gives a part that Lean refuses as a file name a `_`, a folder too, and nothing else (T-P6-731)", () => {
    const lean = (path: string): string => {
      const translation = translate([mod(path)])
      expect(translation.projectRefusals).toEqual([])
      return translation.modules.get(path)!.lean.slice(DEFAULT_LEAN_ROOT.length + 1)
    }
    const numbered = [1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap((n) => [`com${n}`, `lpt${n}`])
    for (const name of ["con", "prn", "aux", "nul", "NUL", ...numbered]) {
      const part = name.charAt(0).toUpperCase() + name.slice(1)
      expect(lean(`${name}.ts`)).toBe(`${part}_`)
      expect(lean(`a/${name}/b.ts`)).toBe(`A.${part}_.B`)
    }
    for (const name of ["com", "com0", "com10", "lpt", "null", "console", "auxiliary", "nul2", "falcon", "menul"]) expect(lean(`${name}.ts`)).toBe(name.charAt(0).toUpperCase() + name.slice(1))
    expect(translate([mod("aux.ts")]).modules.get("aux.ts")!.file).toBe(`${DEFAULT_LEAN_ROOT}/Aux_.lean`)
    // `nul_.ts` has the same name as `nul.ts`: a `_` of the source is left out.
    expect(refusals(["nul.ts", "nul_.ts"])).toEqual([expect.stringContaining("maps to the Lean module <Root>.Nul_, as does module nul.ts")])
    expect(() => translate([mod("a.ts")], { root: "Nul" })).toThrow("the root namespace Nul is a reserved file name")
  })

  it("refuses two modules that map to one Lean module, compared without case", () => {
    expect(refusals(["a-b.ts", "aB.ts", "other.ts"])).toEqual([
      "aB.ts: TSL-E510: module aB.ts maps to the Lean module <Root>.AB, as does module a-b.ts (Lean module and file names are compared without case): rename one of them",
    ])
  })

  it("refuses a component spelled like the root namespace or TsLean (T-P2-55)", () => {
    expect(refusals(["lib/tsLean/jsNum.ts", "tsLeanProject/x.ts", "apps/ok.ts"], "TsLeanProject")).toEqual([
      "lib/tsLean/jsNum.ts: TSL-E510: module lib/tsLean/jsNum.ts maps to the Lean module <Root>.Lib.TsLean.JsNum, whose component TsLean is spelled like the TsLean library: a qualified name TsLean.… (every reference the generated Lean makes) would resolve inside it: rename the file",
      "tsLeanProject/x.ts: TSL-E510: module tsLeanProject/x.ts maps to the Lean module <Root>.TsLeanProject.X, whose component TsLeanProject is spelled like the root namespace: a qualified name TsLeanProject.… (every reference the generated Lean makes) would resolve inside it: rename the file",
    ])
  })

  it("a component spelled like the DEFAULT root is only refused under the default root", () => {
    expect(refusals(["lib/tsLeanCorpus/x.ts"], DEFAULT_LEAN_ROOT)).toHaveLength(1)
    expect(refusals(["lib/tsLeanCorpus/x.ts"], "MyProj")).toEqual([])
  })

  describe("a module <m>/codec.ts against the codecs of <m>.ts (T-VAL-05)", () => {
    const record = (path: string, name = "Record"): unknown => ({ k: "record", id: `t:${path}#${name}`, name, fields: [], exact: true })
    const union = (path: string, name = "U"): unknown => ({ k: "union", id: `t:${path}#${name}`, name, tagField: "_tag", variants: [] })
    const enumeration = (path: string, name = "E"): unknown => ({ k: "enum", id: `t:${path}#${name}`, name, members: [] })
    const alias = (path: string, name = "A"): unknown => ({ k: "alias", id: `t:${path}#${name}`, name, target: { k: "num" } })
    const fn = (path: string, name: string): unknown => ({
      id: `v:${path}#${name}`, name, exported: true, typeParams: [], params: [], result: { k: "num" }, throws: null,
      effects: { mutatesParams: [], mutatesGlobals: false, throws: false, io: false, async: false }, ownership: null, body: [], specs: null,
    })
    const constant = (path: string, name: string): unknown => {
      const span = { file: path, start: 0, end: 0, line: 1, column: 1 }
      return { id: `v:${path}#${name}`, name, exported: true, type: { k: "num" }, value: { k: "lit", value: 0, type: { k: "num" }, span }, span }
    }
    const make = (path: string, parts: { types?: unknown[]; functions?: unknown[]; constants?: unknown[] } = {}): TsirModule =>
      ({ ...mod(path), types: parts.types ?? [], functions: parts.functions ?? [], constants: parts.constants ?? [] }) as unknown as TsirModule
    const run = (modules: readonly TsirModule[]): string[] => translate(modules, { root: DEFAULT_LEAN_ROOT }).projectRefusals.map((r) => `${r.module}: ${r.code}: ${r.message}`)
    const clash = (names: string, holder = "p.ts", path = "p/codec.ts", lean = "P.Codec"): string =>
      `${path}: TSL-E510: module ${path} maps to the Lean module <Root>.${lean}, the namespace of the codecs of module ${holder}, and both define ${names}: rename the file`

    it("refuses a module that defines a name the codecs define, and names it", () => {
      expect(run([make("p.ts", { types: [record("p.ts")] }), make("p/codec.ts", { functions: [fn("p/codec.ts", "enc_Record_R")] })])).toEqual([])
      expect(run([make("p.ts", { types: [record("p.ts")] }), make("p/codec.ts", { functions: [fn("p/codec.ts", "enc_Record_Record")] })])).toEqual([clash("enc_Record_Record")])
      expect(run([make("p.ts", { types: [record("p.ts")] }), make("p/codec.ts", { constants: [constant("p/codec.ts", "dec_Record_Record")] })])).toEqual([clash("dec_Record_Record")])
      // a union's codecs are enc_, dec_ and encS_; the clashing names are listed, sorted
      expect(run([make("p.ts", { types: [union("p.ts")] }), make("p/codec.ts", { functions: [fn("p/codec.ts", "encS_Union_U"), fn("p/codec.ts", "dec_Union_U"), fn("p/codec.ts", "other")] })])).toEqual([clash("dec_Union_U, encS_Union_U")])
      // the module that holds the codecs may be nested and spelled in another case (both are `Lib.P`)
      expect(run([make("lib/P.ts", { types: [record("lib/P.ts")] }), make("lib/p/codec.ts", { functions: [fn("lib/p/codec.ts", "enc_Record_Record")] })])).toEqual([clash("enc_Record_Record", "lib/P.ts", "lib/p/codec.ts", "Lib.P.Codec")])
    })

    it("refuses a clash with the codecs of a recursive record (partial def inside a mutual block)", () => {
      const self = { k: "record", id: "t:p.ts#Node", name: "Node", fields: [{ name: "next", type: { k: "option", some: { k: "ref", decl: "t:p.ts#Node" }, none: "undef" }, optional: false }], exact: true }
      expect(run([make("p.ts", { types: [self] }), make("p/codec.ts", { functions: [fn("p/codec.ts", "dec_Record_Node")] })])).toEqual([clash("dec_Record_Node")])
    })

    it("a declaration spelled like a codec of another record does not clash", () => {
      expect(run([make("p.ts", { types: [record("p.ts")] }), make("p/codec.ts", { functions: [fn("p/codec.ts", "enc_Record_Other"), fn("p/codec.ts", "enc_Union_Record")] })])).toEqual([])
    })

    it("a clash-free pair and a one-sided project are fine, whatever <m>.ts declares", () => {
      expect(run([make("p.ts", { types: [record("p.ts")] }), make("p/codec.ts")])).toEqual([])
      expect(run([make("p.ts", { types: [union("p.ts")] }), make("p/codec.ts")])).toEqual([])
      expect(run([make("p.ts"), make("p/codec.ts", { functions: [fn("p/codec.ts", "enc_Record_Record")] })])).toEqual([])
      expect(run([make("p/codec.ts", { functions: [fn("p/codec.ts", "enc_Record_Record")] })])).toEqual([])
      expect(run([make("p.ts", { types: [record("p.ts")] }), make("q/codec.ts", { functions: [fn("q/codec.ts", "enc_Record_Record")] }), make("codec.ts", { functions: [fn("codec.ts", "enc_Record_Record")] })])).toEqual([])
    })

    it("a holder with only an enum or an alias has no codec, so nothing clashes", () => {
      for (const types of [[enumeration("p.ts")], [alias("p.ts")], [enumeration("p.ts"), alias("p.ts")]]) {
        expect(run([make("p.ts", { types }), make("p/codec.ts", { functions: [fn("p/codec.ts", "enc_Enum_E"), fn("p/codec.ts", "enc_Alias_A"), fn("p/codec.ts", "dec_Enum_E")] })])).toEqual([])
      }
    })

    it("a declaration the codec emitter refuses defines no name, so nothing clashes", () => {
      const refused = { k: "record", id: "t:p.ts#Record", name: "Record\uD800", fields: [], exact: true }
      expect(run([make("p.ts", { types: [refused] }), make("p/codec.ts", { functions: [fn("p/codec.ts", "enc_Record_Recordᵤ" + "D800")] })])).toEqual([])
    })

    it("compares the namespaces exactly: only `Codec` is the codec namespace", () => {
      const clashing = (path: string): readonly TsirModule[] => [make("p.ts", { types: [record("p.ts")] }), make(path, { functions: [fn(path, "enc_Record_Record")] })]
      expect(run(clashing("p/CODEC.ts"))).toEqual([])
      expect(run(clashing("p/codecs.ts"))).toEqual([])
      expect(run(clashing("p/codec/x.ts"))).toEqual([])
      expect(run(clashing("p/Codec.ts"))).toHaveLength(1)
      expect(run(clashing("p/codec.ts"))).toHaveLength(1)
    })

    it("a module with another layout problem gets that one diagnostic, and is not a holder", () => {
      // `p/codec.ts` and `p/Codec.ts` map to one Lean module: the second is the case clash, only that
      const both = run([make("p.ts", { types: [record("p.ts")] }), make("p/Codec.ts", { functions: [fn("p/Codec.ts", "enc_Record_Record")] }), make("p/codec.ts", { functions: [fn("p/codec.ts", "enc_Record_Record")] })])
      expect(both).toHaveLength(2)
      expect(both.filter((l) => l.startsWith("p/Codec.ts:"))).toHaveLength(1)
      expect(both.filter((l) => l.startsWith("p/codec.ts:"))).toHaveLength(1)
      expect(both.some((l) => l.includes("Lean module and file names are compared without case"))).toBe(true)
      // a holder refused by the layout holds no codecs the other could clash with
      const holderRefused = run([make("P.ts"), make("p.ts", { types: [record("p.ts")] }), make("p/codec.ts", { functions: [fn("p/codec.ts", "enc_Record_Record")] })])
      expect(holderRefused).toHaveLength(1)
      expect(holderRefused[0]).toContain("p.ts: TSL-E510")
    })

    it("sorts the problems by module across the two kinds", () => {
      const lines = run([
        make("z.ts", { types: [record("z.ts")] }),
        make("z/codec.ts", { functions: [fn("z/codec.ts", "enc_Record_Record")] }),
        make("m/2fa.ts"),
        make("a.ts", { types: [union("a.ts")] }),
        make("a/codec.ts", { functions: [fn("a/codec.ts", "dec_Union_U")] }),
      ])
      expect(lines.map((l) => l.slice(0, l.indexOf(":")))).toEqual(["a/codec.ts", "m/2fa.ts", "z/codec.ts"])
    })
  })

  it("translates nothing for a project the layout refuses", () => {
    const translation = translate(["apps/ok.ts", "apps/2fa.ts"].map(mod), { root: DEFAULT_LEAN_ROOT })
    expect(translation.projectRefusals).toHaveLength(1)
    expect([...translation.modules]).toEqual([])
    expect(translation.files).toEqual({})
    expect([...translation.declarations]).toEqual([])
  })

  it("is the same list from the names alone, one per module involved, sorted by path", () => {
    const problems = leanNames(indexProgram(["z/2.ts", "a/1.ts"].map(mod)), DEFAULT_LEAN_ROOT).layoutProblems()
    expect(problems.map((p) => p.module)).toEqual(["a/1.ts", "z/2.ts"])
    expect(problems.every((p) => p.code === "TSL-E510")).toBe(true)
  })

  it("reports a type-only import cycle as TSL-E511 when the layout holds", () => {
    const record = (path: string, name: string, other: string): unknown =>
      ({ k: "record", id: `t:${path}#${name}`, name, fields: [{ name: "next", type: { k: "option", some: { k: "ref", decl: other }, none: "undef" }, optional: false }], exact: true })
    const withTypes = (path: string, types: unknown[]): TsirModule => ({ ...mod(path), types }) as unknown as TsirModule
    const modules = [withTypes("apps/ca.ts", [record("apps/ca.ts", "P", "t:apps/cb.ts#Q")]), withTypes("apps/cb.ts", [record("apps/cb.ts", "Q", "t:apps/ca.ts#P")])]
    const translation = translate(modules, { root: DEFAULT_LEAN_ROOT })
    expect(translation.projectRefusals.map((r) => [r.code, r.module])).toEqual([["TSL-E511", "apps/ca.ts"], ["TSL-E511", "apps/cb.ts"]])
    expect(translation.projectRefusals[0]!.message).toBe("module apps/ca.ts is on an import cycle through type declarations (apps/ca.ts → apps/cb.ts → apps/ca.ts); a Lean import cannot be cyclic: declare the types the modules share in one of them")
  })
})
