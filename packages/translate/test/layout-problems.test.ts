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
      '../x.ts: TSL-E510: module ../x.ts maps to the Lean module <Root>..X, and "" is not a Lean module name component (a letter, then letters and digits; not a keyword): rename the file',
      'a+b.ts: TSL-E510: module a+b.ts maps to the Lean module <Root>.A+b, and "A+b" is not a Lean module name component (a letter, then letters and digits; not a keyword): rename the file',
      'apps/2fa.ts: TSL-E510: module apps/2fa.ts maps to the Lean module <Root>.Apps.2fa, and "2fa" is not a Lean module name component (a letter, then letters and digits; not a keyword): rename the file',
    ])
  })

  it("refuses a component that is a Lean keyword", () => {
    expect(refusals(["lib/type.ts", "prop.ts"])).toEqual([
      'lib/type.ts: TSL-E510: module lib/type.ts maps to the Lean module <Root>.Lib.Type, and "Type" is not a Lean module name component (a letter, then letters and digits; not a keyword): rename the file',
      'prop.ts: TSL-E510: module prop.ts maps to the Lean module <Root>.Prop, and "Prop" is not a Lean module name component (a letter, then letters and digits; not a keyword): rename the file',
    ])
  })

  it("refuses the modules the layout reserves: External, Shapes, the Oracle root and <M>.Oracle", () => {
    const reserved = "which the generated layout reserves (<Root>.External, <Root>.Shapes, <Root>.Oracle, <Root>.<M>.Oracle): rename the file"
    expect(refusals(["external.ts", "shapes.ts", "oracle.ts", "lib/oracle.ts", "oracle/x.ts"])).toEqual(
      ["external.ts:External", "lib/oracle.ts:Lib.Oracle", "oracle.ts:Oracle", "oracle/x.ts:Oracle.X", "shapes.ts:Shapes"].map((s) => {
        const [path, lean] = s.split(":")
        return `${path}: TSL-E510: module ${path} maps to the Lean module <Root>.${lean}, ${reserved}`
      }),
    )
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

  it("refuses a module <m>/codec.ts whose Lean namespace is that of the codecs of <m>.ts (T-VAL-05: both would define <Root>.<M>.Codec.enc_Record_R)", () => {
    const record = (path: string): unknown => ({ k: "record", id: `t:${path}#Record`, name: "Record", fields: [], exact: true })
    const union = (path: string): unknown => ({ k: "union", id: `t:${path}#U`, name: "U", tagField: "_tag", variants: [] })
    const withTypes = (path: string, types: unknown[]): TsirModule => ({ ...mod(path), types }) as unknown as TsirModule
    const message = "module p/codec.ts maps to the Lean module <Root>.P.Codec, the namespace of the record and union codecs of module p.ts: a declaration of the two could take one Lean name: rename the file"
    const run = (modules: readonly TsirModule[]): string[] => translate(modules, { root: DEFAULT_LEAN_ROOT }).projectRefusals.map((r) => `${r.module}: ${r.code}: ${r.message}`)
    expect(run([withTypes("p.ts", [record("p.ts")]), mod("p/codec.ts")])).toEqual([`p/codec.ts: TSL-E510: ${message}`])
    expect(run([withTypes("p.ts", [union("p.ts")]), mod("p/codec.ts")])).toEqual([`p/codec.ts: TSL-E510: ${message}`])
    // the module that holds the codecs may be spelled in any case, and be nested
    expect(run([withTypes("lib/P.ts", [record("lib/P.ts")]), mod("lib/p/codec.ts")])).toHaveLength(1)
    // no record or union in <m>.ts: no codec namespace, no clash; and an unrelated `codec.ts`
    expect(run([mod("p.ts"), mod("p/codec.ts")])).toEqual([])
    expect(run([withTypes("p.ts", [record("p.ts")]), mod("q/codec.ts"), mod("codec.ts")])).toEqual([])
    // the one-sided project (only <m>/codec.ts) is fine
    expect(run([mod("p/codec.ts")])).toEqual([])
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
