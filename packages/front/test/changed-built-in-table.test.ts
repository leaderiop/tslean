import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirProgram } from "@ts-lean/tsir"
import { builtInAssumptions, builtInWrites, runsOneOf, usersOf, type BuiltInChange, type ChangeInputs } from "../src/lower/changed-built-in.ts"
import { withProject } from "../src/project.ts"
import { children } from "../src/lower/syntax-shape.ts"
import { probeNativeReads, type Node } from "../src/tsapi.ts"
import { shareChecker } from "./support/kept-checker.ts"
import { programConfig } from "./support/program-config.ts"
import { WrittenFiles } from "./support/written-files.ts"

shareChecker()

/** T-P6-490 (EL-COMP-007 §10): exactly which members a piece of code writes to, and exactly who uses a member. `changed-built-in.test.ts`
 * compares the answers with Node; here a row that finds too much fails too. */
const folders = new WrittenFiles("tslean-changed-built-in-table-")
const folderOf = new Map<string, string>()

/** What `ask` answers of a project with these files. Projects whose files have the same names share a folder, in which a file with the same text stays as it is. */
function asked<T>(files: Readonly<Record<string, string>>, ask: (inputs: ChangeInputs) => T, lib = ["ESNext", "DOM"]): T {
  const names = Object.keys(files).sort().join("\n")
  const folder = folderOf.get(names) ?? `p${folderOf.size}`
  folderOf.set(names, folder)
  const compilerOptions = { target: "ESNext", lib, strict: true, module: "ESNext", moduleResolution: "bundler", noEmit: true, types: [] }
  for (const [name, text] of Object.entries({ ...files, "tsconfig.json": programConfig({ compilerOptions, include: ["*.ts"] }) })) folders.write(`${folder}/${name}`, text)
  const root = join(folders.root, folder)
  return withProject({ tsconfig: "tsconfig.json", repoRoot: root }, ({ adapter, program, sourceFiles }) => ask({ adapter, program, sourceFiles, repoRoot: root }))
}

/** What a row can name. (Nothing here runs, and not all of it has a type.) */
const NAMES = `let any: any, k: any;
const holder: { calls(f: () => unknown): void; takes(o: unknown): void } = any;
`
/** Code, and the members it writes to: `*` is any member of the object, and an owner `*` a prototype that nobody knows. */
const WRITES: readonly (readonly [code: string, ...written: string[]])[] = [
  // Which places are writes.
  ["(Math as any).n++", "Math.n"],
  ["--(Math as any).n", "Math.n"],
  ["delete (Math as any).abs", "Math.abs"],
  ["(Math as any).n += 1", "Math.n"],
  ["Math.PI; -Math.PI; void Math; typeof Math"],
  ["({ Math } = any)", "globalThis.Math"],
  ["({ Math: any } = any)"],
  ["Foo.bar = 1"],
  ["{ const Math: any = {}; Math.abs = 1 }"],
  ["{ const window: any = {}; window.Math = 1 }"],
  // Which member.
  ['const m = "abs"; (Math as any)[m] = 1', "Math.abs"],
  ['let m = "abs"; (Math as any)[m] = 1', "Math.*"],
  ["(Array.prototype as any)[Symbol.iterator] = any", "Array.prototype.@@iterator"],
  ['{ const Symbol = { iterator: "abs" }; (Math as any)[Symbol.iterator] = 1 }', "Math.*"],
  ["(Array.prototype as any)[0] = any", "Array.prototype.0"],
  // The object by the type of a value.
  ["const put = (m: Math): void => { m.abs = 1 }", "Math.abs"],
  ["const put = (d: DateConstructor): void => { d.now = 1 }", "Date.now"],
  ["const put = (d: Date): void => { d.getTime = any }"],
  ["Object.getPrototypeOf(() => 1).x = 1", "*.prototype.x"],
  ["Object.getPrototypeOf([1, 'a'] as [number, string]).x = 1", "*.prototype.x"],
  ["Object.getPrototypeOf({} as Record<string, number>).x = 1", "*.prototype.x"],
  ["const put = (o: Record<string, number>): void => { Object.getPrototypeOf(o).x = 1 }", "*.prototype.x"],
  ["Object.getPrototypeOf(new Map()).x = 1", "*.prototype.x"],
  ["Object.getPrototypeOf(1n).x = 1", "*.prototype.x"],
  ["class C { }; Object.getPrototypeOf(new C()).x = 1"],
  ["class C { }; const c = new C(); Reflect.getPrototypeOf(c)!.x = 1"],
  ["class C { }; const c: any = new C(); c.__proto__.x = 1"],
  ["class C { }; const put = (c: C) => { Object.getPrototypeOf(c).x = 1 }", "*.prototype.x"],
  ["class C { }; const put = (c: C) => { Object.getPrototypeOf(k ? c : new C()).x = 1 }", "*.prototype.x"],
  ["class C { }; Object.getPrototypeOf(C).x = 1", "*.prototype.x"],
  ["class C { }; Object.getPrototypeOf(Object.getPrototypeOf(new C())).x = 1", "*.prototype.x"],
  ["class C { constructor() { return k } }; Object.getPrototypeOf(new C()).x = 1", "*.prototype.x"],
  ["Object.getPrototypeOf(new Date()).x = 1", "*.prototype.x"],
  ["any(Object.getPrototypeOf(k))", "*.prototype.*"],
  // By another name.
  ["import M = globalThis.Math; (M as any).abs = 1", "Math.abs"],
  ["import M = globalThis.Math; M.abs(1)"],
  ["import g = globalThis.globalThis; (g as any).Math = 1", "globalThis.Math"],
  ["let p: any; p = Math; p.abs = 1", "Math.abs"],
  ["let p: any = Math; any((p = 0))"],
  ["let p: any; ({ Math: p = 0 } = globalThis as any); p.abs = 1", "Math.abs"],
  ["let p: any; ({ Math: { abs: p } } = globalThis as any); p.x = 1"],
  ["const { ...rest } = Math as any; rest.abs = 1"],
  ["const p = Math ? any : any; p.abs = 1; any(Math ? 1 : 2)"],
  ["const p = any ? Math : any; p.abs = 1", "Math.abs"],
  ["const p = any || Math; p.abs = 1", "Math.abs"],
  ["const p = (0, Math) as any; p.abs = 1", "Math.abs"],
  ["any((Math, 0))"],
  ["(() => Math as any)().abs = 1", "Math.abs"],
  ["const get = () => Math; any(get)", "Math.*"],
  ["const get = () => Math; get().abs(1); get"],
  ["(Math.valueOf() as any).abs = 1", "Math.abs"],
  ["((Math ?? 0) as any).valueOf().abs = 1", "Math.abs"],
  ["any((Math ?? 0).valueOf())", "Math.*"],
  ["const list = [Math.valueOf()]", "Math.*"],
  ["(Object.freeze(Math) as any).abs = 1", "Math.abs"],
  // Where nobody follows it.
  ["const list = [Math]", "Math.*"],
  ["const list = [Number]"],
  ["any(Math)", "Math.*"],
  ["any(Array)"],
  ["any(Array.prototype)", "Array.prototype.*"],
  ["holder.calls(Number)"],
  ["holder.takes(Number)"],
  ["any(NaN, undefined, Infinity)"],
  ["any(globalThis)", "globalThis.*"],
  ["const put = (a: any, b: any): void => { }; put(...([0] as [any]), Math)", "Math.*"],
  ["const put = (a: any, b: any): void => { }; put(0, Math)"],
  ["const put = function (a: any): void { arguments[0].x = 1 }; put(Math)", "Math.*"],
  ["const put = (...all: any[]): void => { }; put(Math)", "Math.*"],
  // Calls that write.
  ["(Array.prototype as any).__proto__ = {}", "Array.prototype.*"],
  ["Array.prototype.push(1)", "Array.prototype.*"],
  ["Array.prototype.slice(1)"],
  ["(Array.prototype as any)[k]()", "Array.prototype.*"],
  ["Array.prototype.push.call(Array.prototype, 1)", "Array.prototype.*"],
  ["Array.prototype.slice.call(Array.prototype, 1)"],
  ["function h(this: any): void { }; h.call(Math)", "Math.*"],
  ["function h(this: any): void { }; h.apply(null, Math as any)"],
  ["Object.assign.call(null, Math, { abs: 1 })", "Math.abs"],
  ["Object.assign(Math, { abs: 1, [k]: 1 })", "Math.abs", "Math.*"],
  ["Object.assign({}, Math)"],
  ['Reflect.set({}, "abs", 1, Math)', "Math.abs"],
  ['Reflect.set({}, "abs", Math)', "Math.*"],
  ['Reflect.deleteProperty(Math, "abs")', "Math.abs"],
  ["Object.setPrototypeOf(Array.prototype, {})", "Array.prototype.*"],
  ["Object.freeze(Math); Object.seal(Math); Object.preventExtensions(Math)"],
  ["Object.entries(Math); Object.assign({}, Math); ({ ...Math }); Object.is(Math, Math); Reflect.ownKeys(Math); Object.keys(globalThis); Object.create(Array.prototype); Object.setPrototypeOf({}, Array.prototype)"],
  // (`global` is one of its own members, and a loop finds it.)
  ...["Object.values(globalThis)", "Object.entries(globalThis)", "Object.assign({}, globalThis)", "({ ...globalThis })", "const { ...rest } = globalThis", "let rest: any; ({ ...rest } = globalThis)"].map((code) => [code, "globalThis.*"] as const),
  // (A key that nobody knows can be `global`.)
  ...['for (const k in globalThis) if (k === "global") (globalThis as any)[k].Math.abs = 1', '(globalThis as any)["glo" + "bal"].Math.abs = 1', 'const { ["glo" + "bal"]: v } = globalThis as any; v.Math.abs = 1'].map((code) => [code, "Math.abs"] as const),
  ["(globalThis as any).Math = Array; (Math as any).from = 1", "globalThis.Math", "Math.from", "*.prototype.from"],
  ["Object.create(Math)", "Math.*"],
  ["Object.setPrototypeOf({}, Math)", "Math.*"],
  ["new Set<any>().add(Math)", "Math.*"],
  ["[1].includes(Math as any)"],
  // Code that never runs, and a type.
  ["declare namespace N { const m: typeof Math; export default Math }"],
  ["type T = typeof Math; interface I { m: Math }"],
  // The project gives the type of the library a member.
  ["declare global { interface Math { mine?: number } }; Math.mine = 1", "Math.mine"],
]
const spelled = ({ owner, side, member }: BuiltInChange): string => `${owner}${side === "instance" ? ".prototype" : ""}.${member ?? "*"}`

/** The same, each in a project of its own: a constructor that went out of sight counts for each write to a value that can be it. A second text
 * is another file, and a text that starts with `// script` has no import and no export. */
const ALONE: readonly (readonly [code: string | readonly [string, string], ...written: string[]])[] = [
  // (Where a constructor went out of sight, a value of the type `Function` can be that one.)
  ["class C { }; const c = new C(); c.constructor.isInteger = 1"],
  ["class C { }; const c = new C(); c.constructor.prototype.x = 1"],
  ["class C { }; const { constructor: D }: any = new C(); D.isInteger = 1"],
  ["class C { }; Reflect.get(new C(), \"constructor\").isInteger = 1"],
  ["class C { }; const put = (c: C) => { (c.constructor as any).isInteger = 1 }", "*.prototype.isInteger"],
  // Nothing gets what stands before a text as an argument.
  ["(Math as any)`a`"],
  // `Math` is the program's own there, and only the prototype of that object can be another now.
  // (That `Math` is one of the program, so no code comes to a built-in object.)
  ["{ const Math: any = {}; Math.f = any }; const put = (d: Date): void => { (d as any).abs = 1 }"],
  ["const o: any = { Math: { max: 0 } }; o.Math.max = 1; (Math as any).abs = Object.prototype.valueOf", "*.prototype.max", "Math.abs"],
  ["// script\nvar h = () => globalThis; (globalThis as any).h().Math.abs = 1", "globalThis.*"],
  ["// script\nfunction h() { return globalThis }\n(globalThis as any).h().Math.abs = 1", "globalThis.*"],
  ["// script\nconst h = () => globalThis"],
  // (What a pattern takes out of a value is not the value.)
  ["// script\ndeclare const q: any; var { valueOf: h } = 1; q.abs = 1", "*.prototype.abs"],
  ["// script\ndeclare const q: any; var h = 1; q.abs = 1"],
  ["// script\ndeclare const q: any; var h: any; q.abs = 1"],
  ["(globalThis as any).JSON = Array; (Math as any).from = 1", "globalThis.JSON", "Math.from"],
  ['(Math as any).__defineGetter__("abs", any)', "Math.abs"],
  ["(Math as any).__defineSetter__(k, any)", "Math.*"],
  ["Object.assign(Math, { ...any })", "Math.*"],
  // (Node has none of these: §10, "Where the program runs".)
  ["(document.defaultView as any).Math.abs = 1 // DOM"],
  ["(top as any).Math.abs = 1 // DOM"],
  // Where a built-in holds code, no type of a value is believed.
  ["Math.max = any; const n: number = Math.max(); (n as any).abs = 1", "Math.max", "*.prototype.abs"],
  ["Array.of = any; const l: number[] = Array.of(1); l.at = any", "Array.of", "*.prototype.at"],
  ["(Math as any).max = 1; const n: number = Math.max(); (n as any).abs = 1", "Math.max"],
  ["const l = [Number]; any.isInteger = 1; any.now = 1; any.prototype.x = 1; any[k] = 1", "Number.isInteger", "Number.prototype.x"],
  ["const l = [Number]; const put = (o: { isInteger: unknown }): void => { o.isInteger = 1 }", "Number.isInteger"],
  ["const l = [Number]; const put = (o: { isInteger: unknown; here: 1 }): void => { o.isInteger = 1 }"],
  ["const l = [Number]; const put = <T,>(o: T): void => { (o as any).isInteger = 1 }", "Number.isInteger"],
  ["const l = [Number]; const put = <T extends { isInteger: unknown }>(o: T): void => { (o as any).isInteger = 1 }", "Number.isInteger"],
  ["const l = [Number]; const put = <T extends { here: 1; isInteger: unknown }>(o: T): void => { (o as any).isInteger = 1 }"],
  ["const l = [Number]; const put = (o: Record<string, any>): void => { o[k] = 1; Object.assign(o, k) }"],
  ["const l = [Number]; const put = (o: Record<string, any>): void => { o.isInteger = 1 }", "Number.isInteger"],
  ["const l = [Number]; const o: any = { a: 1 }; o[k] = 1; o.isInteger = 1"],
  ["const l = [Number]; let o: any = { a: 1 }; o[k] = 1"],
  ["const l = [Number]; const put = (o: any) => { Object.assign(o, k) }", "globalThis.*", "Number.*", "*.prototype.*"],
  ["const l = [Number]; const s = 'a' as any as string; (s as any).isInteger = 1; ([1] as any).isInteger = 1"],
  ["const l = [Number]; class C { static n = 1 }; (C as any).isInteger = 1; (C as any).prototype.x = 1; const D = class { }; (D as any).isInteger = 1"],
  ["const l = [Number]; class C { static n = 1; static put(): void { (this as any).isInteger = 1; this.n = 2 } }"],
  ["const l = [Number]; class C { }; const put = (T: typeof C): void => { (T.prototype as any).x = 1 }; const see = (T: new () => object): void => { T.prototype.x = 1 }", "Number.prototype.x"],
  ["const l = [Number]; function F(): void { }; F.prototype.x = 1; (F as any).isInteger = 1", "Number.isInteger"],
  ["const l = [k.constructor]; any.isInteger = 1; any.other = 1; any.prototype.x = 1", "*.prototype.isInteger", "*.prototype.x"],
  ["const l = [k.constructor]; any[k] = 1"],
  ["const l = [parseInt]; any[k] = 1; any.prototype.x = 1"],
  ["const { x: { constructor: C } } = any as { x: number[] }; C.y = 1; const { x: { prototype: p } } = any; p.x = 1; const l = [Set]", "*.prototype.y", "Set.prototype.x"],
  ["let p: any; ({ constructor: p } = [1] as any); p.of = 1; ({ prototype: p } = k); const l = [Set]; p.x = 1", "*.prototype.of", "Set.prototype.of", "*.prototype.x", "Set.prototype.x"],
  ["(any as Math).abs = 1; (Math as unknown as string[]).x = 1; ([] as any).__proto__.x = 1; ([] as unknown as string).__proto__.x = 1; (any as string[]).__proto__.x = 1", "Math.abs", "Math.x", "*.prototype.x"],
  ["const put = (o: number[] & { mine: 1 }): void => { (o as any).__proto__.x = 1 }", "*.prototype.x"],
  ["class A { static { const P = Object.getPrototypeOf(this); P.x = 1; (super.prototype as any).y = 1 } }", "*.prototype.x", "Object.prototype.y"],
  ["class A extends Array<number> { put(): void { Object.getPrototypeOf(this).x = 1; (this.constructor as any).y = 1 } static { (super.prototype as any).z = 1 } }; Object.getPrototypeOf(A).a = 1; Object.getPrototypeOf(A.prototype).b = 1", "*.prototype.x", "*.prototype.y", "Array.prototype.z", "*.prototype.a", "*.prototype.b"],
  ["class A extends Array<number> { }; class B extends A { }; Object.getPrototypeOf(B).a = 1; Object.getPrototypeOf(B.prototype).b = 1; Object.getPrototypeOf(new B()).c = 1; const D = class { }; Object.getPrototypeOf(D).d = 1", "*.prototype.a", "*.prototype.b", "*.prototype.c", "*.prototype.d"],
  ["class A extends (k as new () => object) { }; Object.getPrototypeOf(A).a = 1", "*.prototype.a"],
  ["class C { n = 1 }; const put = (c: C): void => { Object.getPrototypeOf(c).x = 1 }", "*.prototype.x"],
  ["Object.getPrototypeOf({ a: 1 }).x = 1; Object.getPrototypeOf({ __proto__: k }).y = 1; Object.getPrototypeOf({ ...k }).z = 1", "*.prototype.x", "*.prototype.y", "*.prototype.z"],
  ["(Math as any).__proto__.a = 1; (Array.prototype as any).__proto__.b = 1; (Object.prototype as any).__proto__.c = 1; (RangeError as any).__proto__.d = 1; (Number as any).__proto__.e = 1", "Object.prototype.a", "*.prototype.a", "Object.prototype.b", "*.prototype.b", "*.prototype.c", "*.prototype.d", "Function.prototype.e", "*.prototype.e"],
  ["(Array as any)[k].x = 1", "Array.x", "Array.prototype.x", "Function.x", "Function.prototype.x"],
  ["(Array.prototype as any)[k].x = 1", "Array.x", "Object.prototype.x"],
  ["([] as any)[k].x = 1", "Array.x", "Array.prototype.x"],
  ["(any as Record<string, number[]>)[k].x = 1"],
  ["any[k].includes = 1; any[k].other = 1; const d = any as Record<string, { includes: 1 }>; d[k]!.includes = 1; any['a'].includes = 1; any[1].includes = 1", "*.prototype.includes"],
  // (What a loop finds is a text like any other: `JSON.parse('{ "__proto__": 1 }')` has it.)
  ["for (const i in [1]) any(([1] as any)[i])", "Array.prototype.*"],
  ["const i = any as number; any(([1] as any)[i])"],
  ["const s = any as symbol; any(([1] as any)[s])", "Array.prototype.*"],
  ["any(([1] as any)[k as string])", "Array.prototype.*"],
  ["const o = { a: 1 }; any((o as any)[k])"],
  ["(globalThis as any)[k].x = 1", "globalThis.x", "*.prototype.x"],
  ["const n = any as 'Math' | 'x'; (globalThis as any)[n].y = 1", "globalThis.y", "*.prototype.y"],
  ["(Math as any)[k](1)", "Math.*"],
  ["const n = any as 'abs' | 'max'; Math[n](1); (Math as any)[any as 'abs' | 'mine'](1)", "Math.*"],
  ["(Math as any).mine(1); (Number as any).mine(1); Number.toString(); Array.prototype.at(0); (Array.prototype as any).mine()", "Math.*", "Array.prototype.*"],
  ["(Number as any).mine(); any.isInteger = 1", "Number.isInteger"],
  ["(Math as any).mine = function (this: any) { return this }", "Math.mine"],
  ["(Math as any).mine = () => 1; (Math as any).mine = function () { return class { a = this } }", "Math.mine"],
  ["(Math as any).mine = any ? function (this: any) { return this } : 1", "Math.mine"],
  ["(Math as any).mine = any ?? function (this: any) { return this }", "Math.mine"],
  ["const g = function (this: any) { return this }; (Math as any).mine = g", "Math.mine"],
  ["Object.defineProperty(Math, 'mine', { get(this: any) { return this }, enumerable: true })", "Math.mine"],
  ["Object.defineProperty(Math, 'mine', { enumerable: function (this: any) { return this } as any })", "Math.mine"],
  ["Object.defineProperties(Math, { a: { value: 1 }, b: { value: function (this: any) { return this } } })", "Math.a", "Math.b"],
  ["Object.defineProperty(Math, 'mine', { enumerable: true })", "Math.mine"],
  ["(Math as any).__defineGetter__('mine', function (this: any) { return this })", "Math.mine"],
  ["(Number as any).mine = function (this: any) { return this }", "Number.mine"],
  ["(globalThis as any).go(); (globalThis as any).stop = any", "globalThis.stop"],
  ["(globalThis as any).go(); (globalThis as any).go = any", "globalThis.go"],
  ["(globalThis as any).go(); (globalThis as any).go = () => 1; (globalThis as any).go = 2", "globalThis.go"],
  ["(globalThis as any).go(); (globalThis as any).go = () => eval('this')", "globalThis.go"],
  ["(globalThis as any).go(); (globalThis as any)[k] = any", "globalThis.*"],
  ["(globalThis as any)[k](); (globalThis as any).go = any", "globalThis.go"],
  ["const h = function (this: any) { return () => this }; (globalThis as any).n = h", "globalThis.n"],
  ["(globalThis as any).go(); const put = function (this: any) { (globalThis as any).go = () => this }", "globalThis.go"],
  ["(globalThis as any).parseInt('1'); (globalThis as any).parseInt = any", "globalThis.parseInt"],
  ["Array.prototype.concat([1]); Array.prototype.map((x) => x)", "Array.prototype.*"],
  ["Array.prototype.concat(any)"],
  ["Object.prototype.valueOf.call(Math)", "Math.*"],
  ["Array.prototype.forEach.call(Math, any)", "Math.*"],
  ["Array.prototype.join.call(Math, ',')"],
  ["Array.from.call(Math, [])", "Math.*"],
  ["Object.keys.call(Math, any)"],
  ["Function.prototype.call.call(any, Math)", "Math.*"],
  ["(any as any).bind(Math)", "Math.*"],
  ["Object.assign.bind(null, Number)", "Number.*", "Number.prototype.*"],
  ["const { getPrototypeOf: g } = Object; g([]).x = 1", "*.prototype.x"],
  ["Object.getPrototypeOf.call(null, []).x = 1", "*.prototype.x"],
  ["Object.getPrototypeOf.apply(null, [[]]).x = 1", "*.prototype.x"],
  ["Object.getPrototypeOf.apply(null, any)", "*.prototype.*"],
  ["any(Object.getPrototypeOf.name)"],
  ["[[]].map(Object.getPrototypeOf)", "*.prototype.*"],
  ["Object.getPrototypeOf(...(any as [any]))"],
  ["const l = [Number]; any(Object.assign)", "globalThis.*", "Number.*", "*.prototype.*", "Number.prototype.*"],
  ["any(Reflect.get); any(Object.keys)"],
  ["const l = [Number]; Object.assign(...(any as [any]))", "globalThis.*", "Number.*", "*.prototype.*", "Number.prototype.*"],
  ["Reflect.get([], '__proto__').x = 1", "*.prototype.x"],
  ["const g = Reflect.get; g(Array, 'prototype').x = 1", "Array.prototype.x"],
  ["Reflect.get(Array, 'prototype').x = 1", "Array.prototype.x"],
  ["Reflect.get(globalThis, 'Math').x = 1", "Math.x"],
  ["const l = [Number]; Reflect.set({}, 'isInteger', 1, any)", "Number.isInteger"],
  ["Object.getOwnPropertyDescriptor(Array, 'prototype')", "Array.prototype.*"],
  ["Object.getOwnPropertyDescriptor(Array, 'from')"],
  ["Object.getOwnPropertyDescriptors(Array)", "Function.prototype.*", "Array.prototype.*"],
  ["(Object as any)[k]([]).x = 1", "Array.x", "Array.prototype.x", "*.prototype.x"],
  ["Object.getPrototypeOf(Math).x = 1; Object.getPrototypeOf(Array.prototype).y = 1", "Object.prototype.x", "*.prototype.x", "Object.prototype.y", "*.prototype.y"],
  ["Object(Math).abs = 1", "Math.abs"],
  ["class C { }; Object.getPrototypeOf(C.prototype).x = 1", "*.prototype.x"],
  ["Math.max(Math as any); Math.max.apply(Math, [1]); JSON.stringify(Math); String(Math); 'a'.concat(Math as any)"],
  ["JSON.stringify(Math, any)", "Math.*"],
  ["[1].indexOf(Math as any); (any as any[]).indexOf(Math)", "Math.*"],
  ["(any as number[]).push(Math as any)", "Math.*"],
  ["Array.of(Math)", "Math.*"],
  ["const l = [1].map(Number); any.isInteger = 1"],
  ["const l = new Set<any>().add(Number); any.isInteger = 1", "Number.isInteger"],
  ["[1].reduce((a: any) => a, Number); any.isInteger = 1", "Number.isInteger"],
  ["'a'.split(',', Math as any); Math.max(...[1], Math as any)", "Math.*"],
  ["let m: any; ({ m = Math } = any); m.abs = 1", "Math.abs"],
  ["any({ Math })", "Math.*"],
  ["any instanceof (Math as any); Math instanceof Array; class H { }; Math instanceof H", "Math.*"],
  ["const [a] = Math as any; let b: any; [b] = Math as any; b"],
  ["let m: any; const n = (m = Math); n.abs = 1", "Math.abs"],
  ["const box: any = {}; box.m = Math", "Math.*"],
  ["const f = async () => Math; f()", "Math.*"],
  ["const f = function* () { return Math }; f()", "Math.*"],
  ["const f = () => Math; f.call(null)", "Math.*"],
  ["const f = () => Math; f.name", "Math.*"],
  [["import * as c from './b'; const o: any = c", "export const m: any = Math; export const f = (): any => Number.prototype; const own: any = JSON; own.x; export { own as p }; const kept: any = Reflect; kept.x; class K { static readonly q = 1 }"], "Math.*", "Number.prototype.*", "JSON.*"],
  [["import * as c from './b'; any(c.m)", "export const m: any = 1; export const held: any = Math"]],
  [["any(import('./b'))", "export const held: any = Math"], "Math.*"],
  [["any(import('./b'))", "export const f = (n: any = Math): void => { const m: any = Math; m.PI; n.PI }"]],
  [["export * as c from './b'", "export const held: any = Math"], "Math.*"],
  ["export namespace N { export const m: any = Math }; any(N)", "Math.*"],
  ["export namespace N { export const m: any = Math }; N.m; declare namespace O { const x: 1 }; any(O)"],
  ["// script\nvar Math: any = 1, Mine: any = 2, [parseInt, { a: parseFloat }]: any = 3", "globalThis.Math", "globalThis.parseInt", "globalThis.parseFloat"],
  ["// script\nlet Map: any = 1; { let Set: any = 1; var Date: any = 1; function isNaN(): void { } } class Array { } enum Number { a } namespace String { export const a = 1 }", "globalThis.Map", "globalThis.Date", "globalThis.isNaN", "globalThis.Array", "globalThis.Number", "globalThis.String"],
  ["// script\nfunction f(): void { var Math: any = 1; function isNaN(): void { } } { class Map { } }"],
  ["// script\nconst put = () => { (this as any).Math = 1 }; function own(this: any): void { this.Set = 1 }", "globalThis.Math", "globalThis.Set"],
  ["(this as any).Math = 1"],
  ["// script\nfunction go(this: any): void { this.x = 1 }", "globalThis.x"],
  ["// script\nconst go = function (this: any): void { any(this) }", "globalThis.*"],
  ["// script\nconst o = { go(this: any): void { this.Math = 1 } }; class K { go() { (this as any).Math = 1 } }"],
  ["// script\nvar toString: any = any2; declare var any2: any", "globalThis.toString"],
  ["// script\nvar { toString }: any = 1", "globalThis.toString"],
  ["// script\nfor (var toString of [1] as any[]) { }", "globalThis.toString"],
  ["(globalThis as any).toString = any", "globalThis.toString"],
  ["(globalThis as any).fetch = any", "globalThis.fetch"],
  ["(globalThis as any).fetch = any; (globalThis as any).fetch()", "globalThis.fetch"],
  ["any.constructor.isInteger = 1", "*.prototype.isInteger"],
  ["any[k].size = 1", "*.prototype.size"],
  ["const t: { [k: string]: { size: number } } = any; t[k]!.size = 1; any['list'].size = 1"],
  ["(Map as MapConstructor)[k as 'prototype'].x = 1", "Map.x", "Map.prototype.x", "Function.x", "Function.prototype.x"],
  ["Math instanceof Array"],
  ["const l = [Number]; any(Reflect.get)"],
  ["(Math as any).constructor(1)"],
  ["(Number as any).toString(); any.isInteger = 1"],
  ["Array.prototype.concat.call(Math as any)", "Math.*"],
  // Code that a namespace object gets is called on it.
  ["(Math as any).abs = any", "Math.abs"],
  ["(Math as any).toString = any", "Math.toString"],
  ["(Math as any).mine = any", "Math.mine"],
  ["(Math as any).mine = any; (Math as any).mine()", "Math.mine", "Math.*"],
  ["(Math as any).abs = (x: number) => x; const old = Math.max; (Math as any).max = old; (Math as any).min = Math.min; Math.LN2; (Math as any).LN2 = 1", "Math.abs", "Math.max", "Math.min", "Math.LN2"],
  ["(Math as any).abs = { m() { return super.valueOf() } }.m", "Math.abs"],
  ["(Math as any).abs = function () { return eval('this') }", "Math.abs"],
  ["(Math as any).n += 1; ++(Math as any).m", "Math.n", "Math.m"],
  // Where the object goes to.
  ["const l: number[] = []; l.push(Math as any)", "Math.*"],
  ["function f() { return Math }; f().abs(1)"],
  ['Reflect.get(globalThis as any, "Math").max = 1', "Math.max"],
  ["class A extends Array<number> { }; (A as any).__proto__.prototype.x = 1", "*.prototype.x"],
  ["const f = (m: Math): void => { const { __defineGetter__: d } = m as any }", "Math.*", "globalThis.*", "*.prototype.*"],
  ['const l = [Number]; any.__defineGetter__("isInteger", any)', "Number.isInteger", "*.prototype.isInteger"],
  ["any((Math as any).__defineGetter__)", "Math.*"],
  ["const l = [Number]; const g = ({ __defineGetter__: d }: any): void => { any(d) }", "globalThis.*", "Number.*", "*.prototype.*"],
  ['Object.getOwnPropertyDescriptor(Array.prototype, "__proto__")', "Object.prototype.*"],
  // What a value can be.
  ["const m: Math = any; (m as unknown as JSON).parse = 1 as any", "Math.parse", "JSON.parse"],
  ["const f = <T extends Math>(m: T): void => { (m as any).max = 1 }", "Math.max"],
  ["const f = (C: NumberConstructor): void => { (C as any)[k].toFixed = 1 }", "*.prototype.toFixed", "Number.prototype.toFixed", "Function.toFixed", "Function.prototype.toFixed"],
  ["const l = [Number]; class C { }; (C as any).prototype.toFixed = 1"],
  ["const l = [Number]; class A { static { (this as any).isInteger = 1 } }"],
  ["const o = { }; Object.setPrototypeOf(o, Number); (o as any).prototype.toFixed = 1", "Number.prototype.toFixed"],
  ["const n = Number, a: { isInteger(n: unknown): boolean } = Number; holder.takes(n); holder.takes(a); const f = (c: { isInteger: any; MAX_VALUE: number }): void => { c.isInteger = 1 }", "Number.isInteger"],
  ["const a: any = b, b: any = a; any[a] = 1"],
  // A name that is no built-in by itself, and holds the one of that name.
  ["const m: any = globalThis.Math; { const Math: any = m; Math.max = 1 }", "Math.max"],
  ["const m = Math; { const Math: any = m; Math.max = 1 }", "Math.max"],
  ["{ const Math: any = { }; const m = Math; m.max = 1 }"],
  ["let a: any = Math, b: any = a; a = b; b.max = 1", "Math.max"],
  // `super` and `this` of a class.
  ["class A { }; class B extends A { static { (super.prototype as any).x = 1 } }"],
  ["class B extends any { static { (super.prototype as any).x = 1 } }", "*.prototype.x"],
  ["class A { static f(): void { (super.prototype as any).toFixed = 1 } }; Object.setPrototypeOf(A, Number)", "Object.prototype.toFixed", "Number.prototype.toFixed"],
  ['const l = [Number]; function g(this: any): void { class C { static [(this.isInteger = 1, "a")](): void { } } }', "Number.isInteger"],
  ["const l = [Number]; function g(this: any): void { class C { @((this.isInteger = 1, any)) static m(): void { } } }", "Number.isInteger"],
  // Only what is a built-in and real gets others.
  ["class Date { }; holder.takes(Date.prototype); any.max = 1"],
  ["holder.takes(any.prototype); any.max = 1"],
  ["(Object.prototype as any).f = any; const d: Date & { a: 1 } = any; (d as any).Math.max = 1", "Object.prototype.f", "*.prototype.max"],
  // What is followed only for such code can bring more to follow.
  ['(Object.prototype as any).f = any; const g = (j: JSON): void => { any.Reflect.set(j, "max", 1) }', "Object.prototype.f", "JSON.max", "*.prototype.max"],
  ["// script\nfunction DOMRect(): void { }; interface Mine { }; var Mine: any"],
]

describe("the writes that a file shows", () => {
  // (What a prototype gets can take any built-in, which then counts for each value that nobody knows: those rows are a project of their own.)
  it.each([true, false])("are these, on a prototype: %s", (onPrototype) => {
    const rows = WRITES.filter(([, ...written]) => written.some((one) => one.includes(".prototype.")) === onPrototype)
    const files = Object.fromEntries(rows.map(([code], i) => [`w${String(i).padStart(3, "0")}.ts`, `${NAMES}${code}\nexport {}\n`]))
    const found = asked(files, (inputs) => builtInWrites(inputs).changes)
    const by = Map.groupBy(found, (change) => Number(change.at.file.slice(1, 4)))
    expect(rows.map(([code], i) => [code, ...new Set((by.get(i) ?? []).map(spelled))])).toEqual(rows.map((row) => [...row]))
  })
  it.each(ALONE)("are these in a project of its own: %s", (code, ...written) => {
    const [own, other = ""] = typeof code === "string" ? [code] : code
    const files = { "a.ts": own.startsWith("// script") ? own : `${NAMES}${own}\nexport {}`, "b.ts": `${other}\nexport {}` }
    expect([...new Set(asked(files, (inputs) => builtInWrites(inputs).changes.map(spelled), code.includes("DOM") ? undefined : ["ESNext"]))]).toEqual(written)
  })
})

/** What is written to a built-in object, and whether it can be code: that gets any object. */
const GETS: readonly (readonly [code: string, gets: boolean])[] = [
  ["(Object.prototype as any).mine = function (this: any) { return this }", true],
  ["(Object.prototype as any).valueOf = () => 1", true],
  ["(Object.prototype as any).mine = {}", true],
  ["(Object.prototype as any)[k] = any", true],
  ["delete (Object.prototype as any).valueOf", false],
  // What the source shows to be a primitive, whatever a type says.
  ...["1", "-any", "`${any}`", "'a'", "!any", "null", "undefined", "typeof any", "any + 1", "any ? 1 : 2", "1 || 2", "n", "n as unknown as string", "k++"].map((value) => [`const n = 1; (Object.prototype as any).mine = ${value}`, false] as const),
  ...["any as number", "n", "any ? 1 : n", "any ? n : 1", "1 || n", "n && 1", "(1, n)", "(k = n)"].map((value) => [`const n: number = any(); (Object.prototype as any).mine = ${value}`, true] as const),
  ["let n = 1; (Object.prototype as any).mine = n", true],
  ["const f = () => { const a: any = b || 1; const b: any = a || 1; (Object.prototype as any).mine = a }", false],
  ["const { n = 1 } = any; (Object.prototype as any).mine = n", true],
  ["{ const undefined: any = any; (Object.prototype as any).mine = undefined }", true],
  // The value that the source shows is not the one that is stored.
  ["[(Object.prototype as any).valueOf = 1] = any", true],
  ["({ a: (Object.prototype as any).valueOf = 1 } = any)", true],
  ["Object.assign(Object.prototype, { get mine() { return 1 } })", true],
  ["Object.assign(Object.prototype, { mine: 1 })", false],
  ["Object.defineProperty(Object.prototype, 'mine', { value: 1 })", false],
  ["Object.defineProperty(Object.prototype, 'mine', { value: any })", true],
  ["Object.defineProperty(Object.prototype, 'mine', { get value() { return 1 } })", true],
  ["Object.defineProperty(Object.prototype, 'mine', { get: 1 as any })", true],
  ["Object.defineProperty(Object.prototype, 'mine', { value: 1, set: any })", true],
  ["Object.defineProperty(Object.prototype, 'mine', { value: 1, ...any })", true],
  ["Object.defineProperty(Object.prototype, 'mine', { value: 1, value: any } as any)", true],
  ["Object.defineProperty(Object.prototype, 'mine', { value: 1, __proto__: any } as any)", true],
  ["Object.defineProperty(Object.prototype, 'mine', { enumerable: true })", false],
  ["Object.defineProperties(Object.prototype, { mine: { value: 1 } })", false],
  ["(Object.prototype as any).__defineGetter__('mine', 1)", true],
  // Each prototype, in each way.
  ["Object.getPrototypeOf(k).mine = any", true],
  ["any.constructor.prototype.mine = any", true],
  ["Reflect.set(Map.prototype, 'has', any)", true],
  ["Object.setPrototypeOf(Array.prototype, null)", true],
  ["any(Object.prototype)", true],
  ["(Object.getOwnPropertyDescriptor(Object, 'prototype') as any).value.valueOf = any", true],
  ["any(Object.getOwnPropertyDescriptor(Object.prototype, '__proto__'))", true],
  ["any(Object.getOwnPropertyDescriptor(Object.prototype, k))", true],
  ["any(Object.getOwnPropertyDescriptor(Map.prototype, 'size'))", false],
  ["any.__lookupGetter__('__proto__')", true],
  ["any.__lookupSetter__(k)", true],
  ["any.__lookupGetter__('size')", false],
  ["class A { static f() { (super.prototype as any).valueOf = any } }", true],
  // Every built-in object alike.
  ["(Number as any).mine = any", true],
  ["(Number as any)[Symbol.hasInstance] = any", true],
  ["(Math as any).mine = any", true],
  ["(Math as any)[Symbol.iterator] = any", true],
  ["(Math as any).mine = 1", false],
  ["(Math as any).max = Math.min", true],
  ["(globalThis as any).parseInt = any", true],
  ["(globalThis as any).toString = any", true],
  ["(globalThis as any)[Symbol.toPrimitive] = any", true],
  ["(globalThis as any)[k] = any", true],
  ["(globalThis as any).mine = any", true],
  ["(globalThis as any).mine = 1", false],
  ["Object.defineProperty(globalThis, 'mine', { get() { return 1 } })", true],
  ["const o: any = {}; o.__proto__ = Object.prototype", true],
  // A member that gets its own value back.
  ["const own = (Intl as any).DurationFormat; (Intl as any).DurationFormat = own", false],
  ["Math.max = Math.max", false],
  ["const own = Math['max']; Math['max'] = own as any", false],
  ["const own = Math.max; delete (Math as any).max; Math.max = own", false],
  ["let own = Math.max; Math.max = own", true],
  ["const { max } = Math; Math.max = max", true],
  ["const { max = any } = Math; Math.max = max", true],
  ["const own = Math.max ?? any; Math.max = own", true],
  ["const first = Math.max; const own = first; Math.max = own", true],
  ["const own = (Math as any)[k]; Math.max = own", true],
  ["const own = Math.max; (Math as any)[k] = own", true],
  ["const o: Math = any; Math.max = o.max", true],
  ["{ const Math: any = any; globalThis.Math.max = Math.max }", true],
  ["(Math as any).hasOwnProperty = Math.hasOwnProperty", true],
  ["const own = Array.prototype.at; Array.prototype.at = own", true],
  ["const own = Date.now; Date.now = own", true],
  ["const put = (own = Math.max): void => { Math.max = own }", true],
  // `new.target` is the class, unless `Reflect.construct` says something else.
  ["class K { constructor() { const p: any = new.target.prototype; p.valueOf = any } }", false],
  ["class K { constructor() { const p: any = new.target.prototype; p.valueOf = any } }; Reflect.construct(K, [], Object)", true],
  ["class K { constructor() { Object.assign(new.target.prototype, { valueOf: any }) } }; Reflect.construct(K, [], Object)", true],
  ["class K extends Error { constructor() { super(); const p = new.target.prototype; if (Object.setPrototypeOf) Object.setPrototypeOf(this, p); else (this as any).__proto__ = p } }; const l = [Number]", false],
  ["const f = (o: any) => { o.prototype.valueOf = any }", false],
  ["const f = (o: any) => { o.prototype.valueOf = any }; const l = [Number]", true],
  // What only reads.
  ["[Object.prototype.toString.call(any), Object.prototype.propertyIsEnumerable.call(any, k), Object.prototype.hasOwnProperty.call(any, k), Object.create(null)]", false],
  ["const f = (v: any) => { const proto: unknown = Object.getPrototypeOf(v); return proto === Object.prototype || proto === null }", false],
]
describe("code on a built-in object", () => {
  it("is needed for an unknown value to be the global object", () => {
    expect(asked({ "a.ts": `${NAMES}any.Math.abs = 1\nexport {}` }, (inputs) => builtInWrites(inputs).changes.map(spelled), ["ESNext"])).toEqual([])
  })
  it.each([
    ["function go(this: any) { this.x() }", true], ["function go() { return () => { return function (this: any) { return this } } }", true], ["function go() { return eval('1') }", true],
    ["var go: any = other", true], ["var go = class { }", true], ["var go = () => 1", false], ["function go() { return 1 }", false], ["var go = { a: 1 }, l = [1], n = 1", false],
    ["const go = function (this: any) { return this }", false], ["class Go { m() { return this } }", false], ["var toString: any = () => 1", true],
  ] as const)("a script holds its names on the global object: %s", (code, goesOn) => {
    expect(asked({ "a.ts": `${code}\ndeclare const other: any` }, (inputs) => builtInWrites(inputs).receiving.length > 0, ["ESNext"])).toBe(goesOn)
  })
  it.each(GETS)("%s", (code, goesOn) => {
    expect(asked({ "a.ts": `${NAMES}${code}\nexport {}` }, (inputs) => builtInWrites(inputs).receiving.length > 0, ["ESNext"])).toBe(goesOn)
  })
  it.each([
    ["(this as any).abs = 1", "Object.prototype.valueOf", "*.prototype.abs"],
    ["(this as any).Math = 1", "Object.prototype.valueOf", "globalThis.Math"],
    ["(this as any)[k] = 1", "Object.prototype.valueOf"],
    ["(this as any).elsewhere = 1", "Object.prototype.valueOf"],
    ["(this as any).Math.abs = 1", "Object.prototype.valueOf", "Math.abs", "*.prototype.abs"],
    ["any.Math.abs = 1", "Object.prototype.valueOf", "Math.abs", "*.prototype.abs"],
    ["(this as any).globalThis.Math.abs = 1", "Object.prototype.valueOf", "Math.abs", "*.prototype.abs"],
    ["const m = (this as any).Math; m.abs = 1", "Object.prototype.valueOf", "Math.abs", "*.prototype.abs"],
    ["const { Math: m } = this as any; m.abs = 1", "Object.prototype.valueOf", "Math.abs", "*.prototype.abs"],
    ["const g = ({ Math: m }: any) => { m.abs = 1 }", "Object.prototype.valueOf", "Math.abs", "*.prototype.abs"],
    ["any((this as any).Math)", "Object.prototype.valueOf", "Math.*"],
    ["({ Math: 1 }).Math", "Object.prototype.valueOf"],
  ])("gets every built-in: %s", (body, ...written) => {
    const code = `(Object.prototype as any).valueOf = function (this: any) { ${body}; return 1 }`
    expect(new Set(asked({ "a.ts": `${NAMES}${code}\nexport {}` }, (inputs) => builtInWrites(inputs).changes.map(spelled), ["ESNext"]))).toEqual(new Set(written))
  })
})

/** Declarations, and the members that each uses and does not use. */
const USERS: readonly (readonly [text: string, uses: readonly string[], not: readonly string[]])[] = [
  ["(xs: readonly [number], s: string) => xs.length + s.length", [], ["Array.prototype.length", "Object.prototype.length", "Object.prototype.toString"]],
  ["(o: number[] | { length?: number; n: 1 }) => o.length", ["Object.prototype.length"], []],
  ["(x: number) => Math.abs(x)", ["Math.abs", "Math.*", "globalThis.Math", "globalThis.*", "Function.prototype.abs"], ["Math.max", "Number.abs", "Array.prototype.abs", "Math.@@iterator", "Number.*"]],
  ["(x: number) => globalThis.Math.abs(x)", ["Math.abs", "globalThis.Math"], ["globalThis.Number"]],
  ["(x: number) => x + 1", [], ["globalThis.*", "Number.prototype.*", "Number.prototype.valueOf", "Object.prototype.valueOf", "Object.prototype.*"]],
  ["(xs: number[]) => xs[0]", ["Array.prototype.0", "Array.prototype.*", "Object.prototype.0"], ["Array.prototype.1", "Array.prototype.slice", "Array.*"]],
  // (The language and a method read an index that the source does not write.)
  ["(xs: number[]) => { const [a] = xs }", ["Array.prototype.0"], ["Array.prototype.slice"]],
  ["(xs: number[]) => xs.join()", ["Array.prototype.0"], ["Array.prototype.slice"]],
  ["(xs: number[], i: number) => xs[i]", ["Array.prototype.0", "Array.prototype.*", "Object.prototype.3"], ["Array.prototype.slice", "Array.prototype.@@iterator", "Math.*"]],
  ["(o: Record<string, number>, k: string) => o[k]", ["Object.prototype.x", "*.prototype.x"], ["Array.prototype.x", "String.prototype.trim", "Math.x"]],
  ['(o: { abs?: number }) => "abs" in o', ["Object.prototype.abs"], ["Object.prototype.x"]],
  ['(k: "abs" | "max") => Math[k](1, 2)', ["Math.abs", "Math.x"], ["Number.abs"]],
  ["(o: { n: number }) => { for (const k in o) { } }", ["Object.prototype.x", "Array.prototype.x"], ["Math.x"]],
  ["(o: { size: number; n: number }) => o.n", ["Object.prototype.n", "Object.prototype.*"], ["Map.prototype.*", "Object.prototype.x"]],
  ["(o: { n?: number }) => o.n", ["Array.prototype.*", "Number.*"], ["Array.prototype.x"]],
  ["(o: { n?: number }) => { const { n } = o }", ["Array.prototype.*", "Array.prototype.n"], ["Array.prototype.x"]],
  ["(o: { size: number }) => o.size", ["Map.prototype.*", "Map.prototype.size"], ["Map.prototype.has"]],
  ["(s: string) => s.trim()", ["String.prototype.trim", "Object.prototype.trim", "*.prototype.trim"], ["Array.prototype.trim", "String.trim", "Number.prototype.trim"]],
  ["(s: string) => s.hasOwnProperty('a')", ["String.prototype.hasOwnProperty", "Object.prototype.hasOwnProperty"], []],
  ["(xs: number[]) => [...xs]", ["Array.prototype.@@iterator", "ArrayIterator.prototype.next"], ["Array.prototype.slice"]],
  ["(xs: number[]) => { let a: any; [a] = xs }", ["Array.prototype.@@iterator"], ["Array.prototype.slice"]],
  ["(x: unknown) => x instanceof Array", ["Array.@@hasInstance", "Function.prototype.@@hasInstance", "globalThis.Array"], ["Array.prototype.slice"]],
  ["(x: number) => x === 1 && !!x", [], ["Number.prototype.@@toPrimitive", "Number.prototype.valueOf"]],
  ["(d: Date) => d === d ? d : d ?? d", [], ["Date.prototype.@@toPrimitive", "Date.prototype.valueOf"]],
  ["(d: Date) => (d as any) + 1", ["Date.prototype.@@toPrimitive", "Object.prototype.valueOf"], ["Date.prototype.getDay"]],
  ["(x: number) => Number.isInteger(x)", ["Number.isInteger", "Number.*"], ["Number.prototype.valueOf", "String.prototype.*", "Object.prototype.valueOf"]],
  ["(x: any) => Number.isInteger(x)", ["Object.prototype.valueOf"], ["Number.prototype.trim"]],
  ["(x: any) => String(x)", ["Object.prototype.toString", "Array.prototype.join"], ["Array.prototype.slice"]],
  ["() => N", ["Math.abs"], ["Math.max"]],
  ["() => E.a", ["Math.abs"], ["Math.max"]],
  ["() => later()", [], ["Math.abs"]],
  ["function (x: number) { return Math.abs(x) }", ["Math.abs"], ["Math.max"]],
]
const OTHERS = "const N = Math.abs(1)\nenum E { a = Math.abs(1) }\nconst later = () => Math.abs(1)\n"

/** For each member, the lines that use it; each line is a declaration `f0`, `f1`, …, behind the text `before`. */
function usersIn(before: string, lines: readonly string[], members: readonly string[], more: Readonly<Record<string, string>> = {}): ReadonlyMap<string, ReadonlySet<string>> {
  const text = `${before}${lines.join("")}export {}\n`
  return asked({ ...more, "a.ts": text }, (inputs) => {
    const functions = lines.map((line, i) => {
      const start = text.indexOf(line)
      return { id: `f${i}`, name: `f${i}`, span: { file: "a.ts", start, end: text.indexOf("\n", start) } }
    })
    const tsir = { modules: [{ functions, constants: [] }] } as unknown as TsirProgram
    return new Map(members.map((name) => {
      const [, owner, prototype, member] = /^([^.]+)(\.prototype)?\.(.+)$/.exec(name)!
      const change = { owner: owner!, side: prototype === undefined ? "static" : "instance", member: member === "*" ? undefined : member, at: { file: "b.ts", start: 0, end: 0, line: 1, column: 1 } as never } as const
      return [name, new Set(usersOf(tsir, inputs, [change]).map((use) => use.decl))]
    }))
  })
}
const declared = (code: string, i: number): string => (code.startsWith("function") ? code.replace("function", `function f${i}`) : `const f${i} = ${code}`) + "\n"

describe("the declarations that use a member", () => {
  it("are these", () => {
    const answers = usersIn(OTHERS, USERS.map(([code], i) => declared(code, i)), [...new Set(USERS.flatMap(([, uses, not]) => [...uses, ...not]))])
    const split = (i: number, names: readonly string[]) => names.filter((name) => answers.get(name)!.has(`f${i}`))
    expect(USERS.map(([code, uses, not], i) => [code, split(i, uses), split(i, not)])).toEqual(USERS.map(([code, uses]) => [code, [...uses], []]))
  })
  it("are those that run code of a package too, which may call any built-in", () => {
    const PACKAGE = {
      "node_modules/pkg/package.json": '{ "name": "pkg", "version": "1.0.0", "types": "index.d.ts" }',
      "node_modules/pkg/index.d.ts": "export declare function run(): void\nexport interface Machine { readonly n: number; go(): void }\n",
    }
    const uses = ["() => run()", "() => pkg.run()", "(m: Machine) => m.go()", "() => [1].map(run)"]
    const not = ["(m: Machine) => m.n", "(o: { run(): void }) => o.run()", "(x: number) => x"]
    const answers = usersIn('import { run, type Machine } from "pkg"\nimport * as pkg from "pkg"\n', [...uses, ...not].map(declared), ["Math.abs"], PACKAGE)
    expect([...answers.get("Math.abs")!].toSorted()).toEqual(uses.map((_, i) => `f${i}`))
  })
})

describe("a checker that fails to answer one question", () => {
  const LINES = ["(x: number) => Math.max(x, 1)", "() => N", "() => new Map<string, number>()", "(d: Date) => d.getTime()", "(x: number) => x", "(s: string) => parseInt(s, 10)"]
  const text = `const N = Math.max(1, 2)\n${LINES.map(declared).join("")}export {}\n`
  const PACKAGE = {
    "node_modules/pkg/package.json": '{ "name": "pkg", "version": "1.0.0", "types": "index.d.ts" }',
    "node_modules/pkg/index.d.ts": "export declare function run(o: unknown): void\n",
  }
  /** What is said of each declaration when the question `lost` gets no answer, whether code gets every built-in, how many nodes run changed code, and the
   * number of questions. */
  const saidOf = (writes: string, lost: number) =>
    asked({ "a.ts": text, "b.ts": `${writes}\nexport {}\n`, ...PACKAGE }, (inputs) => {
      const functions = LINES.map((line, i) => {
        const start = text.indexOf(declared(line, i))
        return { id: `v:a.ts#f${i}`, name: `f${i}`, span: { file: "a.ts", start, end: text.indexOf("\n", start) } }
      })
      const tsir = { modules: [{ functions, constants: [] }] } as unknown as TsirProgram
      const nodes = (node: Node): readonly Node[] => [node, ...children(node).flatMap(nodes)]
      const all = nodes(inputs.sourceFiles.find((file) => file.fileName.endsWith("/a.ts"))!)
      let questions = 0
      probeNativeReads(() => {
        if (questions++ === lost) throw new Error("injected checker panic")
      })
      try {
        const written = builtInWrites(inputs)
        const said = new Map<string, "refused" | "assumed">()
        // (The entry of the whole program is there for the refused functions too, which no real program holds.)
        for (const { id } of builtInAssumptions(tsir, inputs, written, new Set())) if (id !== "a:realm.1.unshown") said.set(id.split(".")[2]!, "assumed")
        for (const { decl } of usersOf(tsir, inputs, written.changes)) said.set(decl.slice("v:a.ts#".length), "refused")
        const runs = runsOneOf(inputs, written.changes)
        return { said, gives: written.receiving.length > 0 || written.unshown.receiving.length > 0, runs: all.filter(runs).length, questions }
      } finally {
        probeNativeReads(undefined)
      }
    }, ["ES2015"])
  it.each([
    ["a name and a package", 'import { run } from "pkg"\nconst m: any = Math; m.max = () => 7\nrun(Map)', { f0: "refused", f1: "refused", f2: "assumed" }],
    ["an object that is not shown", "export const put = (o: Date): void => { (o as any).getTime = () => 1 }", { f3: "assumed" }],
    ["a name of the global object", "(globalThis as any).parseInt = 1", { f5: "refused" }],
    ["code behind another name", "const all: any = globalThis; const p = all.Date.prototype; p.mine = function (this: any) { this.v = 2 }", {}],
    ["code on a prototype", "(Date.prototype as any).mine = function (this: any) { this.v = 2 }", {}],
  ])("leaves out nothing that is said with it, whichever question it is: %s", (_, writes, expected) => {
    const whole = saidOf(writes, -1)
    expect(Object.fromEntries([...whole.said].toSorted())).toEqual(expected)
    expect(whole.questions).toBeGreaterThan(20)
    const left: string[] = []
    for (let at = 0; at < whole.questions; at++) {
      const { said, gives, runs } = saidOf(writes, at)
      for (const [decl, how] of whole.said) if (said.get(decl) !== "refused" && said.get(decl) !== how) left.push(`${at}: ${decl} was ${how}, now ${said.get(decl)}`)
      if (whole.gives && !gives) left.push(`${at}: the code that gets each built-in`)
      if (runs < whole.runs) left.push(`${at}: ${runs} of ${whole.runs} nodes run changed code`)
    }
    expect(left).toEqual([])
  }, 300_000)
})
