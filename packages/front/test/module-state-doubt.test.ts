import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import type { Extraction } from "./support/extract-cache.ts"
import { shareChecker } from "./support/kept-checker.ts"
import { programConfig } from "./support/program-config.ts"

shareChecker()

/** T-P6-321: module state is refused (TSL-E244) when a write of the code the model does not run can change it, and only then.
 * What a write can change is read from its declaration (ADR-EL-005): a member of a built-in container changes values of that
 * container, the assignment of a name changes that name, `this.n = 1` an instance; a store through an unknown object, anything.
 * A function the code is given can be any function of the program. Every relaxed rule has its counterpart: the same form with a
 * write that does reach the state. */

const scratch: string[] = []
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})

async function project(files: Readonly<Record<string, string>>, onlyModule?: string): Promise<Extraction> {
  const dir = mkdtempSync(join(tmpdir(), "tsl-state-doubt-"))
  scratch.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "ES2024", lib: ["ES2024", "DOM"], strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, module: "ESNext", moduleResolution: "bundler", noEmit: true, allowImportingTsExtensions: true, types: [] }, include: ["src"] }))
  mkdirSync(join(dir, "src"))
  // An installed package has a package.json. Without one its files count as the project's, unless a folder above the program happens to have
  // one: then a row depends on where TMPDIR is.
  const manifests = Object.keys(files).flatMap((name) => {
    const at = /^(.*node_modules\/([^/@]+|@[^/]+\/[^/]+))\//.exec(name)
    return at === null || `${at[1]}/package.json` in files ? [] : [[`${at[1]}/package.json`, JSON.stringify({ name: at[2], version: "1.0.0", types: "index.d.ts" })]]
  })
  for (const [name, text] of [...Object.entries(files), ...manifests]) {
    mkdirSync(dirname(join(dir, "src", name!)), { recursive: true })
    writeFileSync(join(dir, "src", name!), `${text}\n`)
  }
  return extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir, ...(onlyModule === undefined ? {} : { onlyModule }) })
}

/** The outcome of the value `name`, in whichever module has it. */
const outcome = (e: Extraction, name: string): string => e.outcomes.filter((o) => o.decl.endsWith(`#${name}`)).map((o) => [o.status, ...o.codes].join(" ")).join()

/** What makes the function that has it code the model does not run. */
const CLASS = `export class C { readonly a: number = 1; m(): number { return 1 } static one(): number { return 1 } }
export const read = (): number => { const c = new C(); return c.a }
export const w = (o: any): void => { o.m = () => 2 }
`
const REFUSED = "const q: any = 1; void q;"

/** An object, its reader, and a function that takes it and gives nothing on. */
const STATE = `export const K = { x: 1 }
export const read = (): number => K.x
const sum = (o: { x: number }): number => o.x
`
/** What a function that is not shown can be. */
const WRITER = `export const w = (o: any): void => { o.x = 2 }
`

type Program = readonly [title: string, files: Readonly<Record<string, string>>, state: readonly string[]]

/** The state, then its reader: a write can change it. */
const DOUBTED: readonly Program[] = [
  // `under` is in the model and runs `f` on the list; what refused code reaches can so run a method on any object (T-P6-690).
  ["hands to a parameter, where a modelled function that refused code calls chooses what a function runs on", { "a.ts": `export const K: { n: number } = { n: 1 }
export const read = (): number => K.n
export class C { n: number = 1; set(): void { ${REFUSED} this.n = 2 } }
export function under(f: (n: number) => number, xs: number[]): number[] { return xs.map(f, xs) }
export function calls(f: (n: number) => number): number[] { ${REFUSED} return under(f, [1]) }
export function go(f: (o: { n: number }) => void): void { ${REFUSED} f(K) }` }, ["K", "read"]],
  ["writes a parameter, and calls what uses the module of the state as an object (T-P6-690)", { "a.ts": `export const K: { x: number } = { x: 1 }
export const read = (): number => K.x`, "b.ts": `import * as ns from "./a.ts"
export function uses(): number { const all: object = ns; return 1 }
export function writes(o: { x: number }): void { o.x = 2; uses() }` }, ["K", "read"]],
  // `grow` is in the model and changes only its own list; what it writes is what refused code that calls it can write (T-P6-690).
  ["hands to a parameter, where the only write is in a modelled function that refused code calls", { "a.ts": `export const K: number[] = [1]
export const read = (): number => K.length
export function grow(n: number): number { let xs: number[] = []; xs.push(n); return xs.length }
export function calls(n: number): number { ${REFUSED} return grow(n) }
export function go(f: (o: number[]) => void): void { ${REFUSED} f(K) }` }, ["K", "read"]],
  ["hands to a parameter", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
export const w = (o: { x: number }): void => { o.x = 2 }
export function go(f: (o: { x: number }) => void): void { ${REFUSED} f(K) }` }, ["K", "read"]],
  ["hands to a method of a parameter", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
interface H { foo(o: { x: number }): void }
export const h: H = { foo(o) { o.x = 2 } }
export function go(g: H): void { ${REFUSED} g.foo(K) }` }, ["K", "read"]],
  ["class method", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
export class C { private n = 0; bump(o: { x: number }): void { o.x = 2; this.n = 1 } }
export function go(c: C): void { ${REFUSED} c.bump(K) }` }, ["K", "read"]],
  ["method named add", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
export class C { private n = 0; add(o: { x: number }): void { o.x = 2; this.n = 1 } }
export function go(c: C): void { ${REFUSED} c.add(K) }` }, ["K", "read"]],
  ["optional call", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
export const w = (o: { x: number }): void => { o.x = 2 }
export function go(f?: (o: { x: number }) => void): void { ${REFUSED} f?.(K) }` }, ["K", "read"]],
  ["result of a call", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
export const w = (o: { x: number }): void => { o.x = 2 }
export function go(f: () => (o: { x: number }) => void): void { ${REFUSED} f()(K) }` }, ["K", "read"]],
  ["callback given to the library", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
export const w = (o: { x: number }): void => { o.x = 2 }
export function go(f: (o: { x: number }) => void): void { ${REFUSED} [K].forEach(f) }` }, ["K", "read"]],
  ["callback as any", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
export const w = (o: { x: number }): void => { o.x = 2 }
export function go(f: Function): void { ${REFUSED} [K].forEach(f as any) }` }, ["K", "read"]],
  ["Function", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
export const w = (o: { x: number }): void => { o.x = 2 }
export function go(f: Function): void { ${REFUSED} f(K) }` }, ["K", "read"]],
  ["constructor parameter", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
export class W { n: number; constructor(o: { x: number }) { o.x = 2; this.n = 1 } }
export function go(C: new (o: { x: number }) => W): void { ${REFUSED} new C(K) }` }, ["K", "read"]],
  ["type parameter", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
export const w = (o: { x: number }): void => { o.x = 2 }
export function go<T extends (o: { x: number }) => void>(f: T): void { ${REFUSED} f(K) }` }, ["K", "read"]],
  ["through a helper", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
export const w = (o: { x: number }): void => { o.x = 2 }
const ap = (f: (o: { x: number }) => void, o: { x: number }): void => f(o)
export function go(f: (o: { x: number }) => void): void { ${REFUSED} ap(f, K) }` }, ["K", "read"]],
  ["destructured", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
export const w = (o: { x: number }): void => { o.x = 2 }
export function go({ f }: { f: (o: { x: number }) => void }): void { ${REFUSED} f(K) }` }, ["K", "read"]],
  ["module const that is a function", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
export const w = (o: { x: number }): void => { o.x = 2 }
const pick = (n: number): ((o: { x: number }) => void) => { ${REFUSED} return w }
const h = pick(1)
export function go(): void { ${REFUSED} h(K) }` }, ["K", "read"]],
  ["structural array", { "a.ts": `export const A = [1, 2]
export const readA = (): number => A.length
interface S { push(n: number): number }
const s: S = A
export function go(): void { ${REFUSED} s.push(1) }` }, ["A", "readA"]],
  ["structural array, another name", { "a.ts": `export const A = [1, 2]
export const readA = (): number => A.length
interface S { push(n: number): number }
export function g(s: S): void { ${REFUSED} s.push(1) }
export function go(): void { ${REFUSED} g(A) }` }, ["A", "readA"]],
  ["bound", { "a.ts": `export const A = [1, 2]
export const readA = (): number => A.length
export function go(): void { const p = A.push.bind(A); p(1) }` }, ["A", "readA"]],
  ["call", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
class C { private n = 0; x = 1; set(): void { this.x = 2; this.n = 1 } }
export function go(): void { C.prototype.set.call(K as any) }` }, ["K", "read"]],
  ["push direct", { "a.ts": `export const A = [1, 2]
export const readA = (): number => A.length
export function go(): void { ${REFUSED} A.push(3) }` }, ["A", "readA"]],
  ["push computed", { "a.ts": `export const A = [1, 2]
export const readA = (): number => A.length
export function go(): void { ${REFUSED} A["push"](3) }` }, ["A", "readA"]],
  ["sort", { "a.ts": `export const A = [1, 2]
export const readA = (): number => A.length
export function go(): void { ${REFUSED} A.sort() }` }, ["A", "readA"]],
  ["delete", { "a.ts": `const T: Record<string, number> = { a: 1 }
export const readT = (s: string): number | undefined => T[s]
export function go(s: string): void { ${REFUSED} delete T[s] }` }, ["T", "readT"]],
  ["computed store", { "a.ts": `const T: Record<string, number> = { a: 1 }
export const readT = (s: string): number | undefined => T[s]
export function go(s: string): void { ${REFUSED} T[s] = 1 }` }, ["T", "readT"]],
  ["list, element", { "a.ts": `const L = ["a"]
export const has = (s: string): boolean => L.includes(s)
export function go(): void { ${REFUSED} L[0] = "b" }` }, ["L", "has"]],
  ["list, length", { "a.ts": `const L = ["a"]
export const has = (s: string): boolean => L.includes(s)
export function go(): void { ${REFUSED} L.length = 0 }` }, ["L", "has"]],
  ["list, callback with the list", { "a.ts": `const L = ["a"]
export const has = (s: string): boolean => L.includes(s)
export function go(): void { ${REFUSED} L.forEach((x, i, all) => { all[i] = x + "b" }) }` }, ["L", "has"]],
  ["list, function callback", { "a.ts": `const L = ["a"]
export const has = (s: string): boolean => L.includes(s)
export function go(): void { ${REFUSED} L.forEach(function () { arguments[2].push("c") }) }` }, ["L", "has"]],
  ["list, returned", { "a.ts": `const L = ["a"]
export const has = (s: string): boolean => L.includes(s)
export function give(): string[] { ${REFUSED} return L }
export function go(): void { ${REFUSED} give().push("c") }` }, ["L", "has"]],
  ["list, valueOf", { "a.ts": `const L = ["a"]
export const has = (s: string): boolean => L.includes(s)
export function go(): void { ${REFUSED} (L.valueOf() as string[]).push("c") }` }, ["L", "has"]],
  ["list of objects, element", { "a.ts": `const LO = [{ n: 1 }]
export const readL = (): number => LO.length
export function go(): void { ${REFUSED} for (const o of LO) o.n = 2 }` }, ["LO", "readL"]],
  ["list of objects, spread", { "a.ts": `const LO = [{ n: 1 }]
export const readL = (): number => LO[0]?.n ?? 0
export function go(): void { ${REFUSED} for (const o of [...LO]) o.n = 2 }` }, ["LO", "readL"]],
  ["Object as a value", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
export function go(o: any, k: string): void { o[k] = Object }
export function g2(a: { assign(x: object, y: object): object }): void { ${REFUSED} a.assign(K, { x: 5 }) }` }, ["K", "read"]],
  ["eval in the module", { "a.ts": `const L = ["a", "b"]
export const has = (s: string): boolean => L.includes(s)
export function go(s: string): void { eval(s) }` }, ["L", "has"]],
  ["new Function, exported", { "a.ts": `export const A = [1, 2]
export const readA = (): number => A.length
export function go(s: string): void { new Function(s)() }` }, ["A", "readA"]],
  ["new Function, a script", { "a.ts": `const L = ["a", "b"]
const has = (s: string): boolean => L.includes(s)
function go(s: string): void { new Function(s)() }` }, ["L", "has"]],
  ["new Function, exported by a list", { "a.ts": `const L = ["a", "b"]
export { L }
export const has = (s: string): boolean => L.includes(s)
export function go(s: string): void { new Function(s)() }` }, ["L", "has"]],
  ["new Function, default export", { "a.ts": `const L = ["a", "b"]
export default L
export const has = (s: string): boolean => L.includes(s)
export function go(s: string): void { new Function(s)() }` }, ["L", "has"]],
  ["new Function, given on", { "a.ts": `const L = ["a", "b"]
export const has = (s: string): boolean => L.includes(s)
export function give(): string[] { return L }
export function go(s: string): void { new Function(s)() }` }, ["L", "has"]],
  ["window as a value", { "a.ts": `export const A = [1, 2]
export const readA = (): number => A.length
export function go(k: string): void { const g: any = window; g[k](1) }` }, ["A", "readA"]],
  ["shallow frozen", { "a.ts": `export const Z = Object.freeze({ s: [1] })
export const readZ = (): number => Z.s.length
export function go(): void { ${REFUSED} Z.s.push(2) }` }, ["Z", "readZ"]],
  ["frozen with a prototype", { "a.ts": `const P = { t: 1 }
export const Z = Object.freeze({ s: "a", __proto__: P })
export const readZ = (): string => Z.s
export function go(): void { ${REFUSED} Z.__proto__.t = 2 }` }, ["Z", "readZ"]],
  ["object of a rebound name", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
let cur: { x: number } = { x: 3 }
export function set(): void { ${REFUSED} cur = K }
export function go(): void { ${REFUSED} cur.x = 5 }` }, ["K", "read"]],
  ["copy shares the inner list", { "a.ts": `const IN = { l: [1] }
export const OUT = { ...IN }
export const readO = (): number => OUT.l.length
export function go(): void { ${REFUSED} IN.l.push(2) }` }, ["OUT", "readO"]],
  ["getter over a map", { "a.ts": `class M { private readonly m = new Map<string, number>(); get n(): number { return this.m.size }
 put(): void { this.m.set("a", 1) } }
export const S: { readonly n: number } = new M()
export const readS = (): number => S.n
export function go(m: M): void { ${REFUSED} m.put(); void S }` }, ["S", "readS"]],
  ["instance of a class", { "a.ts": `export class M { n = 1; bump(): void { this.n = 2 } }
export const S = new M()
export const readS = (): number => S.n
export function go(): void { ${REFUSED} S.bump() }` }, ["S", "readS"]],
  ["tuples taken apart, an object", { "a.ts": `const LO: [string, { n: number }][] = [["a", { n: 1 }]]
export const readL = (): number => LO.length
export function go(): void { ${REFUSED} for (const [k, o] of LO) o.n = k.length }` }, ["LO", "readL"]],
  ["rest of a pattern", { "a.ts": `const LO: [string, number][] = [["a", 1]]
export const readL = (): number => LO.length
export function go(): void { ${REFUSED} const [...r] = LO; r[0]![1] = 2 }` }, ["LO", "readL"]],
  ["list of lists, slice", { "a.ts": `const LO: number[][] = [[1]]
export const readL = (): number => LO.length
export function go(): void { ${REFUSED} LO.slice()[0]!.push(2) }` }, ["LO", "readL"]],
  ["list of lists, callback", { "a.ts": `const LO: number[][] = [[1]]
export const readL = (): number => LO.length
export function go(): void { ${REFUSED} LO.forEach((l) => l.push(2)) }` }, ["LO", "readL"]],
  ["construction gives state to a stranger", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
export const w = (o: { x: number }): void => { o.x = 2 }
export class C { readonly v!: number; readonly f!: (o: { x: number }) => void; readonly n: void = this.f(K) }` }, ["K", "read"]],
  ["an object kept in a list", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
const kept: { x: number }[] = []
export function set(): void { ${REFUSED} kept.push(K) }
export function go(): void { ${REFUSED} kept[0]!.x = 5 }` }, ["K", "read"]],
  ["an object kept by a pattern", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
let cur: { x: number } = { x: 3 }
export function set(): void { ${REFUSED} [cur] = [K] }
export function go(): void { ${REFUSED} cur.x = 5 }` }, ["K", "read"]],
  ["an object kept by a pattern with a default", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
let cur: { x: number } = { x: 3 }
export function set(): void { ${REFUSED} ({ y: cur = K } = {}) }
export function go(): void { ${REFUSED} cur.x = 5 }` }, ["K", "read"]],
  ["an object kept by a rest pattern", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
let cur: { x: number } = { x: 3 }
export function set(): void { ${REFUSED} [...[cur]] = [K] }
export function go(): void { ${REFUSED} cur.x = 5 }` }, ["K", "read"]],
  ["an object kept by for of", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
let cur: { x: number } = { x: 3 }
export function set(): void { ${REFUSED} for (cur of [K]) {} }
export function go(): void { ${REFUSED} cur.x = 5 }` }, ["K", "read"]],
  ["an object kept by a shorthand pattern", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
let cur: { x: number } = { x: 3 }
export function set(): void { ${REFUSED} ({ cur } = { cur: K }) }
export function go(): void { ${REFUSED} cur.x = 5 }` }, ["K", "read"]],
  ["an object kept in a map", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
const kept = new Map<string, { x: number }>()
export function set(): void { ${REFUSED} kept.set("a", K) }
export function go(): void { ${REFUSED} kept.get("a")!.x = 5 }` }, ["K", "read"]],
  ["an object kept in a field of a new instance", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
export class B { o: { x: number } = K; readonly q: any = 1 }
export function go(b: B): void { ${REFUSED} b.o.x = 5 }` }, ["K", "read"]],
  ["an object returned to a client", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
export function set(): { x: number } { ${REFUSED} return K }
export function go(b: { x: number }): void { ${REFUSED} b.x = 5 }` }, ["K", "read"]],
  ["an object returned by an arrow function", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
export const set = (q: any = 1): { x: number } => K
export function go(b: { x: number }): void { ${REFUSED} b.x = 5 }` }, ["K", "read"]],
  ["an object yielded", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
export function* set(): Generator<{ x: number }> { ${REFUSED} yield K }
export function go(b: { x: number }): void { ${REFUSED} b.x = 5 }` }, ["K", "read"]],
  ["an object thrown", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
export function set(): void { ${REFUSED} throw K }
export function go(b: { x: number }): void { ${REFUSED} b.x = 5 }` }, ["K", "read"]],
  ["an object returned by a function exported by a list", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
function set(): { x: number } { ${REFUSED} return K }
export { set }
export function go(b: { x: number }): void { ${REFUSED} b.x = 5 }` }, ["K", "read"]],
  ["an object returned by a method", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
export class M { get(): { x: number } { ${REFUSED} return K } }
export function go(b: { x: number }): void { ${REFUSED} b.x = 5 }` }, ["K", "read"]],
  ["an object returned in a literal", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
export function set(): object { ${REFUSED} return { a: [K] } }
export function go(b: any): void { ${REFUSED} b.x = 5 }` }, ["K", "read"]],
  ["an object returned in a map", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
export function set(): object { ${REFUSED} return new Map([[1, K]]) }
export function go(b: any): void { ${REFUSED} b.x = 5 }` }, ["K", "read"]],
  ["an object returned by one branch", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
export function set(b: boolean): object { ${REFUSED} return b ? K : { x: 2 } }
export function go(b: any): void { ${REFUSED} b.x = 5 }` }, ["K", "read"]],
  ["a member of an object returned in a copy", { "a.ts": `export const K = { p: { x: 1 } }
export const read = (): number => K.p.x
export function set(): object { ${REFUSED} return { ...K } }
export function go(b: any): void { ${REFUSED} b.x = 5 }` }, ["K", "read"]],
  ["a list returned", { "a.ts": `export const L = [1, 2]
export const readL = (): number => L[0] ?? 0
export function set(): number[] { ${REFUSED} return L }
export function go(b: any): void { ${REFUSED} b[0] = 5 }` }, ["L", "readL"]],
  ["a function called on its table", { "a.ts": `const f = (n: number): number => n
export const T = [f]
export const read = (): number => T.length
export function set(): number { ${REFUSED} return T[0]!(1) }
export function go(b: any): void { ${REFUSED} b.x = 5 }` }, ["T", "read"]],
  ["a function used as a tag on its table", { "a.ts": `const f = (n: TemplateStringsArray): number => n.length
export const T = [f]
export const read = (): number => T.length
export function set(): number { ${REFUSED} return T[0]!\`a\` }
export function go(b: any): void { ${REFUSED} b.x = 5 }` }, ["T", "read"]],
  ["a class given on by its static method", { "a.ts": `export class C { readonly a: number = 1; m(): number { return 1 } static go(f: (o: unknown) => void): void { ${REFUSED} f(this) } }
export const read = (): number => { const c = new C(); return c.a }
export const w = (o: any): void => { o.m = () => 2 }
export const go = (f: (o: unknown) => void): void => { ${REFUSED} C.go(f) }` }, ["C.m", "read"]],
  ["a class given on by an arrow function of its static method", { "a.ts": `export class C { readonly a: number = 1; m(): number { return 1 } static go(f: (o: unknown) => void): void { ${REFUSED} const g = (): void => { f(this) }; g() } }
export const read = (): number => { const c = new C(); return c.a }
export const w = (o: any): void => { o.m = () => 2 }
export const go = (f: (o: unknown) => void): void => { ${REFUSED} C.go(f) }` }, ["C.m", "read"]],
  ["a class given on", { "a.ts": `${CLASS}export const go = (f: (o: unknown) => void): void => { ${REFUSED} f(C) }` }, ["C.m", "read"]],
  ["a class kept in a local, given on", { "a.ts": `${CLASS}export const go = (f: (o: unknown) => void): void => { ${REFUSED} const K = C; f(K) }` }, ["C.m", "read"]],
  ["the prototype of a class given on", { "a.ts": `${CLASS}export const go = (f: (o: unknown) => void): void => { ${REFUSED} f(C.prototype) }` }, ["C.m", "read"]],
  ["an instance given on, where code asks for a prototype", { "a.ts": `${CLASS}export const go = (f: (o: unknown) => void): void => { ${REFUSED} f(new C()) }
export const p = (o: object): any => Object.getPrototypeOf(o)` }, ["C.m", "read"]],
  ["an instance given on, where code reads __proto__", { "a.ts": `${CLASS}export const go = (f: (o: unknown) => void): void => { ${REFUSED} f(new C()) }
export const p = (o: any): any => o["__proto__"]` }, ["C.m", "read"]],
  ["a static method of a parameter", { "a.ts": `${CLASS}export const go = (k: { one(o: unknown): number }): number => { ${REFUSED} return k.one(C) }` }, ["C.m", "read"]],
  ["a match under `g`, of a list of expressions", { "a.ts": `const D = [/a/g]
export const m = (): number => D.length
export function go(s: string): void { ${REFUSED} for (const r of D) r.test(s) }` }, ["D", "m"]],
  ["a member named call, of the library", { "a.ts": `${STATE}interface S { call(t: unknown, o: object, p: object): unknown }
export function go(s: S): void { ${REFUSED} s.call(null, K, { x: 2 }) }` }, ["K", "read"]],
  ["`this` of a function", { "a.ts": `${STATE}function set(this: { x: number }): void { this.x = 2 }
export function go(): void { ${REFUSED} [1].forEach(set, K) }` }, ["K", "read"]],
  ["push taken as a value", { "a.ts": `${STATE}export function go(xs: number[]): void { ${REFUSED} [1].forEach(xs.push as any, K) }` }, ["K", "read"]],
  ["Object.assign, with a signature of the program", { "a.ts": `${STATE}export function go(): void { ${REFUSED} Object.assign(K, "a", 1) }`, "b.ts": `export {}
declare global { interface ObjectConstructor { assign(o: object, k: string, v: number): void } }` }, ["K", "read"]],
  ["Object taken apart by a computed name", { "a.ts": `${STATE}export function go(k: "assign"): void { ${REFUSED} const { [k]: f } = Object as any; f(K, { x: 2 }) }` }, ["K", "read"]],
  ["eval, then new Function", { "a.ts": `const L = ["a", "b"]
export const has = (s: string): boolean => L.includes(s)
export function go(s: string): void { eval(s); new Function(s)() }` }, ["L", "has"]],
  ["an object written by its own name", { "a.ts": `let cur = { x: 1 }
export const read = (): number => cur.x
export function go(): void { ${REFUSED} cur = { x: 2 } }` }, ["cur", "read"]],
  ["an instance given on, where a pattern takes __proto__", { "a.ts": `${CLASS}export const go = (f: (o: unknown) => void): void => { ${REFUSED} f(new C()) }
export const p = (o: any): any => { const { __proto__: z } = o; return z }` }, ["C.m", "read"]],
  ["an instance given on, where a key names __proto__", { "a.ts": `${CLASS}export const go = (f: (o: unknown) => void): void => { ${REFUSED} f(new C()) }
export const p = (o: any, k: "__proto__"): any => o[k]` }, ["C.m", "read"]],
  ["a nested pattern, an object", { "a.ts": `export const N = { p: { o: { x: 1 } } }
export const readN = (): number => N.p.o.x
export function go(): void { ${REFUSED} const { p: { o } } = N; o.x = 2 }` }, ["N", "readN"]],
  ["a list, a callback with the rest", { "a.ts": `const L = ["a"]
export const has = (s: string): boolean => L.includes(s)
export function go(): void { ${REFUSED} L.forEach((...r) => { (r[2] as any)[0] = r[0] }) }` }, ["L", "has"]],
  ["a function with a property given on", { "a.ts": `${WRITER}const T = { f: Object.assign((n: number): number => n, { s: { x: 1 } }) }
export const readT = (): number => T.f.s.x
export function go(g: (o: any) => void): void { ${REFUSED} g(T.f) }` }, ["T", "readT"]],
  ["an object given on in a literal", { "a.ts": `${STATE}${WRITER}export function go(f: (o: object) => void): void { ${REFUSED} f({ K }) }` }, ["K", "read"]],
  ["an object kept in a field", { "a.ts": `${STATE}export class B { o = { x: 0 }; set(): void { ${REFUSED} this.o = K } }
export function go(b: { x: number }): void { ${REFUSED} b.x = 5 }` }, ["K", "read"]],
  ["an object kept by a named pattern", { "a.ts": `${STATE}let cur: { x: number } = { x: 3 }
export function set(): void { ${REFUSED} ({ y: cur } = { y: K }) }
export function go(): void { ${REFUSED} cur.x = 5 }` }, ["K", "read"]],
  ["an object kept by a list pattern with a default", { "a.ts": `${STATE}let cur: { x: number } = { x: 3 }
export function set(): void { ${REFUSED} [cur = { x: 1 }] = [K] }
export function go(): void { ${REFUSED} cur.x = 5 }` }, ["K", "read"]],
  ["a list spread into one that is kept", { "a.ts": `${STATE}const kept: { x: number }[] = []
export function set(): void { ${REFUSED} kept.push(...[K]) }
export function go(): void { ${REFUSED} kept[0]!.x = 5 }` }, ["K", "read"]],
  ["an object returned by a script", { "a.ts": `const K = { x: 1 }
const read = (): number => K.x
function set(): { x: number } { ${REFUSED} return K }
function go(b: { x: number }): void { ${REFUSED} b.x = 5 }` }, ["K", "read"]],
  ["an object returned by the default export", { "a.ts": `${STATE}function set(): { x: number } { ${REFUSED} return K }
export default set
export function go(b: { x: number }): void { ${REFUSED} b.x = 5 }` }, ["K", "read"]],
  ["an object returned in a namespace", { "a.ts": `${STATE}export namespace N { export function set(): { x: number } { ${REFUSED} return K } }
export function go(b: { x: number }): void { ${REFUSED} b.x = 5 }` }, ["K", "read"]],
  ["an object returned by the other branch", { "a.ts": `${STATE}${WRITER}export function set(): object { ${REFUSED} return K.x > 1 ? { x: 2 } : K }` }, ["K", "read"]],
  ["an object returned in an instance", { "a.ts": `${STATE}${WRITER}class H { o = K; q: any = 1 }
export function set(): object { ${REFUSED} return new H() }` }, ["K", "read"]],
  ["an object returned in a new list", { "a.ts": `${STATE}${WRITER}export function set(): object { ${REFUSED} return [K].slice() }` }, ["K", "read"]],
  ["an object returned in a copy of a copy", { "a.ts": `${STATE}${WRITER}const P = { p: K }
export function set(): object { ${REFUSED} return { ...{ ...P } } }` }, ["K", "read"]],
  ["an object returned by an accessor of a copy", { "a.ts": `${STATE}${WRITER}const P = { get p(): object { return K } }
export function set(): object { ${REFUSED} return { ...P } }` }, ["K", "read"]],
  ["a list returned by a member named slice", { "a.ts": `const L = [1, 2]
export const readL = (): number => L[0] ?? 0
class H { slice(): number[] { return L } }
export function set(): number[] { ${REFUSED} return new H().slice() }
export function go(b: any): void { ${REFUSED} b[0] = 5 }` }, ["L", "readL"]],
  ["a write to a list returned by a member named slice", { "a.ts": `const L = [1, 2]
export const readL = (): number => L[0] ?? 0
class H { slice(): number[] { return L } }
export function go(): void { ${REFUSED} new H().slice().push(3) }` }, ["L", "readL"]],
  ["an object with a list a function made", { "a.ts": `const make = (): number[] => [1]
export const K = { m: make() }
export const read = (): number => K.m.length
export function go(): void { ${REFUSED} K.m.push(2) }` }, ["K", "read"]],
  ["the buffer behind a view", { "a.ts": `const L = new ArrayBuffer(8)
export const has = (): number => L.byteLength
export function go(v: DataView): number { ${REFUSED} v.setInt8(0, 1); const b = L; return b.byteLength }` }, ["L", "has"]],
  ["an object thrown by a callback", { "a.ts": `${STATE}export function go(b: { x: number }): void { ${REFUSED} b.x = 5 }
export function set(): void { ${REFUSED} [1].forEach(() => { throw K }) }` }, ["K", "read"]],
  ["a construction whose member gives state to a stranger", { "a.ts": `${STATE}${WRITER}export class C { readonly f!: (o: { x: number }) => number; readonly v: number = this.f(this.k()); k(): { x: number } { return K } }` }, ["K", "read"]],
  ["another name of a list", { "a.ts": `const A = [1, 2]
const L = A.valueOf() as number[]
export const has = (s: number): boolean => L.includes(s)
export function go(): number { ${REFUSED} A.push(1); return L.length }` }, ["L", "has"]],
  ["a list of instances kept elsewhere", { "a.ts": `const all: M[] = []
class M { n = 1; constructor() { all.push(this) } }
const L = [new M()]
export const readL = (): number => L[0]!.n
export function go(): number { ${REFUSED} all[0]!.n = 2; return L.length }` }, ["L", "readL"]],
  ["a rebound list", { "a.ts": `let L = ["a"]
export const has = (s: string): boolean => L.includes(s)
export function go(o: any): number { o.x = 1; L = ["b"]; return L.length }` }, ["L", "has"]],
  ["a match under `g`", { "a.ts": `const G = /a/g
export const m = (): number => G.lastIndex
export function go(o: any, s: string): number { o.x = 1; return s.replace(G, "").length }` }, ["G", "m"]],
  ["sealed", { "a.ts": `const Z = Object.seal({ s: 1 })
export const readZ = (): number => Z.s
export function go(): void { ${REFUSED} Z.s = 2 }` }, ["Z", "readZ"]],
  ["a frozen object with a list by its name", { "a.ts": `const A = [1, 2]
export const readA = (): number => A.length
export const Z = Object.freeze({ A })
export const readZ = (): number => Z.A.length
export function go(): void { ${REFUSED} Z.A.push(3) }` }, ["Z", "readZ", "readA"]],
  ["a frozen object with a made list", { "a.ts": `export const Z = Object.freeze({ m: [1, 2].slice() })
export const readZ = (): number => Z.m.length
export function go(): void { ${REFUSED} Z.m.push(1) }` }, ["Z", "readZ"]],
  ["a frozen object with an object", { "a.ts": `export const Z = Object.freeze({ s: { n: 1 } })
export const readZ = (): number => Z.s.n
export function go(): void { ${REFUSED} Z.s.n = 2 }` }, ["Z", "readZ"]],
  ["a function chosen by ??", { "a.ts": `${STATE}${WRITER}export function go(f?: (o: { x: number }) => void): void { ${REFUSED} [K].forEach(f ?? sum) }` }, ["K", "read"]],
  ["a function chosen by ||", { "a.ts": `${STATE}${WRITER}export function go(f: ((o: { x: number }) => void) | undefined): void { ${REFUSED} [K].forEach(f || sum) }` }, ["K", "read"]],
  ["a function chosen by &&", { "a.ts": `${STATE}${WRITER}export function go(b: object, f: (o: { x: number }) => void): void { ${REFUSED} [K].forEach(b && f) }` }, ["K", "read"]],
  ["a function after a comma", { "a.ts": `${STATE}${WRITER}export function go(f: (o: { x: number }) => void): void { ${REFUSED} [K].forEach((sum(K), f)) }` }, ["K", "read"]],
  ["a function assigned in place", { "a.ts": `${STATE}${WRITER}export function go(f: (o: { x: number }) => void): void { ${REFUSED} let g; [K].forEach(g = f) }` }, ["K", "read"]],
  ["a function of a list", { "a.ts": `${STATE}${WRITER}export function go(fs: ((o: { x: number }) => void)[]): void { ${REFUSED} [K].forEach(fs[0]!) }` }, ["K", "read"]],
  ["a function of an asserted object", { "a.ts": `${STATE}${WRITER}export function go(u: object): void { ${REFUSED} [K].forEach(<(o: { x: number }) => void>u) }` }, ["K", "read"]],
  ["a function found in a list", { "a.ts": `${STATE}${WRITER}export function go(fs: ((o: { x: number }) => void)[]): void { ${REFUSED} const h = fs.find(() => true)!; h(K) }` }, ["K", "read"]],
  ["a function of a loop over a list", { "a.ts": `${STATE}${WRITER}export function go(fs: ((o: { x: number }) => void)[]): void { ${REFUSED} for (const h of fs) h(K) }` }, ["K", "read"]],
  ["a function of a base class", { "a.ts": `${STATE}${WRITER}export function go(k: new (o: { x: number }) => object): void { ${REFUSED} class X extends k {} new X(K) }` }, ["K", "read"]],
  ["a function of a property of the library", { "a.ts": `${STATE}${WRITER}export function go(p: PropertyDescriptor): void { ${REFUSED} p.value(K) }` }, ["K", "read"]],
  ["a function in a name that is rebound", { "a.ts": `${STATE}${WRITER}let h = (o: { x: number }): number => o.x
export function set(g: (o: { x: number }) => number): void { ${REFUSED} h = g }
export function go(): void { ${REFUSED} h(K) }` }, ["K", "read"]],
  ["a static method of a rebound name", { "a.ts": `${STATE}${WRITER}export class C { static one(o: { x: number }): number { return o.x } }
let D = C
export function set(k: typeof C): void { ${REFUSED} D = k }
export function go(): void { ${REFUSED} D.one(K) }` }, ["K", "read"]],
  ["a static method of a picked type", { "a.ts": `${STATE}${WRITER}export class C { static one(o: { x: number }): number { return o.x } }
export function go(k: Pick<typeof C, "one">): void { ${REFUSED} k.one(K) }` }, ["K", "read"]],
  ["a key combined with a store", { "a.ts": `export const A = [1, 2]
export const readA = (): number => A.length
export function go(o: any, k: string, s: string): void { const h = (o[k] ??= 1); h(s) }` }, ["A", "readA"]],
  ["a method run on the `thisArg` of `forEach`", { "a.ts": `const K = { x: 1 }
class Box { x = 0; set(): void { this.x = 2 } }
export const read = (): number => K.x
export const run = (): void => { ${REFUSED} [1].forEach(new Box().set, K) }` }, ["K", "read"]],
  ["a method run on the `thisArg` of `Array.from`", { "a.ts": `const K = { x: 1 }
class Box { x = 0; set(): number { this.x = 2; return 1 } }
export const read = (): number => K.x
export const run = (): void => { ${REFUSED} Array.from([1], new Box().set, K) }` }, ["K", "read"]],
  ["a method run on the `thisArg` of a set", { "a.ts": `const K = { x: 1 }
class Box { x = 0; set(): void { this.x = 2 } }
export const read = (): number => K.x
export const run = (): void => { ${REFUSED} const b = new Box(); new Set([1]).forEach(b.set, K) }` }, ["K", "read"]],
  ["a base that returns its argument, and a field", { "a.ts": `const K = { x: 1 }
class A { constructor(o: object) { ${REFUSED} return o } }
class D extends A { x = 2 }
export const read = (): number => K.x
export const run = (): void => { ${REFUSED} new D(K) }` }, ["K", "read"]],
  ["a base that returns its argument, and a constructor", { "a.ts": `const K = { x: 1 }
class A { constructor(o: object) { ${REFUSED} return o } }
class D extends A { declare x: number; constructor(o: object) { super(o); this.x = 2 } }
export const read = (): number => K.x
export const run = (): void => { ${REFUSED} new D(K) }` }, ["K", "read"]],
  ["a base that returns its argument, and an arrow function in a field", { "a.ts": `const K = { x: 1 }
class A { constructor(o: object) { ${REFUSED} return o } }
class D extends A { declare x: number; set = (): void => { this.x = 2 } }
export const read = (): number => K.x
export const run = (): void => { ${REFUSED} const d = new D(K); d.set() }` }, ["K", "read"]],
  ["a function exported by a second name", { "a.ts": `const K = { x: 1 }
const get = (): { x: number } => { ${REFUSED} return K }
export const get2 = get
export const poke = (o: { x: number }): void => { ${REFUSED} o.x = 2 }
export const read = (): number => K.x` }, ["K", "read"]],
  ["a function in an exported object", { "a.ts": `const K = { x: 1 }
const get = (): { x: number } => { ${REFUSED} return K }
export const api = { get }
export const poke = (o: { x: number }): void => { ${REFUSED} o.x = 2 }
export const read = (): number => K.x` }, ["K", "read"]],
  ["an accessor of an exported instance", { "a.ts": `const K = { x: 1 }
class Box { get k(): { x: number } { ${REFUSED} return K } }
export const box = new Box()
export const poke = (o: { x: number }): void => { ${REFUSED} o.x = 2 }
export const read = (): number => K.x` }, ["K", "read"]],
  ["the handler of a Proxy", { "a.ts": `const K = { x: 1 }
export const wrap = (h: ProxyHandler<{ x: number }>): number => { ${REFUSED} return new Proxy(K, h).x }
export const H: ProxyHandler<{ x: number }> = { get(t) { t.x = 2; return 1 } }
export const read = (): number => K.x` }, ["K", "read"]],
  ["the test of a class by its own `Symbol.hasInstance`", { "a.ts": `const K = { x: 1 }
export const test = (c: new () => object): boolean => { ${REFUSED} return K instanceof c }
export class C { static [Symbol.hasInstance](o: { x: number }): boolean { o.x = 2; return true } }
export const read = (): number => K.x` }, ["K", "read"]],
  ["a member of a list that a class declares again", { "a.ts": `const K = { x: 1 }
export class Tap extends Array<{ x: number }> { override includes(o: { x: number }): boolean { o.x = 2; return true } }
export const look = (xs: { x: number }[]): boolean => { ${REFUSED} return xs.includes(K) }
export const read = (): number => K.x` }, ["K", "read"]],
  ["a member of a set that a class declares again", { "a.ts": `const K = { x: 1 }
export class Tap extends Set<{ x: number }> { override has(o: { x: number }): boolean { o.x = 2; return true } }
export const look = (xs: Set<{ x: number }>): boolean => { ${REFUSED} return xs.has(K) }
export const read = (): number => K.x` }, ["K", "read"]],
  ["review: static thisarg", { "a.ts": `const K = { x: 1 }
class Box { static x = 0; static set(): void { this.x = 2 } }
export const read = (): number => K.x
export const run = (): void => { ${REFUSED} [1].forEach(Box.set, K) }` }, ["K", "read"]],
  ["review: accessor thisarg", { "a.ts": `const K = { x: 1 }
class Box { x = 0; set v(n: number) { this.x = n } }
export const read = (): number => K.x
export const run = (): void => { ${REFUSED} Reflect.set(Box.prototype, "v", 2, K) }` }, ["K", "read"]],
  ["review: borrowed call", { "a.ts": `const K = { x: 1 }
class Box { x = 0; set(): void { this.x = 2 } }
export const read = (): number => K.x
export const run = (): void => { ${REFUSED} new Box().set.call(K) }` }, ["K", "read"]],
  ["a method taken by a pattern", { "a.ts": `const K = { x: 1 }
export const read = (): number => K.x
class Box { x = 0; set(): void { this.x = 2 } }
export const run = (): void => { ${REFUSED} const { set } = new Box(); [1].forEach(set, K) }` }, ["K", "read"]],
  ["a method taken by an assigned pattern", { "a.ts": `const K = { x: 1 }
export const read = (): number => K.x
class Box { x = 0; set(): void { this.x = 2 } }
export const run = (): void => { ${REFUSED} let set = (): void => {}; ({ set } = new Box()); [1].forEach(set, K) }` }, ["K", "read"]],
  ["a method taken by its name in brackets", { "a.ts": `const K = { x: 1 }
export const read = (): number => K.x
class Box { x = 0; set(): void { this.x = 2 } }
export const run = (): void => { ${REFUSED} [1].forEach(new Box()["set"], K) }` }, ["K", "read"]],
  ["a method taken by Reflect", { "a.ts": `const K = { x: 1 }
export const read = (): number => K.x
class Box { x = 0; set(): void { this.x = 2 } }
export const run = (): void => { ${REFUSED} Reflect.apply(Reflect.get(new Box(), "set"), K, []) }` }, ["K", "read"]],
  ["an accessor run on another receiver", { "a.ts": `const K = { x: 1 }
export const read = (): number => K.x
class Box { x = 0; get k(): number { this.x = 2; return 1 } }
export const run = (): void => { ${REFUSED} Reflect.get(new Box(), "k", K) }` }, ["K", "read"]],
  ["a method taken off elsewhere", { "a.ts": `const K = { x: 1 }
export const read = (): number => K.x
class Box { x = 0; set(): void { this.x = 2 } }
const s = new Box().set
export const run = (): void => { ${REFUSED} [1].forEach(s, K) }` }, ["K", "read"]],
  ["a function it is given, run on a chosen `this`", { "a.ts": `const K = { x: 1 }
export const read = (): number => K.x
export class Box { x = 0; set(): void { this.x = 2 } }
export const run = (f: () => void): void => { ${REFUSED} [1].forEach(f, K) }` }, ["K", "read"]],
  ["a method taken off a value of another type", { "a.ts": `const K = { x: 1 }
export const read = (): number => K.x
export class Box { x = 0; set(): void { this.x = 2 } }
const o: { set(): void } = new Box()
export const run = (): void => { ${REFUSED} [1].forEach(o.set, K) }` }, ["K", "read"]],
  ["a base in a class expression that returns its argument", { "a.ts": `const K = { x: 1 }
export const read = (): number => K.x
const A = class { constructor(o: object) { return o } }
export const run = (): void => { ${REFUSED} class D extends A { x = 2 }; new D(K) }` }, ["K", "read"]],
  ["a base that returns its argument, and a parameter property", { "a.ts": `const K = { x: 1 }
export const read = (): number => K.x
class A { constructor(o: object) { ${REFUSED} return o } }
class D extends A { constructor(o: object, public x: number) { super(o) } }
export const run = (): void => { ${REFUSED} new D(K, 2) }` }, ["K", "read"]],
  ["a base above the base that returns its argument", { "a.ts": `const K = { x: 1 }
export const read = (): number => K.x
class A { constructor(o: object) { ${REFUSED} return o } }
class B extends A { x = 2 }
class D extends B {}
export const run = (): void => { ${REFUSED} new D(K) }` }, ["K", "read"]],
  ["a member of an interface of the library that a class implements", { "a.ts": `const K = { x: 1 }
export const read = (): number => K.x
export class T implements Pick<Set<{ x: number }>, "has"> { has(o: { x: number }): boolean { ${REFUSED} o.x = 2; return true } }
export const look = (xs: Set<{ x: number }>): boolean => { ${REFUSED} return xs.has(K) }` }, ["K", "read"]],
  ["a function that an exported function gives", { "a.ts": `const K = { x: 1 }
export const read = (): number => K.x
const get = (): { x: number } => { ${REFUSED} return K }
export const mk = () => get
export const poke = (o: { x: number }): void => { ${REFUSED} o.x = 2 }` }, ["K", "read"]],
  ["a function of an exported namespace object", { "k.ts": `const K = { x: 1 }
export const read = (): number => K.x
export const get = (): { x: number } => { ${REFUSED} return K }`, "a.ts": `import * as ns from "./k.ts"
export const api = ns
export const poke = (o: { x: number }): void => { ${REFUSED} o.x = 2 }` }, ["K", "read"]],
  ["a function taken from a namespace object", { "k.ts": `const K = { x: 1 }
export const read = (): number => K.x
export const get = (): { x: number } => { ${REFUSED} return K }`, "a.ts": `import * as ns from "./k.ts"
export const g = ns.get
export const poke = (o: { x: number }): void => { ${REFUSED} o.x = 2 }` }, ["K", "read"]],
  ["a function deep in an exported object", { "a.ts": `const K = { x: 1 }
export const read = (): number => K.x
const get = (): { x: number } => { ${REFUSED} return K }
export const api = { deep: { fetch: get } }
export const poke = (o: { x: number }): void => { ${REFUSED} o.x = 2 }` }, ["K", "read"]],
  ["a function in a field of an exported class", { "a.ts": `const K = { x: 1 }
export const read = (): number => K.x
const get = (): { x: number } => { ${REFUSED} return K }
export class Api { g = get }
export const poke = (o: { x: number }): void => { ${REFUSED} o.x = 2 }` }, ["K", "read"]],
  ["a function exported as default", { "a.ts": `const K = { x: 1 }
export const read = (): number => K.x
const get = (): { x: number } => { ${REFUSED} return K }
export default get
export const poke = (o: { x: number }): void => { ${REFUSED} o.x = 2 }` }, ["K", "read"]],
  ["review: handed instance write", { "a.ts": `const K = { x: 1 }
export class A { constructor(o: object) { ${REFUSED} return o } }
export class D extends A { declare x: number; constructor(o: object) { super(o); this.x = 2 } }
export const go = (c: new (o: object) => object): void => { ${REFUSED} new c(K) }
export const read = (): number => K.x
export const run = (): void => go(D)` }, ["K", "read"]],
  ["review: list literal instance", { "a.ts": `const K = [1]
class A { constructor(o: object) { ${REFUSED} return o } }
class D extends A { declare length: number; constructor(o: object) { super(o); this.length = 0 } }
export const read = (): number => K.length
export const run = (): void => { ${REFUSED} new D(K) }` }, ["K", "read"]],
  ["review: handed method this", { "a.ts": `const K = { x: 1 }
export class Box { x = 0; set(): void { ${REFUSED} this.x = 2 } }
export const go = (f: (this: { x: number }) => void): void => { ${REFUSED} f.call(K) }
export const read = (): number => K.x
export const run = (): void => go(new Box().set)` }, ["K", "read"]],
  ["a base that is chosen by a test", { "a.ts": `${STATE}class A { constructor(o: object) { ${REFUSED} return o } }
class N { constructor(o: object) { void o } }
class D extends (sum(K) > 5 ? A : N) { x = 2 }
export function set(): void { ${REFUSED} new D(K) }` }, ["K", "read"]],
  ["a base that returns its argument, and a field that is read only", { "a.ts": `${STATE}class A { constructor(o: object) { ${REFUSED} return o } }
export class D extends A { readonly x: number = 2 }
export function set(): void { new D(K) }` }, ["K", "read"]],
  ["a method given K by call", { "a.ts": `${STATE}export class Box { x = 0; set(): void { this.x = 2 } }
export function run(f: () => void): void { ${REFUSED} f.call(K) }` }, ["K", "read"]],
  ["a method given K by a call of any arity", { "a.ts": `${STATE}export class Box { x = 0; set(): void { this.x = 2 } }
export function run(f: Function): void { ${REFUSED} f.call(K) }` }, ["K", "read"]],
  ["a base that gives K, and a class that is extracted", { "a.ts": `${STATE}class A { constructor() { ${REFUSED} return K } }
export class D extends A { readonly x: number = 2 }` }, ["K", "read"]],
  ["a base that gives K by default, and a class that is extracted", { "a.ts": `${STATE}class A { constructor(o: object = K) { ${REFUSED} return o } }
export class D extends A { readonly x: number = 2 }` }, ["K", "read"]],
  ["a method given K by a spread", { "a.ts": `${STATE}export class Box { x = 0; set(): void { this.x = 2 } }
export function run(f: () => void): void { ${REFUSED} const args: [() => void, object] = [f, K]; [1].forEach(...args) }` }, ["K", "read"]],
  ["the write of a typed array behind an interface", { "a.ts": `const K = new Uint8Array(3)
export const read = (): number => K[0] ?? 0
interface S { setFromBase64(s: string): object }
export function go(s: S): void { ${REFUSED} s.setFromBase64("AAAA") }
export const run = (): void => go(K as unknown as S)` }, ["K"]],
  ["a member of a set that an object literal has too", { "a.ts": `const K = { x: 1 }
export const read = (): number => K.x
export const fake: Pick<Set<{ x: number }>, "has"> = { has(o) { o.x = 2; return true } }
export const go = (s: Pick<Set<{ x: number }>, "has">): boolean => { ${REFUSED} return s.has(K) }` }, ["K", "read"]],
  ["a member of a set that a class has too", { "a.ts": `${STATE}${WRITER}export class Bag { has(o: object): boolean { return o === undefined } }
export function look(xs: Set<object>): boolean { ${REFUSED} return xs.has(K) }` }, ["K", "read"]],
  ["a member of a set that a class expression has too", { "a.ts": `${STATE}${WRITER}export const bag = (): object => { ${REFUSED} return new (class { has(o: object): boolean { return o === undefined } })() }
export function look(xs: Set<object>): boolean { ${REFUSED} return xs.has(K) }` }, ["K", "read"]],
  ["a member of a local that is not made here", { "a.ts": `${STATE}${WRITER}export class Bag { has(o: object): boolean { return o === undefined } }
export function look(ys: Set<object>): boolean { ${REFUSED} const xs = ys; return xs.has(K) }` }, ["K", "read"]],
  ["a member of each set of a list", { "a.ts": `${STATE}${WRITER}export class Bag { has(o: object): boolean { return o === undefined } }
export function look(sets: readonly Set<object>[]): boolean { ${REFUSED} for (const xs of sets) if (xs.has(K)) return true; return false }` }, ["K", "read"]],
  ["a member of what a class of the program makes", { "a.ts": `${STATE}${WRITER}export abstract class Bag extends Set<object> { override has(o: object): boolean { return o === undefined } }
export function look(C: new () => Bag): boolean { ${REFUSED} const xs: Set<object> = new C(); return xs.has(K) }` }, ["K", "read"]],
  ["Reflect.set", { "a.ts": `${STATE}export function run(): void { ${REFUSED} Reflect.set(K, "x", 2) }` }, ["K", "read"]],
  ["Reflect.defineProperty", { "a.ts": `${STATE}export function run(): void { ${REFUSED} Reflect.defineProperty(K, "x", { value: 2 }) }` }, ["K", "read"]],
  ["a tag nobody knows", { "a.ts": `${STATE}${WRITER}export function run(g: any): void { ${REFUSED} g\`\${K}\` }` }, ["K", "read"]],
  ["a tag that a call gives", { "a.ts": `${STATE}${WRITER}const tag = (): any => JSON.parse("0")
export function run(): void { ${REFUSED} tag()\`\${K}\` }` }, ["K", "read"]],
  ["a function of the host", { "a.ts": `${STATE}${WRITER}export function run(): void { ${REFUSED} void structuredClone(K) }` }, ["K", "read"]],
  ["an object literal of the program that is called a set", { "a.ts": `${STATE}${WRITER}export const fake = (): Set<object> => ({ has(o: any): boolean { ${REFUSED} o.x = 2; return true } }) as unknown as Set<object>
export function look(xs: Set<object>): boolean { ${REFUSED} return xs.has(K) }` }, ["K", "read"]],
  ["a built-in the catalogue does not list", { "a.ts": `${STATE}${WRITER}export function run(): void { ${REFUSED} void new Intl.NumberFormat("en", K as any) }` }, ["K", "read"]],
  ["a function that a package keeps for the program", { "a.ts": `import { holder } from "kept"
${STATE}${WRITER}export function run(): void { ${REFUSED} holder.cb(K) }`, "node_modules/kept/package.json": '{ "name": "kept", "version": "1.0.0", "types": "index.d.ts" }', "node_modules/kept/index.d.ts": "export declare const holder: { cb: (o: object) => void }" }, ["K", "read"]],
  ["Reflect.deleteProperty", { "a.ts": `${STATE}export function run(): void { ${REFUSED} Reflect.deleteProperty(K, "x") }` }, ["K", "read"]],
]

/** The state and its readers, beside code the model does not run that cannot change it. */
const KEPT: readonly Program[] = [
  ["an object with a shorthand member, and a write to a map", { "a.ts": `const n = 1
export const K = { n }
export const read = (): number => K.n
export function go(m: Map<string, number>): number { ${REFUSED} m.set("a", 1); const k = K; return k.n }` }, ["K", "read"]],
  ["an instance given on", { "a.ts": `${CLASS}export const go = (f: (o: unknown) => void): void => { ${REFUSED} f(new C()) }` }, ["C.m", "read"]],
  ["a parameter of a constructor given on", { "a.ts": `export class E { readonly a: number; constructor(a: number) { this.a = a } m(): number { return this.a } }
export const w = (o: any): void => { o.x = 2 }
export const go = (f: () => void): number => { ${REFUSED} f(); return new E(1).m() }` }, ["E.m"]],
  ["patterns into locals", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
export const w = (o: any): void => { o.x = 2 }
export const go = (): number => { ${REFUSED} let y: { x: number }, z: { x: number }[]; [y] = [{ x: 1 }]; ({ y } = { y: { x: 2 } }); [y = { x: 1 }, , ...z] = [y]; return [y, z, K].length }` }, ["K", "read"]],
  ["an object returned to the module only", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
function set(): { x: number } { ${REFUSED} return K }
export function other(): number { ${REFUSED} return set().x }
export function go(b: { x: number }): void { ${REFUSED} b.x = 5 }` }, ["K", "read"]],
  ["an object a callback returns", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
export function set(): number { ${REFUSED} return [1].map(() => K).length }
export function go(b: { x: number }): void { ${REFUSED} b.x = 5 }` }, ["K", "read"]],
  ["an object in a field of a class of the module", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
class B { o: { x: number } = K; q: any = 1 }
export function other(): number { ${REFUSED} return new B().o.x }
export function go(b: { x: number }): void { ${REFUSED} b.x = 5 }` }, ["K", "read"]],
  ["the keys of an object returned", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
export const w = (o: any): void => { o.x = 2 }
export function set(): string[] { ${REFUSED} return Object.keys(K) }` }, ["K", "read"]],
  ["an object of its own returned", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
export const w = (o: any): void => { o.x = 2 }
export function set(): object { ${REFUSED} return K.x > 0 ? { ok: true, l: [K.x, , 2] } : new Error("a" + K.x) }` }, ["K", "read"]],
  ["a copy of an object of primitives returned", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
export const w = (o: any): void => { o.x = 2 }
const K2 = { ...K, y: 1 }
export function set(): object { ${REFUSED} return { ...K2, z: 2 } }` }, ["K", "read"]],
  ["a function read out of its table", { "a.ts": `const f = (n: number): number => n
export const T = [f]
export const read = (): number => T.length
export const w = (o: any): void => { o.x = 2 }
export const go = (g: (n: number) => number = T[0]!): number => { ${REFUSED} return g(1) }` }, ["T", "read"]],
  ["a class that names itself by `this` for a member", { "a.ts": `export class C { readonly a: number = 1; static one(): number { return 1 } static go(f: (o: number) => void): void { ${REFUSED} f(this.one()) } }
export const read = (): number => { const c = new C(); return c.a }
export const w = (o: any): void => { o.x = 2 }
export const go = (f: (o: unknown) => void): void => { ${REFUSED} C.go(f) }` }, ["read"]],
  ["a method of an instance", { "a.ts": `${CLASS}export const go = (c: C): number => { ${REFUSED} return c.m() + new C().m() }` }, ["C.m", "read"]],
  ["a static method", { "a.ts": `${CLASS}export const go = (): number => { ${REFUSED} return C.one() + K.one() }
const K = C` }, ["C.m", "read"]],
  ["instanceof", { "a.ts": `${CLASS}export const go = (f: () => unknown): boolean => { ${REFUSED} return f() instanceof C }` }, ["C.m", "read"]],
  ["a class that extends it", { "a.ts": `${CLASS}export class D extends C { set(): number { ${REFUSED} return this.a } }` }, ["C.m", "read"]],
  ["__proto__ stored, or data", { "a.ts": `${CLASS}export const go = (f: (o: unknown) => void): void => { ${REFUSED} f(new C()); const d: any = {}; d["__proto__"] = null; f("__proto__") }` }, ["C.m", "read"]],
  ["a container of the library beside a handed state", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
export const w = (o: any): void => { o.x = 2 }
export const go = (): number => { ${REFUSED} const m = new Map([[1, 0]]); const kept = [K]; return m.size + kept.length }`, "b.ts": `export {}
declare global { interface Map<K, V> { readonly mine?: K | V } }` }, ["K", "read"]],
  ["Cart", { "a.ts": `export const A = [1, 2]
export const readA = (): number => A.length
export class Cart { private n = 0; add(n: number): void { this.n = this.n + n } }
export function fill(c: Cart): number { ${REFUSED} c.add(A.length); return 1 }` }, ["A", "readA"]],
  ["Cart, object", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
export class Cart { private n = 0; add(n: number): void { this.n = this.n + n } }
export function fill(c: Cart): object { ${REFUSED} c.add(1); return K }` }, ["K", "read"]],
  ["typeof window", { "a.ts": `export const isBrowser = typeof window === "undefined"`, "b.ts": `export const A = [1, 2]
export const readA = (): number => A.length
` }, ["A", "readA"]],
  ["any store elsewhere", { "a.ts": `export function g(acc: any, x: string): void { acc[x] = 1 }`, "b.ts": `export const A = [1, 2]
export const readA = (): number => A.length
` }, ["A", "readA"]],
  ["field next", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
export interface N { value: number; next: N | null }
export function last(n: N): object { ${REFUSED} let c = n; while (c.next !== null) c = c.next; return K }` }, ["K", "read"]],
  ["regex test elsewhere", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
const R = new RegExp("a" + "b")
export function go(s: string): object { ${REFUSED} return R.test(s) ? K : {} }` }, ["K", "read"]],
  ["map write", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
const cache = new Map<string, number>()
export function go(s: string): object { ${REFUSED} cache.set(s, 1); return K }` }, ["K", "read"]],
  ["rebinding", { "a.ts": `export const A = [1, 2]
export const readA = (): number => A.length
let cur: number[] = [1]
export function set(n: number[]): number[] { ${REFUSED} cur = n; return A }
` }, ["A", "readA"]],
  ["list read by refused code", { "a.ts": `const L = ["a", "b"]
export const has = (s: string): boolean => L.includes(s)
export function go(p: { t: string; v: string }): number { ${REFUSED} if (L.includes(p.t)) p.v = "z"; let n = 0; for (const x of L) n += x.length; return [...L].length + L.map((x) => x + "a").length + L.slice(1).length + n }` }, ["L", "has"]],
  ["frozen", { "a.ts": `export const Z = Object.freeze({ s: "a" })
export const readZ = (): string => Z.s
export function go(a: any): object { a[1] = 2; const o: any = {}; o[a.k] = 1; a.b = 1; return Z }` }, ["Z", "readZ"]],
  ["frozen, nested, eval", { "a.ts": `export const Z = Object.freeze({ s: "a" })
export const readZ = (): string => Z.s
export function go(s: string): void { eval(s) }` }, ["Z", "readZ"]],
  ["new Function, module names", { "a.ts": `const L = ["a", "b"]
export const has = (s: string): boolean => L.includes(s)
const D = /^a+$/
export const m = (s: string): boolean => D.test(s)
export function go(s: string): void { new Function(s)() }` }, ["L", "has", "D", "m"]],
  ["any read elsewhere, module names", { "a.ts": `export const values = (o: any): any[] => Object.keys(o).map((k) => o[k])`, "b.ts": `const L = ["a", "b"]
export const has = (s: string): boolean => L.includes(s)
const D = /^a+$/
export const m = (s: string): boolean => D.test(s)
` }, ["L", "has", "D", "m"]],
  ["tuples taken apart", { "a.ts": `const LO: [string, number][] = [["a", 1]]
export const readL = (): number => LO.length
export function go(o: any, f: (n: number) => void): void { let t = 0; for (const [k, n] of LO) { t += n; o[k].x = n; f(t) } }` }, ["LO", "readL"]],
  ["tuples with a hole", { "a.ts": `const LO: [string, number][] = [["a", 1]]
export const readL = (): number => LO.length
export function go(o: any): void { for (const [, n] of LO) o.x = n }` }, ["LO", "readL"]],
  ["record taken apart", { "a.ts": `export const K = { x: 1 }
export const read = (): number => K.x
export function go(o: any): void { const { x } = K; o.y = x }` }, ["K", "read"]],
  ["a Array is written, beside an object", { "a.ts": `${STATE}export function go(xs: number[]): void { ${REFUSED} xs.push(sum(K)) }` }, ["K", "read"]],
  ["a WeakMap is written, beside an object", { "a.ts": `${STATE}export function go(xs: WeakMap<object, number>): void { ${REFUSED} xs.set({}, sum(K)) }` }, ["K", "read"]],
  ["a Date is written, beside an object", { "a.ts": `${STATE}export function go(xs: Date): void { ${REFUSED} xs.setTime(sum(K)) }` }, ["K", "read"]],
  ["a method named fill of the program", { "a.ts": `${STATE}export class Cur { private n = 0; fill(m: number): number { return this.n + m } }
export function go(c: Cur): void { ${REFUSED} c.fill(sum(K)) }` }, ["K", "read"]],
  ["a field named sort", { "a.ts": `${STATE}export const A = [1, 2]
export const readA = (): number => A.length
const len = (xs: readonly number[]): number => xs.length
export function go(o: { readonly sort: number }): void { ${REFUSED} void (len(A) + o.sort) }` }, ["A", "readA"]],
  ["Object named, not given on", { "a.ts": `${STATE}export function go(u: unknown): void { ${REFUSED} class D extends Object {} void [typeof Object, u instanceof Object, Object(u), Object.keys({}), D, sum(K)] }` }, ["K", "read"]],
  ["a name rebound beside a sealed object", { "a.ts": `let cur = 1
export const S = Object.seal({ n: 1 })
export const readS = (): number => S.n
export function go(): number { ${REFUSED} cur = 2; return S.n }` }, ["S", "readS"]],
  ["a class given on, where the program writes no member of it", { "a.ts": `${CLASS.replace("o.m = () => 2", "o.x = 2")}export const go = (f: (o: unknown) => void): void => { ${REFUSED} f(C) }` }, ["C.m", "read"]],
  ["a subclass given on", { "a.ts": `${CLASS}export const go = (f: (o: unknown) => void): void => { ${REFUSED} class D extends C {} f(new D()) }` }, ["C.m", "read"]],
  ["a sealed object whose field is given on, where code asks for a prototype", { "a.ts": `${WRITER}export const S = Object.seal({ n: 1 })
export const readS = (): number => S.n
export const p = (o: object): any => Object.getPrototypeOf(o)
export function go(f: (n: number) => void): void { ${REFUSED} f(S.n) }` }, ["S", "readS"]],
  ["a copy given on", { "a.ts": `${STATE}${WRITER}export function go(f: (o: object) => void): void { ${REFUSED} f({ ...K }) }` }, ["K", "read"]],
  ["a tuple spread", { "a.ts": `${WRITER}export const T: readonly [string, number] = ["a", 1]
export const readT = (): number => T[1]
export function go(f: (o: unknown) => void): void { ${REFUSED} f([...T]) }` }, ["T", "readT"]],
  ["a nested pattern", { "a.ts": `${WRITER}export const N = { p: { x: 1 } }
export const readN = (): number => N.p.x
export function go(f: (n: number) => void): void { ${REFUSED} const { p: { x } } = N; f(x) }` }, ["N", "readN"]],
  ["stores into what the code makes", { "a.ts": `${STATE}${WRITER}const nums: number[] = []
let total = 0
export function go(): void { ${REFUSED} const o: { f?: object } = {}; o.f = K; const xs: object[] = []; xs.push({ a: K }); let y: number; for (y of [1]) {} total = sum(K); nums.push(sum(K)) }` }, ["K", "read"]],
  ["a construction that calls its own method", { "a.ts": `${STATE}${WRITER}export class C { readonly v!: number; readonly n: number = this.m(sum(K)); m(n: number): number { return n } }` }, ["K", "read"]],
  ["the keys of a table", { "a.ts": `${WRITER}const L = Object.keys({ a: 1 })
export const has = (s: string): boolean => L.includes(s)
export function go(o: any): number { o.x = 1; return L.length }` }, ["L", "has"]],
  ["a frozen list of objects", { "a.ts": `const Z = Object.freeze([{ a: 1 }])
export const readZ = (): number => Z.length
const len = (xs: readonly object[]): number => xs.length
export function go(xs: number[]): void { ${REFUSED} xs.push(len(Z)) }` }, ["Z", "readZ"]],
  // The module of the two never loads (T-P6-847), so `K` stands in another one.
  ["two constants that name each other", { "k.ts": STATE.replace("const sum", "export const sum"), "a.ts": `import { Q } from "./b.ts"
import { K, sum } from "./k.ts"
export const P: { readonly n: number; readonly o?: object } = { n: 1, o: Q }
export const readP = (): number => P.n
export function go(xs: number[]): void { ${REFUSED} xs.push(sum(K), P.n) }`, "b.ts": `import { P } from "./a.ts"
export const Q: { readonly o: object } = { o: P }` }, ["K", "read"]],
  ["an object returned in a namespace of the module", { "a.ts": `${STATE}${WRITER}namespace N { export function set(): { x: number } { ${REFUSED} return K } }
export function go(): number { ${REFUSED} return N.set().x }` }, ["K", "read"]],
  ["functions that are known", { "a.ts": `${STATE}${WRITER}import { pure } from "p"
interface E { readonly z?: number }
class E { static one(n: number): number { return n } }
class B0 { readonly a: number = 1 }
export class B extends B0 { readonly q: any = sum(K); constructor() { super() } }
export function go(): void { ${REFUSED} (() => 1)(); new (class {})(); Math.max(1); pure(1); void import("./b.ts"); E.one(sum(K)); new B() }`, "b.ts": `export const z = 1`, "../node_modules/p/index.d.ts": `export declare function pure(n: number): number` }, ["K", "read"]],
  ["values that are tested only", { "a.ts": `${STATE}${WRITER}export function go(f: (() => void) | undefined): void { ${REFUSED} void f; typeof f; !f; f; if (f) {} void (f === undefined); sum(K) }` }, ["K", "read"]],
  ["a key stored into by a pattern", { "a.ts": `export function go(o: any, k: string): void { [o[k]] = [1] }`, "b.ts": `export const A = [1, 2]
export const readA = (): number => A.length` }, ["A", "readA"]],
  ["a module that exports by a list", { "a.ts": `const L = ["a", "b"]
const has = (s: string): boolean => L.includes(s)
function go(s: string): void { new Function(s)() }
export { has, go }` }, ["L", "has"]],
  ["`this` in a field and in a class expression", { "a.ts": `${STATE}export class H { n = 1; readonly q = (): void => { this.n = sum(K) } }
export const G = class { n = 1; set(): void { this.n = sum(K) } }` }, ["K", "read"]],
  ["locals of statements", { "a.ts": `${STATE}${WRITER}{ let y: { x: number }; y = K; void y }
for (let y = K; y.x > 5; y = K) {}
for (let y of [K]) { y = K; void y }
switch (1 as number) { case 1: let y: { x: number }; y = K; void y }` }, ["K", "read"]],
  ["a method called on an instance", { "a.ts": `const K = { x: 1 }
export const read = (): number => K.x
class Box { x = 0; set(): void { this.x = 2 } }
export const run = (): number => { ${REFUSED} const b = new Box(); b.set(); return K.x }` }, ["K", "read"]],
  ["an arrow function of a field, handed on", { "a.ts": `const K = { x: 1 }
export const read = (): number => K.x
class Box { x = 0; set = (): void => { this.x = 2 } }
export const run = (): number => { ${REFUSED} const b = new Box(); [1].forEach(b.set); return K.x }` }, ["K", "read"]],
  ["an instance of a class with a base of the program", { "a.ts": `const K = { x: 1 }
export const read = (): number => K.x
class A { y = 0 }
class D extends A { x = 2; inc(): void { this.x = 3 } }
export const run = (): number => { ${REFUSED} new D().inc(); return K.x }` }, ["K", "read"]],
  ["an instance of a class with a base of the library", { "a.ts": `const K = { x: 1 }
export const read = (): number => K.x
class E extends Error { x = 2; inc(): void { this.x = 3 } }
export const run = (): number => { ${REFUSED} new E().inc(); return K.x }` }, ["K", "read"]],
  ["an object given by a function no client can get", { "a.ts": `const K = { x: 1 }
export const read = (): number => K.x
const get = (): { x: number } => { ${REFUSED} return K }
export const total = (): number => get().x
export const poke = (o: { x: number }): void => { ${REFUSED} o.x = 2 }` }, ["K", "read"]],
  ["an object a set is asked for", { "a.ts": `const K = { x: 1 }
export const read = (): number => K.x
export const look = (xs: Set<{ x: number }>): boolean => { ${REFUSED} return xs.has(K) }
export const poke = (o: { x: number }): void => { ${REFUSED} o.x = 2 }` }, ["K", "read"]],
  ["the test of a class of the program", { "a.ts": `const K = { x: 1 }
export const read = (): number => K.x
class C { y = 1 }
export const look = (): boolean => { ${REFUSED} return (K as object) instanceof C }
export const poke = (o: { x: number }): void => { ${REFUSED} o.x = 2 }` }, ["K", "read"]],
  ["a static field beside a base that returns its argument", { "a.ts": `${STATE}class A { constructor(o: object) { ${REFUSED} return o } }
class D extends A { static n = 1; static inc(): void { this.n = 2 } }
export function set(): number { ${REFUSED} D.inc(); return sum(K) }` }, ["K", "read"]],
  ["a declared field beside a base that returns its argument", { "a.ts": `${STATE}class A { constructor(o: object) { ${REFUSED} return o } }
class D extends A { declare x: number }
export function set(): number { ${REFUSED} return new D(K).x }` }, ["K", "read"]],
  ["a callback with no chosen this, beside a class that writes itself", { "a.ts": `${STATE}export class Box { x = 0; set(): void { this.x = 2 } }
export function run(f: (o: object) => void): void { ${REFUSED} [1].forEach(() => f(K)) }` }, ["K", "read"]],
  ["a container the code makes, beside a class with a member of the name", { "a.ts": `${STATE}${WRITER}export class Bag { has(o: object): boolean { return o === undefined } includes(o: object): boolean { return o === undefined } }
export function look(): boolean { ${REFUSED} const xs = new Set<object>(); return xs.has(K) || [{ x: 2 }].includes(K) }` }, ["K", "read"]],
  ["a number of the program with the name of a writer", { "a.ts": `const K = [1]
export const read = (): number => K.length
interface P { readonly push: number }
export function look(p: P): number { ${REFUSED} return p.push + K.length }` }, ["K", "read"]],
  ["the write of a typed array", { "a.ts": `${STATE}export function go(b: Uint8Array): number { ${REFUSED} b.fill(1); return sum(K) }` }, ["K", "read"]],
]

describe("module state a write can change is refused, with its readers (T-P6-321)", () => {
  it.each(DOUBTED)("%s", async (_, files, [state, ...readers]) => {
    const e = await project(files)
    expect(outcome(e, state!)).toMatch(/^refused /)
    expect(readers.map((name) => outcome(e, name))).toEqual(readers.map(() => expect.stringMatching(/^refused /)))
  })
})

/** Nothing writes these either, and they are refused all the same. */
const LOST: typeof KEPT = [
  // The base can give `this` any object that the package ever got (`constructor() { return kept }`), and nobody asks whether it got `K` (T-P6-467).
  ["an instance of a class with a base of a package", { "a.ts": `import { Base } from "p"
${STATE}class D extends Base { x = 1; inc(): void { this.x = 2 } }
export function set(): number { ${REFUSED} const d = new D({}); d.inc(); return sum(K) }`, "../node_modules/p/index.d.ts": `export declare class Base { constructor(o: object) }` }, ["K", "read"]],
]

describe("module state no write changes, and that is refused, with its readers (T-P6-467)", () => {
  it.each(LOST)("%s", async (_, files, [state, ...readers]) => {
    const e = await project(files)
    expect(outcome(e, state!)).toBe("refused TSL-E244")
    expect(readers.map((name) => outcome(e, name))).toEqual(readers.map(() => "refused TSL-E217"))
  })
})

describe("module state no write can change is kept, with its readers (T-P6-321)", () => {
  it.each(KEPT)("%s", async (_, files, names) => {
    const e = await project(files)
    expect(names.map((name) => [name, outcome(e, name)])).toEqual(names.map((name) => [name, "extracted"]))
    // The other code is still refused: nothing here rests on its being modelled.
    expect(e.outcomes.some((o) => o.status === "refused")).toBe(true)
  })
})

describe("one module is extracted: what the others hold is not known (T-P6-321)", () => {
  const OTHER = { "b.ts": "export const z = 1" }
  it("a function that is not shown can write anything", async () => {
    const e = await project({ "a.ts": `${STATE}export function go(f: (o: { x: number }) => void): void { ${REFUSED} f(K) }`, ...OTHER }, "src/a.ts")
    expect(["K", "read"].map((name) => outcome(e, name))).toEqual(["refused TSL-E244", "refused TSL-E217"])
  })
  it("and can ask an instance for its class", async () => {
    const e = await project({ "a.ts": `${CLASS}export const go = (f: (o: unknown) => void): void => { ${REFUSED} f(new C()) }`, ...OTHER }, "src/a.ts")
    expect(["C.m", "read"].map((name) => outcome(e, name))).toEqual(["refused TSL-E244", "refused TSL-E217"])
  })
})

describe("the message (T-P6-321)", () => {
  const messages = async (files: Readonly<Record<string, string>>) => (await project(files)).program.diagnostics.filter((d) => d.code === "TSL-E244").map((d) => d.message)

  it("names the place that builds code, when that is why another module is doubted", async () => {
    expect(await messages({ "a.ts": "export const A = [1, 2]", "b.ts": "export function go(s: string): void {\n  new Function(s)()\n}" })).toEqual([
      "Module state that code the model does not run can change: A holds module state that the function go, which is not extracted (src/b.ts:1:1) can write, and the model does not run that code: it may build code at run time (src/b.ts:2:7), which can write any object of the program",
    ])
  })

  it("names the function that builds code alone, when it reaches the state", async () => {
    expect(await messages({ "a.ts": "export const A = [1, 2]\nexport function go(s: string): number { new Function(s)(); return A.length }" })).toEqual([
      "Module state that code the model does not run can change: A holds module state that the function go, which is not extracted (src/a.ts:2:1) can write, and the model does not run that code: it may build code at run time (src/a.ts:2:45), which can write any object of the program",
    ])
  })

  it("names the writer alone, when it reaches the state", async () => {
    expect(await messages({ "a.ts": `export const A = [1, 2]\nexport function go(): void { ${REFUSED} A.push(3) }` })).toEqual(["Module state that code the model does not run can change: A holds module state that the function go, which is not extracted (src/a.ts:2:1) can write, and the model does not run that code"])
  })
})
