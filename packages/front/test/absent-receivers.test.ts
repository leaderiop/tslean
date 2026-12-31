import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterAll, describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-740: a comment silences the error of a read through a value that may be absent. JavaScript throws there, and the model read
 * `undefined`, so the declaration is refused. */

const PRE = `import type { P } from "p"
type R = { v?: string }
type U = { readonly v: unknown }
type D = { readonly v: { readonly w?: string } }
const generic = <T extends R | undefined>(e: T): string | undefined => {
  // @ts-ignore
  return e.v
}
class K {
  readonly q: number
  constructor(q: number) { this.q = q }
  twice(): number { return this.q * 2 }
}
`
/** What a function gets that does not get the absent value itself. */
const GIVEN: Readonly<Record<string, unknown>> = { nullInChain: { b: null }, undefinedInChain: {}, elementInChain: { b: null }, callInChain: {}, afterChainOfNull: { b: null }, elementOfChain: [], keyOfChain: {}, callOfChain: [], reduceOfChain: [], dictionaryOfChain: {} }
/** Each a function of the value `e`, with its type: Node throws a TypeError. */
const REFUSED: Readonly<Record<string, readonly [type: string, body: string, code: string]>> = {
  field: ["R | undefined", "return e.v", "TSL-E214"],
  unknownField: ["U | null", "return e.v === undefined", "TSL-E214"],
  keyedField: ["R | undefined", 'return e["v"]', "TSL-E214"],
  afterChain: ["D | undefined", "return (e?.v).w", "TSL-E214"],
  nullInChain: ["{ readonly b: { readonly c: number } | null }", "return e?.b.c", "TSL-E214"],
  undefinedInChain: ["{ readonly b?: { readonly c: number } }", "return e?.b.c", "TSL-E214"],
  elementInChain: ["{ readonly b: readonly number[] | null }", "return e?.b[0]", "TSL-E214"],
  callInChain: ["{ readonly b?: string }", "return e?.b.trim()", "TSL-E214"],
  afterChainOfNull: ["{ readonly b: { readonly c: number } | null }", "return (e?.b).c", "TSL-E214"],
  elementOfChain: ["readonly { readonly c: number }[]", "return e?.[0].c", "TSL-E214"],
  keyOfChain: ["{ readonly b?: { readonly c: number } }", 'return e?.["b"].c', "TSL-E214"],
  reduceOfChain: ["readonly number[]", "return e?.reduce((a: { c: number } | undefined, b) => (b > 0 ? { c: b } : a), undefined).c", "TSL-E214"],
  callOfChain: ["readonly { readonly c: number }[]", "return e?.find((x) => x.c > 0).c", "TSL-E214"],
  defaultOfCall: ["readonly number[] | undefined", "return e.at(0) ?? 9", "TSL-E214"],
  defaultOfGet: ["ReadonlyMap<string, number> | undefined", 'return e.get("a") ?? 9', "TSL-E214"],
  dictionaryOfChain: ["Readonly<Record<string, { readonly c: number }>>", "return e?.a.c", "TSL-E214"],
  element: ["readonly number[] | undefined", "return e[0]", "TSL-E214"],
  comparedElement: ["readonly number[] | null", "return e[0] === 1", "TSL-E214"],
  unit: ["string | null", 'return e[0] === "x"', "TSL-E214"],
  elementWithDefault: ["readonly number[] | undefined", "return e[0] ?? 9", "TSL-E214"],
  keyOfDictionary: ["Readonly<Record<string, number>> | undefined", 'return e["a"] ?? 9', "TSL-E214"],
  nameOfDictionary: ["Readonly<Record<string, number>> | null", "return e.a ?? 9", "TSL-E214"],
  tag: ["{ readonly k: 'a'; readonly v: number } | { readonly k: 'b'; readonly w: string } | null", 'return e.k === "a"', "TSL-E214"],
  tagOfOne: ["{ readonly k: 'a'; readonly v: number } | { readonly k: 'b'; readonly w: string } | null", 'return e.k === "a" ? 1 : 2', "TSL-E214"],
  tagOfSwitch: ["{ readonly k: 'a'; readonly v: number } | { readonly k: 'b'; readonly w: string } | null", 'switch (e.k) { case "a": return 1; default: return 2 }', "TSL-E214"],
  lengthOfTuple: ["readonly [number, number] | null", "return e.length", "TSL-E214"],
  length: ["string | null | undefined", "return e.length", "TSL-E214"],
  call: ["readonly number[] | undefined", "return e.indexOf(1)", "TSL-E214"],
  textCall: ["string | null", "return e.trim()", "TSL-E214"],
  packageCall: ["P | undefined", "return e.m(1)", "TSL-E214"],
  ofGeneric: ["R | undefined", "return generic(e)", "TSL-E217"],
  method: ["K | undefined", "return e.twice()", "TSL-E213"],
  callOfField: ["{ readonly g: () => number } | undefined", "return e.g()", "TSL-E214"],
  write: ["R | undefined", 'e.v = "a"; return 1', "TSL-E314"],
  update: ["{ v: number } | undefined", "e.v += 1; return 1", "TSL-E314"],
  writeElement: ["number[] | null", "e[0] = 1; return 1", "TSL-E314"],
  push: ["number[] | undefined", "e.push(1); return 1", "TSL-E214"],
  pattern: ["R | undefined", "const { v } = e; return v", "TSL-E230"],
  arrayPattern: ["readonly number[] | null", "const [v] = e; return v", "TSL-E230"],
  key: ["R | undefined", 'return "v" in e', "TSL-E201"],
}
/** The same reads where TypeScript has no error, or where a claim of the program stands for it. */
const ACCEPTED: Readonly<Record<string, readonly [type: string, body: string]>> = {
  chain: ["R | undefined", "return e?.v"],
  restOfChain: ["D | undefined", "return e?.v.w"],
  chainOfElements: ["readonly { readonly v?: string }[] | null", "return e?.[0]?.v"],
  chainOfTuple: ["readonly [{ readonly c: number }] | undefined", "return e?.[0].c"],
  chainOfKey: ["D | undefined", 'return e?.["v"].w'],
  chainOfClaim: ["R | undefined", "return e?.v!.length"],
  chainOfTested: ["{ readonly b?: { readonly c: number } } | undefined", "return e?.b === undefined ? 7 : e?.b.c"],
  chainOfSlices: ["readonly number[] | undefined", "return e?.slice(1).length"],
  chainOfSum: ["readonly number[] | undefined", "return e?.reduce((a, b) => a + b).toFixed()"],
  chainOfReduce: ["readonly number[] | undefined", "return e?.reduce((a, b) => ({ c: a.c + b }), { c: 0 }).c"],
  chainOfCalls: ["string | undefined", "return e?.trim().toUpperCase()"],
  tested: ["R | undefined", 'return e === undefined ? "z" : e.v'],
  elementTestedInChain: ["readonly R[] | undefined", "return e?.[0] === undefined ? 7 : e?.[0].v"],
  tagOfTested: ["{ readonly k: 'a'; readonly v: number } | { readonly k: 'b'; readonly w: string } | null", 'return e !== null && e.k === "a"'],
  tagOfChain: ["{ readonly k: 'a'; readonly v: number } | { readonly k: 'b'; readonly w: string } | null", 'return e?.k === "a"'],
  left: ["readonly number[] | null", "if (e === null) return 7; return e[0]"],
  claimed: ["R | undefined", "return e!.v"],
  claimedElement: ["readonly number[] | undefined", "return e![0]"],
  asserted: ["R | undefined", "return (e as R).v"],
}

/** Where nobody asks TypeScript to say that an element may be absent, it is there. */
const UNASKED: Readonly<Record<string, readonly [string, string]>> = {
  elementUnasked: ["readonly R[] | undefined", "return e?.[0].v"],
  keyUnasked: ["Readonly<Record<string, R>> | undefined", 'return e?.["a"].v'],
}
const configOf = (noUncheckedIndexedAccess: boolean, files: readonly string[]): string =>
  programConfig({ compilerOptions: { target: "es2023", module: "nodenext", moduleResolution: "nodenext", strict: true, noUncheckedIndexedAccess, noEmit: true, types: [], erasableSyntaxOnly: true }, files: [...files] })

const functions = (rows: Readonly<Record<string, readonly [string, string, ...unknown[]]>>, comment: string): string =>
  Object.entries(rows).map(([name, [type, body]]) => `export function ${name}(e: ${type}): unknown {\n${comment}  ${body}\n}\n`).join("")

const dir = mkdtempSync(join(tmpdir(), "tsl-absent-"))
const codes = memoInTests(async (): Promise<ReadonlyMap<string, readonly string[]>> => {
  mkdirSync(join(dir, "node_modules/p"), { recursive: true })
  const files = {
    "package.json": '{"type":"module"}',
    "node_modules/p/package.json": '{"name":"p","version":"1.0.0","type":"module","types":"index.d.ts"}',
    "node_modules/p/index.d.ts": "export interface P { m(a: number): number }\n",
    "refused.ts": PRE + functions(REFUSED, "  // @ts-ignore\n"),
    "accepted.ts": PRE.replace(/const generic[^]*/, "").replace(/import.*\n/, "") + functions(ACCEPTED, ""),
    "unasked.ts": "interface R { readonly v: number }\n" + functions(UNASKED, ""),
    "tsconfig.json": configOf(true, ["refused.ts", "accepted.ts"]),
    "unasked.json": configOf(false, ["unasked.ts"]),
  }
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text)
  const outcomes = [...(await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })).outcomes, ...(await extractTypeValid(join(dir, "unasked.json"), { repoRoot: dir })).outcomes]
  return new Map(outcomes.map((outcome) => [outcome.decl, outcome.status === "refused" ? outcome.codes : []]))
})
afterAll(() => rmSync(dir, { recursive: true, force: true }))

describe("a read through a value that may be absent (T-P6-740)", () => {
  it.each(Object.entries(REFUSED))("%s is refused, and Node throws", async (name, [type, , code]) => {
    expect((await codes()).get(`v:refused.ts#${name}`)).toEqual([code])
    const node = (await import(pathToFileURL(join(dir, "refused.ts")).href)) as Record<string, (e: unknown) => unknown>
    expect(() => node[name]!(name in GIVEN ? GIVEN[name] : type.endsWith("null") ? null : undefined)).toThrow(TypeError)
  })

  it.each(Object.keys(ACCEPTED))("%s is accepted", async (name) => {
    expect((await codes()).get(`v:accepted.ts#${name}`)).toEqual([])
  })

  it.each(Object.keys(UNASKED))("%s is accepted without noUncheckedIndexedAccess", async (name) => {
    expect((await codes()).get(`v:unasked.ts#${name}`)).toEqual([])
  })
})
