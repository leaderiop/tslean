import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { Session } from "node:inspector"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"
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
    const names = alongEachPath(small, large).map(({ name }) => name.replace(/@\d+$/, "").trim())
    expect([...new Set(names)].toSorted()).toEqual(["front/src/nesting.ts", "front/src/nesting.ts children", "front/src/specs.ts emit", "front/src/specs.ts renderNested", "front/src/types/other-modules.ts", "front/src/types/other-modules.ts visit"])
  })
})
