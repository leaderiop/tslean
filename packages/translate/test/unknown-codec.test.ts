import { describe, expect, it } from "vitest"
import type { TsirStmt, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { fractionText, UNKNOWN_TYPE, toJson, typeTable, valueCodec } from "@ts-lean/tsir"
import { leanUnknown, shownUnknown } from "../../drt/test/unknown-lean.ts"
import { UNKNOWN_NO_CODEC, UNKNOWN_THROWN } from "../src/codec.ts"
import { translate } from "../src/translation.ts"
import { lean } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { functionOf, moduleOf } from "./support/translate-one.ts"

/* T-P6-412: the Lean codec of `TsLean.Unknown` (`encUnknown`, `decUnknown`) reads and writes what `ValueCodec` does in TypeScript, a
 * row per kind of value, in the real compiler; and the translator uses it wherever a value typed `unknown` has a form. */

const own = (...entries: readonly (readonly [string, unknown])[]): unknown => Object.fromEntries(entries)
const VALUES: readonly unknown[] = [
  undefined, null, true, false, 0, -0, 3, -(2 ** 60), 0.5, -0.1, Number.NaN, Infinity, -Infinity, "", "a", "NaN", "\uD800", "😀",
  [], [[undefined], null, [[]]], {}, { a: { b: [1, "x"] }, c: undefined }, own(["__proto__", { a: 1 }]), { constructor: 1, toString: null },
  own(["b", 1], ["10", 2], ["2", 3]), { "\uDC00": [{}] },
]
const codec = valueCodec(typeTable(new Map() as never))
const wire = (json: unknown): string => JSON.stringify(JSON.stringify(json))
/** The wire form of a value, and what Lean writes for it: -0 is `int 0` in the model, and a fraction is written as the exact value of its double. */
const asLean = (json: unknown): unknown => JSON.parse(JSON.stringify(json), (_k, v: unknown) => (v !== null && typeof v === "object" && "negZero" in v ? { int: "0" } : v !== null && typeof v === "object" && "frac" in v ? { frac: fractionText(Number(v.frac)) } : v))

describe("the Lean codec of a value typed `unknown` (T-P6-412)", () => {
  it("decodes what Node writes to the carrier, and encodes the carrier to what Node writes", { timeout: 600000 }, async () => {
    const decoded = (json: unknown): string => `(match TsLean.TslValue.fromJsonString ${wire(json)} with | some v => (match TsLean.Oracle.decUnknown v with | .ok u => some u | .error _ => none) | none => none)`
    const rows = VALUES.flatMap((v) => {
      const json = toJson(codec.encode(v, UNKNOWN_TYPE))
      return [
        `-- ${shownUnknown(v)}`,
        `#guard ${decoded(json)} == some ${leanUnknown(v)}`,
        `#guard (TsLean.TslValue.toJson (TsLean.Oracle.encUnknown ${leanUnknown(v)})).compress == ${wire(asLean(json))}`,
      ]
    })
    // No value typed `unknown`: a record, a `Set`, a variant (the outermost and an inner one), a key that is no string, a key twice.
    const refused = [{ rec: [["a", true]] }, { arr: [{ set: ["a"] }] }, { map: [["a", { variant: ["A", true] }]] }, { map: [[{ int: "1" }, true]] }, { map: [["a", true], ["a", true]] }]
    for (const json of refused) rows.push(`#guard (TsLean.TslValue.fromJsonString ${wire(json)}).isSome`, `#guard ${decoded(json)} == none`)
    // `other` answers a form no `unknown` value of Node has, with the `typeof` tag.
    for (const tag of ["object", "function", "symbol", "bigint"]) {
      const json = { variant: ["TsLean.Unknown.other", tag] }
      rows.push(`#guard (TsLean.TslValue.toJson (TsLean.Oracle.encUnknown (TsLean.Unknown.other TsLean.UnknownTag.${tag}))).compress == ${wire(json)}`, `#guard ${decoded(json)} == none`)
    }
    const result = await lean(`import TsLean\nimport TsLean.Oracle\n\n${rows.join("\n")}\n`, { name: "UnknownCodecProbe", buildTargets: ["TsLean", "TsLean.Oracle"] })
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a wrong value is rejected by the same probe", { timeout: 600000 }, async () => {
    const result = await lean(`import TsLean\nimport TsLean.Oracle\n\n#guard TsLean.TslValue.toJson (TsLean.Oracle.encUnknown TsLean.Unknown.null) == TsLean.TslValue.toJson (TsLean.Oracle.encUnknown TsLean.Unknown.undef)\n`, { name: "UnknownCodecControl", buildTargets: ["TsLean", "TsLean.Oracle"] })
    expectRejected(result, FALSE_GUARD, { times: 1 })
  })
})

const PATH = "p.ts"
const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const O = "TsLean.Oracle"
const span = { file: PATH, start: 0, end: 0, line: 1, column: 1 }
const ref = (name: string): TsirType => ({ k: "ref", decl: `t:${PATH}#${name}` }) as unknown as TsirType
const record = (name: string, fields: readonly (readonly [string, TsirType, boolean?])[]): TsirTypeDecl =>
  ({ k: "record", id: `t:${PATH}#${name}`, name, exact: true, fields: fields.map(([n, type, optional]) => ({ name: n, type, optional: optional === true, readonly: true })) }) as never
const union = (name: string, tags: readonly string[]): TsirTypeDecl =>
  ({ k: "union", id: `t:${PATH}#${name}`, name, tagField: "tag", variants: tags.map((tag) => ({ tag, record: `t:${PATH}#${tag}` })) }) as never
const TYPES = [record("Holder", [["value", UNKNOWN_TYPE], ["more", UNKNOWN_TYPE, true]]), record("Outer", [["held", { k: "array", elem: ref("Holder"), readonly: true } as TsirType]]), record("Plain", [["n", NUM]]), union("Has", ["Holder", "Plain"]), union("HasNot", ["Plain"])]

/** The module file, the oracle of `take(x: type)`, and the verdict on `throw x` under the opaque error carrier. */
function emitted(type: TsirType) {
  const translation = translate([moduleOf(PATH, {
    types: TYPES,
    functions: [
      functionOf(PATH, "take", { params: { x: type }, result: NUM, body: [{ k: "return", value: { k: "lit", value: 0, type: NUM, span } }] as never }),
      functionOf(PATH, "raise", { params: { x: type }, result: NUM, throws: { k: "array", elem: STR, readonly: true } as TsirType, body: [{ k: "throw", value: { k: "var", ref: "l:x", type, span } }] as unknown as readonly TsirStmt[] }),
    ],
  })])
  const raise = translation.declarations.get(`v:${PATH}#raise`)!
  return {
    text: translation.files[translation.modules.get(PATH)!.file]!,
    refused: translation.oracle.find((e) => e.name === "take")!.refused,
    oracle: Object.entries(translation.files).find(([file]) => file.endsWith("P/Oracle.lean"))![1],
    thrown: raise.status === "emitted" ? null : `${raise.code} ${raise.detail}`,
  }
}

describe("where the translator uses it", () => {
  it.each<readonly [string, TsirType, string]>([
    ["alone", UNKNOWN_TYPE, `${O}.decUnknown a0`],
    ["in a list", { k: "array", elem: UNKNOWN_TYPE, readonly: true } as TsirType, `(${O}.decList ${O}.decUnknown) a0`],
    ["in a tuple", { k: "tuple", elems: [NUM, UNKNOWN_TYPE], readonly: true } as TsirType, `(${O}.decTuple 2 (${O}.decTupCons ${O}.decNum (${O}.decTupLast ${O}.decUnknown))) a0`],
    ["in an option", { k: "option", some: UNKNOWN_TYPE, none: "undef" } as TsirType, `(${O}.decOption ${O}.decUnknown) a0`],
    ["in a dictionary", { k: "map", key: STR, value: UNKNOWN_TYPE, plain: true } as TsirType, `(${O}.decMap ${O}.KeyKind.str ${O}.decUnknown) a0`],
    ["in a record", ref("Holder"), "Codec.dec_"],
    ["in a record of a record", ref("Outer"), "Codec.dec_"],
    ["in a union", ref("Has"), "Codec.dec_"],
  ])("%s: an argument is decoded, and the same value thrown under the opaque carrier is refused", (_name, type, decoder) => {
    const { refused, oracle, thrown } = emitted(type)
    expect(refused).toBeNull()
    expect(oracle).toContain(decoder)
    expect(thrown).toBe(`TSL-E509 ${UNKNOWN_THROWN}`)
  })

  it.each<readonly [string, TsirType]>([
    ["an element of a set", { k: "set", elem: UNKNOWN_TYPE } as TsirType],
    ["a key of a map", { k: "map", key: UNKNOWN_TYPE, value: NUM } as TsirType],
    ["a key of a map in a list", { k: "array", elem: { k: "map", key: UNKNOWN_TYPE, value: NUM }, readonly: true } as TsirType],
    ["a set as a map's value", { k: "map", key: STR, value: { k: "set", elem: UNKNOWN_TYPE } } as TsirType],
    ["an argument of a library type", { k: "lib", model: "pkg:some/Lib#Value", args: [UNKNOWN_TYPE] } as unknown as TsirType],
    ["the result of a function in a list", { k: "array", elem: { k: "fn", params: [], result: UNKNOWN_TYPE, throws: null }, readonly: true } as TsirType],
  ])("%s has no codec, by name", (_name, type) => {
    expect(emitted(type)).toMatchObject({ refused: UNKNOWN_NO_CODEC, thrown: `TSL-E509 ${UNKNOWN_NO_CODEC}` })
  })

  it("a parameter that is a function that gives one: a request holds its answer (T-P6-610), and the function itself has no codec where it is thrown", () => {
    const { refused, oracle, thrown } = emitted({ k: "fn", params: [], result: UNKNOWN_TYPE, throws: null } as TsirType)
    expect(refused).toBeNull()
    expect(oracle).toContain(`${O}.decUnknown a0`)
    expect(thrown).toBe(`TSL-E509 ${UNKNOWN_NO_CODEC}`)
  })

  it("a record and a union that hold one have the typed codec and no structural encoder", () => {
    const { text } = emitted(NUM)
    expect(text).not.toContain("no codec for")
    expect(text).toContain(`TsLean.TslValue.recV ([("value", ${O}.encUnknown x.value)] ++ ${O}.optEnc "more" ${O}.encUnknown x.more)`)
    expect(text).toContain(`${O}.optField fields "more" ${O}.decUnknown`)
    // Only the variant records' own tags make a structure: `Plain`, and the union without an `unknown`.
    expect([...text.matchAll(/def encS_(\w+)/g)].map((m) => m[1])).toEqual(["Record_Plain", "Union_HasNot"].filter((n) => text.includes(`encS_${n}`)))
    expect(text).toMatch(/encS_\w*HasNot/)
    expect(text).not.toMatch(/encS_\w*(Has |Has$|Holder|Outer)/m)
  })
})
