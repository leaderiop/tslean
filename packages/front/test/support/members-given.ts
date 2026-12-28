/** What gives a member of an object back without a name in the source, and whether that member can be Function (T-P6-497).
 *
 * Function is `constructor` of every function, and it is inherited: only `Function.prototype` owns it, and there it is not enumerable. So
 * what gives inherited members, or own ones that are not enumerable, can give it, and what gives own enumerable members can not. */
export interface Giver {
  readonly function: "yes" | "no"
  readonly why: string
  /** Bodies of `evil`. `box.d` inherits from a class and `box.p` is `Function.prototype`, both of type `object`; `run` calls a function
   * with the text, `find` each function called Function. */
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
  aMap: `const m = new Map([[c, 1]]); run(m.get(c))`,
  aFunctionCalledGet: `const o = { get: (_: object, k: string): unknown => k }; run(o.get(box.d, c))`,
}

export const SETTING = `const box: { d: object; p: object } = { d: Object.create(C), p: Object.getPrototypeOf(C) }; const run = (f: unknown): void => { if (typeof f === "function") f(code)() }; const find = (fs: readonly unknown[]): void => { for (const f of fs) if (typeof f === "function" && f.name === "Fun" + "ction") f(code)() }; type P = { [k: string]: { value?: unknown } }; type U = { [k: string]: unknown }; `

const yes = (why: string, programs: Readonly<Record<string, string>>): Giver => ({ function: "yes", why, programs })
const no = (why: string, programs?: Readonly<Record<string, string>>): Giver => ({ function: "no", why, ...(programs === undefined ? {} : { programs }) })

const NAMES = "names and symbols, no member"
const ANSWER = "true or false"
const THE_SAME = "the object that it is given"
const ENUMERABLE = "own enumerable members"
const CALLS = "it calls what it is given: Function was handed on where it was read"

/** By the owner and the name that Node has. */
export const BUILT_INS: Readonly<Record<"Object" | "Reflect" | "JSON", Readonly<Record<string, Giver>>>> = {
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
    getPrototypeOf: no("the prototype: Function only of an async or a generator function's own class, which is code out of a text already", { instance: `find([Object.getPrototypeOf(box.d), Object.getPrototypeOf(box.p)])` }),
    create: no("a new object; what it inherits is read elsewhere"),
    defineProperty: no(THE_SAME), defineProperties: no(THE_SAME), setPrototypeOf: no(THE_SAME), freeze: no(THE_SAME), seal: no(THE_SAME), preventExtensions: no(THE_SAME),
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
    getPrototypeOf: no("as that of Object", { instance: `find([Reflect.getPrototypeOf(box.d), Reflect.getPrototypeOf(box.p)])` }),
    apply: no(CALLS), construct: no(CALLS),
    ownKeys: no(NAMES),
    defineProperty: no(ANSWER), deleteProperty: no(ANSWER), has: no(ANSWER), isExtensible: no(ANSWER), preventExtensions: no(ANSWER), set: no(ANSWER), setPrototypeOf: no(ANSWER),
  },
  JSON: {
    parse: no("data; its function gets data and the object that holds it", { reviver: `JSON.parse('{"constructor":{"a":1}}', function (this: object, _: string, v: unknown) { find([v, this]); return v })` }),
    stringify: no("a text; its function gets own enumerable members", { replacer: `JSON.stringify({ a: box.p, b: box.d }, function (this: object, _: string, v: unknown) { find([v, this]); return v })` }),
    rawJSON: no("a text in an object"), isRawJSON: no(ANSWER),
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
  "a spread": no(ENUMERABLE, { prototype: `find(Object.values({ ...box.p }))` }),
  "the rest of a pattern": no(ENUMERABLE, { prototype: `const { ...r } = box.p as U; find(Object.values(r))` }),
  "`for in`": no("names, inherited ones too", { prototype: `for (const k in box.p) find([k])` }),
}
