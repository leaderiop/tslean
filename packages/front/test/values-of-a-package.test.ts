import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { programConfig } from "./support/program-config.ts"
import { runCommand } from "../../../tests/support/run-command.mjs"

/** T-P6-498: what the filter for calls in sight says of values that a package is given and gives (`lower/visible-calls.ts`). What a package does
 * with a value is EL-COMP-007 §9's to say. What it gives back is shown by nothing, so a call of it with what can become a text is one in sight. */

const OPTIONS = { target: "ESNext", lib: ["ESNext", "DOM"], strict: true, module: "ESNext", moduleResolution: "bundler", noEmit: true, allowImportingTsExtensions: true, types: [] }

const PACKAGE_JS = `export const get = (o, path) => path.split(".").reduce((v, k) => v[k], o)
export const property = (path) => (o) => get(o, path)
export { mapValues as anew }
export const mapValues = (o, k) => Object.fromEntries(Object.entries(o).map(([name, v]) => [name, v[k]]))
let kept
export const register = (v) => { kept = v }
export const last = () => kept
export let size = 5
export const setSize = (v) => { size = v }
export const make = () => { const xs = []; return { add(v) { xs.push(v); return this }, take: () => xs.pop(), each(f) { for (const x of xs) f(x) } } }
export const ref = (value) => ({ value, more: value })
export const identity = (v) => v
export const constant = (f) => () => f()
export const pipe = (v, ...fs) => fs.reduce((a, f) => f(a), v)
export const map = (v, f) => f(v)
export const effect = (v) => ({ *[Symbol.iterator]() { return v } })
export const Tagged = () => class { constructor(fields) { Object.assign(this, fields) } }
export const Service = () => (id) => class { static id = id }
export const loose = { map: (f, x) => f(x), last: () => kept }
export const list = (v) => [v]
export const items = []
export const later = (v) => Promise.resolve(v)
export const bag = (v) => ({ all: [v], one: v })
export const own = () => ({ map: (f) => f })
export const tag = (s) => s.length
export const tool = last, held = last, either = last, maybe = last, got = last, ready = last, table = last, runner = last, symbolic = last
export const picker = () => ({ pick: (o, name, text) => o[name](text) })
export const plain = () => ({ use: (x) => x })
export const give = (f) => f(kept)
const wrap = (v) => ({ t: v })
export const fill = (...given) => (given.length > 1 ? { value: (x) => x } : (x) => ({ value: given[0] }))
export { last as kept, last as bounded, last as both, last as indexed, last as chosen, last as inferred, last as mapped, last as mappedList, last as orElse, last as thunk, last as either2, last as open, last as cell, last as inNs, last as inSelf, last as virt, last as virt2, last as undeclared, last as undeclared2, last as either3, last as many, last as anyMany, last as more, last as solo, last as eitherFn, last as registered, wrap as holder, last as global }
export const chunk = (v) => [v]
export const brand = (name) => (v) => v
export const pattern = (r) => r
export const schema = { check() { return this }, with() { return this }, pipe(f) { return f(this) } }
export const text = (v) => v
export const typed = (o, a, b) => o[a][b]
export const lib = { bind: (f) => f }
export class Box { constructor(v) { this.v = v } get() { return this.v } }
`
const PACKAGE_TYPES = `export interface Fn { (...args: unknown[]): unknown; new (...args: unknown[]): object }
export interface Bag { add(v: unknown): Bag; take(): Fn; each(f: (x: Fn) => void): void }
export interface Ref { readonly value: Fn }
export declare const get: (o: object, path: string) => Fn
export declare const property: (path: string) => (o: object) => Fn
export declare const anew: (o: Tool, k: string) => Tool
export declare const mapValues: <T extends object>(o: T, k: string) => T
export declare const register: (v: unknown) => void
export declare const last: () => Fn
export declare const size = 5
export declare const setSize: (v: unknown) => void
export declare const make: () => Bag
export declare const ref: (v: unknown) => Ref
export declare const identity: <A>(v: A) => A
export declare const constant: (f: () => unknown) => Fn
export declare const pipe: (v: unknown, ...fs: ((x: never) => unknown)[]) => Fn
export declare const map: <A, B>(v: A, f: (x: A) => B) => B
export declare const effect: <A>(v: A) => { [Symbol.iterator](): Iterator<never, A> }
export declare const Tagged: () => new (fields: { readonly a: number }) => { readonly a: number }
export declare const Service: () => (id: string) => new () => object
export declare const loose: any
export declare const list: <A>(v: A) => A[]
export declare const items: string[]
export declare const later: <A>(v: A) => Promise<A>
export declare const bag: <A>(v: A) => { all: A[]; one: A }
export interface Own { map(f: (...args: any[]) => unknown): unknown }
export declare const own: () => Own
export declare const tag: (s: TemplateStringsArray) => number
export interface Tool { use(x: string): Fn }
export interface Held { readonly use: (x: string) => Fn }
export declare class Got { get use(): (x: string) => Fn }
export interface Runner { (x: string): Fn; call(self: null, x: string): Fn; apply(self: null, xs: string[]): Fn; bind(self: null, x: string): () => Fn }
export declare const tool: () => Tool
export declare const plain: () => Tool
export declare const held: () => Held
export declare const either: () => Tool | Held
export declare const maybe: () => { use?(x: string): Fn }
export declare const got: () => Got
export declare const ready: () => { [K in keyof Tool]: Tool[K] }
export declare const table: () => { [name: string]: (x: string) => Fn }
export declare const runner: () => Runner
export declare const symbolic: () => { [Symbol.iterator](x: string): Fn }
export declare const picker: () => { pick(o: unknown, name: string, text: string): Fn }
export interface Schema<A> { check(p: RegExp): this; with(f: unknown): this; pipe<B>(f: (s: Schema<A>) => B): B }
export declare const schema: Schema<string>
export interface Cell { value(x: unknown): unknown }
export interface Chunk<A> { map<B>(f: (x: A) => B): Chunk<B> }
export declare const kept: <A>() => A
export declare const bounded: <A extends Cell>() => A
export declare const both: <A extends Cell>() => A & { readonly more: number }
export declare const indexed: <A extends { readonly t: Cell }>() => A["t"]
export declare const chosen: <A extends Cell>() => A extends string ? Cell : A
export declare const inferred: <A extends Cell>() => NoInfer<A>
export declare const mapped: <A extends Cell>() => { [K in keyof A]: A[K] }
export declare const mappedList: <A extends Chunk<string>>() => { [K in keyof A]: A[K] }
export declare const holder: <A extends Cell>(v: unknown) => { readonly t: A }
export declare const orElse: <A extends Cell>() => Cell | A
export declare const thunk: <A extends () => Cell>() => A
export declare const either2: () => (() => Cell) | { readonly call: (at: null) => Fn }
declare global { interface PkgRegister {} }
export declare const global: () => PkgRegister extends { readonly cell: infer C } ? C : Fn
export interface Register {}
export declare namespace Reg { const own: 1 }
export declare const inNs: () => typeof Reg extends { readonly cell: infer C } ? C : Fn
export declare const inSelf: () => typeof import("pkg") extends { readonly cellX: infer C } ? C : Fn
import type { Conf } from "virtual:conf"
export declare const virt: () => Conf extends { readonly cell: infer C } ? C : Fn
export declare const virt2: () => Conf["cell"]
export declare const undeclared: () => ProjectConf extends { readonly cell: infer C } ? C : Fn
export declare const undeclared2: () => ProjectConf["cell"]
export declare const registered: () => Register extends { readonly cell: infer C } ? C : Fn
export declare const cell: () => Cell
export declare const many: { (...xs: number[]): Ref; (a: number, b: number): Cell }
export declare const anyMany: { <A extends readonly unknown[]>(...args: A): Ref; (a: number, b: number): Cell }
export declare const more: { (a: number, b: number): Ref; (a: number): Cell }
export declare function solo(n: number): Ref
export declare const eitherFn: () => ((v: number) => Ref) | ((a: number, b: number) => Cell)
export declare const either3: { (): Fn; (v: unknown): Cell }
export declare const fill: { (v: unknown): (x: unknown) => Ref; (v: unknown, x: unknown): Cell }
export declare function open(n: number): Cell
export declare const chunk: <A>(v: A) => Chunk<A>
export declare const typed: (o: object, a: string, b: string) => (s: string) => unknown
export declare const lib: { bind(f: Fn): Fn }
export declare const give: (f: (x: any) => unknown) => unknown
export declare const pattern: (r: RegExp) => RegExp
export declare const brand: <N extends string>(name: N) => (s: Schema<string>) => Schema<N>
export declare const text: (v: string) => string
export declare class Box<A> { constructor(v: A); readonly v: A; get(): A }
`

/** `F` is Function, by a read that the entry lists. */
const F = "(h as unknown as DD)[c]![c]!"
/** It names no `toString`: a program that does shows of no function by its name which text it has. */
const RUN = 'void `${Object.fromEntries([[["to", "String"].join(""), f]]) as any}`'
const program = (body: string, imports = 'import * as pkg from "pkg"'): string => `${imports}
export const S: { readonly v: number } = { v: 1 }
export const read = (): number => S.v
type Fn = (...args: any[]) => any
type DD = { [k: string]: { [k: string]: Fn } }
interface Gateway { readonly charge: (id: string, amount?: number) => unknown }
class C { readonly v: number; constructor(v: number) { this.v = v } }
const h = new C(1)
const c: string = ["con", "structor"].join("")
export const evil = (at: string): void => { const code = "imp" + "ort(" + JSON.stringify(at) + ").then((m) => { m.S.v = 2 })"; let f: any; ${body}; ${RUN} }
`
const runs = (generator: string): string => `(function* (): Generator<never, void> { ${generator} })().next()`

/** A text that runs as the body of a function too, which has it among its parameters. */
const LISTED = 'const cm = "x=" + code + "//"'
/** A text for a function that a promise calls, where no `import` has an answer. */
const LATER = `const ct = "process.getBuiltinModule('module').createRequire(" + JSON.stringify(at) + ")(new URL(" + JSON.stringify(at) + ").pathname).S.v = 2"`

/** The package keeps an object with Function under a name of a method, stored as the look for calls does not see it. */
const KEPT = `pkg.register(Object.fromEntries([["use", ${F}]]))`

/** Each changes `S` in Node. */
const ATTACKS: Readonly<Record<string, string>> = {
  // What a package gives is not shown, whatever it is given.
  "a member by a name in a text": `f = pkg.get(C, "constructor")(code); void [${F}]`,
  "a member by a path in a text": `f = pkg.get(h, "constructor.constructor")(code); void [${F}]`,
  "a member by a function that the package makes": `f = pkg.property("constructor.constructor")(h)(code); void [${F}]`,
  "a value that the package gives back": `f = pkg.identity(${F})(code)`,
  // The receiver, the calls of a chain before, and what a callback holds.
  "a value that the package keeps": `pkg.register(${F}); f = pkg.last()(code)`,
  "a value that an object of the package keeps": `const m = pkg.make(); m.add(${F}); f = m.take()(code)`,
  "a value given earlier in a chain": `f = pkg.make().add(${F}).take()(code)`,
  "a value that a callback answers": `f = pkg.pipe(1, () => ${F})(code)`,
  "a value that a callback has from around it": `const held = ${F}; f = pkg.pipe(1, () => held)(code)`,
  // A function of the project calls what the package hands it.
  "a callback in place": `f = pkg.map(${F}, (g) => g(code))`,
  "a callback by its name": `const go = (g: Fn): unknown => g(code); f = pkg.map(${F}, go)`,
  "a callback that hands it to another function": `const go = (g: Fn): unknown => g(code); f = pkg.map(${F}, (g) => go(g))`,
  "a callback of a method of the package": `pkg.make().add(${F}).each((g) => { f = g(code) })`,
  "what yield* gives": runs(`const g = yield* pkg.effect(${F}); f = g(code)`),
  "a member of it that the package declares": runs(`const r = yield* pkg.effect(pkg.ref(${F})); f = r.value(code)`),
  "a member of a parameter that the package declares": `f = pkg.map(pkg.ref(${F}), (r) => r.value(code))`,
  "a member of a parameter by a pattern": `f = pkg.map(pkg.ref(${F}), ({ value }) => value(code))`,
  "a member of a parameter by an assignment": `const go = (r: pkg.Ref): unknown => { let value: any; ({ value } = r); return value(code) }; f = pkg.map(pkg.ref(${F}), go)`,
  "an object of the project that the package makes anew": runs(`const own: Gateway = { charge: C as unknown as Gateway["charge"] }; const gw = yield* pkg.effect(pkg.mapValues(own, "constructor")); f = gw.charge(code); void [${F}]`),
  // A list or a promise that a package made calls its callback itself. `map` calls Function(text, 0, list).
  "a callback of a list": `${LISTED}; f = pkg.list(cm).map(${F})[0]`,
  "a callback of a list in a const": `${LISTED}; const xs = pkg.list(cm); f = xs.map(${F})[0]`,
  "a callback of a list, by its name": `${LISTED}; const g = ${F}; f = pkg.list(cm).flatMap(g)[0]`,
  "a callback of a list in a member": `${LISTED}; f = pkg.bag(cm).all.map(${F})[0]`,
  "a callback of a list that yield* gives": runs(`${LISTED}; const xs = yield* pkg.effect([cm]); f = xs.map(${F})[0]`),
  "a callback of a list that a callback is given": `${LISTED}; pkg.map([cm], (xs) => { f = xs.map(${F})[0] })`,
  "a callback of a list that the package exports": `${LISTED}; pkg.items.push(cm); f = pkg.items.map(${F})[0]`,
  "a callback of a list said to be of the package": `${LISTED}; const xs: pkg.Own = pkg.list(cm) as any; f = (xs.map(${F}) as any)[0]`,
  "a callback of a list said to be of the package, at a parameter": `${LISTED}; pkg.map(pkg.list(cm), ((xs: pkg.Own) => { f = (xs.map(${F}) as any)[0] }) as any)`,
  "a callback of a promise": `${LATER}; void pkg.later(ct).then(${F}).then((x: any) => { void \`\${{ toString: x } as any}\` })`,
  "a callback of a promise in a const": `${LATER}; const p = pkg.later(ct); void p.then(${F}).then((x: any) => { void \`\${{ toString: x } as any}\` })`,
  // A method that the package declares is its code, and nothing else is: not where a cast says so (`KEPT` hides from the look for calls).
  "a method, of a value that a cast says": `${KEPT}; f = (pkg.last() as unknown as pkg.Tool).use(code)`,
  "a method, of a const that a cast says": `${KEPT}; const t = pkg.last() as unknown as pkg.Tool; f = t.use(code)`,
  "a method, of a const with a type": `${KEPT}; const t: pkg.Tool = pkg.last() as any; f = t.use(code)`,
  "a method, of what a cast argument types": `${KEPT}; f = pkg.identity(pkg.last() as unknown as pkg.Tool).use(code)`,
  "a method, of a parameter with a type": `${KEPT}; f = pkg.map(pkg.last() as any, (t: pkg.Tool) => t.use(code))`,
  "a method, of a parameter with a type, where no cast stands": `${KEPT}; f = pkg.give((t: pkg.Tool) => t.use(code))`,
  "a method, of a parameter that a cast types": `${KEPT}; f = pkg.map(pkg.last(), ((t) => t.use(code)) as (t: pkg.Tool) => unknown as any)`,
  "a method, of a value that satisfies": `${KEPT}; f = (pkg.last() as unknown as pkg.Tool satisfies pkg.Tool).use(code)`,
  // The project says the type one step before, and the instance of a generic signature carries it on.
  "a method, of a const with a type that a call hands on": `const t: pkg.Cell = pkg.ref(${F}) as any; f = pkg.identity(t).value(code)`,
  "a method, of a cast that a call hands on": `const t = pkg.ref(${F}) as unknown as pkg.Cell; f = pkg.identity(t).value(code)`,
  "a method, of a function with a type that a call hands on": `const mk = (): pkg.Cell => pkg.ref(${F}) as any; f = pkg.identity(mk()).value(code)`,
  "a method, of what a callback is given with a type": `const t: pkg.Cell = pkg.ref(${F}) as any; f = pkg.map(t, (x) => x.value(code))`,
  "a method, of what yield* gives with a type": runs(`const t: pkg.Cell = pkg.ref(${F}) as any; const x = yield* pkg.effect(t); f = x.value(code)`),
  "a method, of what a class of the package holds with a type": `const t: pkg.Cell = pkg.ref(${F}) as any; f = new pkg.Box(t).get().value(code)`,
  "a method, of a member with a type": `const t: pkg.Cell = pkg.ref(${F}) as any; f = pkg.bag(t).one.value(code)`,
  "a method, of a type that the place asks for": `pkg.register(pkg.ref(${F})); const t: pkg.Cell = pkg.kept(); f = t.value(code)`,
  "a method, of a type argument": `pkg.register(pkg.ref(${F})); f = pkg.kept<pkg.Cell>().value(code)`,
  "a method, of a type argument that a constraint bounds": `pkg.register(pkg.ref(${F})); f = pkg.bounded<pkg.Cell>().value(code)`,
  "a method, of a type argument beside another type": `pkg.register(pkg.ref(${F})); f = pkg.both<pkg.Cell>().value(code)`,
  "a method, of an indexed access of a type argument": `pkg.register(pkg.ref(${F})); f = pkg.indexed<{ t: pkg.Cell }>().value(code)`,
  "a method, of a conditional type of a type argument": `pkg.register(pkg.ref(${F})); f = pkg.chosen<pkg.Cell>().value(code)`,
  "a method, of a type that is not inferred of a type argument": `pkg.register(pkg.ref(${F})); f = pkg.inferred<pkg.Cell>().value(code)`,
  "a method, of a mapped type of a type argument": `pkg.register(pkg.ref(${F})); f = pkg.mapped<pkg.Cell>().value(code)`,
  "a callback of a list that a call hands on as the package's": `${LISTED}; const xs = [cm] as unknown as pkg.Chunk<string>; f = (pkg.identity(xs).map(${F}) as any)[0]`,
  "a callback of a list that a type argument says is the package's": `${LISTED}; pkg.register([cm]); f = (pkg.kept<pkg.Chunk<string>>().map(${F}) as any)[0]`,
  "a callback of a list that a mapped type says is the package's": `${LISTED}; pkg.register([cm]); f = (pkg.mappedList<pkg.Chunk<string>>().map(${F}) as any)[0]`,
  "a method, of a member that is a type argument": `f = pkg.holder<pkg.Cell>(pkg.ref(${F})).t.value(code)`,
  "a method, of a function that is given a list which can be empty": `pkg.register(pkg.ref(${F})); const none: [] | [number] = []; f = pkg.either3(...(none as unknown as [number])).value(code)`,
  "a method, of a function that takes any number of arguments": `pkg.register(pkg.ref(${F})); f = pkg.many(1, 2).value(code)`,
  "a method, of a function that takes any arguments of a type argument": `pkg.register(pkg.ref(${F})); f = pkg.anyMany(1, 2).value(code)`,
  "a method, of a function that is given one argument and a list": `pkg.register(pkg.ref(${F})); const two: readonly [] | readonly [number] = [2]; f = pkg.more(1, ...(two as readonly [number])).value(code)`,
  "a method, of a function that a cast gives a signature": `pkg.register(pkg.ref(${F})); f = (pkg.solo as unknown as (a: number, b: number) => pkg.Cell)(1, 2).value(code)`,
  "a method, of a function that a cast gives more places": `pkg.register(pkg.ref(${F})); f = (pkg.either3 as unknown as (a: number, b: number) => pkg.Cell)(1, 2).value(code)`,
  "a method, of a function that is any, with more arguments than it has places": `pkg.register(pkg.ref(${F})); f = (pkg.either3 as any)(1, 2, 3).value(code)`,
  "a method, of a function in a const with a signature": `pkg.register(pkg.ref(${F})); const g: (a: number, b: number) => pkg.Cell = pkg.solo as any; f = g(1, 2).value(code)`,
  "a method, of one function of two": `pkg.register(pkg.ref(${F})); f = (at === "" ? pkg.fill : (pkg.solo as any as typeof pkg.fill))(1, 2).value(code)`,
  "a method, of a union of functions, one with no place for the arguments": `pkg.register(() => pkg.ref(${F})); f = pkg.eitherFn()(1, 2).value(code)`,
  "a method, of a function that takes its arguments one by one": `f = pkg.fill(${F})(1).value(code)`,
  "a method, of a union with a type argument": `pkg.register(pkg.ref(${F})); f = pkg.orElse<pkg.Cell>().value(code)`,
  "a method, of what a type argument gives": `pkg.register(() => pkg.ref(${F})); f = pkg.thunk<() => pkg.Cell>()().value(code)`,
  "a method, of what one part of a union gives": `pkg.register(() => pkg.ref(${F})); const r = pkg.either2(); if (typeof r === "function") f = r().value(code)`,
  "a method, of a variable that is given another value": `let t = pkg.cell(); t = pkg.ref(${F}) as any; f = t.value(code)`,
  // Every declaration, of each type that the value can have, is a method.
  "a property with a function type": `${KEPT}; f = pkg.held().use(code)`,
  "a property of one type of a union": `${KEPT}; f = pkg.either().use(code)`,
  "an optional method": `${KEPT}; f = pkg.maybe().use!(code)`,
  "a get accessor": `${KEPT}; f = pkg.got().use(code)`,
  "a member of a mapped type": `${KEPT}; f = pkg.ready().use(code)`,
  "a member of an index type": `${KEPT}; f = pkg.table().use!(code)`,
  // What runs a function is no method of the package, also where that declares it.
  "call, declared by the package": `pkg.register(${F}); f = pkg.runner().call(null, code)`,
  "apply, declared by the package": `pkg.register(${F}); f = pkg.runner().apply(null, [code])`,
  "bind, declared by the package": `pkg.register(${F}); f = pkg.runner().bind(null, code)()`,
  "bind, declared by the package, which gets what it makes": `${LISTED}; pkg.register(${F}); f = pkg.map(1, pkg.runner().bind(null, cm) as () => unknown)`,
  "bind of the read itself, given to the package": `${LISTED}; f = pkg.map(1, ${F}.bind(null, cm) as () => unknown)`,
  "a method under a symbol": `pkg.register(Object.fromEntries([[Symbol.iterator, ${F}]])); f = pkg.symbolic()[Symbol.iterator](code)`,
  // It is not followed when it is read under a key, or taken off its object.
  "a method, of what a generic function makes of its argument": `f = pkg.mapValues(pkg.plain(), c).use(code); void [${F}]`,
  // A template without a hole names a member as a text does.
  "a member that is defined by a template": `const o = { run: (x: string): unknown => x }; Object.defineProperty(o, \`run\`, { value: ${F} }); f = o.run(code)`,
  "an argument of a method that is called by a template": `const o = { run(g: (x: string) => unknown): unknown { return g(code) } }; f = o[\`run\`](${F})`,
  "a member that is set by a template": `const o = { run: (x: string): unknown => x }; Reflect.set(o, \`run\`, ${F}); f = o.run(code)`,
  "a method by its name in a text": `${KEPT}; f = pkg.tool()["use"](code)`,
  "a method by a pattern": `${KEPT}; const { use } = pkg.tool(); f = use(code)`,
  "a method, run by call": `${KEPT}; f = pkg.tool().use.call(null, code)`,
  "a method in a const": `${KEPT}; const use = pkg.tool().use; f = use(code)`,
  "a method that is asked for Function": `f = pkg.picker().pick(C, "constructor", code); void [${F}]`,
  "a method, where the project stores what nothing shows": `pkg.register({ use: ${F} }); f = pkg.tool().use(code)`,
  // The other forms of a call.
  "new": `pkg.register(${F}); f = new (pkg.last())(code)`,
  "a class that extends it": `pkg.register(${F}); class E extends pkg.last() { constructor() { super(code) } }; f = new E()`,
  "a class that extends it, and has no constructor": `pkg.register(${F}); class E extends pkg.last() {}; f = new E(code)`,
  "call": `pkg.register(${F}); f = pkg.last().call(null, code)`,
  "apply": `pkg.register(${F}); f = pkg.last().apply(null, [code])`,
  "Reflect.apply": `pkg.register(${F}); f = Reflect.apply(pkg.last(), null, [code])`,
  "bind": `pkg.register(${F}); f = pkg.last().bind(null, code)()`,
  "what bind gives, in a const": `const v = pkg.typed(h, c, c).bind(null); f = v(code); void [${F}]`,
  "what bind gives, called at once": `f = pkg.typed(h, c, c).bind(null)(code); void [${F}]`,
  "a bind of an object of the package": `f = pkg.lib.bind(${F} as any)(code)`,
  "a bind of an object of the package, any": `f = (pkg.lib as any).bind(${F})(code)`,
  // What becomes the text.
  "a text said to be a number": `pkg.register(${F}); f = pkg.last()(code as unknown as number)`,
  "an object with a toString": `pkg.register(${F}); f = pkg.last()({ toString: () => code })`,
  "an object with a toString by a spread": `pkg.register(${F}); const o = { toString: () => code }; f = pkg.last()({ ...o })`,
  "an object with a computed name": `pkg.register(${F}); f = pkg.last()({ ["to" + "String"]: () => code })`,
  "a list": `pkg.register(${F}); f = pkg.last()([code])`,
  "a list spread out": `pkg.register(${F}); f = pkg.last()(...[code])`,
  "a function with a toString": `pkg.register(${F}); const t = Object.assign((): number => 1, { toString: (): string => code }); f = pkg.last()(t)`,
  "a function given a toString": `pkg.register(${F}); const g = (): number => 1; (g as any).toString = () => code; f = pkg.last()(g)`,
  "a function given a toString by assign": `pkg.register(${F}); const g = (): number => 1; Object.assign(g, { toString: () => code }); f = pkg.last()(g)`,
  "a function given a toString by its definition": `pkg.register(${F}); const g = (): number => 1; Object.defineProperty(g, "toString", { value: () => code }); f = pkg.last()(g)`,
  "a function given a primitive": `pkg.register(${F}); const g = (): number => 1; (g as any)[Symbol.toPrimitive] = () => code; f = pkg.last()(g)`,
  "a function given another prototype": `pkg.register(${F}); const g = (): number => 1; Object.setPrototypeOf(g, { [["to", "String"].join("")]: () => code }); f = pkg.last()(g)`,
  "an object in a const given a toString": `pkg.register(${F}); const o = {}; (o as any).toString = () => code; f = pkg.last()(o)`,
  "a function whose type hides its toString": `pkg.register(${F}); const g: () => number = Object.assign((): number => 1, { toString: (): string => code }); f = pkg.last()(g)`,
  "a function given a text by a template": `pkg.register(${F}); const g = (): number => 1; (g as any)[\`toString\`] = () => code; f = pkg.last()(g)`,
  "a function given a text by a joined name": `pkg.register(${F}); const g = (): number => 1; (g as any)["to" + "String"] = () => code; f = pkg.last()(g)`,
  "an object given a text by a template": `pkg.register(${F}); const o = { a: 1 }; (o as any)[\`toString\`] = () => code; f = pkg.last()(o)`,
  "a function that is assigned again": `pkg.register(${F}); \n // @ts-ignore\n g = code; f = pkg.last()(g); function g(): number { return 1 }`,
  "an object in place with a text by a template": `pkg.register(${F}); f = pkg.last()({ [\`toString\`]: () => code })`,
  "a text said to be a number, in a const": `pkg.register(${F}); const n = code as unknown as number; f = pkg.last()(n)`,
  "a text read as a number": `pkg.register(${F}); const n: number = JSON.parse(JSON.stringify(code)); f = pkg.last()(n)`,
  "a text said to be a number, in a field": `pkg.register(${F}); const x: any = code; const o: { n: number } = { n: x }; f = pkg.last()(o.n)`,
  "a text said to be a number, at a parameter": `pkg.register(${F}); const go = (n: number): unknown => pkg.last()(n); f = go(code as any)`,
  "a text joined": `pkg.register(${F}); const n: number = (code + "//") as any; f = pkg.last()(n + 0)`,
  "a text chosen": `pkg.register(${F}); const n: number = code as any; f = pkg.last()(n || 1)`,
}

/** The name, the type or the import only look like a package's: the first argument of `map` counts as the callback of a list. Each changes `S` in Node. */
const NO_PACKAGE: Readonly<Record<string, { readonly text: string; readonly others?: Readonly<Record<string, string>> }>> = {
  "an object of the project": { text: program(`const pkg = { map: (g: Fn, x: string): unknown => g(x) }; f = pkg.map(${F}, code)`, "") },
  "a parameter": { text: program(`const go = (pkg: { map(g: Fn, x: string): unknown }): unknown => pkg.map(${F}, code); f = go({ map: (g, x) => g(x) })`, "") },
  "a value of the package typed any": { text: program(`f = pkg.loose.map(${F}, code)`) },
  "what one typed any gives": { text: program(`pkg.register(${F}); f = pkg.loose.last()(code)`) },
  "a module that the project declares": {
    text: program(`f = own.map(${F}, code)`, 'import * as own from "undeclared"'),
    others: { "env.d.ts": `declare module "undeclared" { export const map: (g: (s: string) => unknown, x: string) => unknown }\n` },
  },
  "a file of the project": {
    text: program(`f = own.map(${F}, code)`, 'import * as own from "./own.ts"'),
    others: { "own.ts": `export const map = (g: (s: string) => unknown, x: string): unknown => g(x)\n` },
  },
  "a function that the project only declares": {
    text: program(`pkg.register(${F}); (globalThis as any)["zz"] = code; f = pkg.last()(zz)`, 'import * as pkg from "pkg"\ndeclare function zz(): number'),
  },
  "a signature that the project adds to a function of the package, called by the package": {
    text: program(`pkg.register(pkg.ref(${F})); f = pkg.solo(1, 2).value(code)`),
    others: { "augment.ts": `import type { Cell } from "pkg"\ndeclare module "pkg" { function solo(a: number, b: number): Cell }\n` },
  },
  "a signature that the project adds to a function of the package, called by its name": {
    text: program(`pkg.register(pkg.ref(${F})); f = solo(1, 2).value(code)`, 'import * as pkg from "pkg"\nimport { solo } from "pkg"'),
    others: { "augment.ts": `import type { Cell } from "pkg"\ndeclare module "pkg" { function solo(a: number, b: number): Cell }\n` },
  },
  "a function that the package declares and the project too": {
    text: program(`pkg.register(pkg.ref(${F})); f = open("x").value(code)`, 'import * as pkg from "pkg"\nimport { open } from "pkg"'),
    others: { "augment.ts": `import type { Cell } from "pkg"\ndeclare module "pkg" { function open(s: string): Cell }\n` },
  },
  "a type of the package that the project fills in in a declaration file, for all": {
    text: program(`pkg.register(pkg.ref(${F})); f = pkg.global().value(code)`),
    others: { "global.d.ts": `import type { Cell } from "pkg"\ndeclare global { interface PkgRegister { readonly cell: Cell } }\n` },
  },
  "a type of the package that the project fills in in a declaration file, for the package": {
    text: program(`pkg.register(pkg.ref(${F})); f = registered().value(code)`, 'import * as pkg from "pkg"\nimport { registered } from "pkg"'),
    others: { "global.d.ts": `import type { Cell } from "pkg"\ndeclare module "pkg" { interface Register { readonly cell: Cell } }\n` },
  },
  "a type of the package that the project fills in in a file that is no module": {
    text: program(`pkg.register(pkg.ref(${F})); f = pkg.global().value(code)`),
    others: { "global.d.ts": `interface PkgRegister { readonly cell: import("pkg").Cell }\n` },
  },
  "a type of the package that the project fills in and alone declares": {
    text: program(`pkg.register(pkg.ref(${F})); f = undeclared().value(code)`, 'import * as pkg from "pkg"\nimport { undeclared } from "pkg"'),
    others: { "conf.ts": `import type { Cell } from "pkg"\ndeclare global { interface ProjectConf { readonly cell: Cell } }\n` },
  },
  "a type of the package that the project fills in and alone declares, by its member": {
    text: program(`pkg.register(pkg.ref(${F})); f = undeclared2().value(code)`, 'import * as pkg from "pkg"\nimport { undeclared2 } from "pkg"'),
    others: { "conf.ts": `import type { Cell } from "pkg"\ndeclare global { interface ProjectConf { readonly cell: Cell } }\n` },
  },
  "a type of the package that the project fills in and alone declares, as an alias": {
    text: program(`pkg.register(pkg.ref(${F})); f = undeclared2().value(code)`, 'import * as pkg from "pkg"\nimport { undeclared2 } from "pkg"'),
    others: { "conf.ts": `import type { Cell } from "pkg"\ndeclare global { type ProjectConf = { readonly cell: Cell } }\n` },
  },
  "a type of the package that the project fills in in a module of its own that the package imports": {
    text: program(`pkg.register(pkg.ref(${F})); f = virt().value(code)`, 'import * as pkg from "pkg"\nimport { virt } from "pkg"'),
    others: { "conf.d.ts": `declare module "virtual:conf" { export interface Conf { readonly cell: import("pkg").Cell } }\n` },
  },
  "a type of the package that the project fills in in a module of its own, by its member": {
    text: program(`pkg.register(pkg.ref(${F})); f = virt2().value(code)`, 'import * as pkg from "pkg"\nimport { virt2 } from "pkg"'),
    others: { "conf.d.ts": `declare module "virtual:conf" { export interface Conf { readonly cell: import("pkg").Cell } }\n` },
  },
  "a type of the package that the project fills in in a module of its own, as an alias": {
    text: program(`pkg.register(pkg.ref(${F})); f = virt2().value(code)`, 'import * as pkg from "pkg"\nimport { virt2 } from "pkg"'),
    others: { "conf.d.ts": `declare module "virtual:conf" { export type Conf = { readonly cell: import("pkg").Cell } }\n` },
  },
  "a type of the package that the project fills in with a value in a namespace of the package": {
    text: program(`pkg.register(pkg.ref(${F})); f = inNs().value(code)`, 'import * as pkg from "pkg"\nimport { inNs } from "pkg"'),
    others: { "augment.ts": `import type { Cell } from "pkg"\ndeclare module "pkg" { namespace Reg { const cell: Cell } }\n` },
  },
  "a type of the package that the project fills in with a value of the package": {
    text: program(`pkg.register(pkg.ref(${F})); f = inSelf().value(code)`, 'import * as pkg from "pkg"\nimport { inSelf } from "pkg"'),
    others: { "augment.ts": `import type { Cell } from "pkg"\ndeclare module "pkg" { const cellX: Cell }\n` },
  },
  "a type of the package that the project fills in": {
    text: program(`pkg.register(pkg.ref(${F})); f = pkg.registered().value(code)`),
    others: { "augment.ts": `import type { Cell } from "pkg"\ndeclare module "pkg" { interface Register { readonly cell: Cell } }\n` },
  },
  "a type of the package that the project fills in for all": {
    text: program(`pkg.register(pkg.ref(${F})); f = pkg.global().value(code)`),
    others: { "augment.ts": `import type { Cell } from "pkg"\ndeclare global { interface PkgRegister { readonly cell: Cell } }\n` },
  },
  "a member that the package declares and the project too": {
    text: program(`const more = (r: pkg.Ref): unknown => r.value(code); f = pkg.map(pkg.ref(${F}), more)`),
    others: { "augment.ts": `import type { Fn } from "pkg"\ndeclare module "pkg" { interface Ref { readonly value: Fn } }\n` },
  },
}

/** Nothing that is called gets a text that can be a program: accepted under the condition, and `S` stays. */
const HARMLESS: Readonly<Record<string, string>> = {
  "a call given to the package at the place where a list has its callback": `const one = (x: number): readonly number[] => [x]; pkg.map(one(1), (xs) => xs.length); void [${F}]`,
  "a read given to the package": `pkg.register(${F})`,
  "a number": `pkg.register(${F}); pkg.last()(1)`,
  "nothing": `pkg.register(${F}); pkg.last()()`,
  "a class that extends what the package makes": `class E extends pkg.Tagged() {}; void new E({ a: 1 }); void [${F}]`,
  "a class that calls super": `class E extends pkg.Tagged() { constructor() { super({ a: 1 }) } }; void new E(); void [${F}]`,
  "a method of the package, with a function": `pkg.make().add(${F}).each((g) => { void g })`,
  "what yield* gives, with a number": runs(`const g = yield* pkg.effect((n: number): number => n); g(1); void [${F}]`),
  "a name in a text": `class E extends pkg.Service()("qadi/Directory") {}; void new E(); void [${F}]`,
  "a method that the project declares, of what yield* gives": runs(`const own: Gateway = { charge: (id) => id }; const gw = yield* pkg.effect(own); gw.charge(at, 1); void [${F}]`),
  "a method that the project declares, by a pattern": `const own: Gateway = { charge: (id) => id }; const go = ({ charge }: Gateway): unknown => charge(at, 1); void [${F}]; void go(own); pkg.register(1)`,
  "a method that the project declares, by an assignment": `const own: Gateway = { charge: (id) => id }; const go = (gw: Gateway): unknown => { let charge: Gateway["charge"]; ({ charge } = gw); return charge(at, 1) }; void [${F}]; void go(own); pkg.register(1)`,
  "arithmetic, and what a const holds": `pkg.register(${F}); const n = 2; const p = "a/b"; pkg.last()(n, p, at.length * 2, -n, typeof at, at === "", n > 1 ? n : undefined, () => 1, true, null)`,
  "a callback of a member that the package declares": `const own: pkg.Own = pkg.own(); void own.map(${F})`,
  "a method, of a function that can take its arguments one by one too": `void pkg.fill(1, 2).value(at); void [${F}]`,
  "a callback of a list that the package declares itself": `void pkg.chunk(at).map(${F})`,
  "a function in place, given to a list of the package": `const n = pkg.list(1).map((x) => x + 1); void n; void [${F}]`,
  "a method of the package, given what a call of it gave": `void pkg.schema.check(pkg.pattern(/^[a-z]+$/)).pipe(pkg.brand(at)); void [${F}]`,
  "a method of the package, of a value in a const": `const made = pkg.schema.check(pkg.pattern(/^[a-z]+$/)); void made.pipe(pkg.brand(at)); void [${F}]`,
  "a method of the package, where a cast stands in a function or says const": `void pkg.schema.with((x: unknown) => x as number).with(["a"] as const).pipe(pkg.brand(at)); void [${F}]`,
  "a method that the project declares, of a parameter": `const own: Gateway = { charge: (id) => id }; pkg.map(own, (gw) => gw.charge(at, 1)); void [${F}]`,
}

/** What the entry assumes of a package: the state changes in Node, and it is accepted under the condition. */
const ASSUMED: Readonly<Record<string, string>> = {
  "a package that hands out a value of the project under the name of its method": `${KEPT}; f = pkg.tool().use(code)`,
  "a member that is copied into an object of the project": `const o = { value: (x: string): unknown => x }; Object.assign(o, pkg.ref(${F})); f = o.value(code)`,
  "a member that is copied into an object of the package": `pkg.register({ value: (x: string) => x }); const e = pkg.cell(); Object.assign(e, pkg.ref(${F})); f = e.value(code)`,
  "a member that is stored under a joined name": `pkg.register({ value: (x: string) => x }); const e = pkg.cell(); (e as any)["val" + "ue"] = ${F}; f = e.value(code)`,
  "a package that makes its object anew from what stands under a key": `f = pkg.anew(pkg.plain(), c).use(code); void [${F}]`,
}

/** A text is a name where it has the characters of one, two of them too. */
const TEXTS: Readonly<Record<string, "extracted" | "refused">> = {
  '"a/b.c:d@e-f_1"': "extracted",
  "() => 1": "extracted",
  "{ a: 1 }": "extracted",
  // By its name either can have another text by now.
  "read": "refused",
  "h": "refused",
  "`a/b`": "extracted",
  '"S.v-", "-"': "extracted",
  '"S.v--"': "refused",
  '"a=1"': "refused",
  '"a\\x3d1"': "refused",
  '"a b"': "refused",
  '"a()"': "refused",
  '"\u0430"': "refused",
  "`${1}`": "refused",
  '"a", "b="': "refused",
}

const root = mkdtempSync(join(tmpdir(), "tsl-of-a-package-"))
afterAll(() => rmSync(root, { recursive: true, force: true }))

const write = (name: string, files: Readonly<Record<string, string>>): string => {
  const dir = join(root, name.replaceAll(/\W/g, "-"))
  const manifest = (of: string, types: object): string => JSON.stringify({ name: of, version: "1.0.0", type: "module", main: "./index.js", ...types })
  const all = {
    ...files,
    "tsconfig.json": programConfig({ compilerOptions: OPTIONS, include: ["*.ts"] }),
    "node_modules/pkg/package.json": manifest("pkg", { types: "./index.d.ts" }),
    "node_modules/pkg/index.js": PACKAGE_JS,
    "node_modules/pkg/index.d.ts": PACKAGE_TYPES,
    "node_modules/undeclared/package.json": manifest("undeclared", {}),
    "node_modules/undeclared/index.js": "export const map = (g, x) => g(x)\n",
  }
  for (const [file, text] of Object.entries(all)) {
    mkdirSync(dirname(join(dir, file)), { recursive: true })
    writeFileSync(join(dir, file), text)
  }
  return dir
}

const ROWS = [
  ...Object.entries(ATTACKS).map(([name, body]) => ({ name: `an attack: ${name}`, files: { "a.ts": program(body) }, node: 2 })),
  // The declaration says 5, and that is a type.
  { name: "an attack: a text in what the package declares as a number", files: { "a.ts": program(`pkg.register(${F}); pkg.setSize(code); f = pkg.last()(size)`, 'import * as pkg from "pkg"\nimport { size } from "pkg"') }, node: 2 },
  ...Object.entries(NO_PACKAGE).map(([name, { text, others }]) => ({ name: `no package: ${name}`, files: { "a.ts": text, ...others }, node: 2 })),
  ...Object.entries(HARMLESS).map(([name, body]) => ({ name: `harmless: ${name}`, files: { "a.ts": program(body) }, node: 1 })),
  // What a package declares for all files (`@types/node`) is no word of the project.
  {
    name: "harmless: a method of the package, beside types that another package declares for all",
    files: {
      "a.ts": program(`void pkg.plain().use(at); void [${F}]`, '/// <reference types="ambient" />\nimport * as pkg from "pkg"'),
      "node_modules/@types/ambient/package.json": JSON.stringify({ name: "@types/ambient", version: "1.0.0", types: "./index.d.ts" }),
      "node_modules/@types/ambient/index.d.ts": "interface Ambient { readonly a: 1 }\n",
    },
    node: 1,
  },
  ...Object.entries(ASSUMED).map(([name, body]) => ({ name: `assumed: ${name}`, files: { "a.ts": program(body) }, node: 2, assumed: true })),
]
const PACKAGES = "The program runs such code: the package `pkg` ("

const verdictOf = async (dir: string) => {
  const { outcomes, program: { modules, diagnostics } } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
  return {
    status: outcomes.find(({ decl }) => decl.endsWith("#read"))!.status,
    notes: modules.flatMap(({ assumptions }) => assumptions).filter(({ id }) => id === "a:keyed-reads.read.1").map(({ note }) => note ?? ""),
    // Of the packages the entry of T-P6-521 speaks.
    unread: modules.flatMap(({ assumptions }) => assumptions).filter(({ id }) => id === "a:unread-code").map(({ note }) => note ?? ""),
    // Refused for a call in sight, not for another reason.
    // (A package that is asked for `constructor` by its name gives Function: T-P6-521.)
    inSight: diagnostics.some(({ code, message }) => code === "TSL-E244" && (message.includes("The program calls a value that the source does not show, at ") || /: S holds module state .* it may build code at run time \(a\.ts:/.test(message))),
  }
}

describe("a value that a package is given and gives", () => {
  const dirs = new Map<string, string>()
  beforeAll(() => {
    for (const { name, files } of ROWS) dirs.set(name, write(name, files))
  })

  // Node runs all of them in one process, for this row alone: no other row reads what it gave.
  it("changes the state in Node, or leaves it, as the rows say", { timeout: 90_000 }, () => {
    const script = `const out = []
for (const at of JSON.parse(process.argv[1])) {
  const m = await import(at)
  try { m.evil(at) } catch {}
  for (let turn = 0; turn < 5 && m.read() === 1; turn++) await new Promise((done) => setTimeout(done, 10))
  out.push(m.read())
}
process.stdout.write(JSON.stringify(out))`
    const { code, stdout, stderr } = runCommand(process.execPath, ["--no-warnings", "--input-type=module", "--eval", script, JSON.stringify([...dirs.values()].map((dir) => pathToFileURL(join(dir, "a.ts")).href))])
    expect(code, stderr).toBe(0)
    const inNode = JSON.parse(stdout) as readonly number[]
    expect(ROWS.map(({ name }, i) => [name, inNode[i]])).toEqual(ROWS.map(({ name, node }) => [name, node]))
  })

  it.each(ROWS)("$name", async ({ name, node: inNode, ...row }) => {
    const node = "assumed" in row ? 1 : inNode
    const { status, notes, unread, inSight } = await verdictOf(dirs.get(name)!)
    expect({ status, inSight }).toEqual(node === 2 ? { status: "refused", inSight: true } : { status: "extracted", inSight: false })
    expect(notes).toEqual(node === 2 ? [] : [expect.not.stringContaining("packages are assumed")])
    if (node !== 2) expect(unread).toEqual([expect.stringContaining(PACKAGES)])
  })

  it.each(Object.entries(TEXTS))("a value of the package called with %s: %s", async (text, expected) => {
    const { status, inSight } = await verdictOf(write(`text ${Object.keys(TEXTS).indexOf(text)}`, { "a.ts": program(`pkg.register(${F}); pkg.last()(${text})`) }))
    expect({ status, inSight }).toEqual({ status: expected, inSight: expected === "refused" })
  })

  it.each(["void pkg.tag`x`", 'void ["a"].map(pkg.text)', "class E extends pkg.Box<number> {}; void new E(1)", "const { list } = pkg; void list(1)", "void pkg"])("the entry names the package of `%s`, and none of a type", async (body) => {
    const dir = write(`names ${body}`, { "a.ts": program(`${body}; void [${F}]`, 'import * as pkg from "pkg"\nimport type { Ref } from "pkg"\nimport type { Way } from "typed"\nexport type Both = Ref | Way'), "node_modules/typed/package.json": JSON.stringify({ name: "typed", version: "1.0.0", types: "./index.d.ts" }), "node_modules/typed/index.d.ts": "export interface Way { readonly a: number }\n" })
    expect((await verdictOf(dir)).unread).toEqual([expect.stringMatching(/such code: the package `pkg` \(a\.ts:1:1\)$/)])
  })
})
