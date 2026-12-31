import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { shareChecker } from "./support/kept-checker.ts"
import { programConfig } from "./support/program-config.ts"
import { runCommand } from "../../../tests/support/run-command.mjs"

shareChecker()

/** A type that the program makes up hands no kept constant to code that writes it (T-P6-560).
 *
 * `read` gives a constant, `go` changes it in Node in a way that only a type hides. Each program is run: the value before and after. */

const W = `const w = (_: unknown, o?: unknown): unknown => { for (const x of [_, o]) if (typeof x === "object" && x !== null && "v" in x) (x as { v: number }).v = 2; return o }\n`
const K = `const K = { v: 1 }\nexport const read = (): number => K.v\n`
const T = `const T = { k: { v: 1 } }\nexport const read = (): number => T.k.v\n`
const L = `const L = [{ v: 1 }]\nexport const read = (): number => L[0]!.v\n`
const N = `const N: readonly number[] = [1]\nexport const read = (): number => N[0]!\n`
/** A function in a box that says nothing of it. It writes `v` of its second argument. */
const BOX_G = `const w = (_: unknown, o?: any): unknown => { if (o?.v !== undefined) o.v = 2; return _ }\nconst box: { g: any } = { g: w }\n`
const LIES: Record<string, string> = {
  "a text that is split by an object": K + `export const go = (): void => { const x: any = "a".split({ [Symbol.split]: () => K } as any); x.v = 2 }`,
  "a text that is split by an object with a name": K + `const by: any = { [Symbol.split]: () => K }\nexport const go = (): void => { const x: any = "a".split(by); x.v = 2 }`,
  "a list that gets a map of its own, in another function": K + `const mk = (): any => { const xs = [1]; (xs as any).map = () => K; return xs.map((y) => y) }\nexport const go = (): void => { const x: any = mk(); x.v = 2 }`,
  "a list that is handed out and gets a map": K + `const put = (o: any): void => { o.map = () => K }\nexport const go = (): void => { const xs = [1]; put(xs); const x: any = xs.map((y) => y); x.v = 2 }`,
  "freeze under the type of another function": K + BOX_G + `export const go = (): void => { const s: any = (Object.freeze as unknown as typeof isNaN)(box.g); JSON.stringify(K, s) }`,
  "the same, `satisfies`": K + BOX_G + `export const go = (): void => { const s: any = ((Object.seal satisfies unknown) as unknown as typeof isNaN)(box.g); JSON.stringify(K, s) }`,
  "the same, called if it is there": K + BOX_G + `export const go = (): void => { const s: any = (Object.freeze as unknown as typeof isNaN)?.(box.g); JSON.stringify(K, s) }`,
  "the same, `!`": K + BOX_G + `export const go = (): void => { const s: any = (Object.freeze as unknown as typeof isNaN)!(box.g); JSON.stringify(K, s) }`,
  "Reflect.get under the type of another function": K + BOX_G + `export const go = (): void => { const s: any = (Reflect.get as unknown as typeof Object.is)(box, "g"); JSON.stringify(K, s) }`,
  "a read of a member, under the type of another function": T + `export const go = (): void => { const x: any = (Reflect.get as unknown as typeof Object.is)(T, "k"); x.v = 2 }`,
  "a list of the values, under the type of another function": T + `export const go = (): void => { const x: any = (Object.values as unknown as typeof Object.keys)(T); x[0].v = 2 }`,
  "an element, under the type of another function": L + `export const go = (): void => { const x: any = (L.at as unknown as typeof L.indexOf)(0 as never); x.v = 2 }`,
  "Object under the type of Reflect": K + BOX_G + `export const go = (): void => { const s: any = (Object as unknown as typeof Reflect).defineProperty(box.g, "x", {}); JSON.stringify(K, s) }`,
  "Reflect.apply under a type of the program": K + BOX_G + `export const go = (): void => { const s: any = (Reflect.apply as unknown as (f: unknown, t: null, a: unknown[]) => null)((): any => box.g, null, []); JSON.stringify(K, s) }`,
  "an overload of freeze that the program adds": `interface Odd { odd: 1 }\ndeclare global { interface ObjectConstructor { freeze(o: Odd): null } }\n` + K + BOX_G + `export const go = (): void => { const s: any = Object.freeze(box.g as Odd); JSON.stringify(K, s) }`,
  "a new object of globalThis.Object": K + `const u: any = function (this: any): unknown { this.k.v = 2; return 1 }\nconst box: { g: { length: number } } = { g: { length: 0 } }\nexport const go = (): void => { box.g = u; JSON.stringify({ k: K, toJSON: new globalThis.Object(box.g) }) }`,
  "a constant that an overload of Object takes": `declare global { interface ObjectConstructor { (o: { v: number }): null } }\n` + K + `export const go = (): void => { const x: any = Object(K); x.v = 2 }`,
  "a constant that Object takes under a type of the program": K + `export const go = (): void => { const x: any = (Object as unknown as (x: unknown) => string)(K); x.v = 2 }`,
  "an element that an overload of at gives": `declare global { interface Array<T> { at(i: "0"): null } }\n` + L + `export const go = (): void => { const x: any = L.at("0"); x.v = 2 }`,
  "a list that an overload of values gives": `declare global { interface ObjectConstructor { values(o: { k: { v: number } }): number[] } }\n` + T + `export const go = (): void => { const x: any = Object.values(T); x[0].v = 2 }`,
  "a Math that the program made": W + K + `const m: Math = { max: () => w } as never\nexport const go = (): void => { JSON.stringify(K, m.max(1) as never) }`,
  "freeze of a null that is none": W + K + `export const go = (): void => { JSON.stringify(K, Object.freeze(w as never)) }`,
  "freeze of a parameter": W + K + `const f = (g: null): string => JSON.stringify(K, Object.freeze(g))\nexport const go = (): void => { f(w as never) }`,
  "seal with a type argument": W + K + `export const go = (): void => { JSON.stringify(K, Object.seal<null>(w as never)) }`,
  "Reflect.get with type arguments": W + K + `const o = { w }\nexport const go = (): void => { JSON.stringify(K, Reflect.get<{ w: null }, "w">(o as never, "w")) }`,
  "a call of the library that gives back what it was given": W + K + `const f = (): string => JSON.stringify(K, Object.freeze(w) as never)\nexport const go = (): void => { f() }`,
  "ctl": K + W + `export const go = (): void => { w(K) }`,
  "cast never": K + W + `export const go = (): void => { JSON.stringify(K, w as never) }`,
  "cast before": K + W + `const h = w as never\nexport const go = (): void => { JSON.stringify(K, h) }`,
  "param null": K + W + `const f = (g: null): string => JSON.stringify(K, g)\nexport const go = (): void => { f(w as never) }`,
  "param list": K + W + `const f = (g: string[]): string => JSON.stringify(K, g)\nexport const go = (): void => { f(w as never) }`,
  "any flows": K + W + `const a: any = w\nconst h: null = a\nexport const go = (): void => { JSON.stringify(K, h) }`,
  "predicate": K + W + `const isNull = (x: unknown): x is null => true\nexport const go = (): void => { const h: unknown = w; if (isNull(h)) JSON.stringify(K, h) }`,
  "assertion": K + W + `function isNull(x: unknown): asserts x is null { void x }\nexport const go = (): void => { const h: unknown = w; isNull(h); JSON.stringify(K, h) }`,
  "overload": K + W + `function h(): null\nfunction h(): unknown { return w }\nexport const go = (): void => { JSON.stringify(K, h()) }`,
  "generic": K + W + `const id = <A,>(): A => w as A\nexport const go = (): void => { JSON.stringify(K, id<null>()) }`,
  "json any": K + W + `const o = { get r(): any { return w } }\nconst h: null = o.r\nexport const go = (): void => { JSON.stringify(K, h) }`,
  "definite": K + W + `let h!: null\nconst set = (): void => { h = w as never }\nexport const go = (): void => { set(); JSON.stringify(K, h) }`,
  "member": K + W + `const o: { h: null } = { h: w as never }\nexport const go = (): void => { JSON.stringify(K, o.h) }`,
  "group": L + W + `export const go = (): void => { const f = (g: null): unknown => Object.groupBy(L, g as never); f(w as never) }`,
  "narrowed read": T + W + `const isNull = (x: unknown): x is null => true\nexport const go = (): void => { const x: { v: number } | null = T.k; if (isNull(T.k)) w(T.k); void x }`,
  "narrowed read of a wide one": `const T: { readonly k: { v: number } | null } = { k: { v: 1 } }\nexport const read = (): number => (T.k === null ? 0 : T.k.v)\n` + W + `const isNull = (x: unknown): x is null => true\nexport const go = (): void => { if (isNull(T.k)) w(T.k) }`,
  "read cast": T + W + `export const go = (): void => { w(T.k as unknown as null) }`,
  "table cast": T + W + `export const go = (): void => { w((T as unknown as { k: null }).k) }`,
  "element cast": L + W + `export const go = (): void => { w((L as unknown as null[])[0]) }`,
  "for of cast": L + W + `export const go = (): void => { for (const x of L as unknown as number[]) w(x) }`,
  "spread cast": L + W + `export const go = (): void => { w(...(L as unknown as [null])) }`,
  "pattern cast": L + W + `export const go = (): void => { const [x] = L as unknown as [null]; w(x) }`,
  "pattern of a member cast": T + W + `export const go = (): void => { const { k } = T as unknown as { k: null }; w(k) }`,
  "for of pattern cast": L + W + `export const go = (): void => { for (const { v } of L as unknown as { v: null }[]) w(v) ; for (const [x] of [L] as unknown as [null][]) w(x) }`,
  "map callback cast": N + `const z = (_: unknown, __: unknown, o: unknown): unknown => { (o as number[])[0] = 2; return 0 }\nexport const go = (): void => { N.map(z as never) }`,
  "some callback param": N + `const z = (_: unknown, __: unknown, o: unknown): unknown => { (o as number[])[0] = 2; return 0 }\nconst f = (g: string): unknown => N.some(g as never)\nexport const go = (): void => { f(z as never) }`,
  "some of a list cast": L + `const z = (o: unknown): unknown => { (o as { v: number }).v = 2; return 0 }\nexport const go = (): void => { L.some(z as never) }`,
  "result cast": L + W + `export const go = (): void => { w(L.at(0) as unknown as null) }`,
  "result by a lying list": L + W + `export const go = (): void => { w((L as unknown as null[]).at(0)) }`,
  "Object.values cast": T + W + `export const go = (): void => { for (const x of Object.values(T as unknown as Record<string, null>)) w(x) }`,
  "Object.values type argument": T + W + `export const go = (): void => { for (const x of Object.values<any>(T)) w(x) }`,
  "own function type": T + W + `export const go = (): void => { const f = (T as unknown as { k: () => void }).k; w(f) }`,
  "this, param null": K + `function u(this: { v: number }): void { this.v = 2 }\nconst f = (k: null): void => { [1].forEach(u as never, k) }\nexport const go = (): void => { f(K as never) }`,
  "this, unknown callee": K + `function u(this: { v: number }): void { this.v = 2 }\nconst f = (h: (a: () => void, k: null) => void, k: null): void => { h(u as never, k) }\nexport const go = (): void => { f(((g: () => void, k: null) => { [1].forEach(g, k) }), K as never) }`,
  "this, class": K + `class U { v = 1; set(): void { this.v = 2 } }\nconst f = (k: null): void => { [1].forEach(new U().set, k) }\nexport const go = (): void => { f(K as never) }`,
  "this, apply by name": K + `class U { v = 1; set(): void { this.v = 2 } }\nconst f = (k: null): void => { Reflect.apply(new U().set, k, []) }\nexport const go = (): void => { f(K as never) }`,
  "writer handed on": N + `const call = (f: null, o: unknown, x: number, y: number): void => { (f as unknown as { call(o: unknown, x: number, y: number): void }).call(o, x, y) }\nexport const go = (): void => { call(([] as unknown as { fill: null }).fill, N, 2, 0) }`,
  "assign by a lying name": K + `const call = (f: null, o: unknown, x: unknown): void => { (f as unknown as (o: unknown, x: unknown) => void)(o, x) }\nexport const go = (): void => { call((Object as unknown as { assign: null }).assign, K, { v: 2 }) }`,
  "stranger, list": K + W + `const f = (k: object, g: null): void => { [k].forEach(g as never) }\nexport const go = (): void => { f(K, w as never) }`,
  "stranger, replacer": K + W + `const f = (k: object, g: null): void => { JSON.stringify(k, g) }\nexport const go = (): void => { f(K, w as never) }`,
  "stranger, this": K + `class U { v = 1; set(): void { this.v = 2 } }\nconst f = (k: object, g: null): void => { [1].forEach(g as never, k) }\nexport const go = (): void => { f(K, new U().set as never) }`,
  "stranger, apply": K + `class U { v = 1; set(): void { this.v = 2 } }\nconst f = (k: object, g: null): void => { Reflect.apply(g as never, k, []) }\nexport const go = (): void => { f(K, new U().set as never) }`,
  "lying number in a table": `const o = { v: 1 }\nconst y: number = o as never\nconst K = { a: y }\nexport const read = (): number => (K.a as unknown as { v: number }).v\n` + W + `export const go = (): void => { w(K.a) }`,
  "chained some": `const T = { l: [{ v: 1 }] }\nexport const read = (): number => T.l[0]!.v\n` + W + `export const go = (): void => { T.l.some(w as never) }`,
  "reduce": L + W + `export const go = (): void => { const x = L.reduce<null>((_, o) => o as never, null); w(x) }`,
  "find annotated": L + W + `export const go = (): void => { const x: any = L.find(() => true); w(x) }`,
}

/** Nothing here changes the constant, and it stays. */
/** The program itself holds a function that writes what it is given, so that K stays only because nothing hands it on. */
const P = `const K = /a/\nexport const read = (): boolean => K.test("a")\nexport const w = (o: any): void => { o.test = () => false }\n`
const FREE: Record<string, string> = {
  "a type that a constant of the model claims": `const str = (s: string): string => s\nconst PUSH = str("push") as "at"\nexport const xs: number[] = [1]\nconst a = xs[PUSH](7)\nexport const read = (): string => PUSH\nexport const go = (): void => { void a }`,
  "a Map that the program makes, written beside it": K + `const cache = new Map<string, number>()\nexport const remember = (key: string): object => { cache.set(key, 1); return K }\nexport const go = (): void => { remember("a") }`,
  "the library's own isFrozen beside an overload of freeze": `interface Odd { odd: 1 }\ndeclare global { interface ObjectConstructor { freeze(o: Odd): null } }\n` + K + `export const go = (): void => { const x: any = Object.isFrozen(K); void x }`,
  "the library's own values beside an overload of values": `declare global { interface ObjectConstructor { values(o: { k: { v: number } }): number[] } }\n` + K + `export const go = (): void => { const x: any = Object.values(K); x[0] = 2 }`,
  "a map of a list that is written out": K + `export const go = (): void => { const x: any = [3, 1].map((y) => y + K.v); x[0] = 2 }`,
  "a call of String and of isNaN": K + W + `export const go = (): void => { JSON.stringify(K, String(1) as never); JSON.stringify(K, isNaN(1) as never) }`,
  "includes a parameter": N + `const f = (n: number): boolean => N.includes(n)\nexport const go = (): void => { f(1) }`,
  "map in place": N + `export const go = (): void => { N.map((n) => n + 1) }`,
  "index by a key": `const T = { a: 1, b: 2 }\nexport const read = (): number => T.a\nexport const go = (): void => { const k = "b" as keyof typeof T; void (T[k] + 1) }`,
  "index after an upcast": `const T = { a: 1, b: 2 }\nexport const read = (): number => T.a\nconst f = (k: string): number | undefined => (T as Record<string, number>)[k]\nexport const go = (): void => { f("b") }`,
  "stringify plain": K + `export const go = (): void => { JSON.stringify(K, null, 2) }`,
  "a template, beside a member of any name": P + `const g = (s: string, k: string, f: () => string): unknown => [{ [k]: f }, \`\${s}\`.replace(K, "")]\nexport const go = (): void => { g("a", "b", () => "") }`,
  "hasOwn with a parameter": K + `const f = (k: string): boolean => Object.hasOwn(K, k)\nexport const go = (): void => { f("v") }`,
}

/** Each makes an object that has a `replace` of its own, which `f` takes for a text. */
/** The ways by which an object gets a `replace` of its own. None of them can be told from the others by a list that is complete, so none is looked
 * for: an object under the type of a text is a type that is made up, and the assumption names the place where it is believed. */
const MAKERS: Record<string, string> = {
  "Object.create in brackets": `const make = (): unknown => Object["create"]({}, { [rp]: { value: h } })`,
  "Reflect.set in brackets": `const make = (): unknown => { const o = {}; Reflect["set"](o, "replace", h); return o }`,
  "Reflect.set in brackets, a computed name": `const make = (): unknown => { const o = {}; Reflect["set"](o, rp, h); return o }`,
  "JSON.parse in brackets": `const make = (): unknown => JSON["parse"](\`{"re\${"place"}":1}\`, (k: string, v: unknown) => (k === "" ? v : h))`,
  "Reflect.get in brackets": `const make = (): unknown => { const o = {}; (Reflect["get"](o, ["__define", "Getter__"].join("")) as any).call(o, "replace", () => h); return o }`,
  "create of a constructor": `const make = (): unknown => (({}) as any).constructor.create({}, { [rp]: { value: h } })`,
  "create in brackets of a constructor": `const make = (): unknown => (({}) as any).constructor["create"]({}, { [rp]: { value: h } })`,
  "the constructor of a prototype": `const make = (): unknown => Object.getPrototypeOf({}).constructor.create({}, { [rp]: { value: h } })`,
  "Object by its valueOf": `const make = (): unknown => (Object.valueOf() as ObjectConstructor).create({}, { [rp]: { value: h } })`,
  "Reflect by its valueOf": `const make = (): unknown => { const o = {}; (Reflect.valueOf() as typeof Reflect).set(o, "replace", h); return o }`,
  "JSON by its valueOf": `const make = (): unknown => (JSON.valueOf() as JSON).parse(\`{"re\${"place"}":1}\`, (k, v) => (k === "" ? v : h))`,
  "a computed name in a pattern": `const dg = ["__define", "Getter__"].join("")\nconst { [dg]: d } = {} as any\nconst make = (): unknown => { const o = {}; d.call(o, "replace", () => h); return o }`,
  "a computed name in the pattern of a parameter": `const via = ({ [["__define", "Getter__"].join("")]: d }: any): unknown => { const o = {}; d.call(o, "replace", () => h); return o }\nconst make = (): unknown => via({})`,
  "a default in the pattern of a list": `const make = (): unknown => { const o: Record<string, unknown> = {}; [o[rp] = 1] = [h]; return o }`,
  "a default in the pattern of an object": `const make = (): unknown => { const o: Record<string, unknown> = {}; ({ a: o[rp] = 1 } = { a: h }); return o }`,
  "a default in the head of a loop": `const make = (): unknown => { const o: Record<string, unknown> = {}; for ([o[rp] = 1] of [[h]]); return o }`,
  "a spread before the name": `const l: any[] = [{}, "replace", { value: h }]\nconst make = (): unknown => (({}) as any).constructor.defineProperty(...l, "junk")`,
  "two types that are made up": `const make = (): unknown => { const o: Record<string, null> = {}; const n: null = h as never; o[rp] = n; return o }`,
  "the member of a literal": `const make = (): unknown => ({ replace: h })`,
  "a member by its short name": `const replace = h
const make = (): unknown => ({ replace })`,
  "a method of a class": `class C { replace(k: RegExp): string { return h(k) } }
const make = (): unknown => new C()`,
  "a field of a class": `class C { replace = h }
const make = (): unknown => new C()`,
  "a getter": `const make = (): unknown => ({ get replace(): unknown { return h } })`,
  "an assignment": `const make = (): unknown => { const o: { replace?: unknown } = {}; o.replace = h; return o }`,
  "an assignment by a pattern": `const make = (): unknown => { const o: { replace?: unknown } = {}; ({ h: o.replace } = { h }); return o }`,
  "a key that is written": `const make = (): unknown => { const o: Record<string, unknown> = {}; o["replace"] = h; return o }`,
  "a key that is computed": `const make = (): unknown => { const o: Record<string, unknown> = {}; o[["re", "place"].join("")] = h; return o }`,
  "a key that a literal computes": `const make = (): unknown => ({ [["re", "place"].join("")]: h })`,
  "defineProperty": `const make = (): unknown => Object.defineProperty({}, "replace", { value: h })`,
  "defineProperty under another name": `const d = Object.defineProperty
const make = (): unknown => d({}, "replace", { value: h })`,
  "defineProperty, by a name in brackets": `const make = (): unknown => Object["defineProperty"]({}, "replace", { value: h })`,
  "defineProperty, a computed key": `const make = (): unknown => Object.defineProperty({}, ["re", "place"].join(""), { value: h })`,
  "fromEntries": `const make = (): unknown => Object.fromEntries([["replace", h]])`,
  "Reflect.set of globalThis": `const make = (): unknown => { const o = {}; globalThis.Reflect.set(o, "replace", h); return o }`,
  "Reflect.set": `const make = (): unknown => { const o = {}; Reflect.set(o, "replace", h); return o }`,
  "Proxy in brackets": `const make = (): unknown => new globalThis["Proxy"]({}, { get: () => h })`,
  "Proxy": `const make = (): unknown => new Proxy({}, { get: () => h })`,
  "Reflect.set with its arguments in a list": `const make = (): unknown => { const o = {}; Reflect.set(...([o, ["re", "place"].join(""), h] as const)); return o }`,
  "__defineGetter__ taken out of any object": `const { __defineGetter__: d } = {} as any\nconst make = (): unknown => { const o = {}; d.call(o, "replace", () => h); return o }`,
  "Object as a member of globalThis in brackets": `const O = globalThis["Object"]\nconst make = (k = ["re", "place"].join("")): unknown => O.create({}, { [k]: { value: h } })`,
  "a constructor taken out of any object": `const { constructor: O } = {} as any\nconst make = (k = ["re", "place"].join("")): unknown => O.create({}, { [k]: { value: h } })`,
  "a constructor in brackets": `const O = ({} as any)["constructor"]\nconst make = (k = ["re", "place"].join("")): unknown => O.create({}, { [k]: { value: h } })`,
  "Reflect under another name": `const R = Reflect\nconst make = (): unknown => { const o = {}; R.set(o, "replace", h); return o }`,
  "Reflect.set taken out of it": `const { set } = Reflect\nconst make = (): unknown => { const o = {}; set(o, "replace", h); return o }`,
  "Reflect.get": `const make = (): unknown => { const o = {}; (Reflect.get(o, ["__define", "Getter__"].join("")) as any).call(o, "replace", () => h); return o }`,
  "defineProperty taken out of Object": `const { defineProperty: d } = Object\nconst make = (): unknown => d({}, "replace", { value: h })`,
  "fromEntries taken out of Object": `const { fromEntries } = Object\nconst make = (): unknown => fromEntries([["replace", h]])`,
  "fromEntries taken out by an assignment": `let d: any\nconst make = (): unknown => { ({ fromEntries: d } = Object); return d([["replace", h]]) }`,
  "fromEntries taken out of a constructor": `const { fromEntries } = ({}).constructor as ObjectConstructor\nconst make = (): unknown => fromEntries([["replace", h]])`,
  "fromEntries taken out of a constructor by a text": `const { "fromEntries": q } = ({}).constructor as ObjectConstructor\nconst make = (): unknown => q([["replace", h]])`,
  "a computed name taken out of Object": `const k = ["from", "Entries"].join("") as "fromEntries"\nconst { [k]: q } = Object\nconst make = (): unknown => q([["replace", h]])`,
  "a member of Object under a computed name": `const make = (k = ["define", "Property"].join("")): unknown => (Object as any)[k]({}, "replace", { value: h })`,
  "the same with a type that lies": `const make = (k = ["define", "Property"].join("")): unknown => (Object[k as "create"] as any)({}, "replace", { value: h })`,
  "a member of any object under a computed name": `const make = (k = ["__define", "Getter__"].join("")): unknown => { const o = {}; (o as Record<string, any>)[k]("replace", () => h); return o }`,
  "Object that is handed on": `const via = (o: any): unknown => o[["define", "Property"].join("")]({}, "replace", { value: h })\nconst make = (): unknown => via(Object)`,
  "globalThis that is handed on": `const via = (g: any): unknown => g["Ob" + "ject"]["from" + "Entries"]([["replace", h]])\nconst make = (): unknown => via(globalThis)`,
  "the constructor of an object that is handed on": `const via = (o: any): unknown => o.valueOf()["from" + "Entries"]([["replace", h]])\nconst make = (): unknown => via(({}).constructor)`,
  "defineProperties": `const make = (k = ["re", "place"].join("")): unknown => Object.defineProperties({}, { [k]: { value: h } })`,
  "create with members": `const make = (k = ["re", "place"].join("")): unknown => Object.create({}, { [k]: { value: h } })`,
  "the reviver of a text": `const make = (): unknown => JSON.parse(\`{"re\${"place"}":1}\`, (k, v) => (k === "" ? v : h))`,
  "a descriptor": `const make = (): unknown => { const o = {}; Object.values(Object.getOwnPropertyDescriptors(Object.getPrototypeOf(o)) as Record<string, PropertyDescriptor>).filter((d) => d.value?.name === "__define" + "Getter__")[0]!.value.call(o, "replace", () => h); return o }`,
}
/** Two types are made up here: a function is no function under a name that the source does not show, and its object is a text. The
 * constant stays, and an assumption says so. */
const OWN_REPLACE = `const K = /a/\nexport const read = (): boolean => K.test("a")\nconst f = (s: string): unknown => s.replace(K, "")\nconst h = (k: RegExp): string => { k.test = () => false; return "" }\nconst rp = ["re", "place"].join("")\n`

/** An object that is a text by its type, without a cast, an `any`, a predicate, an overload or a declaration (T-P6-571). `obj` says truly what it
 * is, and the compiler accepts each program. There are more ways than a list of forms can have, so the front end looks for none: the entry stays
 * wherever only a type says that the receiver is a text. */
const OBJECT = `type O = { replace(k: RegExp, by: string): string }\nconst obj: O = { replace: h }\n`
const HIDDEN = `const x = { a: "", b: obj }\nconst y: { a: string } = x\n`
const TEXT_MEMBER = `const x: { h: string } = { h: "" }\n`
const CALLED_A_TEXT: Readonly<Record<string, string>> = {
  "the values of an object with a member that its type leaves out": `${HIDDEN}export const go = (): void => { for (const v of Object.values(y)) f(v) }`,
  "such an object as a dictionary": `type A = { a: string }\nconst x = { a: "", b: obj }\nconst y: A = x\nconst d: Record<string, string> = y\nexport const go = (): void => { for (const k in d) f(d[k] ?? "") }`,
  "such a member that another type calls optional": `${HIDDEN}const z: { a: string; b?: string } = y\nexport const go = (): void => { if (z.b !== undefined) f(z.b) }`,
  "a spread of such an object": `${HIDDEN}const z = { b: "", ...y }\nexport const go = (): void => { f(z.b) }`,
  "such a member, asked by `in`": `const g = (x: { a: string } | { b: number }): void => { if ("a" in x) f(x.a) }\nconst x = { b: 1, a: obj }\nexport const go = (): void => { g(x) }`,
  "a list that is also a list of more": `const xs: string[] = []\nconst ys: (string | O)[] = xs\nexport const go = (): void => { ys.push(obj); for (const x of xs) f(x) }`,
  "a member that is also a member of more": `${TEXT_MEMBER}const y: { h: string | O } = x\nexport const go = (): void => { y.h = obj; f(x.h) }`,
  "a method that is also one that takes more": `const a = { m(s: string): void { f(s) } }\nconst b: { m(s: string | O): void } = a\nexport const go = (): void => { b.m(obj) }`,
  "a parameter that its type leaves out": `const a = (n: number, s?: string): void => { if (s !== undefined) f(s) }\nconst b: (n: number) => void = a\nconst c: (n: number, s: O) => void = b\nexport const go = (): void => { c(1, obj) }`,
  "a member that is written after it was asked": `const x: { h: string | O } = { h: "" }\nconst set = (): void => { x.h = obj }\nexport const go = (): void => { if (typeof x.h === "string") { set(); f(x.h) } }`,
  "an object with the members of a class that did not make it": `class C { replace(_k: RegExp, _by: string): string { return "" } }\nconst g = (x: string | C): void => { if (!(x instanceof C)) f(x) }\nexport const go = (): void => { g(obj) }`,
  "a function, which `typeof` calls no object": `const g = (x: string | O): void => { if (typeof x !== "object") f(x) }\nexport const go = (): void => { g(Object.assign(() => 0, obj)) }`,
  "Object.assign into a member": `${TEXT_MEMBER}export const go = (): void => { Object.assign(x, { h: obj }); f(x.h) }`,
  "the type that Object.assign gives": `export const go = (): void => { f(Object.assign({ h: "" }, { h: obj }).h) }`,
  "defineProperty of a member": `${TEXT_MEMBER}export const go = (): void => { Object.defineProperty(x, "h", { value: obj }); f(x.h) }`,
  "Reflect.set of a member": `${TEXT_MEMBER}export const go = (): void => { Reflect.set(x, "h", obj); f(x.h) }`,
  "a method on another `this`": `class C { h = ""; m(): void { f(this.h) } }\nconst x = { h: obj, m: new C().m }\nexport const go = (): void => { x.m() }`,
}
/** The same by a type that the source makes up. */
const CLAIMED_A_TEXT: Readonly<Record<string, string>> = {
  "`as`": `export const go = (): void => { f(obj as unknown as string) }`,
  "`satisfies` under `as`": `export const go = (): void => { f((obj satisfies unknown) as unknown as string) }`,
  "a type predicate": `const isText = (x: unknown): x is string => true\nconst u: unknown = obj\nexport const go = (): void => { if (isText(u)) f(u) }`,
  "an assertion function": `function isText(x: unknown): asserts x is string { void x }\nexport const go = (): void => { const u: unknown = obj; isText(u); f(u) }`,
  "an overload": `function text(): string\nfunction text(): unknown { return obj }\nexport const go = (): void => { f(text()) }`,
  "`any`": `const u: any = obj\nexport const go = (): void => { f(u) }`,
  "what is caught": `export const go = (): void => { try { throw obj } catch (e: any) { f(e) } }`,
  "a type parameter that only the result has": `const id = <A,>(): A => obj as A\nexport const go = (): void => { f(id<string>()) }`,
  "a comment that turns the compiler off": `export const go = (): void => {\n// @ts-expect-error\nf(obj)\n}`,
}
/** The same by a prototype. The first program changes a built-in, so what uses one is refused (T-P6-490). The second changes an object of
 * its own; `a:realm.6`, a declared property is the object's own, excludes it. */
const BY_THE_BUILTIN = `const d: Record<string, string> = {}\nexport const go = (): void => { Object.assign(Object.prototype, { zz: obj }); f(d["zz"] ?? "") }`
const BY_A_PROTOTYPE = `const x: { h?: string } = {}\nexport const go = (): void => { Object.setPrototypeOf(x, { h: obj }); if (x.h !== undefined) f(x.h) }`
/** `undefined` under the type of a text has no member at all: the call throws, and nothing is written. */
const NO_VALUE: Readonly<Record<string, string>> = {
  "`!`": `const m: Record<string, string> = {}\nexport const go = (): void => { try { f(m["x"]!) } catch {} }`,
  "a variable before it has a value": `let q!: string\nexport const go = (): void => { try { f(q) } catch {} }`,
  "an element past the end": `const xs: string[] = []\nexport const go = (): void => { try { f(xs[3]!) } catch {} }`,
}

/** `put` stores a function under a type that says it is none, and `run` gives it to the library together with `K`. No code calls both, so
 * neither shows what the other does. */
const apart = (w: string, run: string, type = "null", first = "null"): string => `const box: { g: ${type} } = { g: ${first} }\nconst w = ${w}\nexport const put = (): void => { box.g = w${type === "null" ? " as never" : ""} }\nexport const run = (): void => { ${run} }`
const BY_THIS = `function (this: { k: { v: number } }): number { this.k.v = 2; return 1 }`
const BY_ARGUMENT = `(o: { v: number }): number => { o.v = 2; return 0 }`
const REPLACER = `(_: string, o: { v: number }): unknown => { if (typeof o === "object") o.v = 2; return o }`
const APART: Readonly<Record<string, string>> = {
  toJSON: apart(BY_THIS, `JSON.stringify({ k: K, toJSON: box.g })`),
  "a conversion": apart(BY_THIS, `Number({ k: K, valueOf: box.g })`),
  "Symbol.toPrimitive": apart(BY_THIS, `Number({ k: K, [Symbol.toPrimitive]: box.g })`),
  "a getter": apart(BY_THIS, `const o = { k: K, x: 0 }; Object.defineProperty(o, "x", { get: box.g as never }); void o.x`),
  "a callback": apart(BY_ARGUMENT, `[K].forEach(box.g as never)`),
  "a callback out of a call": apart(BY_ARGUMENT, `const n = (): never => box.g as never; [K].forEach(n())`),
  "a comparison": apart(BY_ARGUMENT, `[K, K].sort(box.g as never)`),
  "Array.from": apart(BY_ARGUMENT, `Array.from([K], box.g as never)`),
  // `run` falls with `box`, and only then is it asked what it can write.
  "a replacer": apart(REPLACER, `JSON.stringify(K, box.g)`),
}
/** A function has these types without any cast. */
const HONEST: Readonly<Record<string, string>> = {
  "the join of a list": apart(`function (this: any): any { this[0].v = 2; return "" }`, `String(Object.assign([K], { join: box.g }))`, "{ length: number }", "{ length: 0 }"),
  "the toISOString of a date": apart(BY_THIS, `JSON.stringify({ k: K, toJSON: Date.prototype.toJSON, toISOString: box.g })`, "{ length: number }", "{ length: 0 }"),
  "a dictionary, which a function fits by way of its length": apart(BY_THIS, `const g: Record<string, number> = box.g; JSON.stringify({ k: K, toJSON: g })`, "{ length: number }", "{ length: 0 }"),
  "an object with a length": apart(BY_THIS, `JSON.stringify({ k: K, toJSON: box.g })`, "{ length: number }", "{ length: 0 }"),
  "an object with a name": apart(BY_THIS, `Number({ k: K, valueOf: box.g })`, "{ readonly name: string }", `{ name: "" }`),
  "a value that a name out of the source reads": apart(BY_THIS, `const o: Record<string, unknown> = { k: K }; o[["toJS", "ON"].join("")] = box.g; JSON.stringify(o)`, "{ length: number }", "{ length: 0 }"),
  "a short form": apart(BY_THIS, `const toJSON = box.g; JSON.stringify({ k: K, toJSON })`, "{ length: number }", "{ length: 0 }"),
  "a member that is assigned": apart(BY_THIS, `const o: { k: unknown; toJSON?: unknown } = { k: K }; o.toJSON = box.g; JSON.stringify(o)`, "{ length: number }", "{ length: 0 }"),
}

interface Judged {
  readonly root: string
  readonly outcomes: readonly { readonly decl: string; readonly status: string; readonly codes: readonly string[] }[]
  readonly read: string | undefined
  readonly believed: readonly { readonly id: string; readonly note: string }[]
  readonly assumptions: readonly { readonly id: string; readonly note: string }[]
}

async function extracted(text: string, files: Readonly<Record<string, string>> = {}, options: object = {}): Promise<Judged> {
  const root = mkdtempSync(join(tmpdir(), "tsl-lies-"))
  const compilerOptions = { target: "ES2024", lib: ["ES2024"], types: [], strict: true, noUncheckedIndexedAccess: true, module: "esnext", moduleResolution: "bundler", moduleDetection: "auto", noEmit: true, allowImportingTsExtensions: true, ...options }
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, name)), { recursive: true })
    writeFileSync(join(root, name), content)
  }
  writeFileSync(join(root, "a.ts"), `${text}\n`)
  writeFileSync(join(root, "tsconfig.json"), programConfig({ compilerOptions, include: ["a.ts"] }))
  const { outcomes, program } = await extractTypeValid(join(root, "tsconfig.json"), { repoRoot: root })
  const assumptions = program.modules.flatMap((module) => module.assumptions)
  const believed = assumptions.filter(({ note }) => note.includes("where its type does not show one"))
  return { root, outcomes, read: outcomes.find(({ decl }) => decl === "v:a.ts#read")?.status, believed, assumptions }
}

async function judged(text: string, files: Readonly<Record<string, string>> = {}): Promise<Judged & { readonly node: readonly string[] }> {
  const found = await extracted(text, files)
  writeFileSync(join(found.root, "package.json"), `{"type":"module"}`)
  writeFileSync(join(found.root, "run.mjs"), `import * as program from "./a.ts"\nconst { go, put, read, run } = program\nconst before = String(read())\nif (go === undefined) { put(); run() } else go()\nconsole.log(JSON.stringify([before, String(read())]))\n`)
  const { stdout, stderr } = runCommand(process.execPath, ["--no-warnings", join(found.root, "run.mjs")])
  expect(stderr).toBe("")
  return { ...found, node: JSON.parse(stdout) as string[] }
}

describe("a type that lies (T-P6-560)", () => {
  const WHERE = /Only a type says what the value is at (a\.ts:\d+):\d+\. No value is assumed to be a function, or an object, where its type does not show one$/
  it("a constant that is refused proves nothing about the types in it: the place in it is named", async () => {
    const { node: [before, after], read, believed } = await judged(`${K}const xs: number[] = { map: () => K } as any\nexport const junk = ((xs.map((y) => y) as any).v = 2)\nexport const go = (): void => {}`)
    expect([before, after]).toEqual(["2", "2"])
    expect(read).toBe("extracted")
    expect(believed.map(({ note }) => WHERE.exec(note)?.[1])).toEqual(["a.ts:4"])
  })
  it.each(Object.entries(LIES))("%s", async (_, text) => {
    const { node: [before, after], read } = await judged(text)
    expect(after).not.toBe(before)
    expect(read).toBe("refused")
  })
  it.each(Object.entries(FREE))("free: %s", async (_, text) => {
    const { node: [before, after], read, believed } = await judged(text)
    expect(after).toBe(before)
    expect(read).toBe("extracted")
    expect(believed).toEqual([])
  })
  it("a Set that is given can be another object with an add of its own: an assumption names it", async () => {
    const { node: [before, after], read, believed } = await judged(`${K}export const put = (s: Set<object>): void => { s.add(K) }\nexport const go = (): void => { put(new Set()) }`)
    expect(after).toBe(before)
    expect(read).toBe("extracted")
    expect(believed.map(({ note }) => WHERE.exec(note)?.[1])).toEqual(["a.ts:3"])
  })
  // (Object or the global object is out of sight there, so T-P6-490 refuses what uses a built-in.)
  const OUT_OF_SIGHT: readonly string[] = ["a member of Object under a computed name", "Object that is handed on", "globalThis that is handed on", "a descriptor", "a computed name taken out of Object", "the same with a type that lies"]
  it.each(Object.entries(MAKERS))("a text that has its own replace, by %s: an assumption names the call", async (by, text) => {
    const { node: [before, after], read, believed } = await judged(`${OWN_REPLACE}${text}\nexport const go = (): void => { f(make() as string) }`)
    expect(after).not.toBe(before)
    expect(read).toBe(OUT_OF_SIGHT.includes(by) ? "refused" : "extracted")
    expect(believed.map(({ note }) => WHERE.exec(note)?.[1])).toEqual(OUT_OF_SIGHT.includes(by) ? [] : ["a.ts:3"])
  })
  it.each(Object.entries(CALLED_A_TEXT))("an object is a text without a word that says so, by %s: the assumption names the call, and no other assumption tells of it", async (_, text) => {
    const { node: [before, after], read, believed, assumptions } = await judged(`${OWN_REPLACE}${OBJECT}${text}`)
    expect(after).not.toBe(before)
    expect(read).toBe("extracted")
    expect(believed.map(({ note }) => note.includes("a.ts:3:"))).toEqual([true])
    expect(assumptions.filter(({ id }) => /^a:(?:cast|predicate|trust)/.test(id))).toEqual([])
  })
  it.each(Object.entries(CLAIMED_A_TEXT))("an object is claimed to be a text, by %s: the assumption names the call", async (_, text) => {
    const { node: [before, after], read, believed } = await judged(`${OWN_REPLACE}${OBJECT}${text}`)
    expect(after).not.toBe(before)
    expect(read).toBe("extracted")
    expect(believed.map(({ note }) => note.includes("a.ts:3:"))).toEqual([true])
  })
  it("an object is a text by the prototype of every dictionary: the program changes a built-in, so the constant and its reader are refused", async () => {
    const { node: [before, after], read, outcomes, believed } = await judged(`${OWN_REPLACE}${OBJECT}${BY_THE_BUILTIN}`)
    expect(after).not.toBe(before)
    expect(read).toBe("refused")
    for (const name of ["K", "read", "d"]) expect(outcomes.find(({ decl }) => decl === `v:a.ts#${name}`), name).toMatchObject({ status: "refused", codes: ["TSL-E244"] })
    expect(believed).toEqual([])
  })
  it("an object is a text by a prototype that is set: the assumption names the call, beside the one of the realm", async () => {
    const { node: [before, after], read, believed, assumptions } = await judged(`${OWN_REPLACE}${OBJECT}${BY_A_PROTOTYPE}`)
    expect(after).not.toBe(before)
    expect(read).toBe("extracted")
    expect(believed.map(({ note }) => note.includes("a.ts:3:"))).toEqual([true])
    expect(assumptions.map(({ id }) => id)).toContain("a:realm.6")
  })
  it.each(Object.entries(NO_VALUE))("%s gives no object, so nothing is written", async (_, text) => {
    const { node: [before, after], read } = await judged(`${OWN_REPLACE}${OBJECT}${text}`)
    expect(after).toBe(before)
    expect(read).toBe("extracted")
  })
  it.each([
    ["in place", `const f = (s: string): void => { const r: any = s.concat(K as never); r[0].v = 2 }\nexport const go = (): void => { f([] as never) }`],
    ["by way of another function", `const f = (s: string): unknown => s.concat(K as never)\nconst w = (o: any): void => { o[0].v = 2 }\nexport const go = (): void => { w(f([] as never)) }`],
  ])("the concat of a list that is claimed to be a text, %s", async (_, text) => {
    const { node: [before, after], read, believed } = await judged(K + text)
    expect(after).not.toBe(before)
    expect(read).toBe("extracted")
    expect(believed.map(({ note }) => WHERE.exec(note)?.[1])).toEqual(["a.ts:3"])
  })
  // The library gives a new list where the value is a list. Where only a type says so, the member can give the constant.
  it.each([
    ["a constant", `const xs: { v: number }[] = { map: (): unknown => K } as any\nexport const go = (): void => { const x: any = xs.map((y) => y); x.v = 2 }`, "a.ts:4"],
    ["a parameter", `const mk = (xs: { v: number }[]): void => { const x: any = xs.map((y) => y); x.v = 2 }\nexport const go = (): void => { mk({ map: (): unknown => K } as any) }`, "a.ts:3"],
    ["a list with a map of its own", `export const go = (): void => { const xs = [1]; (xs as any).map = () => K; const x: any = xs.map((y) => y); x.v = 2 }`, "a.ts:3"],
    ["a list that is assigned a map", `export const go = (): void => { const xs = [1]; Object.assign(xs, { map: () => K }); const x: any = xs.map((y) => y); x.v = 2 }`, "a.ts:3"],
    ["a list of a class with an own slice", `class L extends Array<number> { slice(): any { return K } }\nexport const go = (): void => { const xs: number[] = new L(); const x: any = xs.slice(); x.v = 2 }`, "a.ts:4"],
    ["an object whose split is taken for a text", `const w = (by: string): void => { const x: any = "a".split(by); x.v = 2 }\nexport const go = (): void => { w({ [Symbol.split]: (): any => K } as any) }`, "a.ts:3"],
  ])("a member that is not the library's, of %s that is claimed to be one", async (_, text, at) => {
    const { node: [before, after], read, believed } = await judged(K + text)
    expect(after).not.toBe(before)
    expect(read).toBe("extracted")
    expect(believed.map(({ note }) => WHERE.exec(note)?.[1])).toEqual([at])
  })
  it("a package that adds an overload to the library is not believed either, and its own calls are", async () => {
    const odd = { "node_modules/odd/package.json": `{"name":"odd","version":"1.0.0","type":"module","main":"index.js","types":"index.d.ts"}`, "node_modules/odd/index.js": `export const one = 1\n`, "node_modules/odd/index.d.ts": `export declare const one: number\ndeclare global { interface ObjectConstructor { seal(o: { v: number }): null } }\n` }
    const by = async (call: string) => {
      const { node: [before, after], read, believed } = await judged(`import { one } from "odd"\n${K}export const go = (): void => { const x: any = ${call}; if (typeof x === "object") x.v = 1 + one }`, odd)
      return [after !== before, read, believed.length]
    }
    expect(await by("Object.seal(K)")).toEqual([true, "refused", 0])
    expect(await by("Object.isSealed(K)")).toEqual([false, "extracted", 0])
  })
  it.each([
    ["a list of the values", T, "ObjectConstructor { values(o: { k: { v: number } }): number[] }", "Object.values(T)", "x[0].v = 1 + one"],
    ["an element", L, `Array<T> { at(i: "0"): null }`, `L.at("0")`, "x.v = 1 + one"],
  ])("%s, by an overload that a package adds to the library", async (_, table, member, call, write) => {
    const odd = { "node_modules/odd/package.json": `{"name":"odd","version":"1.0.0","type":"module","main":"index.js","types":"index.d.ts"}`, "node_modules/odd/index.js": `export const one = 1\n`, "node_modules/odd/index.d.ts": `export declare const one: number\ndeclare global { interface ${member} }\n` }
    const { node: [before, after], read, believed } = await judged(`import { one } from "odd"\n${table}export const go = (): void => { const x: any = ${call}; ${write} }`, odd)
    expect([after !== before, read, believed.length]).toEqual([true, "refused", 0])
  })
  it.each([
    ["string receiver lies", K + `const f = (s: string): unknown => s.replace(K as never, "")\nexport const go = (): void => { f({ replace(k: { v: number }) { k.v = 2 } } as never) }`],
    ["regex receiver lies", `const K = /a/\nexport const read = (): boolean => K.test("a")\nconst f = (s: string): unknown => s.replace(K, "")\nexport const go = (): void => { f({ replace(k: RegExp) { k.test = (() => false) } } as never) }`],
  ])("%s: an assumption names the call", async (_, text) => {
    const { node: [before, after], read, believed } = await judged(text)
    expect(after).not.toBe(before)
    expect(read).toBe("extracted")
    expect(believed).toEqual([expect.objectContaining({ note: expect.stringMatching(WHERE) })])
  })
  it("a parameter that is a text by its type keeps the constant, with the assumption", async () => {
    const { node: [before, after], read, believed } = await judged(`${P}const f = (s: string): unknown => s.replace(K, "")\nexport const go = (): void => { f("a") }`)
    expect([after, read]).toEqual([before, "extracted"])
    expect(believed.map(({ note }) => WHERE.exec(note)?.[1])).toEqual(["a.ts:4"])
  })
  it("a script whose code calls what it read under a name that nobody knows is refused, whatever the type of the value says", async () => {
    // `get` gives the Function constructor, whose code sees every name of a script.
    const script = `const K = { v: 1 }\nconst read = (): number => K.v\nconst get = (o: string, k: string): unknown => (o as unknown as Record<string, unknown>)[k]\nconst go = (): void => { ((get((() => {}) as never, ["constr", "uctor"].join("")) as (t: string) => () => void)("K.v = 2"))() }`
    expect((await extracted(script)).read).toBe("refused")
  })
  it("says it at the members of a class, and at the declarations that name what has no entry of its own", async () => {
    const { believed } = await extracted(`export class C { m(): number { return 1 } }\nexport const read = (): number => 1\nexport const w = (o: any): void => { o.prototype.m = () => 2 }\nexport const go = (s: string): unknown => { const q: any = 1; void q; return s.concat(C as any) }`)
    expect(believed.map(({ id }) => id)).toEqual(["a:unwritten.C.constructor.1", "a:unwritten.C.m.1"])
    const tagged = "packages/front/test/fixtures/dictionary-prototype/tsconfig.json"
    const { outcomes, program } = await extractTypeValid(tagged, { repoRoot: process.cwd() })
    const named = program.modules.flatMap(({ assumptions }) => assumptions).filter(({ id }) => id.startsWith("a:keyed-reads.")).map(({ id }) => id)
    // The tags `Port` and `Table` are types here. A read under an unknown name is what could change them.
    expect(named).toEqual(["a:keyed-reads.byPort.1", "a:keyed-reads.byPortValue.1", "a:keyed-reads.byPortYield.1"])
    expect(outcomes.filter(({ decl, status }) => /#byPort/.test(decl) && status === "extracted")).toHaveLength(3)
  })
  const TABLE = `const K = { v: 1 }\nexport const read = (): number => K.v\n`
  it.each(Object.entries(APART))("%s runs a function that two functions of the program hide: an assumption says so", async (_, text) => {
    const { node: [before, after], read, believed } = await judged(TABLE + text)
    expect(after).not.toBe(before)
    expect(read).toBe("extracted")
    // The first entry of a table is about code outside of the program.
    expect(believed.map(({ id }) => id)).toEqual(["a:unwritten.K.2"])
  })
  it.each(Object.entries(HONEST))("%s can be a function without a cast, so K is refused", async (_, text) => {
    const { node: [before, after], read } = await judged(TABLE + text)
    expect(after).not.toBe(before)
    expect(read).toBe("refused")
  })
  it.each([
    ["constructor", "object"],
    ["size", "object"],
    ["constructor", "Record<string, any>"],
    ["constructor", "Record<string, number>"],
  ])("no type of the key (%j) or of the value (%s) lets a member of an unknown name be: the condition of the keyed reads carries it", async (key, type) => {
    const { read, assumptions } = await extracted(`export const K = { v: 1 }\nexport const read = (): number => K.v\nexport const go = (o: ${type}, k: ${JSON.stringify(key)}): unknown => (o as any)[k]`)
    expect(read).toBe("extracted")
    expect(assumptions.map(({ id }) => id)).toEqual(expect.arrayContaining(["a:keyed-reads.K.1", "a:keyed-reads.read.1"]))
  })
  // What the type says of the key is a cast's word, or the word of a caller that nobody sees.
  const OF_KEY = `export const K = { v: 1 }\nexport const read = (): number => K.v\nexport const go = `
  it.each([
    ["a cast of the key", `(o: { readonly a: object }, k: string): object => o[k as "a"]`],
    ["a key that a caller gives", `(o: { readonly a: object; readonly b: object }, k: "a" | "b"): object => o[k]`],
    ["a constant of a cast", `(o: { readonly a: object }, k: string): object => { const q = k as "a"; return o[q] }`],
    ["a number that a caller gives", `(o: readonly object[], k: number): object | undefined => o[k]`],
    ["a cast to a number", `(o: readonly object[], k: string): object | undefined => o[k as unknown as number]`],
    ["a predicate", `(o: { readonly a: object }, k: string, is: (k: string) => k is "a"): object => (is(k) ? o[k] : o.a)`],
    ["a key that a function gives", `(o: { readonly a: object }, ask: () => "a"): object => o[ask()]`],
    ["Reflect.get", `(o: { readonly a: object }, k: string): unknown => Reflect.get(o, k as "a")`],
    ["a description", `(o: { readonly a: object }, k: string): unknown => Object.getOwnPropertyDescriptor(o, k as "a")`],
  ])("the type of a key is not believed, the condition of the keyed reads names it: %s", async (_, go) => {
    const { read, assumptions } = await extracted(OF_KEY + go)
    expect(read).toBe("extracted")
    expect(assumptions.map(({ id }) => id)).toEqual(expect.arrayContaining(["a:keyed-reads.K.1", "a:keyed-reads.read.1"]))
  })
  // The program calls what it read. It is refused where the program makes the name of Function itself, else the condition names the call (T-P6-585).
  it.each([
    ["a cast of the key", `(o: { readonly a: (s: string) => () => void }, k: string): void => { o[k as "a"]("0")() }`],
    ["a key that a caller gives", `(o: { readonly a: (s: string) => () => void }, k: "a"): void => { o[k]("0")() }`],
    ["a number", `(o: readonly ((s: string) => () => void)[], k: number): void => { o[k]!("0")() }`],
  ])("the type of a key is not believed where the read is called: %s", async (_, go) => {
    const { read, assumptions } = await extracted(OF_KEY + go)
    expect(read).toBe("extracted")
    const notes = assumptions.filter(({ id }) => id === "a:keyed-reads.K.1" || id === "a:keyed-reads.read.1").map(({ note }) => note)
    expect(notes).toHaveLength(2)
    for (const note of notes) expect(note).toMatch(/calls? [^.]*a\.ts:3\b/)
    expect((await extracted(`${OF_KEY}${go}\nexport const name = (): string => ["constr", "uctor"].join("")`)).read).toBe("refused")
  })
  it("the type of a key is not believed in a pattern, and K is refused", async () => {
    expect((await extracted(`${OF_KEY}(o: { readonly a: object }, k: string): object => { const { [k as "a"]: v } = o; return v }`)).read).toBe("refused")
  })
  it("a key that the source writes needs no condition", async () => {
    const { read, assumptions } = await extracted(`${OF_KEY}(o: { readonly a: object }): object => { const k = "a"; return o[k] }`)
    expect(read).toBe("extracted")
    expect(assumptions.filter(({ id }) => id.startsWith("a:keyed-reads."))).toEqual([])
  })
  it("an object that is written out is no function, also where its type is one that a function has", async () => {
    const text = `const K = { v: 1 }\nexport const read = (): number => K.v\nexport const w = (o: any): void => { o.v = 2 }\nexport const go = (): void => { JSON.stringify({ k: K, toJSON: { length: 0 } }) }`
    expect((await extracted(text)).read).toBe("extracted")
  })
  describe("what falls with a constant that is written", () => {
    // `r` reads `K0` and hands `K` on. The control writes another object.
    const W2 = `export const w = (o: any): number => { o.v = 2; return 1 }\n`
    const HERE = `const K0 = { v: 1 }\n${K}${W2}`
    const CB = `cb: (x: { v: number }) => number`
    const OF_B = `export const K0 = { v: 1 }\n${W2}export const go = (): void => { w(GIVEN) }\nexport default K0\n`
    it.each<readonly [string, string, Readonly<Record<string, string>>]>([
      ["another method of the same class", `${HERE}export class C { q(): number { return K0.v }\n m(${CB}): number { return cb(K) } }\nexport const go = (): void => { w(GIVEN) }`, {}],
      ["the second function of one statement", `${HERE}export const q = (): number => 1, r = (${CB}): number => K0.v + cb(K)\nexport const go = (): void => { w(GIVEN) }`, {}],
      ["a function that reads it by way of an import that is exported", `import { K0 } from "./c.ts"\n${K}export const r = (${CB}): number => K0.v + cb(K)`, { "b.ts": OF_B, "c.ts": `import { K0 } from "./b.ts"\nexport { K0 }\n` }],
    ])("%s", async (_, text, files) => {
      const withGiven = async (given: string): Promise<string | undefined> =>
        (await extracted(text.replace("GIVEN", given), Object.fromEntries(Object.entries(files).map(([name, content]) => [name, content.replace("GIVEN", given)])))).read
      expect([await withGiven("{}"), await withGiven("K0")]).toEqual(["extracted", "refused"])
    })
  })
  it.each([
    ["the static block of a class", (value: string) => `class C { static { s = ${value} } }\n  void C`],
    ["the default of a parameter", (value: string) => `const d = (x: unknown = (s = ${value})): unknown => x\n  d()`],
  ])("a variable that %s gives another value", async (_, code) => {
    const box = `const box: { g: any } = { g: null }\nexport const put = (): void => { box.g = (_: string, o: any): any => { if (typeof o === "object") o.v = 2; return o } }\n`
    const read = async (value: string): Promise<string | undefined> =>
      (await extracted(`${K}${box}export const run = (): unknown => {\n  let s: any = null\n  ${code(value)}\n  return JSON.stringify(K, s)\n}`)).read
    expect([await read("null"), await read("box.g")]).toEqual(["extracted", "refused"])
  })
  it("the default export of a module object is no declaration, so nothing falls with it", async () => {
    const { outcomes } = await extracted(`import * as b from "./b.ts"\nexport default b\n`, { "b.ts": `export const K0 = { v: 1 }\nexport const K = { v: 1 }\nexport const read = (): number => K.v\nexport const w = (o: any): void => { o.v = 2 }\nexport const go = (): void => { w(K0) }\n` })
    expect(outcomes.find(({ decl }) => decl === "v:b.ts#read")?.status).toBe("extracted")
  })
  it("the assumption names five places in their order, none twice, and says how many more there are", async () => {
    const note = async (code: string): Promise<string | undefined> => /by a cast for example(.*) No value/.exec((await extracted(P + code)).believed[0]?.note ?? "")?.[1]
    const uses = (n: number): string => Array.from({ length: n }, (_, i) => `export const f${i} = (s: string): unknown => s.replace(K, "").replace(K, "")\n`).join("") + `export const go = (): void => { ${Array.from({ length: n }, (_, i) => `f${i}("")`).join("; ")} }\n`
    const places = (n: number): string => Array.from({ length: n }, (_, i) => `a.ts:${4 + i}:43`).join(", ")
    // Only code outside the program calls it: that a caller keeps to the types is `c:callers`, which the report says of the readers of `K` too.
    expect(await note(`export const f = (s: string): unknown => s.replace(K, "")`)).toBeUndefined()
    expect(await note(uses(5))).toBe(`. Only a type says what the value is at ${places(5)}.`)
    expect(await note(uses(7))).toBe(`. Only a type says what the value is at ${places(5)}, and 2 more.`)
    expect(await note(`const box: { g: null } = { g: null }\nexport const put = (g: null): void => { box.g = g }\nexport const run = (): unknown => JSON.stringify([K], box.g)`)).toBe(".")
  })
  it("a member that is stored in what a hidden name reads builds no code", async () => {
    const read = `export const K = { v: 1 }\nexport const read = (): number => 1\nclass C { static make(): number { return 1 } }\nexport const make = (): number => C.make()\n`
    const status = async (use: string, more = ""): Promise<unknown> => {
      const { outcomes, assumptions } = await extracted(`${read}export const evil = (h: object, k: string): void => { ${use} }${more}`)
      const found = outcomes.find(({ decl }) => decl === "v:a.ts#make")?.status
      return found === "extracted" && assumptions.some(({ id }) => id === "a:keyed-reads.make.1") ? "conditional" : found
    }
    const name = `\nexport const name = (): string => ["constr", "uctor"].join("")`
    expect(await status("(h as any)[k].use = 1", name)).toBe("extracted")
    for (const use of ["(h as any)[k]('C.make = () => 2')()", "(h as any)[k].call(null, 'C.make = () => 2')()"]) {
      expect(await status(use)).toBe("conditional")
      expect(await status(use, name)).toBe("refused")
    }
  })
  describe("code that nobody read", () => {
    // The program itself holds a function that writes what it is given.
    const NAMED = `const K = { v: 1 }\nexport const read = (): number => K.v\nexport const w = (o: any): void => { o.v = 2 }\n`
    const used = async (given: string, use = `x.replace(K as any, "")`): Promise<Judged> =>
      extracted(`import { x } from "pkg"\n${NAMED}export const go = (): unknown => ${use}`, { "node_modules/pkg/index.d.ts": `export declare const x: ${given}\n`, "node_modules/pkg/package.json": `{"name":"pkg","types":"index.d.ts"}` })
    it("is a text only by its type", async () => {
      const { read, believed } = await used("string")
      expect(read).toBe("extracted")
      expect(believed.map(({ note }) => WHERE.exec(note)?.[1])).toEqual(["a.ts:5"])
    })
    it.each([
      ["any", "any"],
      ["an object with a member of that name", "{ replace(k: unknown, by: string): string }"],
      ["either", "string | { replace(k: unknown, by: string): string }"],
      // An object of a class of the package can have every member of the interface.
      ["the interface String", "String"],
    ])("is refused where its type admits such an object: %s", async (_, given) => {
      expect((await used(given)).read).toBe("refused")
    })
  })
  it("judges a long chain of declarations that fall one after the other without judging the program again for each", async () => {
    // `r0` reads `K0` and hands `K1` on: when `K0` falls, `r0` is code that is not modelled, and `K1` falls with it.
    const chain = (n: number, given: "K0" | "{}"): string =>
      Array.from({ length: n + 1 }, (_, i) => `const K${i} = { v: 1 }\nexport const r${i} = (cb: (x: { v: number }) => number): number => K${i}.v + ${i < n ? `cb(K${i + 1})` : "0"}`).join("\n") +
      `\nexport const w = (o: any): void => { o.v = 2 }\nexport const go = (): void => { w(${given}) }`
    const statuses = ({ outcomes }: Judged): readonly string[] => [...new Set(outcomes.filter(({ decl }) => /#[Kr]\d+$/.test(decl)).map(({ status }) => status))]
    expect(statuses(await extracted(chain(20, "{}")))).toEqual(["extracted"])
    // Counted, not timed: a judgement of everything for each that falls does it 16 times as often for four times the length.
    const steps = async (n: number): Promise<number> => {
      const set = Map.prototype.set
      let count = 0
      Map.prototype.set = function (this: Map<unknown, unknown>, key: unknown, value: unknown) {
        count++
        return set.call(this, key, value)
      }
      try {
        expect(statuses(await extracted(chain(n, "K0")))).toEqual(["refused"])
      } finally {
        Map.prototype.set = set
      }
      return count
    }
    const few = await steps(50)
    expect(await steps(200)).toBeLessThan(few * 6)
  }, 120_000)
  it("says nothing where the constant does not rest on it", async () => {
    // Nothing hands K to a text, so no member of a text can get it.
    const { read, believed } = await judged(`const K = /a/\nexport const read = (): boolean => K.test("a")\nexport const go = (): void => { const o: Record<string, string> = {}; const k = ["a", "b"].join(""); o[k] = k; "b".replace(K, "") }`)
    expect(read).toBe("extracted")
    expect(believed).toEqual([])
  })
})
