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
  isCanonical,
  resolveShared,
  toJson,
  TslValueError,
} from "../src/value.ts"
import type { TslValue } from "../src/value.ts"
import {
  CASES,
  GOLDEN_DOCUMENT,
  GOLDEN_PATH,
  LEAN_MIRROR_DOCUMENT,
  LEAN_MIRROR_PATH,
  REJECTS,
  renderLeanMirror,
} from "./value-cases.ts"

describe("tsl-value/0 golden corpus", () => {
  it("decodes every canonical encoding and re-encodes it identically (P1, P2)", () => {
    for (const c of CASES) {
      expect(isCanonical(c.json), c.name).toBe(true)
      const decoded = fromJson(c.json)
      expect(decoded, c.name).toEqual(c.value)
      expect(toJson(decoded), c.name).toEqual(c.json)
      expect(toJson(c.value), c.name).toEqual(c.json)
    }
  })

  it("resolves the {shared} envelope to the root the Lean decoder returns", () => {
    const shared = CASES.find((c) => c.name === "shared_slots")!
    expect(toJson(resolveShared(fromJson(shared.json)))).toEqual(JSON.parse(shared.leanEncode!))
  })

  it("rejects every entry of the shared reject list with a TslValueError", () => {
    for (const r of REJECTS) {
      expect(() => fromJson(r), JSON.stringify(r)).toThrow(TslValueError)
      expect(isCanonical(r), JSON.stringify(r)).toBe(false)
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
  it("detects lone surrogates; the string stays one `str`, only the wire form is {utf16}", () => {
    const lone = "a\uD800b"
    expect(hasLoneSurrogate(lone)).toBe(true)
    const encoded = encodeString(lone)
    expect(encoded).toEqual({ k: "str", value: lone })
    expect(toJson(encoded)).toEqual({ utf16: [97, 0xd800, 98] })
    expect(fromJson(toJson(encoded))).toEqual(encoded)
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
    expect(() => fromJson({ int: "12a" })).toThrow(/canonical digits/)
    expect(() => fromJson({ utf16: [70000] })).toThrow(/0xFFFF/)
  })

  it("rejects forward and out-of-range shared references", () => {
    expect(() =>
      fromJson({ shared: { slots: [{ rec: [["v", { ref: 1 }]] }], root: { ref: 0 } } }),
    ).toThrow(/forward or out-of-range/)
  })

  it("keeps {ref}s unsubstituted in a decoded envelope", () => {
    const env = fromJson({ shared: { slots: [{ int: "9" }], root: { arr: [{ ref: 0 }] } } })
    expect(env).toEqual({
      k: "shared",
      slots: [{ k: "int", digits: "9" }],
      root: { k: "arr", items: [{ k: "ref", slot: 0 }] },
    })
    expect(resolveShared(env)).toEqual({ k: "arr", items: [{ k: "int", digits: "9" }] })
    expect(decodeValue(env, null)).toEqual([9])
  })
})

// D-04 "Stricter decoders reject a committed artifact": every tsl-value the
// repository commits must decode under the strict `fromJson`.
describe("committed tsl-value artifacts decode strictly", () => {
  const REPORTS = new URL("../../../.reports/tsl/drt/", import.meta.url)
  /** Every array stored under an `input` key, anywhere in a report. */
  const inputs = (node: unknown, out: unknown[] = []): unknown[] => {
    if (Array.isArray(node)) node.forEach((x) => inputs(x, out))
    else if (typeof node === "object" && node !== null) {
      for (const [k, v] of Object.entries(node)) {
        if (k === "input" && Array.isArray(v)) out.push(...v)
        else inputs(v, out)
      }
    }
    return out
  }

  it("decodes every golden case", () => {
    const golden = JSON.parse(readFileSync(GOLDEN_PATH, "utf8")) as { cases: { name: string; json: unknown }[] }
    expect(golden.cases.length).toBeGreaterThan(0)
    for (const c of golden.cases) expect(() => fromJson(c.json), c.name).not.toThrow()
  })

  for (const name of ["pr", "nightly", "divergences"]) {
    it(`decodes every input of .reports/tsl/drt/${name}.json`, () => {
      const report: unknown = JSON.parse(readFileSync(new URL(`${name}.json`, REPORTS), "utf8"))
      for (const raw of inputs(report)) {
        let v: TslValue | undefined
        expect(() => { v = fromJson(raw) }, JSON.stringify(raw)).not.toThrow()
        expect(v).toBeDefined()
      }
    })
  }
})
