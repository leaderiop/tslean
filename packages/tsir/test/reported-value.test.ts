import { createHash } from "node:crypto"
import { describe, expect, it } from "vitest"
import { REPORTED_CHARS, cutText, reportedData, reportedJson, reportedRequest, reportedText, reportedValue, valueText } from "../src/reported-value.ts"
import { fromJson, isCanonical, resolveShared, toJson, type TslValue } from "../src/value.ts"
import { below } from "../../../tests/support/random.ts"

// T-P6-448: a counterexample of `analyze` had each part of its input written out, and nine functions with a parameter of 15 levels ended the
// run with "Invalid string length" and no report.

const int = (n: number): TslValue => ({ k: "int", digits: String(n) })
const str = (value: string): TslValue => ({ k: "str", value })
const rec = (...fields: [string, TslValue][]): TslValue => ({ k: "rec", fields })
const arr = (...items: TslValue[]): TslValue => ({ k: "arr", items })
/** A record of `levels` that holds the next one twice, each part an object of its own. */
const doubled = (levels: number, leaf: () => TslValue = () => rec(["v", int(0)])): TslValue => (levels === 0 ? leaf() : rec(["a", doubled(levels - 1, leaf)], ["b", doubled(levels - 1, leaf)]))
const sha = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex")
const depthOf = (json: unknown): number => (typeof json === "object" && json !== null ? 1 + Math.max(0, ...Object.values(json).map(depthOf)) : 0)

describe("reportedValue", () => {
  it("a small value is written as it is, also with equal parts", () => {
    for (const v of [int(1), doubled(5), arr(str("a longer text"), str("a longer text")), rec()]) expect(reportedJson(v)).toEqual(toJson(v))
  })

  it("a large one has each equal part once, is a canonical value, and reads back whole", () => {
    const v = doubled(12)
    const json = reportedJson(v)
    expect(Object.keys(json as object)).toEqual(["shared"])
    expect(isCanonical(json)).toBe(true)
    expect(toJson(resolveShared(fromJson(json)))).toEqual(toJson(v))
    expect(JSON.stringify(json).length).toBeLessThan(700)
    expect(valueText(fromJson(reportedJson(doubled(8))))).toBe(
      "{a: part7, b: part7} where part7 = {a: part6, b: part6}, part6 = {a: part5, b: part5}, part5 = {a: part4, b: part4}, part4 = {a: part3, b: part3}, part3 = {a: part2, b: part2}, part2 = {a: part1, b: part1}, part1 = {a: part0, b: part0}, part0 = {v: 0}",
    )
  })

  it("a part of every kind can be the equal one, and values that differ stay apart", () => {
    const long = "a text that is long enough"
    const kinds: TslValue[] = [
      str(long), arr(int(1), int(2), int(3)), rec(["v", str("1")]), rec(["w", str("1")]), rec(["v", int(1)]), { k: "set", values: [int(1), int(2)] },
      { k: "map", entries: [[str(long), arr(int(1), int(2), int(3))]] }, { k: "variant", tag: "some", value: str(long) }, { k: "variant", tag: "ok", value: str(long) },
      { k: "negZero" }, int(0), { k: "nan" }, str("NaN"), str("\ud800 and more text"), { k: "undef" }, { k: "null" }, { k: "bool", value: true }, str("true"),
    ]
    const v = arr(...Array.from({ length: 30 }, () => kinds).flat())
    const json = reportedJson(v)
    expect(isCanonical(json)).toBe(true)
    expect(toJson(resolveShared(fromJson(json)))).toEqual(toJson(v))
    // What is hardly longer than its name is written again.
    expect(JSON.stringify((json as { shared: { slots: unknown[] } }).shared.slots)).not.toMatch(/^\[\{"undef"|,\{"undef":true\},\{/)
  })

  it("random values read back whole", () => {
    const next = below(7)
    const cases = new Set<string>()
    const random = (levels: number): TslValue => {
      const parts = (): TslValue[] => Array.from({ length: next(4) }, () => random(levels - 1))
      switch (levels === 0 ? next(3) : 3 + next(4)) {
        case 0: return int(next(3))
        case 1: return str("x".repeat(next(20)))
        case 2: return { k: "bool", value: next(2) === 0 }
        case 3: return arr(...parts())
        case 4: return rec(...parts().map((p, i): [string, TslValue] => [`f${i}`, p]))
        case 5: return { k: "map", entries: parts().map((p) => [int(next(3)), p] as const) }
        default: return { k: "variant", tag: `t${next(2)}`, value: random(levels - 1) }
      }
    }
    let shared = 0
    for (let i = 0; i < 300; i += 1) {
      const v = arr(...Array.from({ length: 8 }, () => random(5)))
      cases.add(JSON.stringify(toJson(v)))
      const json = reportedJson(v, 1e9)
      expect(isCanonical(json)).toBe(true)
      expect(toJson(resolveShared(fromJson(json)))).toEqual(toJson(v))
      if (Object.hasOwn(json as object, "shared")) shared += 1
    }
    expect(shared).toBeGreaterThan(50)
    expect(cases.size).toBe(300)
  })

  it("no list of the report is deep: a chain of 2,000 records has a part for every 16", () => {
    let v = rec(["v", int(0)])
    for (let i = 0; i < 2000; i += 1) v = rec(["next", v], ["i", int(i)])
    const json = reportedJson(v, 1e9)
    expect(depthOf(json)).toBeLessThan(60)
    expect(JSON.stringify(toJson(resolveShared(fromJson(json))))).toBe(JSON.stringify(toJson(v)))
  })

  it("a chain of 100 records is small by its parts, and is not deep in the report either", () => {
    let v = rec(["v", int(0)])
    for (let i = 0; i < 90; i += 1) v = rec(["next", v])
    expect(depthOf(reportedJson(v))).toBeLessThan(60)
    expect(toJson(resolveShared(fromJson(reportedJson(v))))).toEqual(toJson(v))
  })

  it("a part that has a slot already and stands written out, too, gets one slot", () => {
    const part = (): TslValue => arr(...Array.from({ length: 150 }, (_, i) => int(i)))
    expect(reportedJson({ k: "shared", slots: [part()], root: arr({ k: "ref", slot: 0 }, part()) })).toEqual({ shared: { slots: [toJson(part())], root: { arr: [{ ref: 0 }, { ref: 0 }] } } })
  })

  it("a value that is shared already is read at each part once: 100 levels end at once", () => {
    const slots: TslValue[] = [rec(["v", int(0)])]
    for (let i = 0; i < 100; i += 1) slots.push(rec(["a", { k: "ref", slot: i }], ["b", { k: "ref", slot: i }]))
    const v: TslValue = { k: "shared", slots, root: { k: "ref", slot: 100 } }
    expect(JSON.stringify(reportedJson(v)).length).toBeLessThan(6000)
  })

  it("a value of many parts is written in a time that grows with their number", () => {
    const began = performance.now()
    let n = 0
    expect(reportedValue(doubled(15, () => rec(["v", int((n += 1))])))).toHaveProperty("cut.written", REPORTED_CHARS)
    expect(performance.now() - began).toBeLessThan(5000)
    expect(reportedValue({ k: "arr", items: Array.from({ length: 200_000 }, (_, i) => int(i)) })).toHaveProperty("cut")
  })

  it("what is still too long is cut, says how much, and is no value for a decoder", () => {
    const v = arr(...Array.from({ length: 1000 }, (_, i) => int(i)))
    const cut = reportedJson(v, 50)
    expect(cut).toEqual({ cut: { begins: valueText(v).slice(0, 50), written: 50, of: valueText(v).length, sha256: sha(JSON.stringify(toJson(v))) } })
    expect(() => fromJson(cut)).toThrow(/this value was cut when the report was written, .*cannot be run/)
    expect(() => fromJson({ arr: [{ int: "1" }, cut] })).toThrow(/cannot be run/)
    // The hash does not depend on whether the value came with shared parts.
    const long = arr(...Array.from({ length: 300 }, () => v))
    expect(reportedJson({ k: "shared", slots: [v], root: arr(...Array.from({ length: 300 }, (): TslValue => ({ k: "ref", slot: 0 }))) }, 50)).toEqual(reportedJson(long, 50))
    // The text counts, so a value is not cut for the longer names of its JSON.
    expect(reportedJson(v, valueText(v).length)).toEqual(toJson(v))
    expect(reportedJson(v, valueText(v).length - 1)).toHaveProperty("cut.written", valueText(v).length - 1)
    expect(reportedJson(str("ab"), 3)).toEqual({ cut: { begins: '"ab', written: 3, of: 4, sha256: sha('"ab"') } })
  })

  it("a small value that comes with shared parts is written, and cut, as the same value written out", () => {
    const part = str("a".repeat(150))
    const [came, out] = [{ k: "shared", slots: [part], root: arr({ k: "ref", slot: 0 }, { k: "ref", slot: 0 }) } as TslValue, arr(part, part)]
    expect(reportedJson(came)).toEqual(toJson(out))
    expect(reportedJson(came, 100)).toEqual(reportedJson(out, 100))
  })

  it("two values of one length that begin alike do not look equal, in the report and on stdout", () => {
    const one = (last: string): TslValue => str("a".repeat(500) + last)
    const [x, y] = [reportedValue(one("x"), 100), reportedValue(one("y"), 100)]
    if ("whole" in x || "whole" in y) throw new Error("not cut")
    expect({ ...x.cut, sha256: "" }).toEqual({ ...y.cut, sha256: "" })
    expect(x).not.toEqual(y)
    expect(cutText(x)).not.toBe(cutText(y))
    expect(reportedText("a".repeat(500) + "x", 100)).not.toBe(reportedText("a".repeat(500) + "y", 100))
    // The hash is of the value and not of its text: these two have one text.
    const [a, b] = [rec(["p", one("x")], ["q", int(1)]), rec([`p: ${JSON.stringify("a".repeat(500) + "x")}, q`, int(1)])]
    expect(valueText(a)).toBe(valueText(b))
    expect(reportedJson(a, 100)).not.toEqual(reportedJson(b, 100))
  })
})

describe("texts, data and request lines", () => {
  it("a text is cut at its limit, and never inside a pair of surrogates", () => {
    expect(reportedText("abc", 3)).toBe("abc")
    expect(reportedText("abcd", 3)).toBe(`abc… (cut: 3 of 4 characters, sha256 ${sha("abcd").slice(0, 16)})`)
    expect(reportedText("ab\u{1f600}cd", 3)).toBe(`ab… (cut: 2 of 6 characters, sha256 ${sha("ab\u{1f600}cd").slice(0, 16)})`)
    expect(reportedText("abcd", 0)).toBe(`… (cut: 0 of 4 characters, sha256 ${sha("abcd").slice(0, 16)})`)
    expect(reportedData({ a: [1] }, 9)).toEqual({ a: [1] })
    expect(reportedData({ a: [1] }, 8)).toEqual({ cut: { begins: '{"a":[1]', written: 8, of: 9, sha256: sha('{"a":[1]}') } })
  })

  it("a long request has the same arguments, each equal part once, so the oracle can be asked again", () => {
    const line = JSON.stringify({ fn: "v:m.ts#f", args: [toJson(doubled(12)), { int: "1" }] })
    const short = JSON.parse(reportedRequest(line)) as { fn: string; args: unknown[] }
    expect(line.length).toBeGreaterThan(REPORTED_CHARS)
    expect({ ...short, args: short.args.map((a) => toJson(resolveShared(fromJson(a)))) }).toEqual(JSON.parse(line))
    // The script of a service is no tsl-value.
    const script = { services: { Clock: [{ int: 1 }] } }
    expect(JSON.parse(reportedRequest(JSON.stringify({ fn: "f", args: [toJson(doubled(12)), script] })))).toMatchObject({ args: [{}, script] })
    expect(reportedRequest('{"fn":"f","args":[]}')).toBe('{"fn":"f","args":[]}')
  })
})
