import { readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"
import { withProject } from "../src/project.ts"
import type { TypeAliasDeclaration } from "../src/tsapi.ts"
import { collectTypeDecls, createTypeMapContext, mapType } from "../src/types.ts"

/** T-P6-154: `type M = Maybe<U>` (`type Maybe<T> = T | undefined`) declared the members of `U` a second time, and so did
 * `NonNullable<M>`, `Exclude<M, undefined>` and an alias of any of them, so a value of one was refused where the other was
 * expected (`TSL-E512`). The members of a union decide its declaration, never the way it is written.
 * `packages/translate/test/generic-nil-alias.test.ts` compares the emitted Lean with Node. */

const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/front/test/fixtures/generic-nil-alias"
const INPUT = `${DIR}/input.ts`
const SOURCE = readFileSync(join(REPO, INPUT), "utf8")

const bareName = (name: string): string => name.replace(/-[0-9a-f]{12}$/, "")
/** A type as text: `Opt<U, undef>`; a synthesized name without its digest. */
const shown = (type: TsirType): string =>
  type.k === "ref" ? bareName(type.decl.slice(type.decl.lastIndexOf("#") + 1))
  : type.k === "option" ? `Opt<${shown(type.some)}, ${type.none}>`
  : type.k === "array" ? `${shown(type.elem)}[]`
  : type.k

async function fixture() {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  const module = program.modules.find((m) => m.path === INPUT) as TsirModule
  const parameters = (name: string): readonly string[] => module.functions.find((f) => f.name === name)!.params.map((p) => shown(p.type))
  const fields = (name: string): Record<string, string> => {
    const record = module.types.find((t) => bareName(t.name) === name)
    if (record?.k !== "record") throw new Error(`no record ${name}`)
    return Object.fromEntries(record.fields.map((f) => [f.name, shown(f.type)]))
  }
  const codes = (id: string): readonly string[] => outcomes.find((o) => o.decl === `${id.slice(0, 2)}${INPUT}#${id.slice(2)}`)!.codes
  return { module, parameters, fields, codes }
}

describe("a union is at the declaration of its members, however it is written (T-P6-154)", () => {
  it("through a generic alias of either nil or both, `NoInfer` and an indexed access: an option of the union", async () => {
    const { parameters } = await fixture()
    expect(parameters("nils")).toEqual(["Opt<U, undef>", "Opt<U, null>", "Opt<U, both>", "Opt<U, undef>", "Opt<U, both>"])
  })

  it("with the nils taken away by `NonNullable`, `Exclude`, a conditional of the module or `& {}`: the union", async () => {
    const { parameters, codes } = await fixture()
    expect(parameters("bare")).toEqual(["U", "U", "U", "U"])
    expect(parameters("alone")).toEqual(["Alone", "Opt<Alone, undef>"])
    expect([codes("t:Crossed"), codes("t:Alone")]).toEqual([[], []])
  })

  it("through an alias declared before the union", async () => {
    const { parameters } = await fixture()
    expect(parameters("early")).toEqual(["Opt<U, undef>", "U"])
  })

  it("in place, in an array and in a field", async () => {
    const { parameters, fields } = await fixture()
    expect(parameters("place")).toEqual(["Opt<U, null>", "Opt<U, undef>", "U", "Opt<U, null>[]"])
    expect(fields("RecordU2PlaceU")).toEqual({ u: "Opt<U, undef>", place: "Opt<U, null>", U2: "Opt<UnionOkNo, undef>" })
    expect(fields("UX")).toEqual({ n: "Opt<U, undef>" })
  })

  it("the alias that spells the members declares them, also beside a nil", async () => {
    const { parameters } = await fixture()
    expect(parameters("own")).toEqual(["Opt<Own, undef>", "Own", "Opt<Own, both>"])
    // In parentheses, and after an alias that adds no nil but takes the members from it.
    expect(parameters("group")).toEqual(["Opt<Group, null>", "Group"])
  })

  it("of an instance no alias spells, the alias with no nil declares it, else the first", async () => {
    const { parameters } = await fixture()
    expect(parameters("instance")).toEqual(["Opt<NumRes, undef>", "NumRes", "Opt<NumRes, null>", "NumRes"])
    expect(parameters("flag")).toEqual(["Opt<MaybeFlag, undef>", "Opt<MaybeFlag, null>", "MaybeFlag"])
  })

  it("unions of the same interfaces are one, and a wider one is another", async () => {
    const { parameters, fields } = await fixture()
    expect(parameters("same")).toEqual(["R", "R", "Opt<R, undef>", "Opt<R, null>", "Opt<R, undef>", "Opt<R, null>", "Wide", "Wide", "R"])
    expect(fields("RecordR")).toEqual({ R: "R" })
  })

  it("unions of other type literals of one shape stay two, and each option is of its own", async () => {
    const { parameters } = await fixture()
    expect(parameters("other")).toEqual(["P", "Q", "Opt<Q, null>", "Opt<Q, undef>"])
  })

  it("closes a recursion that is written in place beside a nil", async () => {
    const { parameters, fields } = await fixture()
    expect(parameters("tree")).toEqual(["Tree"])
    expect(fields("TreeX")).toEqual({ n: "Opt<Tree, null>", m: "RecordI" })
    expect(fields("RecordI")).toEqual({ i: "Opt<Tree, undef>" })
  })

  it("a namespace's alias of the same name is not the module's", async () => {
    const { parameters } = await fixture()
    expect(parameters("inner")).toEqual(["Opt<UnionQR, undef>"])
  })

  it("declares each union once", async () => {
    const { module } = await fixture()
    const unions = module.types.filter((t) => t.k === "union").map((t) => bareName(t.name))
    expect([...unions].sort()).toEqual(["Alone", "Group", "MaybeFlag", "NumRes", "Own", "P", "Q", "R", "Tree", "U", "UnionOkNo", "UnionQR", "Wide"])
  })

  it("the statement of the alias that declares a union is its site, and the member nodes are its variants'", async () => {
    const { module } = await fixture()
    const source = (name: string) => {
      const span = module.types.find((t) => t.name === name)!.span!
      return SOURCE.slice(span.start, span.end)
    }
    expect(source("U")).toMatch(/^export type U = /)
    expect(source("UY")).toBe('{ readonly k: "y" }')
    expect(module.types.find((t) => t.name === "R1")!.span!.start).toBeGreaterThan(SOURCE.indexOf("export type R = "))
    expect(source("NumRes")).toBe("export type NumRes = Res<number>")
  })

  it("a context that mapped the union before its collection finds the alias once it is collected", () => {
    withProject({ repoRoot: REPO, tsconfig: `${DIR}/tsconfig.json` }, ({ adapter, sourceFiles }) => {
      const sourceFile = sourceFiles.find((file) => file.fileName.endsWith(INPUT))!
      const ctx = createTypeMapContext({ adapter, sourceFile, sourceFiles, repoRoot: REPO })
      const alias = sourceFile.statements.find((s) => adapter.nodeText(s).startsWith("export type U = ")) as unknown as TypeAliasDeclaration
      const union = () => mapType(ctx, adapter.typeAt(alias.type)!, sourceFile)
      expect(union()).not.toEqual({ k: "ref", decl: `t:${INPUT}#U` })
      collectTypeDecls(ctx, [sourceFile])
      expect(union()).toEqual({ k: "ref", decl: `t:${INPUT}#U` })
      const place = sourceFile.statements.find((s) => adapter.nodeText(s).startsWith("export type EarlyStrip")) as unknown as TypeAliasDeclaration
      expect(mapType(ctx, adapter.typeAt(place.type)!, sourceFile)).toEqual({ k: "ref", decl: `t:${INPUT}#U` })
    })
  })

  it("is refused in every spelling when the union is, for a cycle or for a member", async () => {
    const { module, codes } = await fixture()
    for (const id of ["t:Cycle", "t:MaybeCycle", "v:cycle", "v:cyclePlace", "v:cycleMaybe", "v:cycleBare"]) expect([id, codes(id)]).toEqual([id, ["TSL-E109"]])
    for (const id of ["t:Fails", "t:MaybeFails", "v:fails"]) expect([id, codes(id)]).toEqual([id, ["TSL-E102"]])
    expect(module.types.filter((t) => t.k === "union" && t.name === "Cycle")).toEqual([])
  })
})
