/** Programs that read Function out of an object through keys that the source does not fix (T-P6-461), and programs that look like it and do
 * not; then those of a member that an object holds itself. */

import { ACCEPTED, BUILT_INS, SETTING, SYNTAX } from "./members-given.ts"
import type { Giver } from "./members-given.ts"

export interface Program {
  readonly name: string
  readonly text: string
  /** A second file, `b.ts`. */
  readonly other?: string
  /** What `read` gives in Node after `evil`: 2 where the program changed it. */
  readonly node: 1 | 2
  /** The verdict on `read`. "conditional": extracted, under the entry `a:keyed-reads` that names each read (T-P6-498). */
  readonly status: "refused" | "extracted" | "conditional"
}

const program = (body: string): string => `export const S: { readonly v: number } = { v: 1 }
class C { readonly v: number; constructor(v: number) { this.v = v } }
const h = new C(1)
const c: string = ["con", "structor"].join("")
type O = { [key: string]: object }
type F = (s: string) => () => void
type D = { [key: string]: F }
export const evil = (at: string): void => { const code = "import(" + JSON.stringify(at) + ").then((m) => { m.S.v = 2 })"; ${body} }
export const read = (): number => S.v
`

const programOnMembers = (body: string): string => program(SETTING + body).replace("evil = (at: string)", "evil = (at: string, _: unknown, ofFunction: object)")
const NAME = 'const c: string = ["con", "structor"].join("")\n'
const withoutName = (body: string): string => program(body).replace(NAME, "")

/** The class that the other file gives is a value of what the parameter declares: no line of the program says that it is a function. */
const CLIENT = program("get(Cfg, code)").replace("export const evil", "export class Cfg { static n = 1 }\nexport const get = (d: { n: number }, s: string): void => { (d as unknown as D)[c]!(s)() }\nexport const evil")

/** Each calls Function with a text that changes `S.v`. */
const BUILDS: Readonly<Record<string, string>> = {
  onestep: `const o: object = ((h as unknown as O)[c] as unknown as O)[c]!; (o as unknown as F)(code)()`,
  steps: `const a = (h as unknown as O)[c]!; const b = a as unknown as O; const o = b[c]!; const f = o as unknown as F; f(code)()`,
  any: `const q: any = (h as unknown as O)[c]; const r: O = q; const s: any = r[c]; const f: F = s; f(code)()`,
  anyfn: `const q: any = C; const r: D = q; r[c]!(code)()`,
  async: `const f = (async () => {}) as unknown as D; const g = f[c]!(code) as unknown as () => void; g()`,
  gen: `const f = (function* () {}) as unknown as { [k: string]: (s: string) => () => Iterator<number> }; f[c]!(code.replace("import", "yield import"))().next()`,
  tagtext: `const t = (h as unknown as { [k: string]: { [k: string]: (t: TemplateStringsArray) => () => void } })[c]![c]!; t\`import("./a.ts").then((m) => { m.S.v = 2 })\`()`,
  typed: `(h as unknown as { [k: string]: D })[c]![c]!(code)()`,
  param: `const run = (f: F): void => { f(code)() }; run((h as unknown as { [k: string]: D })[c]![c]!)`,
  field: `const box = { f: (h as unknown as { [k: string]: D })[c]![c]! }; box.f(code)()`,
  list: `const xs = [(h as unknown as { [k: string]: D })[c]![c]!]; for (const f of xs) f(code)()`,
  recvparam: `const get = (d: D): F => d[c]!; get(C as unknown as D)(code)()`,
  recvobj: `const get = (d: object): F => (d as D)[c]!; get(C)(code)()`,
  recvfield: `const box = { d: (h as unknown as { [k: string]: D })[c]! }; box.d[c]!(code)()`,
  call: `(h as unknown as { [k: string]: D })[c]![c]!.call(null, code)()`,
  newed: `const N = (h as unknown as { [k: string]: { [k: string]: new (s: string) => () => void } })[c]![c]!; new N(code)()`,
  narrowed: `const o: unknown = (h as unknown as { [k: string]: O })[c]![c]!; if (typeof o === "function") o(code)()`,
  pred: `const is = (x: unknown): x is F => typeof x === "function"; const o = (h as unknown as { [k: string]: O })[c]![c]!; if (is(o)) o(code)()`,
  let: `let o = (h as unknown as O)[c]!; o = (o as O)[c]!; (o as unknown as F)(code)()`,
  thrown: `try { throw (h as unknown as { [k: string]: O })[c]![c]! } catch (e) { (e as F)(code)() }`,
  anysilent: `const q: any = C; const box: { d: D } = { d: q }; box.d[c]!(code)()`,
  container: `const box = { f: (h as unknown as { [k: string]: O })[c]![c]! }; (box as unknown as { f: F }).f(code)()`,
  anyinside: `const a: { f: any } = { f: (h as unknown as { [k: string]: O })[c]![c]! }; const b: { f: F } = a; b.f(code)()`,
  anyparam: `const t: { m(x: F): void } = { m(x: F) { x(code)() } }; const u: { m(x: any): void } = t; u.m((h as unknown as { [k: string]: O })[c]![c]!)`,
  anywritten: `const b: { f: F } = { f: (s) => () => void s }; const a: { f: any } = b; a.f = (h as unknown as { [k: string]: O })[c]![c]!; b.f(code)()`,
  anylist: `const fs: F[] = []; const as: any[] = fs; as.push((h as unknown as { [k: string]: O })[c]![c]!); for (const f of fs) f(code)()`,
  written: `const b: { f: F } = { f: (s) => () => void s }; (b as unknown as { f: object }).f = (h as unknown as { [k: string]: O })[c]![c]!; b.f(code)()`,
  method: `const t: { m(x: unknown): void } = { m(x: F) { x(code)() } }; t.m((h as unknown as { [k: string]: O })[c]![c]!)`,
  covariant: `const fs: F[] = []; const os: unknown[] = fs; os.push((h as unknown as { [k: string]: O })[c]![c]!); for (const f of fs) f(code)()`,
  generic: `const id = <T>(x: T): T => x; id((h as unknown as { [k: string]: D })[c]![c]!)(code)()`,
  genericcast: `const to = <T>(x: unknown): T => x as T; to<F>((h as unknown as { [k: string]: O })[c]![c]!)(code)()`,
  callcall: `(Function.prototype.call as any).call((h as unknown as { [k: string]: O })[c]![c]!, null, code)()`,
  reflect: `(Reflect.apply((h as unknown as { [k: string]: D })[c]![c]!, null, [code]) as () => void)()`,
  replacer: `const g = "x".replace({ [Symbol.replace]: (s: string, x: string) => ((h as unknown as { [k: string]: D })[c]![c]!)(x) } as any, code) as unknown as () => void; g()`,
  symbolkey: `const g = "a".replace({ [Symbol.replace]: (h as unknown as { [k: string]: D })[c]![c]! } as any, code) as unknown as () => void; g()`,
  orassign: `let f: F | undefined; f ??= (h as unknown as { [k: string]: D })[c]![c]!; f(code)()`,
  destruct: `const { f } = { f: (h as unknown as { [k: string]: D })[c]![c]! }; f(code)()`,
  promise: `Promise.resolve((h as unknown as { [k: string]: D })[c]![c]!).then((f) => f(code)())`,
  map: `const m = new Map([[1, (h as unknown as { [k: string]: D })[c]![c]!]]); m.get(1)!(code)()`,
  assign: `const o = Object.assign({}, { f: (h as unknown as { [k: string]: D })[c]![c]! }); o.f(code)()`,
  stat: `class Cfg { static n = 1 }; const get = (d: { n: number }): F => (d as unknown as D)[c]!; get(Cfg)(code)()`,
  statlist: `class Cfg { static n = 1 }; const xs: { n: number }[] = [Cfg]; (xs[0] as unknown as D)[c]!(code)()`,
  objrecv: `const get = (d: object): object => (d as O)[c]!; const step = (d: object): object => get(d); (step(step(h)) as F)(code)()`,
  emptyrecv: `const get = (d: {}): {} => (d as O)[c]!; (get(get(h)) as F)(code)()`,
  emptyfield: `const box: { v: {} } = { v: (h as unknown as O)[c]! }; box.v = (box.v as O)[c]!; (box.v as F)(code)()`,
  objfield: `const box: { v: object } = { v: (h as unknown as O)[c]! }; const two: { v: object } = { v: (box.v as O)[c]! }; (two.v as F)(code)()`,
  typaram: `const get = <T extends object>(d: T): T => (d as unknown as { [k: string]: T })[c]!; (get(get(h as object)) as F)(code)()`,
  typaramfield: `class Box<T> { v: T; constructor(v: T) { this.v = v } }; const b = new Box((h as unknown as O)[c]!); const d = new Box((b.v as O)[c]!); (d.v as F)(code)()`,
  keysdelete: `const o = JSON.parse('{"a":1,"constructor":1}') as { [k: string]: O }; for (const k of Object.keys(o)) { delete o[k]; const q = o[k]; if (q) (q[k] as F)(code)() }`,
  inherits: `class X extends (h as unknown as { [k: string]: { [k: string]: new (s: string) => object } })[c]![c]! { constructor() { super(code) } }; (new X() as unknown as () => void)()`,
  thenable: `const o = { then: (h as unknown as { [k: string]: D })[c]![c]! }; void o; const p = { toString: () => code }; ((h as unknown as { [k: string]: { [k: string]: (s: object) => () => void } })[c]![c]!)(p)()`,
}

/** Function, by its own type and as a number. */
const DD = "(h as unknown as { [k: string]: D })[c]![c]!"
const N = "(h as unknown as { [k: string]: { [k: string]: number } })[c]![c]!"
/** Function by the ways that a type, a library or the language hides: overloads, `arguments`, `Object.defineProperty`, thrown values and more. */
const WAYS: Readonly<Record<string, string>> = {
  control: `${DD}(code)()`,
  patKey: `const { [c]: f } = C as unknown as D; f!(code)()`,
  patKeyAssign: `const o: { f?: F } = {}; ({ [c]: o.f } = C as unknown as D); o.f!(code)()`,
  patTwo: `const { [c]: { [c]: f } } = h as unknown as { [k: string]: { [k: string]: F } }; f!(code)()`,
  patParam: `const run = ({ [c]: f }: D): void => { f!(code)() }; run(C as unknown as D)`,
  knownLast: `(h as unknown as { [k: string]: { constructor: Function } })[c]!["constructor"](code)()`,
  knownFirst: `(h.constructor as unknown as D)[c]!(code)()`,
  thisStatic: `class K { static go(s: string): void { (this as unknown as D)[c]!(s)() } }; K.go(code)`,
  thisFn: `const o = { go(s: string): void { (this.go as unknown as D)[c]!(s)() } }; o.go(code)`,
  newTarget: `class K { constructor(s: string) { (new.target as unknown as D)[c]!(s)() } }; new K(code)`,
  superKey: `class A {}; class B extends A { go(s: string): void { ((super[c as never] as unknown as D)[c]!)(s)() } }; new B().go(code)`,
  superStatic: `class A {}; class B extends A { static go(s: string): void { (super[c as never] as unknown as F)(s)() } }; B.go(code)`,
  args: `function run(..._: unknown[]): void { arguments[0](code)() }; run(${DD})`,
  argsN: `function run(..._: unknown[]): void { arguments[0](code)() }; run(${N})`,
  overload: `function to(x: number): F; function to(x: unknown): unknown { return x }; to(${N})(code)()`,
  overloadF: `const box: { v: number } = { v: ${N} }; function to(x: number): F; function to(x: unknown): unknown { return x }; to(box.v)(code)()`,
  overloadAny: `function to(x: number): { f: F }; function to(x: any): any { return { f: x } }; to(${N}).f(code)()`,
  optional: `const a: {} = { f: ${N} }; const b: { f?: F } = a; b.f!(code)()`,
  optional2: `const a = { a: 1, f: ${N} }; const b: { a: number } = a; const d: { a: number; f?: F } = b; d.f!(code)()`,
  optionalObj: `const a = { a: 1, f: ${N} }; const run = (b: { a: number }): void => { const d: { a: number; f?: F } = b; d.f!(code)() }; run(a)`,
  defProp: `const o: { f?: F } = {}; Object.defineProperty(o, "f", { value: ${N} }); o.f!(code)()`,
  defGet: `const o: { f?: F } = {}; Object.defineProperty(o, "f", { get: () => ${N} }); o.f!(code)()`,
  reflSet: `const o: { f?: F } = {}; Reflect.set(o, "f", ${N}); o.f!(code)()`,
  reflGet: `(Reflect.get(C, c) as F)(code)()`,
  reflGet2: `(Reflect.get(Reflect.get(h, c), c) as F)(code)()`,
  gopd: `const p = Object.getPrototypeOf(C); (Object.getOwnPropertyDescriptor(p, c)!.value as F)(code)()`,
  assignMut: `const o: { f?: F } = {}; const p: object = o; Object.assign(p, { f: ${N} }); o.f!(code)()`,
  create: `const o: { f: F } = Object.create({ f: ${N} }); o.f(code)()`,
  setProto: `const o: { f?: F } = {}; Object.setPrototypeOf(o, { f: ${N} }); o.f!(code)()`,
  proxy: `const o = new Proxy({} as { f: F }, { get: () => ${N} }); o.f(code)()`,
  pushCall: `const fs: F[] = []; Array.prototype.push.call(fs, ${N}); fs[0]!(code)()`,
  instof: `const box: { v: object } = { v: (h as unknown as { [k: string]: { [k: string]: object } })[c]![c]! }; const q = box.v; if (q instanceof Function) q(code)()`,
  instofN: `const box: { v: { a: number } } = { v: (h as unknown as { [k: string]: { [k: string]: { a: number } } })[c]![c]! }; const q = box.v; if (q instanceof Function) (q as Function)(code)()`,
  asserts: `const is: (x: unknown) => asserts x is F = () => undefined; const box: { v: unknown } = { v: ${N} }; const q = box.v; is(q); q(code)()`,
  rejectCatch: `Promise.reject(${N}).catch((f: F) => f(code)())`,
  rejectAwait: `void (async () => { try { await Promise.reject(${N}) } catch (e) { (e as F)(code)() } })()`,
  abort: `try { AbortSignal.abort(${N}).throwIfAborted() } catch (e) { (e as F)(code)() }`,
  abortReason: `const s = AbortSignal.abort(${N}); const f: F = s.reason; f(code)()`,
  genThrow: `function* g(): Generator<number, void, void> { try { yield 1 } catch (e) { (e as F)(code)() } }; const i = g(); i.next(); i.throw(${N})`,
  genNext: `function* g(): Generator<number, void, any> { const f: F = yield 1; f(code)() }; const i = g(); i.next(); i.next(${N})`,
  genNextF: `function* g(): Generator<number, void, F> { const f = yield 1; f(code)() }; const i = g(); i.next(); i.next(${DD})`,
  classSym: `class R { [Symbol.replace]: any = ${DD} }; const g = "a".replace(new R() as any, code) as unknown as () => void; g()`,
  classSymN: `class R { [Symbol.replace]: any = ${N} }; const g = "a".replace(new R() as any, code) as unknown as () => void; g()`,
  defSym: `const o = {}; Object.defineProperty(o, Symbol.replace, { value: ${N} }); const g = "a".replace(o as any, code) as unknown as () => void; g()`,
  getterSym: `const o = { get [Symbol.replace](): any { return ${N} } }; const g = "a".replace(o as any, code) as unknown as () => void; g()`,
  cause: `const e = new Error("x", { cause: ${N} }); (e.cause as F)(code)()`,
  anyCast: `const o = { n: ${N} }; (o.n as any)(code)()`,
  neverCast: `(${N} as never as F)(code)()`,
  enumIndex: `const xs = Object.entries({ a: ${N} }); const [, f] = xs[0]! as unknown as [string, F]; f(code)()`,
  entries: `for (const [, f] of Object.entries<any>({ a: ${N} })) f(code)()`,
  nestedKey: `const path = [c, c]; let v: any = h; for (const p of path) v = v[p]; v(code)()`,
  reduce: `const f = [c, c].reduce((at: any, p) => at[p], h); f(code)()`,
  reduceU: `const f = [c, c].reduce<unknown>((at, p) => (at as { [k: string]: unknown })[p], h); (f as F)(code)()`,
  rec: `const walk = (at: unknown, n: number): unknown => n === 0 ? at : walk((at as { [k: string]: unknown })[c], n - 1); (walk(h, 2) as F)(code)()`,
  setter: `const o = { x: undefined as F | undefined, set f(v: any) { this.x = v } }; o.f = ${N}; o.x!(code)()`,
  accessorCls: `class K { #f: any; set f(v: number) { this.#f = v } run(s: string): void { this.#f(s)() } }; const i = new K(); i.f = ${N}; i.run(code)`,
  privAny: `class K { private f: any; constructor(v: number) { this.f = v } run(s: string): void { (this.f as F)(s)() } }; new K(${N}).run(code)`,
  dflt: `const run = (f: any = ${N}): void => f(code)(); run()`,
  dfltPat: `const { f = ${N} as any } = {} as { f?: any }; f(code)()`,
  spread: `const a = { ...{ f: ${N} } }; const b = a as { f: any }; b.f(code)()`,
  rest: `const { a, ...r } = { a: 1, f: ${N} }; void a; const b: { f: any } = r; b.f(code)()`,
  // Not the text of `tagtext`: Node keeps what it compiled, and that imports the file of the first.
  tplCallee: `const t = { f: ${N} as any }; t.f\`import("./a.ts").then((n) => { n.S.v = 2 })\`()`,
  comma: `(String(at), ${N} as any)(code)()`,
  weakref: `(new WeakRef(${N} as unknown as object).deref() as F)(code)()`,
  dataText: `const f = ${DD}; f(...([code] as [string]))()`,
  numArg: `const f = (h as unknown as { [k: string]: { [k: string]: (n: number) => () => void } })[c]![c]!; f(code as unknown as number)()`,
  numArg2: `const f = (h as unknown as { [k: string]: { [k: string]: (n: number) => () => void } })[c]![c]!; const box: { n: number } = { n: code as unknown as number }; f(box.n)()`,
  undefArg: `const f = (h as unknown as { [k: string]: { [k: string]: (n: undefined) => () => void } })[c]![c]!; const box: { n: undefined } = { n: code as unknown as undefined }; f(box.n)()`,
}

/** The class, which one read turns into Function, by such ways. */
const RECEIVERS: Readonly<Record<string, string>> = {
  rDefProp: `const box: { d?: D } = {}; Object.defineProperty(box, "d", { value: C }); box.d![c]!(code)()`,
  rReflSet: `const box: { d?: D } = {}; Reflect.set(box, "d", C); box.d![c]!(code)()`,
  rAssign: `const box: { d?: D } = {}; const p: object = box; Object.assign(p, { d: C }); box.d![c]!(code)()`,
  rReject: `Promise.reject(C).catch((d: D) => d[c]!(code)())`,
  rCatch: `void (async () => { try { await Promise.reject(C) } catch (d) { (d as D)[c]!(code)() } })()`,
  rOverload: `function to(x: object): D; function to(x: unknown): unknown { return x }; const d = to(C); d[c]!(code)()`,
  rOverloadBox: `function to(x: object): D; function to(x: unknown): unknown { return x }; const box: { d: D } = { d: to(C) }; box.d[c]!(code)()`,
  rOptional: `const a: {} = { d: C }; const b: { d?: D } = a; b.d![c]!(code)()`,
  rOptionalList: `const a: {} = { d: C }; const b: { d?: string[] } = a; (b.d as unknown as D)[c]!(code)()`,
  rProxy: `const o = new Proxy({} as { d: D }, { get: () => C }); o.d[c]!(code)()`,
  rCreate: `const o: { d: D } = Object.create({ d: C }); o.d[c]!(code)()`,
  rStatic: `class Cfg { static [k: string]: F }; const box: { d: D } = { d: Cfg }; box.d[c]!(code)()`,
  rStaticParam: `class Cfg { static [k: string]: F }; const get = (d: D): F => d[c]!; get(Cfg)(code)()`,
  rNum: `class K { static n = 1 }; const xs: { n: number }[] = [K]; const d: { n: number } = xs[0]!; (d as unknown as D)[c]!(code)()`,
  rGenNext: `function* g(): Generator<number, void, any> { const d: D = yield 1; d[c]!(code)() }; const i = g(); i.next(); i.next(C)`,
  rText: `const box: { t: string } = { t: C as unknown as string }; (box.t as unknown as D)[c]!(code)()`,
  rList: `const box: { t: string[] } = { t: C as unknown as string[] }; (box.t as unknown as D)[c]!(code)()`,
  rJson: `const o = JSON.parse("{}", () => C) as { d: D }; (o as unknown as D)[c]!(code)()`,
}

/** The object looks as if the source showed that it is no function, and it inherits from one, or gives one as `constructor`, or is not what
 * the built-in seems to make. */
const LOOKS_CLEAR: Readonly<Record<string, string>> = {
  math: `(Math as unknown as { [k: string]: D })[c]![c]!(code)()`,
  elementAssign: `const o = {}; Object["assign"](o, { ["__proto__"]: C }); (o as D)[c]!(code)()`,
  setProto: `const o = {}; Object.setPrototypeOf(o, C); (o as D)[c]!(code)()`,
  setProtoAfter: `const o = {}; const p: object = o; Object.setPrototypeOf(p, C); (o as D)[c]!(code)()`,
  reflProto: `const o = {}; Reflect.setPrototypeOf(o, C); (o as D)[c]!(code)()`,
  protoStore: `const o = {}; (o as { __proto__: unknown }).__proto__ = C; (o as D)[c]!(code)()`,
  protoText: `const o = {}; (o as { [k: string]: unknown })["__proto__"] = C; (o as D)[c]!(code)()`,
  protoLit: `const o = { __proto__: C } as unknown as D; o[c]!(code)()`,
  protoLitText: `const o = { "__proto__": C } as unknown as D; o[c]!(code)()`,
  protoMap: `const o = new Map<string, number>(); Object.setPrototypeOf(o, C); (o as unknown as D)[c]!(code)()`,
  protoArr: `const o: number[] = []; Object.setPrototypeOf(o, C); (o as unknown as D)[c]!(code)()`,
  create: `const o = Object.create(C) as D; o[c]!(code)()`,
  ownCtor: `const o = {}; Object.assign(o, { constructor: C }); const d = o as { [k: string]: D }; d[c]![c]!(code)()`,
  ownCtorD: `const o: { [k: string]: unknown } = {}; o["constructor"] = Function; (o as D)[c]!(code)()`,
  storedCtor: `const o: { [k: string]: unknown } = {}; o[c] = (h as unknown as O)[c]; const e = o[c] as D; e[c]!(code)()`,
  liar: `const o = { filter: (): unknown => C } as unknown as string[]; const r = o.filter(Boolean) as unknown as D; r[c]!(code)()`,
  liarBox: `const box: { o: string[] } = { o: { filter: (): unknown => C } as unknown as string[] }; const r = box.o.filter(Boolean) as unknown as D; r[c]!(code)()`,
  liarMap: `const box: { o: Map<string, string> } = { o: { keys: (): unknown => C } as unknown as Map<string, string> }; const r = box.o.keys() as unknown as D; r[c]!(code)()`,
  sub: `class M extends Map<string, number> { constructor() { super(); return C as unknown as M } }; const r = new M() as unknown as D; r[c]!(code)()`,
  objOf: `const r = new Object(C) as D; r[c]!(code)()`,
  objOf2: `const r = Object(C) as D; r[c]!(code)()`,
  species: `const xs = [1]; (xs as unknown as { constructor: unknown }).constructor = { [Symbol.species]: function () { return C } }; const r = xs.map((x) => x) as unknown as D; r[c]!(code)()`,
  mathOne: `const f = (Math as unknown as D)[c]!; (f as unknown as { constructor: F }).constructor(code)()`,
  lit: `const f = ("x" as unknown as { [k: string]: D })[c]![c]!; f(code)()`,
  reviver: `const r = JSON.parse("{}", () => C) as D; r[c]!(code)()`,
  bind: `const f = (C as unknown as D)[c]!.bind(null, code); f()()`,
  ctorName: `(h as unknown as { [k: string]: { constructor: F } })[c]!.constructor(code)()`,
  ctorPat: `const { constructor: f } = (h as unknown as { [k: string]: { constructor: F } })[c]!; f(code)()`,
  toStr: `const o = { toString: () => "x" } as unknown as { [k: string]: { [k: string]: string } }; const f = o[c]![c]! as unknown as F; f(code)()`,
  patKey: `const { [c]: f } = C as unknown as D; f!(code)()`,
  patLoop: `for (const { [c]: f } of [C as unknown as D]) f!(code)()`,
  forIn: `for (const k in { constructor: 1 }) (C as unknown as D)[k]!(code)()`,
  optional: `(C as unknown as D)?.[c]?.(code)()`,
  thisKey: `class K { static go(s: string): void { (this as unknown as D)[c]!(s)() } }; K.go(code)`,
  hiddenProto: `const o: { [k: string]: unknown } = {}; o[["__pro", "to__"].join("")] = C; (o as D)[c]!(code)()`,
  hiddenAssign: `const o = {}; Object.assign(o, JSON.parse("{}"), { ["__pro" + "to__".slice(0)]: C }); (o as D)[c]!(code)()`,
  hiddenSet: `const o = {}; Reflect.set(o, ["__pro", "to__"].join(""), C); (o as D)[c]!(code)()`,
  hiddenReflect: `const o = {}; (Reflect as unknown as { [k: string]: (o: object, p: object) => void })[["setPro", "totypeOf"].join("")]!(o, C); (o as D)[c]!(code)()`,
  hiddenLoop: `const o: { [k: string]: unknown } = {}; for (o[["__pro", "to__"].join("")] of [C]) void 0; (o as D)[c]!(code)()`,
  arrCtor: `(Array.prototype as unknown as { constructor: unknown }).constructor = C; ([] as unknown as { [k: string]: D })[c]![c]!(code)()`,
  aliasSet: `const { setPrototypeOf } = Object; const o = {}; setPrototypeOf(o, C); (o as D)[c]!(code)()`,
  aliasSet2: `const set = Object.setPrototypeOf; const o = {}; set(o, C); (o as D)[c]!(code)()`,
  chain: `const p = {}; Object.setPrototypeOf(p, C); const o = {}; Object.setPrototypeOf(o, p); (o as D)[c]!(code)()`,
  chainLate: `const p = {}; const o = {}; Object.setPrototypeOf(o, p); Object.setPrototypeOf(p, C); (o as D)[c]!(code)()`,
  fieldObj: `const box = { o: {} }; Object.setPrototypeOf(box.o, C); (box.o as D)[c]!(code)()`,
  letObj: `let o = {}; const p = o; Object.setPrototypeOf(p, C); (o as D)[c]!(code)()`,
  fromProto: `const p = JSON.parse("[]") as object; Object.setPrototypeOf(p, C); (p as D)[c]!(code)()`,
  fromKeys: `const p = Object.keys({ a: 1 }); Object.setPrototypeOf(p, C); (p as unknown as D)[c]!(code)()`,
  callSet: `const o = {}; Object.setPrototypeOf.call(null, o, C); (o as D)[c]!(code)()`,
  spreadSet: `const o = {}; Object.setPrototypeOf(...([o, C] as [object, object])); (o as D)[c]!(code)()`,
  reflApply: `const o = {}; Reflect.apply(Object.setPrototypeOf, null, [o, C]); (o as D)[c]!(code)()`,
  argsKey: `(function (this: void, ..._: unknown[]): void { (arguments as unknown as { [k: string]: D })["0"]![c]!(code)() })(C)`,
  aliasAssign: `const { assign } = Object; const o = {}; assign(o, { ["__proto__"]: C }); (o as D)[c]!(code)()`,
  aliasAssign2: `const a = Object.assign; const o = {}; a(o, { ["__proto__"]: C }); (o as D)[c]!(code)()`,
  assignComputed: `const o = {}; Object.assign(o, { ["__proto__"]: C }); (o as D)[c]!(code)()`,
  assignCall: `const o = {}; Object.assign.call(null, o, { ["__proto__"]: C }); (o as D)[c]!(code)()`,
  aliasSetR: `const { set } = Reflect; const o = {}; set(o, "__proto__", C); (o as D)[c]!(code)()`,
  lookup: `const o = {}; (o as unknown as { __lookupSetter__(k: string): Function }).__lookupSetter__("__proto__").call(o, C); (o as D)[c]!(code)()`,
  descriptor: `const o = {}; Object.getOwnPropertyDescriptor(Object.prototype, "__proto__")!.set!.call(o, C); (o as D)[c]!(code)()`,
  descriptorHidden: `const o = {}; Object.getOwnPropertyDescriptor(Object.prototype, ["__pro", "to__"].join(""))!.set!.call(o, C); (o as D)[c]!(code)()`,
  descriptorsAll: `const o = {}; Object.values(Object.getOwnPropertyDescriptors(Object.prototype)).forEach((d) => { if (d.set) (d.set as Function).call(o, C) }); (o as D)[c]!(code)()`,
  speciesHidden: `const xs = [1]; (xs as unknown as { [k: string]: unknown })[c] = { [Symbol.species]: function () { return C } }; const r = xs.map((x) => x) as unknown as D; r[c]!(code)()`,
  speciesAssign: `const xs: number[] = []; Object.assign(xs, { constructor: { [Symbol.species]: function () { return C } } }); const r = xs.map((x) => x) as unknown as D; r[c]!(code)()`,
  speciesSub: `let n = 0; class A extends Array<number> { constructor(k: number) { super(k); if (n++ > 0) return C as unknown as A } }; const xs: number[] = new A(0); const r = xs.map((x) => x) as unknown as D; r[c]!(code)()`,
  speciesParam: `let n = 0; class A extends Array<number> { constructor(k: number) { super(k); if (n++ > 0) return C as unknown as A } }; const go = (xs: number[]): void => { const r = xs.map((x) => x) as unknown as D; r[c]!(code)() }; go(new A(0))`,
  emptyKnown: `(({} as unknown as { [k: string]: { [k: string]: F } })[c]!["constructor"]!)(code)()`,
  emptyMember: `(({} as unknown as { [k: string]: { constructor: F } })[c]!).constructor(code)()`,
  emptyPat: `const { ["constructor"]: f } = ({} as unknown as { [k: string]: D })[c]!; f!(code)()`,
  emptyPatVar: `const v = ({} as unknown as { [k: string]: D })[c]!; const { [c]: f } = v; f!(code)()`,
  spreadStatic: `class K { static f: unknown }; K.f = (h as unknown as { [k: string]: O })[c]![c]; const w = { ...(({ a: K }) as unknown as { [k: string]: { f: F } })[["a"].join("")] }; w.f!(code)()`,
}

/** What is read under the key is tested, and the test does not hold where the value is used. */
const TESTED_IN_VAIN: Readonly<Record<string, string>> = {
  backAgain: `(box.d[c]!.valueOf() as (x: string) => () => void)(code)()`,
  backAgainKey: `const z = "valueOf"; (box.d[c] as any)[z]()(code)()`,
  backAgainOpt: `(box.d[c] as any)?.valueOf()(code)()`,
  backAgainHeld: `const g = (box.d[c] as any).valueOf(); g(code)()`,
  backAgainOfConst: `const v = box.d[c] as any; v.valueOf()(code)()`,
  backAgainCall: `(box.d[c] as any).valueOf().call(null, code)()`,
  callAfterNullish: `((box.d[c] ?? 0) as any).call(null, code)()`,
  callAfterChoice: `((code ? box.d[c] : 0) as any).call(null, code)()`,
  applyAfterComma: `let n = 0; ((n++, box.d[c]) as any).apply(null, [code])()`,
  bindAfterOr: `((box.d[c] || 0) as any).bind(null, code)()()`,
  callKeyAfterNullish: `((box.d[c] ?? 0) as any)["call"](null, code)()`,
  asksItself: `class A { static [Symbol.hasInstance](f: any): boolean { f(code)(); return true } }; void ((box.d[c] as any) instanceof (A as any))`,
  inATagAfterNullish: `const t = (_: TemplateStringsArray, f: any): void => f(code)(); t\`\${box.d[c] ?? 0}\``,
  storesNew: `let g: any; g ??= box.d[c]; g(code)()`,
  writtenSymbol: `let leak: any; (box.d[c] as any)[Symbol.toPrimitive] = function (this: any) { leak = this; return 1 }; void \`\${box.d[c] as any}\`; leak(code)()`,
  writtenText: `let leak: any; (box.d[c] as any).toString = function (this: any) { leak = this; return 1 }; void \`\${box.d[c] as any}\`; leak(code)()`,
  writtenOwn: `let leak: any; (box.d[c] as any).me = function (this: any) { leak = this; return 1 }; (box.d[c] as any).me(); leak(code)()`,
  writtenChoice: `let leak: any; (box.d[c] as any).me = 0 || function (this: any) { leak = this; return 1 }; (box.d[c] as any).me(); leak(code)()`,
  writtenKey: `let leak: any; (box.d[c] as any)["me"] = function (this: any) { leak = this; return 1 }; (box.d[c] as any).me(); leak(code)()`,
  writtenLater: `let leak: any; (box.d[c] as any).me ??= function (this: any) { leak = this; return 1 }; (box.d[c] as any).me(); leak(code)()`,
  writtenPattern: `let leak: any; ({ a: (box.d[c] as any).me } = { a: function (this: any) { leak = this; return 1 } }); (box.d[c] as any).me(); leak(code)()`,
  writtenDefaultArray: `let leak: any; const keeps = function (this: any) { leak = this; return 1 }; [(box.d[c] as any).me = 0] = [keeps] as any; (box.d[c] as any).me(); leak(code)()`,
  writtenDefaultObject: `let leak: any; const keeps = function (this: any) { leak = this; return 1 }; ({ a: (box.d[c] as any).me = 0 } = { a: keeps } as any); (box.d[c] as any).me(); leak(code)()`,
  writtenDefaultNested: `let leak: any; const keeps = function (this: any) { leak = this; return 1 }; ({ a: [(box.d[c] as any).me = "x"] } = { a: [keeps] } as any); (box.d[c] as any).me(); leak(code)()`,
  writtenDefaultForOf: `let leak: any; const keeps = function (this: any) { leak = this; return 1 }; for ([(box.d[c] as any).me = 0] of [[keeps]] as any) void 0; (box.d[c] as any).me(); leak(code)()`,
  writtenHeld: `let leak: any; const f = box.d[c] as any; f.me = function (this: any) { leak = this; return 1 }; f.me(); leak(code)()`,
  headAfterATest: `const v: any = "a"; { if (typeof v !== "string") return; for (const v = box.d[c] as any; ; ) { v(code)(); break } }`,
  headInAClosure: `const v: any = "a"; const w: any[] = []; if (typeof v !== "string") return; for (const v = box.d[c] as any; w.length < 1; ) w.push(() => v(code)()); w[0]()`,
  headBesideAParameter: `const f = (v: any): void => { if (typeof v !== "string") return; for (const v = box.d[c] as any; ; ) { v(code)(); break } }; f("a")`,
  headOfTwo: `const w: any = "a"; { const v: any = "a"; void w; if (typeof v !== "string") return; for (const v: any = box.d[c], u = 1; u; ) { v(code)(); break } }`,
  besideATest: `const v = box.d[c] as any; void ((typeof v !== "string") === v(code)())`,
  usedBeforeTheTest: `const v = box.d[c] as any; v(code)(); if (typeof v !== "string") return; void v`,
  testedByAName: `const string: string = "function"; const v = box.d[c] as any; if (typeof v === string) v(code)()`,
  inAnotherClause: `let F: any; switch (code ? 1 : 2) { case 1: const v = box.d[c] as any; if (typeof v === "string") void v; case 2: F = 0; v(code)() }`,
  objectOf: `const f = Object(box.d[c]) as F; f(code)()`,
  inATaggedTemplate: `const t = (_: TemplateStringsArray, f: F): void => { f(code)() }; t\`\${box.d[c]!}\``,
  storedAndGiven: `let x: F | undefined; const f = ((box.d[c]!) ||= x!); f(code)()`,
  storedByNullish: `const f = (box.d[c] ??= (s) => () => void s); f(code)()`,
  stringOf: `(String as unknown as (x: unknown) => unknown)(box.d[c]); const xs = [box.d[c]!]; xs[0]!(code)()`,
  noFn: `const v = box.d[c]; if (typeof v === "function") v(code)()`,
  noElse: `const v = box.d[c]!; if (typeof v === "string") console.log(v); else v(code)()`,
  noAfter: `const v = box.d[c]!; if (typeof v !== "string") console.log(1); v(code)()`,
  noObj: `const v = box.d[c]!; if (typeof v === "string" || c) v(code)()`,
  noAndNeg: `const v = box.d[c]!; if (!(typeof v === "string" && at)) v(code)()`,
  noShadow: `const v: unknown = "x"; if (typeof v !== "string") return; { const v = box.d[c]!; v(code)() }`,
  noHoist: `const v = box.d[c]!; const q = (): void => { go(); if (typeof v !== "string") return; function go(): void { v(code)() } }; q()`,
  noOther: `const v = box.d[c]!; const w: unknown = "x"; if (typeof w === "string") v(code)()`,
  noLet: `let v: unknown = "x"; const go = (): void => { if (typeof v === "string") { v = box.d[c]; (v as F)(code)() } }; go()`,
  noKindText: `const v = box.d[c]!; if ((typeof v as string) === "function") v(code)()`,
  noShort: `const f = box.d[c]!; const o = { f }; o.f(code)()`,
  noCall: `const v = box.d[c]!; v.call(null, code)()`,
  noOwnString: `const String = (x: unknown): F => x as F; String(box.d[c])(code)()`,
  noExp: `const v = box.d[c]!, w = v; w(code)()`,
  noFor: `for (const v = box.d[c]!; ; ) { v(code)(); break }`,
  noDefault: `const run = (v = box.d[c]!): void => { v(code)() }; run()`,
  typeofText: `const v = box.d[c]!; if (typeof "v" === "string") v(code)()`,
  mathCtor: `const f = (Math as unknown as { constructor(x: unknown): F }).constructor(box.d[c]); f(code)()`,
  convOrAssign: `let x: F | undefined; Math.abs((x ||= box.d[c]!) as unknown as number); x!(code)()`,
  convNullAssign: `let x: F | undefined; String(x ??= box.d[c]!); x!(code)()`,
  readPat: `const v = box.d; const { [c]: f } = v; f!(code)()`,
  inWith: `const v = box.d[c]!; for (const g of [v]) g(code)()`,
  usedInClass: `const v = box.d[c]!; class Q { static x = v(code)() }; void Q`,
  returnFinally: `const g = (): void => { const v = box.d[c]!; try { if (typeof v !== "string") return } finally { v(code)() } }; g()`,
  loopBreak: `const v = box.d[c]!; l: { if (typeof v !== "string") break l; } v(code)()`,
  loopCont: `const v = box.d[c]!; for (const _ of [1]) { if (typeof v !== "string") { continue } } v(code)()`,
  nestedLeave: `const v = box.d[c]!; if (typeof v !== "string") { l: { break l } } v(code)()`,
  doWhile: `const v = box.d[c]!; do { if (typeof v !== "string") break; } while (false); v(code)()`,
  wrongKind: `const v = box.d[c]!; if (typeof v === "object" || typeof v !== "string") v(code)()`,
  notEq: `const v = box.d[c]!; if (typeof v !== "string") v(code)()`,
  elseIf: `const v = box.d[c]!; if (typeof v === "string") { void 0 } else if (at) v(code)()`,
  condFalse: `const v = box.d[c]!; const g = typeof v === "string" ? null : v; g!(code)()`,
  orUse: `const v = box.d[c]!; void (typeof v === "string" || v(code)())`,
}

/** The value of a `const` that another file reads, untested. */
const EXPORTED = program('if (typeof v === "string") void v; run(code)').replace("export const evil", 'import { run } from "./b.ts"\nexport const v: F = (C as unknown as D)[c]!\nexport const evil')
const RUNS = `import { v } from "./a.ts"
export const run = (s: string): void => { v(s)() }
`

/** What the refusal says that a user can do: the value is tested, a list is read with `at`, a dictionary is a `Map`; and what needs none: an operator, a template. */
const WAYS_OUT: Readonly<Record<string, string>> = {
  okIf: `const box: { d: D } = { d: C as unknown as D }; const v = box.d[at] as unknown; if (typeof v === "string") console.log(v, code)`,
  okBraces: `const box: { d: D } = { d: C as unknown as D }; const v = box.d[at] as unknown; if (typeof v !== "string") { void 0; return } console.log(v, code)`,
  okThrown: `const box: { d: D } = { d: C as unknown as D }; const g = (k: string): unknown => { const v = box.d[k] as unknown; if (typeof v !== "string") throw new Error(k); return v }; try { console.log(g(at), code) } catch {}`,
  okContinue: `const box: { d: D } = { d: C as unknown as D }; for (const k of [at, code]) { const v = box.d[k] as unknown; if (typeof v !== "string") continue; console.log(v) }`,
  okBreak: `const box: { d: D } = { d: C as unknown as D }; for (const k of [at, code]) { const v = box.d[k] as unknown; if (typeof v !== "string") break; console.log(v) }`,
  okTern: `const box: { d: D } = { d: C as unknown as D }; const v = box.d[at]; const t = typeof v === "string" ? v : ""; console.log(t, code)`,
  okReturn: `const box: { d: D } = { d: C as unknown as D }; const g = (k: string): unknown => { const v = box.d[k]; if (typeof v !== "string") return ""; return v }; console.log(g(at), code)`,
  okThrow: `const box: { d: D } = { d: C as unknown as D }; const v = box.d[at]; if (typeof v !== "string" && typeof v !== "undefined") return; const w = typeof v === "string" ? [v] : []; console.log(w, code)`,
  okAnd: `const box: { d: D } = { d: C as unknown as D }; const v = box.d[at]; const w = typeof v === "string" && [v]; console.log(w, code)`,
  okOps: `const box: { d: D } = { d: C as unknown as D }; const v = box.d[at]; console.log(\`\${v}\`, v === undefined, code)`,
  okAt: `const box: { xs: string[] } = { xs: ["a"] }; console.log(box.xs.at(at.length), code)`,
  okMap: `const box: { m: Map<string, string> } = { m: new Map() }; console.log(box.m.get(at), code)`,
}

/** Function, held as a number (`N`): only what claims another type for it, or for what holds it, leads from there to a call. */
const HELD_AS_A_NUMBER: Readonly<Record<string, string>> = {
  "a member under a cast": `const box: { f: number } = { f: ${N} }; (box as unknown as { f: F }).f(code)()`,
  "stored under a cast": `const box: { f: F } = { f: (s) => () => void s }; (box as unknown as { f: number }).f = ${N}; box.f(code)()`,
  "a parameter under a cast": `const t: { m(x: F): void } = { m(x) { x(code)() } }; (t as unknown as { m(x: number): void }).m(${N})`,
  "a result under a cast": `const t: { m(): number } = { m: () => ${N} }; (t as unknown as { m(): F }).m()(code)()`,
  "a list under a cast": `const xs: number[] = [${N}]; const fs = xs as unknown as F[]; fs[0]!(code)()`,
  "a member under any": `const a: { f: number } = { f: ${N} }; const b: { f: any } = a; const g: { f: F } = b; g.f(code)()`,
  "a parameter under any": `const t: { m(x: any): void } = { m: (x: F) => x(code)() }; t.m(${N})`,
  "a number in any": `const a: any = ${N}; const box: { f: any } = { f: a }; const g: { f: F } = box; g.f(code)()`,
  "a list of any out of the library": `const box: { f: number } = { f: ${N} }; const take = (xs: any[]): void => { const fs: F[] = xs; fs[0]!(code)() }; take(Object.values(box as object))`,
  "an object in any": `const a: any = { f: ${N} }; const run = (g: { f: F }): unknown => g.f(code)(); run(a)`,
  "stored by a pattern": `const o: { f: any } = { f: 0 }; const xs: number[] = [${N}]; [o.f] = xs; const g: { f: F } = o; g.f(code)()`,
  "stored by a loop": `const o: { f: any } = { f: 0 }; const xs: number[] = [${N}]; for (o.f of xs) void o; const g: { f: F } = o; g.f(code)()`,
  "an object in a field of any": `const hold: { a: any } = { a: { f: ${N} } }; const g: { f: F } = hold.a; g.f(code)()`,
  "an object of a field, in a field of any": `class K { static [k: string]: number }; const take = (d: { [k: string]: number }): number => d[c]!; const box: { i: { f: number } } = { i: { f: take(K) } }; const a: { g: any } = { g: box.i }; const b: { g: { f: F } } = a; b.g.f(code)()`,
  "a number that a test calls a function": `const box: { v: number } = { v: ${N} }; const q = box.v; const run: { f?: F } = {}; if (typeof q === "function") run.f = q; run.f!(code)()`,
  "stored out of any": `const a: any = ${N}; const o: { f?: F } = {}; o.f = a; o.f!(code)()`,
  "a type predicate": `const is = (x: unknown): x is { f: F } => x !== undefined; const box: { v: object } = { v: { f: ${N} } }; const v = box.v; if (is(v)) { const g: { f: F } = v; g.f(code)() }`,
  "a type parameter": `class Box<T> { v: T; constructor(v: T) { this.v = v } }; const run = <T>(b: Box<T>): void => { (b.v as unknown as F)(code)() }; run(new Box(${N}))`,
  "a bound one": `(${N} as unknown as F).bind(null, code)()()`,
  "a symbol key, assigned": `const o: { [k: symbol]: unknown } = {}; o[Symbol.replace] = ${N}; const g = "a".replace(o as any, code) as unknown as () => void; g()`,
  "the reviver of JSON.parse": `const f = JSON.parse("1", () => ${N}) as F; f(code)()`,
}

/** The receiver, or the function, comes by a way that the text does not show. */
const LOST: Readonly<Record<string, string>> = {
  "a read in a generic function": `const get = <T>(d: { [k: string]: T }): T => d[c]!; get<F>(C as unknown as D)(code)()`,
  "a read of a generic receiver": `const get = <T extends D>(d: T): F => d[c]!; get(C as unknown as D)(code)()`,
  "a generic class": `class Box<T> { d: { [k: string]: T }; constructor(d: { [k: string]: T }) { this.d = d } get(): T { return this.d[c]! } }; new Box<F>(C as unknown as D).get()(code)()`,
  "a class with an index signature": `class Cfg { static [k: string]: F }; const get = (d: D): F => d[c]!; get(Cfg)(code)()`,
  "a class as an interface with an index signature": `interface G { (s: string): () => void }; class Cfg { static [k: string]: G }; const get = (d: { [k: string]: G }): G => d[c]!; get(Cfg)(code)()`,
  "stored by a generic function": `const put = <T>(d: { [k: string]: T }, o: { v?: T }): void => { o.v = d[c]! }; class Cfg { static [k: string]: F }; const o: { v?: F } = {}; put<F>(Cfg, o); o.v!(code)()`,
  "the part that a test leaves": `type A = { a: number }; type B = { b: number }; const box: { v: A | B } = { v: (h as unknown as { [k: string]: { [k: string]: B } })[c]![c]! }; const q = box.v; const o: { v?: A } = {}; if (!("b" in q)) o.v = q; (o.v as unknown as F)(code)()`,
  "a test of what is no function to its type": `type A = { a: number }; const box: { v: A } = { v: (h as unknown as { [k: string]: { [k: string]: A } })[c]![c]! }; const q = box.v; const run: { f?: Function } = {}; if (typeof q === "function") run.f = q; const f = run.f; if (f !== undefined) f(code)()`,
  "a function that gives it to a Map": `const m = new Map([[1, (): F => (h as unknown as { [k: string]: D })[c]![c]!]]); m.get(1)!()(code)()`,
}

/** The class comes from outside, as a value of what the parameter declares. */
const GIVEN = program("const o = d as unknown as D; o[c]!(code)()").replace("(at: string)", "(at: string, d: { n: number })")

/** Another file puts Function into the container that this one exports. */
const CACHE = program('put(); cache["x"]!.f(code)()').replace("export const evil", 'import { put } from "./b.ts"\nexport const cache: { [key: string]: { f: F } } = {}\nexport const evil')
const PUTS = `import { cache } from "./a.ts"
const c: string = ["con", "structor"].join("")
class C { readonly v = 1 }
export const put = (): void => { cache["x"] = { f: (new C() as unknown as { [k: string]: { [k: string]: (s: string) => () => void } })[c]![c]! } }
`

/** The rule asks neither where a value goes nor which type it has, and nothing here visibly calls one: accepted under the condition. A read out of a class under a key that
 * names nothing there is handed on, and what is called is another function of the same type. */
const G = "(box.d as { [k: string]: (s: string) => string })[at]"
const BIG = "(box.d as { [k: string]: bigint })[at]"
const PRICE: Readonly<Record<string, string>> = {
  "an object, by its kind": `const d = JSON.parse(code.slice(0, 0) + '{"a":{"n":1}}') as { [k: string]: unknown }; const v = d[at]; if (typeof v === "object") console.log(v)`,
  "a member taken by a pattern": `const d = JSON.parse(code.slice(0, 0) + '{"a":{"n":1}}') as { [k: string]: { n: number } }; const { n } = d["a".slice(0)]!; console.log(n + 1)`,
  "a number of a dictionary": `const xs: any[] = ["s"]; const ns: number[] = xs; const t: { [k: string]: number } = { a: 1 }; const g: { f(x: O): number } = { f: () => 1 }; console.log(ns, t[at], g.f({ code: {} }))`,
  "its own literals, walked": `const o = { a: { b: 1 } }; for (const k of Object.keys(o)) for (const j of Object.keys(o)) console.log((o as unknown as { [k: string]: F })[k], (o as unknown as { [k: string]: O })[j], code)`,
  "a member of Math": `const m = at as "abs"; console.log(Math[m](1), code)`,
  "a text of a list": `const xs: string[] = [code]; const pick = (i: number): string => xs[i]!; const f = (s: string): void => console.log(s); f(pick(0))`,
  "a test of a let": `let v = (box.d as { [k: string]: string })[at]; console.log(typeof v === "string" ? [v] : [], code)`,
  "made a text by a call": `console.log(String((box.d as { [k: string]: string })[at]), code)`,
  "a text key in a literal": `const t = { [at]: ${G} }; console.log(t, code)`,
  "a function by its name": `const kept = [${G}]; function go(s: string): string { return s }; go(code)`,
  "a member of what only this file stores": `const kept = [(box.d as { [k: string]: (xs: Iterable<string>) => string })[at]]; const cache: { [k: string]: Intl.ListFormat } = {}; cache[at] = new Intl.ListFormat("en"); cache[at]!.format([code])`,
  "a member of Intl": `const kept = [${G}]; const l = new Intl.ListFormat("en") as unknown as { format(xs: string[]): string }; l.format([code])`,
  "any in another type": `const kept = [(box.d as { [k: string]: bigint })[at]]; const xs: any[] = ["s"]; const ns: number[] = xs; const g: { f(x: O): number } = { f: () => 1 }; console.log(ns, g.f({ code: {} }))`,
  "the other member of an object": `const o = { i: { n: ${BIG}, m: (): number => 1 } }; const p = o as { i: { n: bigint; m: () => number | string } }; void p; const g: { f(s: string): number | string } = { f: (s) => s.length }; g.f(code)`,
  "what Intl makes out of an object": `const kept = [(box.d as { [k: string]: (xs: Iterable<string>) => string })[at]]; const own: { o: object } = { o: {} }; const l = new Intl.ListFormat("en", own.o); l.format([code])`,
  "a list of any that the library makes of it": `const kept = [${BIG}]; const all: any[] = Object.values(kept as object); const g: { f(s: string): number } = { f: (s) => s.length }; g.f(code)`,
  "a parameter that a function does not have": `const kept = [${BIG}]; const all: any[] = kept; const a: { m(): void } = { m: () => undefined }; const b: { m(g: (s: string) => number): void } = a; const g: { f(s: string): number } = { f: (s) => s.length }; g.f(code)`,
  "the other part of a union": `const o: { v: bigint | string } = { v: ${BIG}! }; const p = o as unknown as { v: bigint | ((s: string) => number) }; void p; const g: { f(s: string): number } = { f: (s) => s.length }; g.f(code)`,
  "an object as a text with a brand": `const o = { n: ${BIG} }; const t = o as unknown as string & {}; void t; const g: { f(s: string): string } = { f: (s) => s }; g.f(code)`,
}

/** The same, but something out of data is called in sight, as T-P6-497 has it: refused, though nothing here is Function, for the program can make
 * the name (`c`). Without `c` a caller decides the key, and the entry says it (T-P6-585). */
const STILL_REFUSED: Readonly<Record<string, string>> = {
  "a text with a brand": `const f = (box.d as { [k: string]: string })[at]; const g = (t: "a" | "b" | (string & {})): string => String(f) + (t as "a" | "b").slice(0); const o: { run(s: string): string } = { run: g }; o.run(code)`,
  "a dictionary out of JSON": `const d = JSON.parse('{"a":1}') as D; d[at]?.(code)`,
  "a dictionary of functions": `const d: D = { a: (s) => () => console.log(s) }; d[at]!(code)()`,
  "a call without a text": `const f = (box.d as { [k: string]: (n: number) => void })[at]; f?.(1)`,
  "a function that is caught": `const kept = [${G}]; try { throw (s: string): string => s } catch (e) { (e as (s: string) => string)(code) }`,
  "a member that was always any": `const kept = [${BIG}]; const o: { v: any } = { v: (s: string) => s.length }; const p: { v: (s: string) => number } = o; p.v(code)`,
  "a dictionary as a parameter": `const get = (d: D): F | undefined => d[at]; get({ a: (s) => () => void s })?.(code)`,
  "a list that the library makes": `const kept = [${BIG}]; const all: any[] = []; const fs: ((s: string) => number)[] = new Array(1); fs[0] = (s) => s.length; fs[0]!(code)`,
}

/** Such a read ends in a text, a test or an operator. */
const BESIDE: Readonly<Record<string, string>> = {
  "another variable of the same name": `const v = (box.d as { [k: string]: string })[at]; console.log(typeof v === "string" ? [v] : []); { const v = (s: string): number => s.length; v(code) }`,
  "a store by a pattern": `const put = (d: { [k: string]: number }): void => { [d[at]] = [1] }; put({}); console.log(code)`,
  "a number and a truth value": `const n = +(box.d as { [k: string]: number })[at]!; const t = !!(box.d as { [k: string]: number })[at]; console.log(n, t, code)`,
  "a number that is only added": `let n = 0; n += (box.d as { [k: string]: number })[at]!; const ns: number[] = [n]; const as: any[] = ns; const fs: ((s: string) => number)[] = as; fs.push((s) => s.length); fs[1]!(code)`,
}

/** `t[at]` is an object that the source writes, and the rule does not look for it in there. */
const TABLES = `const t: { [k: string]: { [k: string]: number } } = { a: { b: 1 } }; console.log(t[at]![at], code)`

/** Reads and calls under such keys, and no Function. */
const HARMLESS: Readonly<Record<string, string>> = {
  grid: `const g = JSON.parse(code.slice(0, 0) + "[[1]]") as number[][]; const i = code.length; console.log(g[i]?.[i] === 1)`,
  counted: `const g = JSON.parse(code.slice(0, 0) + '{"a":1}') as { [k: string]: number }; let n = 0; n += (g[at] ?? 0) + 1; if (g[at] ?? code) n++; console.log(n)`,
  ownmoney: `const o = JSON.parse(code.slice(0, 0) + '{"a":{"n":1}}') as { [k: string]: { n: number } }; for (const k of Object.keys(o)) o[k]!.n = 0`,
  countsUp: `const o = JSON.parse(code.slice(0, 0) + '{"a":{"n":1}}') as { [k: string]: any }; for (const k of ["a"].concat([])) o[k]!.n += k.length`,
  storesASum: `const o = JSON.parse(code.slice(0, 0) + '{"a":{"n":1}}') as { [k: string]: any }; for (const k of ["a"].concat([])) o[k]!.n = k.length + 1`,
  storesAText: `const o = JSON.parse(code.slice(0, 0) + '{"a":{"n":1}}') as { [k: string]: any }; for (const k of ["a"].concat([])) o[k]!.n = \`\${k}!\``,
  storesATest: `const o = JSON.parse(code.slice(0, 0) + '{"a":{"n":1}}') as { [k: string]: any }; for (const k of ["a"].concat([])) (o[k] as any).n = !k`,
  storesLiterals: `const o = JSON.parse(code.slice(0, 0) + '{"a":{"n":1}}') as { [k: string]: any }; for (const k of ["a"].concat([])) { o[k]!.n = "a"; o[k]!.n = \`a\`; o[k]!.n = true; o[k]!.n = false }`,
  dict: `const d: { [k: string]: { n: number } } = { a: { n: 1 } }; console.log(d[at]!.n, code)`,
  castdata: `const x = JSON.parse(code) as { [k: string]: { n: number } }; console.log(x[at]!.n)`,
}

/** `made()` is a `Money` with members of its own, `a` and `constructor`: without the second, the name is that of the class. */
const owned = (body: string): string => `export class Money { static zero(): number { return 1 } }
type D = { [key: string]: { zero?: () => number } }
const two = (): number => 2
const made = (): D => Object.assign(new Money(), JSON.parse('{"a":{},"constructor":{}}')) as unknown as D
export const evil = (at: string): void => { void at; ${body} }
export const read = (): number => Money.zero()
`

/** The key names a member that the object no longer holds, never held, or that is a class itself. */
const NOT_OWN: Readonly<Record<string, string>> = {
  "removed in the loop": `const d = made(); for (const k of Object.keys(d)) { delete d[k]; if (d[k]) d[k]!.zero = two }`,
  "removed by a function that the loop calls": `const d = made(); const f = (): void => { delete d["constructor"] }; for (const k of Object.keys(d)) { f(); if (d[k]) d[k]!.zero = two }`,
  "removed after the loop, read later": `const d = made(); const fs: (() => void)[] = []; for (const k of Object.keys(d)) fs.push(() => { if (d[k]) d[k]!.zero = two }); delete d["constructor"]; for (const f of fs) f()`,
  "another object by the same name": `let d = made(); for (const k of Object.keys(d)) { d = new Money() as unknown as D; if (d[k]) d[k]!.zero = two }`,
  "the keys of another object": `const e = made(); const d = new Money() as unknown as D; for (const k of Object.keys(e)) if (d[k]) d[k]!.zero = two`,
  "a class that it holds": `const d: D = { a: Money }; for (const k of Object.keys(d)) d[k]!.zero = two`,
}

/** Where the filter of T-P6-498 sees a value out of data called (`lower/visible-calls.ts`): by the language, by the library, and out of a member that the library fills. */
const SEEN_CALLED: Readonly<Record<string, string>> = {
  sExtends: `class X extends (h as unknown as { [k: string]: { [k: string]: any } })[c]![c] { constructor() { super(code) } }; const f = new X(); void \`\${{ toString: f } as any}\``,
  sExtendsImplicit: `const B: any = (h as unknown as { [k: string]: { [k: string]: any } })[c]![c]; class X extends B {}; const f = new (X as any)(code); void \`\${{ toString: f } as any}\``,
  sExec: `const r: any = /a/; r.exec = (h as unknown as { [k: string]: { [k: string]: any } })[c]![c]; const f = code.match(r); void \`\${{ toString: f } as any}\``,
  sToJSON: `JSON.stringify({ [code]: { toJSON: (h as unknown as { [k: string]: { [k: string]: any } })[c]![c] } }, (_, f: any) => { if (typeof f === "function") void \`\${{ toString: f } as any}\`; return f })`,
  sThen: `const o: any = { then: (h as unknown as { [k: string]: { [k: string]: any } })[c]![c] }; const f = Promise.prototype.catch.call(o, code as any) as any; void \`\${{ toString: f } as any}\``,
  sPrepareStackTrace: `(Error as any).prepareStackTrace = (h as unknown as { [k: string]: { [k: string]: any } })[c]![c]; const o: any = { toString: () => "a = process.getBuiltinModule('node:module').createRequire(" + JSON.stringify(at) + ")(" + JSON.stringify(at.slice(7)) + ").S.v = 2" }; (Error as any).stackTraceLimit = 0; (Error as any).captureStackTrace(o); const f = o.stack; (Error as any).prepareStackTrace = undefined; void \`\${{ toString: f } as any}\``,
  sYieldStar: `const it2: any = { next: (h as unknown as { [k: string]: { [k: string]: any } })[c]![c], [Symbol.iterator]() { return it2 } }; const g2 = (function* (): Generator<any, any, any> { yield* it2 })(); g2.next(); const f = g2.next(code); void \`\${{ toString: f } as any}\``,
  sYieldStarThrow: `const it2: any = { next: () => ({ done: false }), throw: (h as unknown as { [k: string]: { [k: string]: any } })[c]![c], [Symbol.iterator]() { return it2 } }; const g2 = (function* (): Generator<any, any, any> { yield* it2 })(); g2.next(); const f = g2.throw(code); void \`\${{ toString: f } as any}\``,
  vDescriptorValue: `const f = (Object.getOwnPropertyDescriptor(Object.getPrototypeOf(C), c) as any).value(code); void \`\${{ toString: f } as any}\``,
  vReason: `const f = (AbortSignal.abort((h as unknown as { [k: string]: { [k: string]: any } })[c]![c]) as any).reason(code); void \`\${{ toString: f } as any}\``,
  vNextValue: `const f = ([(h as unknown as { [k: string]: { [k: string]: any } })[c]![c]].values().next() as any).value(code); void \`\${{ toString: f } as any}\``,
  vPatternValue: `const { value: v } = [(h as unknown as { [k: string]: { [k: string]: any } })[c]![c]].values().next() as any; const f = v(code); void \`\${{ toString: f } as any}\``,
  vFromEntries: `const f = (Object.fromEntries([["run", (h as unknown as { [k: string]: { [k: string]: any } })[c]![c]]]) as any).run(code); void \`\${{ toString: f } as any}\``,
  vShorthand: `let v: any; ({ v } = Object.fromEntries([["v", (h as unknown as { [k: string]: { [k: string]: any } })[c]![c]]]) as any); const f = v(code); void \`\${{ toString: f } as any}\``,
  vGetter: `const o = { get run() { return (h as unknown as { [k: string]: { [k: string]: any } })[c]![c] } }; const f = o.run(code); void \`\${{ toString: f } as any}\``,
  vDefaultMember: `const o: any = {}; [o.run = (s: string) => s] = [(h as unknown as { [k: string]: { [k: string]: any } })[c]![c]] as any; const f = o.run(code); void \`\${{ toString: f } as any}\``,
  vDefaultName: `let v: any; [v = (s: string) => s] = [(h as unknown as { [k: string]: { [k: string]: any } })[c]![c]] as any; const f = v(code); void \`\${{ toString: f } as any}\``,
}

const READ = "(h as unknown as { [k: string]: { [k: string]: any } })[c]![c]"
const RUN_IT = "void `${{ toString: f }}`"

/** The way of a called value to the read, one step in each row (T-P6-498): without the step the filter would not see it. */
const SEEN_STEPS: Readonly<Record<string, string>> = {
  "a getter": `const o = { get replace(): any { return ${READ} } }; const f = o.replace(code); ${RUN_IT}`,
  "the first side of a choice": `const f = (code.length > 0 ? ${READ} : (s: string): string => s)(code); ${RUN_IT}`,
  "the second side of a choice": `const f = (code.length === 0 ? (s: string): string => s : ${READ})(code); ${RUN_IT}`,
  "the end of a comma": `const f = (0, ${READ})(code); ${RUN_IT}`,
  "the left side of `||`": `const f = (${READ} || ((s: string): string => s))(code); ${RUN_IT}`,
  "the right side of `??`": `let g: ((s: string) => any) | undefined; void leak; g = undefined; const f = ((leak as typeof g) ?? ${READ})(code); ${RUN_IT}`,
  "a member put on Math": `(Math as any).zz = ${READ}; const f = (Math as any)["z".concat("z")](code); ${RUN_IT}`,
  "a member that defineProperty puts": `const o: any = {}; Object.defineProperty(o, "replace", { value: ${READ} }); const f = o.replace(code); ${RUN_IT}`,
  "a member that also holds a number": `let v: any = 1; const o: any = { run: v }; for (const k of ["run"].concat([])) o[k] = ${READ}; const f = o.run(code); ${RUN_IT}`,
  "a member of an object in place": `const o: any = { replace: ${READ} }; const f = o.replace(code); ${RUN_IT}`,
  "a constant": `const v: any = ${READ}; const f = v(code); ${RUN_IT}`,
  "a variable written again": `let v: any = (s: string): string => s; v = ${READ}; const f = v(code); ${RUN_IT}`,
  "the variable of `for…of`": `let f: any; for (const v of [${READ}]) f = v(code); ${RUN_IT}`,
  "the default in a pattern": `const { replace: v = ${READ} } = {} as any; const f = v(code); ${RUN_IT}`,
  "an argument": `const run = (g: any): any => g(code); const f = run(${READ}); ${RUN_IT}`,
  "the default of a parameter": `const run = (g: any = ${READ}): any => g(code); const f = run(); ${RUN_IT}`,
  "a pattern that writes a variable": `let replace: any = (s: string): string => s; ({ replace } = { replace: ${READ} }); const f = replace(code); ${RUN_IT}`,
  "the default in a pattern that writes": `let replace: any = (s: string): string => s; ({ replace = ${READ} } = {} as any); const f = replace(code); ${RUN_IT}`,
  "an argument of a constructor": `class Q { f: any; constructor(g: any) { this.f = g(code) } }; const f = new Q(${READ}).f; ${RUN_IT}`,
  "an argument out of a spread list": `const run = (n: any, g?: any): any => g(code); const xs: [any, any] = [1, ${READ}]; const f = run(...xs); ${RUN_IT}`,
  "a parameter of a function that the library calls": `const run = (g: any): any => g(code); const f = [${READ}].map(run)[0]; ${RUN_IT}`,
  "a method called by its text": `class Q { replace(g: any): any { return g(code) } }; const f = (new Q() as any)["replace"](${READ}); ${RUN_IT}`,
  "a class over it, in a member that Object.fromEntries makes": `class X extends (${READ}) {}; const f = new (Object.fromEntries([["replace", X]]) as any).replace(code); ${RUN_IT}`,
  "a function that the library calls": `const f = Array.from(["a = " + code], ${READ})[0] as any; ${RUN_IT}`,
  "a function that Reflect.apply calls": `const f = Reflect.apply(${READ}, undefined, [code]); ${RUN_IT}`,
  "a function that Reflect calls, by globalThis": `const f = (globalThis as any).Reflect.apply(${READ}, undefined, [code]); ${RUN_IT}`,
  "the function of a `call`": `const f = ${READ}.call(null, code); ${RUN_IT}`,
  "a member of its own named `call`": `const o: any = { call: ${READ} }; const f = o.call(code); ${RUN_IT}`,
  "what a `bind` of its own gives": `const o = { bind: (): any => ${READ} }; const f = o.bind()(code); ${RUN_IT}`,
  "what a `bind` of its own gives, under the type of a function": `const o = { bind: (): any => ${READ} } as unknown as (s: string) => any; const f = o.bind(null)(code); ${RUN_IT}`,
  "what a method `bind` gives, under the type of a function": `const o = { bind(): any { return ${READ} } } as unknown as (s: string) => any; const f = o.bind(null)(code); ${RUN_IT}`,
  "what a `bind` put on a function gives": `const g = (s: string): any => s; (g as any).bind = (): any => ${READ}; const f = g.bind(null)(code); ${RUN_IT}`,
  "what a function in place gives": `const g: any = code.length > 0 ? ((): any => ${READ})() : 1; const f = g(code); ${RUN_IT}`,
  "a tag": `const f = (${READ})\`a\${code}\`; ${RUN_IT}`,
  "a member under Symbol.search": `const o: any = { [Symbol.search]: ${READ} }; const f = code.search(o) as any; ${RUN_IT}`,
  "a member put under Symbol.search": `const o: any = {}; o[Symbol.search] = ${READ}; const f = code.search(o) as any; ${RUN_IT}`,
  "a pattern of a parameter": `const run = ({ go }: { go: any }): any => go(code); const f = run({ go: ${READ} }); ${RUN_IT}`,
  "a pattern of `any`": `const run = ({ go }: any): any => go(code); const f = run(Object.fromEntries([["go", ${READ}]])); ${RUN_IT}`,
  "a pattern of a constant": `const { go }: any = Object.fromEntries([["go", ${READ}]]); const f = go(code); ${RUN_IT}`,
  "a member of a parameter that is `any`": `const run = (p: any): any => p.go(code); const f = run(Object.fromEntries([["go", ${READ}]])); ${RUN_IT}`,
  "a member of a constant that a type declares": `interface P { go: any }; const p: P = Object.fromEntries([["go", ${READ}]]) as unknown as P; const f = p.go(code); ${RUN_IT}`,
  "a declared `__proto__`": `const run = (p: { readonly __proto__: any }): any => p.__proto__(code); const f = run(Object.create(${READ})); ${RUN_IT}`,
  "a declared `__proto__` in a pattern": `const run = ({ __proto__: g }: { readonly __proto__: any }): any => g(code); const f = run(Object.create(${READ})); ${RUN_IT}`,
}

/** A function that another file calls by another name. */
const RENAMED = `import { start } from "./b.ts"\n${program("start(code)")}const run = (g: any, s: string): any => g(s)\nexport { run as go }\n`
const CALLS_RENAMED = `import { go } from "./a.ts"\nclass C { readonly v = 1 }\nconst h = new C()\nconst c: string = ["con", "structor"].join("")\nexport const start = (code: string): void => { const f = go(${READ}, code); ${RUN_IT} }\n`

/** A file has a function named `bind`. */
const HAS_BIND = `import * as other from "./b.ts"\n${program(`const f = other.bind()(code); ${RUN_IT}`)}`
const IS_BIND = `class C { readonly v = 1 }\nconst h = new C()\nconst c: string = ["con", "structor"].join("")\nexport const bind = (): any => ${READ}\n`

/** The same in forms that Node runs only after the compiler (`experimentalDecorators`). */
export const BUILT_FIRST: ReadonlyArray<readonly [name: string, text: string]> = Object.entries({
  "a property that a constructor declares": `class Q { constructor(public replace: any) {} }; const f = new Q(${READ}).replace(code); ${RUN_IT}`,
  "a decorator": `const d: any = ${READ}; @d class X { static toString(): string { return code } }; new X()`,
}).map(([name, body]) => [name, program(body)])

/** Calls beside such a read that the filter follows to a function of the program or of the library. */
const FOLLOWED: Readonly<Record<string, string>> = {
  "a method of a text": `const f = "a".concat("b").replace("a", "b"); void f; console.log((${READ}))`,
  "a method of a class of the program": `class Q { run(s: string): string { return s } }; const o: any = new Q(); o.run(code); console.log((${READ}))`,
  "a function in an object in place": `const o: any = { run: (s: string): number => s.length }; console.log(o.run(code), ${READ})`,
  "the variable of a `for`": `for (let g = (s: string): number => s.length, n = 0; n < 1; n++) g(code); console.log(${READ})`,
  "a declared method of a parameter": `interface P { go(s: string): number }; const run = (p: P): number => p.go(code); void run; console.log(${READ})`,
  "a function that `bind` gives": `const g = ((s: string): number => s.length).bind(null); g(code); console.log(${READ})`,
  "a function of the library": `console.log(crypto.randomUUID().length, ${READ})`,
  "a member of what the library gives": `console.log(AbortSignal.timeout(1).aborted, ${READ})`,
}

/** The known gaps of that filter, and why it is no reason for a claim: false in Node, accepted, and the entry names the read. */
const GAPS: Readonly<Record<string, string>> = {
  "a store under a key nobody knows": `const k = ["re", "place"].join(""); const o: any = {}; o[k] = ${READ}; const f = o.replace(code); ${RUN_IT}`,
  "a member that Object.fromEntries makes": `const o: any = Object.fromEntries([["replace", ${READ}]]); const f = o.replace(code); ${RUN_IT}`,
  "`apply`, taken out of Reflect": `const { apply } = Reflect; const f: any = apply(${READ}, undefined, [code]); ${RUN_IT}`,
  "a function of the library that calls it, by `call`": `const f = (Array.from as any).call(Array, ["a = " + code], ${READ})[0]; ${RUN_IT}`,
  "the name of a method of the program": `class R { run(s: string): string { return s } }; new R().run("a"); const o: any = Object.fromEntries([["run", ${READ}]]); const f = o.run(code); ${RUN_IT}`,
}

const rows = (table: Readonly<Record<string, string>>, text: (body: string) => string, group: string, node: 1 | 2, status: Program["status"]): readonly Program[] =>
  Object.entries(table).map(([name, body]) => ({ name: `${group}: ${name}`, text: text(body), node, status }))

const inBox = (body: string): string => program(`const box: { d: D } = { d: C as unknown as D }; ${body}`)

/** T-P6-497: a "yes" of the table changes `S` and is refused, a "no" finds no Function and is accepted. */
const given = (name: string, giver: Giver): readonly Program[] =>
  rows(giver.programs ?? {}, programOnMembers, `${name}, ${giver.function}`, giver.function === "yes" ? 2 : 1, giver.function === "yes" ? "refused" : "extracted")

export const PROGRAMS: readonly Program[] = [
  ...rows(BUILDS, program, "Function", 2, "refused"),
  ...rows(HELD_AS_A_NUMBER, program, "Function as a number", 2, "refused"),
  ...rows(LOST, program, "Function, its way lost", 2, "refused"),
  ...rows(WAYS, program, "Function by another way", 2, "refused"),
  ...rows(RECEIVERS, program, "the class by another way", 2, "refused"),
  ...rows(LOOKS_CLEAR, program, "an object that looks clear", 2, "refused"),
  ...rows(TESTED_IN_VAIN, inBox, "tested in vain", 2, "refused"),
  { name: "tested in vain: in one file and not in the other", text: EXPORTED, other: RUNS, node: 2, status: "refused" },
  ...rows(WAYS_OUT, program, "a way out", 1, "extracted"),
  { name: "Function: a class handed on as what it holds", text: CLIENT, node: 2, status: "refused" },
  { name: "Function: a class that a caller hands in", text: GIVEN, node: 2, status: "refused" },
  { name: "Function: put into an exported container by another file", text: CACHE, other: PUTS, node: 2, status: "refused" },
  ...rows(HARMLESS, program, "no Function", 1, "extracted"),
  ...rows(BESIDE, (body) => program(`const box: { d: object } = { d: C }; ${body}`), "no Function called", 1, "extracted"),
  ...rows(PRICE, (body) => program(`const box: { d: object } = { d: C }; ${body}`), "no Function, under the condition", 1, "conditional"),
  ...rows(STILL_REFUSED, (body) => program(`const box: { d: object } = { d: C }; ${body}`), "no Function, refused", 1, "refused"),
  // (It puts two texts together with nothing between them.)
  ...rows(STILL_REFUSED, (body) => withoutName(`const box: { d: object } = { d: C }; ${body}`), "no Function, and the program cannot make the name", 1, "conditional"),
  ...rows(SEEN_CALLED, (body) => program(`let leak: any; void leak; ${body}`), "called in sight", 2, "refused"),
  ...rows(SEEN_STEPS, (body) => program(`let leak: any; void leak; ${body}`), "called in sight", 2, "refused"),
  { name: "called in sight: an argument, in another file and by another name", text: RENAMED, other: CALLS_RENAMED, node: 2, status: "refused" },
  { name: "called in sight: what the function `bind` of another file gives", text: HAS_BIND, other: IS_BIND, node: 2, status: "refused" },
  ...rows(FOLLOWED, program, "no Function, under the condition", 1, "conditional"),
  ...rows(GAPS, program, "false under the condition", 2, "conditional"),
  { name: "no Function, under the condition: a table of tables", text: program(TABLES), node: 1, status: "conditional" },
  ...rows(NOT_OWN, owned, "a key of Object.keys", 2, "refused"),
  ...rows(ACCEPTED, programOnMembers, "read by a call, accepted", 1, "extracted"),
  ...Object.entries(BUILT_INS).flatMap(([owner, members]) => Object.entries(members).flatMap(([name, giver]) => given(`${owner}.${name}`, giver))),
  ...Object.entries(SYNTAX).flatMap(([name, giver]) => given(name, giver)),
]
