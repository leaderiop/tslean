import { describe, expect, it } from "vitest"
import type { TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { conversion, leanKey } from "../src/convert.ts"
import { TranslatorRefusal } from "../src/refusal.ts"
import { DEFAULT_LEAN_ROOT, leanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { probeScope } from "./support/probe-scope.ts"
import { functionOf, moduleOf } from "./support/translate-one.ts"

/** T-P6-751: a value is taken as a value of another type when both have one Lean type, and a comment can silence the error that TypeScript
 * reports there. So whatever the Lean type leaves out has to be asked (`same-calls.ts`), or Node must see no difference. This test takes
 * a sample of every kind of type, and compares each pair that has one Lean type with the list of those that may pass for one another. A
 * new kind of type does not compile here until it has a sample, and a new pair is red until it is told apart or explained. */

const STR: TsirType = { k: "str" }
const NUM: TsirType = { k: "num" }
const NIL: TsirType = { k: "null" }
const UNDEF: TsirType = { k: "undef" }
const ref = (name: string): TsirType => ({ k: "ref", decl: `t:input.ts#${name}` }) as TsirType
const fn = (params: readonly TsirType[], rest?: true): TsirType => ({ k: "fn", params, result: NUM, throws: null, ...(rest === true ? { rest } : {}) }) as TsirType
const list = (elem: TsirType, readonly = false): TsirType => ({ k: "array", elem, readonly })
const tuple = (...elems: readonly TsirType[]): TsirType => ({ k: "tuple", elems, readonly: false })
const lib = (model: string, ...args: readonly TsirType[]): TsirType => ({ k: "lib", model, args }) as TsirType
const record = (name: string, ...fields: readonly (readonly [string, TsirType, boolean?])[]): TsirTypeDecl =>
  ({ k: "record", id: `t:input.ts#${name}`, name, fields: fields.map(([field, type, optional]) => ({ name: field, type, optional: optional === true })), exact: false }) as unknown as TsirTypeDecl

const DECLS: readonly TsirTypeDecl[] = [
  { k: "enum", id: "t:input.ts#Color", name: "Color", members: ["red"] } as unknown as TsirTypeDecl,
  { k: "enum", id: "t:input.ts#Size", name: "Size", members: ["s"] } as unknown as TsirTypeDecl,
  { k: "alias", id: "t:input.ts#Name", name: "Name", target: STR } as unknown as TsirTypeDecl,
  { k: "alias", id: "t:input.ts#Id", name: "Id", target: NUM } as unknown as TsirTypeDecl,
  record("Has", ["v", NUM]),
  record("AlsoHas", ["v", NUM]),
  record("MayHave", ["v", NUM, true]),
  record("OrUndefined", ["v", { k: "option", some: NUM, none: "undef" }]),
  record("OrNull", ["v", { k: "option", some: NUM, none: "null" }]),
  record("Red", ["k", { k: "lit", value: "red" }]),
  record("Blue", ["k", { k: "lit", value: "blue" }]),
]

const SAMPLES: { readonly [K in TsirType["k"]]: Readonly<Record<string, TsirType>> } = {
  num: { number: NUM },
  bigint: { bigint: { k: "bigint" } },
  str: { string: STR },
  bool: { boolean: { k: "bool" } },
  undef: { undefined: UNDEF },
  null: { null: NIL },
  void: { void: { k: "void" } },
  lit: { '"a"': { k: "lit", value: "a" }, "1": { k: "lit", value: 1 }, true: { k: "lit", value: true } },
  ref: Object.fromEntries(DECLS.map(({ name }) => [name, ref(name)])),
  array: { "number[]": list(NUM), "readonly number[]": list(NUM, true) },
  tuple: { "[]": tuple(), "[number]": tuple(NUM), "[number, [number, number]]": tuple(NUM, tuple(NUM, NUM)), "[number, number, number]": tuple(NUM, NUM, NUM) },
  option: { "number | undefined": { k: "option", some: NUM, none: "undef" }, "number | null": { k: "option", some: NUM, none: "null" }, "number | null | undefined": { k: "option", some: NUM, none: "both" } },
  map: {
    "Map<string, number>": { k: "map", key: STR, value: NUM },
    "Map<Name, number>": { k: "map", key: ref("Name"), value: NUM },
    "Map<number, number>": { k: "map", key: NUM, value: NUM },
    "Map<Id, number>": { k: "map", key: ref("Id"), value: NUM },
    "Map<boolean, number>": { k: "map", key: { k: "bool" }, value: NUM },
    "Record<string, number>": { k: "map", key: STR, value: NUM, plain: true },
  },
  set: { "Set<string>": { k: "set", elem: STR }, "Set<number>": { k: "set", elem: NUM }, "Set<Id>": { k: "set", elem: ref("Id") }, "Set<boolean>": { k: "set", elem: { k: "bool" } } },
  fn: { "() => number": fn([]), "(x: null) => number": fn([NIL]), "(x: undefined) => number": fn([UNDEF]), "(xs: number[]) => number": fn([list(NUM)]), "(...xs: number[]) => number": fn([list(NUM)], true) },
  lib: { "a library's A": lib("pkg:p/a#A"), "a library's B": lib("pkg:p/a#B"), "Option<number>": lib("pkg:effect/Option#Option", NUM) },
  opaque: { "an opaque type": { k: "opaque", origin: { path: "p" } } as unknown as TsirType },
}

/** What may pass for one another, in both directions, and why no program shows the difference. The refusals are those of the front end, before
 * the translator asks. */
const ALIKE: readonly (readonly [why: string, ...names: readonly string[]])[] = [
  ["a text is the text that it is, whatever its type claims", "string", "Name", '"a"', "Color", "Size"],
  ["a number is the number that it is", "number", "Id", "1"],
  ["a boolean is the boolean that it is", "boolean", "true"],
  ["one object in JavaScript too", "number[]", "readonly number[]"],
  ["one kind of key", "Map<string, number>", "Map<Name, number>"],
  ["one kind of key", "Map<number, number>", "Map<Id, number>"],
  ["one kind of key", "Set<number>", "Set<Id>"],
  ["the same fields, and `instanceof` is refused (TSL-E213)", "Has", "AlsoHas"],
  ["`in` and the keys tell a field that is left out from one that is `undefined`, and both are refused (TSL-E201, TSL-E305); `null` for `undefined` in a field is refused (TSL-E305)", "MayHave", "OrUndefined", "OrNull"],
  ["`null` for `undefined` is refused (TSL-E305)", "number | undefined", "number | null"],
  ["`null` for `undefined` is refused (TSL-E305), and so is an empty tuple (TSL-E115)", "null", "undefined", "[]"],
  ["`null` for `undefined` in a parameter is refused (TSL-E305)", "(x: null) => number", "(x: undefined) => number"],
  ["the translator refuses a tag for another where the value lands (TSL-E500, `claimsTag`)", "Red", "Blue"],
  ["the model reads nothing of such a value: each use of it is an external", "a library's A", "a library's B", "an opaque type"],
]
/** What may pass for another, but not the other way. */
const ONE_WAY: readonly (readonly [why: string, from: string, to: string])[] = [
  ["it reads nothing of the nil that its caller hands it", "() => number", "(x: null) => number"],
  ["it reads nothing of the nil that its caller hands it", "() => number", "(x: undefined) => number"],
]

describe("two types with one Lean type (T-P6-751)", () => {
  const all = Object.values(SAMPLES).flatMap((kind) => Object.entries(kind))
  const PROGRAM = indexProgram([moduleOf("input.ts", { types: DECLS, functions: [functionOf("input.ts", "probe", { result: NUM, body: [] })] })])
  const scope = probeScope(PROGRAM, leanNames(PROGRAM, DEFAULT_LEAN_ROOT), "v:input.ts#probe")
  const passes = (from: TsirType, to: TsirType): boolean => {
    const step = conversion(from, to, { rule: "declared", path: "body[0].init" }, scope)
    return !(step instanceof TranslatorRefusal) && step.k === "identity"
  }

  it("each pair that passes for one another is on the list", () => {
    const pairs = all.flatMap(([a, x]) => all.filter(([b, y]) => a !== b && leanKey(x, scope) === leanKey(y, scope) && passes(x, y)).map(([b]) => `${a} as ${b}`))
    const listed = ALIKE.flatMap(([, ...names]) => names.flatMap((a) => names.filter((b) => a !== b).map((b) => `${a} as ${b}`))).concat(ONE_WAY.map(([, from, to]) => `${from} as ${to}`))
    expect(pairs.sort()).toEqual(listed.sort())
  })

  it("what they are told apart by holds inside a container too", () => {
    const inside: readonly ((type: TsirType) => TsirType)[] = [(type) => list(type), (type) => tuple(STR, type), (type) => ({ k: "option", some: type, none: "undef" }), (type) => fn([type]), (type) => ({ k: "map", key: STR, value: type })]
    const apart = [["Map<string, number>", "Record<string, number>"], ["Set<string>", "Set<number>"], ["Map<number, number>", "Map<boolean, number>"], ["Option<number>", "number | undefined"], ["(x: undefined) => number", "() => number"]] as const
    const named = new Map(all)
    for (const [a, b] of apart) for (const within of inside) {
      const [x, y] = [within(named.get(a)!), within(named.get(b)!)]
      expect(leanKey(x, scope), `${a}, ${b}`).toBe(leanKey(y, scope))
      expect(passes(x, y) && passes(y, x), `${a}, ${b}`).toBe(false)
    }
  })
})
