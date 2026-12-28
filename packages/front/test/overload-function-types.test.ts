import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeEach, describe, expect, it } from "vitest"
import type { TsirFunction } from "@ts-lean/tsir"
import { extractProgram, extractTypeValid } from "../src/extract.ts"
import { memoInTests, type Extraction } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/** T-P6-98: a function type literal written in each signature of an overload set is one type when it states the same each time
 * (tempo's `format`: `partFilter?: (part: Part) => boolean`), although the checker makes it a new type at each place. The rule
 * for every other type is in `overloaded-functions.test.ts` (T-P6-85). */

const scratch: string[] = []
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})

function project(lines: readonly string[], extract: typeof extractTypeValid = extractTypeValid): Promise<Extraction> {
  const dir = mkdtempSync(join(tmpdir(), "tsl-overload-fn-types-"))
  scratch.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "ES2022", lib: ["es2022"], strict: true, module: "ESNext", moduleResolution: "bundler", noEmit: true, types: [] }, include: ["src"] }))
  mkdirSync(join(dir, "src"))
  writeFileSync(join(dir, "src/a.ts"), [...lines, ""].join("\n"))
  return extract(join(dir, "tsconfig.json"), { repoRoot: dir })
}

const named = (e: Extraction, name: string): TsirFunction => e.program.modules.flatMap((m) => m.functions).find((f) => f.name === name) ?? expect.fail(`no function ${name}`)
const status = (e: Extraction, name: string) => e.outcomes.filter((o) => o.decl.endsWith(`#${name}`)).map((o) => [o.status, ...o.codes].join(" "))
const messages = (e: Extraction, name: string): readonly string[] => e.program.diagnostics.map((d) => d.message).filter((m) => m.includes(`function ${name} is overloaded: `))

const TYPES = [
  "export interface Part { readonly token: string; readonly value: string }",
  "export type Filter = (part: Part) => boolean",
  "export type Step = (n: number) => number",
  "export type Map1<T> = (x: T) => T",
  "export function defaulted(n: number = 1): number { return n }",
]

describe("a function type literal that states the same in each signature is one type (T-P6-98)", () => {
  /** The sets, with `filter` and `step` written for the two function types. */
  const sets = (filter: string, step: string): readonly string[] => [
    ...TYPES,
    "export function format(time: number): string",
    `export function format(inputDate: string, format?: string, partFilter?: ${filter}): string`,
    `export function format(input: string | number, format: string = "long", partFilter?: ${filter}): string {`,
    "  const value = typeof input === \"string\" ? input : `${input}`",
    "  return partFilter === undefined || partFilter({ token: format, value }) ? value : \"\"",
    "}",
    "export function formatAll(s: string): string { return format(s.length) + format(s) + format(s, \"x\", (p) => p.token === \"x\") }",
    `export function formatBy(s: string, f: ${filter}): string { return format(s, "x", f) }`,
    `export function required(x: string, f: ${filter}): boolean`,
    `export function required(x: number, f: ${filter}): boolean`,
    `export function required(x: string | number, f: ${filter}): boolean { return f({ token: "t", value: typeof x === "string" ? x : "n" }) }`,
    // One overload: the implementation's type exactly, which the function as a value then has.
    `export function single(f: ${step}): number`,
    `export function single(f: ${step}): number { return f(1) }`,
    `export function singleOptional(f?: ${step}): number`,
    `export function singleOptional(f?: ${step}): number { return f === undefined ? 0 : f(1) }`,
    `export function valued(g: ${step}): number { const s = single; return s(g) }`,
    // The result, alone and in a union.
    `export function adder(x: string): ${step}`,
    `export function adder(x: number): ${step}`,
    `export function adder(x: string | number): ${step} { const by = typeof x === "string" ? x.length : x; return (n) => n + by }`,
    `export function maybe(x: string): (${step}) | undefined`,
    `export function maybe(x: number): (${step}) | undefined`,
    `export function maybe(x: string | number): (${step}) | undefined { return typeof x === "string" ? undefined : (n) => n + x }`,
  ]
  const NAMES = ["format", "formatAll", "formatBy", "required", "single", "singleOptional", "valued", "adder", "maybe"]
  const load = memoInTests(() => project(sets("(part: Part) => boolean", "(n: number) => number")))
  const loadNamed = memoInTests(() => project(sets("Filter", "Step")))
  let e!: Extraction, once!: Extraction
  beforeEach(async () => {
    e = await load()
    once = await loadNamed()
  })
  const withoutSpans = (f: TsirFunction): unknown => JSON.parse(JSON.stringify(f, (key, value: unknown) => (key === "span" ? undefined : value)))

  it.each(NAMES)("%s is extracted, as the same set with the type named once is", (name) => {
    expect(status(e, name)).toEqual(["extracted"])
    expect(status(once, name)).toEqual(["extracted"])
    expect(withoutSpans(named(e, name))).toEqual(withoutSpans(named(once, name)))
  })

  it("the filter parameter is an optional function of the part", () => {
    expect(named(e, "format").params[2]).toMatchObject({ name: "partFilter", type: { k: "option", none: "undef", some: { k: "fn", params: [{ k: "ref", decl: "t:src/a.ts#Part" }], result: { k: "bool" } } } })
  })
})

/** [name, the function type of the first signature, the implementation's, whether the two are one type]. */
const PAIRS: readonly (readonly [string, string, string, boolean])[] = [
  ["parameterName", "(a: number) => number", "(b: number) => number", true],
  ["aliasBeside", "Step", "(n: number) => number", true],
  ["aliasArguments", "Map1<number>", "(n: number) => number", true],
  ["optionalBoth", "(n?: number) => number", "(n?: number) => number", true],
  ["restBoth", "(...ns: number[]) => number", "(...ns: number[]) => number", true],
  ["namedParts", "(p: Part, q: Part | undefined) => Part", "(p: Part, q: Part | undefined) => Part", true],
  ["parameterType", "(n: 1 | 2) => number", "(n: number) => number", false],
  ["secondParameter", "(n: number, m: number) => number", "(n: number, m: string) => number", false],
  ["count", "(n: number) => number", "(n: number, m: number) => number", false],
  ["result", "(n: number) => 1 | 2", "(n: number) => number", false],
  ["resultVoid", "(n: number) => void", "(n: number) => undefined", false],
  ["resultAny", "(n: number) => any", "(n: number) => number", false],
  ["optional", "(n?: number) => number", "(n: number | undefined) => number", false],
  ["rest", "(...ns: number[]) => number", "(ns: number[]) => number", false],
  ["restElement", "(...ns: number[]) => number", "(n: number) => number", false],
  ["restReadonly", "(...ns: readonly number[]) => number", "(...ns: number[]) => number", false],
  ["argumentsOfAlias", "Map1<any>", "Map1<number>", false],
  // What the call signature does not show.
  ["thisParameter", "(this: Part, n: number) => number", "(this: Part, n: number) => number", false],
  ["thisDiffers", "(this: Part, n: number) => number", "(n: number) => number", false],
  ["predicate", "(x: unknown) => x is number", "(x: unknown) => x is string", false],
  ["predicateLost", "(x: unknown) => x is number", "(x: unknown) => boolean", false],
  ["generic", "<T>(n: number) => number", "<T>(n: number) => number", false],
  // Not a literal: the type of a declaration, whose defaulted parameter is optional with no `?`.
  ["declaration", "typeof defaulted", "(n: number) => number", false],
  // Inside the literal a type is compared by the checker's identity: an object type literal (a declaration per site) and another
  // function type literal are each a new type wherever they are written.
  ["objectLiteral", "(p: { readonly a: number }) => number", "(p: { readonly a: number }) => number", false],
  ["objectLiteralResult", "(n: number) => { readonly a: number }", "(n: number) => { readonly a: number }", false],
  ["functionParameter", "(f: (n: number) => number) => number", "(f: (n: number) => number) => number", false],
  ["functionResult", "(n: number) => (m: number) => number", "(n: number) => (m: number) => number", false],
]

describe("two function type literals are one type only when each parameter and the result are (T-P6-98)", () => {
  const load = memoInTests(() =>
    project([
      ...TYPES,
      ...PAIRS.flatMap(([name, overload, implementation]) => [
        `export function ${name}(f: ${overload}): number`,
        `export function ${name}(f: ${implementation}): number { return 1 }`,
        `export function ${name}Two(x: string, f: ${overload}): number`,
        `export function ${name}Two(x: string): number`,
        `export function ${name}Two(x: string, f?: ${implementation}): number { return 1 }`,
      ]),
      // Without the type check: TypeScript itself rejects some of the pairs, and the rule does not rely on that.
    ], extractProgram),
  )
  let e!: Extraction
  beforeEach(async () => void (e = await load()))

  it.each(PAIRS)("%s: `%s` and `%s`: %s", (name, _overload, _implementation, same) => {
    expect(status(e, name)).toEqual([same ? "extracted" : "refused TSL-E230"])
    expect(messages(e, name)).toEqual(same ? [] : [expect.stringContaining("call signature 1 passes ")])
    // Two overloads, and the function type a constituent of the implementation's optional parameter.
    expect(status(e, `${name}Two`)).toEqual([same ? "extracted" : "refused TSL-E230"])
    expect(messages(e, `${name}Two`)).toEqual(same ? [] : [expect.stringContaining("call signature 1 passes ")])
  })

  it("a union is compared by its other constituents too, in any order, and keeps its own identity when it has no function type literal", async () => {
    const step = "(n: number) => number"
    const e = await project([
      `export function absent(x: string): (${step}) | undefined`,
      `export function absent(x: string): (${step}) | null { return null }`,
      // The checker orders constituents by their declarations: `Mid` stands after the first literal and before the second.
      `type First = ${step}`,
      "interface Mid { readonly mid: string }",
      "export function other(x: string): First | Mid",
      `export function other(x: string): Mid | (${step}) { return { mid: x } }`,
      "export type Kind = \"text\" | \"count\"",
      "export function kind(x: string): Kind",
      "export function kind(x: string): \"text\" | \"count\" { return x === \"\" ? \"text\" : \"count\" }",
    ], extractProgram)
    expect(messages(e, "absent")).toEqual([expect.stringContaining("call signature 1 returns `((n: number) => number) | undefined` where the implementation returns `((n: number) => number) | null`")])
    // The set states one type; the union itself is not a modelled one.
    expect(status(e, "other")).toEqual(["refused TSL-E103"])
    expect(messages(e, "kind")).toEqual([expect.stringContaining("call signature 1 returns `Kind`")])
  })

  it("an object type literal inside the function type: the advice is to name the type once", () => {
    expect(messages(e, "objectLiteral")[0]).toContain("written alike but two types to the checker")
    expect(messages(e, "result")[0]).not.toContain("written alike")
  })
})
