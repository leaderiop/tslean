import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { misfitOf, programTypeTable, valuePlaceKey } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/index.ts"
import { programConfig } from "./support/program-config.ts"

/* T-P6-678: what the declared types of a program have where the TSIR has a wider type, by the places of its functions and declarations. */

async function read(source: string) {
  const dir = mkdtempSync(join(tmpdir(), "tslean-declared-values-"))
  try {
    writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true }, include: ["./a.ts"] }))
    writeFileSync(join(dir, "a.ts"), source)
    return await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir, schemaDomains: true })
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
const at = (owner: string, ...path: (string | number)[]): string => valuePlaceKey({ owner: `v:a.ts#${owner}`, path })
const of = (owner: string, ...path: (string | number)[]): string => valuePlaceKey({ owner: `t:a.ts#${owner}`, path })
const values = (...them: number[]) => ({ k: "values", values: them })
/** `f0(x: T0)`, `f1(x: T1)`, … */
const taking = (types: readonly string[]): string => types.map((type, i) => `export function f${i}(x: ${type}): number { return 0 }\n`).join("")

describe("the values of a declared type (T-P6-678)", { timeout: 120_000 }, () => {
  it("are read at each place where the TSIR has a wider type, and nothing is said where it has not", async () => {
    const { declaredValues } = await read(`
export type Size = 30 | 10 | 20
export interface Item { readonly size: Size; readonly name: string; readonly gap?: 4 | 5 }
export interface Box<A> { readonly held: A }
export class Made { readonly n: number; constructor(n: 1 | 2) { this.n = n } static of(s: \`x\${string}\`): Made { return new Made(s === "x" ? 1 : 2) } }
export type Either = { readonly k: "a"; readonly d: 5 | 6 } | { readonly k: "b"; readonly e: number }
export function u(x: Either): number { return x.k === "a" ? x.d : x.e }
export function i(x: Item): number { return x.size }
export function b(x: Box<8 | 9>): number { return x.held }
export function t(x: \`x\${number}\` | number): number { return typeof x === "number" ? x : 0 }
export function plain(x: number, y: string, z: boolean, w: "a" | "b", l: 1): number { return x }
${taking(["1 | 2", "Size", "1 | 2 | null", "readonly (1 | 2)[]", "readonly [number, 1 | 2]", "ReadonlySet<1 | 2>", "ReadonlyMap<string, 1 | 2>", "`a${string}-${bigint}`", "string & {}", "`a${Uppercase<string>}`"])}`)
    expect(Object.fromEntries(declaredValues)).toEqual({
      [of("Item", "size")]: values(10, 20, 30), [of("Item", "gap")]: values(4, 5), [of("Box__num", "held")]: values(8, 9),
      [at("Made.constructor", 0)]: values(1, 2), [at("Made.of", 0)]: { k: "text", texts: ["x", ""], holes: ["string"] },
      [[...declaredValues.keys()].find((key) => key.endsWith('"d"]'))!]: values(5, 6), [of("StringOrNumber", 0)]: { k: "text", texts: ["x", ""], holes: ["number"] },
      [at("f0", 0)]: values(1, 2), [at("f1", 0)]: values(10, 20, 30), [at("f2", 0)]: values(1, 2), [at("f3", 0, "[]")]: values(1, 2), [at("f4", 0, 1)]: values(1, 2),
      [at("f5", 0, "[]")]: values(1, 2), [at("f6", 0, "value")]: values(1, 2), [at("f7", 0)]: { k: "text", texts: ["a", "-", ""], holes: ["string", "bigint"] },
      [at("f9", 0)]: { k: "unread", why: "ts-lean does not know which values its type has: `a${Uppercase<string>}`" },
    })
  })

  it("are several where the TSIR has one declaration for more than one type, whichever comes first", async () => {
    const [narrow, wide] = ["{ readonly n: 1 | 2; readonly m: 7 | 8 }", "{ readonly n: number; readonly m: 7 | 8 }"]
    const generic = "export interface Box<A> { readonly held: A }\n"
    for (const types of [[narrow, wide], [wide, narrow], [wide, wide, narrow, wide]]) {
      const { declaredValues, program } = await read(taking(types))
      const [id] = program.modules[0]!.types.map((type) => type.id)
      expect(Object.fromEntries(declaredValues), types.join()).toEqual({ [valuePlaceKey({ owner: id!, path: ["n"] })]: { k: "several", of: [values(1, 2)] }, [valuePlaceKey({ owner: id!, path: ["m"] })]: values(7, 8) })
    }
    for (const types of [["Box<1 | 2>", "Box<number>"], ["Box<number>", "Box<1 | 2>"]]) {
      expect(Object.fromEntries((await read(generic + taking(types))).declaredValues), types.join()).toEqual({ [of("Box__num", "held")]: { k: "several", of: [values(1, 2)] } })
    }
    const both = await read(generic + taking(["Box<1 | 2>", "Box<2 | 3>", "`x${string}` | number", "string | number"]))
    expect(both.declaredValues.get(of("Box__num", "held"))).toEqual({ k: "several", of: expect.arrayContaining([values(1, 2), values(2, 3)]) })
    expect(both.declaredValues.get(of("StringOrNumber", 0))).toMatchObject({ k: "several" })
  })

  it("the instance of a generic function has what any of its calls gives, whichever comes last", async () => {
    const called = async (generic: string, ...types: readonly string[]) => (await read(`${generic}\n${types.map((type, i) => `export const u${i} = (n: ${type}): number => g<${type}>(${generic.includes("held") ? "{ held: n }" : generic.includes("[]") ? "[n]" : "n"})\n`).join("")}`)).declaredValues
    const plain = "export function g<A>(n: A): number { return 0 }"
    for (const types of [["1 | 2", "number"], ["number", "1 | 2"], ["number", "1 | 2", "number"]]) expect((await called(plain, ...types)).get(at("g__num", 0)), types.join()).toBeUndefined()
    expect((await called(plain, "1 | 2", "2 | 3")).get(at("g__num", 0))).toEqual(values(1, 2, 3))
    expect((await called(plain, "1 | 2", "1 | 2")).get(at("g__num", 0))).toEqual(values(1, 2))
    expect((await called("export function g<A>(n: readonly A[]): number { return 0 }", "7 | 8", "1 | 2")).get(at("g__num", 0, "[]"))).toEqual(values(7, 8, 1, 2))
    expect((await called(plain, "`x${string}`", "`y${string}`")).get(at("g__str", 0))).toMatchObject({ k: "several", of: [{ k: "text" }, { k: "text" }] })
    expect((await called(plain, "`x${string}`", "`x${string}`")).get(at("g__str", 0))).toEqual({ k: "text", texts: ["x", ""], holes: ["string"] })
    // Each is open to every number at the place where the other is not.
    expect([...(await called(plain, "readonly [1 | 2, number]", "readonly [number, 1 | 2]")).keys()].filter((key) => key.includes("#g__"))).toEqual([])
    // Of a type with too many places nobody says anything, unless another call gives any value.
    const deep = (last: string, name: string): string => Array.from({ length: 12 }, (_, i) => `type ${name}${i} = readonly [${name}${i + 1}, ${name}${i + 1}]\n`).join("") + `type ${name}12 = ${last}\n`
    const levels = deep("1 | 2", "N") + deep("2 | 3", "M") + deep("number", "P")
    const [key] = [...(await called(levels + plain, "N0", "M0"))].filter(([, leaf]) => leaf.k === "unread").map(([place]) => place).filter((place) => place.includes("#g__"))
    expect(key).toBeDefined()
    expect((await called(levels + plain, "N0", "P0")).get(key!)).toBeUndefined()
    // A record in it is that of its callers too.
    const [held] = [...(await called("export function g<A>(n: { readonly held: A }): number { return 0 }", "number", "1 | 2")).values()].filter(({ k }) => k !== "values")
    expect(held).toEqual({ k: "several", of: [values(1, 2)] })
  })

  it("a field of an intersection has the values that every member allows, in every order of the members", async () => {
    const field = async (...types: readonly string[]): Promise<readonly unknown[]> => [...(await read(taking(types))).declaredValues.values()]
    const orders = (a: string, b: string): readonly string[] => [`${a} & ${b}`, `${b} & ${a}`]
    for (const type of orders("{ readonly n: number }", "{ readonly n: 1 | 2 }")) expect(await field(type), type).toEqual([values(1, 2)])
    for (const type of orders("{ readonly n: 1 | 2 }", "{ readonly n: 2 | 3 }")) expect(await field(type), type).toEqual([values(2)])
    for (const type of orders("{ readonly n?: 1 | 2 | undefined }", "{ readonly n: number }")) expect(await field(type), type).toEqual([values(1, 2)])
    for (const type of orders("{ readonly n: readonly number[] }", "{ readonly n: readonly (1 | 2)[] }")) expect(await field(type), type).toEqual([values(1, 2)])
    for (const type of orders("{ readonly n: `x${string}` }", "{ readonly n: `${string}y` }")) expect(await field(type), type).toEqual([{ k: "several", of: [expect.objectContaining({ k: "text" }), expect.objectContaining({ k: "text" })] }])
    // Two of one shape have one record in the TSIR.
    const [narrow, open] = ["{ readonly n: 1 | 2 } & { readonly m: number }", "{ readonly n: number } & { readonly m: number }"]
    for (const types of [[narrow, open], [open, narrow]]) expect(await field(...types), types.join(" and ")).toEqual([{ k: "several", of: [values(1, 2)] }])
  })

  it("the records of a tagged union are several too, also where no body narrows it", async () => {
    const union = "type U<A> = { readonly k: \"a\"; readonly v: A } | { readonly k: \"b\" }\n"
    for (const types of [["U<1 | 2>", "U<number>"], ["U<number>", "U<1 | 2>"]]) {
      const leaves = [...(await read(union + taking(types))).declaredValues]
      expect(leaves, types.join()).toEqual([[expect.stringMatching(/"v"\]$/), { k: "several", of: [values(1, 2)] }]])
    }
    expect([...(await read(union + taking(["U<1 | 2>", "U<1 | 2>"]))).declaredValues.values()]).toEqual([values(1, 2)])
  })

  it("a part that a type repeats at every level is asked once, and a type with too many places says so", async () => {
    // Thirty levels of `[T, T]` have 2^30 places: a walk of each does not end.
    const levels = (last: string): string => Array.from({ length: 30 }, (_, i) => `type T${i} = readonly [T${i + 1}, T${i + 1}]\n`).join("") + `type T30 = ${last}\n`
    expect((await read(`${levels("number")}export function f(x: T0, n: 1 | 2): number { return n }\n`)).declaredValues).toEqual(new Map([[at("f", 1), values(1, 2)]]))
    const { declaredValues } = await read(`${levels("1 | 2")}export function f(x: T0): number { return 0 }\nexport function g(x: T21): number { return 0 }\n`)
    expect(declaredValues.get(at("f", 0))).toEqual({ k: "unread", why: "its type has 1073741824 parts of a type that is narrower than number or string, and ts-lean looks at 1000" })
    expect(declaredValues.size).toBe(1 + 512)
  })

  it("a text is of a template type exactly when TypeScript takes it", async () => {
    const texts = ["", "x", "xy", "v1", "v-1.5", "v1e3", "v0x1", "v 1", "v01", "vInfinity", "vNaN", "v", "0n", "-12n", "01n", "1.5n", "-n", "-0n", "-", "a-b", "a-b-c", "a-1", "-1", "a-b-1", "a", "ab", "1", "1a", "a1", "aaaa", "aa", "aaa", "+1n", "0x1n", "-0XaFn", "0xgn", "0b10n", "0B2n", "0o17n", "0O8n", "1_0n", "00n", "v0b1", "v1_0", "v.5", "v5.", "v+1", "vx1", "v0b2"]
    const types = ["`x${string}`", "`v${number}`", "`${bigint}n`", "`${string}-${string}`", "`${string}-${number}`", "`${string}${string}`", "`${number}${string}`", "`aa${string}aa`", "`${string}${number}`"]
    const dir = mkdtempSync(join(tmpdir(), "tslean-declared-texts-"))
    try {
      // One assignment per pair: an error is a text that TypeScript does not take.
      const lines = types.flatMap((type) => texts.map((text) => `{ const t: ${type} = ${JSON.stringify(text)}; void t }`))
      writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "esnext", strict: true, noEmit: true }, include: ["./a.ts"] }))
      writeFileSync(join(dir, "a.ts"), `${lines.join("\n")}\nexport {}\n`)
      const refused = new Set(await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir }).then(() => [], (error: { readonly errors: readonly { readonly span: { readonly line: number } }[] }) => error.errors.map(({ span }) => span.line)))
      const { declaredValues, program } = await read(taking(types))
      const table = programTypeTable(program.modules)
      types.forEach((type, i) => texts.forEach((text, j) => {
        const isOne = misfitOf(text, { k: "str" }, { owner: `v:a.ts#f${i}`, path: [0] }, "x", declaredValues, table) === undefined
        expect(isOne, `${type} and ${JSON.stringify(text)}`).toBe(!refused.has(i * texts.length + j + 1))
      }))
      expect(refused.size).toBeGreaterThan(100)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it("the functions with a `requires` that the TSIR does not have are named", async () => {
    const { unreadRequires } = await read(`
export class Low { readonly n: number;
  //@ requires unknownName >= 1
  constructor(n: number) { this.n = n }
  //@ ensures __result >= 1
  size(): number { return 1 }
  //@ requires n >= 1
  //@ ensures unknownName === n
  static of(n: number): Low { return new Low(n) } }
//@ requires unknownName >= 1
export function wrong(n: number): number { return n }
//@ require n >= 1
export function misspelled(n: number): number { return n }
//@ requires n >= 1
export function right(n: number): number { return n }
//@ ensures unknownName >= 1
export function promised(n: number): number { return n }
`)
    expect([...unreadRequires.keys()].sort()).toEqual(["v:a.ts#Low.constructor", "v:a.ts#Low.of", "v:a.ts#misspelled", "v:a.ts#wrong"])
    expect((await read("//@ requires n >= 1\nexport function right(n: number): number { return n }\n")).unreadRequires).toEqual(new Map())
  })

  it("a `requires` that nobody read is found by what the syntax tree has below it (T-P6-654)", async () => {
    const refused = "//@ requires unknownName >= 1\n"
    const f = "(n: number): number { return n }"
    const rows: readonly (readonly [string, readonly string[]])[] = [
      [`${refused}export const g =\n  (n: number): number => n`, ["g"]],
      // The function begins three lines below its name; its name has other letters, or is written with an escape.
      [`${refused}export const 大きさ: (\n  n: number\n) => number =\n  (n) => n`, ["大きさ"]],
      [`${refused}export default async function\n  \\u0061b(n: number): Promise<number> { return n }`, ["ab"]],
      [`${refused}/** Why. */\n// so\nexport function g${f}\nexport function h${f}`, ["g"]],
      [`${refused}export function g(n: number): number\nexport function g(n: number, m?: number): number\nexport function g(n: number, m?: number): number { return n }\nexport function h${f}`, ["g"]],
      [`${refused}export class C { readonly n: number = 1\n  m${f} }\nexport function h${f}`, ["C.constructor", "C.m"]],
      [`export class C { static m${f}\n${refused}  static\n    o${f}\n  static p${f} }`, ["C.o"]],
      [`export class C {\n${refused}  /** Why. */\n  static o${f}\n  static p${f} }`, ["C.o"]],
      [`${refused}export declare function d(n: number): number\nexport interface I { readonly a: number }\nexport function h${f}`, []],
      // Something else stands before the function in its line, so the block is of no function: it can be meant for each of the file.
      [`${refused}class C {}; export function g${f}\nexport function h${f}`, ["C.constructor", "g", "h"]],
      [`export function g(n: number): number {\n  return n\n${refused}} export function h${f}`, ["g", "h"]],
      [`export function g${f}\n${refused}`, ["g"]],
    ]
    for (const [source, unread] of rows) expect([...(await read(`${source}\n`)).unreadRequires.keys()].map((id) => id.replace("v:a.ts#", "")).sort(), source).toEqual(unread)
  })
})
