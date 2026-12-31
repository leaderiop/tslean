import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"

/** T-P6-139: an alias whose target is a tagged union and `undefined`, `null` or both (`type Opt = U | undefined`) was typed as
 * a reference to a declaration that holds the members without the nils, so `v === undefined` was `false` in Lean. The alias is
 * an option of the union: of the aliased union when it only adds a nil to it, of its own declaration when it spells members.
 * `packages/translate/test/nilable-union-alias.test.ts` compares the emitted Lean with Node. */

const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/front/test/fixtures/nilable-union-alias"
const INPUT = `${DIR}/input.ts`

async function fixture() {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  const module = program.modules.find((m) => m.path === INPUT) as TsirModule
  /** A type as text: `Opt<U, undef>`; a synthesized name without its digest. */
  const shown = (type: TsirType): string =>
    type.k === "ref" ? type.decl.slice(type.decl.lastIndexOf("#") + 1).replace(/-[0-9a-f]{12}$/, "")
    : type.k === "option" ? `Opt<${shown(type.some)}, ${type.none}>`
    : type.k === "array" ? `${shown(type.elem)}[]`
    : type.k
  const parameter = (name: string): string => shown(module.functions.find((f) => f.name === name)!.params[0]!.type)
  const fields = (name: string): Record<string, string> => {
    const record = module.types.find((t) => t.name.replace(/-[0-9a-f]{12}$/, "") === name)
    if (record?.k !== "record") throw new Error(`no record ${name}`)
    return Object.fromEntries(record.fields.map((f) => [f.name, shown(f.type)]))
  }
  const codes = (id: string): readonly string[] => outcomes.find((o) => o.decl === `${id.slice(0, 2)}${INPUT}#${id.slice(2)}`)!.codes
  return { module, parameter, fields, codes }
}

describe("an alias of a tagged union with a nil (T-P6-139)", () => {
  it("is an option of the union it adds the nil to, with the nils of the whole type", async () => {
    const { parameter } = await fixture()
    expect(Object.fromEntries(["opt", "place", "paren", "again", "plain"].map((n) => [n, parameter(n)]))).toEqual({
      opt: "Opt<U, undef>",
      place: "Opt<U, undef>",
      paren: "Opt<U, both>",
      again: "Opt<U, both>",
      plain: "U",
    })
  })

  it("is an option of its own declaration when it spells members, also through another alias and an array", async () => {
    const { parameter } = await fixture()
    expect(Object.fromEntries(["own", "ownAlias", "many", "more", "flag"].map((n) => [n, parameter(n)]))).toEqual({
      own: "Opt<Own, null>",
      ownAlias: "Opt<Own, null>",
      many: "Opt<Own, null>[]",
      more: "Opt<More, both>",
      flag: "Opt<Flag, undef>",
    })
  })

  it("keeps the option in a field: of a record declared earlier, and of the union itself", async () => {
    const { fields } = await fixture()
    expect(fields("RecordOOwnPlace")).toEqual({ o: "Opt<U, undef>", own: "Opt<Own, null>", place: "Opt<U, undef>" })
    expect(fields("RecordNullTwiceOwnUndefTwice")).toEqual({ own: "Opt<Own, null>", undefTwice: "Opt<U, both>", nullTwice: "Opt<U, both>" })
    expect(fields("OwnY")).toEqual({ next: "Opt<Own, null>" })
  })

  it("keeps the option in an optional field of the alias itself, with both nils where it also admits `null` (T-P6-766)", async () => {
    const { parameter, module, codes, fields } = await fixture()
    expect(parameter("skip")).toBe("Opt<Skip, undef>")
    const record = module.types.find((t) => t.name === "SkipX")
    if (record?.k !== "record") throw new Error("no record SkipX")
    const self = { k: "option", some: { k: "ref", decl: `t:${INPUT}#Skip` }, none: "undef" }
    expect(record.fields).toEqual(["n", "m", "u"].map((name) => ({ name, type: self, optional: true, admitsUndefined: true })))
    expect([fields("PingX"), fields("PongX"), fields("RecordDeep")]).toEqual([{ n: "Opt<Pong, undef>" }, { n: "Opt<Ping, undef>" }, { deep: "Opt<Deep, undef>" }])
    expect(fields("Flat")).toEqual({ num: "num", u: "Opt<U, undef>", must: "Opt<num, undef>" })
    expect(parameter("skipNext")).toBe("Opt<Skip, undef>")
    for (const id of ["t:SkipNull", "v:skipNull", "t:SkipBoth", "v:skipBoth"]) expect([id, codes(id)]).toEqual([id, []])
    expect([fields("SkipNullX"), fields("SkipBothX")]).toEqual([{ n: "Opt<SkipNull, both>" }, { n: "Opt<SkipBoth, both>" }])
  })

  it("maps an optional field at an alias of `undefined` and a named type to that name", async () => {
    const { parameter, codes, fields } = await fixture()
    for (const id of ["t:Self", "v:self", "t:Whole", "v:whole"]) expect([id, codes(id)]).toEqual([id, []])
    expect([parameter("self"), parameter("whole")]).toEqual(["Self", "Whole"])
    expect([fields("SelfX"), fields("WholeX")]).toEqual([{ n: "Opt<Self, undef>" }, { n: "Opt<Whole, undef>" }])
  })

  it("maps an optional field at an alias of `undefined` and an enum, or a union mapped before, to its declaration", async () => {
    const { fields } = await fixture()
    expect(fields("Painted")).toEqual({ c: "Opt<Color, undef>", u: "Opt<U, undef>" })
  })

  it("refuses an optional field that holds nothing but `undefined`: without an alias it is stripped", async () => {
    const { codes } = await fixture()
    expect(codes("t:Void")).toEqual(["TSL-E116"])
  })

  it("declares no second union for an alias that only adds a nil", async () => {
    const { module } = await fixture()
    const unions = module.types.filter((t) => t.k === "union").map((t) => t.name.replace(/-[0-9a-f]{12}$/, ""))
    expect(unions.filter((name) => ["Opt", "Paren", "Again", "Early", "place", "UnionAB"].includes(name))).toEqual([])
    expect(unions).toEqual(expect.arrayContaining(["U", "Own", "More", "Flag"]))
  })

  it("keeps two instances of one generic alias apart", async () => {
    const { parameter, fields } = await fixture()
    expect([parameter("numRes"), parameter("strRes")]).toEqual(["Opt<NumRes, undef>", "Opt<StrRes, null>"])
    expect([fields("NumResOk"), fields("StrResOk")]).toEqual([{ v: "num" }, { v: "str" }])
  })

  it("an alias of a function type with a nil is an option of the function", async () => {
    const { parameter } = await fixture()
    expect(parameter("optFn")).toBe("Opt<fn, undef>")
  })

  it("a namespace's alias of the same name is not the module's", async () => {
    const { parameter } = await fixture()
    expect(parameter("inner")).toMatch(/^Opt<(?!U,).*, undef>$/)
    expect(parameter("ofInner")).toMatch(/^Opt<(?!U,).*, undef>$/)
  })

  it("is refused with the union it adds the nil to, or for its own member", async () => {
    const { codes } = await fixture()
    for (const id of ["t:Fails", "t:OptFails", "v:optFails", "t:Bad", "v:bad"]) expect([id, codes(id)]).toEqual([id, ["TSL-E102"]])
  })
})
