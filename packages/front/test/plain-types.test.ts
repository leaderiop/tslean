import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirType } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/index.ts"
import { CheckerPanicError, type CheckerAdapter, type SymbolFact, type TypeFact } from "../src/tsapi.ts"
import { noteMapped, plainTypes } from "../src/types/plain-types.ts"
import { programConfig } from "./support/program-config.ts"

/* T-P6-647: the declarations of the TSIR whose objects any caller can write. What TypeScript derives from a class keeps its private and protected
 * members, and the TSIR has a record like any other for it. */

/** Per function of the program: whether the type of its first parameter is one, `null` when the TSIR has no declaration for it. */
async function plainness(source: string, more: Readonly<Record<string, string>> = {}): Promise<Readonly<Record<string, boolean | null>>> {
  const dir = mkdtempSync(join(tmpdir(), "tslean-plain-types-"))
  try {
    writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true, allowImportingTsExtensions: true }, include: ["./**/*.ts"] }))
    for (const [name, text] of Object.entries({ ...more, "a.ts": source })) writeFileSync(join(dir, name), text)
    const { program, plainTypes } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir, schemaDomains: true })
    const idOf = (type: TsirType): string | undefined => (type.k === "ref" ? type.decl : type.k === "option" ? idOf(type.some) : type.k === "array" ? idOf(type.elem) : undefined)
    return Object.fromEntries(program.modules.flatMap((m) => m.functions).filter((f) => !f.name.includes(".")).map((f) => {
      const id = idOf(f.params[0]!.type)
      return [f.name, id === undefined ? null : plainTypes.has(id)]
    }))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/** `takes("f", T)`: a function whose first parameter has the type `T`. */
const takes = (types: Readonly<Record<string, string>>): string => Object.entries(types).map(([name, type]) => `export function ${name}(y: ${type}): number { return 0 }\n`).join("")
const CLASS = "{ readonly n: number; protected readonly z: number; constructor(n: number) { this.n = n; this.z = 1 } }"

describe("the types whose objects are plain (T-P6-647)", { timeout: 120_000 }, () => {
  it("no type with a class in it or among its bases is one, by whatever route", async () => {
    const routes = {
      own: "C", imported: "D", alias: "Named", extending: "I", twice: "J", expression: "InstanceType<typeof E>", ofExpression: "OfE", crossing: "C & { readonly j: number }",
      nil: "C | null", list: "readonly I[]", tagged: "Tagged", generic: "G<string>", merged: "Both",
    }
    const found = await plainness(`import { D } from "./b.ts"
export class C ${CLASS}
export const E = class ${CLASS}
export type Named = C
export interface I extends C { readonly extra: number }
export interface J extends I { readonly more: string }
export interface OfE extends InstanceType<typeof E> { readonly other: boolean }
export interface P { readonly p: number }
export interface Both extends P, D { readonly both: number }
export interface G<T> extends C { readonly t: T }
export interface TagB extends C { readonly k: "b" }
export type Tagged = { readonly k: "a"; readonly n: number } | TagB
${takes(routes)}`, { "b.ts": `export class D { readonly d: number = 1 }\n` })
    expect(found).toEqual(Object.fromEntries(Object.keys(routes).map((name) => [name, false])))
  })

  it("an interface, an object type and what is made of them are, also beside a class", async () => {
    const plain = {
      declared: "P", sub: "S", generic: "G<string>", crossing: "P & { readonly j: number }", literal: "{ readonly a: number }", nil: "S | null", optional: "S | undefined",
      list: "readonly S[]", tagged: "Tagged", picked: 'Pick<S, "s">', holds: "Holds", itself: "Tree", other: "Other",
    }
    const found = await plainness(`import type { Other } from "./b.ts"
export class C ${CLASS}
export interface P { readonly p: number }
export interface S extends P { readonly s: number }
export interface G<T> extends P { readonly t: T }
export type Tagged = { readonly k: "a"; readonly n: number } | { readonly k: "b"; readonly m: number }
export interface Holds { readonly held: C }
export interface Tree { readonly next: Tree | null }
${takes(plain)}`, { "b.ts": "export interface Other { readonly o: number }\n" })
    expect(found).toEqual(Object.fromEntries(Object.keys(plain).map((name) => [name, true])))
  })

  it("an id that stands for the objects of a class and for others is none, whichever comes first", async () => {
    const same = `export const E = class { readonly n: number; constructor(n: number) { this.n = n } }\n`
    for (const order of [{ a: "InstanceType<typeof E>", b: "{ readonly n: number }" }, { a: "{ readonly n: number }", b: "InstanceType<typeof E>" }]) {
      expect(await plainness(same + takes(order))).toEqual({ a: false, b: false })
    }
  })
})

/** The rule by itself, on types that a program that passes the type checker hardly has. */
describe("what makes an id plain (T-P6-647)", () => {
  interface Fake { readonly facts: readonly TypeFact[]; readonly symbol?: readonly SymbolFact[]; readonly bases?: readonly Fake[]; readonly parts?: readonly Fake[]; readonly extending?: true; readonly panics?: string }
  const literal: Fake = { facts: ["object"], symbol: ["interface"] }
  const conditional: Fake = { facts: ["conditional"] }
  const ofClass: Fake = { facts: ["object"], symbol: ["class"] }

  /** Is the id plain to which each of `types` was mapped, as `mapped`? */
  function plainBy(types: readonly Fake[], mapped: TsirType = { k: "ref", decl: "t:a.ts#X" }): boolean {
    const ids = new Map<Fake, number>()
    const fake = (type: unknown): Fake => type as Fake
    const adapter = {
      typeId: (type: unknown) => ids.get(fake(type)) ?? ids.set(fake(type), ids.size).get(fake(type))!,
      typeFacts: (type: unknown) => new Set(fake(type).facts),
      unionParts: (type: unknown) => fake(type).parts!,
      intersectionParts: (type: unknown) => fake(type).parts!,
      typeSymbol: (type: unknown) => (fake(type).symbol === undefined ? undefined : type),
      symbolFacts: (type: unknown) => new Set(fake(type).symbol),
      baseTypes: (type: unknown) => (fake(type).bases ?? []).map((base) => ({ type: base, paths: [] })),
      declarationsOf: (type: unknown) => [fake(type).extending === true ? { heritageClauses: [] } : {}],
    } as unknown as CheckerAdapter
    // The query of this type that throws, as one does whose panic was contained.
    for (const [query, answer] of Object.entries(adapter) as [string, (type: unknown) => unknown][]) {
      Object.assign(adapter, { [query]: (type: unknown) => { if (fake(type).panics === query) throw new CheckerPanicError(query, true); return answer(type) } })
    }
    for (const type of types) noteMapped(adapter, type as never, mapped)
    return plainTypes(adapter).has("t:a.ts#X")
  }

  it("a type that only stands for another says nothing, and by itself makes no id plain", () => {
    expect(plainBy([literal, conditional])).toBe(true)
    expect(plainBy([conditional])).toBe(false)
    expect(plainBy([{ facts: ["union"], parts: [literal, conditional] }])).toBe(false)
    expect(plainBy([])).toBe(false)
  })

  it("what the checker cannot say is not plain", () => {
    const unsaid: Readonly<Record<string, Fake>> = {
      any: { facts: ["any"] }, error: { facts: ["error"] }, unknown: { facts: ["unknown"] }, "no symbol": { facts: ["object"] },
      "a base that is not found": { facts: ["object"], symbol: ["interface"], extending: true },
      "a base that stands for another": { facts: ["object"], symbol: ["interface"], bases: [conditional] },
    }
    for (const [name, type] of Object.entries(unsaid)) expect(plainBy([literal, type]), name).toBe(false)
  })

  it("a type of which one query panics is not plain, and is without the panic (the sweep of the fixtures reaches none of these)", () => {
    const interfaceOf: Fake = { ...literal, bases: [literal] }
    const asked: readonly (readonly [string, Fake])[] = [
      ["unionParts", { facts: ["union"], parts: [literal] }], ["intersectionParts", { facts: ["intersection"], parts: [literal] }],
      ["typeSymbol", interfaceOf], ["baseTypes", interfaceOf], ["declarationsOf", interfaceOf],
    ]
    for (const [query, type] of asked) {
      expect(plainBy([type]), query).toBe(true)
      expect(plainBy([literal, { ...type, panics: query }]), query).toBe(false)
    }
  })

  it("an optional type is asked about what it holds", () => {
    const option: TsirType = { k: "option", some: { k: "ref", decl: "t:a.ts#X" }, none: "both" }
    expect(plainBy([literal], option)).toBe(true)
    expect(plainBy([ofClass], option)).toBe(false)
  })
})
