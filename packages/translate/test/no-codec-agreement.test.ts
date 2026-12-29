import { describe, expect, it } from "vitest"
import type { TsirStmt, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { FORM_REFUSALS, UNKNOWN_TYPE } from "@ts-lean/tsir"
import { DATE_VALUE_TYPE, REGEXP_VALUE_TYPE } from "@ts-lean/tsir/builtins"
import { DATE_THROWN, EFFECT_NO_CODEC, NULL_THROWN, REGEXP_NO_CODEC, UNKNOWN_NO_CODEC, UNKNOWN_THROWN } from "../src/codec.ts"
import type { OracleCallback } from "../src/oracle.ts"
import { translate } from "../src/translation.ts"
import { EFFECT_MODEL, NEVER_MODEL } from "../src/types.ts"
import { functionOf, moduleOf } from "./support/translate-one.ts"

/* T-TRK-55 (C04.2, D-04 decision 4): one owner (`noCodecReason`) decides that a type has no tsl-value/0 codec because
 * it holds a carrier the wire cannot encode. Each row puts one carrier, alone and inside another type, at the four
 * positions that ask: an oracle parameter, an oracle result, a value thrown under the opaque error carrier, and a
 * record field (through the oracle and through a throw). All four give the same verdict and the same reason. */

const PATH = "p.ts"
const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const span = { file: PATH, start: 0, end: 0, line: 1, column: 1 }
const lib = (model: string, args: readonly TsirType[]): TsirType => ({ k: "lib", model, args }) as unknown as TsirType
const NEVER = lib(NEVER_MODEL, [])
const arrayOf = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: true }) as TsirType
const tupleOf = (...elems: readonly TsirType[]): TsirType => ({ k: "tuple", elems, readonly: true }) as TsirType
const setOf = (elem: TsirType): TsirType => ({ k: "set", elem }) as TsirType
const mapOf = (key: TsirType, value: TsirType): TsirType => ({ k: "map", key, value }) as TsirType
const fnOf = (params: readonly TsirType[], result: TsirType, throws: TsirType | null): TsirType => ({ k: "fn", params, result, throws }) as TsirType
const RECORD = `t:${PATH}#Holder`
const HOLDER = { k: "ref", decl: RECORD } as unknown as TsirType
const holder = (types: readonly TsirType[]): TsirTypeDecl =>
  ({ k: "record", id: RECORD, name: "Holder", exact: true, fields: types.map((type, i) => ({ name: `f${i}`, type, optional: false, readonly: false })) }) as never

/** `throw x` of a parameter `x: type` under the declared thrown type `type`, then `return 0`. */
const throwing = (name: string, type: TsirType) =>
  functionOf(PATH, name, {
    params: { x: type }, result: NUM, throws: type,
    body: [{ k: "throw", value: { k: "var", ref: "l:x", type, span } }, { k: "return", value: { k: "lit", value: 0, type: NUM, span } }] as unknown as readonly TsirStmt[],
  })

interface Verdicts {
  readonly parameter: string | null
  readonly result: string | null
  /** The `TSL-E509` detail of the function that throws the value, or `null` when it is emitted. */
  readonly thrown: string | null
}

/** A parameter that is itself a function has an entry (T-P6-610): a request holds its answers. What it gives must have a codec, as before. What it takes
 * and what it throws need none: an argument without a codec decides nothing, and the function that is handed in never throws. */
const ANSWERED: ReadonlySet<string> = new Set(["a function's parameter", "a function's thrown type"])

/** The refusal of `type` at each position, `null` where it is encoded. */
function verdicts(type: TsirType, types: readonly TsirTypeDecl[] = []): Verdicts & { readonly text: string; readonly takes?: OracleCallback["takes"] | undefined } {
  const translation = translate([moduleOf(PATH, {
    types,
    functions: [
      functionOf(PATH, "take", { params: { x: type }, result: NUM, body: [{ k: "return", value: { k: "lit", value: 0, type: NUM, span } }] as never }),
      // Its body only throws a string, so nothing but the result's type can refuse the entry.
      functionOf(PATH, "give", { result: type, throws: STR, body: [{ k: "throw", value: { k: "lit", value: "x", type: STR, span } }] as never }),
      throwing("raise", type),
    ],
  })])
  const oracle = new Map(translation.oracle.map((e) => [e.name, e.refused]))
  const raise = translation.declarations.get(`v:${PATH}#raise`)!
  if (raise.status !== "emitted") expect(raise.code).toBe("TSL-E509")
  return {
    parameter: oracle.get("take")!,
    result: oracle.get("give")!,
    thrown: raise.status === "emitted" ? null : raise.detail,
    text: translation.files[translation.modules.get(PATH)!.file]!,
    // Of a parameter that is a function: the types of its arguments, `null` for one without a codec.
    takes: translation.oracle.find((e) => e.name === "take")!.callbacks?.[0]!.takes,
  }
}

const everywhere = (why: string | null): Verdicts => ({ parameter: why, result: why, thrown: why })

/** The reason a record field reports: the carrier's own. */
const fieldReason = (field: string, why: string): string => `the field \`${field}\` holds ${why}`

/** Every position of a value's type that can hold a carrier (T-P6-146: the element of a set and the key of a map included). */
const HOLDERS: readonly (readonly [string, (type: TsirType) => TsirType])[] = [
  ["an array's element", arrayOf],
  ["a tuple's component", (type) => tupleOf(NUM, type)],
  ["an option", (type) => ({ k: "option", some: type, none: "undef" }) as TsirType],
  ["a set's element", setOf],
  ["a map's key", (type) => mapOf(type, NUM)],
  ["a map's value", (type) => mapOf(STR, type)],
  ["a library type argument", (type) => lib("pkg:some/Lib#Value", [type])],
]
/** The positions of a function type. The form refuses a function by itself, so in a record field its own reason wins. */
const FN_HOLDERS: typeof HOLDERS = [
  ["a function's parameter", (type) => fnOf([NUM, type], NUM, null)],
  ["a function's result", (type) => fnOf([], type, null)],
  ["a function's thrown type", (type) => fnOf([], NUM, type)],
]

const EFFECT = lib(EFFECT_MODEL, [NUM, NEVER, NEVER])
const CARRIERS: readonly { readonly name: string; readonly type: TsirType; readonly why: string; readonly field: string; readonly run?: true }[] = [
  // A value typed `unknown` has a form (T-P6-412, its own rows below), but not where no codec reaches it.
  { name: "a set of unknown", type: setOf(UNKNOWN_TYPE), why: UNKNOWN_NO_CODEC, field: UNKNOWN_NO_CODEC },
  { name: "RegExp", type: REGEXP_VALUE_TYPE, why: REGEXP_NO_CODEC, field: REGEXP_NO_CODEC },
  { name: "Effect", type: EFFECT, why: EFFECT_NO_CODEC, field: EFFECT_NO_CODEC, run: true },
  { name: "Effect Option", type: lib("pkg:effect/Option#Option", [NUM]), why: EFFECT_NO_CODEC, field: EFFECT_NO_CODEC },
  { name: "Effect Result", type: lib("pkg:effect/Result#Result", [NUM, STR]), why: EFFECT_NO_CODEC, field: EFFECT_NO_CODEC },
]

describe("no tsl-value/0 codec: one verdict and one reason at every position (T-TRK-55)", () => {
  for (const { name, type, why, field, run } of CARRIERS) {
    it(`${name}: parameter, result and thrown value`, () => {
      const { text: _alone, ...alone } = verdicts(type)
      // An Effect result is the one position that is no value: the oracle answers its run (EL-COMP-009 §7.6).
      expect(alone).toEqual({ ...everywhere(why), ...(run === true ? { result: null } : {}) })
    })

    for (const [position, inside] of [...HOLDERS, ...FN_HOLDERS]) {
      it(`${name}: inside ${position}`, () => {
        const { text: _text, takes, ...got } = verdicts(inside(type))
        expect(got).toEqual(ANSWERED.has(position) ? { ...everywhere(why), parameter: null } : everywhere(why))
        // The report says that the argument is not compared (`notComparedOf`).
        if (position === "a function's parameter") expect(takes).toEqual([NUM, null])
      })
    }

    it(`${name}: a record field, on the oracle path and on the throw path`, () => {
      const reason = fieldReason("f1", field)
      // The record inside an array: thrown alone, a declared record is its own error type and is never encoded.
      for (const shape of [type, ...HOLDERS.map(([, inside]) => inside(type))]) {
        const { text, ...got } = verdicts(arrayOf(HOLDER), [holder([NUM, shape])])
        expect(text).toContain(`-- no codec for Holder: ${reason}`)
        expect(got).toEqual(everywhere(FORM_REFUSALS.noCodec("Holder", reason)))
      }
    })
  }

  it("two carriers in one value: the order is a set of unknown, RegExp, Effect at every position", () => {
    for (const [i, first] of CARRIERS.entries()) {
      for (const second of CARRIERS.slice(i + 1)) {
        const label = `${first.name} before ${second.name}`
        const { text: _text, ...pair } = verdicts(tupleOf(second.type, first.type))
        expect(pair, label).toEqual(everywhere(first.why))
        // Fields in the opposite order; two carriers of one reason (the Effect ones) name the first field.
        const at = first.why === second.why ? "f0" : "f1"
        const { text } = verdicts(NUM, [holder([second.type, first.type])])
        expect(text, label).toContain(`-- no codec for Holder: ${fieldReason(at, first.field)}`)
      }
    }
  })

  it("the carrier is asked about before the form: its reason wins over a refusal of `ValueCodec.form`", () => {
    // A tuple whose first element the form refuses (`bigint`) and whose second holds the carrier.
    const bigint = { k: "bigint" } as TsirType
    for (const { name, type, why } of CARRIERS) {
      const { text: _text, ...got } = verdicts(tupleOf(bigint, type))
      expect(got, name).toEqual(everywhere(why))
      // A declaration the form itself refuses reports the form's reason, at every position alike.
      const { text: _record, ...record } = verdicts(arrayOf(HOLDER), [holder([bigint, type])])
      expect(record, name).toEqual(everywhere(FORM_REFUSALS.noCodec("Holder", `field f0: ${FORM_REFUSALS.bigint}`)))
    }
  })

  describe("a value typed `unknown` (T-P6-412): encoded where a type says it is one, refused where none does", () => {
    const REACHED = new Set(["an array's element", "a tuple's component", "an option", "a map's value"])
    for (const [position, inside] of [["alone", (type: TsirType) => type] as const, ...HOLDERS, ...FN_HOLDERS]) {
      const reached = position === "alone" || REACHED.has(position)
      it(position, () => {
        const { text: _text, takes: _takes, ...got } = verdicts(inside(UNKNOWN_TYPE))
        // A function that is handed in may also give one: its answers are values of the request.
        const answered = position.startsWith("a function's ")
        expect(got).toEqual(reached ? { parameter: null, result: null, thrown: UNKNOWN_THROWN } : { ...everywhere(UNKNOWN_NO_CODEC), ...(answered ? { parameter: null } : {}) })
      })
    }

    it("in a record field", () => {
      for (const [position, inside] of [["alone", (type: TsirType) => type] as const, ...HOLDERS]) {
        const { text, ...got } = verdicts(arrayOf(HOLDER), [holder([NUM, inside(UNKNOWN_TYPE)])])
        const reached = position === "alone" || REACHED.has(position)
        expect(text.includes("-- no codec for Holder"), position).toBe(!reached)
        expect(got, position).toEqual(reached ? { parameter: null, result: null, thrown: UNKNOWN_THROWN } : everywhere(FORM_REFUSALS.noCodec("Holder", fieldReason("f1", UNKNOWN_NO_CODEC))))
      }
    })

    it("beside a carrier that has none, or a type with no form: that one's reason", () => {
      for (const { name, type, why } of CARRIERS) expect(verdicts(tupleOf(UNKNOWN_TYPE, type)), name).toMatchObject(everywhere(why))
      expect(verdicts(tupleOf(UNKNOWN_TYPE, { k: "bigint" } as TsirType))).toMatchObject(everywhere(FORM_REFUSALS.bigint))
    })
  })

  // An option of an option has no Lean type at all (`TSL-E500`): the front end writes `T | null | undefined` as one option.
  describe("a `Date` and `null` (T-P6-632): encoded where a type names them, refused where a value is thrown and no type does", () => {
    const VALUES: readonly (readonly [string, TsirType, string])[] = [["Date", DATE_VALUE_TYPE, DATE_THROWN], ["null", { k: "null" }, NULL_THROWN], ["T | null", { k: "option", some: NUM, none: "null" }, NULL_THROWN]]
    const REACHED = new Set(["an array's element", "a tuple's component", "an option", "a map's value"])
    for (const [name, type, why] of VALUES) {
      it(name, () => {
        for (const [position, inside] of [["alone", (t: TsirType) => t] as const, ...HOLDERS.filter(([p]) => REACHED.has(p) && !(p === "an option" && type.k === "option"))]) {
          const { text: _text, ...got } = verdicts(inside(type))
          expect(got, position).toEqual({ parameter: null, result: null, thrown: why })
          const { text, ...field } = verdicts(arrayOf(HOLDER), [holder([NUM, inside(type)])])
          expect(text, position).not.toContain("-- no codec for Holder")
          expect(field, position).toEqual({ parameter: null, result: null, thrown: why })
        }
      })
    }
  })

  it("a type that holds none of them keeps the form's own verdict at every position", () => {
    const opaque = { k: "opaque", origin: { k: "lib", name: "es/Error" } } as unknown as TsirType
    for (const type of [NUM, arrayOf(STR), setOf(STR), mapOf(STR, NUM), opaque, lib("pkg:some/Lib#Value", [NUM])]) {
      const { text: _text, ...got } = verdicts(type)
      expect(got, JSON.stringify(type)).toEqual(everywhere(null))
    }
    const { text: _text, ...big } = verdicts({ k: "bigint" } as TsirType)
    expect(big).toEqual(everywhere(FORM_REFUSALS.bigint))
    // A function type that throws nothing (`throws: null`) and holds no carrier.
    const { text: _fn, takes, ...fn } = verdicts(fnOf([NUM], NUM, null))
    expect(fn).toEqual({ ...everywhere(FORM_REFUSALS.fn), parameter: null })
    expect(takes).toEqual([NUM])
    // Inside another value a function has no form, at a parameter as elsewhere.
    const { text: _list, ...list } = verdicts(arrayOf(fnOf([NUM], NUM, null)))
    expect(list).toEqual(everywhere(FORM_REFUSALS.fn))
  })
})
