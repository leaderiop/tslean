import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { translate } from "../src/index.ts"
import { lean } from "./support/lean-probe.ts"

/** An alias on a cycle of the declaration graph (T-P0-30). It used to throw
 * `ts-lean internal error: alias … inside a recursive type group` from the
 * emitter. The front-end never produces alias declarations; a foreign TSIR
 * can. Representable case: the members that mention the alias get its target
 * expanded, and the alias is emitted after the block. Alias-only recursion
 * (`type J = ReadonlyArray<J>`) denotes no inductive family: a `TSL-E503`
 * marker comment and an opaque placeholder, never a throw. */
const P = "m.ts"
const id = (name: string): `t:${string}#${string}` => `t:${P}#${name}`
const ref = (name: string): TsirType => ({ k: "ref", decl: id(name) })
const STR: TsirType = { k: "str" }
const array = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: true })
const record = (name: string, fields: readonly [string, TsirType][]): TsirTypeDecl =>
  ({ k: "record", id: id(name), name, fields: fields.map(([n, type]) => ({ name: n, type, optional: false })), exact: true }) as TsirTypeDecl
const alias = (name: string, target: TsirType): TsirTypeDecl => ({ k: "alias", id: id(name), name, target }) as TsirTypeDecl
const mod = (types: readonly TsirTypeDecl[]): TsirModule => ({ path: P, types, functions: [], constants: [], externals: [], assumptions: [] }) as unknown as TsirModule
const text = (types: readonly TsirTypeDecl[]): string => {
  // The module's type namespace block, as `translate()` wrote it (without the header comment).
  const t = translate([mod(types)])
  const identity = t.modules.get(P)!
  const lines = t.files[identity.file]!.split("\n")
  return lines.slice(lines.findIndex((l) => l.startsWith("namespace ")) + 2, lines.indexOf(`end ${identity.lean}`)).join("\n")
}

/** The declarations of `Shapes.lean`, without its header. */
const shapes = (types: readonly TsirTypeDecl[]): string => {
  const file = translate([mod(types)]).files["TsLeanCorpus/Shapes.lean"]!
  return file.slice(file.indexOf("namespace TsLeanCorpus.Shapes"))
}

/** A recursive type has its shape in `Shapes.lean` (T-P6-458). It stays a declaration of its module if it reaches a type with
 * no shape, as `Endless` is: an array of itself and nothing else. */
const ENDLESS = alias("Endless", array(ref("Endless")))

describe("aliases inside a recursive type group (T-P0-30)", () => {
  const tree = record("Tree", [["name", STR], ["kids", ref("Kids")], ["end", ref("Endless")]])
  const kids = alias("Kids", array(ref("Tree")))

  it("expands the alias inside the group and emits it after the block", () => {
    const out = text([ENDLESS, tree, kids])
    // Every reference is qualified by the module's namespace (T-P2-55).
    expect(out.slice(out.indexOf("structure"))).toBe(["structure Record_Tree where", "  name : TsLean.JsString", "  kids : (List TsLeanCorpus.M.Record_Tree)", "  «end» : TsLeanCorpus.M.Alias_Endless", "abbrev Alias_Kids := (List TsLeanCorpus.M.Record_Tree)"].join("\n"))
  })

  it("does not depend on declaration order", () => {
    expect(text([ENDLESS, kids, tree])).toBe(text([ENDLESS, tree, kids]))
  })

  it("an alias in a mutual group of records: the block holds the records only", () => {
    const a = record("A", [["bs", ref("Bs")]])
    const b = record("B", [["a", { k: "option", some: ref("A"), none: "undef" }], ["end", ref("Endless")]])
    const out = text([ENDLESS, a, b, alias("Bs", array(ref("B")))])
    expect(out).toContain("mutual\n  structure Record_A where\n    bs : (List TsLeanCorpus.M.Record_B)\n  structure Record_B where")
    expect(out.endsWith("abbrev Alias_Bs := (List TsLeanCorpus.M.Record_B)")).toBe(true)
    expect(out).not.toContain("Alias_Bs)")
  })

  it("the shape of a group holds what the alias stands for, and the module names the alias beside it", () => {
    const types = [record("A", [["bs", ref("Bs")]]), record("B", [["a", { k: "option", some: ref("A"), none: "undef" }]]), alias("Bs", array(ref("B")))]
    const [a, b] = ["A", "B"].map((name) => new RegExp(`^abbrev Record_${name} := (TsLeanCorpus\\.Shapes\\.(\\w+))$`, "m").exec(text(types))!)
    expect(shapes(types)).toContain(`structure ${a![2]} where\n    bs : (List ${b![1]})\n`)
    expect(shapes(types)).toContain(`structure ${b![2]} where\n    a : (Option ${a![1]})\n`)
    expect(text(types).endsWith("abbrev Alias_Bs := (List TsLeanCorpus.M.Record_B)")).toBe(true)
  })

  it("alias-only recursion is a marker comment and an opaque placeholder, not a throw", () => {
    const out = text([alias("J", array(ref("J")))])
    expect(out).toContain("-- TSL-E503: type alias J is recursive through aliases and containers only")
    expect(out).toContain("opaque Alias_J : Type")
  })

  it("the emitted form type-checks with the real compiler", { timeout: 400000 }, async () => {
    const types = [ENDLESS, tree, kids, record("Wrap", [["kids", ref("Kids")]]), record("Plain", [["name", STR], ["kids", ref("Plains")]]), alias("Plains", array(ref("Plain")))]
    const result = await lean(
      `import TsLean\nopen TsLean\n${shapes(types)}\nnamespace TsLeanCorpus.M\n${text(types)}\nend TsLeanCorpus.M\nopen TsLeanCorpus.M\n#check fun e : Alias_Endless => ({ name := TsLean.JsString.ofUtf16 "r", kids := [], «end» := e } : Record_Tree)\n#check ({ kids := [] } : Record_Wrap)\n#check ({ name := TsLean.JsString.ofUtf16 "r", kids := ([] : Alias_Plains) } : Record_Plain)\n`,
    )
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })
})
