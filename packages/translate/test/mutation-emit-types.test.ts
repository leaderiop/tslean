import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { typeTable } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, leanNames } from "../src/lean-names.ts"
import type { LeanNames } from "../src/lean-names.ts"
import { libraryArgTypes } from "../src/library-args.ts"
import { indexProgram } from "../src/program.ts"
import { assertNever, refusalLine, refuse, TRANSLATOR_CODES, TranslatorRefusal } from "../src/refusal.ts"
import { isNilType, isUnitType, isOptionType, leanType, tupleOfType, tupleReadNarrows } from "../src/types.ts"
import type { TypeDecls } from "../src/types.ts"
import { asFnName, ctorName, tagFnName, UNION_SITE_LINE, unionHelperLines, unionInductiveLines, unionOf, constantsOf } from "../src/unions.ts"
import { moduleOf } from "./support/translate-one.ts"

/** In-process coverage of the type mapper (`src/types.ts`), the union emitter (`src/unions.ts`), the refusal helpers
 * (`src/refusal.ts`) and the library argument types (`src/library-args.ts`) for the Stryker run of the `emit` area
 * (T-P2-76). Each case states a rule of the module's doc comment:
 * - every TSIR type has one Lean type text (`types.ts` header table), a compound one parenthesised; a `ref` is named by
 *   its declaration's kind, from the module's declarations, then the program's, else a record; `refLean` overrides it;
 * - a tuple read at a literal in-range index of an `Option` member, read at its value type, narrows (`.getDM`);
 * - a union is one inductive with one constructor per variant, a `tsTag` and one `tsAs_<tag>` per variant;
 * - a refusal line is `-- <code>: <kind> <name>: <detail>`, one physical line;
 * - a library argument at a typed site has the catalogue's calling type, a callback cut to its own arity unless rest. */

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const BOOL: TsirType = { k: "bool" }
const P = "p.ts"
const tid = (name: string, path = P): string => `t:${path}#${name}`
const ref = (name: string, path = P): TsirType => ({ k: "ref", decl: tid(name, path) }) as TsirType
const record = (name: string, fields: readonly [string, TsirType][] = [["a", NUM]], path = P): TsirTypeDecl =>
  ({ k: "record", id: tid(name, path), name, fields: fields.map(([n, type]) => ({ name: n, type, optional: false })), exact: true }) as unknown as TsirTypeDecl
const alias = (name: string, target: TsirType): TsirTypeDecl => ({ k: "alias", id: tid(name), name, target }) as unknown as TsirTypeDecl
const enumOf = (name: string, path = P): TsirTypeDecl => ({ k: "enum", id: tid(name, path), name, members: ["x"] }) as unknown as TsirTypeDecl
type UnionDecl = Extract<TsirTypeDecl, { readonly k: "union" }>
const union = (name: string, tagField: string, variants: readonly [string, string][]): UnionDecl =>
  ({ k: "union", id: tid(name), name, tagField, variants: variants.map(([tag, rec]) => ({ tag, record: tid(rec) })) }) as unknown as UnionDecl
const option = (some: TsirType, none: "undef" | "null" | "both" = "undef"): TsirType => ({ k: "option", some, none }) as TsirType
const tuple = (...elems: TsirType[]): TsirType => ({ k: "tuple", elems, readonly: true }) as TsirType
const fn = (params: TsirType[], result: TsirType, rest?: true): TsirType => ({ k: "fn", params, result, throws: null, ...(rest ? { rest } : {}) }) as TsirType

const namesOf = (modules: readonly TsirModule[]): LeanNames => leanNames(indexProgram(modules), DEFAULT_LEAN_ROOT)
const TYPES = [record("R"), enumOf("E"), alias("A", NUM), union("U", "kind", [["a", "R"]])]
const NAMES = namesOf([moduleOf(P, { types: TYPES }), moduleOf("q.ts", { types: [enumOf("F", "q.ts")] })])
const DECLS: TypeDecls = new Map(TYPES.map((d) => [d.id as string, d]))

describe("leanType: one Lean text per TSIR type", () => {
  const lt = (type: TsirType, extra: Partial<Parameters<typeof leanType>[1]> = {}): string => leanType(type, { names: NAMES, decls: DECLS, ...extra })
  it.each([
    [NUM, "TsLean.JsNum"],
    [{ k: "bigint" }, "Int"],
    [STR, "TsLean.JsString"],
    [BOOL, "Bool"],
    [{ k: "undef" }, "Unit"],
    [{ k: "null" }, "Unit"],
    [{ k: "void" }, "TsLean.JsVoid"],
    [{ k: "lit", value: "s" }, "TsLean.JsString"],
    [{ k: "lit", value: 1 }, "TsLean.JsNum"],
    [{ k: "lit", value: true }, "Bool"],
    [{ k: "array", elem: STR, readonly: true }, "(List TsLean.JsString)"],
    [tuple(), "Unit"],
    [tuple(NUM), "(TsLean.JsNum)"],
    [tuple(NUM, STR, BOOL), "(TsLean.JsNum × TsLean.JsString × Bool)"],
    [option(NUM), "(Option TsLean.JsNum)"],
    [option(STR, "null"), "(Option TsLean.JsString)"],
    [{ k: "map", key: STR, value: NUM }, "(TsLean.JsMap TsLean.JsNum)"],
    [{ k: "set", elem: NUM }, "TsLean.JsSet"],
    [fn([], NUM), "(Unit → TsLean.JsResult TsLean.TslValue TsLean.JsNum)"],
    [fn([NUM, STR], BOOL), "(TsLean.JsNum → TsLean.JsString → TsLean.JsResult TsLean.TslValue Bool)"],
    [{ k: "opaque" }, "TsLean.TslValue"],
    [{ k: "lib", name: "Date" }, "TsLean.TslValue"],
  ] as [TsirType, string][])("%j → %s", (type, text) => {
    expect(lt(type)).toBe(text)
  })
  it("a function type is under the context's error type", () => {
    expect(lt(fn([NUM], NUM), { err: "ε" })).toBe("(TsLean.JsNum → TsLean.JsResult ε TsLean.JsNum)")
    expect(lt(fn([fn([], NUM)], NUM), { err: "ε" })).toBe("((Unit → TsLean.JsResult ε TsLean.JsNum) → TsLean.JsResult ε TsLean.JsNum)")
  })
  it("an option of null and undefined both is `TsLean.Nilable` (T-P6-56), never an `Option`", () => {
    expect(lt(option(NUM, "both"))).toBe("(TsLean.Nilable TsLean.JsNum)")
    expect(lt(option(option(NUM, "undef"), "both"))).toBe("(TsLean.Nilable (Option TsLean.JsNum))")
  })
  it("a reference is named by its declaration's kind: the module's declarations first, then the program's", () => {
    expect(lt(ref("R"))).toBe("TsLeanCorpus.P.Record_R")
    expect(lt(ref("E"))).toBe("TsLeanCorpus.P.Enum_E")
    expect(lt(ref("A"))).toBe("TsLeanCorpus.P.Alias_A")
    expect(lt(ref("U"))).toBe("TsLeanCorpus.P.Union_U")
    // The kind the context names wins over the names' own index.
    const asRecord: TypeDecls = new Map([[tid("E"), record("E")]])
    const asAlias: TypeDecls = new Map([[tid("E"), alias("E", NUM)]])
    expect(lt(ref("E"), { decls: asRecord })).toBe("TsLeanCorpus.P.Record_E")
    expect(lt(ref("E"), { decls: undefined, program: asAlias })).toBe("TsLeanCorpus.P.Alias_E")
    expect(lt(ref("E"), { decls: new Map(), program: asAlias })).toBe("TsLeanCorpus.P.Alias_E")
    expect(lt(ref("E"), { decls: asRecord, program: asAlias })).toBe("TsLeanCorpus.P.Record_E")
    // Neither names it: the names' index decides, and an id it does not hold is a record.
    expect(lt(ref("F", "q.ts"))).toBe("TsLeanCorpus.Q.Enum_F")
    expect(lt(ref("Z"))).toBe("TsLeanCorpus.P.Record_Z")
  })
  it("refLean overrides the spelling of every reference, nested ones included", () => {
    expect(lt({ k: "array", elem: ref("E"), readonly: true }, { refLean: (id) => `<${id}>` })).toBe("(List <t:p.ts#E>)")
  })
})

describe("type predicates", () => {
  it("an option is an Option; undefined and null are nil, a void is none and has one value all the same (T-P6-262)", () => {
    expect(isOptionType(option(NUM))).toBe(true)
    expect(isOptionType(NUM)).toBe(false)
    for (const k of ["undef", "null"]) expect([isNilType({ k } as TsirType), isUnitType({ k } as TsirType)]).toEqual([true, true])
    expect([isNilType({ k: "void" }), isUnitType({ k: "void" }), isUnitType({ k: "bool" })]).toEqual([false, true, false])
    for (const t of [NUM, option(NUM), { k: "lit", value: "undefined" } as TsirType]) expect(isNilType(t)).toBe(false)
  })
  it("tupleOfType looks through aliases, and an option of a tuple is not one", () => {
    const decls: TypeDecls = new Map([[tid("T"), alias("T", tuple(NUM, STR))]])
    expect(tupleOfType(ref("T"), decls)).toEqual(tuple(NUM, STR))
    expect(tupleOfType(tuple(NUM), decls)).toEqual(tuple(NUM))
    expect(tupleOfType(option(tuple(NUM)), decls)).toBeUndefined()
    expect(tupleOfType(NUM, decls)).toBeUndefined()
  })
})

describe("tupleReadNarrows: a narrowed literal-index read of an Option member", () => {
  const SPAN = { file: P, start: 0, end: 0, line: 1, column: 1 }
  const T: TsirType = tuple(option(NUM), NUM, option(option(STR, "null")))
  const decls: TypeDecls = new Map([[tid("T"), alias("T", T)], [tid("O"), alias("O", option(NUM))], [tid("N"), alias("N", NUM)]])
  const read = (index: unknown, type: TsirType, arr: TsirType = T): TsirExpr =>
    ({ k: "index", arr: { k: "var", ref: "l:t", type: arr, span: SPAN }, index: { k: "lit", value: index, type: NUM, span: SPAN }, type, span: SPAN }) as unknown as TsirExpr
  it("narrows an Option member read at its value type", () => {
    expect(tupleReadNarrows(read(0, NUM), decls)).toBe(true)
    expect(tupleReadNarrows(read(0, NUM, ref("T")), decls)).toBe(true)
    expect(tupleReadNarrows(read(-0, NUM), decls)).toBe(true)
    expect(tupleReadNarrows(read(2, option(STR, "null")), decls)).toBe(false)
  })
  it("reads the member through an alias, and the read type through one", () => {
    expect(tupleReadNarrows(read(0, NUM, tuple(ref("O"))), decls)).toBe(true)
    expect(tupleReadNarrows(read(0, ref("O"), tuple(ref("O"))), decls)).toBe(false)
    expect(tupleReadNarrows(read(0, ref("N")), decls)).toBe(true)
  })
  it("does not narrow a read at the member's own Option type, or at a nil type", () => {
    expect(tupleReadNarrows(read(0, option(NUM)), decls)).toBe(false)
    expect(tupleReadNarrows(read(0, { k: "undef" } as TsirType), decls)).toBe(false)
  })
  it("does not narrow a member that is no Option", () => {
    expect(tupleReadNarrows(read(1, NUM), decls)).toBe(false)
  })
  it("needs an integral literal index inside the tuple", () => {
    expect(tupleReadNarrows(read(3, NUM), decls)).toBe(false)
    expect(tupleReadNarrows(read(-1, NUM), decls)).toBe(false)
    expect(tupleReadNarrows(read(0.5, NUM), decls)).toBe(false)
    expect(tupleReadNarrows(read("0", NUM), decls)).toBe(false)
    const computed = { ...(read(0, NUM) as object), index: { k: "var", ref: "l:i", type: NUM, span: SPAN } } as unknown as TsirExpr
    expect(tupleReadNarrows(computed, decls)).toBe(false)
  })
  it("needs an index read of a tuple", () => {
    expect(tupleReadNarrows(read(0, NUM, { k: "array", elem: option(NUM), readonly: true } as TsirType), decls)).toBe(false)
    expect(tupleReadNarrows({ k: "var", ref: "l:t", type: NUM, span: SPAN } as unknown as TsirExpr, decls)).toBe(false)
  })
})

describe("unions as inductives", () => {
  const U = union("U", "kind", [["a", "RA"], ["b c", "RB"]])
  const ONE = union("One", "t", [["only", "RA"]])
  const decls: TypeDecls = new Map<string, TsirTypeDecl>([
    [tid("RA"), record("RA")],
    [tid("RB"), record("RB")],
    [tid("U"), U],
    [tid("One"), ONE],
    [tid("E"), enumOf("E")],
  ])
  const names = namesOf([moduleOf(P, { types: [...decls.values()] })])

  it("unionOf: a reference to a union declaration", () => {
    expect(unionOf(ref("U"), decls)).toBe(U)
    expect(unionOf(ref("E"), decls)).toBeUndefined()
    expect(unionOf(ref("Missing"), decls)).toBeUndefined()
    expect(unionOf(ref("U"), undefined)).toBeUndefined()
    expect(unionOf(NUM, decls)).toBeUndefined()
  })
  it("constantsOf: what each union with the record says of it", () => {
    expect([...constantsOf(ref("RB"), decls)]).toEqual([[U.tagField, "b c"]])
    expect([...constantsOf(ref("RA"), decls)]).toEqual([[U.tagField, "a"], [ONE.tagField, "only"]])
    expect(constantsOf(ref("E"), decls).size).toBe(0)
    expect(constantsOf(ref("RA"), undefined).size).toBe(0)
    expect(constantsOf(NUM, decls).size).toBe(0)
    const more = new Map(decls)
    more.set("V", { k: "union", id: "V" as never, name: "V", tagField: "code", variants: [{ tag: true, record: tid("RA") as never }] })
    expect([...constantsOf(ref("RA"), more)]).toEqual([[U.tagField, "a"], [ONE.tagField, "only"], ["code", true]])
    // A table that gains a declaration is read again.
    more.set("W", { k: "union", id: "W" as never, name: "W", tagField: "other", variants: [{ tag: "x", record: tid("RA") as never }] })
    expect([...constantsOf(ref("RA"), more)]).toEqual([[U.tagField, "a"], [ONE.tagField, "only"], ["code", true], ["other", "x"]])
  })
  it("the constructor, tag and narrowing names are references under the union", () => {
    expect(ctorName(names, U, "a")).toBe("TsLeanCorpus.P.Union_U.a")
    expect(ctorName(names, U, "b c")).toBe("TsLeanCorpus.P.Union_U.«b c»")
    expect(tagFnName(names, U)).toBe("TsLeanCorpus.P.Union_U.tsTag")
    expect(asFnName(names, U, "a")).toBe("TsLeanCorpus.P.Union_U.tsAs_a")
    expect(asFnName(names, U, "b c")).toBe("TsLeanCorpus.P.Union_U.«tsAs_b c»")
  })
  it("the inductive: a doc comment, then one constructor per variant", () => {
    expect(unionInductiveLines(names, U)).toEqual([
      "/-- `U`: tagged union (tag `kind`), one constructor per variant (T-P0-29). -/",
      "inductive Union_U where",
      "  | a (v : TsLeanCorpus.P.Record_RA)",
      "  | «b c» (v : TsLeanCorpus.P.Record_RB)",
    ])
    expect(unionInductiveLines(names, U, "  ")[UNION_SITE_LINE]).toBe("  inductive Union_U where")
    expect(unionInductiveLines(names, U, "  ").every((l) => l.startsWith("  "))).toBe(true)
  })
  it("the helpers: tsTag over every constructor, one tsAs_ per variant with a fallback arm only when there are others", () => {
    expect(unionHelperLines(names, U)).toEqual([
      "def Union_U.tsTag : TsLeanCorpus.P.Union_U → TsLean.JsString",
      '  | .a _ => (TsLean.JsString.ofUtf16 "a")',
      '  | .«b c» _ => (TsLean.JsString.ofUtf16 "b c")',
      "def Union_U.tsAs_a : TsLeanCorpus.P.Union_U → Option TsLeanCorpus.P.Record_RA",
      "  | .a v => some v",
      "  | _ => none",
      "def Union_U.«tsAs_b c» : TsLeanCorpus.P.Union_U → Option TsLeanCorpus.P.Record_RB",
      "  | .«b c» v => some v",
      "  | _ => none",
    ])
    expect(unionHelperLines(names, ONE)).toEqual([
      "def Union_One.tsTag : TsLeanCorpus.P.Union_One → TsLean.JsString",
      '  | .only _ => (TsLean.JsString.ofUtf16 "only")',
      "def Union_One.tsAs_only : TsLeanCorpus.P.Union_One → Option TsLeanCorpus.P.Record_RA",
      "  | .only v => some v",
    ])
  })
  it("the doc comment escapes the union and tag names", () => {
    const odd = union("U", "k-/", [["a", "RA"]])
    expect(unionInductiveLines(names, odd)[0]).toBe("/-- `U`: tagged union (tag `k- /`), one constructor per variant (T-P0-29). -/")
  })
})

describe("refusals", () => {
  it("a refusal carries its code and detail", () => {
    const r = new TranslatorRefusal("TSL-E504", "why")
    expect(r).toBeInstanceOf(Error)
    expect(r.message).toBe("TSL-E504: why")
    expect(r.name).toBe("TranslatorRefusal")
    expect(r.code).toBe("TSL-E504")
    expect(r.detail).toBe("why")
    expect(() => refuse("TSL-E500", "no")).toThrow(TranslatorRefusal)
    try {
      refuse("TSL-E502", "detail text")
    } catch (error) {
      expect(error).toMatchObject({ code: "TSL-E502", detail: "detail text", message: "TSL-E502: detail text" })
    }
  })
  it("assertNever is an internal error naming the kind", () => {
    expect(() => assertNever({ k: "weird" } as never, "statement")).toThrow('ts-lean internal error: no emission for statement "weird"')
    expect(() => assertNever({} as never, "type")).toThrow("ts-lean internal error: no emission for type undefined")
  })
  it("the refusal line is one physical line", () => {
    expect(refusalLine("TSL-E501", "function", "f", "a\nb")).toBe("-- TSL-E501: function f: a b")
    expect(refusalLine("TSL-E502", "constant", "c\nd", "x\ry")).toBe("-- TSL-E502: constant c\\nd: x\\ry")
  })
  it("every code is in the TSL-E5xx block, with a description", () => {
    for (const [code, text] of Object.entries(TRANSLATOR_CODES)) {
      expect(code).toMatch(/^TSL-E5\d\d$/)
      expect(text.length).toBeGreaterThan(20)
    }
    expect(Object.keys(TRANSLATOR_CODES)).toEqual(["TSL-E500", "TSL-E501", "TSL-E502", "TSL-E503", "TSL-E504", "TSL-E505", "TSL-E506", "TSL-E507", "TSL-E508", "TSL-E509", "TSL-E511", "TSL-E512", "TSL-E599"])
  })
})

describe("libraryArgTypes: the type an argument has after its flow site's conversion", () => {
  const SPAN = { file: P, start: 0, end: 0, line: 1, column: 1 }
  const table = typeTable(new Map())
  const v = (name: string, type: TsirType): TsirExpr => ({ k: "var", ref: `l:${name}`, type, span: SPAN }) as unknown as TsirExpr
  const call = (ext: string, receiver: TsirExpr | undefined, args: TsirExpr[], type: TsirType): Extract<TsirExpr, { readonly k: "extCall" }> =>
    ({ k: "extCall", ext, args, type, span: SPAN, ...(receiver === undefined ? {} : { receiver }) }) as unknown as Extract<TsirExpr, { readonly k: "extCall" }>
  const ARR = { k: "array", elem: STR, readonly: true } as TsirType

  it("a callback is called at the catalogue's parameter types, cut to its own arity", () => {
    const cb = v("f", fn([{ k: "opaque" } as TsirType], BOOL))
    expect(libraryArgTypes(call("x:es/ReadonlyArray#prototype.find", v("xs", ARR), [cb], option(STR)), table)).toEqual([fn([STR], BOOL)])
    const two = v("f", fn([STR, { k: "opaque" } as TsirType], BOOL))
    expect(libraryArgTypes(call("x:es/ReadonlyArray#prototype.find", v("xs", ARR), [two], option(STR)), table)).toEqual([fn([STR, NUM], BOOL)])
  })
  it("a rest callback keeps the calling type's full arity", () => {
    const cb = v("f", fn([{ k: "array", elem: STR, readonly: true } as TsirType], BOOL, true))
    expect(libraryArgTypes(call("x:es/ReadonlyArray#prototype.find", v("xs", ARR), [cb], option(STR)), table)).toEqual([fn([STR, NUM, ARR], BOOL)])
  })
  it("an argument at no typed site keeps its own type", () => {
    const own = fn([NUM], BOOL)
    expect(libraryArgTypes(call("x:es/ReadonlyArray#prototype.find", undefined, [v("f", own)], option(STR)), table)).toEqual([own])
    expect(libraryArgTypes(call("x:pkg/lib#f", undefined, [v("a", NUM), v("b", STR)], NUM), table)).toEqual([NUM, STR])
  })
  it("a value argument at a typed site lands at the site's type, even when it is no function", () => {
    const into = { k: "lit", value: "s" } as TsirType
    const MUT = { k: "array", elem: STR, readonly: false } as TsirType
    expect(libraryArgTypes(call("x:es/Array#prototype.push", v("xs", MUT), [v("x", into), v("y", into)], NUM), table)).toEqual([STR, STR])
    expect(libraryArgTypes(call("x:es/ReadonlyArray#prototype.includes", v("xs", ARR), [v("x", into)], BOOL), table)).toEqual([into])
  })
})

describe("libraryArgTypes: a value argument that is a function at a site that is none", () => {
  const SPAN = { file: P, start: 0, end: 0, line: 1, column: 1 }
  it("lands at the site's type", () => {
    const OPAQUE = { k: "opaque" } as TsirType
    const xs = { k: "var", ref: "l:xs", type: { k: "array", elem: OPAQUE, readonly: false }, span: SPAN }
    const f = { k: "var", ref: "l:f", type: fn([NUM], NUM), span: SPAN }
    const call = { k: "extCall", ext: "x:es/Array#prototype.push", receiver: xs, args: [f], type: NUM, span: SPAN } as unknown as Extract<TsirExpr, { readonly k: "extCall" }>
    expect(libraryArgTypes(call, typeTable(new Map()))).toEqual([OPAQUE])
  })
})
