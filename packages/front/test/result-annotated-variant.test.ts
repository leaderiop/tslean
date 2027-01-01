import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { extractProgram, extractTypeValid } from "../src/extract.ts"
import { probeNativeReads } from "../src/tsapi.ts"
import { memoInTests } from "./support/extract-cache.ts"
import { closeKeptChecker, onKeptChecker } from "./support/kept-checker.ts"
import { wholeStack } from "./support/whole-stack.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-208: a type is at one record, whichever place names it and whatever is declared first. An alias that is a member of a union
 * had a record of its own, with the tag, where a value of the same type was at the variant; so had every object type read while the
 * union, or the interface, with its fields was not mapped yet. `packages/translate/test/result-annotated-variant.test.ts` compares
 * the emitted Lean with Node. */

const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/front/test/fixtures/result-annotated-variant"
afterAll(closeKeptChecker)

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
    diagnostics: program.diagnostics,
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

  /** Modules by their declarations: each is extracted with the declarations in every order that keeps the order of the unions, which
   * decides the union of a shared member. `records` is where each type is, whatever the order; a type not listed is refused. */
  const ORDERS: readonly { readonly name: string; readonly types: Readonly<Record<string, string>>; readonly records: Readonly<Record<string, string>> }[] = [
    {
      name: "a list of the union",
      types: { Forest: "{ readonly trees: readonly Tree[] }", Leaf: '{ readonly k: "leaf"; readonly n: number }', Fork: '{ readonly k: "fork"; readonly left: Leaf }', Tree: "Fork | Leaf" },
      records: { Forest: "RecordTrees-…", Leaf: "TreeLeaf", Fork: "TreeFork", Tree: "Tree" },
    },
    {
      name: "an object that a member holds, with another member in it",
      types: { Kids: "{ readonly kids: readonly Leaf[]; readonly label: string }", Tree: "Leaf | Branch", Branch: '{ readonly k: "b"; readonly node: Kids }', Leaf: '{ readonly k: "l"; readonly n: number }' },
      records: { Kids: "RecordKidsLabel-…", Tree: "Tree", Branch: "TreeB", Leaf: "TreeL" },
    },
    {
      name: "the same in a type literal",
      types: { Doc: "{ readonly head: { readonly first: Leaf } }", Tree: "Leaf | Branch", Branch: '{ readonly k: "b"; readonly doc: Doc }', Leaf: '{ readonly k: "l"; readonly n: number }' },
      records: { Doc: "RecordHead-…", Tree: "Tree", Branch: "TreeB", Leaf: "TreeL" },
    },
    {
      name: "an object that a member holds, with the union in it",
      types: { Spot: "{ readonly of: Tree }", Tree: "Leaf | Pin", Pin: '{ readonly k: "p"; readonly spot: Spot }', Leaf: '{ readonly k: "l"; readonly n: number }' },
      records: { Spot: "RecordOf-…", Tree: "Tree", Pin: "TreeP", Leaf: "TreeL" },
    },
    {
      name: "an object between two unions",
      types: { Step: '{ readonly k: "step"; readonly n: number }', Move: '{ readonly k: "move"; readonly by: { readonly step: Step } }', Action: 'Move | { readonly k: "stop" }', Plan: 'Step | Move | { readonly k: "none" }' },
      records: { Step: "PlanStep", Move: "ActionMove", Action: "Action", Plan: "Plan" },
    },
    {
      name: "a union that takes its members from another",
      types: { Held: "{ readonly a: A }", A: '{ readonly k: "a"; readonly n: number }', Some: 'Exclude<Every, { readonly k: "c" }>', Every: 'A | { readonly k: "b"; readonly held: Held } | { readonly k: "c" }' },
      records: { Held: "RecordA-…", A: "SomeA", Some: "Some", Every: "Every" },
    },
    {
      name: "a member of a union refused for a field, and of the next",
      types: { Held: "{ readonly a: A }", Lists: "readonly Bad[]", A: '{ readonly k: "a"; readonly n: number }', Bad: 'A | { readonly k: "x"; readonly s: symbol }', Good: 'A | { readonly k: "g"; readonly held: Held }' },
      records: { Held: "RecordA-…", A: "GoodA", Good: "Good" },
    },
    {
      name: "a member of a union refused for a cycle, and of the next",
      types: { Lists: "readonly Bad[]", A: '{ readonly k: "a"; readonly n: number }', Bad: 'A | { readonly k: "x"; readonly m: ReadonlyMap<string, Bad> }', Good: 'A | { readonly k: "g" }' },
      records: { A: "GoodA", Good: "Good" },
    },
    {
      name: "two tags that spell one name",
      types: { Lower: '{ readonly k: "a"; readonly n: number }', Upper: '{ readonly k: "A"; readonly s: string }', Both: "Lower | Upper", Turned: 'Exclude<Upper | Lower | { readonly k: "c" }, { readonly k: "b" }>' },
      records: { Lower: "BothA", Upper: "BothA-…", Both: "Both", Turned: "Turned" },
    },
    {
      name: "the same, in a union that takes them from another",
      types: { Big: '{ readonly k: "A"; readonly s: string }', Small: '{ readonly k: "a"; readonly n: number }', Turned: 'Exclude<Both, { readonly k: "c" }>', Both: 'Big | Small | { readonly k: "c" }' },
      records: { Small: "TurnedA", Big: "TurnedA-…", Turned: "Turned", Both: "Both" },
    },
    {
      name: "an alias that adds a nil to a union names no variant",
      types: { T: "Pair | undefined", Pair: '{ readonly k: "rA" } | { readonly k: "b" }', TR: 'A | { readonly k: "c" }', A: '{ readonly k: "a"; readonly n: number }' },
      records: { T: "Pair?", Pair: "Pair", TR: "TR", A: "TRA" },
    },
    {
      name: "a named member of a union, and an alias before it that adds a nil",
      types: { Maybe: "Pair | undefined", A: '{ readonly k: "a"; readonly n: number }', Pair: 'A | { readonly k: "b" }' },
      records: { Maybe: "Pair?", A: "PairA", Pair: "Pair" },
    },
    {
      name: "a variant whose name a refused union had taken",
      types: { T: '{ readonly k: "rA"; readonly s: symbol } | { readonly k: "b" }', A: '{ readonly k: "a"; readonly n: number }', TR: 'A | { readonly k: "c" }' },
      records: { A: "TRA", TR: "TR" },
    },
    {
      name: "a union whose tags are of two kinds has no variants",
      types: { Mixed: 'A | { readonly kind: true; readonly s: string }', A: '{ readonly kind: "a"; readonly n: number }' },
      records: { A: "RecordA-…" },
    },
    {
      name: "an instantiation that holds a refused union",
      types: { A: '{ readonly k: "a"; readonly v: Box<Bad> }', Bad: 'A | { readonly k: "x"; readonly m: ReadonlyMap<string, Bad> }', Plain: "{ readonly n: number }", "Box<T>": "{ readonly v: T }" },
      records: { Plain: "RecordN-…" },
    },
  ]

  /** Every order of `names` that keeps the order of those that `kept` holds. */
  function orders(names: readonly string[], kept: ReadonlySet<string>): readonly (readonly string[])[] {
    if (names.length === 0) return [[]]
    const first = names.find((name) => kept.has(name))
    return names.filter((name) => !kept.has(name) || name === first).flatMap((name) => orders(names.filter((other) => other !== name), kept).map((rest) => [name, ...rest]))
  }

  it("in every order of the declarations, a parameter and a result are at one record, the variant of the first union with the member", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tslean-one-record-"))
    try {
      const files: { readonly file: string; readonly row: (typeof ORDERS)[number] }[] = []
      for (const [index, row] of ORDERS.entries()) {
        const names = Object.keys(row.types)
        const unions = new Set(names.filter((name) => / \| |^Exclude</.test(row.types[name]!)))
        for (const [place, order] of orders(names, unions).entries()) {
          const file = `r${index}o${place}.ts`
          const uses = names.filter((name) => !name.includes("<")).map((name) => `export function of${name}(x: ${name}): ${name} { return x }`)
          writeFileSync(join(dir, file), [...order.map((name) => (name.includes("<") ? `interface ${name} ${row.types[name]}` : `type ${name} = ${row.types[name]}`)), ...uses].join("\n"))
          files.push({ file, row })
        }
      }
      expect(files).toHaveLength(5 * 24 + 5 * 12 + 60 + 4 + 2 * 3 + 2)
      writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { strict: true, noEmit: true, target: "es2022", module: "nodenext", moduleResolution: "nodenext", types: [] }, files: files.map(({ file }) => file) }))
      const { program, outcomes } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
      const modules = new Map(program.modules.map((m) => [m.path, m]))
      for (const { file, row } of files) {
        const module = modules.get(file)!
        const at = `${row.name}: ${file}`
        for (const f of module.functions) expect(f.result, `${at} ${f.name}`).toEqual(f.params[0]!.type)
        expect(Object.fromEntries(module.functions.map((f) => [f.name.slice(2), shown(f.result)])), at).toEqual(row.records)
        const refused = outcomes.filter((o) => o.decl.startsWith(`t:${file}#`) && o.codes.length > 0).map((o) => o.decl.slice(o.decl.indexOf("#") + 1))
        expect(refused.sort(), at).toEqual(Object.keys(row.types).filter((name) => !name.includes("<") && !(name in row.records)).sort())
        const ids = new Set<string>(module.types.map((t) => t.id))
        expect([...JSON.stringify([module.types, module.functions]).matchAll(/"k":"ref","decl":"([^"]+)"/g)].map((m) => m[1]!).filter((id) => !ids.has(id)), at).toEqual([])
        declared(module)
      }
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it("a refused union has no variants, and an accessor is refused in a member of a union as in any record", async () => {
    const module = await moduleOf("refused.ts")
    expect(signatures(module)).toEqual({ kept: "RecordR-… -> RecordR-…", shaped: "RecordAt-… -> RecordR-…", cell: "RecordCell-… -> num" })
    // The members are at records of their own that leave the tag out, as in a module that has not the union (T-P6-279): each says its tag
    // itself.
    expect(declared(module)).toMatchObject({ "RecordAt-…": "at: RecordR-…", "RecordR-…": "n: num", "RecordCell-…": "v: num" })
    expect(module.types.flatMap((t) => (t.k === "record" && t.constants !== undefined && t.name.startsWith("Record") ? [[t.name.replace(/-.*/, ""), t.constants]] : []))).toEqual([
      ["RecordR", [{ name: "k", value: "r" }]],
      ["RecordCell", [{ name: "k", value: "cell" }]],
    ])
    expect(Object.keys(declared(module))).not.toContain("Bad")
    expect(signatures(await moduleOf("refused-member.ts"))).toEqual({ kept: "RecordR-… -> RecordR-…" })
    // The alias `Got` is not refused: a literal with a member that is no property is mapped where it is used. The union `Gets` of it is (T-P6-811).
    expect((await fixture()).refused.filter((r) => r.startsWith("refused")).sort()).toEqual(["refused-member.ts#Bad TSL-E109", "refused.ts#Bad TSL-E109", "refused.ts#Cells TSL-E102", "refused.ts#Gets TSL-E310", "refused.ts#HoldsCells TSL-E102", "refused.ts#bad TSL-E109", "refused.ts#cells TSL-E102", "refused.ts#got TSL-E310", "refused.ts#lone TSL-E310"])
    // A use of a refused union is refused where it is written, with the union's own cause.
    const cells = (await fixture()).diagnostics.filter((d) => d.span.file.endsWith("/refused.ts") && d.code === "TSL-E102").map((d) => `${d.span.line} ${d.message.slice(0, d.message.indexOf(", member"))}`)
    expect(cells.sort()).toEqual(["17 union Cells is refused", "18 interface HoldsCells is refused, field cells: union Cells is refused", "20 union Cells is refused"])
  })

  it("whichever read of the collection panics, once, no record is at a declaration that is set aside", async () => {
    /** Extract the module with one panic, at the `n`-th read of a property's type by the collection (0: none). */
    const extractWithPanic = async (n: number) => {
      let reads = 0
      probeNativeReads(() => {
        // For speed only: after the panic no other read can be the `n`-th.
        if (n > 0 && reads === n) return
        const stack = wholeStack()
        if (!stack.includes("collectTypeDeclsOnce") || !/at (?:Object\.)?typeOfSymbol /.test(stack)) return
        if (++reads === n) throw new Error("injected checker panic")
      })
      try {
        return { extraction: await onKeptChecker(() => extractProgram(`${DIR}/set-aside/tsconfig.json`, { repoRoot: REPO })), reads }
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
