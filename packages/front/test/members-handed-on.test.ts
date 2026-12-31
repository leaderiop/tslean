import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { shareChecker } from "./support/kept-checker.ts"
import { extracted, FORMS, readerOf } from "./support/members-handed-on.ts"

shareChecker()

/** T-P6-449: a member of a built-in that writes counts as handed on wherever it is not called at once on an object the code made. A
 * pattern in an assignment took one unseen, `({ assign: p } = Object); p(K, { x: 2 })`, and the read of `K` stayed proven. */

const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/front/test/fixtures/members-handed-on"

async function verdicts(file: string): Promise<ReadonlyMap<string, string>> {
  const { outcomes } = await extractTypeValid(`${DIR}/${file.replace(/[^/]*$/, "")}tsconfig.json`, { repoRoot: ROOT })
  return new Map(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/${file}#`)).map((o) => [o.decl.split("#")[1]!, o.status === "refused" ? o.codes.join() : o.status]))
}

/** Code that can read any member of anything: the Function constructor too, whose code can write any constant. */
const ANY_CODE: Readonly<Record<string, string>> = {
  "a key that can be any string, of a value of type any": `(k: string): unknown => { let p: unknown; ({ [k]: p } = Array as any); return p }`,
  "the Function constructor taken by a pattern": `(): unknown => { const { constructor: F } = (): void => {}; return F }`,
  "Reflect under another name": `(): unknown => { const R = Reflect; return R }`,
  "Reflect of globalThis, under another name": `(): unknown => { const R = globalThis.Reflect; return R }`,
  "Reflect in a shorthand": `(): unknown => ({ Reflect })`,
  "eval in a shorthand": `(): unknown => ({ eval })`,
  "Function in a shorthand": `(): unknown => ({ Function })`,
  "globalThis in a shorthand": `(): unknown => ({ globalThis })`,
  "a member of Reflect under any string": `(k: "get" | "has"): unknown => Reflect[k]`,
  "Reflect under a string of globalThis, under another name": `(): unknown => { const R = globalThis["Reflect"]; return R }`,
  "Reflect behind two globalThis, under another name": `(): unknown => { const R = globalThis.globalThis.Reflect; return R }`,
  "globalThis of globalThis, under another name": `(): unknown => { const g = globalThis["globalThis"]; return g }`,
  // A root (Object, Reflect, the global object) in a form that is not recognised in full.
  "Object under another name": `(): unknown => { const O = Object; return O }`,
  "Object in a list": `(): number => [Object].length`,
  "Object in a pattern with a rest": `(): unknown => { const { ...keys } = Object; return keys }`,
  "Object in an assigned pattern with a rest": `(): unknown => { let p: object; ({ ...p } = Object); return p }`,
  "Object in a pattern with a computed name": `(k: "keys" | "values"): unknown => { const { [k]: f } = Object; return f }`,
  "Object as the value of an assigned pattern": `(): unknown => { let keys: typeof Object.keys; const O = ({ keys } = Object); return O }`,
  "a member of Object.prototype that has no row": `(): unknown => (Object.prototype as unknown as { __lookupGetter__: unknown }).__lookupGetter__`,
  "a call of a member that has no row": `(): unknown => (Object as unknown as { nothing: () => unknown }).nothing()`,
  "a reader of prototypes as an argument": `(f: (g: unknown) => unknown): unknown => f(Reflect.getPrototypeOf)`,
  "a member read by a name that only looks written": `(keys: "getOwnPropertyDescriptor"): unknown => Reflect.get(Object, keys)`,
  "a pattern with a name that only looks written": `(keys: "getOwnPropertyDescriptor"): unknown => { const { [keys]: f } = Object; return f }`,
  "Object as an argument": `(): string[] => Object.keys(Object)`,
  "a reader of descriptors, read by its name": `(): unknown => Reflect.get(Object, "getOwnPropertyDescriptor")`,
  "the prototype of Object, read by its name": `(): unknown => Object.getOwnPropertyDescriptor(Object, "prototype")`,
  "a member of Reflect that runs a constructor, read by its name": `(): unknown => Reflect.get(Reflect, "construct")`,
  "Object read by its name": `(): unknown => Reflect.get(globalThis, "Object")`,
  "Object given to a function of the program with the name of a reader": `(h: { readonly getOwnPropertyDescriptor: (o: unknown, k: string) => unknown }): unknown => h.getOwnPropertyDescriptor(Object, "assign")`,
  "Object as the receiver of a read": `(): unknown => Reflect.get({}, "keys", Object)`,
  "Object as the name that is read": `(): unknown => Reflect.get({}, Object as unknown as string)`,
  "Object spread": `(): unknown => ({ ...Object })`,
  "Object by a choice": `(b: boolean): unknown => (b ? Object : Array)`,
  "Object as a default": `(o = Object): unknown => o`,
  "a computed member of Object, also of known names": `(k: "keys" | "values", o: { x: number }): number => Object[k](o).length`,
  "the prototype of Object": `(): unknown => { const p = Object.prototype; return p }`,
  "a member of Object that has no row": `(): unknown => (Object as unknown as { nothing: unknown }).nothing`,
  "a reader of prototypes as a value": `(): unknown => Reflect.getPrototypeOf`,
  "globalThis under another name": `(): unknown => { const g = globalThis; return g.Reflect }`,
  "a pattern on Reflect": `(): unknown => { const { get } = Reflect; return get }`,
  "Reflect.get as a value": `(): unknown => { const g = Reflect.get; return g }`,
  "getOwnPropertyDescriptor taken by a pattern": `(): unknown => { const { getOwnPropertyDescriptor: g } = Object; return g }`,
  "Reflect.get with spread arguments": `(...a: [object, string]): unknown => Reflect.get(...a)`,
  "Reflect.get with a spread before its key": `(): unknown => Reflect.get(...([Array, "constructor"] as [object, string]), "x")`,
  "Reflect.get of a function with a key that can be any string": `(k: string): unknown => Reflect.get(Array, k)`,
  "Reflect of globalThis, with such a key": `(k: string): unknown => globalThis["Reflect"].get(Array, k)`,
  "get of a member named Reflect, with such a key": `(h: { readonly Reflect: typeof Reflect }, k: string): unknown => h.Reflect.get(Array, k)`,
  "getOwnPropertyDescriptor taken by a pattern out of an object that a client gives": `(h: { readonly o: ObjectConstructor }): unknown => { const { getOwnPropertyDescriptor: g } = h.o; return g }`,
  "getOwnPropertyDescriptor by an element access, with such a key": `(k: string): unknown => Object["getOwnPropertyDescriptor"](Array, k)`,
  "every descriptor of a function": `(): unknown => Object.getOwnPropertyDescriptors(Array)`,
}

/** What code does with a constant that it is handed, `o`: the function it calls is known to be a built-in that writes nothing (T-P6-457).
 * Another function of the program writes such an object, so a call of a function that nobody knows gives the constant up. */
const KNOWN: Readonly<Record<string, string>> = {
  "a pattern": `const { keys } = Object; return keys(o).length`,
  "a pattern with another name": `const { values: v } = Object; return v(o).length`,
  "a pattern with a string": `const { "keys": k } = Object; return k(o).length`,
  "a pattern with a string in brackets": `const { ["keys"]: k } = Object; return k(o).length`,
  "a pattern on Reflect": `const { ownKeys } = Reflect; return ownKeys(o).length`,
  "an assigned pattern": `let p: typeof Object.keys; ({ keys: p } = Object); return p(o).length`,
  "an assigned shorthand": `let keys: typeof Object.keys; ({ keys } = Object); return keys(o).length`,
  "a constant": `const g = Object.keys; return g(o).length`,
  "a callback": `return [o].map(Object.keys).length`,
  "a string": `return Object["keys"](o).length + Reflect["ownKeys"](o).length`,
  "the global object": `return globalThis.Object.keys(o).length + globalThis["Reflect"].ownKeys(o).length`,
  "comparisons": `return (Object.getPrototypeOf(o) === Object.prototype || o instanceof Object) && typeof Reflect === "object" ? 1 : 0`,
  "a call of Object": `return [Object(1), new Object(1), globalThis.Object(o), new globalThis.Object(o)].length`,
  "a class that extends Object": `class C extends Object {} return [C].length`,
}

/** The same with a function that is not known, or an owner that is not `Object`. */
const NOT_KNOWN: Readonly<Record<string, string>> = {
  "a second write of the name": `let p: (o: { x: number }) => unknown; ({ keys: p } = Object); p = f; p(o); return 1`,
  "a second write by a pattern": `let p: (o: { x: number }) => unknown; ({ keys: p } = Object); ({ keys: p } = h.Object); p(o); return 1`,
  "a second write by a shorthand": `let p: F; ({ keys: p } = Object); ({ p } = h); p(o); return 1`,
  "a first value": `let p: object = h.plain; (p as unknown as F)(o); ({ keys: p } = Object); return 1`,
  "a write in a loop head": `let p: (o: { x: number }) => unknown; ({ keys: p } = Object); for ({ keys: p } of [h.Object]) p(o); return 1`,
  "a default": `const { keys = f } = Object; keys(o); return 1`,
  "an assigned default": `let keys: (o: { x: number }) => unknown; ({ keys = f } = Object); keys(o); return 1`,
  "a let": `let { keys }: { keys: (o: { x: number }) => unknown } = Object; ({ keys } = h.Object); keys(o); return 1`,
  "a member of an object of the program": `const { keys } = { keys: f }; keys(o); return 1`,
  "a constant of such a member": `const held = { keys: f }; const g = held.keys; g(o); return 1`,
  "a constant that is such a member": `const g = h.Object.keys; g(o); return 1`,
  "a member that only has the name of an owner": `const { keys } = h.Object; keys(o); return 1`,
  "an owner that only has the name": `const g = (Object: { readonly keys: F }): void => { const { keys } = Object; keys(o) }; g({ keys: f }); return 1`,
}

/** `xs.push(2)`, where `a[k]` is `push` and `k` can be any string: the member is read in one place and called in another. */
const ANY_STRING: Readonly<Record<string, string>> = {
  "forEach with a this": `const p = a[k]!; [2].forEach(p, xs)`,
  "at once": `[2].forEach(a[k]!, xs)`,
  "call": `a[k]!.call(xs, 2)`,
  "call, by an element access": `a[k]!["call"](xs, 2)`,
  "apply, later": `const p = a[k]!; p.apply(xs, [2])`,
  "bind": `const p = a[k]!; p.bind(xs)(2)`,
  "Reflect.apply": `const p = a[k]!; Reflect.apply(p, xs, [2])`,
  "call of what a list of its own holds": "const fs = [a[k]!]; fs[0]!.call(xs, 2)",
  "a parameter in a list of its own": "((p: (n: number) => void): void => { const fs = [p]; fs[0]!.call(xs, 2) })(a[k]!)",
  "Reflect.get": "const p = Reflect.get([], k) as (n: number) => void; [2].forEach(p, xs)",
  "an assignment": `let p: ((n: number) => void) | undefined; p = a[k]; [2].forEach(p!, xs)`,
  "a default by ??": `const p = a[k] ?? ((): void => {}); [2].forEach(p, xs)`,
  "a condition": `const p = xs.length > 0 ? a[k]! : (): void => {}; [2].forEach(p, xs)`,
  "a type that says number": `const n = (a as unknown as Record<string, number>)[k]; [2].forEach(n as unknown as (n: number) => void, xs)`,
}

/** Uses of `a[k]` that call nothing with it. */
const ONLY_READ = ["typeof a[k]", "a[k]![\"length\"]", "a[k] === undefined", "`${a[k]}`", "a[k] ? 1 : 2", "a[k]!.length", "!a[k]"]

/** The program around such code. */
const listWritten = (code: string): string => `
const L: number[] = [1]
export const read = (): number => L.length
const w = (xs: number[], k: string): unknown => { const a = [] as unknown as Record<string, (n: number) => void>; ${code} }
export const got = w(L, "push")
`

describe("a member that writes and is handed on (T-P6-449)", () => {
  // A program for each: one writer that is any code would hide what the scan makes of the others.
  it.each(readFileSync(`${ROOT}/${DIR}/writes.ts`, "utf8").split(/^(?=const [KL]_)/m).slice(1).map((block) => [/read_\w+/.exec(block)![0], block]))("%s: a member that writes, handed on, writes the constant", async (read, block) => {
    const { verdict, ran } = await extracted<Record<string, () => number>>(block!)
    expect([verdict(/[KL]_\w+/.exec(block!)![0]), verdict(read!), ran[read!]!()]).toEqual(["TSL-E244", readerOf(read!), 2])
  })

  it("all 39 writers are read", () => {
    expect(readFileSync(`${ROOT}/${DIR}/writes.ts`, "utf8").match(/^export const read_/gm)).toHaveLength(39)
  })

  it("a constant stays when the members taken write nothing", async () => {
    const seen = await verdicts("reads.ts")
    for (const name of ["literal", "index", "rest"]) expect([name, seen.get(`K_${name}`), seen.get(`read_${name}`)]).toEqual([name, "extracted", "extracted"])
    // Right programs that the rule gives up: a rest takes every member of `Object`, and a list hands `Object` on.
    const lost = await verdicts("given-up/given-up.ts")
    for (const name of ["rest", "owner"]) expect([name, lost.get(`K_${name}`), lost.get(`read_${name}`)]).toEqual([name, "TSL-E244", "TSL-E217"])
  })

  // `r` is refused and gives `K` to a function; `f`, or `h.Object.keys`, comes from a client, so nothing that `r` names writes.
  const handed = (body: string): string => `
type F = (o: { x: number }) => unknown
export const other = (o: { x: number }): void => { const q: any = 1; void q; o.x = 2 }
const K = { x: 1 }
export const r = (f: F, h: { readonly p: F; readonly plain: { readonly x?: number }; readonly Object: { readonly keys: F } }): number => { const q: any = 1; void q; const o = K; ${body} }
export const read = (): number => K.x
`
  interface Handed { readonly read: () => number; readonly other: (o: { x: number }) => void; readonly r: (f: unknown, h: unknown) => number }
  const afterClient = (ran: Handed): number => {
    ran.r(ran.other, { p: ran.other, plain: ran.other, Object: { keys: ran.other } })
    return ran.read()
  }

  it.each(Object.entries(KNOWN))("a constant stays when it is handed to a known built-in by %s", async (_what, body) => {
    const { verdict, ran } = await extracted<Handed>(handed(body))
    expect([verdict("r")?.startsWith("TSL-"), verdict("K"), verdict("read"), afterClient(ran)]).toEqual([true, "extracted", "extracted", 1])
  })

  it.each(Object.entries(NOT_KNOWN))("a constant is refused when the function that gets it is not known: %s", async (_what, body) => {
    const { verdict, ran } = await extracted<Handed>(handed(body))
    // `Object` has the member, so Node never uses the default: right programs that are given up.
    expect([verdict("K"), verdict("read"), afterClient(ran)]).toEqual(["TSL-E244", "TSL-E217", body.includes("= f } = Object") ? 1 : 2])
  })

  it.each(["const { assign } = Object", `const assign = Reflect.get(Object, "assign") as typeof Object.assign`, `const assign = Object.getOwnPropertyDescriptor(Object, "assign")!.value as typeof Object.assign`])("a writer taken out of Object writes what its code reaches, and is not any code: %s", async (taken) => {
    const { verdict } = await extracted(`export const K = { x: 1 }\nexport const read = (): number => K.x\nexport const w = (): unknown => { ${taken}; const q: any = 1; void q; return assign({ x: 1 }, { x: 2 }) }\n`)
    expect([verdict("w")?.startsWith("TSL-"), verdict("K"), verdict("read")]).toEqual([true, "extracted", "extracted"])
  })

  it.each(Object.entries(ANY_CODE))("no constant is left beside %s, also one the code does not name", async (what, code) => {
    const { verdict } = await extracted(`export const K = { x: 1 }\nexport const read = (): number => K.x\nexport const w = ${code}\n`)
    expect([verdict("K"), verdict("read")]).toEqual(["TSL-E244", readerOf(what)])
  })

  // The write needs no load of the module: an exported function that a client calls later writes the constant too.
  it.each(Object.entries(FORMS))("%s: while the module loads, in an exported function, and through a refused one that it calls", async (name, body) => {
    const { verdict, ran } = await extracted<Record<"read1" | "read2" | "read3", () => number> & Record<"late2" | "late3", () => void>>(`
const K1 = { x: 1 }
export const read1 = (): number => K1.x
function W1(o: { x: number }): void { ${body} }
W1(K1)
const K2 = { x: 1 }
export const read2 = (): number => K2.x
export function late2(): void { const o = K2; ${body} }
const K3 = { x: 1 }
export const read3 = (): number => K3.x
function W3(o: { x: number }): void { ${body} }
export function late3(): void { W3(K3) }
`)
    const before = [ran.read1(), ran.read2(), ran.read3()]
    ran.late2()
    ran.late3()
    expect([before, [ran.read2(), ran.read3()]]).toEqual([[2, 1, 1], [2, 2]])
    expect(["K1", "read1", "K2", "read2", "K3", "read3"].map(verdict)).toEqual(["TSL-E244", readerOf(name), "TSL-E244", readerOf(name), "TSL-E244", readerOf(name)])
  })

  it.each(Object.entries(ANY_STRING))("a member read under any string and called with another `this`: %s", async (_what, code) => {
    const { verdict, ran } = await extracted<{ read: () => number }>(listWritten(`${code}; return 1`))
    expect([ran.read() > 1, verdict("L"), verdict("read")]).toEqual([true, "TSL-E244", "TSL-E217"])
  })

  it.each(ONLY_READ)("a member read under any string and not called leaves the list: %s", async (code) => {
    const { verdict, ran } = await extracted<{ read: () => number }>(listWritten(`return ${code}`))
    expect([ran.read(), verdict("L"), verdict("read")]).toEqual([1, "extracted", "extracted"])
  })
})
