import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule } from "@ts-lean/tsir"
import { forEachNode } from "@ts-lean/tsir"
import { extractCached } from "./support/extract-cache.ts"

/** T-P6-249: a call of a port operation packs the arguments of its rest parameter as a call of a function of the program does
 * (`lowerRestArguments`): one list, the spread arguments its spread items. What cannot be packed is refused at its place. */

const REPO = resolve(import.meta.dirname, "../../..")
const REL = "packages/front/test/fixtures/port-operation-spread/input.ts"

/** The module, and the codes of each declaration. */
async function extracted(): Promise<{ readonly mod: TsirModule; readonly diagnostics: ReadonlyMap<string, readonly string[]> }> {
  const { program, outcomes } = await extractCached("packages/front/test/fixtures/port-operation-spread/tsconfig.json", REPO)
  return { mod: program.modules.find((m) => m.path === REL)!, diagnostics: new Map(outcomes.map((o) => [o.decl.split("#")[1]!, o.codes])) }
}

/** The port operation calls of a function. */
function operationsOf(mod: TsirModule, name: string): readonly Extract<TsirExpr, { readonly k: "libCall" }>[] {
  const out: Extract<TsirExpr, { readonly k: "libCall" }>[] = []
  const visit = (value: unknown): void => {
    if (value === null || typeof value !== "object") return
    if ((value as { readonly model?: unknown }).model === "pkg:effect/Context#Service.op") out.push(value as Extract<TsirExpr, { readonly k: "libCall" }>)
    for (const child of Object.values(value)) visit(child)
  }
  visit(mod.functions.find((f) => f.name === name)!.body)
  return out
}
const argsOf = (mod: TsirModule, name: string): readonly TsirExpr[] => {
  const calls = operationsOf(mod, name)
  expect(calls).toHaveLength(1)
  return calls[0]!.args
}
const itemsOf = (list: TsirExpr): readonly unknown[] => {
  if (list.k !== "array") throw new Error(`no list: ${list.k}`)
  return list.items.map((item) => [item.k, item.value.k])
}

describe("the rest parameter of a port operation (T-P6-249)", () => {
  it("takes one list: the items and the spreads in their order, at the type of the parameter", async () => {
    const { mod } = await extracted()
    const args = argsOf(mod, "packed")
    expect(args).toHaveLength(1)
    expect(args[0]).toMatchObject({ k: "array", type: { k: "array", elem: { k: "num" }, readonly: true } })
    expect(itemsOf(args[0]!)).toEqual([["item", "lit"], ["spread", "var"], ["item", "lit"]])
  })

  it("takes an empty list where no argument is left, and an omitted optional parameter before it is `undefined`", async () => {
    const { mod } = await extracted()
    const [n, list, ...more] = argsOf(mod, "empty")
    expect([n!.k, itemsOf(list!), more]).toEqual(["lit", [], []])
    const omitted = argsOf(mod, "omitted")
    expect(omitted.slice(0, 2)).toMatchObject([{ k: "lit" }, { k: "libConst", type: { k: "undef" } }])
    expect(itemsOf(omitted[2]!)).toEqual([])
    expect(omitted).toHaveLength(3)
  })

  it("is packed in a call of a static accessor too", async () => {
    const { mod, diagnostics } = await extracted()
    const calls: TsirExpr[] = []
    forEachNode(mod.functions.find((f) => f.name === "accessor")!.body, (node) => {
      if ((node as unknown as TsirExpr).k === "call") calls.push(node as unknown as TsirExpr)
    })
    const [call] = calls as readonly Extract<TsirExpr, { readonly k: "call" }>[]
    expect(call!.args.map((arg) => (arg.k === "array" ? itemsOf(arg) : arg.k))).toEqual(["lit", [["spread", "var"], ["item", "lit"]]])
    expect(diagnostics.get("accessor")).toEqual([])
  })

  // The list is the call's own: a handler could write only what its elements are (EL-COMP-011 §5).
  it.each([["packed", 0], ["empty", 0], ["omitted", 0], ["setInRest", 0], ["items", 1], ["spreads", 1], ["functions", 0], ["lastList", 1]] as const)("%s: the call assumes the contract of the port for %i call", async (name, count) => {
    const { mod, diagnostics } = await extracted()
    expect(diagnostics.get(name)).toEqual([])
    const { file, start } = operationsOf(mod, name)[0]!.span
    expect(mod.assumptions.filter((assumption) => /^a:external\.\d+$/.test(assumption.id) && assumption.span.file === file && assumption.span.start === start)).toHaveLength(count)
  })

  it.each([
    ["tupleInRest", "TSL-E214"],
    ["textOrListInRest", "TSL-E214"],
    ["tupleAtFixed", "TSL-E214"],
    ["tupleAcross", "TSL-E214"],
    // A list where a record is declared: `{ length }` of each would be lost (spec 007 R-Exact).
    ["listsAtRecords", "TSL-E305"],
  ])("%s is refused %s", async (name, code) => {
    const { diagnostics } = await extracted()
    expect(diagnostics.get(name)).toEqual([code])
  })
})
