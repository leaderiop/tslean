import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { extractProgram, extractTypeValid } from "../src/extract.ts"
import { probeNativeReads } from "../src/tsapi.ts"
import { memoInTests } from "./support/extract-cache.ts"

/** T-P6-208: a type is at one record, whichever place names it and whatever is declared first. An alias that is a member of a union
 * had a record of its own, with the tag, where a value of the same type was at the variant; so had every object type read while the
 * union, or the interface, with its fields was not mapped yet. `packages/translate/test/result-annotated-variant.test.ts` compares
 * the emitted Lean with Node. */

const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/front/test/fixtures/result-annotated-variant"

/** A type as text: a declaration by its name, `T?` for an option, `T[]` for a list. */
function shown(type: TsirType): string {
  switch (type.k) {
    case "ref": return type.decl.slice(type.decl.indexOf("#") + 1).replace(/-[0-9a-f]{12}$/, "-…")
    case "option": return `${shown(type.some)}?`
    case "array": return `${shown(type.elem)}[]`
    case "map": return `Map<${shown(type.value)}>`
    case "fn": return `(${type.params.map(shown).join()}) => ${shown(type.result)}`
    default: return type.k
  }
}

const fixture = memoInTests(async () => {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  return {
    modules: new Map(program.modules.map((m) => [m.path.slice(DIR.length + 1), m])),
    refused: outcomes.filter((o) => o.codes.length > 0).map((o) => `${o.decl.slice(o.decl.lastIndexOf("/") + 1)} ${o.codes.join()}`),
  }
})

const moduleOf = async (file: string): Promise<TsirModule> => (await fixture()).modules.get(file)!

/** The signature of each function of a module. */
const signatures = (module: TsirModule): Record<string, string> =>
  Object.fromEntries(module.functions.map((f) => [f.name, `${f.params.map((p) => shown(p.type)).join()} -> ${shown(f.result)}`]))

/** The fields of each record, and the variants of each union, of a module. Two records with one readable name are an error: a type
 * would be at both. */
function declared(module: TsirModule): Record<string, string> {
  const rows = module.types.flatMap((t) => {
    const name = shown({ k: "ref", decl: t.id })
    if (t.k === "record") return [[name, t.fields.map((f) => `${f.name}: ${shown(f.type)}`).join("; ")] as const]
    return t.k === "union" ? [[name, t.variants.map((v) => shown({ k: "ref", decl: v.record })).join(" | ")] as const] : []
  })
  const table = Object.fromEntries(rows)
  expect(Object.keys(table)).toHaveLength(rows.length)
  return table
}

describe("a type is at one record (T-P6-208)", () => {
  it.each(["alias-first.ts", "union-first.ts"])("a variant named by its alias, at every place: %s", async (file) => {
    const module = await moduleOf(file)
    expect(signatures(module)).toEqual({
      result: "num -> UUA",
      parameter: "UUA -> num",
      cast: "UU -> UUA",
      list: "num -> UUA[]",
      option: "num -> UUA?",
      promise: "num -> UUA",
      map: "num -> Map<UUA>",
      lambda: "(num) => UUA -> UUA",
      field: "RecordManyOne-… -> UUA",
      "Maker.constructor": "num -> Maker",
      "Maker.make": "Maker,num -> UUA",
    })
    expect(module.constants.map((c) => [c.name, shown(c.type)])).toEqual([["constant", "UUA"]])
    expect(declared(module)).toEqual({ UU: "UUA | UUB", UUA: "n: num", UUB: "s: str", "RecordManyOne-…": "one: UUA; many: UUA[]", Maker: "by: num" })
  })

  it("members that name each other, or themselves, while their union maps", async () => {
    const module = await moduleOf("members.ts")
    expect(declared(module)).toEqual({
      Tree: "TreeFork | TreeLeaf",
      TreeFork: "left: TreeLeaf; rest: Tree; over: TreeFork?",
      TreeLeaf: "v: num",
      Order: "OrderEarly | OrderLate",
      OrderEarly: "late: OrderLate",
      OrderLate: "n: num",
    })
    expect(signatures(module)).toEqual({ leaf: "TreeLeaf -> TreeLeaf", fork: "TreeFork -> TreeLeaf", over: "TreeFork -> TreeFork?", early: "OrderEarly -> OrderLate" })
  })

  it("a member of two unions is at the first in the source, and one with the fields of another union's member at its own", async () => {
    const module = await moduleOf("shared.ts")
    expect(signatures(module)).toEqual({ shared: "FirstS -> FirstS", heldS: "RecordOwnS-… -> FirstS", own: "ItsO -> ItsO", heldOwn: "RecordOwnS-… -> ItsO" })
    expect(declared(module)["RecordOwnS-…"]).toBe("s: FirstS; own: ItsO")
  })

  it("a union that takes its members from another declares them, before it is mapped too", async () => {
    const module = await moduleOf("derived.ts")
    expect(signatures(module)).toEqual({ a: "SomeA -> SomeA", heldA: "RecordA-… -> SomeA" })
    expect(declared(module)["RecordA-…"]).toBe("a: SomeA")
  })

  it("an object type with the fields of a variant or of an interface is that declaration, however late it is mapped", async () => {
    const module = await moduleOf("shapes.ts")
    expect(declared(module)).toEqual({
      Inner: "InnerC | InnerA | InnerB",
      InnerC: "o: InnerA",
      InnerA: "x: InnerB",
      InnerB: "n: num",
      Holder: "p: Named",
      Named: "m: num",
      Boxed: "BoxedQ | BoxedP",
      BoxedQ: "b: BoxedP",
      BoxedP: "v: num",
      "RecordB-…": "b: BoxedP",
      Plain: "w: num",
      Wrap__num: "w: num",
      "RecordIn-…": "in: Wrap__num",
    })
    expect(signatures(module)).toMatchObject({ holder: "Holder -> Named", point: "Named -> Named", points: "Named -> Named[]", box: "RecordB-… -> BoxedP", wrap: "Wrap__num -> Plain", heldWrap: "RecordIn-… -> Wrap__num" })
  })

  it("a data class of another module is the variant, and a member it does not declare stays refused", async () => {
    expect(signatures(await moduleOf("data-class.ts"))).toEqual({ id: "FailureGone -> num", failure: "Failure -> str" })
    expect((await fixture()).refused).toContain("data-class.ts#message TSL-E401")
  })

  it("a refused union has no variants, and an accessor is refused in a member of a union as in any record", async () => {
    const module = await moduleOf("refused.ts")
    expect(signatures(module)).toEqual({ kept: "RecordKN-… -> RecordKN-…", shaped: "RecordAt-… -> RecordKN-…" })
    expect(declared(module)["RecordAt-…"]).toBe("at: RecordKN-…")
    expect(signatures(await moduleOf("refused-member.ts"))).toEqual({ kept: "RecordKN-… -> RecordKN-…" })
    // The alias `Got` is not refused: a literal with a member that is no property is mapped where it is used.
    expect((await fixture()).refused.filter((r) => r.startsWith("refused")).sort()).toEqual(["refused-member.ts#Bad TSL-E109", "refused.ts#Bad TSL-E109", "refused.ts#bad TSL-E109", "refused.ts#got TSL-E310", "refused.ts#lone TSL-E310"])
  })

  it("whichever read of the collection panics, once, no record is at a declaration that is set aside", async () => {
    /** Extract the module with one panic, at the `n`-th read of a property's type by the collection (0: none). */
    const extractWithPanic = async (n: number) => {
      let reads = 0
      probeNativeReads(() => {
        const stack = new Error().stack ?? ""
        if (!stack.includes("collectTypeDeclsOnce") || !/at (?:Object\.)?typeOfSymbol /.test(stack)) return
        if (++reads === n) throw new Error("injected checker panic")
      })
      try {
        return { extraction: await extractProgram(`${DIR}/set-aside/tsconfig.json`, { repoRoot: REPO }), reads }
      } finally {
        probeNativeReads(undefined)
      }
    }
    const { reads } = await extractWithPanic(0)
    const asides = new Set<string>()
    for (let n = 1; n <= reads; n++) {
      const { extraction } = await extractWithPanic(n)
      const module = extraction.program.modules[0]!
      const declaredIds = new Set<string>(module.types.map((t) => t.id))
      const named = [...JSON.stringify([module.types, module.functions]).matchAll(/"k":"ref","decl":"([^"]+)"/g)].map((m) => m[1]!)
      expect(named.filter((id) => !declaredIds.has(id)), `read ${n}`).toEqual([])
      for (const d of extraction.program.diagnostics) if (d.code === "TSL-E241") asides.add(/type declaration (\w+)/.exec(d.message)?.[1] ?? "")
    }
    expect([...asides].sort()).toEqual(["At", "Either", "Named", "Point"])
  })
})
