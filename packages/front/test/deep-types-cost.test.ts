import crypto from "node:crypto"
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { Session } from "node:inspector"
import * as nodeModules from "node:module"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import type { TsirType } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"
import { instanceKey } from "../src/mono.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-649: a type is one object in memory at every place that mentions it (T-P6-382), and `type T1 = readonly [T0, T0]`, `type T2 = readonly [T1, T1]`, …
 * has a path to it for each of 2^n ways. A walk that goes along each path does not end at 30 levels, and it can wait for years for the program that brings it
 * such a type. So the calls of EVERY function of the front end are counted, as V8 counts them, for a program that uses such types in many ways. */

const folder = mkdtempSync(join(tmpdir(), "tslean-deep-types-"))
afterAll(() => {
  rmSync(folder, { recursive: true, force: true })
})

const chain = (name: string, base: string, levels: number, over: (type: string) => string): string =>
  [`type ${name}0 = ${base}`, ...Array.from({ length: levels }, (_, i) => `type ${name}${i + 1} = ${over(`${name}${i}`)}`), `export type ${name} = ${name}${levels}`].join("\n")

/** Tuples and functions of `levels` levels, each of which mentions the next one twice; containers of a third of that, for a type nests in 48 at most. */
const program = (levels: number): string => `
export interface P { readonly x: number; readonly y?: number }
${chain("T", "P", levels, (type) => `readonly [${type}, ${type}]`)}
${chain("F", "(n: number) => number", levels, (type) => `(f: ${type}) => ${type}`)}
${chain("O", "P", Math.floor(levels / 3), (type) => `readonly [${type} | undefined, readonly ${type}[], ReadonlyMap<string, ${type}>]`)}
const K = { a: 1, b: 2 }
export function listed(): string[] { return Object.keys(K) }
export function listedOf(t: T): readonly [T, string[]] { return [t, Object.keys(K)] }
export interface R { readonly t: T; readonly o?: O; readonly f?: F }
export class C {
  readonly t: T
  readonly n: number
  constructor(t: T, n: number) { this.t = t; this.n = n }
  first(): T { return this.t }
  same(other: C): boolean { return other.n === this.n }
}
export function same(t: T): T { return t }
export function given(f: F): F { return f }
export function taken(r: R): T { const { t } = r; const again = t; return again }
export function put(r: R, t: T): R { return { ...r, t } }
export function maybe(r: R): O | undefined { return r.o }
export function each(ts: readonly T[]): T[] { return ts.map((t) => t) }
export function eachAgain(ts: readonly T[]): T[] { return ts.map((t) => { const again = t; return again }) }
export function last(ts: readonly T[], first: T): T { let at = first; for (const t of ts) { at = t } return at }
export function found(ts: readonly T[], all: boolean): T | undefined { return ts.find((t) => all) }
export function made(t: T): C { return new C(t, 1) }
export function read(c: C): T { return c.t }
export function pair(t: T, b: boolean): readonly [T, T] { return b ? [t, t] : [t, same(t)] }
export function orNull(t: T | null): T | null { if (t === null) return null; return t }
export function pick<A>(a: A, b: A, left: boolean): A { return left ? a : b }
export function picked(a: T, b: T): T { return pick(a, b, true) }
export function thrown(t: T | undefined): T { if (t === undefined) throw new Error("no"); return t }
export function grown(t: T): T[] { const ts: T[] = []; ts.push(t); return ts }
export function counted(ts: readonly T[]): number { let n = 0; for (const t of ts) n += [t].length; return n }
export function isFull(r: { readonly t?: T }): r is { readonly t: T } { return r.t !== undefined }
//@ requires n > 0
//@ ensures __result > 0
export function specified(r: C, n: number): number { return n }
`

interface Counted { readonly url: string; readonly functions: readonly { readonly functionName: string; readonly ranges: readonly { readonly startOffset: number; readonly count: number }[] }[] }

/** Annotations that read a value of such a type. The type is written out for them, so one of 14 levels has too many nodes and is refused (TSL-E262). */
const annotated = (levels: number): string => `
${chain("N", "number", levels, (type) => `readonly [${type}, ${type}]`)}
//@ requires t.length === 2 && n > 0
//@ ensures t[0].length === t[1].length
export function read(t: N, n: number): number { return n }
//@ requires f !== undefined
export function given(f: ((t: N) => N) | undefined, n: number): number { return n }
`

interface Calls { readonly calls: ReadonlyMap<string, number>; readonly refused: readonly string[]; readonly of: number; readonly clauses: number }

/** How often each function of the front end is called for the program, and what became of its declarations and annotations. */
async function callsAt(levels: number, text = program(levels)): Promise<Calls> {
  writeFileSync(join(folder, "a.ts"), text)
  writeFileSync(join(folder, "tsconfig.json"), programConfig({ compilerOptions: { target: "ESNext", lib: ["ESNext"], strict: true, exactOptionalPropertyTypes: true, module: "ESNext", moduleResolution: "bundler", noEmit: true, types: [] }, include: ["*.ts"] }))
  const session = new Session() as { connect(): void; disconnect(): void; post(method: string, params: object, answer: (error: Error | null, result: { readonly result: readonly Counted[] }) => void): void }
  const ask = (method: string, params: object = {}): readonly Counted[] => {
    let counted: readonly Counted[] = []
    session.post(method, params, (error, { result } = { result: [] }) => {
      if (error !== null) throw error
      counted = result
    })
    return counted
  }
  session.connect()
  try {
    ask("Profiler.enable")
    ask("Profiler.startPreciseCoverage", { callCount: true, detailed: false })
    const { program: extracted, outcomes } = await extractProgram("tsconfig.json", { repoRoot: folder })
    const ours = ask("Profiler.takePreciseCoverage").filter(({ url }) => /\/packages\/(?:front|tsir)\/src\//.test(url))
    const calls = new Map(ours.flatMap(({ url, functions }) => functions.map(({ functionName, ranges }) => [`${url.replace(/^.*\/packages\//, "")} ${functionName}@${ranges[0]!.startOffset}`, ranges[0]!.count] as const)))
    return { calls, refused: outcomes.filter(({ status }) => status === "refused").map(({ decl }) => decl), of: outcomes.length, clauses: extracted.modules.flatMap(({ functions }) => functions).reduce((sum, { specs }) => sum + (specs === null || specs === undefined ? 0 : specs.requires.length + specs.ensures.length), 0) }
  } finally {
    session.disconnect()
  }
}

/** The functions that are called often, and more than six times as often for twice the levels: a walk over each type once does twice the calls, one over each
 * pair of types four times, one along each path 32 times or more. */
function alongEachPath(small: Calls, large: Calls): readonly { readonly name: string; readonly calls: number; readonly before: number }[] {
  const rows = [...large.calls].map(([name, calls]) => ({ name, calls, before: small.calls.get(name) ?? 0 }))
  expect(rows.filter(({ calls }) => calls > 1000).length).toBeGreaterThan(20)
  return rows.filter(({ calls, before }) => calls > 1000 && calls > 6 * before)
}

describe("a program whose types mention a type of many levels twice at each level", () => {
  it("no function of the front end is called once for each path to a type", { timeout: 300_000 }, async () => {
    // (The first run fills what is kept for all programs.)
    await callsAt(2)
    const [small, large] = [await callsAt(7), await callsAt(14)]
    // A refused declaration is looked at no further, and the count would say nothing.
    expect([...small.refused, ...large.refused]).toEqual([])
    expect(large.of).toBeGreaterThan(60)
    expect([small.clauses, large.clauses]).toEqual([2, 2])
    expect(alongEachPath(small, large)).toEqual([])
    // And so it ends.
    const deep = await callsAt(30)
    expect(deep.refused).toEqual([])
    expect(Math.max(...deep.calls.values())).toBeLessThan(10 * Math.max(...small.calls.values()))
  })
  it("nor when an annotation reads a value of the type, but for what writes the type out, which has a limit", { timeout: 300_000 }, async () => {
    await callsAt(2, annotated(2))
    const [small, large] = [await callsAt(5, annotated(5)), await callsAt(10, annotated(10))]
    expect([small.refused, large.refused, small.clauses, large.clauses]).toEqual([[], [], 3, 3])
    // The type is written out as a text without shared parts, up to `WRAPPER_TYPE_MAX_NODES`: what writes it, and what reads each node of its syntax.
    // Names declared twice are looked for in that text too: an annotation can bind a name twice (T-P6-679).
    const often = alongEachPath(small, large)
    const plain = (name: string): string => name.replace(/@\d+$/, "").trim()
    expect([...new Set(often.map(({ name }) => plain(name)))].toSorted()).toEqual([
      "front/src/declared-twice.ts", "front/src/declared-twice.ts #visit", "front/src/declared-twice.ts #visitAll", "front/src/declared-twice.ts eachChild", "front/src/declared-twice.ts viewOf",
      "front/src/lower/syntax-shape.ts", "front/src/lower/syntax-shape.ts hasModifier", "front/src/lower/syntax-shape.ts isFunctionLike", "front/src/lower/syntax-shape.ts modifiersOf",
      "front/src/nesting.ts", "front/src/nesting.ts children", "front/src/specs.ts emit", "front/src/specs.ts renderNested", "front/src/tsapi.ts", "front/src/types/other-modules.ts", "front/src/types/other-modules.ts visit",
    ])
    // Others call some of these too, so each has a limit: one call for each node more. (A second one for each node gives 2.) What `tsapi.ts` has here is
    // the read of the imported name `SyntaxKind`, 33 for each node.
    const more = (name: string): number => large.calls.get(name)! - (small.calls.get(name) ?? 0)
    const nodes = more(often.find(({ name }) => name.startsWith("front/src/nesting.ts children@"))!.name)
    // A pair in the text has four nodes, and there are 2^levels.
    expect(nodes).toBeLessThan(4.1 * (2 ** 10 - 2 ** 5))
    expect(often.map(({ name }) => ({ name, perNode: more(name) / nodes })).filter(({ name, perNode }) => perNode > (plain(name) === "front/src/tsapi.ts" ? 36 : 1.1))).toEqual([])
  })
})

/** T-P6-663: how an argument relates to a parameter type was asked along each path, down to 8 levels: 4^8 times for a tuple that mentions the next one four times. */
describe("an argument of a library function whose type mentions the next level often", () => {
  it.each([2, 4])("is related once for each type, %i times mentioned", { timeout: 300_000 }, async (width) => {
    const pushed = (levels: number): string => `
export interface P { readonly x: number; readonly y?: number }
${chain("T", "P", levels, (type) => `readonly [${Array.from({ length: width }, () => type).join(", ")}]`)}
export function grown(t: T): T[] { const ts: T[] = []; ts.push(t); return ts }
`
    await callsAt(2, pushed(2))
    const [small, large] = [await callsAt(7, pushed(7)), await callsAt(14, pushed(14))]
    expect([...small.refused, ...large.refused]).toEqual([])
    const related = ({ calls }: Calls): number => [...calls].filter(([name]) => /call-flows\.ts relatePair@/.test(name)).reduce((sum, [, count]) => sum + count, 0)
    expect(related(small)).toBeGreaterThan(7)
    expect(related(large)).toBeLessThan(2.5 * related(small))
    expect(Math.max(...large.calls.values())).toBeLessThan(6 * Math.max(...small.calls.values()))
  })
})

/** T-P6-672: a library type with several arguments was walked and written along each path. */
describe("library types with several arguments in each other", () => {
  it.each(["Effect", "Result"])("no function of the front end is called once for each path to an `%s`", { timeout: 300_000 }, async (name) => {
    mkdirSync(join(folder, "node_modules"), { recursive: true })
    rmSync(join(folder, "node_modules", "effect"), { force: true })
    symlinkSync(realpathSync(join(import.meta.dirname, "../../../node_modules/effect")), join(folder, "node_modules", "effect"))
    const nested = (levels: number): string => `
import type { ${name} } from "effect"
export interface P { readonly x: number }
${chain("L", "P", levels, (type) => `${name}.${name}<${type}, ${type}>`)}
export interface R { readonly l: L; readonly o?: L }
export function same(l: L): L { return l }
export function put(r: R, l: L): R { return { ...r, l } }
export function maybe(r: R): L | undefined { return r.o }
export function each(ls: readonly L[]): L[] { return ls.map((l) => l) }
export function grown(l: L): L[] { const ls: L[] = []; ls.push(l); return ls }
export function pair(l: L, b: boolean): readonly [L, L] { return b ? [l, l] : [l, same(l)] }
`
    await callsAt(2, nested(2))
    const [small, large, deep] = [await callsAt(7, nested(7)), await callsAt(14, nested(14)), await callsAt(30, nested(30))]
    expect([...small.refused, ...large.refused, ...deep.refused]).toEqual([])
    expect(alongEachPath(small, large)).toEqual([])
    // And so it ends.
    expect(Math.max(...deep.calls.values())).toBeLessThan(10 * Math.max(...large.calls.values()))
  })
})

/** T-P6-665: an instantiation is named after its arguments, and an argument that is one too brought its whole name into the next name. (A generic class
 * is refused at any depth, TSL-E107.) */
const instances = (levels: number): string => `
export interface Pair<A, B> { readonly a: A; readonly b: B }
export type Or<A, B> = { readonly k: "a"; readonly a: A } | { readonly k: "b"; readonly b: B }
export type Two<A, B> = { readonly a: A; readonly b: B }
${chain("I", "number", levels, (type) => `Pair<${type}, ${type}>`)}
${chain("J", "string", levels, (type) => `Pair<${type}, ${type}>`)}
${chain("U", "number", levels, (type) => `Or<${type}, ${type}>`)}
${chain("W", "number", levels, (type) => `Two<${type}, ${type}>`)}
export function same<X>(x: X): X { return x }
export function interfaces(i: I, j: J): I { return same(i) }
export function other(j: J): J { return same(j) }
export function union(u: U): string { return u.k }
export function alias(w: W): W { return same(w) }
export function read(i: I): I { const { a, b } = i; return { a: b, b: a } }
`

describe("instantiations of generic records in each other", () => {
  const namesNow = async (): Promise<readonly string[]> => (await extractProgram("tsconfig.json", { repoRoot: folder })).program.modules.flatMap(({ types, functions }) => [...types, ...functions]).map(({ name }) => name)

  it("no function of the front end is called once for each path to one, and no name is longer than the limit allows", { timeout: 300_000 }, async () => {
    await callsAt(2, instances(2))
    const [small, large, deep] = [await callsAt(7, instances(7)), await callsAt(14, instances(14)), await callsAt(30, instances(30))]
    expect([...small.refused, ...large.refused, ...deep.refused]).toEqual([])
    expect(alongEachPath(small, large)).toEqual([])
    // And so it ends.
    expect(Math.max(...deep.calls.values())).toBeLessThan(10 * Math.max(...large.calls.values()))
    const names = await namesNow()
    // The name says the generic, and what no identifier can hold; it is the same in each run.
    const long = names.filter((name) => name.includes("args("))
    for (const name of long) expect(name).toMatch(/^(?:Pair|same)__args\([0-9a-f]{64}\)$/)
    // (The name after a digest is short again for some levels.)
    expect(long.length).toBeGreaterThan(10)
    expect(names.filter((name) => name.startsWith("Pair__")).length, "one for each level of both chains").toBe(60)
    expect(new Set(names).size).toBe(names.length)
    expect(Math.max(...names.map((name) => name.length))).toBeLessThan(600)
    expect(await namesNow()).toEqual(names)
  })

  it("a key of up to 512 characters is written out; a longer one is a digest of the whole, which another argument changes", () => {
    const ref = (name: string): TsirType => ({ k: "ref", decl: `t:${name}` as never })
    // `ref(t:` and `)` are 7 characters.
    expect(instanceKey([ref("x".repeat(505))]).key).toBe(`ref(t:${"x".repeat(505)})`)
    const long = [ref("x".repeat(506)), ref(`${"x".repeat(505)}y`)].flatMap((type) => [instanceKey([type]), instanceKey([type, type]), instanceKey([type, { k: "num" }])]).map(({ key }) => key)
    expect(new Set(long).size).toBe(6)
    // On every machine: SHA-256 of the text `ref(t:xxx…)`.
    expect(long[0]).toBe("args(cd005d8bbf38979282e7b734657bdd12f901b18ceda9f16e15265ea5ad1f0103)")
  })

  it("two instantiations of one name are refused, and neither takes the place of the other", async () => {
    const name = "Clashing".padEnd(520, "x")
    // (The two differ in their last argument alone, which stands behind the first 512 characters of the key.)
    const program = (second: string): string => `
export interface ${name}A { readonly a: number }
export interface ${name}B { readonly a: string }
export interface Pair<A, B> { readonly a: A; readonly b: B }
export interface List<A, B> { readonly head: A; readonly other: B; readonly tail?: List<A, B> }
export function same<X, Y>(x: X, y: Y): X { return x }
export function one(p: Pair<${name}A, ${name}A>): number { return 1 }
export function two(p: Pair<${name}A, ${name}${second}>): number { return 2 }
export function three(l: List<${name}A, ${name}A>): number { return 3 }
export function four(l: List<${name}A, ${name}${second}>): number { return 4 }
export function five(a: ${name}A): ${name}A { return same(a, a) }
export function six(a: ${name}A, b: ${name}${second}): ${name}A { return same(a, b) }
`
    const outcomesOf = async (text: string): Promise<{ readonly refused: readonly string[]; readonly messages: string }> => {
      writeFileSync(join(folder, "a.ts"), text)
      const { outcomes, program: extracted } = await extractProgram("tsconfig.json", { repoRoot: folder })
      return { refused: outcomes.filter(({ status }) => status === "refused").map(({ decl, codes }) => `${decl.replace(/^.*#/, "")} ${codes.join()}`), messages: extracted.diagnostics.map(({ message }) => message).join("\n") }
    }
    expect((await outcomesOf(program("A"))).refused).toEqual([])
    // Nobody has two texts with one digest, so the digests of these keys are made equal here.
    const { createHash } = crypto
    const { syncBuiltinESMExports } = nodeModules as unknown as { syncBuiltinESMExports(): void }
    crypto.createHash = ((algorithm: "sha256") => {
      const hash = createHash(algorithm)
      const update = hash.update.bind(hash) as (text: string) => typeof hash
      return Object.assign(hash, { update: (text: string) => update(text.startsWith("ref(") && text.includes(name) ? name : text) })
    }) as typeof createHash
    syncBuiltinESMExports()
    const { refused, messages } = await outcomesOf(program("B")).finally(() => {
      crypto.createHash = createHash
      syncBuiltinESMExports()
    })
    // (The callers of `same` name what they do not have.)
    expect(refused).toEqual(["same TSL-E122", "two TSL-E108", "four TSL-E108", "five TSL-E217", "six TSL-E217"])
    expect(messages).toMatch(/Pair__args\([0-9a-f]{64}\): two different instantiations have the same name/)
    expect(messages).toMatch(/List__args\([0-9a-f]{64}\): two different instantiations have the same name/)
    expect(messages).toMatch(/two different instantiations have the name same__args\([0-9a-f]{64}\)/)
  })
})
