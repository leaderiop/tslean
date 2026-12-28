import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { shareChecker } from "./support/kept-checker.ts"
import { programConfig } from "./support/program-config.ts"

shareChecker()

/** T-P6-544: an interface of the program, or of a package, merges with the library's and adds an overload, which the checker tries first.
 * The call runs the library's function, so a call typed by such an overload is refused, `TSL-E214`; one that takes an overload of the
 * library is lowered as before. */

const scratch: string[] = []
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})

const project = (files: Readonly<Record<string, string>>, options: Readonly<Record<string, unknown>> = {}) => {
  const dir = mkdtempSync(join(tmpdir(), "tsl-library-signature-"))
  scratch.push(dir)
  if (Object.values(files).some((text) => text.includes('from "effect"'))) symlinkSync(join(import.meta.dirname, "../../../node_modules"), join(dir, "node_modules"))
  const compilerOptions = { target: "ES2025", lib: ["es2025"], strict: true, noUncheckedIndexedAccess: true, module: "ESNext", moduleResolution: "bundler", noEmit: true, types: [], ...options }
  for (const [name, text] of Object.entries({ "tsconfig.json": programConfig({ compilerOptions, include: ["*.ts"] }), ...files })) {
    mkdirSync(dirname(join(dir, name)), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
  return extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
}

/** What each function of `a.ts` becomes: `extracted`, or its codes, with what each `TSL-E214` of an added overload names. */
async function outcomes(files: Readonly<Record<string, string>>, options?: Readonly<Record<string, unknown>>): Promise<Readonly<Record<string, string>>> {
  const e = await project(files, options)
  const said = new Map(e.program.diagnostics.map((d) => [d.span.line, /the call of `(.+)` is typed by an overload that (.+) adds to the library's/.exec(d.message)]))
  return Object.fromEntries(
    e.outcomes.filter((o) => o.decl.startsWith("v:a.ts#")).map((o) => {
      const added = said.get(o.span!.line)
      return [o.decl.slice("v:a.ts#".length), o.status === "extracted" ? "extracted" : [...o.codes, ...(added ? [added[1], "by", added[2]] : [])].join(" ")]
    }),
  )
}

const OWN = `
interface ReadonlyMap<K, V> { get(k: K): V }
interface Set<T> { has(x: unknown): x is T }
interface String { charCodeAt(i: number): string }
interface ReadonlyArray<T> {
  at(i: number): T
  includes(x: T): true
  indexOf(x: T): 0 | 1
  map(f: (x: T) => number): readonly string[]
  concat(...x: string[]): number
}
interface Math { max(...n: number[]): string; trunc(...n: number[]): string; round(...n: number[]): string }
interface JSON { stringify(x: number): number }
interface NumberConstructor { isFinite(x: unknown): x is string }
interface ObjectConstructor { fromEntries(o: readonly (readonly [string, number])[]): Record<string, string> }
interface StringConstructor { (n: number): number }
interface MapConstructor { new (n: string): Map<string, number> }
interface ErrorConstructor { new (n: number): Error }
declare function parseInt(s: string): string
`

describe("a call of a library function that an added declaration types is refused (T-P6-544)", () => {
  it("each at its call, by the name of the function and the file of the declaration", async () => {
    const seen = await outcomes({
      "own.d.ts": OWN,
      "a.ts": [
        "export const get = (m: ReadonlyMap<string, number>): number => m.get('x')",
        "export const has = (s: Set<number>, x: number | string): number => (s.has(x) ? x : 0)",
        "export const code = (s: string): string => s.charCodeAt(0)",
        "export const optional = (s: string | undefined): string | undefined => s?.charCodeAt(0)",
        "export const at = (s: readonly number[]): number => s.at(9)",
        "export const includes = (s: readonly number[]): true => s.includes(1)",
        "export const indexOf = (s: readonly number[]): 0 | 1 => s.indexOf(7)",
        "export const map = (s: readonly number[]): readonly string[] => s.map((x) => x + 1)",
        "export const max = (n: number): string => Math.max(n, 1)",
        "export const keyed = (n: number, k: 'trunc' | 'round'): string => Math[k](n)",
        "export const oneKey = (n: number, k: 'trunc'): string => Math[k](n)",
        "export const json = (n: number): number => JSON.stringify(n)",
        "export const guard = (n: number | string): string => (Number.isFinite(n) ? n : '')",
        "export const entries = (o: readonly (readonly [string, number])[]): Record<string, string> => Object.fromEntries(o)",
        "export const text = (n: number): number => String(n)",
        "export const parsed = (s: string): string => parseInt(s)",
        "export const made = (): Map<string, number> => new Map('ab')",
        "export const failed = (n: number): Error => new Error(n)",
        // The checker names the declaration of `Math.min`, which is the library's, and gives the result of both.
        "export const partly = (n: number, k: 'min' | 'trunc'): number | string => Math[k](n)",
        // As above, of `String#concat`; a call on a receiver of several types is refused without an added declaration too.
        "export const either = (s: string | readonly string[]): string | number => s.concat('a')",
        "export const uses = (m: ReadonlyMap<string, number>): number => get(m)",
        "",
      ].join("\n"),
    })
    const by = (name: string): string => `TSL-E214 ${name} by own.d.ts`
    expect(seen).toEqual({
      get: by("m.get"),
      has: by("s.has"),
      code: by("s.charCodeAt"),
      optional: by("s.charCodeAt"),
      at: by("s.at"),
      includes: by("s.includes"),
      indexOf: by("s.indexOf"),
      map: by("s.map"),
      max: by("Math.max"),
      keyed: by("Math[…]"),
      oneKey: by("Math[…]"),
      json: by("JSON.stringify"),
      guard: by("Number.isFinite"),
      entries: by("Object.fromEntries"),
      text: by("String"),
      parsed: by("parseInt"),
      made: by("Map"),
      failed: by("Error"),
      partly: by("Math[…]"),
      either: "TSL-E214",
      uses: "TSL-E217",
    })
  })

  it("nothing else is lost: another overload of the same function, another function, a class of the program, a program without added ones", async () => {
    const files = {
      "a.ts": [
        "export const at = (s: readonly string[]): string | undefined => s.at(9)",
        "export const code = (s: string): number => s.charCodeAt(0)",
        "export const keyed = (n: number, k: 'trunc' | 'round'): number => Math[k](n)",
        "export const text = (n: boolean): string => String(n)",
        "export const literal = (s: 'a' | 'b'): boolean => s.includes('a')",
        "export const floor = (n: number): number => Math.floor(n)",
        "export const failed = (m: string): number => { throw new Error(m) }",
        "export class Wrong extends Error { constructor(m: string) { super(m) } }",
        "export const own = (m: string): number => { throw new Wrong(m) }",
        "",
      ].join("\n"),
    }
    const added = `
interface ReadonlyArray<T> { at(i: 'last'): T; isEmpty: boolean }
interface String { charCodeAt(i: 'last'): string; includes(i: 'last'): string; shout(): number }
interface Math { max(n: string): string }
interface StringConstructor { (n: symbol, m: number): number }
interface ErrorConstructor { new (n: number): Error }
`
    const plain = await outcomes(files)
    expect(new Set(Object.values(plain))).toEqual(new Set(["extracted"]))
    expect(await outcomes({ ...files, "own.d.ts": added })).toEqual(plain)
  })

  it("a value whose elements an added iterator types: what a function of the library takes, and a spread", async () => {
    const e = await project({
      "own.d.ts": `
interface ReadonlyArray<T> { [Symbol.iterator](): ArrayIterator<string> }
interface ReadonlySet<T> { [Symbol.iterator](): SetIterator<string> }
interface String { [Symbol.iterator](): StringIterator<number> }
`,
      "a.ts": [
        "export const list = (s: readonly number[]): readonly string[] => Array.from(s)",
        "export const either = (s: 'ab' | 'c'): readonly number[] => [...s]",
        "export const bound = <T extends readonly number[]>(s: T): readonly string[] => Array.from(s)",
        "export const usesBound = (s: readonly number[]): readonly string[] => bound(s)",
        "export const text = (s: string): readonly number[] => Array.from(s)",
        "export const letters = (s: string): readonly number[] => [...s]",
        "export const set = (s: ReadonlySet<number>): readonly string[] => [...s]",
        "export const other = (s: Set<number>): readonly number[] => [...s]",
        "export const count = (s: ReadonlySet<number>): number => Math.max(s.size, s.has(1) ? 1 : 0)",
        "export const own = (s: ReadonlySet<number>): boolean => count(s) > 0",
        "export const all = (...xs: readonly string[]): number => xs.length",
        "export const spread = (s: readonly number[]): number => all(...s)",
        "",
      ].join("\n"),
    })
    const by = e.program.diagnostics.filter((d) => d.code === "TSL-E214").map((d) => `${d.span.line} ${/typed by an iterator that (.+) adds to the library's/.exec(d.message)?.[1]}`)
    expect([...new Set(by)].sort()).toEqual(["1", "12", "2", "3", "5", "6", "7"].map((line) => `${line} own.d.ts`))
    expect(e.outcomes.filter((o) => o.status === "extracted").map((o) => o.decl)).toEqual(["other", "count", "own", "all"].map((name) => `v:a.ts#${name}`))
  })

  it("a value of a package's own type, which writes its iterator itself, is not touched", async () => {
    const e = await project({
      "a.ts": [
        'import { Effect } from "effect"',
        "export const pushed = (e: Effect.Effect<number>, xs: readonly Effect.Effect<number>[]): number => { const r = [...xs]; r.push(e); return r.length }",
        "export const listed = (n: number): number => Array.of(Effect.succeed(n)).length",
        "",
      ].join("\n"),
    })
    expect(e.program.diagnostics).toEqual([])
    expect(e.outcomes.map((o) => `${o.decl} ${o.status}`)).toEqual(["v:a.ts#pushed extracted", "v:a.ts#listed extracted"])
  })

  it("an added member of a new name has no value, as before", async () => {
    expect(
      await outcomes({
        "own.d.ts": "interface String { shout(): number; readonly loud: number }\n",
        "a.ts": "export const call = (s: string): number => s.shout()\nexport const read = (s: string): number => s.loud\n",
      }),
    ).toEqual({ call: "TSL-E213", read: "TSL-E214" })
  })

  it("the declaration may stand in a module, in a package, or in a folder that has the names of TypeScript's", async () => {
    const use = "export const f = (s: string): string => s.charCodeAt(0)\n"
    const own = "interface String { charCodeAt(i: number): string }\n"
    expect(await outcomes({ "a.ts": `declare global { ${own.trim()} }\n${use}` })).toEqual({ f: "TSL-E214 s.charCodeAt by a.ts" })
    expect(
      await outcomes({ "a.ts": use, "node_modules/own/package.json": '{"name":"own","version":"1.0.0","types":"index.d.ts"}', "node_modules/own/index.d.ts": own }, { types: ["own"] }),
    ).toEqual({ f: "TSL-E214 s.charCodeAt by the package own" })
    expect(await outcomes({ "a.ts": `/// <reference path="./typescript/lib/lib.own.d.ts" />\n${use}`, "typescript/lib/lib.own.d.ts": own })).toEqual({
      f: "TSL-E214 s.charCodeAt by typescript/lib/lib.own.d.ts",
    })
  })
})
