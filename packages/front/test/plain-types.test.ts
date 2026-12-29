import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirType } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/index.ts"
import { CheckerPanicError, type CheckerAdapter, type SymbolFact, type TypeFact } from "../src/tsapi.ts"
import { noteMapped, typesByLiteral } from "../src/types/plain-types.ts"
import { programConfig } from "./support/program-config.ts"

/* T-P6-647: the declarations of the TSIR whose objects any caller can write. What TypeScript derives from a class keeps its private and protected
 * members, and the TSIR has a record like any other for it. */

/** The types of the program by what makes their objects, and per function the id of the type of its first parameter, undefined when the TSIR has no
 * declaration for it. */
async function typesOf(source: string, more: Readonly<Record<string, string>> = {}) {
  const dir = mkdtempSync(join(tmpdir(), "tslean-plain-types-"))
  try {
    writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true, allowImportingTsExtensions: true }, include: ["./**/*.ts"] }))
    for (const [name, text] of Object.entries({ ...more, "a.ts": source })) writeFileSync(join(dir, name), text)
    const { program, plainTypes, openTypes, classTypes } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir, schemaDomains: true })
    const declOf = (type: TsirType): string | undefined => (type.k === "ref" ? type.decl : type.k === "option" ? declOf(type.some) : type.k === "array" ? declOf(type.elem) : undefined)
    const ids = new Map(program.modules.flatMap((m) => m.functions).filter((f) => !f.name.includes(".")).map((f) => [f.name, declOf(f.params[0]!.type)]))
    return { plainTypes, openTypes, classTypes, names: [...ids.keys()], idOf: (name: string) => ids.get(name) }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/** Per function of the program: whether the type of its first parameter is plain, `null` when the TSIR has no declaration for it. */
async function plainness(source: string, more: Readonly<Record<string, string>> = {}): Promise<Readonly<Record<string, boolean | null>>> {
  const { plainTypes, names, idOf } = await typesOf(source, more)
  return Object.fromEntries(names.map((name) => [name, idOf(name) === undefined ? null : plainTypes.has(idOf(name)!)]))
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

describe("the types of a class that takes an object literal too (T-P6-648)", { timeout: 120_000 }, () => {
  it("a class with public properties only is one, and so is what is made of it; a hidden member, a method or an accessor makes it none", async () => {
    const classes = {
      open: "{ readonly n: number = 1; readonly m: string = \"\"; private constructor() {} static of(n: number): number { return n } }",
      hidden: "{ readonly n: number = 1; private readonly m: number = 2 }", guarded: "{ readonly n: number = 1; protected readonly m: number = 2 }",
      method: "{ readonly n: number = 1; f(): number { return 1 } }", accessor: "{ readonly n: number = 1; get f(): number { return 1 } }",
    }
    const source = Object.entries(classes).map(([name, body]) => `export class C_${name} ${body}\n`).join("")
    const more = "export class Base { readonly n: number = 1 }\nexport class Below extends C_hidden { readonly own: number = 3 }\nexport class Under extends Base { readonly own: number = 3 }\nexport interface Of extends Base { readonly j: number }\n"
    const types = { ...Object.fromEntries(Object.keys(classes).map((name) => [name, `C_${name}`])), below: "Below", under: "Under", of: "Of", crossing: "Base & { readonly j: number }", mixed: "C_hidden & { readonly j: number }", plain: "{ readonly n: number }" }
    const { openTypes, plainTypes, idOf } = await typesOf(source + more + takes(types))
    const names = Object.keys(types).filter((name) => idOf(name) !== undefined)
    expect(names).toEqual(Object.keys(types))
    expect(names.filter((name) => openTypes.has(idOf(name)!)).sort()).toEqual(["crossing", "of", "open", "under"])
    expect(names.filter((name) => plainTypes.has(idOf(name)!))).toEqual(["plain"])
  })

  it("an id stands for a class when every type that has it takes an object of the class", async () => {
    const types = { own: "C", nil: "C | null", list: "readonly C[]", alias: "Named", same: "Same", more: "More", twice: "InstanceType<typeof E>", again: "InstanceType<typeof F>", single: "InstanceType<typeof G>", plain: "{ readonly n: number }" }
    const body = (fields: string) => `class { readonly n: number = 1; protected readonly ${fields} = 1 }`
    const { classTypes, idOf } = await typesOf(`export class C ${CLASS}\nexport type Named = C\nexport interface Same extends C {}\nexport interface More extends C { readonly j: number }
export const E = ${body("y")}\nexport const F = ${body("y")}\nexport const G = ${body("x")}\n${takes(types)}`)
    expect(idOf("twice"), "one id for two classes").toBe(idOf("again"))
    expect(Object.keys(types).filter((name) => classTypes.has(idOf(name)!))).toEqual(expect.arrayContaining(["own", "nil", "list", "alias", "single"]))
    for (const name of ["more", "twice", "again", "plain"]) expect(classTypes.has(idOf(name)!), name).toBe(false)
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
    return typesByLiteral(adapter).plainTypes.has("t:a.ts#X")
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
