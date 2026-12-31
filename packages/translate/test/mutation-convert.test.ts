import { describe, expect, it } from "vitest"
import type { DeclFlows, FlowSite, TsirExpr, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { applyConversion, conversion, declaredIndexKeepsOption, keptIndexConversion, leanKey, siteOf, spreadReadAt } from "../src/convert.ts"
import { callsMade } from "../../front/test/support/calls-made.ts"
import type { Conversion, ConversionSite } from "../src/convert.ts"
import { DEFAULT_LEAN_ROOT, leanNames } from "../src/lean-names.ts"
import { ident } from "../src/leandoc.ts"
import { print } from "../src/print.ts"
import { indexProgram } from "../src/program.ts"
import { TranslatorRefusal } from "../src/refusal.ts"
import { sameCalls } from "../src/same-calls.ts"
import type { DeclarationScope } from "../src/scope.ts"
import { probeScope } from "./support/probe-scope.ts"
import { functionOf, moduleOf } from "./support/translate-one.ts"

/** In-process coverage of the conversion catalogue (`src/convert.ts`, D-02 Decision 6, T-FLOW-05) for the Stryker run of
 * the `convert` area (T-P2-73). `convert.test.ts` pins the record, option, array and plain-function rows; this file adds
 * the rows the module header and the doc comments state that no in-process test reached:
 * - REST functions (T-CHK-25): a rest value into a fixed-arity slot packs the extra arguments into the list; into a rest
 *   slot the slot's extra fixed parameters are joined to the front of the list; a fixed-arity value into a rest slot, a
 *   slot that would leave a fixed parameter unsupplied, or a rest value with more fixed parameters than the rest slot
 *   has no conversion;
 * - a rest function and a one-list-parameter function have one Lean type and are still two values (`sameCalls`), through
 *   every container: record fields, arrays, sets, maps, tuples, options, function parameters and results, unions;
 * - unions of primitive members (`typeofUnion`, T-P6-08): a member kind takes its constructor; another such union is
 *   rebuilt constructor by constructor; a kind the target lacks has no conversion; `x as string` and `x as Sub` project;
 * - the identity up to the Lean type (`leanKey`): aliases (chains, cycles, recursion through a container), enums, record
 *   shapes, a record with no Lean carrier;
 * - the variant tag a rebuilt variant record receives, the depth bound, the refusal's description of every type kind,
 *   the index read that keeps its `Option`, and the site index. */

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const BOOL: TsirType = { k: "bool" }
const VOID: TsirType = { k: "void" }
const ref = (decl: string): TsirType => ({ k: "ref", decl }) as TsirType
const lit = (value: string | number | boolean): TsirType => ({ k: "lit", value })
const array = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: false })
const option = (some: TsirType, none: "undef" | "null" = "undef"): TsirType => ({ k: "option", some, none })
const fn = (params: TsirType[], result: TsirType, rest = false): TsirType => ({ k: "fn", params, result, throws: null, ...(rest ? { rest: true } : {}) }) as TsirType
const set = (elem: TsirType): TsirType => ({ k: "set", elem }) as TsirType
const map = (key: TsirType, value: TsirType): TsirType => ({ k: "map", key, value }) as TsirType
const tuple = (...elems: TsirType[]): TsirType => ({ k: "tuple", elems, readonly: false }) as TsirType
const id = (name: string): string => `t:input.ts#${name}`
const R = (name: string): TsirType => ref(id(name))
const rec = (name: string, fields: ReadonlyArray<readonly [string, TsirType, boolean?]>): TsirTypeDecl =>
  ({ k: "record", id: id(name), name, fields: fields.map(([n, type, optional]) => ({ name: n, type, optional: optional === true })), exact: false }) as unknown as TsirTypeDecl
const alias = (name: string, target: TsirType): TsirTypeDecl => ({ k: "alias", id: id(name), name, target }) as unknown as TsirTypeDecl
const typeofUnion = (name: string, members: TsirType[]): TsirTypeDecl => ({ k: "typeofUnion", id: id(name), name, members }) as unknown as TsirTypeDecl
const union = (name: string, variants: ReadonlyArray<readonly [string, string]>): TsirTypeDecl =>
  ({ k: "union", id: id(name), name, tagField: "_tag", variants: variants.map(([tag, record]) => ({ tag, record: id(record) })) }) as unknown as TsirTypeDecl
/** A union told apart by the field `kind`. */
const kindUnion = (name: string, variants: ReadonlyArray<readonly [string, string]>): TsirTypeDecl => ({ ...union(name, variants), tagField: "kind" }) as unknown as TsirTypeDecl

const REST_FN = fn([array(NUM)], NUM, true)
const LIST_FN = fn([array(NUM)], NUM)

const TYPES: readonly TsirTypeDecl[] = [
  rec("Src", [["a", NUM]]),
  rec("Dst", [["a", NUM], ["note", STR, true]]),
  { k: "enum", id: id("Color"), name: "Color", members: ["red", "green"] } as unknown as TsirTypeDecl,
  { k: "enum", id: id("Size"), name: "Size", members: ["s", "m"] } as unknown as TsirTypeDecl,
  alias("ColorA", R("Color")),
  typeofUnion("SN", [STR, NUM]),
  typeofUnion("SNB", [STR, NUM, BOOL]),
  typeofUnion("NB", [NUM, BOOL]),
  typeofUnion("LitN", [lit("a"), NUM]),
  alias("SNAlias", R("SN")),
  // records and unions that hold a rest function, and their twins that hold a one-list-parameter function
  rec("HoldRest", [["f", REST_FN]]),
  rec("HoldList", [["f", LIST_FN]]),
  rec("RestArm", [["f", REST_FN]]),
  rec("ListArm", [["f", LIST_FN]]),
  union("URest", [["A", "RestArm"]]),
  union("UList", [["A", "ListArm"]]),
  union("UListRest", [["B", "RestArm"], ["A", "ListArm"]]),
  union("URestList", [["A", "RestArm"], ["B", "ListArm"]]),
  typeofUnion("SRest", [STR, R("RestArm")]),
  typeofUnion("SList", [STR, R("ListArm")]),
  typeofUnion("RestS", [R("RestArm"), STR]),
  // a union and its variant records (a variant record holds no tag field), and records that hold the tag
  rec("VarA", [["note", STR, true]]),
  rec("VarB", [["other", NUM, true]]),
  union("Tag", [["A", "VarA"], ["B", "VarB"]]),
  rec("RStrTag", [["_tag", STR], ["note", STR, true]]),
  rec("RLitB", [["_tag", lit("B")], ["note", STR, true]]),
  rec("RNumTag", [["_tag", NUM], ["note", STR, true]]),
  rec("RNoTag", [["note", STR, true]]),
  // aliases: a cycle, an alias into it, a recursion through a container, a chain to a primitive
  alias("A1", R("A2")),
  alias("A2", R("A1")),
  alias("ToCycle", R("A1")),
  alias("Rec", array(R("Rec"))),
  alias("NumA", NUM),
  alias("NumAA", R("NumA")),
  // a record with a field option of both null and undefined (no Lean carrier until T-P6-56, `TsLean.Nilable` since), and
  // aliases of it
  rec("Both", [["x", { k: "option", some: NUM, none: "both" } as TsirType]]),
  rec("BothTwin", [["x", { k: "option", some: NUM, none: "both" } as TsirType]]),
  alias("BothA", R("Both")),
  alias("BothAA", R("BothA")),
  alias("VoidA", VOID),
  alias("TupleA", tuple(NUM, STR)),
]

const PROBE = "v:input.ts#probe"

/** A scope the conversion reads: the program's types and the names of the probe declaration. */
function scope(types: readonly TsirTypeDecl[] = TYPES): DeclarationScope {
  const module = moduleOf("input.ts", { types, functions: [functionOf("input.ts", "probe", { result: NUM, body: [] })] })
  const program = indexProgram([module])
  return probeScope(program, leanNames(program, DEFAULT_LEAN_ROOT), PROBE)
}

const SITE: ConversionSite = { rule: "declared", path: "body[0].init" }
const CAST: ConversionSite = { rule: "self", path: "body[0].value.arg", assumed: "a:cast.1" }
const GETDM = ".getDM (TsLean.failModel TsLean.ModelError.unsupported)"
const NS = "TsLeanCorpus.Input"

/** The Lean text of the conversion applied to a value `v` (its bindings, then the term), or the refusal's detail. */
function show(from: TsirType, to: TsirType, site: ConversionSite = SITE, s: DeclarationScope = scope()): string {
  const c = conversion(from, to, site, s)
  if (c instanceof TranslatorRefusal) return `${c.code}: ${c.detail}`
  const e = applyConversion({ bindings: [], doc: ident("v") }, c, s)
  return [...e.bindings, print(e.doc)].join("\n")
}
const absentOf = (from: TsirType, to: TsirType, site: ConversionSite = SITE): readonly string[] | undefined => {
  const c = conversion(from, to, site, scope())
  return c instanceof TranslatorRefusal || c.k === "identity" ? undefined : c.absent
}
const refused = (from: string, to: string, site = "declared at body[0].init"): string => `TSL-E512: ${site}: ${from} → ${to} has no conversion`

describe("a REST function value at a slot of another calling convention (etaRestFunction, T-CHK-25)", () => {
  it("into a fixed-arity slot: the arguments past the value's fixed parameters are packed into its list", () => {
    expect(show(fn([NUM, array(NUM)], NUM, true), fn([NUM, NUM, NUM], NUM))).toBe("(fun p_1 p_2 p_3 => v p_1 [p_2, p_3])")
    // exactly as many slot parameters as fixed ones: the list is empty
    expect(show(fn([NUM, array(NUM)], NUM, true), fn([NUM], NUM))).toBe("(fun p_1 => v p_1 [])")
    // a slot with no parameter: the value is applied to the empty list under a unit binder
    expect(show(fn([array(NUM)], NUM, true), fn([], NUM))).toBe("(fun () => v [])")
  })

  it("into a fixed-arity slot, every fixed parameter and every packed argument converts contravariantly, the result covariantly", () => {
    const from = fn([R("Dst"), array(R("Dst"))], R("Src"), true)
    const to = fn([R("Src"), R("Src"), R("Src")], R("Dst"))
    const build = (x: string): string => `(let x := ${x}; ({ a := x.a, note := none } : ${NS}.Record_Dst))`
    expect(show(from, to)).toBe(`(fun p_1 p_2 p_3 => v ${build("p_1")} [${build("p_2")}, ${build("p_3")}] >>= fun r_4 => pure ${build("r_4")})`)
    expect(absentOf(from, to)).toEqual(["(result).note", "(param 1).note", "(param 2).note", "(param 3).note"])
  })

  it("into a fixed-arity slot with fewer parameters than the value's fixed ones: no conversion (a parameter would be undefined)", () => {
    expect(show(fn([NUM, NUM, array(NUM)], NUM, true), fn([NUM], NUM))).toBe(refused("(num, num, num[]) => num", "(num) => num"))
  })

  it("into a fixed-arity slot whose fixed parameter, packed argument or result has no conversion: no conversion", () => {
    expect(show(fn([NUM, array(NUM)], NUM, true), fn([STR, NUM], NUM))).toMatch(/^TSL-E512: /)
    expect(show(fn([NUM, array(NUM)], NUM, true), fn([NUM, STR], NUM))).toMatch(/^TSL-E512: /)
    expect(show(fn([NUM, array(NUM)], STR, true), fn([NUM, NUM], NUM))).toMatch(/^TSL-E512: /)
    // a one-list-parameter slot passes a LIST where the value packs elements: a list is not an element
    expect(show(REST_FN, LIST_FN)).toBe(refused("(num[]) => num", "(num[]) => num"))
  })

  it("into a rest slot: the slot's fixed parameters past the value's own are joined to the front of the list", () => {
    expect(show(fn([array(NUM)], NUM, true), fn([NUM, array(NUM)], NUM, true))).toBe("(fun p_1 p_2 => v (_root_.List.append [p_1] p_2))")
    expect(show(fn([NUM, array(NUM)], NUM, true), fn([NUM, NUM, NUM, array(NUM)], NUM, true))).toBe("(fun p_1 p_2 p_3 p_4 => v p_1 (_root_.List.append [p_2, p_3] p_4))")
    // the same fixed parameters, a list element that converts: the list is mapped and passed as it is
    expect(show(fn([NUM, array(R("Dst"))], NUM, true), fn([NUM, array(R("Src"))], NUM, true))).toBe(
      `(fun p_1 p_2 => v p_1 (_root_.List.map (fun x => (let x := x; ({ a := x.a, note := none } : ${NS}.Record_Dst))) p_2))`,
    )
  })

  it("into a rest slot, fixed, joined and listed parameters convert, with each absent path under its parameter", () => {
    const from = fn([R("Dst"), array(R("Dst"))], NUM, true)
    const to = fn([R("Src"), R("Src"), array(R("Src"))], NUM, true)
    const build = (x: string): string => `(let x := ${x}; ({ a := x.a, note := none } : ${NS}.Record_Dst))`
    expect(show(from, to)).toBe(`(fun p_1 p_2 p_3 => v ${build("p_1")} (_root_.List.append [${build("p_2")}] (_root_.List.map (fun x => ${build("x")}) p_3)))`)
    expect(absentOf(from, to)).toEqual(["(param 1).note", "(param 2).note", "(param 3).[].note"])
    // a converted result under a rest slot
    expect(show(fn([array(NUM)], R("Src"), true), fn([array(NUM)], R("Dst"), true))).toBe(`(fun p_1 => v p_1 >>= fun r_2 => pure ${build("r_2")})`)
  })

  it("into a rest slot whose fixed, joined or listed parameter, or result, has no conversion: no conversion", () => {
    expect(show(fn([NUM, array(NUM)], NUM, true), fn([STR, array(NUM)], NUM, true))).toMatch(/^TSL-E512: /)
    expect(show(fn([array(NUM)], NUM, true), fn([STR, array(NUM)], NUM, true))).toMatch(/^TSL-E512: /)
    expect(show(fn([array(NUM)], NUM, true), fn([array(STR)], NUM, true))).toMatch(/^TSL-E512: /)
    expect(show(fn([array(NUM)], NUM, true), fn([array(NUM)], STR, true))).toMatch(/^TSL-E512: /)
  })

  it("into a rest slot with fewer fixed parameters than the value's: no conversion (nothing feeds them from the list)", () => {
    expect(show(fn([NUM, array(NUM)], NUM, true), fn([array(NUM)], NUM, true))).toBe(refused("(num, num[]) => num", "(num[]) => num"))
  })

  it("a fixed-arity value into a rest slot, and a rest value whose last parameter is not a list: no conversion", () => {
    expect(show(fn([NUM], NUM), fn([array(NUM)], NUM, true))).toBe(refused("(num) => num", "(num[]) => num"))
    expect(show(LIST_FN, REST_FN)).toBe(refused("(num[]) => num", "(num[]) => num"))
    expect(show(fn([NUM], NUM, true), fn([NUM], NUM))).toBe(refused("(num) => num", "(num) => num"))
  })

  it("a rest value and a rest slot of the same types are one value; so is a rest function under an alias", () => {
    expect(conversion(REST_FN, fn([array(NUM)], NUM, true), SITE, scope())).toEqual({ k: "identity" })
    expect(conversion(R("HoldRest"), R("HoldRest"), SITE, scope())).toEqual({ k: "identity" })
  })
})

describe("a rest function and a one-list-parameter function are two values inside every container (sameCalls)", () => {
  const PAIRS: readonly (readonly [string, TsirType, TsirType])[] = [
    ["a record field", R("HoldRest"), R("HoldList")],
    ["an array element", array(REST_FN), array(LIST_FN)],
    ["a set element", set(REST_FN), set(LIST_FN)],
    ["a map key", map(REST_FN, NUM), map(LIST_FN, NUM)],
    ["a map value", map(NUM, REST_FN), map(NUM, LIST_FN)],
    ["a tuple element", tuple(NUM, REST_FN), tuple(NUM, LIST_FN)],
    ["an option payload", option(REST_FN), option(LIST_FN)],
    ["a function parameter", fn([REST_FN], NUM), fn([LIST_FN], NUM)],
    ["a function result", fn([], REST_FN), fn([], LIST_FN)],
    ["a union's variant record", R("URest"), R("UList")],
    ["two variants of a union, in another order", R("URestList"), R("UListRest")],
    ["the record member of a typeof union", R("SRest"), R("SList")],
  ]

  it.each(PAIRS)("%s: one Lean type, no conversion either way", (_where, rest, list) => {
    const s = scope()
    expect(leanKey(rest, s)).toBeDefined()
    expect(conversion(rest, list, SITE, s)).toBeInstanceOf(TranslatorRefusal)
    expect(conversion(list, rest, SITE, s)).toBeInstanceOf(TranslatorRefusal)
    expect([sameCalls(rest, list, s), sameCalls(list, rest, s), sameCalls(rest, rest, s)]).toEqual([false, false, true])
  })

  it("each function is compared at its place: its convention, its parameters and result in order, and the fields of a record by name", () => {
    const s = scope()
    const alike = (a: TsirType, b: TsirType): boolean => sameCalls(a, b, s)
    expect(alike(fn([LIST_FN, REST_FN], LIST_FN), fn([LIST_FN, REST_FN], LIST_FN))).toBe(true)
    expect(alike(fn([LIST_FN, REST_FN], LIST_FN), fn([REST_FN, LIST_FN], LIST_FN))).toBe(false)
    expect(alike(fn([LIST_FN, REST_FN], LIST_FN), fn([LIST_FN, LIST_FN], REST_FN))).toBe(false)
    expect(alike(map(REST_FN, LIST_FN), map(LIST_FN, REST_FN))).toBe(false)
    expect(alike(tuple(LIST_FN, REST_FN), tuple(REST_FN, LIST_FN))).toBe(false)
    // A container holds no call of its own; a map or a set is a place, as its Lean type does not say all of it (T-P6-740).
    expect(alike(option(array(REST_FN)), REST_FN)).toBe(true)
    expect(alike(set(REST_FN), REST_FN)).toBe(false)
    expect(alike(set(NUM), set(STR))).toBe(false)
    expect(alike(map(REST_FN, LIST_FN), map(REST_FN, LIST_FN))).toBe(true)
    expect(alike(map(STR, NUM), { ...map(STR, NUM), plain: true } as TsirType)).toBe(false)
    expect(alike(array(map(STR, NUM)), array({ ...map(STR, NUM), plain: true } as TsirType))).toBe(false)
    // A record and a union are each a place of their own.
    expect(alike(R("HoldRest"), R("RestArm"))).toBe(true)
    expect(alike(R("HoldRest"), REST_FN)).toBe(false)
    expect(alike(REST_FN, R("HoldRest"))).toBe(false)
    expect(alike(R("URest"), R("RestArm"))).toBe(false)
    expect(alike(R("SRest"), R("RestArm"))).toBe(false)
    expect(alike(R("UListRest"), R("UList"))).toBe(false)
    expect(alike(R("SRest"), R("RestS"))).toBe(true)
    expect(conversion(R("SRest"), R("RestS"), SITE, s)).toEqual({ k: "identity" })
    // Nothing is called in a number or an enum.
    expect(alike(NUM, R("Color"))).toBe(true)
    expect(alike(NUM, REST_FN)).toBe(false)
  })

  it("a record's fields are compared by name, so two declarations that list them in another order agree", () => {
    const types = [...TYPES, rec("Two", [["b", REST_FN], ["a", LIST_FN]]), rec("TwoSwapped", [["a", LIST_FN], ["b", REST_FN]]), rec("TwoCrossed", [["a", REST_FN], ["b", LIST_FN]]), rec("TwoNamed", [["a", LIST_FN], ["c", REST_FN]])]
    const s = scope(types)
    expect(["TwoSwapped", "TwoCrossed", "TwoNamed"].map((name) => sameCalls(R("Two"), R(name), s))).toEqual([true, false, false])
    expect(conversion(R("Two"), R("TwoSwapped"), SITE, s)).toEqual({ k: "identity" })
  })

  it("an alias is read through to its target; a recursive alias and an alias cycle say nothing more", () => {
    const types = [...TYPES, alias("RestA", REST_FN), alias("RestAA", R("RestA")), alias("RecRest", fn([R("RecRest")], NUM, true))]
    const s = scope(types)
    expect(sameCalls(R("RestAA"), REST_FN, s)).toBe(true)
    expect(sameCalls(R("A1"), NUM, s)).toBe(true)
    expect(sameCalls(ref("t:nowhere.ts#X"), NUM, s)).toBe(true)
    expect(sameCalls(R("RecRest"), REST_FN, s)).toBe(true)
    expect(sameCalls(R("Rec"), NUM, s)).toBe(true)
  })
})

describe("two declarations are compared once, however many paths lead to them (sameCalls, T-P6-335)", () => {
  it.each([["a chain", undefined], ["a ring", "R0"]] as const)("the functions that the types of %s hold are read in as many steps as it is long, and not on the stack", async (_, last) => {
    const alikeOf = (n: number, end: TsirType): boolean => {
      const chain = (p: string, f: TsirType): TsirTypeDecl[] => Array.from({ length: n }, (__, i) => rec(`${p}${i}`, i < n - 1 ? [["next", R(`${p}${i + 1}`)]] : [["f", f], ...(last === undefined ? [] : [["next", R(`${p}0`)] as const])]))
      return sameCalls(R("P0"), R("Q0"), scope([...chain("P", REST_FN), ...chain("Q", end)]))
    }
    alikeOf(60, REST_FN)
    expect((await callsMade(() => alikeOf(240, REST_FN))) / (await callsMade(() => alikeOf(60, REST_FN)))).toBeLessThan(5)
    expect([alikeOf(20_000, REST_FN), alikeOf(20_000, LIST_FN)]).toEqual([true, false])
  })

  it("a tuple and a function that repeat a part are read once, whatever the brackets around their last members are", () => {
    const deep = (n: number, end: TsirType, wrap: (inner: TsirType) => TsirType): TsirType => (n === 0 ? end : wrap(deep(n - 1, end, wrap)))
    const twice = (inner: TsirType): TsirType => tuple(inner, inner)
    const taking = (inner: TsirType): TsirType => fn([inner, inner], inner)
    const s = scope()
    for (const wrap of [twice, taking]) expect([REST_FN, LIST_FN].map((end) => sameCalls(deep(60, REST_FN, wrap), deep(60, end, wrap), s))).toEqual([true, false])
    expect(sameCalls(tuple(LIST_FN, tuple(REST_FN, LIST_FN)), tuple(LIST_FN, REST_FN, LIST_FN), s)).toBe(true)
    expect(sameCalls(tuple(tuple(LIST_FN, REST_FN), LIST_FN), tuple(LIST_FN, tuple(REST_FN, REST_FN)), s)).toBe(false)
  })

  /** `n` unions, each with a variant of two fields of the next one, the last with a field of the type `end`. */
  const chain = (n: number, end: TsirType, p = "U"): TsirTypeDecl[] => [
    ...Array.from({ length: n }, (_, i) => [rec(`${p}A${i}`, [["l", R(`${p}${i + 1}`)], ["r", R(`${p}${i + 1}`)]]), rec(`${p}B${i}`, [["n", NUM]]), union(`${p}${i}`, [["a", `${p}A${i}`], ["b", `${p}B${i}`]])]).flat(),
    rec(`${p}End`, [["f", end]]),
    union(`${p}${n}`, [["a", `${p}End`]]),
  ]
  /** The scope of `types`, and how often the declaration read most is read from now on. */
  const counting = (types: readonly TsirTypeDecl[]): { readonly s: DeclarationScope; readonly most: () => number } => {
    const s = scope(types)
    const reads = new Map<string, number>()
    const decls = s.program.facts.types
    const get = decls.get.bind(decls)
    Object.defineProperty(decls, "get", {
      value: (key: string) => {
        const n = (reads.get(key) ?? 0) + 1
        if (n > 1000) throw new Error(`${key} was read more than 1000 times`)
        reads.set(key, n)
        return get(key)
      },
    })
    return { s, most: () => Math.max(...reads.values()) }
  }

  it.each([["no function", NUM], ["a rest function", REST_FN]])("a chain that ends in %s: no declaration is read more often in a chain twice as deep, and 40 more questions read no further", (_, end) => {
    const most = [5, 14].map((n) => {
      const { s, most } = counting([...chain(n, end), ...chain(n, end, "V")])
      expect(sameCalls(R("U0"), R("V0"), s)).toBe(true)
      const once = most()
      for (let i = 0; i < 40; i++) sameCalls(array(R("U0")), array(R("V0")), s)
      expect(most()).toBeLessThanOrEqual(once + 40)
      return once
    })
    expect(most[1]).toBe(most[0])
  })

  it("the same of two chains that differ at their end", () => {
    const most = [5, 14].map((n) => {
      const { s, most } = counting([...chain(n, REST_FN), ...chain(n, LIST_FN, "V")])
      expect(sameCalls(R("U0"), R("V0"), s)).toBe(false)
      const once = most()
      for (let i = 0; i < 40; i++) expect(sameCalls(array(R("U0")), array(R("V0")), s)).toBe(false)
      expect(most()).toBeLessThanOrEqual(once + 40)
      return once
    })
    expect(most[1]).toBe(most[0])
  })

  it("what a pair of declarations says does not depend on which was asked for first", () => {
    const loops = (p: string, last: TsirType): TsirTypeDecl[] => [rec(`${p}Loop`, [["f", REST_FN], ["next", option(R(`${p}Pool`))], ["same", option(R(`${p}Pool`))]]), rec(`${p}Pool`, [["g", last], ["back", option(R(`${p}Loop`))]]), rec(`${p}Both`, [["l", R(`${p}Loop`)], ["p", R(`${p}Pool`)]])]
    const types = [...TYPES, ...loops("A", LIST_FN), ...loops("B", LIST_FN), ...loops("C", REST_FN)]
    const ask = (...names: readonly string[]): Record<string, readonly boolean[]> => {
      const s = scope(types)
      return Object.fromEntries(names.map((name) => [name, [sameCalls(R(`A${name}`), R(`B${name}`), s), sameCalls(R(`A${name}`), R(`C${name}`), s), sameCalls(R(`C${name}`), R(`A${name}`), s)]]))
    }
    const expected = { Loop: [true, false, false], Pool: [true, false, false], Both: [true, false, false] }
    expect(ask("Loop", "Pool", "Both")).toEqual(expected)
    expect(ask("Both", "Pool", "Loop")).toEqual(expected)
  })

  it("a pair that was only taken to agree is not known to agree, when the reading ends in a difference", () => {
    const loop = (p: string, end: TsirType): TsirTypeDecl[] => [rec(`${p}In`, [["back", option(R(`${p}Out`))]]), rec(`${p}Out`, [["a", R(`${p}In`)], ["z", end]])]
    const s = scope([...TYPES, ...loop("A", REST_FN), ...loop("B", LIST_FN)])
    expect(sameCalls(R("AOut"), R("BOut"), s)).toBe(false)
    expect(sameCalls(R("AIn"), R("BIn"), s)).toBe(false)
  })

  it("a recursive declaration that mentions one twice agrees with one that mentions two alike", () => {
    const node = (name: string, l: string, r: string): TsirTypeDecl => rec(name, [["l", option(R(l))], ["r", option(R(r))]])
    const leaf = (name: string, back: string): TsirTypeDecl => rec(name, [["back", R(back)], ["f", REST_FN]])
    const s = scope([...TYPES, node("N1", "P", "P"), leaf("P", "N1"), node("N2", "P1", "P2"), leaf("P1", "N2"), leaf("P2", "N2")])
    expect(sameCalls(R("N1"), R("N2"), s)).toBe(true)
  })

  it("a recursive record agrees with itself written out once more, and not with one that differs on its second round (T-P6-458)", () => {
    const step = (name: string, f: TsirType, next: string): TsirTypeDecl => rec(name, [["f", f], ["next", option(R(next))]])
    const s = scope([
      ...TYPES,
      step("One", REST_FN, "One"), step("Outer", REST_FN, "Inner"), step("Inner", REST_FN, "Outer"),
      // Rest, list, rest, list … and rest, list, list, list …: the first round is alike.
      step("Turn", REST_FN, "Turned"), step("Turned", LIST_FN, "Turn"), step("Stay", REST_FN, "Stays"), step("Stays", LIST_FN, "Stays"),
    ])
    expect(leanKey(R("One"), s)).toBe(leanKey(R("Outer"), s))
    expect(sameCalls(R("One"), R("Outer"), s)).toBe(true)
    expect(conversion(R("One"), R("Outer"), SITE, s)).toEqual({ k: "identity" })
    expect(leanKey(R("Turn"), s)).toBe(leanKey(R("Stay"), s))
    expect(sameCalls(R("Turn"), R("Stay"), s)).toBe(false)
    expect(conversion(R("Turn"), R("Stay"), SITE, s)).toBeInstanceOf(TranslatorRefusal)
  })

  it("an alias that is being read says nothing more, one read before is read again", () => {
    const s = scope([...TYPES, alias("Pair", tuple(REST_FN, R("Pair"))), alias("ViaPair", R("Pair")), alias("Rest2", REST_FN), rec("TwoA", [["a", R("Rest2")], ["b", R("Rest2")]]), rec("TwoB", [["a", REST_FN], ["b", REST_FN]])])
    expect(sameCalls(R("ViaPair"), REST_FN, s)).toBe(true)
    expect(sameCalls(R("TwoA"), R("TwoB"), s)).toBe(true)
  })
})

describe("a value into a union of primitive members (intoTypeofUnion, T-P6-08)", () => {
  const SN = `${NS}.Sum_SN`
  it("a value of a member's kind is that member's constructor: a string, a string literal, a string enum (through an alias)", () => {
    for (const from of [STR, lit("x"), R("Color"), R("ColorA")]) expect(show(from, R("SN"))).toBe(`(${SN}.string v)`)
    expect(show(NUM, R("SN"))).toBe(`(${SN}.number v)`)
    expect(show(lit(3), R("SNAlias"))).toBe(`(${SN}.number v)`)
    expect(show(BOOL, R("SNB"))).toBe(`(${NS}.Sum_SNB.boolean v)`)
  })

  it("a value of a kind the union does not hold has no conversion", () => {
    expect(show(BOOL, R("SN"))).toBe(refused("bool", "SN"))
    expect(show(R("Src"), R("SN"))).toBe(refused("Src", "SN"))
    expect(show(STR, R("NB"))).toBe(refused("str", "NB"))
  })

  it("a member that is a literal takes only a value its own conversion accepts", () => {
    // `"a" | number`: the string member is the literal `"a"`, whose carrier is a string; a number lands in `number`
    expect(show(NUM, R("LitN"))).toBe(`(${NS}.Sum_LitN.number v)`)
    expect(show(STR, R("LitN"))).toBe(`(${NS}.Sum_LitN.string v)`)
  })

  it("another such union is rebuilt constructor by constructor, each member into the target's member of its tag", () => {
    expect(show(R("SN"), R("SNB"))).toBe(`(match v with | ${SN}.string v_1 => (${NS}.Sum_SNB.string v_1) | ${SN}.number v_1 => (${NS}.Sum_SNB.number v_1))`)
    expect(show(R("NB"), R("SNB"))).toBe(`(match v with | ${NS}.Sum_NB.number v_1 => (${NS}.Sum_SNB.number v_1) | ${NS}.Sum_NB.boolean v_1 => (${NS}.Sum_SNB.boolean v_1))`)
    expect(absentOf(R("SN"), R("SNB"))).toEqual([])
  })

  it("a union with a kind the target lacks has no conversion; a union into itself (or its alias) is the identity", () => {
    expect(show(R("SNB"), R("SN"))).toBe(refused("SNB", "SN"))
    expect(show(R("SN"), R("NB"))).toBe(refused("SN", "NB"))
    expect(conversion(R("SN"), R("SNAlias"), SITE, scope())).toEqual({ k: "identity" })
  })

  it("`x as string` on such a union projects the member under the cast; over an option it unwraps first", () => {
    expect(show(R("SNB"), STR, CAST)).toBe(`let nonNull_1 ← (${NS}.Sum_SNB.tsAs_string v)${GETDM}\nnonNull_1`)
    expect(show(option(R("SNB")), STR, CAST)).toBe(`let nonNull_1 ← v${GETDM}\nlet nonNull_2 ← (${NS}.Sum_SNB.tsAs_string nonNull_1)${GETDM}\nnonNull_2`)
    expect(conversion(option(R("SNB")), STR, CAST, scope())).toMatchObject({ k: "unwrap", then: { k: "project", then: { k: "identity" } } })
    // without the cast nothing narrows
    expect(show(R("SNB"), STR)).toBe(refused("SNB", "str"))
  })

  it("`x as Sub` onto a union of fewer kinds projects with a wildcard for the kinds it drops", () => {
    expect(show(R("SNB"), R("SN"), CAST)).toBe(
      `let nonNull_1 ← ((fun (o : ${NS}.Sum_SNB) => match o with | ${NS}.Sum_SNB.string v => some (${SN}.string v) | ${NS}.Sum_SNB.number v => some (${SN}.number v) | _ => none) v)${GETDM}\nnonNull_1`,
    )
    // a kind the cast target holds and the source does not: no projection
    expect(show(R("SN"), R("NB"), CAST)).toBe(refused("SN", "NB", "self at body[0].value.arg"))
  })
})

describe("the identity up to the Lean type (leanKey)", () => {
  const IDENTITIES: readonly (readonly [string, TsirType, TsirType])[] = [
    ["an alias chain to a primitive", R("NumAA"), NUM],
    ["an enum through an alias and a string", R("ColorA"), STR],
    ["two enums (both JsString)", R("Color"), R("Size")],
    ["an alias recursive through a container and its unfolding", R("Rec"), array(R("Rec"))],
    ["a record with no Lean carrier and its alias", R("Both"), R("BothA")],
    ["two aliases of a record with no Lean carrier", R("BothA"), R("BothAA")],
    ["a tuple alias and its tuple", R("TupleA"), tuple(NUM, STR)],
    ["an alias into an alias cycle and the cycle", R("ToCycle"), R("A1")],
  ]
  it.each(IDENTITIES)("identity: %s", (_name, from, to) => {
    expect(conversion(from, to, SITE, scope())).toEqual({ k: "identity" })
  })

  const DIFFERENT: readonly (readonly [string, TsirType, TsirType])[] = [
    ["an alias chain to a number and a string", R("NumAA"), STR],
    ["an alias cycle and a number", R("A1"), NUM],
    ["an unknown id and another unknown id", ref("t:nowhere.ts#X"), ref("t:nowhere.ts#Y")],
    ["an unknown id and a number", ref("t:nowhere.ts#X"), NUM],
  ]
  it.each(DIFFERENT)("no conversion: %s", (_name, from, to) => {
    expect(conversion(from, to, SITE, scope())).toBeInstanceOf(TranslatorRefusal)
  })

  it("the Lean type it reads: an enum is JsString, a record or a union its canonical shape, an alias its target, a cycle its closing alias", () => {
    const s = scope()
    expect(leanKey(R("Color"), s)).toBe("TsLean.JsString")
    expect(leanKey(R("ColorA"), s)).toBe("TsLean.JsString")
    expect(leanKey(R("NumAA"), s)).toBe(leanKey(NUM, s))
    expect(leanKey(R("Src"), s)).toMatch(/^TsLeanCorpus\.Shapes\.Shape_/)
    expect(leanKey(R("Src"), scope([...TYPES, rec("SrcTwin", [["a", NUM]])]))).toBe(leanKey(R("SrcTwin"), scope([...TYPES, rec("SrcTwin", [["a", NUM]])])))
    expect(leanKey(R("Src"), s)).not.toBe(leanKey(R("Dst"), s))
    expect(leanKey(R("A1"), s)).toBe(`${NS}.Alias_A1`)
    expect(leanKey(R("ToCycle"), s)).toBe(`${NS}.Alias_A1`)
    expect(leanKey(R("Rec"), s)).toBe(`(List ${NS}.Alias_Rec)`)
    // A record whose field is `T | null | undefined` has its canonical shape (T-P6-56), through its aliases too.
    expect(leanKey(R("Both"), s)).toMatch(/^TsLeanCorpus\.Shapes\.Shape_x_/)
    expect(leanKey(R("BothA"), s)).toBe(leanKey(R("Both"), s))
    expect(leanKey(R("BothAA"), s)).toBe(leanKey(R("Both"), s))
    expect(leanKey(R("SN"), s)).toMatch(/^TsLeanCorpus\.Shapes\.Sum_string_number_[0-9a-f]{8}$/)
    expect(leanKey(R("SNAlias"), s)).toBe(leanKey(R("SN"), s))
    expect(leanKey(R("LitN"), s)).toBe(leanKey(R("SN"), s))
    expect(leanKey(R("Tag"), s)).toMatch(/^TsLeanCorpus\.Shapes\.Union_A_B_[0-9a-f]{8}$/)
    // Also one that reaches itself (T-P6-458).
    const loops = scope([...TYPES, rec("Tree", [["of", R("SOrTree")]]), typeofUnion("SOrTree", [STR, R("Tree")]), rec("More", [["next", R("Chain")]]), union("Chain", [["A", "More"], ["B", "VarB"]])])
    expect([leanKey(R("SOrTree"), loops), leanKey(R("Tree"), loops), leanKey(R("Chain"), loops)]).toEqual(["Sum_string_record", "Shape_of", "Union_A_B"].map((name) => expect.stringMatching(new RegExp(`^TsLeanCorpus\\.Shapes\\.${name}_[0-9a-f]{8}$`))))
  })
})

describe("the variant record of a union rebuilt as a record that holds the tag (rebuildRecord)", () => {
  it("a string tag slot takes the variant's own tag; a literal tag slot only the literal of that tag", () => {
    expect(show(R("VarA"), R("RStrTag"))).toBe(`(let x := v; ({ _tag := (TsLean.JsString.ofUtf16 "A"), note := x.note } : ${NS}.Record_RStrTag))`)
    expect(show(R("VarB"), R("RLitB"))).toBe(`(let x := v; ({ _tag := (TsLean.JsString.ofUtf16 "B"), note := none } : ${NS}.Record_RLitB))`)
    expect(absentOf(R("VarB"), R("RLitB"))).toEqual(["note"])
    expect(show(R("VarA"), R("RLitB"))).toBe(refused("VarA", "RLitB"))
  })

  it("a tag slot of another type, or a record that is no union's variant, has no tag to fill: the required slot refuses", () => {
    expect(show(R("VarA"), R("RNumTag"))).toBe(refused("VarA", "RNumTag"))
    expect(show(R("RNoTag"), R("RStrTag"))).toBe(refused("RNoTag", "RStrTag"))
  })

  it("a tag slot that may hold a nil takes the tag, and is never none: one that cannot hold it refuses the record (T-P6-337)", () => {
    const into = (type: TsirType, optional = false): string => show(R("VarB"), R("Slot"), SITE, scope([...TYPES, { k: "enum", id: id("AB"), name: "AB", members: ["A", "B"] } as unknown as TsirTypeDecl, alias("OnlyA", lit("A")), alias("OnlyB", lit("B")), rec("Slot", [["_tag", type, optional]])]))
    const made = (tag: string): string => `(let x := v; ({ _tag := ${tag} } : ${NS}.Record_Slot))`
    const own = `(TsLean.JsString.ofUtf16 "B")`
    for (const type of [STR, lit("B"), R("AB"), R("OnlyB")]) {
      expect(into(type), JSON.stringify(type)).toBe(made(own))
      expect(into(type, true), JSON.stringify(type)).toBe(made(`(some ${own})`))
      expect(into(option(type, "null")), JSON.stringify(type)).toBe(made(`(some ${own})`))
    }
    for (const type of [lit("A"), R("Color"), R("OnlyA"), NUM]) for (const slot of [type, option(type)]) expect(into(slot), JSON.stringify(slot)).toBe(refused("VarB", "Slot"))
  })

  it("an optional slot the source lacks is none, and a field that has no conversion refuses the record", () => {
    expect(show(R("Src"), R("Dst"))).toBe(`(let x := v; ({ a := x.a, note := none } : ${NS}.Record_Dst))`)
    const types = [...TYPES, rec("NumField", [["a", NUM]]), rec("StrField", [["a", STR]])]
    expect(show(R("NumField"), R("StrField"), SITE, scope(types))).toBe(refused("NumField", "StrField"))
  })
})

describe("the rest of the catalogue's branches (plan)", () => {
  it("a `void | undefined` through an alias of void is discarded at a void target, as any other value is", () => {
    expect(show(option(R("VoidA")), VOID)).toBe("(TsLean.JsVoid.of v)")
    expect(show(option(VOID), R("VoidA"))).toBe("(TsLean.JsVoid.of v)")
    expect(show(option(R("NumA")), VOID)).toBe("(TsLean.JsVoid.of v)")
  })

  it("`null` into an option is none; an option whose payload has no conversion has none either", () => {
    expect(show({ k: "null" } as TsirType, option(NUM, "null"))).toBe("none")
    expect(show(option(STR), option(NUM))).toBe(refused("str | undefined", "num | undefined"))
    expect(show(STR, option(NUM))).toBe(refused("str", "num | undefined"))
  })

  it("an array whose element has no conversion has none", () => {
    expect(show(array(STR), array(NUM))).toBe(refused("str[]", "num[]"))
  })

  it("between declarations: an unknown target or source, a union into a record, an enum into a union, a record into an enum", () => {
    expect(show(R("Src"), ref("t:nowhere.ts#X"))).toBe(refused("Src", "t:nowhere.ts#X"))
    expect(show(ref("t:nowhere.ts#X"), R("Src"))).toBe(refused("t:nowhere.ts#X", "Src"))
    expect(show(R("Tag"), R("Src"))).toBe(refused("Tag", "Src"))
    expect(show(R("Color"), R("Tag"))).toBe(refused("Color", "Tag"))
    expect(show(R("Src"), R("Color"))).toBe(refused("Src", "Color"))
  })

  it("a separately declared record whose variant record is not a record, or names no declaration, has no conversion", () => {
    const types = [...TYPES, union("Broken", [["A", "Color"], ["B", "Missing"]]), rec("RA", [["_tag", lit("A")]]), rec("RB", [["_tag", lit("B")]])]
    const s = scope(types)
    expect(conversion(R("RA"), R("Broken"), SITE, s)).toBeInstanceOf(TranslatorRefusal)
    expect(conversion(R("RB"), R("Broken"), SITE, s)).toBeInstanceOf(TranslatorRefusal)
  })

  it("a separately declared record whose rebuild into the variant fails has no conversion", () => {
    const types = [...TYPES, rec("BadA", [["_tag", lit("A")], ["note", NUM]])]
    expect(conversion(R("BadA"), R("Tag"), SITE, scope(types))).toBeInstanceOf(TranslatorRefusal)
  })

  it("nesting is bounded: a conversion 15 arrays deep is planned, 16 deep is refused", () => {
    const nest = (n: number, t: TsirType): TsirType => (n === 0 ? t : array(nest(n - 1, t)))
    const s = scope()
    expect(conversion(nest(15, R("Src")), nest(15, R("Dst")), SITE, s)).toMatchObject({ k: "term" })
    expect(conversion(nest(16, R("Src")), nest(16, R("Dst")), SITE, s)).toBeInstanceOf(TranslatorRefusal)
  })
})

describe("the refusal describes each type kind (describe)", () => {
  it.each([
    ["a tuple and an option of null", tuple(NUM, option(STR, "null")), "[num, str | null]"],
    ["a map and a set of a literal", map(STR, set(lit(1))), "Map<str, Set<1>>"],
    ["a function of a boolean to a literal", fn([BOOL], lit(true)), "(bool) => true"],
    ["a string literal", lit("q"), '"q"'],
    ["a library type", { k: "lib", model: "lib:es/Date", args: [] } as unknown as TsirType, "lib:es/Date"],
    ["an opaque type", { k: "opaque" } as TsirType, "an opaque type"],
    ["an unknown id", ref("t:nowhere.ts#X"), "t:nowhere.ts#X"],
    ["a declaration", R("Src"), "Src"],
    ["an array of an option", array(option(NUM)), "num | undefined[]"],
  ])("%s", (_name, type, text) => {
    expect(show(type, BOOL)).toBe(refused(text, "bool"))
  })
})

describe("the unwrap and the projection under an assumeCast (conversion)", () => {
  it("an optional union cast to a separately declared record of an arm: unwrap, project, rebuild", () => {
    const types = [...TYPES, rec("RWithTag", [["_tag", lit("A")], ["note", STR, true]])]
    const s = scope(types)
    const c = conversion(option(R("Tag")), R("RWithTag"), CAST, s)
    expect(c).toMatchObject({ k: "unwrap", absent: [], then: { k: "project", then: { k: "term", absent: [] } } })
    expect(show(option(R("Tag")), R("RWithTag"), CAST, s)).toBe(
      `let nonNull_1 ← v${GETDM}\nlet nonNull_2 ← (${NS}.Union_Tag.tsAs_A nonNull_1)${GETDM}\n(let x := nonNull_2; ({ _tag := (TsLean.JsString.ofUtf16 "A"), note := x.note } : ${NS}.Record_RWithTag))`,
    )
  })

  it("two records whose field is `T | null | undefined` are one Lean type: their canonical shape (T-P6-56)", () => {
    expect(leanKey(R("BothTwin"), scope())).toBe(leanKey(R("Both"), scope()))
    expect(conversion(R("Both"), R("BothTwin"), SITE, scope())).toEqual({ k: "identity" })
  })

  it("an option cast to an option, or to undefined, is not unwrapped", () => {
    expect(conversion(option(R("Tag")), option(R("VarA")), CAST, scope())).toBeInstanceOf(TranslatorRefusal)
    expect(conversion(option(NUM), { k: "undef" } as TsirType, CAST, scope())).toBeInstanceOf(TranslatorRefusal)
    expect(conversion(option(R("SNB")), option(STR), CAST, scope())).toBeInstanceOf(TranslatorRefusal)
  })

  it("an optional payload of no projection and no member: the unwrap refuses with the site's rule", () => {
    expect(show(option(R("Src")), R("Tag"), CAST)).toBe(refused("Src | undefined", "Tag", "self at body[0].value.arg"))
  })
})

describe("the index read that keeps its Option, and its conversion (declaredIndexKeepsOption, keptIndexConversion)", () => {
  const index = (arr: TsirType, type: TsirType): TsirExpr => ({ k: "index", arr: { k: "var", ref: "l:xs", type: arr }, index: { k: "lit", value: 0, type: NUM }, type }) as unknown as TsirExpr
  const DECLS = new Map(TYPES.map((d) => [d.id as string, d]))

  it("an array element keeps it; an optional or undefined element, a tuple member (direct or through an alias), anything else does not", () => {
    expect(declaredIndexKeepsOption(index(array(NUM), NUM), DECLS)).toBe(true)
    expect(declaredIndexKeepsOption(index(array(option(NUM)), option(NUM)), DECLS)).toBe(false)
    expect(declaredIndexKeepsOption(index(array({ k: "undef" } as TsirType), { k: "undef" } as TsirType), DECLS)).toBe(false)
    expect(declaredIndexKeepsOption(index(tuple(NUM, STR), NUM), DECLS)).toBe(false)
    expect(declaredIndexKeepsOption(index(R("TupleA"), NUM), DECLS)).toBe(false)
    expect(declaredIndexKeepsOption(index(R("TupleA"), NUM))).toBe(true)
    expect(declaredIndexKeepsOption({ k: "var", ref: "l:xs", type: NUM } as unknown as TsirExpr, DECLS)).toBe(false)
  })

  it("the kept Option converts its element under the option: identity, a map, or the refusal thrown", () => {
    const kept = { bindings: ["let a := 1"], doc: ident("xs_0") }
    const s = scope()
    expect(keptIndexConversion(kept, NUM, NUM, SITE, s)).toBe(kept)
    const mapped = keptIndexConversion(kept, R("Src"), R("Dst"), SITE, s)
    expect(mapped.bindings).toEqual(["let a := 1"])
    expect(print(mapped.doc)).toBe(`(_root_.Option.map (fun x => (let x := x; ({ a := x.a, note := none } : ${NS}.Record_Dst))) xs_0)`)
    expect(() => keptIndexConversion(kept, STR, NUM, SITE, s)).toThrow(TranslatorRefusal)
    expect(() => keptIndexConversion(kept, STR, NUM, SITE, s)).toThrow(/TSL-E512: declared at body\[0\]\.init: str \| undefined → num \| undefined has no conversion/)
  })
})

describe("applyConversion keeps the value's bindings before its own", () => {
  it("term, unwrap and project each extend the bindings in order", () => {
    const s = scope()
    const e = { bindings: ["let a ← f"], doc: ident("v") }
    const term = conversion(NUM, option(NUM), SITE, s) as Conversion
    expect(applyConversion(e, term, s)).toEqual({ bindings: ["let a ← f"], doc: expect.anything() })
    const unwrap = applyConversion(e, conversion(option(NUM), NUM, CAST, s) as Conversion, s)
    expect(unwrap.bindings).toEqual(["let a ← f", `let nonNull_1 ← v${GETDM}`])
    const project = applyConversion(e, conversion(R("Tag"), R("VarA"), CAST, s) as Conversion, s)
    expect(project.bindings).toEqual(["let a ← f", `let nonNull_2 ← (${NS}.Union_Tag.tsAs_A v)${GETDM}`])
    expect(print(project.doc)).toBe("nonNull_2")
  })
})

describe("siteOf indexes a declaration's sites once", () => {
  const value = { k: "lit", value: 0, type: NUM } as unknown as TsirExpr
  const other = { k: "lit", value: 1, type: NUM } as unknown as TsirExpr
  const span = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
  const site = (v: TsirExpr, to: TsirType, path: string): FlowSite => ({ value: v, to, rule: "self", path, span, checkOnly: false })

  it("the first converting site of a value wins; each value has its own; the index is per flows object", () => {
    const first = site(value, option(NUM), "first")
    const flows: DeclFlows = { sites: [first, site(value, NUM, "second"), site(other, NUM, "other")], opaque: [], targetOf: () => undefined }
    expect(siteOf(flows, value)).toBe(first)
    expect(siteOf(flows, value)).toBe(first)
    expect(siteOf(flows, other)?.path).toBe("other")
    const later: DeclFlows = { sites: [site(value, NUM, "later")], opaque: [], targetOf: () => undefined }
    expect(siteOf(later, value)?.path).toBe("later")
    expect(siteOf(flows, value)).toBe(first)
  })
})

describe("the depth bound holds through every step of the catalogue (MAX_DEPTH)", () => {
  /** `n` array levels around `t`. The record rebuild sits at depth `n`, its fields at `n + 1`: 15 levels plan, 16 do not. */
  const nest = (n: number, t: TsirType): TsirType => (n === 0 ? t : array(nest(n - 1, t)))
  const STEPS: readonly (readonly [string, TsirType, TsirType])[] = [
    ["option → option", option(nest(15, R("Src"))), option(nest(15, R("Dst")))],
    ["a value → an option", nest(15, R("Src")), option(nest(15, R("Dst")))],
    ["a function parameter", fn([nest(15, R("Dst"))], NUM), fn([nest(15, R("Src"))], NUM)],
    ["a function result", fn([], nest(15, R("Src"))), fn([], nest(15, R("Dst")))],
    ["a rest function's result", fn([array(NUM)], nest(15, R("Src")), true), fn([array(NUM)], nest(15, R("Dst")), true)],
    ["a rest function's packed argument", fn([array(nest(15, R("Dst")))], NUM, true), fn([nest(15, R("Src"))], NUM)],
  ]
  it.each(STEPS)("%s counts one level: one more than 15 array levels is refused", (_step, from, to) => {
    expect(conversion(from, to, SITE, scope())).toBeInstanceOf(TranslatorRefusal)
  })

  it("the same steps over 14 array levels convert", () => {
    const s = scope()
    expect(conversion(option(nest(14, R("Src"))), option(nest(14, R("Dst"))), SITE, s)).toMatchObject({ k: "term" })
    expect(conversion(fn([], nest(14, R("Src"))), fn([], nest(14, R("Dst"))), SITE, s)).toMatchObject({ k: "term" })
    expect(conversion(fn([array(nest(14, R("Dst")))], NUM, true), fn([nest(14, R("Src"))], NUM), SITE, s)).toMatchObject({ k: "term" })
  })

  it("a member constructor of a union of primitive members is one level: 15 arrays of strings convert, 16 do not", () => {
    const s = scope()
    expect(conversion(nest(15, STR), nest(15, R("SN")), SITE, s)).toMatchObject({ k: "term" })
    expect(conversion(nest(16, STR), nest(16, R("SN")), SITE, s)).toBeInstanceOf(TranslatorRefusal)
    expect(conversion(nest(15, R("SN")), nest(15, R("SNB")), SITE, s)).toMatchObject({ k: "term" })
    expect(conversion(nest(16, R("SN")), nest(16, R("SNB")), SITE, s)).toBeInstanceOf(TranslatorRefusal)
  })
})

describe("a function value inside a rest conversion lands at the Lean type of its place (calling)", () => {
  it("a rest function's result that is a shorter function is adapted to the slot's result arity", () => {
    expect(show(fn([array(NUM)], fn([NUM], NUM), true), fn([array(NUM)], fn([NUM, NUM], NUM), true))).toBe("(fun p_1 => v p_1 >>= fun r_2 => pure (fun (p_3 : TsLean.JsNum) (p_4 : TsLean.JsNum) => r_2 p_3))")
  })

  it("a function the slot passes to a rest value's fixed parameter is adapted to that parameter's arity", () => {
    expect(show(fn([fn([NUM, NUM], NUM), array(NUM)], NUM, true), fn([fn([NUM], NUM)], NUM))).toBe("(fun p_1 => v (fun (p_2 : TsLean.JsNum) (p_3 : TsLean.JsNum) => p_1 p_2) [])")
  })
})

describe("an inner identity is the identity, over a record whose field is `T | null | undefined`", () => {
  const BOTH_NULL = option(R("Both"), "null")
  it("option → option, array → array, and a rest function over them", () => {
    const s = scope()
    // Its Lean type was unknown until T-P6-56 (no carrier for the field); it is the option of the canonical shape since.
    expect(leanKey(BOTH_NULL, s)).toBe(`(Option ${leanKey(R("Both"), s)})`)
    expect(conversion(BOTH_NULL, option(R("Both")), SITE, s)).toEqual({ k: "identity" })
    expect(conversion(array(BOTH_NULL), array(option(R("Both"))), SITE, s)).toEqual({ k: "identity" })
    expect(conversion(fn([NUM, array(BOTH_NULL)], NUM, true), fn([NUM, array(option(R("Both")))], NUM, true), SITE, s)).toEqual({ k: "identity" })
  })

  it("a rest function over them with a fixed parameter that converts, or an extra fixed slot parameter, is not the identity", () => {
    const s = scope()
    expect(show(fn([NUM, R("Dst"), array(BOTH_NULL)], NUM, true), fn([NUM, R("Src"), array(option(R("Both")))], NUM, true), SITE, s)).toBe(
      `(fun p_1 p_2 p_3 => v p_1 (let x := p_2; ({ a := x.a, note := none } : ${NS}.Record_Dst)) p_3)`,
    )
    expect(show(fn([array(BOTH_NULL)], NUM, true), fn([option(R("Both")), array(option(R("Both")))], NUM, true), SITE, scope())).toBe("(fun p_1 p_2 => v (_root_.List.append [p_1] p_2))")
    expect(show(fn([array(BOTH_NULL)], R("Src"), true), fn([array(option(R("Both")))], R("Dst"), true), SITE, scope())).toBe(
      `(fun p_1 => v p_1 >>= fun r_2 => pure (let x := r_2; ({ a := x.a, note := none } : ${NS}.Record_Dst)))`,
    )
  })

  it("`readonly` is no part of a type's identity, over an option of both nils too", () => {
    const BOTH = { k: "option", some: NUM, none: "both" } as TsirType
    expect(conversion({ k: "tuple", elems: [BOTH], readonly: true } as TsirType, tuple(BOTH), SITE, scope())).toEqual({ k: "identity" })
  })

  it("out of an option of both nils (`TsLean.Nilable`) into an option of one nil there is no conversion, never the identity (T-P6-56 review F2)", () => {
    // A `TsLean.Nilable` value is no `Option`: its payload has the same Lean type, so without the refusal the plan would
    // fall into the option row and call the carrier change the identity (or an `Option.map` over a `Nilable`).
    const BOTH = { k: "option", some: NUM, none: "both" } as TsirType
    expect(show(BOTH, option(NUM))).toBe(refused("num | null | undefined", "num | undefined"))
    expect(show(BOTH, option(NUM, "null"))).toBe(refused("num | null | undefined", "num | null"))
    expect(show({ k: "option", some: R("Src"), none: "both" } as TsirType, option(R("Dst")))).toBe(
      refused("Src | null | undefined", "Dst | undefined"),
    )
    // Through a container: a record field of both nils into a record whose field is the option of one nil.
    const s = scope([...TYPES, rec("OneNil", [["x", option(NUM)]])])
    expect(show(R("Both"), R("OneNil"), SITE, s)).toBe(refused("Both", "OneNil"))
  })
})

describe("the tag a record has, for a union target (tagOfRecord)", () => {
  const types = [
    ...TYPES,
    // a record whose FIRST field is a string literal, but not the union's discriminant
    rec("FirstLit", [["kind", lit("A")]]),
    // records whose discriminant is a number literal, any text, or may be absent, each a variant of a union told apart by `kind`
    rec("NumTag", [["_tag", lit(1)]]),
    rec("TextTag", [["_tag", STR]]),
    rec("MayTag", [["_tag", lit("A"), true]]),
    rec("NoTag", [["note", STR, true]]),
    kindUnion("ByKind", [["A", "NoTag"], ["B", "NumTag"], ["C", "TextTag"], ["D", "MayTag"]]),
  ]
  it("only the discriminant field is read, and only a string literal there is a tag", () => {
    expect(show(R("FirstLit"), R("Tag"), SITE, scope(types))).toBe(refused("FirstLit", "Tag"))
    expect(show(R("RNoTag"), R("Tag"), SITE, scope(types))).toBe(refused("RNoTag", "Tag"))
  })

  it("a record whose discriminant is no literal, may be absent, or is not there has no tag, whatever tag it has in another field (T-P6-337)", () => {
    for (const name of ["NumTag", "TextTag", "MayTag", "NoTag"]) expect(show(R(name), R("Tag"), SITE, scope(types)), name).toBe(refused(name, "Tag"))
  })

  it("control: a variant of another union told apart by the same field has its tag", () => {
    const s = scope([...types, rec("VarA2", [["note", STR, true]]), union("Tag9", [["A", "VarA2"]])])
    expect(show(R("VarA2"), R("Tag"), SITE, s)).toMatch(/Union_Tag\.A /)
  })

  it("a variant record into a declaration that is neither a record nor a union has no conversion", () => {
    expect(show(R("VarA"), R("Color"))).toBe(refused("VarA", "Color"))
  })
})

describe("the projection at a cast reads the arm by the target's own variant first, then by the discriminant it holds", () => {
  const types = [
    ...TYPES,
    // X is the variant `A` of another union, and holds the discriminant `B` of Tag
    rec("X", [["_tag", lit("B")], ["other", NUM, true]]),
    union("Other2", [["A", "X"]]),
    // Z is the variant `C` of Tag3 (its own variant), and holds the discriminant `B`
    rec("Z", [["_tag", lit("B")]]),
    union("Tag3", [["C", "Z"], ["B", "VarB"]]),
  ]
  it("a record that is another union's variant is projected by the discriminant it holds", () => {
    const s = scope(types)
    expect(show(R("Tag"), R("X"), CAST, s)).toBe(`let nonNull_1 ← (${NS}.Union_Tag.tsAs_B v)${GETDM}\n(let x := nonNull_1; ({ _tag := (TsLean.JsString.ofUtf16 "B"), other := x.other } : ${NS}.Record_X))`)
  })

  it("a target whose discriminant may be absent is the arm of the one tag it admits: a value of the union has a tag (T-P6-337)", () => {
    const s = scope([...types, rec("MayB", [["_tag", lit("B"), true]]), rec("MayText", [["_tag", STR, true]])])
    expect(show(R("Tag"), R("MayB"), CAST, s)).toBe(`let nonNull_1 ← (${NS}.Union_Tag.tsAs_B v)${GETDM}\n(let x := nonNull_1; ({ _tag := (some (TsLean.JsString.ofUtf16 "B")) } : ${NS}.Record_MayB))`)
    expect(show(R("Tag"), R("MayText"), CAST, s)).toBe(refused("Tag", "MayText", "self at body[0].value.arg"))
  })

  it("the union's own arm record is projected by its own variant, whatever discriminant it holds", () => {
    const s = scope(types)
    expect(conversion(R("Tag3"), R("Z"), CAST, s)).toEqual({ k: "project", asFn: `${NS}.Union_Tag3.tsAs_C`, then: { k: "identity" }, absent: [] })
  })

  it("a cast from a value that is no union, or to a declaration that does not exist, is refused, never a crash", () => {
    expect(show(NUM, R("Src"), CAST)).toBe(refused("num", "Src", "self at body[0].value.arg"))
    expect(show(R("Tag"), ref("t:nowhere.ts#X"), CAST)).toBe(refused("Tag", "t:nowhere.ts#X", "self at body[0].value.arg"))
  })

  it("the member projection of `x as string` carries no absent path, as a plain projection and after the unwrap", () => {
    const s = scope()
    const asFn = `${NS}.Sum_SNB.tsAs_string`
    expect(conversion(R("SNB"), STR, CAST, s)).toEqual({ k: "project", asFn, then: { k: "identity" }, absent: [] })
    expect(conversion(option(R("SNB")), STR, CAST, s)).toEqual({ k: "unwrap", both: false, then: { k: "project", asFn, then: { k: "identity" }, absent: [] }, absent: [] })
  })
})

describe("a spread field whose rebuild fills several fields with none (spreadReadAt)", () => {
  it("is refused, naming every absent path, comma-separated", () => {
    const types = [...TYPES, rec("Wide", [["a", NUM], ["note", STR, true], ["extra", NUM, true]])]
    const field = (name: string, type: TsirType) => ({ name, type, optional: false })
    expect(() => spreadReadAt("s.inner", field("inner", R("Src")), field("inner", R("Wide")), scope(types))).toThrow(
      "slot at sources.spread.inner: the spread's field converts through a position nothing checks for an excess key (note, extra)",
    )
  })
})
