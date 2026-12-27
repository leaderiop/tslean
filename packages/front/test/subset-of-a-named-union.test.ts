import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { extracted } from "./support/extracted-types.ts"

/** T-P6-349: a union that is written has the variants it is written with, in every module. So has what a
 * test of a value leaves; a literal is of the union it is written for. The emitted Lean is compared with Node in
 * `packages/translate/test/subset-of-a-named-union.test.ts`. */

/** The tags of the variants of the union a type is, or holds. */
function tags(module: TsirModule, type: TsirType): string {
  if (type.k === "option") return `${tags(module, type.some)}?`
  if (type.k === "array") return `${tags(module, type.elem)}[]`
  const decl = type.k === "ref" ? module.types.find((t) => t.id === type.decl) : undefined
  if (decl?.k === "union") return decl.variants.map((v) => v.tag).join("|")
  return decl?.k === "record" ? decl.fields.map((f) => tags(module, f.type)).join() : type.k
}

const SHAPE = 'export type Shape = { readonly k: "a"; readonly n: number } | { readonly k: "b" } | { readonly k: "c"; readonly s: string }'
const SOME = '{ readonly k: "a"; readonly n: number } | { readonly k: "b" }'
const WRITTEN: Readonly<Record<string, string>> = {
  result: `export function f(n: number): ${SOME} { return n > 1 ? { k: "a", n } : { k: "b" } }`,
  parameter: `export function f(x: ${SOME}): ${SOME} { return x }`,
  field: `export function f(x: { readonly u: ${SOME} }): { readonly u: ${SOME} } { return x }`,
  list: `export function f(x: readonly (${SOME})[]): readonly (${SOME})[] { return x }`,
  option: `export function f(x: ${SOME} | undefined): ${SOME} | undefined { return x }`,
}
const EXPECTED: Readonly<Record<string, string>> = { result: "a|b", parameter: "a|b", field: "a|b", list: "a|b[]", option: "a|b?" }

describe("a union with some of the variants of a named union (T-P6-349)", () => {
  it.each(Object.entries(WRITTEN))("written at a %s, it has its own variants, before and after the named union and in a module without it", async (place, written) => {
    const modules = await extracted({
      after: [SHAPE, "export function s(x: Shape): Shape { return x }", written],
      before: [written, "export function s(x: Shape): Shape { return x }", SHAPE],
      without: [written],
    })
    for (const [name, module] of modules) {
      const f = module.functions.find((one) => one.name === "f")!
      expect(tags(module, f.result), name).toBe(EXPECTED[place])
      if (place !== "result") expect(f.params.map((p) => tags(module, p.type)), name).toEqual([EXPECTED[place]])
    }
  })

  /** The type of the value a test leaves, which `f` returns with no annotation. */
  const LEFT = 'export function f(x: Shape) { if (x.k === "c") return undefined; return x }'
  const left = async (...others: readonly string[]): Promise<string> => {
    const module = (await extracted({ m: [SHAPE, LEFT, ...others] })).get("m")!
    return tags(module, module.functions.find((f) => f.name === "f")!.result)
  }

  it("what a test leaves has the variants that are left, whatever else is written", async () => {
    expect(await left()).toBe("a|b?")
    expect(await left('export function g(x: { readonly k: "b" } | { readonly k: "c"; readonly s: string } | { readonly k: "a"; readonly n: number }): string { return x.k }')).toBe("a|b?")
    expect(await left('export function g(x: { readonly k: "a"; readonly n: number } | { readonly k: "d" }): string { return x.k }')).toBe("a|b?")
  })

  it("of two unions that differ in the type of a field alone, a literal is of the one it is written for, whichever is written first", async () => {
    const union = (n: string): string => `{ readonly k: "a"; readonly n: ${n} } | { readonly k: "b" } | { readonly k: "c"; readonly s: string }`
    const texts = `export function g(x: ${union("string")}): string { return x.k }`
    const tested = `export function f(x: ${union("number")}) { if (x.k === "c") return undefined; return x }`
    const literals = `export function l(n: number): ${union("number")} { return n > 2 ? { k: "c", s: "" } : n > 1 ? { k: "a", n } : { k: "b" } }`
    for (const [name, module] of await extracted({ first: [texts, tested, literals], last: [literals, tested, texts] })) {
      expect(tags(module, module.functions.find((f) => f.name === "f")!.result), name).toBe("a|b?")
      const unions = module.types.flatMap((t) => (t.k === "union" ? [t.variants.map((v) => v.tag).join("|")] : []))
      expect(unions.sort(), name).toEqual(["a|b", "a|b|c", "a|b|c"])
    }
  })

  it("the union of a value that `typeof` names is written", async () => {
    const module = (await extracted({ m: [
      SHAPE,
      'export function f(x: { readonly k: "a"; readonly n: number }, n: number) { const held = n > 1 ? x : { k: "b" as const }; const again: typeof held = held; return again }',
    ] })).get("m")!
    expect(tags(module, module.functions.find((f) => f.name === "f")!.result)).toBe("a|b")
  })

  it("it has its own variants where the source writes a union that has them, alone or with others", async () => {
    expect(await left(`export function g(x: ${SOME}): string { return x.k }`)).toBe("a|b?")
    expect(await left(`export function g(x: ${SOME} | { readonly k: "d" }): string { return x.k }`)).toBe("a|b?")
  })

  it("literals of some of the variants are of the union that has them, unless their fields are of other types", async () => {
    // The checker gives the inner conditional the type of its own two literals.
    const unionsIn = async (n: string): Promise<readonly string[]> => {
      const module = (await extracted({ m: [
        `type Shape = { readonly k: "a"; readonly n: ${n} } | { readonly k: "b" } | { readonly k: "c"; readonly s: string }`,
        'export function f(n: number): Shape { return n > 2 ? { k: "c", s: "" } : n > 1 ? { k: "a", n } : { k: "b" } }',
      ] })).get("m")!
      return module.types.flatMap((t) => (t.k === "union" && t.variants.length > 1 ? [t.variants.map((v) => v.tag).join("|")] : []))
    }
    expect(await unionsIn("number")).toEqual(["a|b|c"])
    expect([...await unionsIn("number | string")].sort()).toEqual(["a|b", "a|b|c", "c|a|b"])
  })
})
