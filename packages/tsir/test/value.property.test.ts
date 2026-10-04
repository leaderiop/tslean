import * as fc from "fast-check"
import { describe, expect, it } from "vitest"

import { fromJson, isCanonical, toJson, TslValueError } from "../src/value.ts"
import type { TslValue } from "../src/value.ts"
import { REJECTS } from "./value-cases.ts"

// The wire laws of tsl-value/0 (spec 009 §6, D-04 Decision 2), 2000 cases each:
//   P1   fromJson(toJson(v)) ≡ v                 (structural; envelopes kept)
//   P2   toJson(fromJson(j)) is byte-equal to j  for every canonical j
//   P2'  every entry of the shared reject list throws TslValueError
const RUNS = 2000

const STRINGS: fc.Arbitrary<string> = fc.oneof(
  fc.constantFrom("NaN", "+Inf", "-Inf", "", "\u0000", "a\ud800", "\ud800", "\udc00", "\udc00\ud800", "😀", "a😀b", "\ud83d", "x\ude00y"),
  fc.string({ unit: "grapheme", maxLength: 6 }),
  fc.string({ unit: "binary", maxLength: 6 }),
)

const INTS: fc.Arbitrary<string> = fc.bigInt({ min: -(2n ** 80n), max: 2n ** 80n }).map((n) => n.toString())

/** A value with no `ref`/`shared`; `maxRef > 0` also allows `{ref: i}`, i < maxRef. */
const valueArb = (maxRef: number): fc.Arbitrary<TslValue> => {
  const leaf: fc.Arbitrary<TslValue>[] = [
    INTS.map((digits): TslValue => ({ k: "int", digits })),
    fc.constant<TslValue>({ k: "negZero" }),
    fc.string({ maxLength: 8 }).map((decimal): TslValue => ({ k: "frac", decimal })),
    fc.constant<TslValue>({ k: "nan" }),
    fc.constant<TslValue>({ k: "posInf" }),
    fc.constant<TslValue>({ k: "negInf" }),
    fc.boolean().map((value): TslValue => ({ k: "bool", value })),
    fc.constant<TslValue>({ k: "undef" }),
    STRINGS.map((value): TslValue => ({ k: "str", value })),
  ]
  if (maxRef > 0) leaf.push(fc.integer({ min: 0, max: maxRef - 1 }).map((slot): TslValue => ({ k: "ref", slot })))
  return fc.letrec<{ v: TslValue }>((tie) => ({
    v: fc.oneof(
      { depthSize: "small", maxDepth: 3 },
      ...leaf,
      fc.array(tie("v"), { maxLength: 3 }).map((items): TslValue => ({ k: "arr", items })),
      fc.array(fc.tuple(STRINGS, tie("v")), { maxLength: 3 }).map((fields): TslValue => ({ k: "rec", fields })),
      fc.array(fc.tuple(tie("v"), tie("v")), { maxLength: 3 }).map((entries): TslValue => ({ k: "map", entries })),
      fc.array(tie("v"), { maxLength: 3 }).map((values): TslValue => ({ k: "set", values })),
      fc.tuple(STRINGS, tie("v")).map(([tag, value]): TslValue => ({ k: "variant", tag, value })),
    ),
  })).v
}

/** A `{shared}` envelope whose slot i only references slots < i. */
const sharedArb: fc.Arbitrary<TslValue> = fc.integer({ min: 0, max: 4 }).chain((n) => {
  const slots = Array.from({ length: n }, (_, i) => valueArb(i))
  return fc.tuple(fc.tuple(...(slots as [fc.Arbitrary<TslValue>])).map((xs) => xs as TslValue[]), valueArb(n)).map(
    ([ss, root]): TslValue => ({ k: "shared", slots: n === 0 ? [] : ss, root }),
  )
})

const tslValue: fc.Arbitrary<TslValue> = fc.oneof({ weight: 4, arbitrary: valueArb(0) }, { weight: 1, arbitrary: sharedArb })

describe("tsl-value/0 wire laws", () => {
  it("P1: fromJson(toJson(v)) ≡ v", () => {
    fc.assert(
      fc.property(tslValue, (v) => {
        expect(fromJson(toJson(v))).toEqual(v)
      }),
      { numRuns: RUNS },
    )
  })

  it("P2: toJson(fromJson(j)) is byte-equal to j for every canonical j", () => {
    fc.assert(
      fc.property(tslValue, (v) => {
        const j = toJson(v)
        expect(isCanonical(j)).toBe(true)
        expect(JSON.stringify(toJson(fromJson(j)))).toBe(JSON.stringify(j))
      }),
      { numRuns: RUNS },
    )
  })

  it("P2 on arbitrary JSON: fromJson only ever throws TslValueError, and a canonical document round-trips", () => {
    fc.assert(
      fc.property(fc.jsonValue(), (j) => {
        let decoded: TslValue
        try {
          decoded = fromJson(j)
        } catch (e) {
          expect(e).toBeInstanceOf(TslValueError)
          expect(isCanonical(j)).toBe(false)
          return
        }
        if (isCanonical(j)) expect(JSON.stringify(toJson(decoded))).toBe(JSON.stringify(j))
      }),
      { numRuns: RUNS },
    )
  })

  it("P2': every entry of the shared reject list throws TslValueError", () => {
    for (const r of REJECTS) expect(() => fromJson(r), JSON.stringify(r)).toThrow(TslValueError)
  })
})
