import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

import {
  decodeNumber,
  decodeValue,
  encodeKey,
  encodeNumber,
  encodeString,
  encodeValue,
  hasLoneSurrogate,
  fromJson,
  toJson,
} from "../src/value.ts"
import {
  CASES,
  GOLDEN_DOCUMENT,
  GOLDEN_PATH,
  LEAN_MIRROR_DOCUMENT,
  LEAN_MIRROR_PATH,
  renderLeanMirror,
} from "./value-cases.ts"

describe("tsl-value/0 golden corpus", () => {
  it("decodes every canonical encoding and re-encodes it identically", () => {
    for (const c of CASES) {
      const decoded = fromJson(c.json)
      if (c.leanEncode === undefined) {
        expect(toJson(decoded), c.name).toEqual(c.json)
        expect(decoded, c.name).toEqual(c.value)
        if (c.encodedFrom !== undefined) expect(toJson(c.encodedFrom), c.name).toEqual(c.json)
      } else {
        // `{shared}` decodes to its resolved root; re-encoding is stable
        // (second-order identity) rather than reproducing the envelope.
        const reencoded = toJson(decoded)
        expect(reencoded, c.name).not.toEqual(c.json)
        expect(toJson(fromJson(reencoded)), c.name).toEqual(reencoded)
      }
    }
  })

  it("keeps the committed golden file current", () => {
    expect(readFileSync(GOLDEN_PATH, "utf8")).toBe(GOLDEN_DOCUMENT)
  })

  it("keeps the committed Lean mirror current", () => {
    expect(readFileSync(LEAN_MIRROR_PATH, "utf8")).toBe(renderLeanMirror(CASES))
  })
})

describe("tsl-value/0 number encoding", () => {
  it("keeps negative zero, fractions, NaN and the infinities distinct", () => {
    expect(encodeNumber(-0)).toEqual({ k: "negZero" })
    expect(Object.is(decodeNumber({ k: "negZero" }), -0)).toBe(true)
    expect(encodeNumber(1.5)).toEqual({ k: "frac", decimal: "1.5" })
    expect(decodeNumber({ k: "frac", decimal: "1.5" })).toBe(1.5)
    expect(encodeNumber(NaN)).toEqual({ k: "nan" })
    expect(decodeNumber({ k: "nan" })).toBeNaN()
    expect(encodeNumber(Infinity)).toEqual({ k: "posInf" })
    expect(encodeNumber(-Infinity)).toEqual({ k: "negInf" })
  })

  it("keeps large integral doubles exact as digit strings", () => {
    const big = 2 ** 70
    expect(encodeNumber(big)).toEqual({ k: "int", digits: BigInt(big).toString() })
    expect(decodeNumber({ k: "int", digits: BigInt(big).toString() })).toBe(big)
  })
})

describe("tsl-value/0 string encoding", () => {
  it("detects lone surrogates and switches to the utf16 unit-array form", () => {
    const lone = "a\uD800b"
    expect(hasLoneSurrogate(lone)).toBe(true)
    const encoded = encodeString(lone)
    expect(encoded.k).toBe("utf16")
    if (encoded.k !== "utf16") throw new Error("unreachable")
    expect(encoded.units).toEqual([97, 0xd800, 98])
    const roundTrip = fromJson(toJson(encoded))
    expect(roundTrip.k).toBe("utf16")
  })

  it("keeps ordinary strings in the plain JSON string form", () => {
    expect(encodeString("héllo → 😀")).toEqual({ k: "str", value: "héllo → 😀" })
  })

  it("round-trips strings spelled like the number sentinels (T-P4-12)", () => {
    for (const s of ["NaN", "+Inf", "-Inf"]) {
      const roundTripped = decodeValue(fromJson(toJson(encodeValue(s, { k: "str" }))), null)
      expect(roundTripped, s).toBe(s)
    }
    // The number sentinels still decode as numbers, not strings.
    expect(decodeNumber(fromJson(toJson(encodeNumber(NaN))))).toBeNaN()
    expect(decodeNumber(fromJson(toJson(encodeNumber(Infinity))))).toBe(Infinity)
    expect(decodeNumber(fromJson(toJson(encodeNumber(-Infinity))))).toBe(-Infinity)
  })
})

describe("tsl-value/0 structure", () => {
  it("keeps record declaration order and absent optionals distinct from undefined", () => {
    const decl = {
      k: "record",
      id: "t:demo#User",
      name: "User",
      fields: [
        { name: "a", type: { k: "num" }, optional: false },
        { name: "b", type: { k: "num" }, optional: true },
      ],
      exact: true,
    } as const
    const ctx = { resolve: (id: string) => (id === decl.id ? decl : undefined) }
    const ty = { k: "ref", decl: decl.id } as const
    const full = encodeValue({ a: 1, b: 2 }, ty, ctx)
    expect(full).toEqual({
      k: "rec",
      fields: [["a", { k: "int", digits: "1" }], ["b", { k: "int", digits: "2" }]],
    })
    const absent = encodeValue({ a: 1 }, ty, ctx)
    expect(absent).toEqual({ k: "rec", fields: [["a", { k: "int", digits: "1" }]] })
  })

  it("encodes map and set keys as primitive values in insertion order", () => {
    expect(encodeKey(-0)).toEqual({ k: "negZero" })
    expect(encodeKey("k")).toEqual({ k: "str", value: "k" })
    expect(encodeKey(true)).toEqual({ k: "bool", value: true })
  })

  it("rejects unmodeled JSON shapes", () => {
    expect(() => fromJson(null)).toThrow(/not a tsl-value/)
    expect(() => fromJson(7)).toThrow(/not a tsl-value/)
    expect(() => fromJson([1])).toThrow(/not a tsl-value/)
    expect(() => fromJson({ int: "1", negZero: true })).toThrow(/exactly one key/)
    expect(() => fromJson({ bogus: true })).toThrow(/unknown tag/)
    expect(() => fromJson({ int: "12a" })).toThrow(/digits/)
    expect(() => fromJson({ utf16: [70000] })).toThrow(/0xFFFF/)
  })

  it("rejects forward and out-of-range shared references", () => {
    expect(() =>
      fromJson({ shared: { slots: [{ rec: [["v", { ref: 1 }]] }], root: { ref: 0 } } }),
    ).toThrow(/forward or out-of-range/)
  })
})
