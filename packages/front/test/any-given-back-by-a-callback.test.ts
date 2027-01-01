import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"

/* T-P6-487: a call whose callback gives back a type with an `any` anywhere in it is refused for the `any`. The place of the call decides the
 * type of the result (T-P6-334), and the relation of the two said that a value could land at a record which the program does not have. */

const K = "readonly k: readonly number[]"
const KIDS = "interface F { readonly n: number; readonly kids: readonly F[] }\n"
/** `v` is `unknown`, and a list by its test: each element is an `any` of the checker. */
const proved = (result: string, call: string, before = ""): string => `${before}export function f(v: unknown): ${result} { return Array.isArray(v) ? ${call} : [] }`
const typed = (result: string, call: string, before = ""): string => `${before}export function f(v: readonly { readonly n: number }[]): ${result} { return ${call} }`
/** A generic function of the program gives the element back inside a type of its own. */
const through = (type: string, value: string, demanded: string): string =>
  proved(`readonly { readonly m: ${demanded}; ${K} }[]`, "v.map((x) => ({ m: g(x), k: [] }))", `function g<T>(t: T): ${type} { return ${value} }\n`)

/** The program, and the type that the message names. */
const ANY: Readonly<Record<string, readonly [program: string, type: string]>> = {
  "a list": [proved("readonly unknown[]", "v.map((x) => [x])"), "any[]"],
  "a list where lists are demanded": [proved("readonly (readonly unknown[])[]", "v.map((x) => [x])"), "any[]"],
  "a record": [proved("readonly { readonly x: unknown }[]", "v.map((x) => ({ x }))"), "{ x: any; }"],
  "a record where anything is demanded": [proved("readonly unknown[]", "v.map((x) => ({ x }))"), "{ x: any; }"],
  "a record with an empty list": [proved("readonly unknown[]", "v.map((x) => ({ x, k: [] }))"), "{ x: any; k: never[]; }"],
  "a list in a record in a record": [proved(`readonly { readonly a: { readonly b: readonly unknown[] }; ${K} }[]`, "v.map((x) => ({ a: { b: [x] }, k: [] }))"), "{ a: { b: any[]; }; k: never[]; }"],
  "a tuple": [proved("readonly (readonly [unknown, readonly number[]])[]", "v.map((x) => [x, []])"), "[any, never[]]"],
  "the result of a function": [proved(`readonly { readonly g: () => unknown; ${K} }[]`, "v.map((x) => ({ g: () => x, k: [] }))"), "{ g: () => any; k: never[]; }"],
  "a parameter of a function": [through("(a: T) => number", "() => 1", "(a: unknown) => number"), "{ m: (a: any) => number; k: never[]; }"],
  "a type argument": [through("ReadonlyMap<string, T>", 'new Map([["a", t]])', "ReadonlyMap<string, unknown>"), "{ m: ReadonlyMap<string, any>; k: never[]; }"],
  "the values of every key": [through("{ readonly [key: string]: T }", "({ a: t })", "{ readonly [key: string]: unknown }"), "{ m: { readonly [key: string]: any; }; k: never[]; }"],
  "a mapped type": [through("Readonly<Record<string, T>>", "({ a: t })", "Readonly<Record<string, unknown>>"), "{ m: Readonly<Record<string, any>>; k: never[]; }"],
  "a part of an intersection": [through("{ readonly a: T } & { readonly b: number }", "({ a: t, b: 1 })", "{ readonly a: unknown; readonly b: number }"), "{ m: { readonly a: any; } & { readonly b: number; }; k: never[]; }"],
  "a member of a union": [through("{ readonly a: T } | null", "({ a: t })", "{ readonly a: unknown } | null"), "{ m: { readonly a: any; } | null; k: never[]; }"],
  "flatMap with a list": [proved(`readonly { readonly x: unknown; ${K} }[]`, "v.flatMap((x) => [{ x, k: [] }])"), "{ x: any; k: never[]; }"],
  "a call in an argument": [`function size(r: readonly unknown[]): number { return r.length }\nexport function f(v: unknown): number { return Array.isArray(v) ? size(v.map((x) => ({ x }))) : 0 }`, "{ x: any; }"],
  "beside the fields of a record that is spread": [typed("readonly { readonly n: number; readonly kids: readonly F[]; readonly z: unknown }[]", 'v.map((q) => ({ ...q, kids: [], z: JSON.parse("1") }))', KIDS), "{ n: number; kids: never[]; z: any; }"],
}

/** A type that holds a larger one of its own, without end, and no `any`: the search for one has to stop. */
const ENDLESS = through("Nest<number>", "({ next: null })", "unknown").replace("function g", "interface Nest<A> { readonly next: Nest<readonly A[]> | null }\nfunction g")
/** What is no case of it: the code, or `undefined` for a program that is accepted. */
const OTHER: Readonly<Record<string, readonly [program: string, code: string | undefined]>> = {
  "an `any` alone": [proved("readonly unknown[]", "v.map((x) => x)"), "TSL-E100"],
  "an `any` of `JSON.parse`": [typed(`readonly { readonly j: unknown; ${K} }[]`, 'v.map(() => ({ j: JSON.parse("1"), k: [] }))'), "TSL-E100"],
  "no `any` in the result, and one that goes in": [proved(`readonly { readonly x: string; ${K} }[]`, "v.map((x) => ({ x: x as string, k: [] }))"), "TSL-E305"],
  "a type that grows": [ENDLESS, "TSL-E305"],
  "a class whose method takes an `any`, beside a field of another type": ["class Meth { readonly n: number = 1; go(a: any): number { return 1 } }\nexport function f(v: readonly { readonly o: unknown; readonly e: Meth }[]): readonly { readonly m: unknown; readonly e: Meth; readonly k: readonly number[] }[] { return v.map((q) => ({ m: q.o, e: q.e, k: [] })) }", "TSL-E305"],
  "an element with a type": [proved(`readonly { readonly x: string; ${K} }[]`, "v.map((x: string) => ({ x, k: [] }))"), undefined],
  "a list of its own kind": [typed("readonly F[]", "v.map((q) => ({ ...q, kids: [] }))", KIDS), undefined],
  "one by `flatMap`": [typed("readonly F[]", "v.flatMap((q) => [{ ...q, kids: [] }])", KIDS), undefined],
  "one in a list in a record": [typed("readonly { readonly all: readonly F[] }[]", "v.map((q) => ({ all: [{ ...q, kids: [] }] }))", KIDS), undefined],
}

const programs = [...Object.values(ANY), ...Object.values(OTHER)].map(([program]) => program)
const read = memoInTests(async () => {
  const root = mkdtempSync(join(tmpdir(), "tsl-any-back-"))
  try {
    writeFileSync(join(root, "tsconfig.json"), programConfig({ compilerOptions: { target: "esnext", lib: ["ESNext"], strict: true, types: [], module: "esnext", moduleResolution: "bundler", moduleDetection: "force", noEmit: true }, include: ["*.ts"] }))
    for (const [i, program] of programs.entries()) writeFileSync(join(root, `p${i}.ts`), `${program}\n`)
    const { program, outcomes } = await extractTypeValid(join(root, "tsconfig.json"), { repoRoot: root })
    return programs.map((_, i) => ({
      status: outcomes.find(({ decl }) => decl === `v:p${i}.ts#f`)?.status,
      codes: outcomes.find(({ decl }) => decl === `v:p${i}.ts#f`)?.codes,
      // A generic function that no call fixes has a refusal of its own.
      said: program.diagnostics.filter(({ span, code }) => span.file === `p${i}.ts` && code !== "TSL-E122").map(({ code, message }) => `${code} ${message}`),
    }))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

describe("a callback that gives back an `any` inside of something (T-P6-487)", { timeout: 120_000 }, () => {
  it.each(Object.entries(ANY).map(([name, [, type]], i) => [name, type, i] as const))("is refused for the `any`: %s", async (_, type, i) => {
    expect((await read())[i]).toEqual({ status: "refused", codes: ["TSL-E100"], said: [`TSL-E100 A value typed \`any\` cannot be verified: the callback gives back \`${type}\`, which has an \`any\` in it`] })
  })
  it.each(Object.entries(OTHER).map(([name, [, code]], i) => [name, code, Object.keys(ANY).length + i] as const))("is not what is said of: %s", async (_, code, i) => {
    const found = (await read())[i]!
    expect([found.status, ...(found.codes ?? [])]).toEqual(code === undefined ? ["extracted"] : ["refused", code])
    expect(found.said.filter((text) => text.includes("the callback gives back"))).toEqual([])
  })
})
