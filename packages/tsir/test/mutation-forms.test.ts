import { describe, expect, it } from "vitest"

import "../src/builtins/es/index.ts"
import { builtinRow } from "../src/builtins/catalogue.ts"
import { builtinRef } from "../src/builtins/ref.ts"
import { constructorRefusalReason, declResolver, deriveLibCallForm, FORM_IDS, formById, libCallThrows, memberResultOf, ownResultOf, selectForm } from "../src/builtins/forms.ts"
import type { CallShapeFacts, FormCall, FormId, TypeResolver } from "../src/builtins/forms.ts"
import type { DeclTable } from "../src/decls.ts"
import type { TsirTypeDecl, TsirExpr, TsirType } from "../src/schema.ts"

/** T-P2-63 (DoD merge-gate 45): the facade call forms at their public interface, `selectForm` / `formById` /
 * `constructorRefusalReason` / `deriveLibCallForm` / `memberResultOf`, branch by branch. A refusal's reason is the
 * detail the front end prints with the unmodelled-call diagnostic (`TSL-E…`): the user reads it, so each branch is
 * pinned with its own text, and each accepted shape next to the nearest refused one. */

const identity: TypeResolver = { resolve: (t) => t }
const num: TsirType = { k: "num" }
const str: TsirType = { k: "str" }
const bool: TsirType = { k: "bool" }
const undef: TsirType = { k: "undef" }
const nul: TsirType = { k: "null" }
const voidT: TsirType = { k: "void" }
const lit = (value: unknown): TsirType => ({ k: "lit", value }) as TsirType
const arr = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: false })
const tuple = (...elems: TsirType[]): TsirType => ({ k: "tuple", elems, readonly: false })
const opt = (some: TsirType, none: "undef" | "null" | "both" = "undef"): TsirType => ({ k: "option", some, none }) as TsirType
const map = (key: TsirType, value: TsirType): TsirType => ({ k: "map", key, value })
const set = (elem: TsirType): TsirType => ({ k: "set", elem })
const ref = (decl: string): TsirType => ({ k: "ref", decl }) as TsirType
const fn = (params: readonly TsirType[], result: TsirType): TsirType => ({ k: "fn", params, result, throws: null }) as TsirType
const opaque = { k: "opaque" } as TsirType
const libT = { k: "lib", model: "lib:es/Iterator", args: [] } as unknown as TsirType
const unmapped = { code: "TSL-E118" } as unknown as TsirType

const rowOf = (id: string) => builtinRow(builtinRef(id)!)
const outcome = (id: string, call: FormCall, types: TypeResolver = identity, facts?: CallShapeFacts): string => {
  const selected = selectForm(rowOf(id), call, types, facts)
  return selected.k === "form" ? selected.form.id : `refused: ${selected.reason}`
}
const recv = (receiver: TsirType | null, args: readonly TsirType[], result: TsirType = num): FormCall => ({ receiver, args, result })

describe("selectForm: the shared steps (T-P2-63)", () => {
  it("a row with no facade form is unmodelled, whatever the call", () => {
    expect(outcome("lib:es/Array#prototype.push", recv(arr(num), [num]))).toBe("refused: no facade row models this call")
  })

  it("an argument count outside every form names the last form's bounds: one number, a range, or an unbounded range", () => {
    expect(outcome("lib:es/Array#prototype.flat", recv(arr(num), [num]))).toBe("refused: Array.flat expects 0 argument(s)")
    expect(outcome("lib:es/Array#prototype.slice", recv(arr(num), [num, num, num]))).toBe("refused: Array.slice expects 0-2 argument(s)")
    expect(outcome("lib:es/Math#pow", recv(null, [num]))).toBe("refused: Math.pow expects 2 argument(s)")
    expect(outcome("lib:es/Math#floor", recv(null, []))).toBe("refused: Math.floor expects 1 argument(s)")
    expect(outcome("lib:es/Array#prototype.reduce", recv(arr(num), [fn([num, num], num)]))).toBe("refused: Array.reduce:idx expects 2 argument(s)")
    // the bounds are inclusive at both ends
    expect(outcome("lib:es/Array#prototype.slice", recv(arr(num), []))).toBe("Array.slice")
    expect(outcome("lib:es/Array#prototype.slice", recv(arr(num), [num, num]))).toBe("Array.slice")
    expect(outcome("lib:es/Math#max", recv(null, []))).toBe("Math.max")
    expect(outcome("lib:es/Math#max", recv(null, [num, num, num, num, num]))).toBe("Math.max")
  })

  it("a result that is no TSIR type: a Map or Set constructor names the argument's kind, any other row says so", () => {
    expect(outcome("lib:es/Array#prototype.map", recv(arr(num), [fn([num], num)], unmapped))).toBe("refused: the call's result type has no TSIR form")
    expect(outcome("lib:es/Map#constructor", recv(null, [], unmapped))).toMatch(/^refused: a mismatched element type: the constructed Map's key or value type/)
    expect(outcome("lib:es/Set#constructor", recv(null, [], unmapped))).toMatch(/^refused: a mismatched element type: the constructed Set's element type/)
    expect(outcome("lib:es/Map#constructor", recv(null, [str], unmapped))).toBe(
      "refused: a string argument (iterating a string, code units or code points, is not modelled: EL-COMP-012): `new Map` is modelled for no argument, a Map of the same key and value types, or an array of [key, value] tuples",
    )
    expect(outcome("lib:es/Set#constructor", recv(null, [num], unmapped))).toBe("refused: a non-iterable argument: `new Set` is modelled for no argument, an array, or a Set of the same element type")
    // a row mixing both constructor families is neither
    const mixed = { forms: [{ id: "Map.new" }, { id: "Set.new" }] }
    expect(selectForm(mixed, recv(null, [], unmapped), identity)).toEqual({ k: "unmodelled", reason: "the call's result type has no TSIR form" })
    // the first form that accepts wins, the reason is the LAST form's when none does
    expect(selectForm({ forms: [{ id: "Map.new" }, { id: "Set.new" }] }, recv(null, [], map(str, num)), identity)).toMatchObject({ k: "form", form: { id: "Map.new" } })
  })

  it("the checker's callback shape: no single signature, a rest parameter, or an arity the form does not pass falls through", () => {
    const call = recv(arr(num), [fn([num], num)], arr(num))
    const facts = (shape: { params: number; rest: boolean } | "no-single-signature"): CallShapeFacts => ({ callbacks: new Map([[0, shape]]) })
    expect(outcome("lib:es/Array#prototype.map", call, identity, facts("no-single-signature"))).toBe("refused: the callback has no single call signature")
    expect(outcome("lib:es/Array#prototype.map", call, identity, facts({ params: 1, rest: true }))).toBe("refused: the callback declares a rest parameter, the form passes 2")
    expect(outcome("lib:es/Array#prototype.map", call, identity, facts({ params: 3, rest: false }))).toBe("refused: the callback declares 3 parameter(s), the form passes 2")
    // the form passes `params`: a callback that declares fewer ignores the others (T-P6-261)
    expect(outcome("lib:es/Array#prototype.map", call, identity, facts({ params: 1, rest: false }))).toBe("Array.map")
    expect(outcome("lib:es/Array#prototype.map", call, identity, facts({ params: 0, rest: false }))).toBe("Array.map")
    expect(outcome("lib:es/Array#prototype.map", call, identity, facts({ params: 4, rest: false }))).toBe("refused: the callback declares 4 parameter(s), the form passes 2")
    expect(selectForm({ forms: [{ id: "Array.map" }] }, call, identity, facts({ params: 2, rest: false }))).toEqual({ k: "unmodelled", reason: "the callback declares 2 parameter(s), the form passes 1" })
    expect(selectForm({ forms: [{ id: "Array.map" }] }, call, identity, facts({ params: 2, rest: true }))).toEqual({ k: "unmodelled", reason: "the callback declares a rest parameter, the form passes 1" })
    expect(outcome("lib:es/Array#prototype.map", recv(arr(num), [fn([num, num], num)], arr(num)), identity, facts({ params: 2, rest: false }))).toBe("Array.map:idx")
    // a shape for another argument is not this form's
    expect(outcome("lib:es/Array#prototype.map", call, identity, { callbacks: new Map([[1, "no-single-signature"]]) })).toBe("Array.map")
    // a form with no callback ignores the shapes
    expect(outcome("lib:es/Array#prototype.flat", recv(arr(num), [], arr(num)), identity, facts("no-single-signature"))).toBe("Array.flat")
  })
})

describe("the element-callback forms (map, filter, find, some, every) and reduce (T-P2-63)", () => {
  it("the callback must be a function value of the form's own arity", () => {
    expect(outcome("lib:es/Array#prototype.map", recv(arr(num), [num]))).toBe("refused: the `map` callback is not a function value")
    expect(outcome("lib:es/Array#prototype.filter", recv(arr(num), [fn([], bool)]))).toBe("Array.filter")
    expect(outcome("lib:es/Array#prototype.find", recv(arr(num), [fn([num, num, arr(num)], bool)]))).toBe("refused: the `find` callback declares 3 parameter(s)")
  })

  it("one that declares fewer parameters than are passed is the plain form's, and one with a rest parameter is of none (T-P6-261)", () => {
    for (const member of ["map", "filter", "find", "some", "every"]) {
      expect(outcome(`lib:es/Array#prototype.${member}`, recv(arr(num), [fn([], bool)]))).toBe(`Array.${member}`)
      expect(formById(`Array.${member}:idx` as FormId).accepts(recv(arr(num), [fn([num], bool)]), identity)).toBe(`the \`${member}\` callback declares 1 parameter(s)`)
      const rest = { ...fn([arr(num)], bool), rest: true } as TsirType
      expect(outcome(`lib:es/Array#prototype.${member}`, recv(arr(num), [rest]))).toBe(`refused: the \`${member}\` callback declares a rest parameter: JavaScript passes the array too`)
    }
    expect(formById("Array.reduce:idx").accepts(recv(arr(num), [fn([num, num], num), num]), identity)).toBe("the `reduce` callback declares 2 parameter(s)")
  })

  it("the index parameter must be typed number", () => {
    expect(outcome("lib:es/Array#prototype.map", recv(arr(num), [fn([num, str], num)]))).toBe("refused: the `map` callback's index parameter is not typed `number`")
    expect(outcome("lib:es/Array#prototype.some", recv(arr(num), [fn([num, num], bool)]))).toBe("Array.some:idx")
  })

  it("a predicate must return a boolean or a boolean literal; map's callback need not", () => {
    for (const member of ["filter", "find", "some", "every"]) {
      const plain = formById(`Array.${member}` as FormId)
      expect(plain.accepts(recv(arr(num), [fn([num], num)]), identity)).toBe(`the \`${member}\` callback does not return a boolean (JavaScript tests its truthiness)`)
      expect(plain.accepts(recv(arr(num), [fn([num], lit("true"))]), identity)).toBe(`the \`${member}\` callback does not return a boolean (JavaScript tests its truthiness)`)
      expect(outcome(`lib:es/Array#prototype.${member}`, recv(arr(num), [fn([num], lit(true))]))).toBe(`Array.${member}`)
      expect(outcome(`lib:es/Array#prototype.${member}`, recv(arr(num), [fn([num, num], num)]))).toBe(`refused: the \`${member}\` callback does not return a boolean (JavaScript tests its truthiness)`)
      expect(outcome(`lib:es/Array#prototype.${member}`, recv(arr(num), [fn([num, num], bool)]))).toBe(`Array.${member}:idx`)
    }
    expect(outcome("lib:es/Array#prototype.map", recv(arr(num), [fn([num], str)]))).toBe("Array.map")
  })

  it("the receiver must be an array or a tuple", () => {
    expect(outcome("lib:es/Array#prototype.map", recv(tuple(num, num), [fn([num], num)]))).toBe("Array.map")
    expect(formById("Array.map").accepts(recv(null, [fn([num], num)]), identity)).toBe("the receiver is not an array value")
    expect(formById("Array.every").accepts(recv(set(num), [fn([num], bool)]), identity)).toBe("the receiver is not an array value")
    expect(outcome("lib:es/Array#prototype.map", recv(null, [fn([num, num], num)]))).toBe("refused: the receiver is not an array value")
  })

  it("the form records the callback slot, its parameter count, the predicate bit and the index position", () => {
    expect(formById("Array.map").callback).toEqual({ arg: 0, params: 1, predicate: false })
    expect(formById("Array.map:idx").callback).toEqual({ arg: 0, params: 2, predicate: false, indexAt: 1 })
    expect(formById("Array.filter").callback).toEqual({ arg: 0, params: 1, predicate: true })
    expect(formById("Array.every:idx").callback).toEqual({ arg: 0, params: 2, predicate: true, indexAt: 1 })
    expect(formById("Array.reduce").callback).toEqual({ arg: 0, params: 2 })
    expect(formById("Array.reduce:idx").callback).toEqual({ arg: 0, params: 3, indexAt: 2 })
    expect(formById("Array.sort:cmp").callback).toEqual({ arg: 0, params: 2, all: true })
    for (const id of FORM_IDS) expect(formById(id).id).toBe(id)
    for (const id of ["Array.map", "Array.filter", "Array.find", "Array.some", "Array.every", "Array.at", "Array.concat", "Array.includes:num", "Array.indexOf:num", "Array.isArray", "String.at", "Math.floor", "Set.has", "JSON.stringify"] as const) {
      expect(formById(id).args, id).toEqual({ min: 1, max: 1 })
    }
    for (const id of ["Array.flat", "Array.sort:default", "Map.new", "Set.new"] as const) expect(formById(id).args, id).toEqual({ min: 0, max: 0 })
    expect(formById("String.split").args).toEqual({ min: 0, max: 2 })
    expect(formById("Math.min").args).toEqual({ min: 0, max: Infinity })
    // T-P5-09: the one form whose built-in throws a known error the program may catch (the `SyntaxError` of `JSON.parse`)
    expect(FORM_IDS.filter((id) => formById(id).throws !== undefined)).toEqual(["JSON.parse"])
  })

  it("reduce: a function of two (or, :idx, three with a number index) parameters over an array or tuple", () => {
    const seed = num
    expect(outcome("lib:es/Array#prototype.reduce", recv(arr(num), [num, seed]))).toBe("refused: the `reduce` callback is not a function value")
    expect(outcome("lib:es/Array#prototype.reduce", recv(arr(num), [fn([num], num), seed]))).toBe("Array.reduce")
    expect(outcome("lib:es/Array#prototype.reduce", recv(arr(num), [fn([], num), seed]))).toBe("Array.reduce")
    expect(outcome("lib:es/Array#prototype.reduce", recv(arr(num), [fn([num, num], num), seed]))).toBe("Array.reduce")
    expect(outcome("lib:es/Array#prototype.reduce", recv(tuple(num), [fn([num, num], num), seed]))).toBe("Array.reduce")
    expect(outcome("lib:es/Array#prototype.reduce", recv(arr(num), [fn([num, num, num], num), seed]))).toBe("Array.reduce:idx")
    expect(outcome("lib:es/Array#prototype.reduce", recv(arr(num), [fn([num, num, str], num), seed]))).toBe("refused: the `reduce` callback's index parameter is not typed `number`")
    expect(outcome("lib:es/Array#prototype.reduce", recv(null, [fn([num, num, num], num), seed]))).toBe("refused: the receiver is not an array value")
    expect(outcome("lib:es/Array#prototype.reduce", recv(map(str, num), [fn([num, num], num), seed]))).toBe("refused: the `reduce` callback declares 2 parameter(s)")
  })
})

describe("the array forms (T-P2-63)", () => {
  it("flat and slice read an array or tuple receiver; slice's bounds are plain numbers", () => {
    expect(outcome("lib:es/Array#prototype.flat", recv(tuple(arr(num)), []))).toBe("Array.flat")
    expect(outcome("lib:es/Array#prototype.flat", recv(null, []))).toBe("refused: the receiver is not an array value")
    expect(outcome("lib:es/Array#prototype.flat", recv(str, []))).toBe("refused: the receiver is not an array value")
    expect(outcome("lib:es/Array#prototype.slice", recv(tuple(num), [lit(1)]))).toBe("Array.slice")
    expect(outcome("lib:es/Array#prototype.slice", recv(arr(num), [num, str]))).toBe("refused: a `slice` bound that is not a plain number")
    expect(outcome("lib:es/Array#prototype.slice", recv(arr(num), [lit("1")]))).toBe("refused: a `slice` bound that is not a plain number")
    expect(outcome("lib:es/Array#prototype.slice", recv(null, []))).toBe("refused: the receiver is not an array value")
    expect(outcome("lib:es/Array#prototype.slice", recv(str, []))).toBe("refused: the receiver is not an array value")
  })

  it("at: an array (never a tuple) whose element may be a nil only as one level, `T | undefined`, `T | null` or both", () => {
    const at = (receiver: TsirType | null, args: readonly TsirType[], types: TypeResolver = identity) => outcome("lib:es/Array#prototype.at", recv(receiver, args), types)
    expect(at(arr(num), [num])).toBe("Array.at")
    expect(at(tuple(num), [num])).toBe("refused: the receiver is not an array value")
    expect(at(null, [num])).toBe("refused: the receiver is not an array value")
    expect(at(arr(opt(num, "null")), [num])).toBe("Array.at")
    expect(at(arr(opt(num, "both")), [num])).toBe("Array.at")
    expect(at(arr(opt(num)), [num])).toBe("Array.at")
    for (const elem of [undef, voidT, opaque, libT, opt(opt(num)), opt(undef), ref("t:a.ts#Unknown")]) {
      expect(at(arr(elem), [num]), JSON.stringify(elem)).toBe("refused: an element type that may be undefined in a way the one-level join does not cover")
    }
    expect(at(arr(opt(opt(num, "null"))), [num])).toBe("Array.at")
    // a declared record cannot be undefined; an alias is followed to its target
    expect(at(arr(ref("t:a.ts#R")), [num], { resolve: (t) => t, declares: () => true })).toBe("Array.at")
    const alias = ref("t:a.ts#A")
    expect(at(arr(alias), [num], { resolve: (t) => (t === alias ? str : t) })).toBe("Array.at")
    expect(at(arr(alias), [num], { resolve: (t) => (t === alias ? opt(str) : t) })).toBe("Array.at")
    expect(at(arr(alias), [num], { resolve: (t) => (t === alias ? undef : t) })).toBe("refused: an element type that may be undefined in a way the one-level join does not cover")
    // a ref that resolves to itself under `seen` is not followed forever: the cycle is taken to hold undefined
    const a = ref("t:a.ts#A")
    const b = ref("t:a.ts#B")
    expect(at(arr(a), [num], { resolve: (t) => (t === a ? b : t === b ? a : t) })).toBe("refused: an element type that may be undefined in a way the one-level join does not cover")
    for (const elem of [num, str, bool, nul, lit(1), arr(num), tuple(num), map(str, num), set(num), fn([], num), opt(num, "null")]) {
      if (elem.k === "option") continue
      expect(at(arr(elem), [num]), JSON.stringify(elem)).toBe("Array.at")
    }
    expect(at(arr(num), [str])).toBe("refused: an `at` index that is not a plain number")
    expect(at(arr(num), [lit(0)])).toBe("Array.at")
  })

  it("concat: exactly one array argument of the receiver array's element type", () => {
    const concat = (receiver: TsirType | null, arg: TsirType) => outcome("lib:es/Array#prototype.concat", recv(receiver, [arg]))
    expect(concat(arr(num), arr(num))).toBe("Array.concat")
    expect(concat(null, arr(num))).toBe("refused: the receiver is not an array value")
    expect(concat(str, arr(num))).toBe("refused: the receiver is not an array value")
    expect(concat(tuple(num), arr(num))).toBe("refused: a `concat` argument of a different element type than the receiver")
    expect(concat(arr(num), tuple(num))).toBe("refused: a `concat` argument of a different element type than the receiver")
    expect(concat(arr(num), num)).toBe("refused: a `concat` argument of a different element type than the receiver")
    expect(concat(arr(num), arr(str))).toBe("refused: a `concat` argument of a different element type than the receiver")
    expect(formById("Array.concat").accepts(recv(arr(num), []), identity)).toBe("`concat` is modelled only for exactly one array argument")
  })

  it("includes / indexOf: a number array and a plain-number argument", () => {
    for (const member of ["includes", "indexOf"]) {
      const id = `lib:es/Array#prototype.${member}`
      expect(outcome(id, recv(arr(num), [num]))).toBe(`Array.${member}:num`)
      expect(outcome(id, recv(null, [num]))).toBe("refused: the receiver is not an array value")
      expect(outcome(id, recv(tuple(num), [num]))).toBe("refused: the receiver is not an array value")
      expect(outcome(id, recv(arr(lit(1)), [num]))).toBe(`refused: an \`${member}\` over an element type that is not number`)
      expect(outcome(id, recv(arr(num), [str]))).toBe(`refused: an \`${member}\` argument that is not a plain number`)
      expect(formById(`Array.${member}:num` as FormId).accepts(recv(arr(num), []), identity)).toBe(`an \`${member}\` argument that is not a plain number`)
    }
  })

  it("sort without a comparator: an array of strings or numbers that cannot be undefined", () => {
    const sort = (receiver: TsirType | null) => {
      const reason = formById("Array.sort:default").accepts(recv(receiver, []), identity)
      return reason === undefined ? "Array.sort:default" : `refused: ${reason}`
    }
    expect(outcome("lib:es/Array#prototype.sort", recv(arr(num), []))).toBe("Array.sort:default")
    expect(sort(arr(num))).toBe("Array.sort:default")
    expect(sort(arr(str))).toBe("Array.sort:default")
    expect(sort(null)).toBe("refused: the receiver is not an array value")
    expect(sort(tuple(num))).toBe("refused: the receiver is not an array value")
    expect(sort(arr(opt(num)))).toBe("refused: a `sort` over elements that may be `undefined`")
    expect(sort(arr(opt(num, "null")))).toBe("refused: a comparator-less `sort` over an element type that is not string or number")
    expect(sort(arr(bool))).toBe("refused: a comparator-less `sort` over an element type that is not string or number")
    expect(sort(arr(lit(1)))).toBe("refused: a comparator-less `sort` over an element type that is not string or number")
  })

  it("sort with a comparator: a function of up to two parameters, or with a list of the rest", () => {
    const sort = (receiver: TsirType | null, cmp: TsirType) => outcome("lib:es/Array#prototype.sort", recv(receiver, [cmp]))
    expect(sort(arr(bool), fn([bool, bool], num))).toBe("Array.sort:cmp")
    expect(sort(null, fn([num, num], num))).toBe("refused: the receiver is not an array value")
    expect(sort(tuple(num), fn([num, num], num))).toBe("refused: the receiver is not an array value")
    expect(sort(arr(undef), fn([num, num], num))).toBe("refused: a `sort` over elements that may be `undefined`")
    expect(sort(arr(num), num)).toBe("refused: the `sort` callback is not a function value")
    expect(sort(arr(num), fn([num], num))).toBe("Array.sort:cmp")
    expect(sort(arr(num), fn([], num))).toBe("Array.sort:cmp")
    expect(sort(arr(num), fn([num, num, num], num))).toBe("refused: the `sort` comparator declares 3 parameters: JavaScript passes the two compared elements")
    const rest = (fixed: readonly TsirType[], elem: TsirType): TsirType => ({ ...fn([...fixed, arr(elem)], num), rest: true }) as TsirType
    for (const fixed of [[], [num], [num, num]]) expect(sort(arr(num), rest(fixed, num))).toBe("Array.sort:cmp")
    expect(sort(arr(num), rest([num, num, num], num))).toContain("declares 3 parameters")
    expect(sort(arr(num), rest([], str))).toBe("refused: the `sort` comparator has a rest parameter, and does not take the elements as they are")
    expect(sort(arr(num), rest([str], num))).toContain("has a rest parameter")
    expect(formById("Array.sort:cmp").accepts(recv(arr(num), []), identity)).toBeUndefined()
  })

  it("isArray accepts anything", () => {
    expect(outcome("lib:es/ArrayConstructor#isArray", recv(null, [opaque], bool))).toBe("Array.isArray")
  })
})

describe("the string, Math and Set.has forms (T-P2-63)", () => {
  it("split and at read a string or string-literal receiver", () => {
    expect(outcome("lib:es/String#prototype.split", recv(null, []))).toBe("refused: the receiver is not a string value")
    expect(outcome("lib:es/String#prototype.split", recv(lit(1), []))).toBe("refused: the receiver is not a string value")
    expect(outcome("lib:es/String#prototype.at", recv(str, [num]))).toBe("String.at")
    expect(outcome("lib:es/String#prototype.at", recv(lit("ab"), [lit(0)]))).toBe("String.at")
    expect(outcome("lib:es/String#prototype.at", recv(null, [num]))).toBe("refused: the receiver is not a string value")
    expect(outcome("lib:es/String#prototype.at", recv(lit(1), [num]))).toBe("refused: the receiver is not a string value")
    expect(outcome("lib:es/String#prototype.at", recv(arr(str), [num]))).toBe("refused: the receiver is not a string value")
    expect(outcome("lib:es/String#prototype.at", recv(str, [str]))).toBe("refused: an `at` index that is not a plain number")
    expect(formById("String.at").accepts(recv(str, []), identity)).toBe("an `at` index that is not a plain number")
  })

  it("includes (T-P0-78): a string needle over a string value, with an optional plain-number position", () => {
    const includes = (receiver: TsirType | null, args: readonly TsirType[]) => outcome("lib:es/String#prototype.includes", recv(receiver, args, bool))
    expect(includes(str, [str])).toBe("String.includes")
    expect(includes(lit("ab"), [lit("b")])).toBe("String.includes")
    expect(includes(str, [str, num])).toBe("String.includes")
    expect(includes(str, [lit(""), lit(1)])).toBe("String.includes")
    expect(includes(null, [str])).toBe("refused: the receiver is not a string value")
    expect(includes(lit(1), [str])).toBe("refused: the receiver is not a string value")
    expect(includes(arr(str), [str])).toBe("refused: the receiver is not a string value")
    // `ToString` of a non-string needle (and the `TypeError` of a RegExp one) are not modelled
    expect(includes(str, [num])).toBe("refused: an `includes` needle that is not a string")
    expect(includes(str, [lit(1)])).toBe("refused: an `includes` needle that is not a string")
    expect(includes(str, [opaque])).toBe("refused: an `includes` needle that is not a string")
    expect(includes(str, [str, str])).toBe("refused: an `includes` position that is not a plain number")
    expect(includes(str, [str, opt(num)])).toBe("refused: an `includes` position that is not a plain number")
    expect(includes(str, [])).toBe("refused: String.includes expects 1-2 argument(s)")
    expect(includes(str, [str, num, num])).toBe("refused: String.includes expects 1-2 argument(s)")
    expect(formById("String.includes").accepts(recv(str, []), identity)).toBe("an `includes` needle that is not a string")
  })

  it.each(["trim", "trimStart", "trimEnd"])("%s (T-P6-99): no argument, over a string value", (member) => {
    const of = (receiver: TsirType | null, args: readonly TsirType[] = []) => outcome(`lib:es/String#prototype.${member}`, recv(receiver, args, str))
    expect(of(str)).toBe(`String.${member}`)
    expect(of(lit(" ab "))).toBe(`String.${member}`)
    for (const receiver of [null, num, lit(1), arr(str), opt(str), opaque]) expect(of(receiver)).toBe("refused: the receiver is not a string value")
    expect(of(str, [str])).toBe(`refused: String.${member} expects 0 argument(s)`)
  })

  it("every Math form names itself when an argument is not a plain number", () => {
    for (const member of ["floor", "ceil", "trunc", "round", "abs", "sign"]) {
      expect(outcome(`lib:es/Math#${member}`, recv(null, [lit(1.5)]))).toBe(`Math.${member}`)
      expect(outcome(`lib:es/Math#${member}`, recv(null, [str]))).toBe(`refused: a \`Math.${member}\` argument that is not a plain number`)
    }
    for (const member of ["max", "min"]) {
      expect(outcome(`lib:es/Math#${member}`, recv(null, [num, lit(2)]))).toBe(`Math.${member}`)
      expect(outcome(`lib:es/Math#${member}`, recv(null, [num, bool]))).toBe(`refused: a \`Math.${member}\` argument that is not a plain number`)
    }
    expect(outcome("lib:es/Math#pow", recv(null, [num, lit(2)]))).toBe("Math.pow")
    expect(outcome("lib:es/Math#pow", recv(null, [num, str]))).toBe("refused: a `Math.pow` argument that is not a plain number")
  })

  it("Set.has: a set of strings, numbers or booleans and an argument of the same kind", () => {
    const has = (receiver: TsirType | null, arg: TsirType) => outcome("lib:es/Set#prototype.has", recv(receiver, [arg], bool))
    for (const elem of [str, num, bool]) expect(has(set(elem), elem)).toBe("Set.has")
    expect(has(null, num)).toBe("refused: the receiver is not a set value")
    expect(has(arr(num), num)).toBe("refused: the receiver is not a set value")
    // a literal is its kind, as the element type and as the argument (T-P6-181)
    for (const [value, kind] of [[1, num], ["a", str], [true, bool]] as const) {
      expect(has(set(lit(value)), lit(value))).toBe("Set.has")
      expect(has(set(lit(value)), kind)).toBe("Set.has")
      expect(has(set(kind), lit(value))).toBe("Set.has")
    }
    const color = ref("t:a.ts#Color")
    const enums: TypeResolver = { resolve: (t) => t, enumerates: (t) => t === color }
    expect(formById("Set.has").accepts(recv(set(color), [str]), enums)).toBeUndefined()
    expect(has(set(ref("t:a.ts#R")), ref("t:a.ts#R"))).toBe("refused: a `Set.prototype.has` over an element type that is not string, number or boolean")
    expect(has(set(lit(1)), lit("1"))).toBe("refused: a `Set.prototype.has` argument of another kind than the element type")
    expect(has(set(bool), str)).toBe("refused: a `Set.prototype.has` argument of another kind than the element type")
    expect(formById("Set.has").accepts(recv(set(num), []), identity)).toBe("a `Set.prototype.has` argument of another kind than the element type")
  })
})

describe("the Map and Set constructor forms (T-P2-63)", () => {
  const MAP_FORMS = "`new Map` is modelled for no argument, a Map of the same key and value types, or an array of [key, value] tuples"
  const SET_FORMS = "`new Set` is modelled for no argument, an array, or a Set of the same element type"
  const STRING_ARG = "a string argument (iterating a string, code units or code points, is not modelled: EL-COMP-012)"
  const NOT_A_MAP = "a mismatched element type: the constructed Map's key or value type is not one the model represents (a Map key or value that maps to no TSIR type)"
  const NOT_A_SET = "a mismatched element type: the constructed Set's element type is not one the model represents (an element that maps to no TSIR type)"
  const newMap = (arg: TsirType, result: TsirType = map(str, num), types: TypeResolver = identity) => outcome("lib:es/Map#constructor", recv(null, [arg], result), types)
  const newSet = (arg: TsirType, result: TsirType = set(str), types: TypeResolver = identity) => outcome("lib:es/Set#constructor", recv(null, [arg], result), types)

  it("names every argument kind", () => {
    const kinds: ReadonlyArray<readonly [TsirType, string]> = [
      [unmapped, "an iterator or other non-array iterable argument (its type has no TSIR mapping)"],
      [str, STRING_ARG],
      [lit("ab"), STRING_ARG],
      [lit(1), "a non-iterable argument"],
      [undef, "an undefined or null argument (write the no-argument constructor)"],
      [nul, "an undefined or null argument (write the no-argument constructor)"],
      [voidT, "an undefined or null argument (write the no-argument constructor)"],
      [opt(arr(str)), "an optional argument (it may be undefined or null)"],
      [tuple(str), "a non-array iterable argument (a tuple)"],
      [libT, "an iterator or other non-array iterable argument"],
      [opaque, "an iterator or other non-array iterable argument"],
      [ref("t:a.ts#R"), "a non-array iterable or non-iterable argument (a record, union or class value)"],
      [num, "a non-iterable argument"],
      [bool, "a non-iterable argument"],
      [fn([], num), "a non-iterable argument"],
    ]
    for (const [arg, kind] of kinds) {
      expect(newMap(arg), JSON.stringify(arg)).toBe(`refused: ${kind}: ${MAP_FORMS}`)
      expect(newSet(arg), JSON.stringify(arg)).toBe(`refused: ${kind}: ${SET_FORMS}`)
    }
    expect(newMap(set(str))).toBe(`refused: a non-array iterable argument (a Set): ${MAP_FORMS}`)
    expect(newSet(map(str, num))).toBe(`refused: a non-array iterable argument (a Map): ${SET_FORMS}`)
  })

  it("Map: the copy and entries forms, and each mismatch", () => {
    expect(newMap(map(str, num))).toBe("Map.new:copy")
    expect(newMap(map(str, str))).toBe("refused: a mismatched element type: the argument Map's key or value type differs from the constructed Map's")
    expect(newMap(map(num, num))).toBe("refused: a mismatched element type: the argument Map's key or value type differs from the constructed Map's")
    // the copy's keys are compared by their Lean carrier too, and any other key by its type (T-P6-396)
    expect(newMap(map(lit("a"), num))).toBe("Map.new:copy")
    expect(newMap(map(lit(1), num))).toBe("refused: a mismatched element type: the argument Map's key or value type differs from the constructed Map's")
    expect(newMap(map(ref("t:a.ts#R"), num), map(ref("t:a.ts#R"), num))).toBe("Map.new:copy")
    expect(newMap(map(ref("t:a.ts#R"), num), map(ref("t:a.ts#S"), num))).toBe("refused: a mismatched element type: the argument Map's key or value type differs from the constructed Map's")
    // the values land at the constructed map's value type, where the translator converts them (T-P6-396)
    for (const [value, landed] of [[ref("t:a.ts#R"), ref("t:a.ts#S")], [num, { k: "option", some: num, none: "undef" } as TsirType], [lit("a"), str], [arr(num), ref("t:a.ts#S")]] as const) {
      expect(newMap(map(str, value), map(str, landed))).toBe("Map.new:copy")
      expect(newMap(arr(tuple(str, value)), map(str, landed))).toBe("Map.new:entries")
    }
    expect(newMap(arr(tuple(str, num)))).toBe("Map.new:entries")
    expect(newMap(arr(tuple(num, num)), map(num, num))).toBe("Map.new:entries")
    expect(newMap(arr(tuple(bool, num)), map(bool, num))).toBe("Map.new:entries")
    expect(newMap(arr(tuple(str)))).toBe("refused: a mismatched element type: the array's elements are not [key, value] tuples")
    expect(newMap(arr(str))).toBe("refused: a mismatched element type: the array's elements are not [key, value] tuples")
    expect(newMap(arr(tuple(str, str)))).toBe("refused: a mismatched element type: the entries' key or value type differs from the constructed Map's")
    expect(newMap(arr(tuple(num, num)))).toBe("refused: a mismatched element type: the entries' key or value type differs from the constructed Map's")
    // the keys are compared by their Lean carrier (T-P6-181), the values by what may land there
    for (const [value, kind] of [[1, num], ["a", str], [true, bool]] as const) {
      expect(newMap(arr(tuple(lit(value), num)), map(lit(value), num))).toBe("Map.new:entries")
      expect(newMap(arr(tuple(lit(value), num)), map(kind, num))).toBe("Map.new:entries")
      expect(newMap(arr(tuple(lit(value), str)), map(lit(value), num))).toBe("refused: a mismatched element type: the entries' key or value type differs from the constructed Map's")
    }
    expect(newMap(arr(tuple(lit("1"), num)), map(lit(1), num))).toBe("refused: a mismatched element type: the entries' key or value type differs from the constructed Map's")
    // a string enum is its kind on either side, read through the resolver (T-P6-181)
    const color = ref("t:a.ts#Color")
    const enums: TypeResolver = { resolve: (t) => t, enumerates: (t) => t === color }
    for (const [entry, key] of [[color, color], [str, color], [color, str]] as const) expect(newMap(arr(tuple(entry, num)), map(key, num), enums)).toBe("Map.new:entries")
    const rec = ref("t:a.ts#R")
    expect(newMap(arr(tuple(rec, num)), map(rec, num))).toBe("refused: a Map key type that is not string, number or boolean (the entries form builds `JsKey`s)")
    expect(newMap(arr(tuple(str, num)), map(rec, num))).toBe("refused: a mismatched element type: the entries' key or value type differs from the constructed Map's")
    expect(newMap(map(str, num), set(str))).toBe(`refused: ${NOT_A_MAP}`)
    expect(newMap(str, set(str))).toBe(`refused: ${STRING_ARG}: ${MAP_FORMS}`)
    // the argument and the entries are read through the resolver
    const alias = ref("t:a.ts#Entries")
    const pair = ref("t:a.ts#Pair")
    const types: TypeResolver = { resolve: (t) => (t === alias ? arr(pair) : t === pair ? tuple(str, num) : t) }
    expect(newMap(alias, map(str, num), types)).toBe("Map.new:entries")
    const mapAlias = ref("t:a.ts#M")
    expect(newMap(mapAlias, map(str, num), { resolve: (t) => (t === mapAlias ? map(str, num) : t) })).toBe("Map.new:copy")
    const resultAlias = ref("t:a.ts#Result")
    expect(newMap(map(str, num), resultAlias, { resolve: (t) => (t === resultAlias ? map(str, num) : t) })).toBe("Map.new:copy")
  })

  it("Map: with no argument the copy and entries forms refuse with the constructed type's mismatch", () => {
    for (const id of ["Map.new:copy", "Map.new:entries"] as const) {
      expect(formById(id).accepts(recv(null, [], map(str, num)), identity), id).toBe(NOT_A_MAP)
      expect(formById(id).accepts(recv(null, [str], set(str)), identity), id).toBe(`${STRING_ARG}: ${MAP_FORMS}`)
    }
    for (const id of ["Set.new:copy"] as const) {
      expect(formById(id).accepts(recv(null, [], set(str)), identity), id).toBe(NOT_A_SET)
      expect(formById(id).accepts(recv(null, [str], map(str, num)), identity), id).toBe(`${STRING_ARG}: ${SET_FORMS}`)
    }
    expect(formById("Set.new:array").accepts(recv(null, [arr(str)], map(str, num)), identity)).toBe(NOT_A_SET)
    expect(formById("Set.new:array").accepts(recv(null, [str], map(str, num)), identity)).toBe(`${STRING_ARG}: ${SET_FORMS}`)
  })

  it("Set: the array and copy forms, the JsString carrier, and each mismatch", () => {
    expect(newSet(arr(str))).toBe("Set.new:array")
    expect(newSet(set(str))).toBe("Set.new:copy")
    expect(newSet(arr(num))).toBe("refused: a mismatched element type: the array's element type differs from the constructed Set's")
    expect(newSet(set(num))).toBe("refused: a mismatched element type: the argument Set's element type differs from the constructed Set's")
    // a string literal and a string share the JsString carrier, a number literal is not one
    expect(newSet(arr(lit("a")))).toBe("Set.new:array")
    expect(newSet(set(lit("a")))).toBe("Set.new:copy")
    expect(newSet(arr(lit(1)), set(num))).toBe("refused: a mismatched element type: the array's element type differs from the constructed Set's")
    expect(newSet(arr(str), set(lit("a")))).toBe("Set.new:array")
    expect(newSet(arr(num), set(lit("a")))).toBe("refused: a mismatched element type: the array's element type differs from the constructed Set's")
    // an enum declaration is carried by JsString too, through the resolver
    const e = ref("t:a.ts#E")
    expect(newSet(arr(e), set(str), { resolve: (t) => t, enumerates: (t) => t === e })).toBe("Set.new:array")
    expect(newSet(arr(e), set(str), { resolve: (t) => t, enumerates: () => false })).toBe("refused: a mismatched element type: the array's element type differs from the constructed Set's")
    expect(newSet(arr(e), set(str))).toBe("refused: a mismatched element type: the array's element type differs from the constructed Set's")
    expect(newSet(unmapped)).toBe("refused: an iterator or other non-array iterable argument (its type has no TSIR mapping): " + SET_FORMS)
    expect(newSet(arr(str), map(str, num))).toBe(`refused: ${NOT_A_SET}`)
  })

  it("constructorRefusalReason: nothing for no argument; a constructor-shaped argument is the mapper's mismatch, any other names its kind", () => {
    expect(constructorRefusalReason("Map", [], identity)).toBeUndefined()
    expect(constructorRefusalReason("Set", [], identity)).toBeUndefined()
    expect(constructorRefusalReason("Map", [map(str, num)], identity)).toBe(NOT_A_MAP)
    expect(constructorRefusalReason("Map", [arr(tuple(str, num))], identity)).toBe(NOT_A_MAP)
    expect(constructorRefusalReason("Map", [arr(str)], identity)).toBe(`an array argument: ${MAP_FORMS}`)
    expect(constructorRefusalReason("Map", [set(str)], identity)).toBe(`a non-array iterable argument (a Set): ${MAP_FORMS}`)
    expect(constructorRefusalReason("Map", [unmapped], identity)).toBe(`an iterator or other non-array iterable argument (its type has no TSIR mapping): ${MAP_FORMS}`)
    expect(constructorRefusalReason("Set", [set(str)], identity)).toBe(NOT_A_SET)
    expect(constructorRefusalReason("Set", [arr(num)], identity)).toBe(NOT_A_SET)
    expect(constructorRefusalReason("Set", [map(str, num)], identity)).toBe(`a non-array iterable argument (a Map): ${SET_FORMS}`)
    expect(constructorRefusalReason("Set", [unmapped], identity)).toBe(`an iterator or other non-array iterable argument (its type has no TSIR mapping): ${SET_FORMS}`)
    const alias = ref("t:a.ts#S")
    expect(constructorRefusalReason("Set", [alias], { resolve: (t) => (t === alias ? set(num) : t) })).toBe(NOT_A_SET)
    const entries = ref("t:a.ts#E")
    const pair = ref("t:a.ts#P")
    expect(constructorRefusalReason("Map", [entries], { resolve: (t) => (t === entries ? arr(pair) : t === pair ? tuple(str, num) : t) })).toBe(NOT_A_MAP)
  })
})

describe("JSON.stringify: the modelled values (T-P2-63)", () => {
  const span = { file: "a.ts", start: 0, end: 0, line: 1, column: 1 }
  const R = "t:a.ts#R"
  const recordType = ref(R)
  const field = (name: string, type: TsirType, optional = false) => ({ name, type, optional, readonly: false })
  const records = new Map<string, ReturnType<typeof field>[]>([[R, [field("a", num), field("b", str)]]])
  const types: TypeResolver = { resolve: (t) => t, declares: (t) => t.k === "ref", fields: (t) => (t.k === "ref" ? records.get(t.decl) : undefined) }
  const e = (k: string, type: TsirType, extra: object = {}): TsirExpr => ({ k, type, span, ...extra }) as unknown as TsirExpr
  const object = (decl: string, fields: ReadonlyArray<readonly [string, TsirExpr]>): TsirExpr => e("object", ref(decl), { decl, fields: fields.map(([name, value]) => ({ name, value })) })
  const array = (type: TsirType, items: readonly TsirExpr[]): TsirExpr => e("array", type, { items: items.map((value) => ({ k: "item", value })) })
  const n = e("lit", num, { value: 1 })
  const s = e("lit", str, { value: "x" })
  const stringify = (arg: TsirType, argExpr?: TsirExpr, resolver: TypeResolver = types) =>
    outcome("lib:es/JSON#stringify", { receiver: null, args: [arg], result: str, ...(argExpr !== undefined ? { argExprs: [argExpr] } : {}) }, resolver)

  it("primitives, their literals, null, and arrays / tuples of them", () => {
    for (const t of [num, str, bool, nul, lit(1), lit("a"), lit(true), lit(null), arr(num), tuple(num, str), arr(tuple(bool)), opt(num, "null")]) expect(stringify(t), JSON.stringify(t)).toBe("JSON.stringify")
    expect(stringify(lit({ bigint: "1" }))).toBe("refused: a `bigint` value (`JSON.stringify` throws a TypeError)")
    expect(stringify(undef)).toBe("refused: an `undefined` value (`JSON.stringify(undefined)` is `undefined`, not a string)")
    expect(stringify(opt(num))).toBe("refused: a value that may be `undefined` (`JSON.stringify(undefined)` is `undefined`, not a string)")
    expect(stringify(opt(num, "both"))).toBe("refused: a value that may be both `null` and `undefined`")
    expect(stringify(arr(undef))).toBe("JSON.stringify")
    expect(stringify(arr(opt(num)))).toBe("JSON.stringify")
    expect(stringify(tuple(undef, opt(str)))).toBe("JSON.stringify")
    expect(stringify(arr(opt(num, "both")))).toBe("refused: a value that may be both `null` and `undefined`")
    expect(stringify(opt(arr(opt(num, "both")), "null"))).toBe("refused: a value that may be both `null` and `undefined`")
    expect(stringify(tuple(num, opt(num, "both")))).toBe("refused: a value that may be both `null` and `undefined`")
    expect(stringify(map(str, num))).toBe("refused: a `map` value (only numbers, strings, booleans, null, string enums, records, arrays and tuples of them are modelled)")
    expect(stringify(set(num))).toBe("refused: a `set` value (only numbers, strings, booleans, null, string enums, records, arrays and tuples of them are modelled)")
    expect(stringify(unmapped)).toBe("refused: a value whose type has no TSIR mapping")
    expect(formById("JSON.stringify").accepts({ receiver: null, args: [], result: str }, identity)).toBe("no value to serialize")
  })

  it("a string enum is a string; another named type that is not a record is not modelled", () => {
    const en = ref("t:a.ts#E")
    expect(stringify(en, undefined, { ...types, enumerates: (t) => t === en })).toBe("JSON.stringify")
    expect(stringify(ref("t:a.ts#U"))).toBe("refused: a value of a named type that is not a record (a union told apart by a tag, or a type the model does not resolve)")
    expect(stringify(ref("t:a.ts#U"), undefined, identity)).toBe("refused: a value of a named type that is not a record (a union told apart by a tag, or a type the model does not resolve)")
  })

  it("a union that `typeof` tells apart has an encoder for each kind, when each kind has one (T-P6-339)", async () => {
    const { jsonStringifyShape } = await import("../src/builtins/forms.ts")
    const decls = new Map<string, TsirTypeDecl>([
      ["t:a.ts#E", { k: "enum", id: "t:a.ts#E", name: "E", members: ["a", "b"] } as unknown as TsirTypeDecl],
      ...Object.entries({ M: [ref("t:a.ts#E"), num], B: [str, { k: "bigint" } as TsirType], L: [str, arr(opt(num))] }).map(([name, members]) => [`t:a.ts#${name}`, { k: "typeofUnion", id: `t:a.ts#${name}`, name, members } as unknown as TsirTypeDecl] as const),
    ])
    const shapeOf = (name: string, element = false) => jsonStringifyShape(ref(`t:a.ts#${name}`), element, "unknown", declResolver(decls))
    expect(shapeOf("M")).toEqual({ k: "union", union: ref("t:a.ts#M"), members: [{ k: "str" }, { k: "num" }] })
    expect(shapeOf("B")).toMatch(/^a `bigint` value/)
    expect(shapeOf("L")).toEqual({ k: "union", union: ref("t:a.ts#L"), members: [{ k: "str" }, { k: "array", elem: { k: "nullable", some: { k: "num" } } }] })
    expect(declResolver(decls).members?.(ref("t:a.ts#E"))).toBeUndefined()
  })

  it("a record only as an object literal of that record, in its runtime key order", () => {
    expect(stringify(recordType)).toBe("refused: a record value that is not an object literal (its JSON follows the runtime key ORDER of the object, which the model carries only for a literal)")
    expect(stringify(recordType, e("local", recordType, { name: "r" }))).toMatch(/^refused: a record value that is not an object literal/)
    expect(stringify(recordType, object(R, [["a", n], ["b", s]]))).toBe("JSON.stringify")
    expect(stringify(recordType, object(R, [["b", s], ["a", n]]))).toBe("JSON.stringify")
    expect(stringify(recordType, object("t:a.ts#Other", [["a", n], ["b", s]]))).toBe("refused: an object literal of a different record than the serialized value's")
    expect(stringify(recordType, object(R, [["a", n], ["a", n]]))).toBe("refused: an object literal that names a key twice")
    expect(stringify(recordType, object(R, [["a", n], ["c", n]]))).toBe('refused: an object literal key "c" that is not a field of the record')
    // a null / undefined value of a nullable record is never serialized: the declaration order serves
    expect(stringify(opt(recordType, "null"), e("lit", nul, { value: null }))).toBe("JSON.stringify")
    expect(stringify(opt(recordType, "null"), e("local", nul, { name: "x" }))).toBe("JSON.stringify")
  })

  it("the shape lists a record's members in runtime key order (array-index keys first, ascending) and marks the omitted ones", async () => {
    const { jsonStringifyShape } = await import("../src/builtins/forms.ts")
    const N = "t:a.ts#N"
    records.set(N, [field("z", num), field("10", num), field("2", num), field("o", opt(str), true), field("u", opt(num)), field("n", opt(num, "null"))])
    const literal = object(N, [["z", n], ["10", n], ["2", n], ["o", s], ["u", n], ["n", n]])
    const shape = jsonStringifyShape(ref(N), false, literal, types)
    expect(shape).toEqual({
      k: "object",
      record: ref(N),
      members: [
        { key: "2", value: { k: "num" }, omitNone: false },
        { key: "10", value: { k: "num" }, omitNone: false },
        { key: "z", value: { k: "num" }, omitNone: false },
        { key: "o", value: { k: "str" }, omitNone: true },
        { key: "u", value: { k: "num" }, omitNone: true },
        { key: "n", value: { k: "nullable", some: { k: "num" } }, omitNone: false },
      ],
    })
    // `01`, `-1`, `1.5` and 2^32 - 1 are not array indices: they keep their spelled position
    const K = "t:a.ts#K"
    records.set(K, ["b", "01", "4294967295", "-1", "1.5", "4294967294", "0"].map((name) => field(name, num)))
    const keys = jsonStringifyShape(ref(K), false, object(K, ["b", "01", "4294967295", "-1", "1.5", "4294967294", "0"].map((name) => [name, n] as const)), types)
    expect(typeof keys === "object" && keys.k === "object" ? keys.members.map((m) => m.key) : keys).toEqual(["0", "4294967294", "b", "01", "4294967295", "-1", "1.5"])
    // declaration order for a value that is never serialized
    const absent = jsonStringifyShape(ref(N), false, "absent", types)
    expect(typeof absent === "object" && absent.k === "object" ? absent.members.map((m) => m.key) : absent).toEqual(["2", "10", "z", "o", "u", "n"])
  })

  it("each field a record cannot serialize is named", () => {
    const check = (fields: ReturnType<typeof field>[], value: TsirExpr = n) => {
      const D = `t:a.ts#D${fields.map((f) => f.name).join("")}${records.size}`
      records.set(D, fields)
      return stringify(ref(D), object(D, fields.map((f) => [f.name, value] as const)))
    }
    expect(check([field("\uD800", num)])).toBe('refused: a record key with a lone surrogate ("\\ud800")')
    expect(check([field("\uDC00x", num)])).toBe('refused: a record key with a lone surrogate ("\\udc00x")')
    expect(check([field("😀", num)])).toBe("JSON.stringify")
    expect(check([field("u", undef)])).toBe('refused: a field "u" that is always `undefined`')
    expect(check([field("v", voidT)])).toBe('refused: a field "v" that is always `undefined`')
    expect(check([field("b", opt(num, "both"))])).toBe('refused: a field "b" that may be both `null` and `undefined`')
    expect(check([field("o", opt(num, "null"), true)])).toBe('refused: an optional field "o" whose type is a nullable or aliased option')
    expect(check([field("o", opt(num), true)])).toBe("JSON.stringify")
    const alias = ref("t:a.ts#MaybeN")
    const D2 = "t:a.ts#Aliased"
    records.set(D2, [field("o", alias, true)])
    const aliasing: TypeResolver = { ...types, resolve: (t) => (t === alias ? opt(num) : t), declares: (t) => t.k === "ref" && t !== alias }
    expect(stringify(ref(D2), object(D2, [["o", n]]), aliasing)).toBe('refused: an optional field "o" whose type is a nullable or aliased option')
    // the field's value is serialized as a top-level value of its payload type
    expect(check([field("m", map(str, num))])).toBe("refused: a `map` value (only numbers, strings, booleans, null, string enums, records, arrays and tuples of them are modelled)")
    expect(check([field("x", num)], e("local", num, { name: "x" }))).toBe("JSON.stringify")
  })

  it("nested records: a literal at every level, one key order across an array's literals, no recursion through an absent value", async () => {
    const { jsonStringifyShape } = await import("../src/builtins/forms.ts")
    const P = "t:a.ts#P"
    records.set(P, [field("inner", recordType), field("list", arr(recordType))])
    const inner = object(R, [["a", n], ["b", s]])
    const swapped = object(R, [["b", s], ["a", n]])
    expect(stringify(ref(P), object(P, [["inner", inner], ["list", array(arr(recordType), [inner, inner])]]))).toBe("JSON.stringify")
    expect(stringify(ref(P), object(P, [["inner", inner], ["list", array(arr(recordType), [inner, swapped])]]))).toBe(
      "refused: an array of records whose literals list their keys in different orders (one encoder serializes every element)",
    )
    expect(stringify(ref(P), object(P, [["inner", e("local", recordType, { name: "r" })], ["list", array(arr(recordType), [])]]))).toMatch(/^refused: a record value that is not an object literal/)
    // an empty array literal has no element to read the order from: it is never serialized
    expect(stringify(ref(P), object(P, [["inner", inner], ["list", array(arr(recordType), [])]]))).toBe("JSON.stringify")
    // an array built otherwise, or with a spread item, is unknown
    expect(stringify(ref(P), object(P, [["inner", inner], ["list", e("local", arr(recordType), { name: "xs" })]]))).toMatch(/^refused: a record value that is not an object literal/)
    const spreadList = e("array", arr(recordType), { items: [{ k: "spread", value: e("local", arr(recordType), { name: "xs" }) }] })
    expect(stringify(ref(P), object(P, [["inner", inner], ["list", spreadList]]))).toMatch(/^refused: a record value that is not an object literal/)
    // an array item that fails names its own reason
    expect(stringify(arr(map(str, num)), array(arr(map(str, num)), [e("local", map(str, num), { name: "m" })]))).toMatch(/^refused: a `map` value/)
    // tuples read their items position by position, when the literal has exactly one plain item per element
    expect(stringify(tuple(recordType, num), array(tuple(recordType, num), [inner, n]))).toBe("JSON.stringify")
    expect(stringify(tuple(recordType, num), array(tuple(recordType, num), [inner]))).toMatch(/^refused: a record value that is not an object literal/)
    expect(stringify(tuple(recordType), e("array", tuple(recordType), { items: [{ k: "spread", value: inner }] }))).toMatch(/^refused: a record value that is not an object literal/)
    expect(stringify(tuple(recordType), e("local", tuple(recordType), { name: "t" }))).toMatch(/^refused: a record value that is not an object literal/)
    // a recursive record needs an encoder for the absent `next` too: refused, however the literal is built
    const L = "t:a.ts#L"
    records.set(L, [field("next", opt(ref(L), "null"))])
    expect(stringify(ref(L), object(L, [["next", e("lit", nul, { value: null })]]))).toBe("refused: a recursive record that is never serialized")
    expect(stringify(ref(L), object(L, [["next", object(L, [["next", e("lit", nul, { value: null })]])]]))).toBe("refused: a recursive record that is never serialized")
    expect(jsonStringifyShape(ref(L), false, "absent", types)).toBe("a recursive record that is never serialized")
    expect(stringify(arr(ref(L)), array(arr(ref(L)), []))).toBe("refused: a recursive record that is never serialized")
    expect(stringify(tuple(ref(L)), e("lit", nul, { value: null }))).toMatch(/^refused: a record value that is not an object literal/)
    // a nullable record whose value is `undefined` is absent too
    expect(stringify(opt(recordType, "null"), e("lit", undef, { value: null }))).toBe("JSON.stringify")
    // a nested null literal witness of a nullable record field
    const Q = "t:a.ts#Q"
    records.set(Q, [field("r", opt(recordType, "null"))])
    expect(stringify(ref(Q), object(Q, [["r", e("lit", nul, { value: null })]]))).toBe("JSON.stringify")
    expect(stringify(ref(Q), object(Q, [["r", inner]]))).toBe("JSON.stringify")
    expect(stringify(ref(Q), object(Q, [["r", e("local", opt(recordType, "null"), { name: "r" })]]))).toMatch(/^refused: a record value that is not an object literal/)
    expect(jsonStringifyShape(ref(Q), false, object(Q, [["r", inner]]), types)).toEqual({
      k: "object",
      record: ref(Q),
      members: [{ key: "r", value: { k: "nullable", some: { k: "object", record: recordType, members: [{ key: "a", value: { k: "num" }, omitNone: false }, { key: "b", value: { k: "str" }, omitNone: false }] } }, omitNone: false }],
    })
  })

  it("the element shapes: an undefined element serializes as null, a nullable payload keeps its own shape", async () => {
    const { jsonStringifyShape, jsonStringifyRejection } = await import("../src/builtins/forms.ts")
    expect(jsonStringifyShape(arr(undef), false, "unknown", identity)).toEqual({ k: "array", elem: { k: "nil" } })
    expect(jsonStringifyShape(arr(opt(num)), false, "unknown", identity)).toEqual({ k: "array", elem: { k: "nullable", some: { k: "num" } } })
    expect(jsonStringifyShape(tuple(lit("a"), lit(1), lit(false), lit(null)), false, "unknown", identity)).toEqual({ k: "tuple", elems: [{ k: "str" }, { k: "num" }, { k: "bool" }, { k: "nil" }], type: tuple(lit("a"), lit(1), lit(false), lit(null)) })
    expect(jsonStringifyShape(nul, false, "unknown", identity)).toEqual({ k: "nil" })
    expect(jsonStringifyRejection(num, false)).toBeUndefined()
    expect(jsonStringifyRejection(recordType, false)).toBe("a value of a named type that is not a record (a union told apart by a tag, or a type the model does not resolve)")
    expect(jsonStringifyRejection(undef, true)).toBeUndefined()
    // an alias is followed
    const alias = ref("t:a.ts#A")
    expect(jsonStringifyRejection(alias, false, "unknown", { resolve: (t) => (t === alias ? arr(num) : t) })).toBeUndefined()
  })
})

describe("the row's own result and the derivation from TSIR alone (T-P2-63)", () => {
  it("ownResultOf: only the listed instance rows have one", () => {
    const own = (owner: string, member: string, placement: "instance" | "static" = "instance") => ownResultOf({ owner, member, placement })
    for (const [owner, member] of [["Array", "find"], ["Array", "findLast"], ["Array", "at"], ["Array", "pop"], ["Array", "shift"], ["String", "at"], ["Map", "get"], ["WeakMap", "get"]]) expect(own(owner!, member!), `${owner}#${member}`).toBe("option")
    for (const member of ["reduce", "reduceRight"]) expect(own("Array", member)).toBe("seed")
    expect(own("Array", "find", "static")).toBe("plain")
    expect(own("Array", "map")).toBe("plain")
    expect(own("Set", "get")).toBe("plain")
  })

  it("memberResultOf: option rows answer the chain type, reduce its accumulator, every other row the payload", () => {
    const at = { ref: { owner: "Array", member: "at", placement: "instance" as const } }
    const reduce = { ref: { owner: "Array", member: "reduce", placement: "instance" as const } }
    const mapRow = { ref: { owner: "Array", member: "map", placement: "instance" as const } }
    expect(memberResultOf(at, arr(num), [num], opt(num))).toEqual(opt(num))
    expect(memberResultOf(reduce, arr(num), [fn([opt(num), num], num), num], opt(num))).toEqual(opt(num))
    // a callback without parameters does not name the accumulator (T-P6-261): the chain's type says it, with `undefined` where the start or an answer has it
    expect(memberResultOf(reduce, arr(num), [fn([], num), lit(0)], opt(num))).toEqual(num)
    expect(memberResultOf(reduce, arr(num), [fn([], opt(num)), num], opt(num))).toEqual(opt(num))
    expect(memberResultOf(reduce, arr(num), [fn([], num), undef], opt(num))).toEqual(opt(num))
    expect(memberResultOf(reduce, arr(num), [fn([], num), { k: "null" }], opt(num))).toEqual(opt(num))
    expect(memberResultOf(reduce, arr(num), [fn([], num), num], num)).toEqual(num)
    expect(memberResultOf(reduce, arr(num), [num, str], opt(num))).toEqual(str)
    expect(memberResultOf(reduce, arr(num), [], opt(num))).toEqual(num)
    expect(memberResultOf(reduce, arr(num), [fn([str, num], str)], opt(num))).toEqual(str)
    expect(memberResultOf(mapRow, arr(num), [], opt(arr(num)))).toEqual(arr(num))
    expect(memberResultOf(mapRow, arr(num), [], voidT)).toEqual(voidT)
    // the chain type and the callback are read through the resolver
    const alias = ref("t:a.ts#A")
    expect(memberResultOf(mapRow, arr(num), [], alias, { resolve: (t) => (t === alias ? opt(str) : t) })).toEqual(str)
    expect(memberResultOf(mapRow, arr(num), [], alias)).toEqual(alias)
    const cb = ref("t:a.ts#Cb")
    expect(memberResultOf(reduce, arr(num), [cb, num], opt(str), { resolve: (t) => (t === cb ? fn([bool, num], bool) : t) })).toEqual(bool)
  })

  it("deriveLibCallForm: no form for a non-ES model; a chain's payload receiver is selected against the member's own result", () => {
    const span = { file: "a.ts", start: 0, end: 0, line: 1, column: 1 }
    const local = (type: TsirType): TsirExpr => ({ k: "local", name: "x", type, span }) as unknown as TsirExpr
    const call = (model: string, receiver: TsirExpr | null, args: readonly TsirExpr[], type: TsirType) => ({ k: "libCall", model, form: null, receiver, args, type, span }) as unknown as Extract<TsirExpr, { k: "libCall" }>
    expect(deriveLibCallForm(call("pkg:effect/Effect#map", null, [], num), identity)).toBeUndefined()
    expect(deriveLibCallForm(call("lib:es/Array#prototype.at", local(arr(num)), [local(num)], opt(num)), identity)).toMatchObject({ k: "form", form: { id: "Array.at" } })
    expect(deriveLibCallForm(call("lib:es/Array#prototype.at", local(opt(arr(num))), [local(num)], opt(num)), identity)).toMatchObject({ k: "form", form: { id: "Array.at" } })
    expect(deriveLibCallForm(call("lib:es/Array#prototype.slice", local(opt(arr(num))), [], opt(arr(num))), identity)).toMatchObject({ k: "form", form: { id: "Array.slice" } })
    expect(deriveLibCallForm(call("lib:es/Array#prototype.slice", local(opt(arr(num))), [], unmapped), identity)).toMatchObject({ k: "unmodelled" })
    expect(deriveLibCallForm(call("lib:es/Array#prototype.slice", local(opt(num)), [], opt(arr(num))), identity)).toEqual({ k: "unmodelled", reason: "the receiver is not an array value" })
    expect(deriveLibCallForm(call("lib:es/Math#floor", null, [local(num)], num), identity)).toMatchObject({ k: "form", form: { id: "Math.floor" } })
    // the receiver's option is seen through the resolver
    const alias = ref("t:a.ts#A")
    expect(deriveLibCallForm(call("lib:es/Array#prototype.slice", local(alias), [], opt(arr(num))), { resolve: (t) => (t === alias ? opt(arr(num)) : t) })).toMatchObject({ k: "form", form: { id: "Array.slice" } })
    // the argument expressions reach JSON.stringify's literal judgement
    const R = "t:a.ts#R"
    const types: TypeResolver = { resolve: (t) => t, fields: (t) => (t.k === "ref" && t.decl === R ? [{ name: "a", type: num, optional: false, readonly: false }] : undefined) }
    const literal = { k: "object", decl: R, fields: [{ name: "a", value: local(num) }], type: ref(R), span } as unknown as TsirExpr
    expect(deriveLibCallForm(call("lib:es/JSON#stringify", null, [literal], str), types)).toMatchObject({ k: "form", form: { id: "JSON.stringify" } })
    const payloadCall = call("lib:es/JSON#stringify", local(opt(str)), [literal], opt(str))
    expect(deriveLibCallForm(payloadCall, types)).toMatchObject({ k: "form", form: { id: "JSON.stringify" } })
  })

  it("libCallThrows: unknown for a non-ES model or no recorded form, the form's throws otherwise", () => {
    const call = (model: string, form: FormId | null) => ({ k: "libCall", model, form, receiver: null, args: [], type: num }) as unknown as Extract<TsirExpr, { k: "libCall" }>
    expect(libCallThrows(call("pkg:effect/Effect#map", "Math.floor"))).toBe("unknown")
    expect(libCallThrows(call("lib:es/Math#floor", null))).toBe("unknown")
    expect(libCallThrows(call("lib:es/Math#floor", "Math.floor"))).toBeNull()
  })

  it("declResolver: aliases followed, declarations told apart from unknown ids, enums and records recognised", () => {
    const span = { file: "a.ts", start: 0, end: 0, line: 1, column: 1 }
    const decls = new Map<string, TsirTypeDecl>([
      ["t:a.ts#A", { k: "alias", id: "t:a.ts#A", name: "A", params: [], target: ref("t:a.ts#R"), span } as unknown as TsirTypeDecl],
      ["t:a.ts#R", { k: "record", id: "t:a.ts#R", name: "R", params: [], fields: [{ name: "a", type: num, optional: false, readonly: false }], span } as unknown as TsirTypeDecl],
      ["t:a.ts#E", { k: "enum", id: "t:a.ts#E", name: "E", members: [], span } as unknown as TsirTypeDecl],
      ["t:a.ts#N", { k: "alias", id: "t:a.ts#N", name: "N", params: [], target: num, span } as unknown as TsirTypeDecl],
    ])
    for (const table of [decls as unknown as DeclTable, { resolve: (id: string) => decls.get(id) } as unknown as DeclTable]) {
      const r = declResolver(table)
      expect(r.resolve(ref("t:a.ts#A"))).toEqual(ref("t:a.ts#R"))
      expect(r.resolve(ref("t:a.ts#N"))).toEqual(num)
      expect(r.declares!(ref("t:a.ts#A"))).toBe(true)
      expect(r.declares!(ref("t:a.ts#E"))).toBe(true)
      expect(r.declares!(ref("t:a.ts#Missing"))).toBe(false)
      expect(r.declares!(num)).toBe(false)
      expect(r.enumerates!(ref("t:a.ts#E"))).toBe(true)
      expect(r.enumerates!(ref("t:a.ts#R"))).toBe(false)
      expect(r.enumerates!(str)).toBe(false)
      expect(r.fields!(ref("t:a.ts#A"))).toEqual([{ name: "a", type: num, optional: false, readonly: false }])
      expect(r.fields!(ref("t:a.ts#E"))).toBeUndefined()
      expect(r.fields!(num)).toBeUndefined()
    }
  })
})
