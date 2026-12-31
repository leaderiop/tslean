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
 * new kind of type or of declaration does not compile here until it has a sample, and a new pair is red until it is told apart or explained. */

const STR: TsirType = { k: "str" }
const NUM: TsirType = { k: "num" }
const NIL: TsirType = { k: "null" }
const UNDEF: TsirType = { k: "undef" }
const ref = (name: string): TsirType => ({ k: "ref", decl: `t:input.ts#${name}` }) as TsirType
const fn = (params: readonly TsirType[], says: { readonly rest?: true; readonly throws?: TsirType } = {}): TsirType => ({ k: "fn", params, result: NUM, throws: says.throws ?? null, ...(says.rest === true ? { rest: true } : {}) }) as TsirType
const list = (elem: TsirType, readonly = false): TsirType => ({ k: "array", elem, readonly })
const tuple = (...elems: readonly TsirType[]): TsirType => ({ k: "tuple", elems, readonly: false })
const lib = (model: string, ...args: readonly TsirType[]): TsirType => ({ k: "lib", model, args }) as TsirType
const id = (name: string): TsirTypeDecl["id"] => `t:input.ts#${name}` as TsirTypeDecl["id"]
type Declared<K extends TsirTypeDecl["k"]> = Extract<TsirTypeDecl, { readonly k: K }>
const record = (name: string, fields: readonly (readonly [string, TsirType, boolean?])[], constants?: Declared<"record">["constants"]): Declared<"record"> =>
  ({ k: "record", id: id(name), name, fields: fields.map(([field, type, optional]) => ({ name: field, type, optional: optional === true })), exact: false, ...(constants === undefined ? {} : { constants }) })
const union = (name: string, tagField: string, ...variants: readonly (readonly [string | boolean, string])[]): Declared<"union"> =>
  ({ k: "union", id: id(name), name, tagField, variants: variants.map(([tag, of]) => ({ tag, record: id(of) })) })

const DECLARED: { readonly [K in TsirTypeDecl["k"]]: readonly Declared<K>[] } = {
  enum: [{ k: "enum", id: id("Color"), name: "Color", members: ["red"] }, { k: "enum", id: id("Size"), name: "Size", members: ["s"] }],
  alias: [{ k: "alias", id: id("Name"), name: "Name", target: STR }, { k: "alias", id: id("Id"), name: "Id", target: NUM }],
  record: [
    record("Has", [["v", NUM]]),
    record("AlsoHas", [["v", NUM]]),
    record("MayHave", [["v", NUM, true]]),
    { ...record("OrPresent", []), fields: [{ name: "v", type: NUM, optional: true, admitsUndefined: true }] },
    record("OrUndefined", [["v", { k: "option", some: NUM, none: "undef" }]]),
    record("OrNull", [["v", { k: "option", some: NUM, none: "null" }]]),
    record("Red", [["k", { k: "lit", value: "red" }]]),
    record("Blue", [["k", { k: "lit", value: "blue" }]]),
    // The Lean type of a record leaves its constants out.
    record("NoKind", [["w", NUM]]),
    record("KindA", [["w", NUM]], [{ name: "kind", value: "a" }]),
    record("KindB", [["w", NUM]], [{ name: "kind", value: "b" }]),
    record("IsOk", [["w", NUM]], [{ name: "ok", value: true }]),
  ],
  union: [
    union("AorB", "kind", ["a", "KindA"], ["b", "KindB"]),
    union("AlsoAorB", "kind", ["a", "KindA"], ["b", "KindB"]),
    union("CorD", "kind", ["c", "KindA"], ["d", "KindB"]),
    union("OtherTag", "tag", ["a", "KindA"], ["b", "KindB"]),
  ],
  typeofUnion: [
    { k: "typeofUnion", id: id("TextOrNumber"), name: "TextOrNumber", members: [STR, NUM] },
    { k: "typeofUnion", id: id("AlsoTextOrNumber"), name: "AlsoTextOrNumber", members: [STR, NUM] },
    { k: "typeofUnion", id: id("TextOrTruth"), name: "TextOrTruth", members: [STR, { k: "bool" }] },
  ],
}
const DECLS: readonly TsirTypeDecl[] = Object.values(DECLARED).flat()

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
  fn: { "() => number": fn([]), "(x: null) => number": fn([NIL]), "(x: undefined) => number": fn([UNDEF]), "(xs: number[]) => number": fn([list(NUM)]), "(...xs: number[]) => number": fn([list(NUM)], { rest: true }), "() => number, and it throws a text": fn([], { throws: STR }) },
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
  ["`in` and the keys tell a field that is left out from one that is `undefined`, and both are refused (TSL-E201, TSL-E305); `null` for `undefined` in a field is refused (TSL-E305)", "MayHave", "OrPresent", "OrUndefined", "OrNull"],
  ["`null` for `undefined` is refused (TSL-E305)", "number | undefined", "number | null"],
  ["`null` for `undefined` is refused (TSL-E305), and so is an empty tuple (TSL-E115)", "null", "undefined", "[]"],
  ["`null` for `undefined` in a parameter is refused (TSL-E305)", "(x: null) => number", "(x: undefined) => number"],
  ["the translator refuses a tag for another where the value lands (TSL-E500, `claimsTag`)", "Red", "Blue"],
  ["so it does for a constant that the Lean type leaves out, and for one that the value has not; the rows are `tagAsOtherTag` and `noTagAsTag` of `silenced-type-errors.test.ts`", "NoKind", "KindA", "KindB", "IsOk"],
  ["the same tags and the same records", "AorB", "AlsoAorB"],
  ["the same members", "TextOrNumber", "AlsoTextOrNumber"],
  ["no annotation says what a function throws, and whether it throws is asked where the function is named, not of its type (`refineThrowEffects`)", "() => number", "() => number, and it throws a text"],
  ["the model reads nothing of such a value: each use of it is an external", "a library's A", "a library's B", "an opaque type"],
]
/** What may pass for another, but not the other way. */
const ONE_WAY: readonly (readonly [why: string, from: string, to: string])[] = [
  ["it reads nothing of the nil that its caller hands it", "() => number", "(x: null) => number"],
  ["it reads nothing of the nil that its caller hands it", "() => number", "(x: undefined) => number"],
  ["it reads nothing of the nil that its caller hands it", "() => number, and it throws a text", "(x: null) => number"],
  ["it reads nothing of the nil that its caller hands it", "() => number, and it throws a text", "(x: undefined) => number"],
]

describe("two types with one Lean type (T-P6-751)", () => {
  const all = Object.values(SAMPLES).flatMap((kind) => Object.entries(kind))
  const PROGRAM = indexProgram([moduleOf("input.ts", { types: DECLS, functions: [functionOf("input.ts", "probe", { result: NUM, body: [] })] })])
  const scope = probeScope(PROGRAM, leanNames(PROGRAM, DEFAULT_LEAN_ROOT), "v:input.ts#probe")
  const how = (from: TsirType, to: TsirType): string => {
    const step = conversion(from, to, { rule: "declared", path: "body[0].init" }, scope)
    return step instanceof TranslatorRefusal ? "refused" : step.k
  }
  const passes = (from: TsirType, to: TsirType): boolean => how(from, to) === "identity"

  it("each pair that passes for one another is on the list", () => {
    const pairs = all.flatMap(([a, x]) => all.filter(([b, y]) => a !== b && leanKey(x, scope) === leanKey(y, scope) && passes(x, y)).map(([b]) => `${a} as ${b}`))
    const listed = ALIKE.flatMap(([, ...names]) => names.flatMap((a) => names.filter((b) => a !== b).map((b) => `${a} as ${b}`))).concat(ONE_WAY.map(([, from, to]) => `${from} as ${to}`))
    expect(pairs.sort()).toEqual(listed.sort())
  })

  it("what they are told apart by holds inside a container too", () => {
    const inside: readonly ((type: TsirType) => TsirType)[] = [(type) => list(type), (type) => tuple(STR, type), (type) => ({ k: "option", some: type, none: "undef" }), (type) => fn([type]), (type) => ({ k: "map", key: STR, value: type })]
    const IN_A_PARAMETER = 3
    const either = [["Map<string, number>", "Record<string, number>"], ["Set<string>", "Set<number>"], ["Map<number, number>", "Map<boolean, number>"], ["Option<number>", "number | undefined"]] as const
    const named = new Map(all)
    const asked = (a: string, b: string, within: (type: TsirType) => TsirType): readonly [string, string] => {
      const [x, y] = [within(named.get(a)!), within(named.get(b)!)]
      expect(leanKey(x, scope), `${a}, ${b}`).toBe(leanKey(y, scope))
      return [how(x, y), how(y, x)]
    }
    for (const [a, b] of either) for (const [k, within] of inside.entries()) expect(asked(a, b, within), `${a}, ${b}, in ${k}`).toEqual(["refused", "refused"])
    // What reads nothing may be handed a nil, and what reads it may not be handed nothing. In a parameter it is the other way round.
    for (const [k, within] of inside.entries()) expect(asked("(x: undefined) => number", "() => number", within), `in ${k}`).toEqual(k === IN_A_PARAMETER ? ["term", "refused"] : ["refused", "identity"])
  })
})
