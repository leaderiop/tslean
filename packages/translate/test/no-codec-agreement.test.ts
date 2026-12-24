import { describe, expect, it } from "vitest"
import type { TsirStmt, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { FORM_REFUSALS, UNKNOWN_TYPE } from "@ts-lean/tsir"
import { DATE_VALUE_TYPE, REGEXP_VALUE_TYPE } from "@ts-lean/tsir/builtins"
import { DATE_NO_CODEC, EFFECT_NO_CODEC, REGEXP_NO_CODEC, UNKNOWN_NO_CODEC } from "../src/codec.ts"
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

/** The refusal of `type` at each position, `null` where it is encoded. */
function verdicts(type: TsirType, types: readonly TsirTypeDecl[] = []): Verdicts & { readonly text: string } {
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
  }
}

const everywhere = (why: string | null): Verdicts => ({ parameter: why, result: why, thrown: why })

/** The reason a record field reports: the carrier's own, `unknown` in the shorter words the corpus has carried since
 * T-P0-79 (`oracle.test.ts` pins them). */
const UNKNOWN_FIELD = "a value typed `unknown`, which has no tsl-value/0 codec (T-P0-45)"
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
  { name: "unknown", type: UNKNOWN_TYPE, why: UNKNOWN_NO_CODEC, field: UNKNOWN_FIELD },
  { name: "RegExp", type: REGEXP_VALUE_TYPE, why: REGEXP_NO_CODEC, field: REGEXP_NO_CODEC },
  { name: "Date", type: DATE_VALUE_TYPE, why: DATE_NO_CODEC, field: DATE_NO_CODEC },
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
        const { text: _text, ...got } = verdicts(inside(type))
        expect(got).toEqual(everywhere(why))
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

  it("two carriers in one value: the order is unknown, RegExp, Date, Effect at every position", () => {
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

  it("a type that holds none of them keeps the form's own verdict at every position", () => {
    const opaque = { k: "opaque", origin: { k: "lib", name: "es/Error" } } as unknown as TsirType
    for (const type of [NUM, arrayOf(STR), setOf(STR), mapOf(STR, NUM), opaque, lib("pkg:some/Lib#Value", [NUM])]) {
      const { text: _text, ...got } = verdicts(type)
      expect(got, JSON.stringify(type)).toEqual(everywhere(null))
    }
    const { text: _text, ...big } = verdicts({ k: "bigint" } as TsirType)
    expect(big).toEqual(everywhere(FORM_REFUSALS.bigint))
    // A function type that throws nothing (`throws: null`) and holds no carrier.
    const { text: _fn, ...fn } = verdicts(fnOf([NUM], NUM, null))
    expect(fn).toEqual(everywhere(FORM_REFUSALS.fn))
  })
})
