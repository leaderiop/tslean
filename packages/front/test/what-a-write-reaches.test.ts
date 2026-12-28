import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterAll, describe, expect, it } from "vitest"
import { catalogueRows } from "@ts-lean/tsir/builtins"
import { extractTypeValid } from "../src/extract.ts"
import { READ_BY_THE_LANGUAGE, READ_UNDECLARED } from "../src/lower/module-init.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-468: `d[k].n = 0` can reach any object, and changes the member `n` of it. A class keeps its members where the model reads no `n` of
 * it. Node runs each program: a refused row is one that changes `read`, an accepted one is one that does not. */

const CLASS = "class C { readonly v: number; constructor(v: number) { this.v = v } static make(): number { return 1 } get(): number { return 1 } own(): number { return this.get() } }"
const withMember = (member: string): string => CLASS.replace("static make()", `${member} static make()`)
const EXTENDS = CLASS.replace("class C", "class C extends B").replace("{ this.v", "{ super(); this.v")

interface Row {
  /** What the code that is not extracted does with `h`, an instance of `C`; `c` is "constructor", `k` "__proto__" and `m` "make", none of
   * them known to the source. */
  readonly writes: string
  /** What `read` gives. */
  readonly reads: string
  readonly cls?: string
  readonly more?: string
}

const program = ({ writes, reads, cls = CLASS, more = "" }: Row): string => `const c: string = ["constr", "uctor"].join("")
const k: string = ["__", "proto", "__"].join("")
const m: string = ["ma", "ke"].join("")
${cls}
${more}
export const go = (f: (x: object) => void): void => { const q: any = 1; void q; f(new C(1)) }
export const evil = (h: object): void => { const q: any = 1; void q; void k; void c; void m; ${writes} }
export const read = (): number => ${reads}
`

const OPTIONAL = "{ readonly v: number; readonly n?: number }"
const REFUSED: Readonly<Record<string, Row>> = {
  "the member itself": { writes: "(h as any)[c].make = () => 5", reads: "C.make()" },
  "the member, spelled with an escape": { writes: "(h as any)[c].m\\u0061ke = () => 5", reads: "C.make()" },
  "the member as a text": { writes: '(h as any)[c]["ma\\x6be"] = () => 5', reads: "C.make()" },
  "the member in a template": { writes: "(h as any)[c][`make`] = () => 5", reads: "C.make()" },
  "the member, deleted": { writes: "delete ((h as any)[c] as { make?: unknown }).make", reads: "C.make()" },
  "a member of an object that is no class": { writes: "(T as any).v = 5", reads: "T.v", more: "const T = { v: 1 }" },
  "a member of an object that is handed on": { writes: "(h as any).v = 5", reads: "T.v", more: "const T: { readonly v: number } = { v: 1 }\nexport const hand = (f: (x: object) => void): void => { const q: any = 1; void q; f(T) }" },
  "a member that the base declares, read by the base": { writes: "Object.getPrototypeOf((h as any)[c]).base = () => 5", reads: "B.base()", cls: `class B { static base(): number { return 1 } }\n${EXTENDS}` },
  "a name that nobody knows": { writes: "(h as any)[c][m] = () => 5", reads: "C.make()" },
  "one of two names": { writes: '(h as any)[c][m === "make" ? "make" : "n"] = () => 5', reads: "C.make()" },
  "a list pattern": { writes: "[(h as any)[c].make] = [() => 5]", reads: "C.make()" },
  "an object pattern": { writes: "({ a: (h as any)[c].make } = { a: () => 5 })", reads: "C.make()" },
  "a loop": { writes: "for ((h as any)[c].make of [() => 5]) void 0", reads: "C.make()" },
  "an inherited member, on the class": { writes: "(h as any)[c].base = () => 5", reads: "C.base()", cls: `class B { static base(): number { return 1 } }\n${EXTENDS}` },
  "a setter of the base that writes another": { writes: "(h as any)[k].n = () => 5", reads: "new C(1).own()", cls: `class B { set n(x: any) { (this as any).get = x } }\n${EXTENDS}` },
  "a setter of the class that writes another": { writes: "(h as any)[c].n = () => 5", reads: "C.make()", cls: withMember("static set n(x: any) { (this as any).make = x }") },
  "every inherited name": { writes: "(h as any)[c].__proto__ = { base: () => 5 }", reads: "C.base()", cls: `class B { static base(): number { return 1 } }\n${EXTENDS}` },
  "a name that the language reads": { writes: "(h as any)[k].toJSON = () => 5", reads: "JSON.stringify(new C(1)).length" },
  "a member of every object, hidden": { writes: "(h as any)[k].hasOwnProperty = () => true", reads: 'new C(1).hasOwnProperty("zz") ? 2 : 1' },
  "another member of every object, hidden": { writes: "(h as any)[k].propertyIsEnumerable = () => false", reads: 'new C(1).propertyIsEnumerable("v") ? 2 : 1' },
  "a number, for a name that is one": { writes: "(h as any)[c][0] = () => 5", reads: 'C["0"]()', cls: withMember('static "0"(): number { return 1 }') },
  "a number, for NaN": { writes: "(h as any)[c][0 / 0] = () => 5", reads: "C.NaN()", cls: withMember("static NaN(): number { return 1 }") },
  "a boolean, for a name that is one": { writes: "(h as any)[c][!0 as any] = () => 5", reads: "C.true()", cls: withMember("static true(): number { return 1 }") },
  "a name that an interface adds": { writes: "(h as any)[k].n = 5", reads: "new C(1).n ?? 0", cls: `interface C { readonly n?: number }\n${CLASS}` },
  "a name that the type of a constant leaves out": { writes: "(h as any)[k].n = 5", reads: `{ const p: ${OPTIONAL} = new C(1); return p.n ?? 0 }` },
  "a name that the type of a parameter leaves out": { writes: "(h as any)[k].n = 5", reads: "opt(new C(1))", more: `const opt = (p: ${OPTIONAL}): number => p.n ?? 0` },
  "a name that a type leaves out, tested": { writes: "(h as any)[k].n = 5", reads: `{ const p: ${OPTIONAL} = new C(1); return p.n === undefined ? 1 : 0 }` },
  "a name that a type leaves out, by a pattern": { writes: "(h as any)[k].n = 5", reads: `{ const { n = 0 }: ${OPTIONAL} = new C(1); return n }` },
  "a name that Partial leaves out": { writes: "(h as any)[k].n = 5", reads: "{ const p: Partial<P> = new C(1); return p.n ?? 0 }", more: "type P = { readonly v: number; readonly n: number }" },
  "a name that the type of a result leaves out": { writes: "(h as any)[k].n = 5", reads: "use(() => new C(1))", more: `const use = (f: () => ${OPTIONAL}): number => f().n ?? 0` },
}
const KEPT: Readonly<Record<string, Row>> = {
  "another name": { writes: "(h as any)[c].n = 5", reads: "C.make()" },
  "another name of the prototype": { writes: "(h as any)[k].n = 5", reads: "new C(1).v" },
  "another name, of the base": { writes: "(h as any)[c].n = 5", reads: "C.base()", cls: `class B { static base(): number { return 1 } }\n${EXTENDS}` },
  "another name, of a class with a lone semicolon": { writes: "(h as any)[c].n = 5", reads: "C.make()", cls: withMember(";") },
  "another name as a text": { writes: '(h as any)[c]["n"] = 5', reads: "C.make()" },
  "a number": { writes: "(h as any)[c][0] = 5", reads: "C.make()" },
  "another name, of an instance that is written out": { writes: "(h as any)[k].n = 5", reads: "JSON.stringify(new C(1)).length" },
  "an entry of a record under a key": { writes: "void h", reads: "C.make()", more: "export const clear = (d: Record<string, { n: number }>, key: string): void => { d[key]!.n = 0 }" },
  "an entry under a key of the record": { writes: "void h", reads: "C.make()", more: "export const clear = (d: Record<string, { n: number }>): void => { for (const key of Object.keys(d)) d[key]!.n = 0 }" },
  "an entry of a list by the index of a loop": { writes: "void h", reads: "C.make()", more: "export const clear = (d: { n: number }[]): void => { d.forEach((_, i) => { d[i]!.n = 0 }) }" },
  "added to, counted up and deleted": { writes: "void h", reads: "C.make()", more: "export const clear = (d: Record<string, { n: number }>, key: string): void => { d[key]!.n += 1; d[key]!.n++; delete (d[key] as any).n }" },
}

const scratch: string[] = []
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})

const run = async (row: Row): Promise<{ readonly changed: boolean; readonly status: string | undefined }> => {
  const dir = mkdtempSync(join(tmpdir(), "tsl-write-reach-"))
  scratch.push(dir)
  const file = join(dir, "src", "a.ts")
  mkdirSync(join(dir, "src"))
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "ESNext", lib: ["ESNext"], strict: true, module: "ESNext", moduleResolution: "bundler", noEmit: true, types: [] }, files: ["src/a.ts"] }))
  writeFileSync(file, program(row))
  const { read, go, evil, hand } = (await import(pathToFileURL(file).href)) as { read: () => number; go: (f: unknown) => void; evil: unknown; hand?: (f: unknown) => void }
  const before = read()
  go(evil)
  hand?.(evil)
  let changed: boolean
  try {
    changed = read() !== before
  } catch {
    changed = true
  }
  const { outcomes } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
  return { changed, status: outcomes.find((o) => o.decl.endsWith("#read"))?.status }
}

describe("a write of a member called by its name changes the classes that are read under that name", () => {
  it.each(Object.entries(REFUSED))("refused: %s", async (_, row) => {
    expect(await run(row)).toEqual({ changed: true, status: "refused" })
  })
  it("a class with a base of a library has the members of that base", async () => {
    const { outcomes } = await extractTypeValid("packages/front/test/fixtures/what-a-write-reaches/tsconfig.json", { repoRoot: join(import.meta.dirname, "../../..") })
    const statusOf = (name: string): string | undefined => outcomes.find((o) => o.decl.endsWith(`#${name}`))?.status
    expect(["byPort", "byClass"].map(statusOf)).toEqual(["refused", "extracted"])
  })
  // The translator refuses each such claim (TSL-E512, TSL-E500: `packages/translate/test/field-added-by-predicate.test.ts`). When it admits
  // one, this read is false, and the name must count as read of the class (EL-COMP-005 §2.1).
  it("a name that a cast claims, and that is not optional, is left to the translator", async () => {
    const row: Row = { writes: "(h as any)[k].n = 5", reads: "(new C(1) as C & { readonly n: number }).n ?? 0" }
    expect(await run(row)).toEqual({ changed: true, status: "extracted" })
  })
  it.each(Object.entries(KEPT))("kept: %s", async (_, row) => {
    expect(await run(row)).toEqual({ changed: false, status: "extracted" })
  })
})

/** What reads a member of `o`, an instance of a class, or of the class `C`, with no such name in the source: the language and the library. */
const READS = [
  "JSON.stringify(o)", "`${o}`", "+o", "o + ''", "o < o", "o == 1", "[o].toLocaleString()", "[o].join()", "[o, o].sort()", "Promise.all([o])", "Promise.resolve(o)", "(async () => await o)()",
  "({ ...o })", "Object.keys(o)", "Object.entries(o)", "Object.assign({}, o)", "Object.fromEntries([[1, o]])", "[].concat(o)", "Array.from(o)", "[o].flat()", "structuredClone(o)", "o instanceof C",
  "Object.defineProperty({}, 'x', o)", "Object.create({}, { x: o })", "Object.getOwnPropertyDescriptor(o, 'v')", "Object.freeze(o)",
  "new Set([1]).union(o)", "new Set([1]).isSupersetOf(o)", "new Error('x', o)", "Error.prototype.toString.call(o)", "new Date(o)", "Date.prototype.toJSON.call(o)", "new RegExp(o)", "String.raw(o)",
  "RegExp.prototype.toString.call(o)", "Object.getOwnPropertyDescriptor(RegExp.prototype, 'flags').get.call(o)", "RegExp.prototype.test.call(o, 'a')", "'a'.replace({ [Symbol.replace]: RegExp.prototype[Symbol.replace], flags: '', exec: once(o) }, 'b')",
  "[...{ [Symbol.iterator]: () => o }]", "[...{ [Symbol.iterator]: () => ({ next: once(o) }) }]", "(() => { for (const x of { [Symbol.iterator]: () => Object.assign(o, { next: () => ({ done: false }) }) }) break })()",
  "(() => { const g = (function* () { yield* { [Symbol.iterator]: () => Object.assign(o, { next: () => ({ done: false }) }) } })(); g.next(); g.throw(1) })()",
  "`${C}`", "JSON.stringify(C)", "class extends C {}", "Reflect.construct(Object, [], C)", "C.bind(null)", "Function.prototype.toString.call(C)", "Array.of.call(C)",
]
/** The members of every object and of every function, called by their name. */
const CALLED = Object.getOwnPropertyNames(Object.prototype).filter((name) => name !== "constructor")

/** The names that Node looks for on what an instance and its class inherit, while it runs each expression. */
const lookedUp = async (expressions: readonly string[]): Promise<ReadonlySet<string>> => {
  const names = new Set<string>()
  const noting = (inherited: object): object => new Proxy(inherited, {
    get: (target, key, receiver) => (note(key), Reflect.get(target, key, receiver)),
    has: (target, key) => (note(key), Reflect.has(target, key)),
  })
  const note = (key: string | symbol): void => void (typeof key === "string" && names.add(key))
  const once = (first: unknown) => { let left = 1; return () => (left-- > 0 ? first : { done: true }) }
  for (const expression of expressions) {
    class C {}
    Object.setPrototypeOf(C.prototype, noting(Object.prototype))
    Object.setPrototypeOf(C, noting(Function.prototype))
    try {
      await new Function("o", "C", "once", `return (${expression})`)(new C(), C, once)
    } catch {
      // Node threw after it looked.
    }
  }
  return names
}

describe("the names that are read of a class or an instance that declares none of them", () => {
  it("every member of an instance that the catalogue has a row of, and every member of every object and function in Node", () => {
    const names = [...catalogueRows().filter(({ ref }) => ref.placement === "instance").map(({ ref }) => ref.member), ...Object.getOwnPropertyNames(Object.prototype), ...Object.getOwnPropertyNames(Function.prototype)]
    expect([...new Set(names)].filter((name) => !READ_UNDECLARED.has(name))).toEqual([])
  })
  it("every name that Node looks for although the source names none, and no other is listed by hand", async () => {
    const names = await lookedUp([...READS, ...CALLED.map((name) => `o.${name}`)])
    // An element: no class whose names are known has one.
    expect([...names].filter((name) => !READ_UNDECLARED.has(name) && !/^\d+$/.test(name))).toEqual([])
    expect([...READ_BY_THE_LANGUAGE].filter((name) => !names.has(name))).toEqual([])
  })
})

/** `XS` before the call, and what the call may do to it. Other code of the program writes any object that it is given. */
const called = (call: string): string => `const one = (): number => 1
const str = (s: string): string => s
const AT = "at"
const LAST = AT
const PUSH = "push"
const MAP = "map"
const XS: ((n: number) => number)[] = [one]
const b = ${call}
export const read = (): number => XS.length
export const w = (o: object): void => { const q: any = 1; void q; Object.assign(o, { q: 1 }) }
`
const statusOfRead = async (text: string, client = "0"): Promise<{ readonly node: number; readonly status: string | undefined }> => {
  const dir = mkdtempSync(join(tmpdir(), "tsl-called-by-key-"))
  scratch.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "ESNext", lib: ["ESNext"], strict: true, module: "ESNext", moduleResolution: "bundler", noEmit: true, types: [] }, files: ["a.ts"] }))
  writeFileSync(join(dir, "a.ts"), text)
  writeFileSync(join(dir, "client.ts"), `import { read, run, t, w } from "./a.ts"\n${client}\nexport { read }\n`)
  const { read } = (await import(pathToFileURL(join(dir, client === "0" ? "a.ts" : "client.ts")).href)) as { read: () => number }
  const { outcomes } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
  return { node: read(), status: outcomes.find((o) => o.decl.endsWith("#read"))?.status }
}

describe("a member that is called by a key is the built-in that the key names, where the source says which", () => {
  it.each([["a constant", "XS[AT](0)"], ["a constant of a constant", "XS[LAST](0)"], ["one of two that do the same", 'XS[one() === 1 ? AT : "indexOf"](0 as never)']])("kept: %s", async (_, call) => {
    expect(await statusOfRead(called(call))).toEqual({ node: 1, status: "extracted" })
  })
  it.each([
    ["a writer", "XS[PUSH](one)", 2],
    ["a writer on one side", 'XS[one() === 1 ? PUSH : "at"](one as never)', 2],
    ["a writer on the other side", 'XS[one() !== 1 ? "at" : PUSH](one as never)', 2],
    ["a name that a cast claims", 'XS[str("push") as "at"](one as never)', 2],
    ["one that runs a function on another object", "[1][MAP](function (this: any) { this.push(one) }, XS)", 2],
  ])("refused: %s", async (_, call, node) => {
    expect(await statusOfRead(called(call))).toEqual({ node, status: "refused" })
  })
  // Only a client says which function it is, so nothing but the key decides.
  it.each([
    ["an element or a name", "(fs: any): void => { fs[one() === 1 ? 0 : AT](XS) }", "run([w])"],
    ["a name or an element", "(fs: any): void => { fs[one() !== 1 ? AT : 0](XS) }", "run([w])"],
    ["an element or a name, of a list whose type is known", '(fs: ((o: any) => void)[]): void => { (fs[one() === 1 ? 0 : AT] as (o: any) => void)(XS) }', "run([w])"],
    ["a name or an element, of a list whose type is known", '(fs: ((o: any) => void)[]): void => { (fs[one() !== 1 ? AT : 0] as (o: any) => void)(XS) }', "run([w])"],
  ])("refused: %s", async (_, run, client) => {
    const text = `${called("0").replace("{ q: 1 }", "{ 1: one }")}export function t(this: object): void { const q: any = 1; void q; Object.assign(this, { 1: one }) }\nexport const run = ${run}\n`
    expect(await statusOfRead(text, client)).toEqual({ node: 2, status: "refused" })
  })
  // `K.m` writes its `this` alone, so `XS` is lost only where the call gives it one.
  it.each([
    ["one that gives no `this`", "FIND", 1, "extracted"],
    ["two that differ, the one with a `this` first", "one() === 1 ? MAP : FIND", 2, "refused"],
    ["two that differ, the one with a `this` last", "one() !== 1 ? FIND : MAP", 2, "refused"],
  ])("%s", async (_, key, node, status) => {
    const text = `const one = (): number => 1
const FIND = "indexOf"
const MAP = "map"
const XS: number[] = [1]
class K { static m(): number { const q: any = 1; void q; (this as unknown as number[])[1] = 2; return 1 } }
export const run = (f: (x: object) => void): void => { const q: any = 1; void q; ([1] as number[])[${key}](K.m as never, XS as never) }
export const t = 0
export const w = 0
export const read = (): number => XS.length
`
    expect(await statusOfRead(text, "run(() => {})")).toEqual({ node, status })
  })
})
