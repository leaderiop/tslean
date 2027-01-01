/** T-P6-455: in code the model does not run, a key that the source does not fix can be any name, `__proto__` and `constructor` too, whatever
 * its type says. Such a key leads from an instance to its class, whose methods can then be replaced. The client makes the call: `go(evil)`. */

/** `h` is an instance of `C`. `c` is "constructor", `k` is "__proto__" and `m` is "make", none of them fixed by the source.
 * `writes` is code that writes any object: without some, nothing could change the class. */
const program = (evil: string, reads = "C.make()"): string => `type M = { make: () => number }
type P = { [key: string]: M }
type Any = { [key: string]: P }
const k: string = ["__", "proto", "__"].join("")
const c: string = ["constr", "uctor"].join("")
const m: string = ["ma", "ke"].join("")
class C { readonly v: number; constructor(v: number) { this.v = v } static make(): number { return 1 } get(): number { return 1 } }
const two = (): number => 2
${evil.startsWith("export") ? evil : `export const evil = (h: object): void => { const q: any = 1; void q; void k; void c; void m; void two; ${evil} }`}
export const go = (f: (x: object) => void): void => { const q: any = 1; void q; f(new C(1)) }
export const read = (): number => ${reads}
export const writes = (o: { q: number }): void => { const q: any = 1; void q; o.q = 1 }
`

/** A key that is "constructor" at run time. */
const KEYS: Readonly<Record<string, string>> = {
  "a string": "c",
  "a text put together": '"constr" + "uctor"',
  "a template": '`constr${"uctor"}`',
  "claimed to be a number": "c as unknown as number as unknown as string",
  "claimed to be another literal": 'c as "a"',
  "one side of a conditional": 'c.length > 3 ? c : "a"',
  "the other side of a conditional": 'c.length < 3 ? "a" : c',
  "a literal side of a conditional": 'c.length > 3 ? "constructor" : "a"',
  "the default of a text": 'm.slice(9) || c',
}
/** Statements that give `i` the name, and then the key `i`. */
const VARIABLES: Readonly<Record<string, string>> = {
  "a let that is written": 'let i = "a"; i = "constructor"',
  "a let in a closure": 'let i: any = 0; const set = (): void => { i = c }; set()',
  "a number that is given a text": "let i: any = 0; i = c",
  "a number that a list pattern writes": "let i: any = 0; [i] = [c]",
  "a number that an object pattern writes": "let i: any = 0; ({ i } = { i: c })",
  "a number with a default in a list pattern": "let i: any = 0; [i = 1] = [c]",
  "a number with a default in an object pattern": "let i: any = 0; ({ i = 1 } = { i: c })",
  "a number with a default in a renamed pattern": "let i: any = 0; ({ a: i = 1 } = { a: c })",
  "a number with a default in the pattern of a loop": "let i: any = 0; for ([i = 1] of [[c]]) void 0",
  "a number that takes the rest": "let i: any = 0; [...i] = [c]; i = i[0]",
  "the key of a symbol": 'const i = Symbol.keyFor(Symbol.for(c)) as string',
  "a member that a cast gives Symbol": "(Symbol as any).own = c; const i = (Symbol as any).own as string",
  "the text of a symbol": "const i = (Symbol(c) as any).description as string",
  "a number that a renamed pattern writes": "let i: any = 0; ({ a: i } = { a: c })",
  "a number that a loop writes": "let i: any = 0; for (i of [c]) void 0",
  "a text that grows": 'let i: any = ""; i += c',
  "a number with a default": "let i: any = 0; i ||= c",
  "a number or a text": "let i: any = 0; i = c.length > 3 ? c : 0",
  "a var that is declared twice": "var i: any = 0; var i: any = c",
  "a loop over the names of an object": 'for (const i in { constructor: 1 }) (h as unknown as P)[i]!.make = two; const i = "v"',
  "a loop over a list that holds it": 'for (const i of ["a", c]) (h as unknown as P)[i]?.make && ((h as unknown as P)[i]!.make = two); const i = "v"',
  "a loop over a list that takes others in": 'for (const i of ["a", ...[c]]) (h as unknown as P)[i]?.make && ((h as unknown as P)[i]!.make = two); const i = "v"',
  "a loop over a list that has a name": 'const l = ["a"]; l[0] = c; for (const i of l) (h as unknown as P)[i]!.make = two; const i = "v"',
  "a loop variable": 'for (const i of ["constructor"]) (h as unknown as P)[i]!.make = two; const i = "v"',
  "a key of an object": 'let i = ""; for (const n in { constructor: 1 }) i = n',
  "a const of a const": "const j = c; const i = j",
  "a const that lies in a step of its own": 'const j: string = c; const i = j as "a"',
  "a number that lies in a step of its own": "const i = c as unknown as number as unknown as string",
  "a number that comes in as a parameter": "let i: any; const set = (n: number): void => { i = n }; set(c as unknown as number)",
  "a const that lies": 'const i = c as "a"',
  "a member of an object": "const o = { a: c }; const i = o.a",
  "the length of a thing that claims to be a list": "const xs = { length: c } as unknown as number[]; const i = xs.length as unknown as string",
  "the length of a list that is given another value": "let xs: any = [1]; xs = { length: c }; const i = xs.length as string",
  "another member of a list": "const xs = [1]; (xs as any).own = c; const i = (xs as any).own as string",
  "the length of a list in a list": "const xs = [{ length: c }]; const i = xs[0]!.length",
  "an own Symbol": "const Symbol = { iterator: c }; const i = Symbol.iterator as string",
}
/** Every other way to the class. */
const WAYS: Readonly<Record<string, string>> = {
  "a key that is a number parameter": "const at = (n: number): void => { (h as unknown as M[])[n]!.make = two }; at(c as unknown as number)",
  "a key that is a number in a field": "const o = { n: c as unknown as number }; (h as unknown as M[])[o.n]!.make = two",
  "a key that is a number result": "const n = (): number => c as unknown as number; (h as unknown as M[])[n()]!.make = two",
  "a key that is a parsed number": "const n: number = JSON.parse(JSON.stringify(c)); (h as unknown as M[])[n]!.make = two",
  "a key that a predicate calls a number": 'const isN = (x: unknown): x is number => x !== 0; const n: unknown = c; if (isN(n)) (h as unknown as M[])[n]!.make = two',
  "a constructor by a key": "class D extends ((h as unknown as { [key: string]: new (v: number) => object })[c]!) { static set(): void { (Object.getPrototypeOf(D) as M).make = two } } D.set()",
  "through the prototype": "(h as unknown as Any)[k]![c]!.make = two",
  "through a base of type any": "(h as any)[c].make = two",
  "a claimed symbol": "(h as unknown as { [key: symbol]: M })[c as unknown as symbol]!.make = two",
  "Object.assign": "Object.assign((h as unknown as P)[c]!, { make: two })",
  "a member stored by a key": "((h as unknown as P)[c]! as unknown as { [key: string]: () => number })[m] = two",
  "Object.defineProperty": 'Object.defineProperty((h as unknown as P)[c]!, "make", { value: two })',
  "a function of the program": "const at = <X extends object, Y extends keyof X>(x: X, y: Y): X[Y] => x[y]; at(h as unknown as P, c)!.make = two",
  "Reflect.get": "(Reflect.get(h, c) as M).make = two",
  "Reflect.get of a literal": '(Reflect.get(h, "constructor") as M).make = two',
  "Reflect.get by a key": '(Reflect["get"](h, c) as M).make = two',
  "Reflect.get under a name": "const g = Reflect.get; (g(h, c) as M).make = two",
  "Reflect.get by a pattern": "const { get: g } = Reflect; (g(h, c) as M).make = two",
  "Reflect.get by call": "(Reflect.get.call(null, h, c) as M).make = two",
  "Reflect.get by a spread": "const xs: [object, string] = [h, c]; (Reflect.get(...xs) as M).make = two",
  "Reflect.get by a spread before a harmless name": 'const xs: [object, string] = [h, c]; (Reflect.get(...xs, "v") as M).make = two',
  "the getter of the prototype": 'const p = Object.getOwnPropertyDescriptor(Object.prototype, "__proto__")!.get!.call(h); Object.getOwnPropertyDescriptor(p, "constructor")!.value.make = two',
  "a getter looked up": '(Object.prototype as any).__lookupGetter__("__proto__").call(h).constructor.make = two',
  "every descriptor": "for (const d of Object.values(Object.getOwnPropertyDescriptors((h as unknown as Any)[k]!)) as PropertyDescriptor[]) (d.value as M).make = two",
  "every getter": 'for (const d of Object.values(Object.getOwnPropertyDescriptors(Object.prototype)) as PropertyDescriptor[]) if (d.get) for (const e of Object.values(Object.getOwnPropertyDescriptors(d.get.call(h))) as PropertyDescriptor[]) e.value.make = two',
  "a pattern with a name": "const { constructor: p } = h as unknown as { constructor: M }; p.make = two",
  "a pattern with a short name": "const { constructor } = h as unknown as { constructor: M }; constructor.make = two",
  "a pattern with a literal in brackets": 'const { ["__proto__"]: p } = h as unknown as Any; p!["constructor"]!.make = two',
  "a pattern with a key": "const { [c]: p } = h as unknown as P; p!.make = two",
  "a pattern with a key in a pattern": "const { [k]: { [c]: p } } = h as unknown as { [key: string]: P }; p!.make = two",
  "a pattern with a key in a list": "const [{ [c]: p }] = [h as unknown as P] as [P]; p!.make = two",
  "a pattern of a loop": "for (const { [c]: p } of [h as unknown as P]) p!.make = two",
  "a pattern of a catch": "try { throw h } catch ({ [c]: p }: any) { p.make = two }",
  "a pattern of a parameter": "export const evil = ({ [c]: p }: any): void => { const q: any = 1; void q; p.make = two }",
  "a pattern of a parameter with a name": "export const evil = ({ constructor: p }: { constructor: M }): void => { const q: any = 1; void q; p.make = two }",
  "an assigned pattern with a name": "let p: M; ({ constructor: p } = h as unknown as { constructor: M }); p.make = two",
  "an assigned pattern with a literal in brackets": 'let p: P | undefined; ({ ["__proto__"]: p } = h as unknown as Any); p!["constructor"]!.make = two',
  "an assigned pattern with a key": "let p: M | undefined; ({ [c]: p } = h as unknown as P); p!.make = two",
  "an assigned pattern of a loop": "let p: M | undefined; for ({ [c]: p } of [h as unknown as P]) p!.make = two",
  "an assigned pattern that stores in a member": "const t: { p?: M } = {}; ({ [c]: t.p } = h as unknown as { [key: string]: M }); t.p!.make = two",
}
/** The prototype is enough to replace a method of the instances. */
const PROTOTYPE: Readonly<Record<string, string>> = {
  "a const": 'const i = "__proto__"; (h as any as { [key: string]: { get: () => number } })[i]!.get = two',
  "a pattern with a name": "const { __proto__: p } = h as any as { __proto__: { get: () => number } }; p.get = two",
  "a pattern with a literal in brackets": 'const { ["__proto__"]: p } = h as any as { [key: string]: { get: () => number } }; p!.get = two',
  "an assigned pattern": "let p: { get: () => number }; ({ __proto__: p } = h as any as { __proto__: { get: () => number } }); p.get = two",
  "Reflect.get": 'Reflect.get(h, "__proto__").get = two',
  "a getter": 'Object.getOwnPropertyDescriptor(Object.prototype, "__proto__")!.get!.call(h).get = two',
  "a getter looked up": '(Object.prototype as any as { __lookupGetter__(key: string): () => { get: () => number } }).__lookupGetter__("__proto__").call(h).get = two',
  "a getter looked up by a pattern": 'const { __lookupGetter__: g } = h as any as { __lookupGetter__(key: string): () => { get: () => number } }; g.call(h, "__proto__").call(h).get = two',
}

/** A member that writes, or that gives a function its `this`, taken by a key; `KS` is the state, `f` writes the `v` of its `this`. */
const TAKEN: Readonly<Record<string, string>> = {
  "a writer by a key, called": 'const w = ["pu", "sh"].join(""); (KS as unknown as { [key: string]: (x: number) => void })[w]!(1)',
  "a writer by a key, handed on": 'const w = ["pu", "sh"].join(""); const g = (KS as unknown as { [key: string]: (x: number) => void })[w]!; [1].forEach(g, KS)',
  "a writer by a pattern with a key": 'const w = ["pu", "sh"].join(""); const { [w]: g } = KS as unknown as { [key: string]: (x: number) => void }; [1].forEach(g!, KS)',
  "a writer in a tagged template": 'const w = ["pu", "sh"].join(""); const tag = (_: TemplateStringsArray, g: (x: number) => void): void => { [1].forEach(g, KS) }; tag`${(KS as unknown as { [key: string]: (x: number) => void })[w]!}`',
  "a writer on the left of ??=": 'const w = ["pu", "sh"].join(""); const a = [] as unknown as { [key: string]: (x: number) => void }; const g = (a[w] ??= () => undefined); [1].forEach(g, KS)',
  "a writer on the left of ||=": 'const w = ["pu", "sh"].join(""); const a = [] as unknown as { [key: string]: (x: number) => void }; const g = (a[w] ||= () => undefined); [1].forEach(g, KS)',
  "a writer by a const": 'const w = "push"; (KS as unknown as { [key: string]: (x: number) => void })[w]!(1)',
  "a writer by a pattern with a literal in brackets": 'const { ["push"]: g } = KS as unknown as { [key: string]: (x: number) => void }; [1].forEach(g!, KS)',
  "a writer by a key, or another": 'const w = ["pu", "sh"].join(""); const o = KS as unknown as { [key: string]: (x: number) => void }; [1].forEach(o[w] ?? (() => {}), KS)',
  "a writer by a key, or another by ||": 'const w = ["pu", "sh"].join(""); const o = KS as unknown as { [key: string]: (x: number) => void }; [1].forEach(o[w] || (() => {}), KS)',
  "a writer by a key, after a test": 'const w = ["pu", "sh"].join(""); const o = KS as unknown as { [key: string]: (x: number) => void }; [1].forEach((w.length > 1 && o[w]) as (x: number) => void, KS)',
  "a writer by a key, on one side of a conditional": 'const w = ["pu", "sh"].join(""); const o = KS as unknown as { [key: string]: (x: number) => void }; [1].forEach(w.length > 1 ? o[w]! : () => {}, KS)',
  "a writer by a key, after a comma": 'const w = ["pu", "sh"].join(""); const o = KS as unknown as { [key: string]: (x: number) => void }; [1].forEach((void 0, o[w]!), KS)',
  "a writer by a key, two operators deep": 'const w = ["pu", "sh"].join(""); const o = KS as unknown as { [key: string]: (x: number) => void }; [1].forEach((o["zz"] ?? (w.length > 1 ? o[w] : undefined)) ?? (() => {}), KS)',
  "a writer by a key, stored": 'const w = ["pu", "sh"].join(""); const o = KS as unknown as { [key: string]: (x: number) => void }; let g: ((x: number) => void) | undefined; g = o[w]; [1].forEach(g!, KS)',
  "a writer by a key, stored by ??=": 'const w = ["pu", "sh"].join(""); const o = KS as unknown as { [key: string]: (x: number) => void }; let g: ((x: number) => void) | undefined; g ??= o[w]; [1].forEach(g!, KS)',
  "a writer by a key, stored by ||=": 'const w = ["pu", "sh"].join(""); const o = KS as unknown as { [key: string]: (x: number) => void }; let g: ((x: number) => void) | undefined; g ||= o[w]; [1].forEach(g!, KS)',
  "a writer by a key, stored by &&=": 'const w = ["pu", "sh"].join(""); const o = KS as unknown as { [key: string]: (x: number) => void }; let g: ((x: number) => void) | undefined = () => {}; g &&= o[w]; [1].forEach(g!, KS)',
}
/** Each place an expression can stand whose value goes on: `V` is `push`, read by a key, and the program calls it on `KS`. */
const PLACES: Readonly<Record<string, string>> = {
  "a comma": "let n = 0; [1].forEach((n++, V), KS)",
  "an argument before a comma": "const g = ([1].forEach(V, KS), 0); void g",
  "a conditional": "[1].forEach(KS.length > 0 ? V : () => undefined, KS)",
  "the right side of ??": "const n: any = null; [1].forEach(n ?? V, KS)",
  "the left side of ??": "[1].forEach(V ?? 0, KS)",
  "the left side of ||": "[1].forEach(V || 0, KS)",
  "the right side of &&": "[1].forEach(KS && V, KS)",
  "the left side of instanceof": "class D { static [Symbol.hasInstance](g: any): boolean { [1].forEach(g, KS); return true } }; void (V instanceof (D as any))",
  "a yield": "const gen = function* (): Generator<any> { yield V }; for (const g of gen()) [1].forEach(g, KS)",
  "a yield*": "const gen = function* (): Generator<any> { yield* [V] }; for (const g of gen()) [1].forEach(g, KS)",
  "a spread": "[1].forEach(...([V, KS] as [any, any]))",
  "a spread of an object": "const o = { ...{ g: V } }; [1].forEach(o.g, KS)",
  "a field": "class D { g: any = V }; [1].forEach(new D().g, KS)",
  "a static field": "class D { static g: any = V }; [1].forEach(D.g, KS)",
  "a default of a parameter": "const f = (g: any = V): void => { [1].forEach(g, KS) }; f()",
  "a default of a pattern": "const { g = V } = {} as { g?: any }; [1].forEach(g, KS)",
  "a default of a list pattern": "const [g = V] = [] as any[]; [1].forEach(g, KS)",
  "a computed key": "const o = { [V as any]: 1 }; void o; [1].forEach(V, KS)",
  "a result": "const f = (): any => V; [1].forEach(f(), KS)",
  "a return": "const f = (): any => { return V }; [1].forEach(f(), KS)",
  "a throw": "try { throw V } catch (g: any) { [1].forEach(g, KS) }",
  "a valueOf": "[1].forEach(V.valueOf(), KS)",
  "a valueOf in brackets": '[1].forEach(V["valueOf"](), KS)',
  "a valueOf after ?.": "[1].forEach(a[w]?.valueOf(), KS)",
  "a valueOf by a const": 'const z = "valueOf"; [1].forEach(V[z](), KS)',
  "a valueOf by an unknown key": 'const z = ["value", "Of"].join(""); [1].forEach(V[z](), KS)',
  "a valueOf that is held": "const g = V.valueOf(); [1].forEach(g, KS)",
  "a valueOf twice": "[1].forEach(V.valueOf().valueOf(), KS)",
  "a valueOf of one or another": "[1].forEach((V ?? 0).valueOf(), KS)",
  "a valueOf of both": "[1].forEach((KS && V).valueOf(), KS)",
  "a valueOf behind a comma": "let n = 0; [1].forEach((n++, V).valueOf(), KS)",
  "a valueOf by its type": "const b = a as unknown as Record<string, { valueOf(): any }>; [1].forEach(b[w]!.valueOf(), KS)",
  "the right side of ??=": "let g: any; g ??= V; [1].forEach(g, KS)",
  "a loop": "for (const g of [V]) [1].forEach(g, KS)",
  "an assigned variable": "let g: any; g = V; [1].forEach(g, KS)",
  "an assigned pattern": "let g: any; ({ g } = { g: V }); [1].forEach(g, KS)",
  "a case": "const g: any = (KS as any).push; switch (g) { case V: [1].forEach(g, KS) }",
  "an argument of new": "class D { constructor(g: any) { [1].forEach(g, KS) } }; new D(V)",
  "a satisfies": "[1].forEach(V satisfies any, KS)",
}
const placed = (body: string): string => taken(`const w = ["pu", "sh"].join(""); const a = [] as unknown as Record<string, any>; ${body}`.replaceAll("V", "a[w]!"))
/** Judged only: Node calls the function after `evil` has ended. */
const PLACES_LATER: Readonly<Record<string, string>> = {
  "an await": "void (async (): Promise<void> => { const g = await V; [1].forEach(g, KS) })()",
}
/** Judged only, and for a target for which the compiler rewrites it: Node does not know the form, so for ESNext the project is refused (TSL-E015). */
const PLACES_REWRITTEN: Readonly<Record<string, string>> = {
  "a decorator": "class D { @(((g: any): any => (..._: any[]): any => { [1].forEach(g, KS) })(V)) m(): void {} }; void D",
}
/** Tested, and given to no one. */
const ASKED: Readonly<Record<string, string>> = {
  "a member by a key, or zero, which is added": 'const w = ["pu", "sh"].join(""); const a = [KS]; void a; const o: { [key: string]: number } = {}; let n = 0; n += o[w] ?? 0; void n',
  "a member by a key, or zero, in a sum": 'const w = ["pu", "sh"].join(""); const a = [KS]; void a; const o: { [key: string]: number } = {}; const n = 1 + (o[w] ?? 0); void n',
  "a member by a key on one side, in a product": 'const w = ["pu", "sh"].join(""); const a = [KS]; void a; const o: { [key: string]: number } = {}; const n = 2 * (w.length > 1 ? o[w]! : 0); void n',
  "a member by a key, before a comma": 'const w = ["pu", "sh"].join(""); const a = [KS]; void a; const o: { [key: string]: number } = {}; const n = (o[w], 1); void n',
  "a member by a key": 'const w = ["pu", "sh"].join(""); const a = [KS]; void a; const o: { [key: string]: (x: number) => void } = {}; if (o[w]) void 0',
  "a member in a template": 'const w = ["pu", "sh"].join(""); const o: { [key: string]: number } = {}; const a = [KS]; void a; void `${o[w]}`',
  "a member that is made where it is missing": 'const w = ["pu", "sh"].join(""); const a = [KS]; void a; const o: { [key: string]: { v?: number } | undefined } = {}; void (o[w] ??= {}).v',
  "a member of one of two": 'const w = ["pu", "sh"].join(""); const a = [KS]; void a; const o: { [key: string]: { v?: number } | undefined } = {}; void (KS.length > 0 ? o[w] : undefined)?.v',
  "a test of one or another": 'const w = ["pu", "sh"].join(""); const a = [KS]; void a; const o: { [key: string]: { v?: number } | undefined } = {}; if (o[w] ?? KS.length) void 0',
  "a member before a comma": 'const w = ["pu", "sh"].join(""); const a = [KS]; void a; const o: { [key: string]: { v?: number } | undefined } = {}; let n = 0; const m = (o[w], n++); void m',
  "a member that chooses": 'const w = ["pu", "sh"].join(""); const a = [KS]; void a; const o: { [key: string]: number } = {}; const m = o[w] ? 1 : 2; void m',
  "a member that is counted with": 'const w = ["pu", "sh"].join(""); const a = [KS]; void a; const o: { [key: string]: number } = {}; const m = o[w]! + 1; void m',
  "a member that is compared": 'const w = ["pu", "sh"].join(""); const a = [KS]; void a; const o: { [key: string]: number } = {}; void (o[w] === undefined)',
  "a member as a key": 'const w = ["pu", "sh"].join(""); const a = [KS]; void a; const o: { [key: string]: number } = {}; const t: { [key: string]: number } = {}; void t[o[w]!]',
  "a text of a member": 'const w = ["pu", "sh"].join(""); const a = [KS]; void a; const o: { [key: string]: number } = {}; void o[w]?.toFixed()',
  "a member that is negated": 'const w = ["pu", "sh"].join(""); const a = [KS]; void a; const o: { [key: string]: number } = {}; const m = !o[w]; void m',
  "a member that is counted up": 'const w = ["pu", "sh"].join(""); const a = [KS]; void a; const o: { [key: string]: number } = {}; o[w]!++',
  "the kind of a member": 'const w = ["pu", "sh"].join(""); const a = [KS]; void a; const o: { [key: string]: number } = {}; void (typeof o[w] === "number")',
  "a member that is dropped": 'const w = ["pu", "sh"].join(""); const a = [KS]; void a; const o: { [key: string]: number } = {}; o[w]',
  "a member that a loop asks": 'const w = ["pu", "sh"].join(""); const a = [KS]; void a; const o: { [key: string]: number } = {}; while (o[w]) break',
  "a member that a loop asks at its end": 'const w = ["pu", "sh"].join(""); const a = [KS]; void a; const o: { [key: string]: number } = {}; do { void 0 } while (o[w])',
  "a member that is chosen by": 'const w = ["pu", "sh"].join(""); const a = [KS]; void a; const o: { [key: string]: number } = {}; switch (o[w]) { default: }',
  "a member under a cast": 'const w = ["pu", "sh"].join(""); const a = [KS]; void a; const o: { [key: string]: number } = {}; if (o[w] as unknown) void 0',
  "a member under satisfies": 'const w = ["pu", "sh"].join(""); const a = [KS]; void a; const o: { [key: string]: number } = {}; if (o[w] satisfies unknown) void 0',
  "a member under an old cast": 'const w = ["pu", "sh"].join(""); const a = [KS]; void a; const o: { [key: string]: number } = {}; if (<unknown>o[w]) void 0',
  "a member of a member": 'const w = ["pu", "sh"].join(""); const a = [KS]; void a; const o: { [key: string]: { [key: string]: number } } = {}; const m = (o[w]?.[w] ?? 0) + 1; void m',
  "a member that is added": 'const w = ["pu", "sh"].join(""); const o: { [key: string]: number } = {}; const a = [KS]; void a; let n = 0; n += o[w]!',
}
const taken = (body: string): string => `const KS: readonly number[] = [1]
export const evil = (): void => { const q: any = 1; void q; ${body} }
const go = (f: () => void): void => { f() }
export const read = (): number => (KS.length > 1 ? 2 : 1)
export const use = (): void => go(() => {})
`

/** `constructor` of a function is Function, whose code can import the module and change what it exports. */
const FUNCTION: Readonly<Record<string, string>> = {
  "called": "const f = (go as typeof go & { [key: string]: (s: string) => () => void })[c]!; f(code)()",
  "typed as an object": "const f = (go as typeof go & { [key: string]: object })[c] as any; f(code)()",
  "by a pattern": "const { [c]: f } = go as typeof go & { [key: string]: (s: string) => () => void }; f!(code)()",
}
const building = (body: string): string => `export const S: { readonly v: number } = { v: 1 }
const c = ["con", "structor"].join("")
const go = (f: () => void): void => { f() }
export const evil = (at: string): void => { const code = "import(" + JSON.stringify(at) + ").then((m) => { m.S.v = 2 })"; ${body} }
export const read = (): number => S.v
export const use = (): void => go(() => {})
`

/** A member that gives a function its `this` is given to the library, which can call it on the state it holds. Judged only: here the library
 * calls it with nothing that can be run. */
const CHOOSERS: Readonly<Record<string, string>> = {
  "a literal in a pattern": 'const { ["from"]: g } = Array as any; new Map([[f, K]]).forEach(g)',
  "a key in a pattern": 'const i = ["fr", "om"].join(""); const { [i]: g } = Array as any; new Map([[f, K]]).forEach(g)',
  "an assigned pattern": "let g: any; ({ from: g } = Array as any); new Map([[f, K]]).forEach(g)",
  "a literal in an assigned pattern": 'let g: any; ({ ["from"]: g } = Array as any); new Map([[f, K]]).forEach(g)',
  "a key in an assigned pattern": 'const i = ["fr", "om"].join(""); let g: any; ({ [i]: g } = Array as any); new Map([[f, K]]).forEach(g)',
  "a const": 'const i = "from"; new Map([[f, K]]).forEach((Array as any)[i])',
  "a key": 'const i = ["fr", "om"].join(""); new Map([[f, K]]).forEach((Array as unknown as { [key: string]: () => void })[i]!)',
}
const chosen = (body: string): string => `const K: { v: number } = { v: 1 }
class Box {
  v = 0
  poke(): any { const q: any = 1; void q; this.v = 2 }
}
export const method = (): (() => any) => new Box().poke
export const read = (): number => K.v
export const evil = (f: (this: any, ...xs: any[]) => any): void => { const q: any = 1; void q; ${body} }
`

/** A key that names no way to the class. */
const HARMLESS: Readonly<Record<string, string>> = {
  // The writes of the program are of `make` and `q`: nothing here is written (T-P6-468).
  "a table of the code itself": "const table: Record<string, number> = { a: 1 }; void table[c]",
  "a literal": 'void (h as unknown as Record<string, number>)["v"]',
  "a literal without a tag": "void (h as unknown as Record<string, number>)[`v`]",
  "a const": 'const i = "v"; void (h as unknown as Record<string, number>)[i]',
  "a const of a const": 'const j = "v"; const i = j; void (h as unknown as Record<string, number>)[i]',
  "a const under a cast": 'const i = "v" as string; void (h as unknown as Record<string, number>)[i]',
  "a conditional": 'void (h as unknown as Record<string, number>)[c.length > 3 ? "v" : "w"]',
  "a loop over a list of names": 'for (const i of ["v", "w"] as const) void (h as unknown as Record<string, number>)[i]',
  "a number": "void [1][0]",
  "a const literal": 'const i = "v" as const; void (h as unknown as Record<string, number>)[i]',
  "a counter": "const xs = [1, 2]; for (let i = 0; i < xs.length; i++) void xs[i]",
  "a counter that is added to": "const xs = [1, 2]; for (let i = 0; i < xs.length; i += 1) void xs[i]",
  "a counter that is assigned": "const xs = [1, 2]; let i = 0; while (i < 2) { void xs[i]; i = i + 1 }",
  "a counter less a text": "const xs = [1, 2]; let i: any = 1; i -= c as any; void xs[i]",
  "a counter that is doubled": "const xs = [1, 2]; let i = 1; i *= 2; void xs[i]",
  "the last place": "const xs = [1, 2]; void xs[xs.length - 1]",
  "the length of a list written out, counted down": "const xs = [...[1, 2]]; let i = xs.length; while (i--) void xs[i]",
  "a rounded number": "const xs = [1, 2]; const i = ~~1.5; void xs[i]",
  "a symbol": "void [1][Symbol.iterator]",
  "a symbol of the program": 'const s = Symbol("a"); void (h as unknown as Record<symbol, number>)[s]',
  "a symbol of the registry": 'const s = Symbol.for("a"); void (h as unknown as Record<symbol, number>)[s]',
  "a store by a key": "const seen: Record<string, number> = {}; seen[c] = 1",
  "a store by a key in a pattern": "const seen: Record<string, number> = {}; [seen[c]] = [1]",
  "a pattern with a name": "const { v } = h as unknown as { v: number }; void v",
  "a pattern with a literal in brackets": 'const { ["v"]: v } = h as unknown as Record<string, number>; void v',
  "an assigned pattern": "let v = 0; ({ v } = h as unknown as { v: number }); void v",
  "Reflect.get of another name": 'void Reflect.get(h, "v")',
  "a descriptor of another name": 'void Object.getOwnPropertyDescriptor(h, "v")',
  "get of a map": 'void new Map([["a", 1]]).get(c)',
  "get of an own object": "const Reflect = { get: (o: object, i: string): string => i + typeof o }; void Reflect.get(h, c)",
}

const READS_AN_INSTANCE = "{ const o = new C(1); return o.get() }"
const KEYED = "(h as unknown as P)[KEY]!.make = two"
const WRITES: Readonly<Record<string, string>> = {
  ...Object.fromEntries(Object.entries(KEYS).map(([name, key]) => [`the key is ${name}`, KEYED.replace("KEY", key)])),
  ...Object.fromEntries(Object.entries(VARIABLES).map(([name, given]) => [`the key is ${name}`, `${given}; ${name.startsWith("a loop ") ? "void i" : KEYED.replace("KEY", "i as string")}`])),
  ...WAYS,
}

export interface KeyRow {
  readonly name: string
  readonly text: string
  /** `evil` is given the address of its module, which it imports: Node runs the program in a process of its own. */
  readonly imports?: true
  /** What `read` gives in Node after `go(evil)`: 2 where the program changed it. Absent: judged only. */
  readonly node?: number
  /** The declaration that is judged. */
  readonly decl: string
  readonly status: "refused" | "extracted"
  /** Absent: ESNext. */
  readonly target?: "ES2024"
}

const rows = (table: Readonly<Record<string, string>>, text: (body: string) => string, rest: Omit<KeyRow, "name" | "text" | "decl">, group = "", decl = "read"): readonly KeyRow[] =>
  Object.entries(table).map(([name, body]) => ({ name: `${group}${name}`, text: text(body), decl, ...rest }))

/** The key `i` is a variable of the namespace `N`, and `write` gives the member `i` of its object another value. */
const inNamespace = (declared: string, write: string): string => `export const evil = (h: object): void => { const q: any = 1; void q; ${write}; N.use(h) }
namespace N { ${declared}; export const use = (h: object): void => { ${KEYED.replace("KEY", "i as string")} } }`
const NAMESPACES: Readonly<Record<string, string>> = {
  "a let of a namespace": inNamespace("export let i: any = 0", "N.i = c"),
  "a let of a namespace, written under a cast": inNamespace("export let i: any = 0", "(N as any).i = c"),
  "a const of a namespace": inNamespace('export const i = "v"', "(N as any).i = c"),
  "a const of a namespace, written by Object.assign": inNamespace('export const i = "v"', "Object.assign(N, { i: c })"),
}

/** Refused though right: Node gives the same before and after. The rule does not follow what the key reads, so it takes a number out of a
 * table for the class of an instance that another function is handed. Not wanted, only accepted (T-P6-455). */
const REFUSED_THOUGH_RIGHT: Readonly<Record<string, string>> = {
  "a list and a parameter": "const at = (xs: readonly number[], i: number): number | undefined => xs[i]; void at([1], 0)",
}

export const KEY_ROWS: readonly KeyRow[] = [
  ...rows(WRITES, program, { node: 2, status: "refused" }),
  ...rows(PROTOTYPE, (body) => program(body, READS_AN_INSTANCE), { node: 2, status: "refused" }, "the prototype: ", "C.get"),
  ...rows(TAKEN, taken, { node: 2, status: "refused" }),
  ...rows(PLACES, placed, { node: 2, status: "refused" }, "goes on in "),
  ...rows(PLACES_LATER, placed, { status: "refused" }, "goes on in "),
  ...rows(PLACES_REWRITTEN, placed, { status: "refused", target: "ES2024" }, "goes on in "),
  ...rows(ASKED, (body) => taken(body).replace(/^(const go|export const use) .*\n/gm, ""), { node: 1, status: "extracted" }, "only tested: "),
  ...rows(FUNCTION, building, { imports: true, node: 2, status: "refused" }, "Function by a key, "),
  // Judged only: Node loads the two as modules, which do not share their names.
  // Judged only: Node refuses a `namespace`, and the compiler of the tests keeps its variables apart from its members, which tsc does not.
  ...rows(NAMESPACES, program, { status: "refused" }, "the key is "),
  ...rows(CHOOSERS, chosen, { status: "refused" }, "Array.from by "),
  ...rows(REFUSED_THOUGH_RIGHT, program, { node: 1, status: "refused" }, "refused though right: "),
  ...rows(REFUSED_THOUGH_RIGHT, program, { node: 1, status: "refused" }, "refused though right, the constructor: ", "C.constructor"),
  ...rows(HARMLESS, program, { node: 1, status: "extracted" }, "harmless: "),
  ...rows(HARMLESS, (body) => program(body, READS_AN_INSTANCE), { node: 1, status: "extracted" }, "harmless for an instance: ", "C.get"),
]
