import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import { idName } from "@ts-lean/tsir"
import type { TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { FACADE } from "../src/facade.ts"
import { mayBeAList } from "../src/flat-elements.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, derivingInstance, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { resultGuard } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-642: `xs.flat()` keeps an element that is no list. The row of the facade takes a list of lists, so such a call is its receiver; where a list may
 * have the type of the element, nothing says which are lists, and the call is refused. Every function runs in Node and in real Lean. */

const DIR = "packages/translate/test/fixtures/flat-of-no-lists"

describe("`flat()` of a list whose elements are no lists (T-P6-642)", () => {
  it("every function gives what Node gives, and a wrong value is rejected", { timeout: 600000 }, async () => {
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    expect(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/`) && o.status !== "extracted")).toEqual([])
    const mod: TsirModule = program.modules.find((m) => m.path === `${DIR}/input.ts`)!
    const js = (await import(pathToFileURL(join(REPO, `${DIR}/input.ts`)).href)) as Record<string, unknown>
    const text = moduleText(mod).join("\n")
    const probe = (guards: readonly string[]): string => [HEADER([mod]), text, derivingInstance("BEq", ["Record_Point", "Record_ShapeDot", "Record_ShapeNone", "Union_Shape", "Sum_StringOrNumber"], text), `open ${namespacePrefix(mod.path, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")
    const called = mod.functions.filter((f) => f.params.length === 0)
    expect(called).toHaveLength(20)
    const guards = called.map((f) => resultGuard(`${f.name} (ε := Empty)`, (js[f.name] as () => unknown)(), f.result, mod))
    const outcome = await lean(probe(guards), { name: "FlatOfNoLists" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
    const numbers = called.find((f) => f.name === "numbers")!
    expectRejected(await lean(probe([resultGuard("numbers (ε := Empty)", [1, 2.5], numbers.result, mod)]), { name: "FlatOfNoListsControl" }), FALSE_GUARD)
    // Only the lists of lists are taken apart.
    const of = (name: string): string => text.split(/^(?=def )/m).find((d) => d.startsWith(`def ${name} `))!
    expect(called.filter((f) => of(f.name).includes("TsLean.Array.flat")).map((f) => f.name)).toEqual(["deep", "rows", "twice"])
    expect(of("twice").match(/TsLean\.Array\.flat /g)).toHaveLength(1)
  })

  it("an element that may be a list is refused, with the reason", async () => {
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    const refused = [...translate(program.modules).declarations].flatMap(([id, d]) => (d.status === "refused" ? [[idName(id), `${d.code} ${/an element may be (.*?), JavaScript/.exec(d.detail)?.[1]}`] as const] : []))
    const says = Object.fromEntries(refused)
    const unknown = "TSL-E500 a value of a type that the translation does not know"
    expect(says).toEqual({
      long: "TSL-E500 a `Long`, whose required fields every list has", loose: "TSL-E500 a `Loose`, whose required fields every list has",
      afterChain: "TSL-E500 a `Long`, whose required fields every list has", atZero: "TSL-E500 a `AtZero`, whose tag a list may have",
      optionalRows: "TSL-E500 a list", optionalPairs: "TSL-E500 a list", textOrTexts: "TSL-E500 a list", unknownType: unknown,
    })
  })

  it("an alias is what it stands for, and a constant of a record is one of its fields", () => {
    const decls = new Map<string, TsirTypeDecl>([
      { k: "alias", id: "t:p.ts#Rows", name: "Rows", target: { k: "array", elem: { k: "num" }, readonly: true } },
      { k: "alias", id: "t:p.ts#Text", name: "Text", target: { k: "str" } },
      { k: "record", id: "t:p.ts#Tagged", name: "Tagged", exact: true, fields: [], constants: [{ name: "_tag", value: "T" }] },
      { k: "record", id: "t:p.ts#Empty", name: "Empty", exact: true, fields: [] },
    ].map((decl) => [decl.id, decl as unknown as TsirTypeDecl]))
    const why = (name: string): string | undefined => mayBeAList({ k: "ref", decl: `t:p.ts#${name}` } as unknown as TsirType, decls)
    expect(["Rows", "Text", "Tagged", "Empty", "Missing"].map(why)).toEqual(["a list", undefined, undefined, "a `Empty`, whose required fields every list has", "a value of a type that the translation does not know"])
  })

  it("no other row keeps its receiver", () => {
    expect(Object.entries(FACADE).filter(([, row]) => row.otherElements !== undefined).map(([form]) => form)).toEqual(["Array.flat"])
  })
})
