import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { catalogueRows } from "@ts-lean/tsir/builtins"
import { extractTypeValid } from "../src/extract.ts"
import { shareChecker } from "./support/kept-checker.ts"
import { programConfig } from "./support/program-config.ts"

shareChecker()

/** T-P6-321: state given to a call is written where the callee can hand it to code of the program, as an argument or as `this`,
 * however the call is written. The product of every built-in that takes a callback or chooses a `this` and every way to write a
 * call: the rule trusts the callees it knows, so a way nobody thought of is refused. Each case is a program of its own, since what one of them hands on is doubted in the others. */

const scratch: string[] = []
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})

/** The outcome of `K` in the program. */
async function outcomeOfK(text: string): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), "tsl-chosen-this-"))
  scratch.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "ESNext", lib: ["ESNext"], strict: true, module: "ESNext", moduleResolution: "bundler", noEmit: true, types: [] }, include: ["src"] }))
  mkdirSync(join(dir, "src"))
  writeFileSync(join(dir, "src", "a.ts"), text)
  const { outcomes } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
  const k = outcomes.find((o) => o.decl.endsWith("#K"))!
  return [k.status, ...k.codes].join(" ")
}

type Call = readonly [receiver: string, member: string, args: readonly string[]]

/** A callback `f` runs on `K`: `f` is the method `poke`, which writes `this.v`. */
const ON_THIS: Readonly<Record<string, Call>> = {
  ...Object.fromEntries(["every", "filter", "find", "findIndex", "findLast", "findLastIndex", "flatMap", "forEach", "map", "some"].map((m): [string, Call] => [`Array#instance#${m}`, ["[1]", m, ["f", "K"]]])),
  ...Object.fromEntries(["every", "filter", "find", "findIndex", "findLast", "findLastIndex", "forEach", "map", "some"].map((m): [string, Call] => [`Float64Array#instance#${m}`, ["new Float64Array(1)", m, ["f", "K"]]])),
  "Map#instance#forEach": ["new Map([[1, 1]])", "forEach", ["f", "K"]],
  "Set#instance#forEach": ["new Set([1])", "forEach", ["f", "K"]],
  "Array#static#from": ["Array", "from", ["[1]", "f", "K"]],
  "Array#static#fromAsync": ["Array", "fromAsync", ["[1]", "f", "K"]],
  "Float64Array#static#from": ["Float64Array", "from", ["[1]", "f", "K"]],
  "JSON#static#stringify": ["JSON", "stringify", ["K", "f"]],
  "Function#instance#call": ["f", "call", ["K"]],
  "Function#instance#apply": ["f", "apply", ["K", "[]"]],
  "Reflect#static#apply": ["Reflect", "apply", ["f", "K", "[]"]],
  "Reflect#static#get": ["Reflect", "get", ["Box.prototype", '"got"', "K"]],
  "Reflect#static#set": ["Reflect", "set", ["Box.prototype", '"put"', "1", "K"]],
}

/** A callback `f` is given `K`, or what holds it: `f` writes its argument. */
const AS_ARGUMENT: Readonly<Record<string, Call>> = {
  "Array#instance#reduce": ["[1]", "reduce", ["f", "K"]],
  "Array#instance#reduceRight": ["[1]", "reduceRight", ["f", "K"]],
  "Float64Array#instance#reduce": ["new Float64Array(1)", "reduce", ["f", "K"]],
  "Float64Array#instance#reduceRight": ["new Float64Array(1)", "reduceRight", ["f", "K"]],
  "Array#instance#sort": ["[K, K]", "sort", ["f"]],
  "Array#instance#toSorted": ["[K, K]", "toSorted", ["f"]],
  "Object#static#groupBy": ["Object", "groupBy", ["[K]", "f"]],
  "Map#instance#getOrInsertComputed": ["new Map<object, unknown>()", "getOrInsertComputed", ["K", "f"]],
  "WeakMap#instance#getOrInsertComputed": ["new WeakMap<object, unknown>()", "getOrInsertComputed", ["K", "f"]],
  "Map#static#groupBy": ["Map", "groupBy", ["[K]", "f"]],
}

const FORMS: Readonly<Record<string, (call: Call) => string>> = {
  "a.b()": ([o, m, a]) => `${o}.${m}(${a.join(", ")})`,
  "a?.b()": ([o, m, a]) => `${o}?.${m}(${a.join(", ")})`,
  "a.b?.()": ([o, m, a]) => `${o}.${m}?.(${a.join(", ")})`,
  '(a.b)()': ([o, m, a]) => `(${o}.${m})(${a.join(", ")})`,
  'a["b"]()': ([o, m, a]) => `${o}["${m}"](${a.join(", ")})`,
  'a?.["b"]()': ([o, m, a]) => `${o}?.["${m}"](${a.join(", ")})`,
  "a[`b`]()": ([o, m, a]) => `${o}[\`${m}\`](${a.join(", ")})`,
  "a[k]()": ([o, m, a]) => `const k = "${m}" as const; ${o}[k](${a.join(", ")})`,
  "(a as any).b()": ([o, m, a]) => `(${o} as any).${m}(${a.join(", ")})`,
  "a local": ([o, m, a]) => `const r = ${o}; r.${m}(${a.join(", ")})`,
  "a spread": ([o, m, a]) => `const all: any = [${a.join(", ")}]; (${o}.${m} as any)(...all)`,
  "an alias, by call": ([o, m, a]) => `const r = ${o}; const g: any = r.${m}; g.call(r, ${a.join(", ")})`,
  "a pattern, by call": ([o, m, a]) => `const r = ${o}; const { ${m}: g } = r as any; g.call(r, ${a.join(", ")})`,
  "an assigned pattern, by call": ([o, m, a]) => `const r = ${o}; let g: any; ({ ${m}: g } = r); g.call(r, ${a.join(", ")})`,
  "by apply": ([o, m, a]) => `const r = ${o}; (r.${m} as any).apply(r, [${a.join(", ")}])`,
  "by bind": ([o, m, a]) => `const r = ${o}; (r.${m} as any).bind(r)(${a.join(", ")})`,
  "by Reflect.apply": ([o, m, a]) => `const r = ${o}; Reflect.apply(r.${m} as any, r, [${a.join(", ")}])`,
  "a type of the program": ([o, m, a]) => `const r: { ${m}: (...xs: any[]) => unknown } = ${o} as any; r.${m}(${a.join(", ")})`,
  "handed on": ([o, m, a]) => `const r = ${o}; run(r.${m} as any, r, [${a.join(", ")}])`,
}
/** A static member needs no receiver, so it can be called by a name alone. */
const BY_NAME: Readonly<Record<string, (call: Call) => string>> = {
  "an alias": ([o, m, a]) => `const g = ${o}.${m}; g(${a.join(", ")})`,
  "a pattern": ([o, m, a]) => `const { ${m}: g } = ${o}; g(${a.join(", ")})`,
  "an assigned pattern": ([o, m, a]) => `let g: any; ({ ${m}: g } = ${o}); g(${a.join(", ")})`,
  "a default of a pattern": ([o, m, a]) => `const { g = ${o}.${m} }: { g?: any } = {}; g(${a.join(", ")})`,
}

const program = (body: string): string => `const K: { v: number } = { v: 1 }
class Box {
  v = 0
  poke(): any { const q: any = 1; void q; this.v = 2 }
  get got(): any { const q: any = 1; void q; this.v = 2; return 1 }
  set put(n: number) { const q: any = 1; void q; this.v = n }
}
const run = (g: any, r: any, xs: any[]): unknown => g.call(r, ...xs)
export const write = (o: any): any => { o.v = 2 }
export const method = (): (() => any) => new Box().poke
export const read = (): number => K.v
export const go = (f: (this: any, ...xs: any[]) => any): void => { const q: any = 1; void q; void Box; void run; ${body} }
`
/** Without the writer of an argument: only a chosen `this` writes `K`. */
const programOnThis = (body: string): string => program(body).replace(/export const write.*\n/, "").replace("const run = (g: any, r: any, xs: any[]): unknown => g.call(r, ...xs)\n", body.includes("run(") ? "const run = (g: any, r: any, xs: any[]): unknown => g(...xs, r)\n" : "const run = 0\n")

const cases = (calls: Readonly<Record<string, Call>>): (readonly [string, string])[] =>
  Object.entries(calls).flatMap(([key, call]) => Object.entries({ ...FORMS, ...(key.includes("#static#") ? BY_NAME : {}) }).map(([form, write]) => [`${key}, ${form}`, write(call)] as const))

describe("state given to a call that can hand it to code of the program", () => {
  it("every built-in that takes a callback or chooses a `this` is in the tables, or is said not to be here", () => {
    const listed = catalogueRows().filter(({ ref, facts }) => ref.placement !== "constructor" && (facts.callbacks.length > 0 || (facts.choosesThisAt !== null && facts.choosesThisAt !== "unlisted"))).map(({ ref }) => `${ref.owner}#${ref.placement}#${ref.member}`)
    const here = new Set([...Object.keys(ON_THIS), ...Object.keys(AS_ARGUMENT)])
    // The typed arrays share one implementation (ECMA-262 §23.2): one of them stands for all.
    const elsewhere = (key: string): boolean =>
      (/^(Int|Uint|Float|BigInt|BigUint)\w*Array#/.test(key) && !key.startsWith("Float64Array#")) || /^Readonly(Array|Map|Set)#/.test(key) || NOT_HERE.has(key)
    expect(listed.filter((key) => !here.has(key) && !elsewhere(key))).toEqual([])
    expect([...here, ...NOT_HERE].filter((key) => !listed.includes(key))).toEqual([])
  })
  it.each(cases(ON_THIS))("on `this`: %s", async (_, body) => {
    expect(await outcomeOfK(programOnThis(body))).toBe("refused TSL-E244")
  })
  it.each(cases(AS_ARGUMENT))("as an argument: %s", async (_, body) => {
    expect(await outcomeOfK(program(body))).toBe("refused TSL-E244")
  })
})

/** `construct` runs a class on an object of its own, as `new` does; `bind` is among the forms; `eval` and `Function` build code, which
 * taints more than what is handed on; the traps of a proxy are the program's, on a handler that is no `K`;
 * a typed array holds numbers only. */
const NOT_HERE: ReadonlySet<string> = new Set(["Reflect#static#construct", "Float64Array#instance#sort", "Float64Array#instance#toSorted", "Function#instance#bind", "Proxy#static#revocable", "globalThis#static#eval", "globalThis#static#Function"])

/** Nothing here gives a call two arguments of which one is an object: what is counted is the member that binds, spreads or stores. */
const ONE_ARGUMENT: Readonly<Record<string, string>> = {
  "a spread that holds both": "const all: any = [f, K]; (f as any).call(...all)",
  "a spread after a first argument": "const all: any[] = [f, K]; (Array.from as any)([1], ...all)",
  "a `this` bound earlier": "const g = f.bind(K); g()",
  "`forEach` bound to its list": "const g: any = [1].forEach.bind([1], f); g(K)",
  "`call` bound to the function": "const g: any = Function.prototype.call.bind(f); g(K)",
  "a pair, taken apart by the program": "const g: any = (p: any) => p[0].call(p[1]); g([f, K])",
  "an object that holds both": "const o: any = { f, K }; o.f.call(o.K)",
  "the function stored in the state": "const o: any = K; o.f = f; o.f()",
}

/** The function runs, and on another object than `K`; or the checker panics on a literal that is out of range. */
const NOT_ON_K: Readonly<Record<string, string>> = {
  "an object that inherits from the state": "const o: any = Object.create(K, { g: { get: f } }); void o.g",
  "a list that holds both": "const o: any = [f, K]; o[0](K)",
  "a member with the name of one that chooses, stored": "class Own { map: any; constructor() { this.map = 1 } } void new Own(); f(K)",
  "a member with the name of one that chooses, tested": 'if (typeof [1].map === "function") f(K)',
  "a member with the name of one that chooses, which is no function": "const o = { map: 1 }; const n = [o.map]; void n; f(K)",
  "the constructor of a base of the program": "class A { constructor(a: any, b: any) { void a; void b } } class B extends A { constructor(a: any, b: any) { super(a, b) } } void new B(1, K); f(K)",
  "a class that passes its arguments on to a base of the library": "class D extends Array<any> {} void new D(f, K)",
  "a class whose constructor keeps its arguments from an unknown base": 'const B: new (g: any, k: any) => object = JSON.parse("0"); class D extends B { constructor(a: any, b: any) { super(1, 2); void a; void b } } void new D(f, K)',
  "a class without a base": "class D { constructor(readonly a: any, readonly b: any) {} } void new D(1, 2); f(K)",
  "a function of the program": "const two = (a: any, b: any): number => (a === b ? 1 : 0); two(f, K)",
  "a known call with a literal out of range": "Math.max(1e999, 1); f(K)",
  "an unknown call with a literal out of range": "f(1e999, 1); f(-1e999, 1); f(K)",
}

/** Ways the product does not write. `f` runs on `K` in each. */
const OTHERS: Readonly<Record<string, string>> = {
  "a tag": "const { from } = Array as any; from`${f}${K}`",
  "a tag that is a member": "(Array as any).from`${f}${K}`",
  "a tag nobody knows": 'const g: any = JSON.parse("0"); g`${f}${K}`',
  "an unknown class": "const c: any = Array; new c(f, K)",
  "a member of the base": "class D extends Array<number> { all(g: any, k: any): void { super.forEach(g, k) } } new D(1).all(f, K)",
  "a member of the base, by its name in brackets": 'class D extends Array<number> { all(g: any, k: any): void { super["forEach"](g, k) } } new D(1).all(f, K)',
  "`super` of an unknown base": "const B: new (g: any, k: any) => object = JSON.parse(\"0\"); class D extends B { constructor() { super(f, K) } } void new D()",
  "a class that passes its arguments on to an unknown base": "const B: new (g: any, k: any) => object = JSON.parse(\"0\"); class D extends B {} void new D(f, K)",
  "a class expression that passes its arguments on": "const B: new (g: any, k: any) => object = JSON.parse(\"0\"); void new (class extends B {})(f, K)",
  "a second name of a class that passes its arguments on": "const B: new (g: any, k: any) => object = JSON.parse(\"0\"); class D extends B {} const C = D; void new C(f, K)",
  "the base of a base": "const B: new (g: any, k: any) => object = JSON.parse(\"0\"); class D extends B {} class E extends D {} void new E(f, K)",
  "a member the library calls": "const { from } = Array; new Map<any, any>([[f, K]]).forEach(from as any)",
  "a member the library calls, not taken by a pattern": "new Map<any, any>([[f, K]]).forEach(Array.from as any)",
  "a member the library calls, by its name in brackets": 'new Map<any, any>([[f, K]]).forEach(Array["from"] as any)',
  "a member the library calls, by a computed key": 'const k: string = "from"; new Map<any, any>([[f, K]]).forEach((Array as any)[k])',
  "a member the library calls, by a constant key of its own type": 'const k = "from"; new Map<any, any>([[f, K]]).forEach((Array as any)[k])',
  "a member the library calls, by a claimed key": 'const id = (s: string): string => s; const k = id("from") as "at"; new Map<any, any>([[f, K]]).forEach((Array as any)[k])',
  "a member the library calls, by an assigned pattern": "let g: any; ({ from: g } = Array); new Map<any, any>([[f, K]]).forEach(g)",
}
describe("state given to a call in a way of its own", () => {
  it.each(Object.entries(ONE_ARGUMENT))("%s", async (_, body) => {
    expect(await outcomeOfK(programOnThis(body))).toBe("refused TSL-E244")
  })
  it.each(Object.entries(NOT_ON_K))("not on the state: %s", async (_, body) => {
    expect(await outcomeOfK(programOnThis(body))).toBe("extracted")
  })
  it.each(Object.entries(OTHERS))("%s", async (_, body) => {
    expect(await outcomeOfK(programOnThis(body))).toBe("refused TSL-E244")
  })
})

/** The other side: a call of a built-in that is known and hands `K` to nobody. */
describe("state beside a call of a built-in that is known", () => {
  const kept = Object.entries(ON_THIS).filter(([key]) => !/^(Function|Reflect|JSON)#/.test(key)).flatMap(([key, [o, m, a]]) => [
    [`${key}, no \`thisArg\``, `${o}.${m}(${[...a.slice(0, -2), "(x: any): any => x"].join(", ")}); f(K)`],
    [`${key}, by its name in brackets`, `${o}["${m}"](${[...a.slice(0, -2), "(x: any): any => x"].join(", ")}); f(K)`],
    [`${key}, a primitive \`thisArg\``, `${o}.${m}(${[...a.slice(0, -2), "(x: any): any => x", "undefined"].join(", ")}); f(K)`],
  ] as const)
  it.each(kept)("%s", async (_, body) => {
    expect(await outcomeOfK(programOnThis(body))).toBe("extracted")
  })
})
