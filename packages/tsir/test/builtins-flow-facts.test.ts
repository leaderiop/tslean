import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirType, TsirTypeDecl } from "../src/index.ts"
import { BUILTIN_FLOW_FACTS, builtinCallOf, catalogueRows } from "../src/builtins/index.ts"
import { typeTable, type TypeTable } from "../src/decls.ts"

/** T-FLOW-06 (D-02 Decision 4, D-10 §2): `BUILTIN_FLOW_FACTS.parameterTypes` maps a built-in call's catalogue row
 * (`callbacks`, `valueArgs`) to the types its arguments are called at. Rows per `FlowSource`, per value-argument
 * target, the opaque cases, and one exhaustive table over every catalogued instance member of the owners whose
 * receivers TSIR types (`Array`/`ReadonlyArray`, `Map`/`ReadonlyMap`, `Set`/`ReadonlySet`).
 *
 * Parity with the T-FLOW-04 interim provider (`interimLibraryFlowFacts`, deleted by this task) was checked before
 * the deletion, over every catalogued member and the array, homogeneous tuple, heterogeneous tuple, map and set
 * receivers, with four argument shapes and three result types (2364 synthetic calls): the typed positions and types
 * were byte-identical for every member except the ones in {@link TYPED_BEYOND_THE_INTERIM}. The table below is the
 * direct expectation that replaced the parity cases. */

const span = { file: "a.ts", line: 1, column: 1, start: 0, end: 1 } as never
const STR: TsirType = { k: "str" }
const NUM: TsirType = { k: "num" }
const BOOL: TsirType = { k: "bool" }
const REC: TsirType = { k: "ref", decl: "t:rec" as never }
const OTHER: TsirType = { k: "ref", decl: "t:other" as never }
const arr = (elem: TsirType, readonly = false): TsirType => ({ k: "array", elem, readonly })
const tuple = (...elems: TsirType[]): TsirType => ({ k: "tuple", elems, readonly: true }) as never
const mapOf = (key: TsirType, value: TsirType): TsirType => ({ k: "map", key, value, readonly: false }) as never
const setOf = (elem: TsirType): TsirType => ({ k: "set", elem, readonly: false }) as never
const fnT = (params: TsirType[], result: TsirType): TsirType => ({ k: "fn", params, result, throws: null })
const v = (id: string, type: TsirType): TsirExpr => ({ k: "var", ref: id as never, type, span })

type Call = Extract<TsirExpr, { k: "libCall" | "extCall" }>
const modelOf = (owner: string, member: string, placement: "instance" | "static" = "instance"): string => `lib:es/${owner}#${placement === "instance" ? "prototype." : ""}${member}`
const libCall = (owner: string, member: string, receiver: TsirExpr | null, args: readonly TsirExpr[], type: TsirType): Call =>
  ({ k: "libCall", model: modelOf(owner, member, receiver === null ? "static" : "instance"), form: null, receiver, args, type, span }) as unknown as Call
const typesOf = (call: Call): readonly (TsirType | undefined)[] | undefined => BUILTIN_FLOW_FACTS.parameterTypes(call)

const SELF = arr(REC, true)
const MAP = mapOf(STR, REC)
const SET = setOf(REC)
const CB = v("cb", fnT([REC], STR))

describe("callback calling types, one row per FlowSource", () => {
  it("element, index and receiver: Array#forEach passes (element, number, array)", () => {
    expect(typesOf(libCall("ReadonlyArray", "forEach", v("xs", SELF), [CB], { k: "void" }))?.[0]).toEqual(fnT([REC, NUM, SELF], STR))
  })

  it("key and value: Map#forEach passes (value, key, map); the element of a Map is its value", () => {
    expect(typesOf(libCall("Map", "forEach", v("m", MAP), [CB], { k: "void" }))?.[0]).toEqual(fnT([REC, STR, MAP], STR))
  })

  it("element and receiver of a Set: Set#forEach passes (element, element, set)", () => {
    expect(typesOf(libCall("Set", "forEach", v("s", SET), [CB], { k: "void" }))?.[0]).toEqual(fnT([REC, REC, SET], STR))
  })

  it("accumulator: a fold's callback takes the call's type, and returns it (even when the callback declares another result)", () => {
    const callback = v("cb", fnT([OTHER, REC], arr(NUM)))
    expect(typesOf(libCall("Array", "reduce", v("xs", SELF), [callback], OTHER))).toEqual([fnT([OTHER, REC, NUM, SELF], OTHER)])
  })

  it("result: Map#getOrInsertComputed's callback takes the key and returns the call's type", () => {
    expect(typesOf(libCall("Map", "getOrInsertComputed", v("m", MAP), [v("k", STR), v("cb", fnT([STR], REC))], REC))).toEqual([STR, fnT([STR], REC)])
  })

  it("resultElement: map's callback result is the call's element; a call that is no array keeps the callback's own result", () => {
    const callback = v("cb", fnT([REC], NUM))
    expect(typesOf(libCall("Array", "map", v("xs", SELF), [callback], arr(REC)))?.[0]).toEqual(fnT([REC, NUM, SELF], REC))
    expect(typesOf(libCall("Array", "map", v("xs", SELF), [callback], OTHER))?.[0]).toEqual(fnT([REC, NUM, SELF], NUM))
  })

  it("result null: the callback's own declared result stays (no result site)", () => {
    const callback = v("cb", fnT([REC], arr(NUM)))
    expect(typesOf(libCall("Array", "filter", v("xs", SELF), [callback], SELF))?.[0]).toEqual(fnT([REC, NUM, SELF], arr(NUM)))
    expect(typesOf(libCall("Array", "sort", v("xs", arr(REC)), [v("cmp", fnT([REC, REC], NUM))], arr(REC)))?.[0]).toEqual(fnT([REC, REC], NUM))
  })

  describe("spread: flatMap's callback result is `U | readonly U[]`, each arm landing in the result element (T-FLOW-21)", () => {
    const flat = (cbResult: TsirType, result: TsirType, types: TypeTable | undefined = DECLS): TsirType | undefined =>
      (BUILTIN_FLOW_FACTS.parameterTypes(libCall("Array", "flatMap", v("xs", SELF), [v("cb", fnT([REC], cbResult))], result), types)?.[0] as { readonly result: TsirType } | undefined)?.result
    const record = (id: string): TsirTypeDecl => ({ k: "record", id: id as never, name: id, fields: [], exact: false })
    const DECLS: TypeTable = typeTable([record("t:rec"), record("t:other")])
    const ALIAS: TypeTable = typeTable([record("t:rec"), record("t:other"), { k: "alias", id: "t:list" as never, name: "List", target: arr(REC, true) }, { k: "alias", id: "t:one" as never, name: "One", target: REC }, { k: "alias", id: "t:loop" as never, name: "Loop", target: { k: "ref", decl: "t:loop" as never } }])

    it("an array arm lands its elements in the result element, with the callback's own readonly-ness", () => {
      expect(flat(arr(REC), arr(OTHER))).toEqual(arr(OTHER))
      expect(flat(arr(REC, true), arr(OTHER))).toEqual(arr(OTHER, true))
      expect(flat(arr(REC), arr(REC))).toEqual(arr(REC))
    })

    it("a tuple arm lands each member in the result element", () => {
      expect(flat(tuple(REC, REC), arr(OTHER))).toEqual(tuple(OTHER, OTHER))
    })

    it("any other arm is one element of the result", () => {
      expect(flat(REC, arr(OTHER))).toEqual(OTHER)
      expect(flat(NUM, arr(NUM))).toEqual(NUM)
      expect(flat(STR, arr(STR))).toEqual(STR)
    })

    it("an option result is related arm by arm: an array in an option stays an option of the element array, a non-array is the element", () => {
      const some = (t: TsirType): TsirType => ({ k: "option", some: t, none: "undef" })
      expect(flat(some(arr(REC)), arr(some(OTHER)))).toEqual(some(arr(some(OTHER))))
      expect(flat(some(REC), arr(some(OTHER)))).toEqual(some(OTHER))
    })

    it("an alias is looked through when the program's declarations are given, and left alone when they are not", () => {
      expect(flat({ k: "ref", decl: "t:list" as never }, arr(OTHER), ALIAS)).toEqual(arr(OTHER, true))
      expect(flat({ k: "ref", decl: "t:one" as never }, arr(OTHER), ALIAS)).toEqual(OTHER)
      expect(flat({ k: "ref", decl: "t:list" as never }, arr(OTHER), undefined)).toEqual({ k: "ref", decl: "t:list" })
      expect(flat({ k: "ref", decl: "t:loop" as never }, arr(OTHER), ALIAS)).toEqual({ k: "ref", decl: "t:loop" })
      expect(flat(REC, arr(OTHER), ALIAS)).toEqual(OTHER)
    })

    it("a call that is no array keeps the callback's own declared result (no element to relate)", () => {
      expect(flat(arr(REC), OTHER)).toEqual(arr(REC))
    })

    it("the parameters are unchanged: (element, index, array)", () => {
      const calling = BUILTIN_FLOW_FACTS.parameterTypes(libCall("Array", "flatMap", v("xs", SELF), [v("cb", fnT([REC], arr(REC)))], arr(OTHER)))?.[0]
      expect(calling).toEqual(fnT([REC, NUM, SELF], arr(OTHER)))
    })
  })

  it("the calling type keeps the callback's thrown type", () => {
    const callback = v("cb", { k: "fn", params: [REC], result: STR, throws: OTHER })
    expect(typesOf(libCall("Array", "map", v("xs", SELF), [callback], arr(STR)))?.[0]).toEqual({ k: "fn", params: [REC, NUM, SELF], result: STR, throws: OTHER })
  })

  it("a callback argument that is not a function type has no calling type", () => {
    expect(typesOf(libCall("Array", "map", v("xs", SELF), [v("x", NUM)], arr(STR)))).toEqual([undefined])
  })
})

describe("value arguments, one row per target", () => {
  it("accumulator: a fold's seed is the call's type; no seed, no site", () => {
    const callback = v("cb", fnT([OTHER, REC], OTHER))
    expect(typesOf(libCall("Array", "reduceRight", v("xs", SELF), [callback, v("seed", REC)], OTHER))).toEqual([fnT([OTHER, REC, NUM, SELF], OTHER), OTHER])
    expect(typesOf(libCall("Array", "reduceRight", v("xs", SELF), [callback], OTHER))).toEqual([fnT([OTHER, REC, NUM, SELF], OTHER)])
  })

  it("resultElement with a spread: concat's array and tuple arguments are the result, any other the result's element", () => {
    const result = arr(REC)
    expect(typesOf(libCall("Array", "concat", v("xs", SELF), [v("ys", arr(REC)), v("z", REC), v("t", tuple(REC))], result))).toEqual([result, REC, result])
    expect(typesOf(libCall("Array", "concat", v("xs", SELF), [v("z", REC)], REC))).toEqual([undefined])
  })

  it("element (rest): every pushed or unshifted item is the receiver's element; fill's value too", () => {
    const items = [v("a", OTHER), v("b", OTHER)]
    expect(typesOf(libCall("Array", "push", v("xs", arr(REC)), items, NUM))).toEqual([REC, REC])
    expect(typesOf(libCall("Array", "unshift", v("xs", arr(REC)), items, NUM))).toEqual([REC, REC])
    expect(typesOf(libCall("Array", "fill", v("xs", arr(REC)), [v("a", OTHER), v("from", NUM)], arr(REC)))).toEqual([REC, undefined])
  })

  it("element (rest from argument 2): splice's items, not its start and delete count", () => {
    expect(typesOf(libCall("Array", "splice", v("xs", arr(REC)), [v("s", NUM), v("d", NUM), v("a", OTHER), v("b", OTHER)], arr(REC)))).toEqual([undefined, undefined, REC, REC])
  })

  it("resultElement without a spread: toSpliced's items and with's value are the result's element", () => {
    expect(typesOf(libCall("Array", "toSpliced", v("xs", SELF), [v("s", NUM), v("d", NUM), v("a", OTHER)], arr(REC)))).toEqual([undefined, undefined, REC])
    expect(typesOf(libCall("Array", "with", v("xs", SELF), [v("i", NUM), v("a", OTHER)], arr(REC)))).toEqual([undefined, REC])
    // A result that is no array has no element to name.
    expect(typesOf(libCall("Array", "with", v("xs", SELF), [v("i", NUM), v("a", OTHER)], NUM))).toEqual([undefined, undefined])
  })

  it("key and value: Map#set and getOrInsert store (key, value); Set#add stores an element", () => {
    expect(typesOf(libCall("Map", "set", v("m", MAP), [v("k", OTHER), v("x", OTHER)], MAP))).toEqual([STR, REC])
    expect(typesOf(libCall("Map", "getOrInsert", v("m", MAP), [v("k", OTHER), v("x", OTHER)], REC))).toEqual([STR, REC])
    expect(typesOf(libCall("Set", "add", v("s", SET), [v("x", OTHER)], SET))).toEqual([REC])
  })
})

describe("receivers", () => {
  it("a homogeneous tuple's element is the common type; a heterogeneous tuple has none, so its callback stays opaque", () => {
    const callback = v("cb", fnT([REC], STR))
    const homogeneous = tuple(REC, REC)
    expect(typesOf(libCall("ReadonlyArray", "map", v("t", homogeneous), [callback], arr(STR)))?.[0]).toEqual(fnT([REC, NUM, homogeneous], STR))
    expect(typesOf(libCall("ReadonlyArray", "map", v("t", tuple(REC, STR)), [callback], arr(STR)))).toEqual([undefined])
  })

  it("the owner decides: an Array row on a Map receiver, and a Map row on an array receiver, type nothing", () => {
    const callback = v("cb", fnT([REC], STR))
    expect(typesOf(libCall("Array", "map", v("m", MAP), [callback], arr(STR)))).toEqual([undefined])
    expect(typesOf(libCall("Map", "forEach", v("xs", SELF), [callback], { k: "void" }))).toEqual([undefined])
  })

  it("a receiver TSIR does not type (a typed array, an iterator, a string) leaves every argument opaque", () => {
    const callback = v("cb", fnT([NUM], NUM))
    expect(typesOf(libCall("Uint8Array", "map", v("ta", { k: "lib", model: "lib:es/Uint8Array", args: [] } as never), [callback], NUM))).toEqual([undefined])
    expect(typesOf(libCall("Array", "map", v("s", STR), [callback], NUM))).toEqual([undefined])
  })
})

describe("opaque callees", () => {
  it("a static member that iterates its first argument hands its callback each element and the index (T-P6-293)", () => {
    const from = (xs: TsirType, member = "from", owner = "Array") => typesOf(libCall(owner, member, null, [v("xs", xs), v("cb", fnT([REC], OTHER))], arr(STR)))
    const at = (element: TsirType, result: TsirType = STR) => [undefined, fnT([element, NUM], result)]
    expect(from(SELF)).toEqual(at(REC))
    expect(from(SET)).toEqual(at(REC))
    expect(from(MAP)).toEqual(at({ k: "tuple", elems: [STR, REC], readonly: false } as never))
    expect(from(STR)).toEqual(at(STR))
    expect(from({ k: "lit", value: "ab" } as never)).toEqual(at(STR))
    expect(from(tuple(REC, REC))).toEqual(at(REC))
    // The answer of `groupBy` lands in no element.
    expect(from(SELF, "groupBy", "Map")).toEqual(at(REC, OTHER))
    expect(from(SELF, "groupBy", "Object")).toEqual(at(REC, OTHER))
    // Through an alias, with the program's declarations.
    const table = typeTable([{ k: "alias", id: "t:other", name: "Other", target: SELF, span }, { k: "alias", id: "t:f", name: "F", target: fnT([REC], STR), span }] as unknown as TsirTypeDecl[])
    for (const f of [fnT([REC], STR), { k: "ref", decl: "t:f" } as never]) expect(BUILTIN_FLOW_FACTS.parameterTypes(libCall("Array", "from", null, [v("xs", OTHER), v("cb", f)], arr(STR)), table)).toEqual(at(REC))
    // No one element type, or not iterable.
    for (const xs of [tuple(REC, STR), { ...(MAP as object), plain: true } as never, { k: "lit", value: 1 } as never, NUM, REC]) expect(from(xs)).toBeUndefined()
    // No callback.
    expect(typesOf(libCall("Array", "from", null, [v("xs", SELF)], arr(REC)))).toBeUndefined()
  })

  const LENGTH = { k: "record", id: "t:length", name: "L", fields: [{ name: "length", type: NUM, optional: false }], exact: true, span }
  const table = typeTable([LENGTH, { ...LENGTH, id: "t:indexed", fields: [...LENGTH.fields, { name: "0", type: STR, optional: false }] }, { k: "enum", id: "t:enum", name: "E", members: ["a", "b"], span }] as unknown as TsirTypeDecl[])
  const [UNDEF, KEY] = [{ k: "undef" }, { k: "ref", decl: "t:enum" }] as unknown as TsirType[]
  const REGEXP = { k: "lib", model: "lib:es/RegExp", args: [] } as unknown as TsirType
  /** The calling type of the function `f`, the second argument of an external. */
  const calling = (owner: string, member: string, receiver: TsirType | null, first: TsirType, f: TsirType, type: TsirType = STR) => {
    const call = { ...libCall(owner, member, receiver === null ? null : v("r", receiver), [v("x", first), v("f", f)], type), k: "extCall", ext: `x:${modelOf(owner, member, receiver === null ? "static" : "instance").slice(4)}` } as unknown as Call
    return BUILTIN_FLOW_FACTS.parameterTypes(call, table)?.[1]
  }
  const rest = (...params: TsirType[]) => ({ ...fnT(params, STR), rest: true }) as TsirType

  it("the operands of an external decide what its callback gets (T-P6-293)", () => {
    const one = fnT([OTHER], STR)
    // An index an object does not have gives `undefined`; the values it has are given at the type the callback takes.
    expect(calling("Array", "from", null, { k: "ref", decl: "t:length" } as never, one, arr(STR))).toEqual(fnT([UNDEF!, NUM], STR))
    expect(calling("Array", "from", null, { k: "ref", decl: "t:indexed" } as never, one, arr(STR))).toEqual(fnT([OTHER, NUM], STR))
    expect(calling("Array", "from", null, tuple(REC, STR), one, arr(STR))).toEqual(fnT([OTHER, NUM], STR))
    expect(calling("Array", "from", null, tuple(REC, STR), fnT([], STR), arr(STR))).toEqual(fnT([UNDEF!, NUM], STR))
    // A search text gives the match, its position and the text; any other search the match alone.
    for (const member of ["replace", "replaceAll"]) {
      for (const text of [STR, KEY!, { k: "lit", value: "a" } as TsirType]) expect(calling("String", member, STR, text, one)).toEqual(fnT([STR, NUM, STR], STR))
      expect(calling("String", member, STR, REGEXP, one)).toEqual(fnT([STR], STR))
      expect(calling("String", member, STR, REGEXP, fnT([STR, NUM], STR))).toBeUndefined()
      expect(calling("String", member, STR, REGEXP, rest(arr(STR)))).toBeUndefined()
    }
    // A replacer gets the value itself when both it and the answer are scalars.
    const maybe = { k: "option", some: NUM, none: "null" } as TsirType
    for (const value of [NUM, STR, BOOL, KEY!, maybe]) expect(calling("JSON", "stringify", null, value, fnT([STR, OTHER], NUM))).toEqual(fnT([STR, value], NUM))
    expect(calling("JSON", "stringify", null, arr(NUM), fnT([STR], NUM))).toEqual(fnT([STR], NUM))
    expect(calling("JSON", "stringify", null, arr(NUM), fnT([STR, OTHER], NUM))).toBeUndefined()
    expect(calling("JSON", "stringify", null, NUM, fnT([STR, OTHER], arr(NUM)))).toBeUndefined()
    // A list of allowed keys is no function, and a member with no callback is given none.
    expect(calling("JSON", "stringify", null, NUM, arr(STR))).toBeUndefined()
    expect(calling("String", "split", STR, STR, one)).toBeUndefined()
  })

  it("a parameter past what the member passes gets `undefined`, a rest parameter all that is passed, and an absent function is no other", () => {
    expect(calling("String", "replace", STR, STR, fnT([STR, NUM, STR, OTHER], STR))).toEqual(fnT([STR, NUM, STR, UNDEF!], STR))
    expect(calling("String", "replace", STR, STR, rest(STR, arr(OTHER)))).toEqual(fnT([STR, NUM, STR], STR))
    expect(calling("String", "replace", STR, STR, rest(STR, STR, STR, STR, arr(OTHER)))).toEqual(fnT([STR, NUM, STR, UNDEF!], STR))
    expect(calling("JSON", "stringify", null, NUM, { k: "option", some: fnT([STR], NUM), none: "undef" } as TsirType)).toEqual({ k: "option", some: fnT([STR, NUM], NUM), none: "undef" })
    const external = { ...libCall("Array", "map", v("xs", SELF), [v("f", fnT([REC, NUM, SELF, OTHER], STR))], arr(STR)), k: "extCall", ext: "x:es/Array#prototype.map" } as unknown as Call
    expect(BUILTIN_FLOW_FACTS.parameterTypes(external)).toEqual([fnT([REC, NUM, SELF, UNDEF!], STR)])
  })

  it("a static (receiver-less) call that calls nothing has no facts here", () => {
    expect(typesOf(libCall("Array", "of", null, [v("x", REC)], arr(REC)))).toBeUndefined()
  })

  it("what `new Map` takes its entries from lands at the constructed map, or at a list of its entries (T-P6-396)", () => {
    const pairs = (key: TsirType, value: TsirType): TsirType => ({ k: "tuple", elems: [key, value], readonly: true })
    const built = (from: TsirType | undefined, type: TsirType, owner = "Map"): Call => libCall(owner, "constructor", null, [from === undefined ? ({ k: "null", type: { k: "null" }, span } as unknown as TsirExpr) : v("from", from)], type)
    const result: TsirType = { k: "map", key: STR, value: REC }
    expect(typesOf(built({ k: "map", key: STR, value: OTHER }, result))).toEqual([result])
    expect(typesOf(built(arr(pairs(STR, OTHER)), result))).toEqual([{ k: "array", elem: pairs(STR, REC), readonly: true }])
    // `Map.groupBy` builds a map too, and its list is no list of entries
    expect(typesOf(libCall("Map", "groupBy", null, [v("xs", SELF), v("cb", fnT([REC], STR))], { k: "map", key: STR, value: SELF }))).toEqual([undefined, fnT([REC, NUM], STR)])
    // any other argument, another constructor, another result and an external call have none
    expect(typesOf(built({ k: "set", elem: pairs(STR, OTHER) }, result))).toBeUndefined()
    expect(typesOf(built(arr(OTHER), { k: "set", elem: REC }, "Set"))).toBeUndefined()
    expect(typesOf(built(arr(pairs(STR, OTHER)), REC))).toBeUndefined()
    expect(typesOf({ ...built(arr(pairs(STR, OTHER)), result), k: "extCall", ext: "x:es/Map#constructor" } as unknown as Call)).toBeUndefined()
  })

  it("an id that is not an ES built-in (a package or Effect adapter id) is opaque", () => {
    const call = { k: "libCall", model: "lib:ts/Foo#bar", form: null, receiver: v("xs", SELF), args: [CB], type: arr(STR), span } as unknown as Call
    expect(builtinCallOf(call)).toBeUndefined()
    expect(typesOf(call)).toBeUndefined()
    const effect = { k: "extCall", ext: "x:effect/Array#map", receiver: v("xs", SELF), args: [CB], type: arr(STR), span } as unknown as Call
    expect(typesOf(effect)).toBeUndefined()
  })

  it("an ES external id (x:es/…) reads the same row as a libCall", () => {
    const call = { k: "extCall", ext: "x:es/ReadonlyArray#prototype.map", receiver: v("xs", SELF), args: [CB], type: arr(STR), span } as unknown as Call
    expect(typesOf(call)?.[0]).toEqual(fnT([REC, NUM, SELF], STR))
  })

  it("a member the catalogue gives no flow fact leaves its arguments opaque", () => {
    expect(typesOf(libCall("Array", "includes", v("xs", SELF), [v("x", REC)], BOOL))).toEqual([undefined])
    expect(typesOf(libCall("Array", "slice", v("xs", SELF), [v("a", NUM), v("b", NUM)], SELF))).toEqual([undefined, undefined])
  })
})

/** Members whose arguments the T-FLOW-04 interim provider left untyped and the catalogue types (the `valueArgs`
 * T-BLT-01 carries). Each stores or inserts its argument as an element, key or value of the receiver or of the result:
 * `Array.prototype.fill`, `push`, `unshift`, `splice` (items from argument 2), `toSpliced` (items from argument 2) and `with`
 * (argument 1) (ECMA-262 §23.1.3, Properties of the Array Prototype Object, one clause per member); `Map.prototype.set` and
 * TC39 proposal-upsert `getOrInsert` / `getOrInsertComputed` (ECMA-262 §24.1.3, Properties of the Map Prototype Object);
 * `Set.prototype.add` (§24.2.4, Properties of the Set Prototype Object). Intended: a stored item is a flow into the
 * element slot, so exactness refuses a non-exact widening there and the translator converts a narrowing. */
const TYPED_BEYOND_THE_INTERIM = new Set(["Array#fill", "Array#push", "Array#splice", "Array#toSpliced", "Array#unshift", "Array#with", "Map#set", "Map#getOrInsert", "Map#getOrInsertComputed", "Set#add"])

/** Every catalogued instance member of a typed receiver, the argument positions it types (arrays, a map and a set
 * receiver; four function-typed arguments; an array result). Positions at a callback or a value argument only. */
const EXPECTED_TYPED_POSITIONS: Readonly<Record<string, readonly number[]>> = {
  "Array#map": [0],
  "Array#filter": [0],
  "Array#find": [0],
  "Array#some": [0],
  "Array#every": [0],
  "Array#reduce": [0, 1],
  "Array#concat": [0, 1, 2, 3],
  "ReadonlyArray#map": [0],
  "ReadonlyArray#filter": [0],
  "ReadonlyArray#find": [0],
  "ReadonlyArray#some": [0],
  "ReadonlyArray#every": [0],
  "ReadonlyArray#reduce": [0, 1],
  "ReadonlyArray#concat": [0, 1, 2, 3],
  // T-P2-53: `toSorted` copies, so `ReadonlyArray` carries its row (and the comparator position) too.
  "ReadonlyArray#toSorted": [0],
  "Array#sort": [0],
  "Array#reduceRight": [0, 1],
  "Array#fill": [0],
  "Array#findIndex": [0],
  "Array#findLast": [0],
  "Array#findLastIndex": [0],
  "Array#flatMap": [0],
  "Array#forEach": [0],
  "Array#push": [0, 1, 2, 3],
  "Array#splice": [2, 3],
  "Array#toSorted": [0],
  "Array#toSpliced": [2, 3],
  "Array#unshift": [0, 1, 2, 3],
  "Array#with": [1],
  "Map#forEach": [0],
  "Map#set": [0, 1],
  "Map#getOrInsert": [0, 1],
  "Map#getOrInsertComputed": [0, 1],
  "Set#add": [0],
  "Set#forEach": [0],
}

describe("the catalogue, member by member", () => {
  const receivers: Readonly<Record<string, TsirType>> = { Array: arr(REC), ReadonlyArray: arr(REC, true), Map: MAP, ReadonlyMap: MAP, Set: SET, ReadonlySet: SET }

  it("the typed argument positions of every catalogued instance member are exactly the expected table", () => {
    const actual: Record<string, number[]> = {}
    for (const row of catalogueRows()) {
      const receiver = receivers[row.ref.owner]
      if (receiver === undefined || row.ref.placement !== "instance") continue
      const call = libCall(row.ref.owner, row.ref.member, v("r", receiver), [0, 1, 2, 3].map((i) => v(`a${i}`, fnT([STR], BOOL))), arr(NUM))
      const positions = (typesOf(call) ?? []).flatMap((t, i) => (t === undefined ? [] : [i]))
      if (positions.length > 0) actual[`${row.ref.owner}#${row.ref.member}`] = positions
    }
    expect(actual).toEqual(EXPECTED_TYPED_POSITIONS)
  })

  it("every flow the catalogue lists is typed: no callback or value argument of a row is silently dropped", () => {
    // A row's callbacks and valueArgs name argument positions; every one the owner's receiver can type appears above
    // (a `constructor`/`resultSelf` target, a spread over a typed array and a heterogeneous tuple are the opaque ones).
    for (const row of catalogueRows()) {
      const receiver = receivers[row.ref.owner]
      if (receiver === undefined || row.ref.placement !== "instance") continue
      const key = `${row.ref.owner}#${row.ref.member}`
      const named = row.facts.callbacks.length + row.facts.valueArgs.filter((f) => f.into !== "resultEntries" && f.into !== "resultValues" && f.into !== "resultSelf").length
      if (named > 0) expect(Object.keys(EXPECTED_TYPED_POSITIONS), `${key} names a flow fact, so it types an argument`).toContain(key)
    }
  })

  it("the members typed beyond the interim provider are exactly the listed value-argument writers", () => {
    const interimKnown = new Set(["map", "filter", "find", "some", "every", "reduce", "reduceRight", "concat", "sort", "toSorted", "findIndex", "findLast", "findLastIndex", "flatMap", "forEach"])
    const beyond = Object.keys(EXPECTED_TYPED_POSITIONS).filter((key) => !(interimKnown.has(key.split("#")[1] as string) && (key.startsWith("Array#") || key.startsWith("ReadonlyArray#") || key === "Map#forEach" || key === "Set#forEach")))
    expect(new Set(beyond)).toEqual(TYPED_BEYOND_THE_INTERIM)
  })
})
