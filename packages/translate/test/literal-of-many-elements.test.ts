import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule } from "@ts-lean/tsir"
import { elaboration } from "../src/elaboration.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { CONTAINER_WEIGHT, PIECE_WEIGHT, WHOLE_WEIGHT, listTerm, listsWeight, literalWeight } from "../src/literal-size.ts"
import { translate } from "../src/translation.ts"
import { INPUT, REFUSED } from "./fixtures/literal-of-many-elements/write.ts"
import { HEADER, REPO, derivingInstance, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { leanTerm } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-256: Lean takes neither the term nor the code of a list literal of some thousand elements written whole. It is written in pieces, and a declaration
 * with more than Lean takes in pieces is refused. The programs are written by `fixtures/literal-of-many-elements/write.ts`. */

const DIR = "packages/translate/test/fixtures/literal-of-many-elements"

async function extracted(name: string): Promise<TsirModule> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith("v:") && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === `${DIR}/${name}.ts`)!
}
const refusals = (mod: TsirModule): Record<string, string> =>
  Object.fromEntries([...translate([mod]).declarations.values()].flatMap((o) => (o.status === "refused" ? [[o.id.replace(/^.*#/, ""), `${o.code}: ${o.detail}`]] : [])))
const probe = (mod: TsirModule, guards: readonly string[], text = moduleText(mod).join("\n")): string => [
  HEADER([mod]), text, `open ${namespacePrefix(mod.path, DEFAULT_LEAN_ROOT)}`,
  ...(guards.length === 0 ? [] : [derivingInstance("BEq", ["Record_Row", "Record_ShapeDot", "Record_ShapeNone", "Union_Shape", "Sum_NumberOrString"].filter((name) => text.includes(`abbrev ${name} `)), text)]), ...guards,
].join("\n")

/** What a `#guard` compares at once: a longer list is itself more than Lean takes. */
const CHUNK = 100
/** `#guard`s that the list `name` holds `value`, part by part, and no more. */
function listGuards(mod: TsirModule, name: string, value: readonly unknown[]): string[] {
  const constant = mod.constants.find((c) => c.name === name)
  const type = constant?.type ?? mod.functions.find((f) => f.name === name)!.result
  const at = constant === undefined ? `list_${name}` : name
  return [
    ...(constant === undefined ? [`def ${at} := match (${name} (ε := Empty)).run with | some (.ok v) => v | _ => []`] : []),
    `#guard ${at}.length == ${value.length}`,
    ...Array.from({ length: Math.ceil(value.length / CHUNK) }, (_, i) => `#guard (${at}.drop ${i * CHUNK}).take ${CHUNK} == ${leanTerm(value.slice(i * CHUNK, (i + 1) * CHUNK), type, mod)}`),
  ]
}

describe("a list literal of many elements (T-P6-256)", () => {
  it("the programs are the ones write.ts writes", () => {
    expect(readFileSync(join(REPO, DIR, "input.ts"), "utf8")).toBe(INPUT)
    expect(readFileSync(join(REPO, DIR, "refused.ts"), "utf8")).toBe(REFUSED)
  })

  it("Lean has Node's value of each, in a constant, in a function and in a computed constant", { timeout: 1800000 }, async () => {
    const mod = await extracted("input")
    expect(refusals(mod)).toEqual({})
    const js = (await import(pathToFileURL(join(REPO, DIR, "input.ts")).href)) as Record<string, readonly unknown[] | (() => readonly unknown[])>
    const lists = Object.entries(js).map(([name, held]) => [name, typeof held === "function" ? held() : held] as const)
    expect(lists).toHaveLength(19)
    const outcome = await lean(probe(mod, lists.flatMap(([name, value]) => listGuards(mod, name, value))), { name: "ManyElements", runTimeoutMs: 1500000 })
    expect(outcome.output.split("\n").filter((l) => l.includes("error") && !l.includes("cannot evaluate code")).join("\n").slice(0, 2000)).toBe("")
    expect(outcome.status).toBe(0)
    const swapped = (js["single"] as readonly unknown[]).with(1299, [1])
    const small = { ...mod, constants: mod.constants.filter((c) => c.name === "single"), functions: [] }
    expectRejected(await lean(probe(small, listGuards(small, "single", swapped).slice(-1)), { name: "ManyElementsControl" }), FALSE_GUARD)
  })

  it("more than Lean takes is refused at the declaration, with the limit", async () => {
    const weighs = (n: number, most: number): string => `they weigh ${n} (4 for a list or an object, 1 for any other value), over the limit of ${most}; give a part of them a constant of its own`
    const constant = "TSL-E502: has an initialiser with literals too large for Lean to compile: "
    expect(refusals(await extracted("refused"))).toEqual({
      largest: `${constant}${weighs(10001, 10000)}`,
      inFunction: `TSL-E500: has list literals too large for Lean to compile: ${weighs(10001, 10000)}`,
      computed: `${constant}${weighs(4401, 4400)}`,
    })
  })

  it("control: Lean gives up on what is far past the limit, emitted unchecked", { timeout: 900000 }, async () => {
    const mod = await extracted("refused")
    elaboration.enabled = false
    try {
      const half = mod.constants.find((c) => c.name === "largest")!
      const value = half.value as Extract<TsirExpr, { readonly k: "array" }>
      const far = { ...mod, constants: [{ ...half, value: { ...value, items: [...value.items, ...value.items] } }], functions: [] }
      const outcome = await lean(probe(far, []), { name: "ManyElementsUnchecked", runTimeoutMs: 800000 })
      expect(outcome.output).toContain("maximum number of heartbeats (200000) has been reached")
    } finally {
      elaboration.enabled = true
    }
  })
})

describe("how a list literal is written", () => {
  const num = (value: number): TsirExpr => ({ k: "lit", value, type: { k: "num" } }) as unknown as TsirExpr
  const list = (...items: readonly TsirExpr[]): TsirExpr => ({ k: "array", items: items.map((value) => ({ k: "item", value })), type: { k: "array", elem: { k: "num" }, readonly: true } }) as unknown as TsirExpr
  const items = (...weights: readonly number[]) => weights.map((weight, i) => ({ text: `e${i}`, weight }))

  it("whole in a declaration whose lists are few, else in pieces of a bounded weight", () => {
    expect(listTerm(items(200, 200), false)).toBe("(TsLean.List.ofArray [e0, e1])")
    expect(listTerm(items(PIECE_WEIGHT - 1, 1), true)).toBe("(TsLean.List.ofArray [e0, e1])")
    expect(listTerm(items(PIECE_WEIGHT - 1, 2, 1), true)).toBe("(TsLean.List.ofPieces [fun _ => [e0], fun _ => [e1, e2]])")
    // An element heavier than a piece is one alone.
    expect(listTerm(items(1, 5000, 1), true)).toBe("(TsLean.List.ofPieces [fun _ => [e0], fun _ => [e1], fun _ => [e2]])")
  })

  it("the lists of a declaration count together", () => {
    expect(literalWeight(list(num(1), list(num(2))))).toBe(2 * CONTAINER_WEIGHT + 2)
    const record = { k: "object", decl: "t:a.ts#R", fields: [{ name: "n", value: num(1) }], type: { k: "ref", decl: "t:a.ts#R" } } as unknown as TsirExpr
    expect(literalWeight(list(record))).toBe(2 * CONTAINER_WEIGHT + 1)
    const sum = { k: "num", op: "add", args: [num(1), list(num(1), num(2))], type: { k: "num" } } as unknown as TsirExpr
    expect(listsWeight(sum)).toBe(CONTAINER_WEIGHT + 2)
    expect(listsWeight([{ k: "return", value: sum }, { k: "return", value: list() }] as never)).toBe(2 * CONTAINER_WEIGHT + 2)
    expect(WHOLE_WEIGHT).toBeLessThan(1350)
  })
})
