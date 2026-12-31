import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { DeclaredLeaf, DeclaredValues, TsirExpr, TsirProgram } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"
import { extractProgram } from "../src/lower/module.ts"
import { probeNativeReads } from "../src/tsapi.ts"
import { declaredValues } from "../src/types/declared-values.ts"
import { onKeptChecker } from "./support/kept-checker.ts"

/** T-P6-327: what is said of the values that an instance of a generic gets. `1 | 2` and `number` are one type in the TSIR, so one instance has the calls with
 * either, and it may say `1 | 2` only when no call of it, and no call that reaches it through another instance, passes anything else.
 *
 * Two checks that do not ask the planner. `broken` goes through the calls of the program that was made, and compares what each caller has with what the
 * instance says. The random call graphs are followed from each caller, one way at a time, and what arrives is compared with what is said. */

const REPO = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const OPTIONS = { strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, noEmit: true, allowImportingTsExtensions: true, module: "nodenext", moduleResolution: "nodenext", target: "es2022", skipLibCheck: true, types: [] }

interface Extracted {
  readonly program: TsirProgram
  readonly values: DeclaredValues
}

async function extracted(tsconfig: string, repoRoot: string): Promise<Extracted> {
  const { program, declaredValues } = await extractTypeValid(tsconfig, { repoRoot, schemaDomains: true })
  return { program, values: declaredValues }
}

/** The same of a fixture with an error of TypeScript, which `extractTypeValid` refuses whole. */
async function lowered(tsconfig: string): Promise<Extracted> {
  let values: DeclaredValues = new Map()
  const { program } = await extractProgram(tsconfig, { repoRoot: REPO, annotate: (made, project) => void (values = declaredValues(project.adapter, made)) })
  return { program, values }
}

/** The program of some files, by their names. */
async function programOf(files: Readonly<Record<string, string>>, options: object = {}): Promise<Extracted> {
  const dir = mkdtempSync(join(tmpdir(), "tsl-values-"))
  try {
    mkdirSync(dir, { recursive: true })
    for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text)
    writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { ...OPTIONS, ...options }, files: Object.keys(files) }))
    return await extracted(join(dir, "tsconfig.json"), dir)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/** Each claim about an instance that a call of it breaks, or that this check cannot judge. */
function broken({ program, values }: Extracted): readonly string[] {
  const functions = new Map(program.modules.flatMap((module) => module.functions).map((fn) => [fn.id as string, fn] as const))
  const claims = new Map<string, { readonly path: readonly (string | number)[]; readonly leaf: DeclaredLeaf }[]>()
  for (const [key, leaf] of values) {
    const [owner, ...path] = JSON.parse(key) as [string, ...(string | number)[]]
    claims.set(owner, [...(claims.get(owner) ?? []), { path, leaf }])
  }
  const found: string[] = []
  const holds = (caller: string, arg: TsirExpr, path: readonly (string | number)[], leaf: DeclaredLeaf): boolean | undefined => {
    if (leaf.k === "unread" || leaf.k === "several") return true
    if (arg.k === "cond") {
      const both = [holds(caller, arg.then, path, leaf), holds(caller, arg.else, path, leaf)]
      return both.includes(false) ? false : both.includes(undefined) ? undefined : true
    }
    if (arg.k === "lit" && path.length === 0) return leaf.k === "values" ? leaf.values.includes(arg.value as number) : undefined
    const at = arg.k === "var" ? (functions.get(caller)?.params.findIndex((param) => param.id === arg.ref) ?? -1) : -1
    if (at < 0) return undefined
    const has = values.get(JSON.stringify([caller, at, ...path]))
    if (has?.k === "values" && leaf.k === "values") return has.values.every((value) => leaf.values.includes(value))
    return JSON.stringify(has) === JSON.stringify(leaf)
  }
  for (const module of program.modules) {
    for (const [caller, body] of [...module.functions.map((fn) => [fn.id, fn.body] as const), ...module.constants.map((constant) => [constant.id, constant] as const)]) {
      JSON.stringify(body, (_, value: unknown) => {
        const call = value as Extract<TsirExpr, { readonly k: "call" }> | null
        if (call === null || typeof call !== "object" || call.k !== "call" || functions.get(call.callee)?.instanceOf === undefined) return value
        for (const { path, leaf } of claims.get(call.callee) ?? []) {
          const [i, ...inner] = path as [number, ...(string | number)[]]
          const answer = holds(caller, call.args[i]!, inner, leaf)
          if (answer !== true) found.push(`${caller} ${answer === false ? "breaks" : "is not judged for"} ${call.callee} ${JSON.stringify(path)} ${JSON.stringify(leaf)}`)
        }
        return value
      })
    }
  }
  return found
}

const saidOf = ({ values }: Extracted): readonly string[] => [...values].filter(([key]) => /#\w+__/.test(key)).map(([key, leaf]) => `${key.slice(key.indexOf("#") + 1).replace('"', "")} ${JSON.stringify(leaf)}`)

describe("no call of the program breaks what an instance says", () => {
  it.each(["mono", "mono-defaults", "mono-faults", "mono-inference", "mutation-mono", "record-keys-and-index-signatures", "record-keys-and-index-signatures/two-modules"])("%s", async (fixture) => {
    const made = await lowered(`packages/front/test/fixtures/${fixture}/tsconfig.json`)
    expect(made.program.modules.flatMap((module) => module.functions).some(({ instanceOf }) => instanceOf !== undefined)).toBe(true)
    expect(broken(made)).toEqual([])
  }, 120_000)

  it("a claim that a call breaks is found", async () => {
    const made = await programOf({ "a.ts": "export function f<A, B>(a: A, b: B, n: number): number { return n <= 0 ? 0 : f<A, string>(a, \"x\", n - 1) }\nexport const c = (a: number): number => f(a, true, 1)\n" })
    const instance = made.program.modules[0]!.functions.find(({ name }) => name === "f__num_str")!.id
    expect(broken(made)).toEqual([])
    const wrong = { ...made, values: new Map([[JSON.stringify([instance, 0]), { k: "values", values: [1, 2] } as const]]) }
    expect(broken(wrong)).toEqual([expect.stringContaining("#f__num_bool breaks")])
  })
})

describe("nothing is said when the generic is named anywhere but in a call that the plan has", () => {
  const G = "export function f<T>(x: T): T { return x }\nexport const few = (x: 1 | 2): number => f(x)\n"
  const said = 'f__num,0] {"k":"values","values":[1,2]}'
  it.each<readonly [string, Readonly<Record<string, string>>, boolean]>([
    ["only calls", { "g.ts": G }, true],
    ["a call by another name", { "g.ts": G, "b.ts": 'import { f as h } from "./g.ts"\nexport const too = (x: 1 | 2): number => h(x)\n' }, true],
    ["a call through the object of the module", { "g.ts": G, "b.ts": 'import * as g from "./g.ts"\nexport const too = (x: 1 | 2): number => g.f(x)\n' }, true],
    ["a value", { "g.ts": `${G}export const all = (xs: readonly number[]): readonly number[] => xs.map(f)\n` }, false],
    ["a value by another name", { "g.ts": G, "b.ts": 'import { f as h } from "./g.ts"\nexport const all = (xs: readonly number[]): readonly number[] => xs.map(h)\n' }, false],
    ["a value with its type argument", { "g.ts": `${G}export const g: (x: number) => number = f<number>\n` }, false],
    ["a member of an object", { "g.ts": `${G}export const o = { f }\nexport const via = (x: number): number => o.f(x)\n` }, false],
    ["the object of the module, handed on", { "g.ts": G, "b.ts": 'import * as g from "./g.ts"\nconst use = (m: typeof g, x: number): number => m.f(x)\nexport const too = (x: number): number => use(g, x)\n' }, false],
    ["the object of the module, as an object with a function", { "g.ts": G, "b.ts": 'import * as g from "./g.ts"\nconst use = (m: { readonly f: (x: number) => number }, x: number): number => m.f(x)\nexport const too = (x: number): number => use(g, x)\n' }, false],
    ["the object of the module, loaded by an expression", { "g.ts": G, "b.ts": 'const use = (m: { readonly f: (x: number) => number }, x: number): number => m.f(x)\nexport const too = async (x: number): Promise<number> => use(await import("./g.ts"), x)\n' }, false],
    ["the object of the module, given to a callback", { "g.ts": G, "b.ts": 'export const too = (x: number): Promise<number> => import("./g.ts").then((m: { readonly f: (y: number) => number }) => m.f(x))\n' }, false],
    ["the object of the module, by `import … = require(…)`", { "g.ts": G, "b.ts": 'import g = require("./g.ts")\nconst use = (m: { readonly f: (x: number) => number }, x: number): number => m.f(x)\nexport const too = (x: number): number => use(g, x)\n' }, false],
    ["the object of the module, imported under another name", { "g.ts": G, "b.ts": 'import { g as other } from "./c.ts"\nconst use = (m: { readonly f: (x: number) => number }, x: number): number => m.f(x)\nexport const too = (x: number): number => use(other, x)\n', "c.ts": 'export * as g from "./g.ts"\n' }, false],
    ["the object of the module, exported under another name", { "g.ts": G, "b.ts": 'import { other } from "./c.ts"\nconst use = (m: { readonly f: (x: number) => number }, x: number): number => m.f(x)\nexport const too = (x: number): number => use(other, x)\n', "c.ts": 'import * as g from "./g.ts"\nexport { g as other }\n' }, false],
    ["the object of the module, by the default export", { "g.ts": G, "b.ts": 'import other from "./c.ts"\nconst use = (m: { readonly f: (x: number) => number }, x: number): number => m.f(x)\nexport const too = (x: number): number => use(other, x)\n', "c.ts": 'import * as g from "./g.ts"\nexport { g as default }\n' }, false],
    ["the object of the module, by `require`", { "g.ts": G, "b.ts": 'declare const require: (name: string) => { readonly f: (x: number) => number }\nexport const too = (x: number): number => require("./g.ts").f(x)\n' }, false],
    ["the object of the module, by a `require` that Node makes", { "g.ts": G, "node.d.ts": 'declare module "node:module" {\n  export const createRequire: (file: string) => (name: string) => { readonly f: (x: number) => number }\n}\n', "b.ts": 'import { createRequire as make } from "node:module"\nconst load = make(import.meta.url)\nexport const too = (x: number): number => load("./g.ts").f(x)\n' }, false],
    ["a call through an object of the module that another module exports", { "g.ts": G, "b.ts": 'import { g } from "./c.ts"\nexport const too = (x: 1 | 2): number => g.f(x)\n', "c.ts": 'export * as g from "./g.ts"\n' }, true],
    ["an object of exports that only gives a member", { "g.ts": G, "b.ts": 'declare const module: { readonly id: number }\nexport const id = (): number => module.id\n' }, true],
    ["the object of the module, by its own name for it", { "g.ts": `${G}declare const module: { readonly exports: { readonly f: (x: number) => number } }\nexport const own = (x: number): number => [module.exports].map((m) => m.f(x))[0] ?? 0\n` }, false],
    ["a key of the object of the module", { "g.ts": G, "b.ts": 'import * as g from "./g.ts"\nexport const too = (x: number): number => g["f"](x)\n' }, false],
    ["a call in another generic", { "g.ts": `${G}export function h<U>(x: U): U { return f(x) }\nexport const via = (x: number): number => h(x)\n` }, false],
    ["the default export of the module", { "g.ts": `${G}export default f\n`, "b.ts": 'import other from "./g.ts"\nexport const too = (x: number): number => [x].map(other)[0] ?? 0\n' }, false],
  ])("%s", async (_, files, whole) => {
    expect(saidOf(await programOf(files))).toEqual(whole ? [said] : [])
  }, 60_000)
  it("a function of a script, which is a member of the global object under each name of that", async () => {
    const use = "const use = (m: { readonly f: (x: number) => number }, x: number): number => m.f(x)\nconst too = (x: number): number => use(global, x)\n"
    const made = await programOf({ "g.ts": G.replaceAll("export ", ""), "a.ts": use, "global.d.ts": "declare const global: typeof globalThis\n" }, { module: "esnext", moduleResolution: "bundler" })
    expect(made.program.modules.flatMap((module) => module.functions).map(({ name }) => name)).toContain("f__num")
    expect(saidOf(made)).toEqual([])
  }, 60_000)
})

// The key of the instance has one list type for the lists of both callers, and the plan makes its calls with the type of the first.
it.each([["1 | 2", "number"], ["number", "1 | 2"]])("a type that is made of a type parameter has what each caller gives: %s, then %s", async (first, second) => {
  const made = await programOf({ "g.ts": `export function f<A, B>(a: A, b: B, n: number): number { return n <= 0 ? 0 : f<boolean, A[]>(true, [a], n - 1) }
export const one = (x: ${first}): number => f(x, "x", 3)
export const two = (x: ${second}): number => f(x, "x", 3)
` })
  expect(made.program.modules[0]!.functions.filter(({ instanceOf }) => instanceOf !== undefined).length).toBeGreaterThan(1)
  expect(saidOf(made)).toEqual([])
}, 60_000)

describe("a lost answer of the checker", () => {
  /** Of each generic one instance: `few` gets 1 or 2 alone, and the others get any number too, in a way of their own. */
  const FILES = {
    "g.ts": `export function few<T>(x: T): T { return x }
export function named<T>(x: T): T { return x }
export function object<T>(x: T): T { return x }
export function onward<A, B>(a: A, b: B, n: number): number { return n <= 0 ? 0 : onward<A, string>(a, "x", n - 1) }
export const callers = (x: 1 | 2): number => few(x) + named(x) + object(x) + onward(x, true, 3)
export const any = (x: number): number => onward(x, true, 3)
`,
    "b.ts": `import { named as other } from "./g.ts"
import * as g from "./g.ts"
export const all = (xs: readonly number[]): readonly number[] => xs.map(other)
export const more = (xs: readonly number[]): readonly number[] => xs.map(g.object)
`,
  }
  const CLAIM = 'few__num,0] {"k":"values","values":[1,2]}'

  /** V8's limit on the frames of a stack (undeclared without Node's types). */
  const stacks = Error as unknown as { stackTraceLimit: number }

  /** What is said with the read `at` of the planner lost, and the line that asks, for each read that it has. */
  async function losing(at: number | undefined, fault: "panic" | "none"): Promise<{ readonly said: readonly string[]; readonly reads: readonly string[] }> {
    const reads: string[] = []
    const depth = stacks.stackTraceLimit
    stacks.stackTraceLimit = 40
    probeNativeReads(() => {
      const line = /\/src\/(mono\.ts:\d+)/.exec(new Error().stack ?? "")?.[1]
      if (line === undefined || reads.push(line) - 1 !== at) return undefined
      if (fault === "none") return "none"
      throw new Error("injected checker panic")
    })
    try {
      return { said: saidOf(await onKeptChecker(() => programOf(FILES))), reads }
    } finally {
      probeNativeReads(undefined)
      stacks.stackTraceLimit = depth
    }
  }

  it.each(["panic", "none"] as const)("never makes an instance say more: %s", async (fault) => {
    const { said, reads } = await losing(undefined, fault)
    expect(said).toEqual([CLAIM])
    // The first and the last read of each line. All of them were run once, with the same answer (T-P6-327).
    const sampled = [...new Set(reads.flatMap((line) => [reads.indexOf(line), reads.lastIndexOf(line)]))]
    expect(sampled.length).toBeGreaterThan(20)
    const wrong: string[] = []
    for (const at of sampled) for (const claim of (await losing(at, fault)).said) if (claim !== CLAIM) wrong.push(`read ${at}, ${reads[at]}: ${claim}`)
    expect(wrong).toEqual([])
  }, 600_000)
})

describe("random call graphs", () => {
  /** A generator of whole numbers below `n`, the same for the same seed. */
  function random(seed: number): (n: number) => number {
    let state = seed
    return (n) => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0
      return Math.floor((state / 2 ** 32) * n)
    }
  }
  /** The types of the callers, with the name that the key of an instance has for each. */
  const TYPES = [["1 | 2", "num"], ["3 | 4", "num"], ["number", "num"], ["boolean", "bool"], ["string", "str"]] as const
  /** What a call in the generic passes that is no type parameter. */
  const FIXED = [["string", '"x"', "str"], ["boolean", "true", "bool"], ["number", "7", "num"]] as const
  const LETTERS = ["A", "B", "C"] as const

  interface Graph {
    readonly name: string
    readonly arity: number
    /** Per call in its own body: the type parameter that each place gets, or an entry of `FIXED` as `-1 - i`. */
    readonly own: readonly (readonly number[])[]
    readonly callers: readonly (readonly number[])[]
  }
  const graphOf = (i: number, pick: (n: number) => number): Graph => {
    const arity = 2 + pick(2)
    const several = <A>(n: number, make: () => A): readonly A[] => Array.from({ length: n }, make)
    return {
      name: `f${i}`,
      arity,
      own: several(1 + pick(3), () => several(arity, () => (pick(4) === 0 ? -1 - pick(FIXED.length) : pick(arity)))),
      callers: several(1 + pick(4), () => several(arity, () => pick(TYPES.length))),
    }
  }
  const generic = ({ name, arity, own }: Graph): string => {
    const letters = LETTERS.slice(0, arity)
    const calls = own.map((to) => `${name}<${to.map((from) => (from < 0 ? FIXED[-1 - from]![0] : letters[from])).join(", ")}>(${to.map((from) => (from < 0 ? FIXED[-1 - from]![1] : letters[from]!.toLowerCase())).join(", ")}, n - 1)`)
    return `export function ${name}<${letters.join(", ")}>(${letters.map((letter) => `${letter.toLowerCase()}: ${letter}`).join(", ")}, n: number): number { return n <= 0 ? 0 : ${calls.join(" + ")} }\n`
  }
  const caller = ({ name }: Graph, types: readonly number[], i: number): string =>
    `export const ${name}_${i} = (${types.map((type, at) => `p${at}: ${TYPES[type]![0]}`).join(", ")}): number => ${name}(${types.map((_, at) => `p${at}`).join(", ")}, 3)\n`

  /** What arrives at each place of each instance: every way from each caller is followed alone, with the type that it started with. */
  const arrives = ({ name, own, callers }: Graph): ReadonlyMap<string, readonly (readonly string[])[]> => {
    const at = new Map<string, Set<string>[]>()
    const seen = new Set<string>()
    const kindOf = (type: string): string => [...TYPES, ...FIXED.map(([type, , kind]) => [type, kind] as const)].find(([one]) => one === type)![1]
    const follow = (types: readonly string[]): void => {
      if (seen.has(types.join())) return
      seen.add(types.join())
      const instance = `${name}__${types.map(kindOf).join("_")}`
      const places = at.get(instance) ?? types.map(() => new Set<string>())
      at.set(instance, places)
      for (const [i, type] of types.entries()) places[i]!.add(type)
      for (const to of own) follow(to.map((from) => (from < 0 ? FIXED[-1 - from]![0] : types[from]!)))
    }
    for (const types of callers) follow(types.map((type) => TYPES[type]![0]))
    return new Map([...at].map(([instance, places]) => [instance, places.map((types) => [...types])]))
  }

  it("have what arrives in each instance, no more and no less", async () => {
    const pick = random(327)
    const graphs = Array.from({ length: 120 }, (_, i) => graphOf(i, pick))
    // The callers stand in two modules, in an order that is not that of the graphs.
    const callers = graphs.flatMap((graph) => graph.callers.map((types, i) => ({ text: caller(graph, types, i), order: pick(1000) }))).sort((a, b) => a.order - b.order)
    const imports = `import { ${graphs.map(({ name }) => name).join(", ")} } from "./generics.ts"\n`
    const half = (which: number): string => imports + callers.filter((_, i) => i % 2 === which).map(({ text }) => text).join("")
    const made = await programOf({ "a.ts": half(0), "generics.ts": graphs.map(generic).join(""), "b.ts": half(1) })
    expect(broken(made)).toEqual([])
    const instances = new Map(made.program.modules.flatMap((module) => module.functions).filter(({ instanceOf }) => instanceOf !== undefined).map((fn) => [fn.name, fn.id as string] as const))
    const wrong: string[] = []
    let refused = 0
    let narrow = 0
    let open = 0
    for (const graph of graphs) {
      const expected = arrives(graph)
      const has = [...instances.keys()].filter((name) => name.startsWith(`${graph.name}__`))
      // More instances than there can be: the generic is refused.
      if (expected.size > 16) {
        expect(has).toEqual([])
        refused++
        continue
      }
      expect(has.sort(), generic(graph)).toEqual([...expected.keys()].sort())
      for (const [instance, places] of expected) {
        for (const [i, types] of places.entries()) {
          const numbers = types.flatMap((type) => (type.includes("|") ? type.split(" | ").map(Number) : []))
          const all = types.every((type) => type.includes("|"))
          const said = made.values.get(JSON.stringify([instances.get(instance)!, i]))
          const is = said === undefined ? "any" : said.k === "values" ? [...said.values].sort().join() : said.k
          if (all) narrow++
          else if (numbers.length > 0) open++
          if (is !== (all ? [...new Set(numbers)].sort().join() : "any")) wrong.push(`${instance} ${i}: says ${is}, gets ${types.join(" and ")}\n${generic(graph)}`)
        }
      }
    }
    expect(wrong).toEqual([])
    // The graphs are of use only if both kinds are there: places with a claim, and places where a claim would be wrong.
    expect([narrow > 100, open > 50, refused < 40], `${narrow}, ${open} and ${refused}`).toEqual([true, true, true])
  }, 240_000)
})
