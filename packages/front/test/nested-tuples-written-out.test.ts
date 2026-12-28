import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { asWritten, forEachNode, toCanonicalJson } from "@ts-lean/tsir"
import type { TsirModule, TsirProgram } from "@ts-lean/tsir"
import { extractProgram } from "../src/index.ts"
import { analyzeExactness } from "../src/ownership/exact.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-382: a tuple and a function type have no declaration, so a type that mentions the next one twice was written twice, at every level:
 * 12 levels took 3.7 MB of TSIR, 16 levels ended with `Invalid string length`. Growth is counted here in the nodes of the written text. */

const directories: string[] = []
afterAll(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

/** What a level is made of the next one with. */
const LEVELS = {
  tuple: (next: string) => `readonly [${next}, ${next}]`,
  function: (next: string) => `(f: ${next}) => ${next}`,
  lists: (next: string) => `readonly [readonly ${next}[], ${next}]`,
  options: (next: string) => `readonly [${next} | undefined, ${next}]`,
  maps: (next: string) => `readonly [ReadonlyMap<string, ${next}>, ${next}]`,
  three: (next: string) => `readonly [${next}, number, ${next}]`,
} as const
type Kind = keyof typeof LEVELS
/** The mapper refuses a type of more than 32 levels (TSL-E118), and a list, an option or a map is one. */
const DEEPEST: Readonly<Record<Kind, number>> = { tuple: 30, function: 30, three: 30, lists: 15, options: 15, maps: 15 }

/** The module of a program with one chain of types, used by functions and by a record. */
async function chain(kind: Kind, levels: number): Promise<TsirModule> {
  const directory = mkdtempSync(join(tmpdir(), "tsl-repeated-types-"))
  directories.push(directory)
  const types = Array.from({ length: levels }, (_, i) => `type A${i} = ${LEVELS[kind](`A${i + 1}`)}`)
  const compilerOptions = { target: "esnext", strict: true, exactOptionalPropertyTypes: true, noUncheckedIndexedAccess: false, module: "esnext", moduleResolution: "bundler", noEmit: true, types: [] }
  writeFileSync(join(directory, "tsconfig.json"), programConfig({ compilerOptions, include: ["./**/*.ts"] }))
  writeFileSync(join(directory, "index.ts"), `export interface Point { readonly x: number; readonly y: number }
${types.join("\n")}
type A${levels} = Point
export interface Holder { readonly a: A0; readonly list: readonly A0[] }
export function same(x: A0): A0 { return x }
export function held(h: Holder): A0 | undefined { return h.list[0] ?? h.a }
export function build(a: A0): Holder { const list = [a]; return { a, list } }
`)
  const { program } = await extractProgram("tsconfig.json", { repoRoot: directory })
  expect(program.diagnostics).toEqual([])
  const module = program.modules[0]!
  expect(module.functions.map((f) => f.name).sort()).toEqual(["build", "held", "same"])
  return module
}

function nodesOf(module: TsirModule): number {
  let nodes = 0
  // Parsed again: every mention is an object of its own, as it is in the text.
  forEachNode(JSON.parse(toCanonicalJson(module)), () => void nodes++)
  return nodes
}

describe("two types with one name", () => {
  // Found in 70 s by a search over the last member (T-P6-382, F1): each is `Tuple-11c199a254ae`.
  const P = "type P = readonly [number, number]\n"
  const ONE = 'type One = readonly [P, P, P, P, P, number, "q26751642"]\n'
  const OTHER = 'type Other = readonly [P, P, P, P, P, string, "q18052250"]\n'
  const extracted = async (files: Readonly<Record<string, string>>) => {
    const directory = mkdtempSync(join(tmpdir(), "tsl-one-name-"))
    directories.push(directory)
    const compilerOptions = { target: "esnext", strict: true, module: "nodenext", moduleResolution: "nodenext", noEmit: true, allowImportingTsExtensions: true, types: [] }
    writeFileSync(join(directory, "tsconfig.json"), programConfig({ compilerOptions, include: ["./**/*.ts"] }))
    for (const [name, text] of Object.entries(files)) writeFileSync(join(directory, name), text)
    const { program } = await extractProgram("tsconfig.json", { repoRoot: directory })
    expect(() => toCanonicalJson(program)).not.toThrow()
    return { functions: program.modules.flatMap((m) => m.functions.map((f) => f.id as string)).sort(), said: program.diagnostics.map((d) => `${d.span?.file}:${d.span?.line} ${d.code} ${d.message}`) }
  }

  it("the second one is refused, as the second of two records with one name is", async () => {
    const { functions, said } = await extracted({ "a.ts": `${P}${ONE}${OTHER}export function last(t: One): number { return t[5] }
export function text(t: Other): string { return t[5] }
export function again(t: One): One { return t }
` })
    expect(functions).toEqual(["v:a.ts#again", "v:a.ts#last"])
    expect(said).toContainEqual(expect.stringMatching(/^a\.ts:5 TSL-E108 .*Tuple-11c199a254ae: two different structural types have the same identity digest$/))
  })

  it("each of two modules has its own one, and no value of one goes for the other", async () => {
    const { functions, said } = await extracted({
      "a.ts": `${P}${ONE}export function one(t: One): One { return t }\n`,
      "b.ts": `${P}${OTHER}export function other(t: Other): Other { return t }\n`,
    })
    expect(functions).toEqual(["v:a.ts#one", "v:b.ts#other"])
    expect(said).toEqual([])
  })

  it("a generic function has an instance for one of them, and the call with the other is refused", async () => {
    const { functions, said } = await extracted({
      "a.ts": "export function first<T>(x: T, y: T): T { return x }\n",
      "b.ts": `import { first } from "./a.ts"\n${P}${ONE}export function one(t: One): One { return first(t, t) }\n`,
      "c.ts": `import { first } from "./a.ts"\n${P}${OTHER}export function other(t: Other): Other { return first(t, t) }\n`,
    })
    expect(functions).toEqual([expect.stringMatching(/^v:a\.ts#first__once\(Tuple-11c199a254ae[0-9a-f]{52}\)$/), "v:c.ts#other"])
    expect(said).toContainEqual(expect.stringMatching(/^b\.ts:4 TSL-E217 .*one uses v:a\.ts#first__once\(Tuple-11c199a254ae[0-9a-f]{52}\), and it is refused/))
  })
})

describe("a type that mentions another one twice, level after level", () => {
  it.each(Object.keys(LEVELS) as Kind[])("%s: each level adds what one level is", async (kind) => {
    const [six, fourteen] = [nodesOf(await chain(kind, 6)), nodesOf(await chain(kind, 14))]
    // Written out, 14 levels have more than 2^14 nodes. Asked before the deepest chain, which would not end then.
    expect(fourteen - six).toBeLessThan(8 * 32)
    const deepest = nodesOf(await chain(kind, DEEPEST[kind]))
    expect(deepest - fourteen).toBeLessThanOrEqual(2 * (fourteen - six) + 32)
  })

  it("30 levels in the operations of a program: narrowing, spreading, destructuring, a loop, a generic function, containers", { timeout: 60_000 }, async () => {
    // Asked first: written out, the program below would not end.
    expect(nodesOf(await chain("tuple", 12))).toBeLessThan(1000)
    const repoRoot = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
    const { program } = await extractProgram("packages/translate/test/fixtures/shared-types/tsconfig.json", { repoRoot })
    expect(program.diagnostics).toEqual([])
    const deep = program.modules.find((module) => module.path.endsWith("/deep.ts"))!
    expect(deep.functions).toHaveLength(29)
    expect(nodesOf(deep)).toBeLessThan(10000)
  })

  it("a generic function has an instance for each type that is written once", async () => {
    const directory = mkdtempSync(join(tmpdir(), "tsl-repeated-types-"))
    directories.push(directory)
    writeFileSync(join(directory, "tsconfig.json"), programConfig({ compilerOptions: { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true, types: [] }, include: ["./**/*.ts"] }))
    writeFileSync(join(directory, "index.ts"), `type Two<X> = readonly [X, X]
type Sixteen<X> = Two<Two<Two<Two<X>>>>
function first<X>(x: Two<X>): X { return x[0] }
export function ofNumbers(x: Two<Sixteen<number>>): Sixteen<number> { return first(x) }
export function ofStrings(x: Two<Sixteen<string>>): Sixteen<string> { return first(x) }
`)
    const { program } = await extractProgram("tsconfig.json", { repoRoot: directory })
    expect(program.diagnostics).toEqual([])
    const instances = program.modules[0]!.functions.filter((f) => f.name.startsWith("first"))
    expect(new Set(instances.map((f) => f.id)).size).toBe(2)
    expect(instances.map((f) => f.result)).toEqual(expect.arrayContaining(["ofNumbers", "ofStrings"].map((name) => program.modules[0]!.functions.find((f) => f.name === name)!.result)))
  })

  it("the declarations have the module's id and the place of the type's first mention", async () => {
    const module = asWritten({ modules: [await chain("tuple", 10)] }).modules[0]!
    const shared = module.types.filter((decl) => decl.name.startsWith("Tuple-"))
    expect(shared.length).toBeGreaterThan(1)
    const holder = module.types.find((decl) => decl.name === "Holder")!
    for (const decl of shared) {
      expect(decl.id).toBe(`t:index.ts#${decl.name}`)
      expect(decl.span).toEqual(holder.span)
    }
  })
})

describe("the analysis of exact values goes through each type once, not once for each path to it (T-P6-298 on T-P6-382)", () => {
  /** A program whose optional field at records with no tag makes the analysis ask every flow which keys its types hold. */
  const SOURCE = `type S = { readonly a: number; readonly b?: string }
type U = { readonly a: number } | { readonly b: string }
type Deep = readonly [number, string]
const has = (u: U): boolean => "b" in u
export function flows(n: number, x: Deep): boolean { const y = x; const s: S = n > 1 ? { a: n, b: "s" } : { a: n }; return has(s) && y[0] === n }
export function same(x: Deep): Deep { return x }
export function called(x: Deep): Deep { const y = same(x); return y }
`
  /** Far above what is read at 48 levels, and far below 2^24. */
  const LIMIT = 200_000

  /** How often the parts of a tuple are read when `Deep` has `levels` levels, each of them the next one twice. */
  function reads(program: TsirProgram, levels: number): number {
    let read = 0
    const level = (next: unknown): object => ({
      k: "tuple", readonly: true,
      get elems() {
        if (++read > LIMIT) throw new Error(`the parts of the tuples of ${levels} levels are read more than ${LIMIT} times`)
        return [next, next]
      },
    })
    let deep: unknown = { k: "num" }
    for (let i = 0; i < levels; i++) deep = level(deep)
    const deepened = (value: unknown): unknown =>
      Array.isArray(value) ? value.map(deepened)
      : typeof value !== "object" || value === null ? value
      : (value as { readonly k?: string }).k === "tuple" ? deep
      : Object.fromEntries(Object.entries(value).map(([key, part]) => [key, deepened(part)]))
    analyzeExactness(deepened(program) as TsirProgram)
    return read
  }

  it("48 levels are read twice as often as 24", async () => {
    const directory = mkdtempSync(join(tmpdir(), "tsl-deep-flows-"))
    directories.push(directory)
    const compilerOptions = { target: "esnext", strict: true, exactOptionalPropertyTypes: true, module: "esnext", moduleResolution: "bundler", noEmit: true, types: [] }
    writeFileSync(join(directory, "tsconfig.json"), programConfig({ compilerOptions, include: ["./**/*.ts"] }))
    writeFileSync(join(directory, "index.ts"), SOURCE)
    const { program } = await extractProgram("tsconfig.json", { repoRoot: directory })
    expect(program.diagnostics).toEqual([])
    const [twelve, twentyFour, fortyEight] = [reads(program, 12), reads(program, 24), reads(program, 48)]
    // The same number of reads for each level more.
    expect(twentyFour - twelve).toBeGreaterThan(0)
    expect(fortyEight - twentyFour).toBe(2 * (twentyFour - twelve))
  })
})
