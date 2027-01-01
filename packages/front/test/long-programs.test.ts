import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import type { TsirProgram } from "@ts-lean/tsir"
import { below } from "../../../tests/support/random.ts"
import { translate } from "../../translate/src/index.ts"
import { extractProgram } from "../src/extract.ts"
import { caches, type GenericInstance, newTypeMapContext } from "../src/types/context.ts"
import { repeatedExpansion } from "../src/types/mapped-once.ts"
import { callsMade } from "./support/calls-made.ts"
import { programConfig } from "./support/program-config.ts"
import { outcomesOnOneMegabyte } from "./support/program-worker.ts"

/** T-P6-410: a program twice as long costs twice as much, and no walk over it needs a stack as deep as it is long. */
const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

/** A directory with the program `source`. */
function written(source: string): string {
  const dir = mkdtempSync(join(tmpdir(), "tslean-long-"))
  dirs.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "esnext", strict: true, module: "nodenext", moduleResolution: "nodenext", noEmit: true, types: [] }, include: ["./*.ts"] }))
  writeFileSync(join(dir, "index.ts"), source)
  return dir
}
async function programOf(source: string): Promise<TsirProgram> {
  const dir = written(source)
  return (await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })).program
}
const emittedOf = (modules: TsirProgram["modules"]): number => [...translate(modules).declarations.values()].filter((d) => d.status === "emitted").length
/** Extracts and translates `source`; the number of its declarations that are emitted. */
const emitted = async (source: string): Promise<number> => emittedOf((await programOf(source)).modules)

const lines = (n: number, line: (i: number) => string): string => Array.from({ length: n }, (_, i) => `${line(i)}\n`).join("")
const V = "interface V { v: number }\n"
const FN = "export type F = (n: number) => number\nexport const f = (n: number): number => n\n"
const body = (n: number, line: (i: number) => string): string => `${V}export function all(o: V): number { let s = 0\n${lines(n, line)}return s }\n`
/** `n` locals that start with `init`; then each takes what the next one is, so that `last` goes back over all of them, against the order of the statements. */
const againstOrder = (n: number, type: string, init: string, last: string): string =>
  lines(n, (i) => `let a${i}: ${type} = ${init}`) + lines(n, (i) => `a${i} = ${i === n - 1 ? last : `a${i + 1}`}`)
/** The programs, by their length. `emits`: how many declarations of one of length `n` are emitted. */
/* `from`: the shorter of the two lengths, where 60 is too short to tell. */
const SHAPES: Readonly<Record<string, { readonly of: (n: number) => string; readonly emits: (n: number) => number; readonly from?: number }>> = {
  "functions that hand an object on, callee first": { of: (n) => V + lines(n, (i) => `export function f${i}(o: V, g: () => void): number { ${i === 0 ? "g()" : `f${i - 1}(o, g)`}; return o.v }`), emits: (n) => n + 1 },
  "functions that answer an object, caller first": { of: (n) => V + lines(n, (i) => `export function f${i}(o: V): V { return ${i === n - 1 ? "o" : `f${i + 1}(o)`} }`), emits: (n) => n + 1 },
  "functions that write into an object they are given, which is refused, caller first": { of: (n) => V + lines(n, (i) => `function f${i}(o: V): void { ${i === n - 1 ? "o.v = 1" : `f${i + 1}(o)`} }`) + "export function f(k: number): number { const o: V = { v: k }; f0(o); return o.v }", emits: () => 1, from: 240 },
  "a ring of functions": { of: (n) => V + lines(n, (i) => `export function f${i}(o: V, g: () => void, k: number): number { if (k > 0) f${(i + 1) % n}(o, g, k - 1); ${i === 0 ? "g(); " : ""}return o.v }`), emits: (n) => n + 1 },
  "functions that throw, caller first": { of: (n) => lines(n, (i) => `export function f${i}(n: number): number { ${i === n - 1 ? `if (n > 3) throw new Error("e"); return n` : `return f${i + 1}(n) + 1`} }`), emits: (n) => n },
  "functions refused one after the other": { of: (n) => lines(n, (i) => `function f${i}(n: number): number { return ${i === n - 1 ? "eval(\"1\")" : `f${i + 1}(n)`} }`) + "export const one = 1", emits: () => 1, from: 240 },
  "types that mention the next one": { of: (n) => lines(n, (i) => `export interface I${i} { readonly n: number${i === n - 1 ? "" : `; readonly a: I${i + 1} | undefined`} }`) + "export const f = (x: I0): number => x.n", emits: (n) => n + 1 },
  "a ring of types": { of: (n) => lines(n, (i) => `export interface I${i} { readonly n: number; readonly a: I${(i + 1) % n} | undefined }`), emits: (n) => n, from: 240 },
  "unions whose members hold the next one": { of: (n) => lines(n, (i) => `export interface A${i} { readonly tag: "a"; readonly next: ${i === n - 1 ? "number" : `U${i + 1}`} }\nexport interface B${i} { readonly tag: "b" }\nexport type U${i} = A${i} | B${i}`), emits: (n) => 5 * n },
  "function literals in one body": { of: (n) => body(n, (i) => `const a${i} = (x: number): number => x + o.v; s = s + a${i}(${i})`), emits: () => 2 },
  "function literals that throw": { of: (n) => body(n, (i) => `const a${i} = (x: number): number => { throw new Error("x") }; s = s + a${i}(1)`), emits: () => 2 },
  "function literals used later": { of: (n) => body(n, (i) => `const a${i} = (x: number): number => x + o.v`) .replace("return s", `${lines(n, (i) => `s = s + a${i}(1)`)}return s`), emits: () => 2 },
  "callbacks in one body": { of: (n) => `export function all(xs: readonly number[], k: number): number { let s = 0\n${lines(n, (i) => `s = s + xs.map((x) => x + k + ${i}).length`)}return s }`, emits: () => 1 },
  "statements": { of: (n) => body(n, (i) => `s = s + ${i}`), emits: () => 2 },
  "branches": { of: (n) => body(n, (i) => `if (s === ${i}) { s = s + 1 }`), emits: () => 2 },
  "loops": { of: (n) => `export function all(xs: readonly number[]): number { let s = 0\n${lines(n, () => "for (const x of xs) s = s + x")}return s }`, emits: () => 1 },
  "cases of a switch": { of: (n) => `export function f(k: number): number { switch (k) {\n${lines(n, (i) => `case ${i}: return ${i + 1}`)}default: return k } }`, emits: () => 1 },
  "members of a union": { of: (n) => `export type U = ${Array.from({ length: n }, (_, i) => `{ k: "a${i}"; v: number }`).join(" | ")}\nexport const m = (v: number): U => ({ k: "a0", v })`, emits: (n) => n + 2 },
  "cases of a switch over a union, one for each member": { of: (n) => `export type U = ${Array.from({ length: n }, (_, i) => `{ readonly k: "a${i}"; readonly v${i}: number }`).join(" | ")}\nexport function f(u: U): number { switch (u.k) {\n${lines(n, (i) => `case "a${i}": return u.v${i}`)}} }`, emits: (n) => n + 3 },
  "classes that hold the next one": { of: (n) => lines(n, (i) => { const next = i === n - 1 ? "number" : `C${i + 1}`; return `export class C${i} { readonly n: ${next}; constructor(n: ${next}) { this.n = n } }` }) + "export const f = (x: C0): C0 => x", emits: (n) => 2 * n + 1 },
  "instances of a generic type, each around the next one": { of: (n) => "interface Box<T> { readonly v: T }\n" + lines(n, (i) => `export interface I${i} { readonly n: ${i === n - 1 ? "number" : `Box<I${i + 1}>`} }`) + "export const f = (x: I0): I0 => x", emits: (n) => 2 * n },
  "constants that name the one before, each called": { of: (n) => FN + lines(n, (i) => `export const c${i}: F = ${i === 0 ? "f" : `c${i - 1}`}\nexport function g${i}(n: number): number { return c${i}(n) }`), emits: (n) => 2 * n + 1 },
  "locals that name the one before, each called": { of: (n) => `${FN}export function all(n: number): number { let s = 0\n${lines(n, (i) => `const c${i}: F = ${i === 0 ? "f" : `c${i - 1}`}; s = s + c${i}(n)`)}return s }`, emits: (n) => (n > 200 ? 1 : 2), from: 240 },
  "functions that answer what the one before answers, each called": { of: (n) => FN + lines(n, (i) => `export function m${i}(): F { return ${i === 0 ? "f" : `m${i - 1}()`} }\nexport function g${i}(n: number): number { const h = m${i}(); return h(n) }`), emits: (n) => 2 * n + 1, from: 240 },
  // Lean refuses the longer ones at their name; what is counted is all before that.
  "locals that take what the next one is, first to last": { of: (n) => `${V}export function all(o: V, p: V): number { ${againstOrder(n, "V", "p", "o")}return a0.v }`, emits: (n) => (n < 199 ? 2 : 1), from: 200 },
  "locals that take the function the next one holds, first to last": { of: (n) => `${FN}export function all(g: F, n: number): number { if (n <= 0) return g(n)\n${againstOrder(n, "F", "f", "g")}return all(a0, n - 1) }`, emits: () => 2, from: 200 },
  "members read of one list": { of: (n) => `export function all(k: number): number { const xs: number[] = [1]; let s = k\n${lines(n, () => "s = s + xs.slice().length")}return s }`, emits: () => 0, from: 240 },
  "a member put on what one name holds": { of: (n) => `export function all(k: number): number { const o: Record<string, number> = {}\n${lines(n, (i) => `o["a${i}"] = k`)}return k }`, emits: () => 0, from: 240 },
  "names that each hold one of the two before": { of: (n) => `export function all(k: number, xs: number[]): number { const c0 = 0; const c1 = 1\n${lines(n, (i) => `const c${i + 2} = k > ${i} ? c${i} : c${i + 1}; xs[c${i + 2}] = 1`)}return k }`, emits: () => 0 },
  "names behind typeof in one body": { of: (n) => `export function all(x: unknown, o: Record<string, number>): number {\n${lines(n, (i) => `const c${i}: unknown = x; if (typeof c${i} !== "string") return 1; o[c${i}] = 1`)}return 0 }`, emits: () => 1, from: 240 },
  "one name behind typeof, used often": { of: (n) => `export function all(x: unknown, o: Record<string, number>): number {\nif (typeof x !== "string") return 1\n${lines(n, () => "o[x] = 1")}return 0 }`, emits: () => 1, from: 240 },
  "sums of the sum before, each a key": { of: (n) => `export function all(xs: number[], c0: number): number {\n${lines(n, (i) => `const c${i + 1} = c${i} + 1; xs[c${i + 1}] = 1`)}return c0 }`, emits: () => 0, from: 240 },
  "elements read by index, each with an early return": { of: (n) => `export function all(xs: readonly number[]): number {\n${lines(n, (i) => `const c${i} = xs[${i}]; if (c${i} === undefined) return ${i}`)}return 0 }`, emits: () => 1, from: 120 },
  "objects that are each one of the two before, written to": { of: (n) => `${V}export function all(k: number): number { const c0: V = { v: 0 }; const c1: V = { v: 1 }\n${lines(n, (i) => `const c${i + 2} = k > ${i} ? c${i} : c${i + 1}; c${i + 2}.v = 1`)}return k }`, emits: () => 1, from: 120 },
  "lists that each hold what the one before holds, written to": { of: (n) => `${V}export function all(k: number): number { const a0: V[] = [{ v: 1 }]\n${lines(n, (i) => `const a${i + 1}: V[] = [a${i}[0]!]; a${i + 1}[0]!.v = 1`)}return k }`, emits: () => 1 },
  "members of a class": { of: (n) => `export class C { readonly a: number = 1\n${lines(n, (i) => `m${i}(): number { return this.a + ${i} }`)}}`, emits: (n) => n + 2 },
}

/** Each constant calls a function that calls the one before, so the last one runs `n` calls when the file loads: that work is what the program
 * asks for, and grows with the square. */
const calling = (n: number): string => lines(n, (i) => `const k${i}: number = Math.max(${i}, 1)\nfunction r${i}(n: number): number { return ${i === 0 ? "k0" : `r${i - 1}(n) + k${i}`} }\nexport const u${i}: number = r${i}(1)`)

/** Constants, each of which holds the function that throws of the one before (T-P6-351). */
const HOLDING: Readonly<Record<string, (i: number) => string>> = {
  "a function": (i) => `export const c${i}: F | undefined = ${i === 0 ? "f" : `c${i - 1}`}`,
  "a record with one": (i) => `export const c${i}: { readonly f: F } = ${i === 0 ? "{ f }" : `c${i - 1}`}`,
}

/** Function literals in one body, each of which calls the one before; `first` is what the first one answers, `last` what the body does with the last. */
const literals = (n: number, params: string, type: string, first: string, last: string, result = "number"): string =>
  `${V}export function all(o: V, g: () => void): ${result} {\n${lines(n, (i) => `const a${i} = (${params}: ${type}): ${type} => ${i === 0 ? first : `a${i - 1}(${params})`}`)}${last.replaceAll("LAST", `a${n - 1}`)} }\nexport const one = 1\n`
const TOO_DEEP = /^TSL-E500 .*its `do` block nests \d+ elaboration steps deep/
/** Programs whose declarations lead to each other so deep that a walk on the stack overflows, and what is refused in them. */
const DEEP: Readonly<Record<string, { readonly of: string; readonly refused: Readonly<Record<string, RegExp>> }>> = {
  "function literals that call the one before": { of: literals(1000, "x", "number", "x + o.v", "return LAST(1)"), refused: { all: TOO_DEEP } },
  "function literals that answer the object the one before answers": { of: literals(600, "x", "V", "x", "const r = LAST(o); g(); return r.v"), refused: { all: TOO_DEEP } },
  "functions that answer what the one before answers": { of: SHAPES["functions that answer what the one before answers, each called"]!.of(1500), refused: {} },
  "function literals whose last one is handed out": { of: literals(1000, "x", "number", "x + o.v", "return LAST", "(x: number) => number"), refused: { all: TOO_DEEP } },
  "a constant of 4,000 records in each other, claimed whole": {
    of: `interface N { readonly next: N | null; readonly v: number }
const xs: readonly number[] = [${Array.from({ length: 4000 }, (_, i) => i).join()}]
function list(ys: readonly number[]): N | null { let l: N | null = null; for (const y of ys) l = { next: l, v: y }; return l }
const all: N | null = list(xs)
export const some = [all].filter((x): x is N => x !== null).length`,
    refused: {},
  },
  "one record at two places, claimed to be of another type at the second": {
    of: `interface Wide { readonly v: number | string }
interface Narrow { readonly v: number }
interface Both { readonly l: Wide; readonly r: Wide }
interface Claimed { readonly l: Wide; readonly r: Narrow }
const one: Wide = { v: "text" }
const both: Both = { l: one, r: one }
export const some = [both].filter((x): x is Claimed => true).length
export const other = 1`,
    refused: { some: /^TSL-E502 .*an element kept by the type predicate of / },
  },
  "a constant of 60 records, each of which holds the one before twice, claimed whole": {
    of: `interface N { readonly l: N | null; readonly r: N | null }
const xs: readonly number[] = [${Array.from({ length: 60 }, (_, i) => i).join()}]
function twice(ys: readonly number[]): N | null { let l: N | null = null; for (const _y of ys) l = { l, r: l }; return l }
const all: N | null = twice(xs)
export const some = [all].filter((x): x is N => x !== null).length`,
    refused: {},
  },
}

/** `n` types, each of which has the next one in a field, in `hold`; the last one has `end`. */
const chain = (name: string, n: number, end = "{ readonly v: number }", hold = (next: string): string => next): string =>
  lines(n, (i) => `export interface ${name}${i} { readonly next: ${i === n - 1 ? end : hold(`${name}${i + 1}`)}; readonly k: number }`)
/** Two such chains of 2,000 types with the same fields, and `f`, which takes a value of the first one for one of the second. */
const both = (use: string, end?: string, hold?: (next: string) => string): string => chain("A", 2000, end, hold) + chain("B", 2000, end, hold) + use
const CONVERTED = "export const f = (x: A0): B0 => x"
/** Walks from a type to the types its declaration names, each of which had overflowed by 2,000 of them (T-P6-476). */
const CHAINS: Readonly<Record<string, { readonly of: string; readonly emits: number }>> = {
  "a value of the one is one of the other": { of: both(CONVERTED), emits: 4002 },
  "each in a list": { of: both(CONVERTED, undefined, (next) => `readonly ${next}[]`), emits: 4002 },
  "each in a tuple": { of: both(CONVERTED, undefined, (next) => `readonly [${next}, number]`), emits: 4002 },
  "each answered by a function": { of: both(CONVERTED, undefined, (next) => `() => ${next}`), emits: 4002 },
  "claimed by a type predicate": { of: both("const is = (x: A0): x is B0 => x.k > 0\nexport const f = (x: A0): B0 | undefined => is(x) ? x : undefined"), emits: 4003 },
  "claimed of the elements of a list": { of: both("const is = (x: A0): x is B0 => x.k > 0\nexport const f = (xs: readonly A0[]): readonly B0[] => xs.filter(is)"), emits: 4003 },
  "copied by a library function to a list of the other": { of: both("export const f = (xs: readonly A0[]): readonly B0[] => Array.from<B0>(xs)"), emits: 4002 },
  "the last one holds an `unknown` value": { of: `${chain("A", 2000, "{ readonly v: unknown }")}export const f = (x: A0): number => x.k`, emits: 2002 },
}

/** What a function does to an object that it reaches through several names, and whether that may be the object of the file (T-P6-736). */
const REACHED: Readonly<Record<string, readonly [body: string, shared: boolean]>> = {
  "its own object, by one name met twice": ["const a: V = { v: 1 }; const b = k > 0 ? a : a; b.v = 1", false],
  "its own objects, by two ways to one name": ["const a: V = { v: 1 }; const b = k > 0 ? a : { v: 2 }; const c = k > 1 ? a : b; c.v = 1", false],
  "the shared one behind two names": ["const a = shared; const b = k > 0 ? a : { v: 2 }; const c = k > 1 ? { v: 3 } : b; c.v = 1", true],
  "its own objects in two lists that fill each other": ["const a: V[] = [{ v: 1 }]; const b: V[] = [a[0]!]; a.push(b[0]!); b[0]!.v = 1; a[0]!.v = 2", false],
  "the shared one put into the second of two such lists": ["const a: V[] = [{ v: 1 }]; const b: V[] = [a[0]!]; a.push(b[0]!); b.push(shared); a[0]!.v = 1", true],
  "the shared one put into the last of three such lists": ["const a: V[] = [{ v: 1 }]; const b: V[] = [a[0]!]; const c: V[] = [b[0]!]; a.push(c[0]!); b.push(a[0]!); c.push(shared); a[0]!.v = 1", true],
}

describe("long programs", () => {
  it("a list that is filled from one which holds a class of the file is not taken for the function's own, when the answer about the other one was sought first", async () => {
    // `a` is asked about at the write of `v`: on the way `b` is only as good as `a`, and then `a` turns out to hold `K`. A write changes a class that has a member of its name.
    const read = async (writes: string): Promise<boolean> => {
      const { modules } = await programOf(`interface P { v: number; w: () => number }
class K { static w(): number { return 0 } }
export const read = (): number => K.w()
export function all(k: number): number { const a: P[] = [{ v: 1, w: () => 1 }]; const b: P[] = [a[0]!]; a.push(b[0]!); a.push(K as unknown as P); ${writes}; return k }`)
      return modules[0]!.functions.some(({ name }) => name === "read")
    }
    expect(await read("a[0]!.v = 1")).toBe(true)
    expect(await read("a[0]!.v = 1; b[0]!.w = () => 2")).toBe(false)
  }, 60_000)

  it.each(Object.entries(REACHED))("a function writes to %s: the constant that holds the shared one is refused only then", async (_, [body, shared]) => {
    const { modules } = await programOf(`${V}const shared: V = { v: 0 }\nexport const read = (): number => shared.v\nexport function all(k: number): number { ${body}; return k }`)
    expect(modules[0]!.functions.map(({ name }) => name).includes("read")).toBe(!shared)
  }, 60_000)

  it.each(Object.entries(CHAINS))("2,000 types in each other, %s: no walk needs a stack as deep", async (_, { of, emits }) => {
    const outcomes = await outcomesOnOneMegabyte(written(of))
    expect({ emitted: outcomes.filter((d) => d.status === "emitted").length, refused: outcomes.filter((d) => d.status === "refused") }).toEqual({ emitted: emits, refused: [] })
  }, 120_000)

  it.each(Object.entries(DEEP))("%s: the run ends, and what Lean cannot take is refused at its name", async (_, { of, refused }) => {
    const outcomes = await outcomesOnOneMegabyte(written(of))
    expect(outcomes.length).toBeGreaterThan(1)
    expect(Object.fromEntries(outcomes.flatMap((d) => (d.status === "refused" ? [[d.id.replace(/^.*#/, ""), `${d.code} ${d.detail}`]] : [])))).toEqual(Object.fromEntries(Object.entries(refused).map(([name, why]) => [name, expect.stringMatching(why)])))
  }, 60_000)

  it.each(Object.entries(SHAPES))("%s: four times as many take four times the steps", async (_, { of, emits, from = 60 }) => {
    const [short, long] = [from, 4 * from]
    // The first run reads what every program needs.
    expect(await emitted(of(short))).toBe(emits(short))
    const few = await callsMade(() => emitted(of(short)))
    const many = await callsMade(() => emitted(of(long)))
    expect(many / few).toBeLessThan(5)
  }, 60_000)

  // The translator runs what each of them calls, and that is what the program asks for: `packages/translate/test/initialiser-reach.test.ts` counts the rest.
  it("constants that call a function when the file loads: four times as many are extracted in four times the steps", async () => {
    await programOf(calling(60))
    const few = await callsMade(() => programOf(calling(60)))
    const many = await callsMade(() => programOf(calling(240)))
    expect(many / few).toBeLessThan(5)
  }, 60_000)

  it("functions that answer what each other answers: each has the answers of all, also the one that another was asked about first", async () => {
    const { modules } = await programOf(`${FN}export function a(p: F, k: number): F { return k > 0 ? b(p, k - 1) : p }
export function b(p: F, k: number): F { return k > 0 ? a(p, k - 1) : f }
export function viaA(p: F): number { const h = a(p, 1); return h(1) }
export function viaB(p: F): number { const h = b(p, 1); return h(1) }
export function own(): number { const h = f; return h(1) }`)
    expect(modules[0]!.assumptions.map(({ id }) => id).filter((id) => id.startsWith("a:function-input."))).toEqual(["a:function-input.viaA.1", "a:function-input.viaB.1"])
  }, 60_000)

  const circles = (first: string, own: string): string => `${FN}export const circleA: F = ${first}
export const circleB: F = circleA
export const own: F = ${own}
export function viaA(n: number): number { return circleA(n) }
export function viaOwn(n: number): number { return own(n) }`

  it("constants that are each other's value are refused: the file never loads (T-P6-847)", async () => {
    const dir = written(circles("circleB", "own"))
    const { outcomes } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
    const values = outcomes.filter(({ decl }) => decl.startsWith("v:"))
    expect(values.map(({ decl, status }) => [decl.replace(/^.*#/, ""), status])).toEqual(["f", "circleA", "circleB", "own", "viaA", "viaOwn"].map((name) => [name, "refused"]))
    expect(values.every(({ codes }) => codes?.includes("TSL-E242"))).toBe(true)
  }, 60_000)

  // The front end gives no such program, so the circle is made in the TSIR: the translator does not rest on the other rule.
  it("constants that are each other's value are not emitted, nor are their users", async () => {
    const { modules } = await programOf(circles("f", "f"))
    const named = (name: string) => modules[0]!.constants.find((constant) => constant.name === name)!.id
    const value = new Map([["circleA", named("circleB")], ["own", named("own")]])
    const inCircles = modules.map((module) => ({ ...module, constants: module.constants.map((constant) => {
      const ref = value.get(constant.name)
      return ref === undefined || constant.value.k !== "var" ? constant : { ...constant, value: { ...constant.value, ref } }
    }) }))
    expect([...translate(inCircles).declarations.values()].map(({ id, status }) => [id.replace(/^.*#/, ""), status]).sort()).toEqual([
      ["circleA", "refused"], ["circleB", "refused"], ["f", "emitted"], ["own", "refused"], ["viaA", "refused"], ["viaOwn", "refused"],
    ])
  }, 60_000)

  it.each(Object.entries(HOLDING))("constants that hold %s of the one before: four times as many take four times the steps of the translation", async (_, line) => {
    const of = async (n: number): Promise<TsirProgram["modules"]> => (await programOf(`type F = (n: number) => number\nconst f = (n: number): number => { if (n > 3) throw new Error("e"); return n }\n${lines(n, line)}`)).modules
    const [short, long] = [await of(60), await of(240)]
    const declared = emittedOf(short)
    const few = await callsMade(() => emittedOf(short))
    const many = await callsMade(() => expect(emittedOf(long)).toBe(declared + 180))
    expect(many / few).toBeLessThan(5)
  }, 60_000)

  // T-P6-748. The mapper refuses a type of more than 31 levels, so the longer chain has fewer.
  it.each([["once", 7, "B<T> { readonly v: T }", (next: string) => `B<${next}>`], ["twice", 5, "B<T, U> { readonly v: T; readonly w: U }", (next: string) => `B<${next}, ${next}>`]] as const)(
    "types of one generic in each other, each naming the next one %s: four times as many take four times the steps", async (_, short, generic, around) => {
      const steps = (n: number): Promise<number> => callsMade(async () => {
        const { diagnostics } = await programOf(`interface ${generic}\n${lines(n, (i) => `export type A${i} = ${around(i === n - 1 ? "number" : `A${i + 1}`)}`)}export const f = (x: A0): A0 => x`)
        expect(diagnostics).toEqual([])
      })
      await steps(short)
      const few = await steps(short)
      const many = await steps(4 * short)
      expect(many / few).toBeLessThan(4.5)
    }, 60_000)

  it("a generic type that enters itself at an alias which grows in several directions is refused at the first type it holds, and not after all of them", async () => {
    const steps = (more: string): Promise<number> => callsMade(async () => {
      const { diagnostics } = await programOf(`type Y<T> = readonly [T, Y<[T, 0]>${more}]\ninterface N<T> { readonly v: number; readonly next: N<Y<T>> | undefined }\nexport const f = (x: N<string>): number => x.v`)
      expect(diagnostics.map(({ code, message }) => [code, message.includes("polymorphic recursion")])).toEqual([["TSL-E118", true]])
    })
    await steps("")
    expect(await steps(", Y<[0, T]>, Y<[T, 1]>") / await steps("")).toBeLessThan(1.5)
  }, 60_000)

  it("what one question has read of the arguments of a type changes no later answer, also when the checker panicked in between: 6,000 questions beside a walk that keeps nothing", () => {
    interface Held { readonly id: number; readonly args: readonly Held[] }
    const plain = (type: Held, sought: number, depth = 0, seen = new Set<string>()): boolean => {
      if (depth > 16 || seen.has(`${type.id} ${depth}`)) return false
      seen.add(`${type.id} ${depth}`)
      return type.args.some((part) => part.id === sought || plain(part, sought, depth + 1, seen))
    }
    const pick = below(748)
    const said = { yes: 0, no: 0, panicked: 0 }
    for (let program = 0; program < 60; program++) {
      // Each holds up to three of the few before it. In every other program each holds one, mostly the one before: such a way is longer than the bound.
      const types: Held[] = []
      const few = program % 2 === 0
      for (let id = 0; id < 30; id++) types.push({ id, args: Array.from({ length: id === 0 ? 0 : few ? 1 : 1 + pick(3) }, () => types[Math.max(0, id - 1 - (few ? Math.max(0, pick(8) - 6) : pick(3)))]!) })
      let panics = false
      const adapter = {
        typeId: (type: Held) => type.id,
        typeArguments: (type: Held) => {
          if (panics && pick(8) === 0) throw new Error("a panic of the checker")
          return type.args
        },
      }
      const ctx = newTypeMapContext({ adapter, sourceFile: {}, sourceFiles: [], repoRoot: "/" } as unknown as Parameters<typeof newTypeMapContext>[0], {} as Parameters<typeof newTypeMapContext>[1])
      const instance = (type: Held): GenericInstance => ({ symbolId: 1, name: "N", args: [type], home: undefined }) as unknown as GenericInstance
      for (let question = 0; question < 100; question++) {
        const [type, sought] = [types[pick(30)]!, types[pick(30)]!]
        caches(ctx).expandingInstances.set(0, instance(sought))
        panics = pick(4) === 0
        let answer: boolean
        try {
          answer = repeatedExpansion(ctx, instance(type))
        } catch {
          said.panicked++
          continue
        }
        expect(answer, `program ${program}, question ${question}: ${sought.id} in ${type.id}`).toBe(plain(type, sought.id))
        said[answer ? "yes" : "no"]++
      }
    }
    expect(Math.min(said.yes, said.no, said.panicked)).toBeGreaterThan(200)
  }, 60_000)

  it("a generic type that enters itself with its arguments exchanged enters no larger one, and is taken", async () => {
    const { diagnostics, modules } = await programOf("interface P<T, U> { readonly v: T; readonly next: P<U, T> | undefined }\nexport const f = (x: P<number, string>): number => x.v")
    expect({ diagnostics, types: modules[0]!.types.length }).toEqual({ diagnostics: [], types: 2 })
  }, 60_000)

  it.each([["a ring of functions", 2000], ["types that mention the next one", 2500], ["unions whose members hold the next one", 2000], ["a ring of types", 2500]] as const)("%s: %i of them need no stack of their own", async (shape, n) => {
    expect(await emitted(SHAPES[shape]!.of(n))).toBe(SHAPES[shape]!.emits(n))
  }, 120_000)

  it("a call of the next function, 20,000 times, needs no stack of its own", async () => {
    const [module] = (await programOf(lines(3, (i) => `export function f${i}(n: number): void { ${i === 2 ? "" : `return f${i + 1}(n)`} }`))).modules
    const [first, , last] = module!.functions
    const n = 20_000
    const copy = (fn: typeof first, i: number): NonNullable<typeof first> => JSON.parse(JSON.stringify(fn).replace(/\bf(\d)\b/g, (_, at: string) => `f${i + Number(at)}`))
    expect(emittedOf([{ ...module!, functions: [...Array.from({ length: n - 1 }, (_, i) => copy(first, i)), copy(last, n - 3)] }])).toBe(n)
  }, 120_000)
})
