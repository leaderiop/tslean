/** What gives a member of an object back without a name in the source, and whether that member can be Function (T-P6-497).
 *
 * Function is `constructor` of every function, and it is inherited: only `Function.prototype` owns it, and there it is not enumerable. So
 * what gives inherited members, or own ones that are not enumerable, can give it, and what gives own enumerable members can not. */
export interface Giver {
  readonly function: "yes" | "no"
  readonly why: string
  /** Bodies of `evil`. `box.d` inherits from a class and `box.p` is `Function.prototype`, both of type `object`; `run` calls a function
   * with the text, `find` each function called Function. (`evil` is given `Function.prototype`: a program that takes it from a class and hands
 * it on can change it, and is refused for that, T-P6-490. So what `getPrototypeOf` gives is only asked for its name.) */
  readonly programs?: Readonly<Record<string, string>>
}

/** What the refusals name as a way out, and what never needed one. */
export const ACCEPTED: Readonly<Record<string, string>> = {
  tested: `const v = Reflect.get(box.d, c) as unknown; if (typeof v === "string") run(v)`,
  converted: `const n = +(Reflect.get(box.d, c) as string); run(n)`,
  itsEntries: `find(Object.entries(box.p).map(([, v]) => v))`,
  onlyCompared: `if (Object.getOwnPropertyDescriptor(box.p, c) === undefined) run(1)`,
  aKnownKey: `run(Reflect.get(box.d, "v")); const x = Object.getOwnPropertyDescriptor(h, "v"); run(x?.value)`,
  anotherOfReflect: `run(Reflect.has(box.d, c)); find([Reflect.set({}, c, 1)])`,
  aDefinedValue: `const o = Object.defineProperty({}, c, { value: code, enumerable: true }); run(Object.values(o)[0])`,
  aDefinedAccessor: `const o = Object.defineProperty({}, c, { get: () => code, enumerable: true }); run(Object.values(o)[0])`,
  accessorsInsteadOfAProxy: `const o = { get size(): number { return code.length } }; run(o.size)`,
  anOwnProxy: `{ class Proxy { readonly n = 1 }; run(new Proxy().n) }`,
  aTestForProxy: `if (typeof Proxy === "undefined") run(1)`,
  aMap: `const m = new Map([[c, 1]]); run(m.get(c))`,
  aFunctionCalledGet: `const o = { get: (_: object, k: string): unknown => k }; run(o.get(box.d, c))`,
}

export const SETTING = `const box: { d: object; p: object } = { d: Object.create(C), p: ofFunction }; const run = (f: unknown): void => { if (typeof f === "function") f(code)() }; const find = (fs: readonly unknown[]): void => { for (const f of fs) if (typeof f === "function" && f.name === "Fun" + "ction") f(code)() }; type P = { [k: string]: { value?: unknown } }; type U = { [k: string]: unknown }; `

const yes = (why: string, programs: Readonly<Record<string, string>>): Giver => ({ function: "yes", why, programs })
const no = (why: string, programs?: Readonly<Record<string, string>>): Giver => ({ function: "no", why, ...(programs === undefined ? {} : { programs }) })

const NAMES = "names and symbols, no member"
const ANSWER = "true or false"
const THE_SAME = "the object that it is given"
const ENUMERABLE = "own enumerable members"
const CALLS = "it calls what it is given: Function was handed on where it was read"

/** The handler says that the member is there and enumerable; the value comes out of the target, which inherits it. */
const HANDLER = "{ ownKeys: () => [c], getOwnPropertyDescriptor: () => ({ configurable: true, enumerable: true, writable: true, value: 0 }) }"

/** By the owner and the name that Node has. */
export const BUILT_INS: Readonly<Record<"Object" | "Reflect" | "JSON" | "Proxy", Readonly<Record<string, Giver>>>> = {
  Object: {
    getOwnPropertyDescriptor: yes("own members, enumerable or not", {
      value: `run(Object.getOwnPropertyDescriptor(box.p, c)!.value)`,
      stored: `const x = Object.getOwnPropertyDescriptor(box.p, c)!; run(x.value)`,
      pattern: `const { value } = Object.getOwnPropertyDescriptor(box.p, c)!; run(value)`,
      defined: `const o = Object.defineProperty({}, "x", Object.getOwnPropertyDescriptor(box.p, c)!); run((o as { x: unknown }).x)`,
    }),
    getOwnPropertyDescriptors: yes("own members, enumerable or not", {
      values: `find(Object.values(Object.getOwnPropertyDescriptors(box.p) as P).map((x) => x.value))`,
      key: `run((Object.getOwnPropertyDescriptors(box.p) as P)[c]!.value)`,
      entries: `for (const [, x] of Object.entries(Object.getOwnPropertyDescriptors(box.p) as P)) find([x.value])`,
      copied: `const o = Object.create(null, Object.getOwnPropertyDescriptors(box.p)) as object; run(Reflect.get(o, c))`,
      text: `JSON.stringify(Object.getOwnPropertyDescriptors(box.p), (_: string, v: unknown) => { find([v]); return v })`,
    }),
    assign: no(ENUMERABLE, { prototype: `find(Object.values(Object.assign({}, box.p)))`, instance: `find(Object.values(Object.assign({}, box.d)))` }),
    values: no(ENUMERABLE, { prototype: `find(Object.values(box.p))`, instance: `find(Object.values(box.d))` }),
    entries: no(ENUMERABLE, { prototype: `find(Object.entries(box.p).map(([, v]) => v))` }),
    fromEntries: no("an object of what it is given", { prototype: `find(Object.values(Object.fromEntries(Object.entries(box.p))))` }),
    groupBy: no("lists of what it is given", { key: `find(Object.values(Object.groupBy([1], () => c)))` }),
    getPrototypeOf: no("the prototype: Function only of an async or a generator function's own class, which is code out of a text already", { instance: `run([box.d, box.p].some((o) => (Object.getPrototypeOf(o) as { name?: unknown } | null)?.name === "Function"))` }),
    create: no("a new object; what it inherits is read elsewhere"),
    defineProperty: yes("the object that it is given, with a hidden member made visible: then no \"no\" of this table holds for it", {
      aFlag: `Object.defineProperty(box.p, "constructor", { enumerable: true }); find(Object.values(box.p))`,
      aFlagUnderAKey: `Object.defineProperty(box.p, c, { enumerable: true }); find(Object.values(box.p))`,
      entries: `Object.defineProperty(box.p, c, { enumerable: true }); find(Object.entries(box.p).map((e) => e[1] as unknown))`,
      spread: `Object.defineProperty(box.p, c, { enumerable: true }); find(Object.values({ ...box.p }))`,
      inAHelper: `const show = (o: object, k: string): void => { Object.defineProperty(o, k, { enumerable: true }) }; show(box.p, c); find(Object.values(box.p))`,
      aDescriptionBefore: `const shown = { enumerable: true }; Object.defineProperty(box.p, c, shown); find(Object.values(box.p))`,
      aSpreadDescription: `const value = { enumerable: true }; Object.defineProperty(box.p, c, { ...value }); find(Object.values(box.p))`,
      spreadArguments: `const two: [object, string, object] = [box.p, c, { enumerable: true }]; (Object.defineProperty as (...a: unknown[]) => void)(...two, 0, { value: 1 }); find(Object.values(box.p))`,
      handedOver: `const show = (d: typeof Object.defineProperty, k: string, _: object): void => { d(box.p, k, { enumerable: true }) }; show(Object.defineProperty, c, { value: 1 }); find(Object.values(box.p))`,
      taken: `const { defineProperty: d } = Object; d(box.p, c, { enumerable: true }); find(Object.values(box.p))`,
      asAValue: `const d = Object.defineProperty; d(box.p, c, { enumerable: true }); find(Object.values(box.p))`,
      byCall: `Object.defineProperty.call(Object, box.p, c, { enumerable: true }); find(Object.values(box.p))`,
      byName: `(Reflect.get(Object, "defineProperty") as typeof Object.defineProperty)(box.p, c, { enumerable: true }); find(Object.values(box.p))`,
    }),
    defineProperties: yes("as `Object.defineProperty`", { aFlag: `Object.defineProperties(box.p, { [c]: { enumerable: true } }); find(Object.values(box.p))` }),
    setPrototypeOf: no(THE_SAME), freeze: no(THE_SAME), seal: no(THE_SAME), preventExtensions: no(THE_SAME),
    getOwnPropertyNames: no(NAMES), getOwnPropertySymbols: no(NAMES), keys: no(NAMES),
    hasOwn: no(ANSWER), is: no(ANSWER), isExtensible: no(ANSWER), isFrozen: no(ANSWER), isSealed: no(ANSWER),
  },
  Reflect: {
    get: yes("members, inherited ones too", {
      field: `run(Reflect.get(box.d, c))`,
      stored: `const f = Reflect.get(box.d, c) as unknown; run(f)`,
      inBrackets: `run(Reflect["get"](box.d, c))`,
      underACast: `run((Reflect.get as (o: object, k: string) => unknown)(box.d, c))`,
      byAConstant: `const get = "get"; run(Reflect[get](box.d, c))`,
      globalReflect: `run(globalThis.Reflect.get(box.d, c))`,
      parameter: `const read = (o: object, k: string): unknown => Reflect.get(o, k); run(read(box.d, c))`,
      twice: `const read = (o: object, k: string): unknown => Reflect.get(o, k); run(read(read(h, c) as object, c))`,
      list: `for (const f of [box.d].map((o) => Reflect.get(o, c) as unknown)) run(f)`,
      proxy: `const q = new Proxy(box.d, { get: (t, k, r) => { const x: unknown = Reflect.get(t, k, r); run(x); return x } }); void (q as U)["constructor".slice(0)]`,
      applied: `(Reflect.apply(Reflect.get(box.d, c) as F, null, [code]) as () => void)()`,
      constructed: `(Reflect.construct(Reflect.get(box.d, c) as new (s: string) => object, [code]) as () => void)()`,
      ownNames: `for (const k of Object.getOwnPropertyNames(box.p)) if (k === c) run(Reflect.get(box.p, k))`,
      aliased: `const { get } = Reflect; run(get(box.d, c))`,
      bound: `run(Reflect.get.bind(null, box.d)(c))`,
      handed: `run(Reflect.apply(Reflect.get, null, [box.d, c]))`,
      spread: `const xs: [object, string] = [box.d, c]; run(Reflect.get(...xs))`,
    }),
    getOwnPropertyDescriptor: yes("own members, enumerable or not", { value: `run(Reflect.getOwnPropertyDescriptor(box.p, c)!.value)` }),
    getPrototypeOf: no("as that of Object", { instance: `run([box.d, box.p].some((o) => (Reflect.getPrototypeOf(o) as { name?: unknown } | null)?.name === "Function"))` }),
    apply: no(CALLS), construct: no(CALLS),
    ownKeys: no(NAMES),
    defineProperty: yes("as `Object.defineProperty`", { aFlag: `Reflect.defineProperty(box.p, c, { enumerable: true }); find(Object.values(box.p))` }),
    deleteProperty: no(ANSWER), has: no(ANSWER), isExtensible: no(ANSWER), preventExtensions: no(ANSWER), set: no(ANSWER), setPrototypeOf: no(ANSWER),
  },
  JSON: {
    parse: no("data; its function gets data and the object that holds it", { reviver: `JSON.parse('{"constructor":{"a":1}}', function (this: object, _: string, v: unknown) { find([v, this]); return v })` }),
    stringify: no("a text; its function gets own enumerable members", { replacer: `JSON.stringify({ a: box.p, b: box.d }, function (this: object, _: string, v: unknown) { find([v, this]); return v })` }),
    rawJSON: no("a text in an object"), isRawJSON: no(ANSWER),
  },
  Proxy: {
    revocable: yes("as `new Proxy`", { values: `run(Object.values(Proxy.revocable(box.d, ${HANDLER}).proxy)[0])` }),
  },
}

export const SYNTAX: Readonly<Record<string, Giver>> = {
  "a pattern with a computed key": yes("members, inherited ones too", {
    declared: `const { [c]: f } = box.d as U; run(f)`,
    parameter: `const g = ({ [c]: f }: U): void => run(f); g(box.d as U)`,
    assigned: `let f: unknown; ({ [c]: f } = box.d as U); run(f)`,
    loop: `for (const { [c]: f } of [box.d as U]) run(f)`,
  }),
  "an access in brackets": yes("members, inherited ones too", { optional: `run((box.d as U)?.[c])` }),
  "`super` in brackets": yes("members, inherited ones too", { static: `class E extends C { static m(): void { run(super[c as "prototype"]) } }; E.m()` }),
  "`new Proxy`": yes("own enumerable members, by the word of its handler, that the target inherits. So no \"no\" of this table holds for a proxy", {
    values: `run(Object.values(new Proxy(box.d, ${HANDLER}))[0])`,
    entries: `run(Object.entries(new Proxy(box.d, ${HANDLER}))[0]![1])`,
    assign: `run(Object.values(Object.assign({}, new Proxy(box.d, ${HANDLER})))[0])`,
    spread: `run(Object.values({ ...new Proxy(box.d, ${HANDLER}) })[0])`,
    rest: `const { ...r } = new Proxy(box.d, ${HANDLER}) as U; run(Object.values(r)[0])`,
    text: `JSON.stringify(new Proxy(box.d, ${HANDLER}), (_: string, v: unknown) => { run(v); return v })`,
    constructed: `run(Object.values(Reflect.construct(Proxy, [box.d, ${HANDLER}]) as object)[0])`,
    extended: `Object.assign(Proxy, { prototype: {} }); class Q extends Proxy<object> { }; run(Object.values(new Q(box.d, ${HANDLER}))[0])`,
    handlerBefore: `const handler: ProxyHandler<object> = ${HANDLER}; run(Object.values(new Proxy(box.d, handler))[0])`,
    handlerAfter: `const handler: ProxyHandler<object> = {}; const p = new Proxy(box.d, handler); Object.assign(handler, ${HANDLER}); run(Object.values(p)[0])`,
    classTarget: `run(Object.values(new Proxy(C, { ownKeys: () => ["prototype", c], getOwnPropertyDescriptor: (t, k) => k === "prototype" ? { configurable: false, enumerable: false, writable: false, value: t.prototype } : { configurable: true, enumerable: true, writable: true, value: 0 } }))[0])`,
    global: `run(Object.values(new globalThis.Proxy(box.d, ${HANDLER}))[0])`,
    pattern: `const { Proxy: Q } = globalThis; run(Object.values(new Q(box.d, ${HANDLER}))[0])`,
    otherName: `const Q = Proxy; run(Object.values(new Q(box.d, ${HANDLER}))[0])`,
    given: `const make = (Q: ProxyConstructor): object => new Q(box.d, ${HANDLER}); run(Object.values(make(Proxy))[0])`,
    hasOwn: `const p = new Proxy(box.d, ${HANDLER}) as U; if (Object.hasOwn(p, c)) run(Object.values(p)[0])`,
  }),
  "a member that holds Function itself": yes("the value that was written there: Function is named", {
    assigned: `const o = {}; Object.assign(o, { f: Function }); run(Object.values(o)[0])`,
    defined: `const o = Object.defineProperty({}, "f", { enumerable: true, value: Function }); run(Object.values(o)[0])`,
    described: `const o: object = {}; const all = Object.getOwnPropertyDescriptors(box.p) as unknown as P; Object.defineProperty(o, "f", { value: all[c]!.value, enumerable: true }); run(Object.values(o)[0])`,
  }),
  "a spread": no(ENUMERABLE, { prototype: `find(Object.values({ ...box.p }))` }),
  "the rest of a pattern": no(ENUMERABLE, { prototype: `const { ...r } = box.p as U; find(Object.values(r))` }),
  "`for in`": no("names, inherited ones too", { prototype: `for (const k in box.p) find([k])` }),
}
