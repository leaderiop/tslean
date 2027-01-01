import { describe, expect, it } from "vitest"
import * as fc from "fast-check"
import { fractionText, fromJson, resolveShared, toJson, typeTable, UNKNOWN_TYPE, valueCodec } from "@ts-lean/tsir"
import type { TslValue, TsirType, TsirTypeDecl, TypeId } from "@ts-lean/tsir"
import { classify, compareValues, holdsUndeclared, parseLeanLine, undeclaredFields, verdictLabel } from "../src/compare.ts"
import type { CompareSignature, LeanAnswer, NodeCapture } from "../src/compare.ts"
import { caseArbitrary, functionSeed, generateCases } from "../src/run.ts"
import type { DrtFunction } from "../src/run.ts"

/* T-P4-05: the comparator and the classification (EL-COMP-009 §7.4, §8).
 * Every equivalence the spec grants is tested as equal, every JavaScript
 * difference the spec does NOT grant as a mismatch, and a battery of seeded
 * mutants of agreeing pairs must all be detected (a comparator that reports
 * agreement for any of them is wrong). */

const decls: TsirTypeDecl[] = [
  { k: "record", id: "t:m#R" as TypeId, name: "R", exact: true, fields: [
    { name: "a", type: { k: "num" }, optional: false },
    { name: "opt", type: { k: "str" }, optional: true },
    { name: "u", type: { k: "option", some: { k: "num" }, none: "undef" }, optional: false },
  ] } as unknown as TsirTypeDecl,
  { k: "record", id: "t:m#Leaf" as TypeId, name: "Leaf", exact: true, fields: [{ name: "v", type: { k: "num" }, optional: false }] } as unknown as TsirTypeDecl,
  { k: "record", id: "t:m#Node" as TypeId, name: "Node", exact: true, fields: [{ name: "kids", type: { k: "array", elem: { k: "ref", decl: "t:m#T" }, readonly: true }, optional: false }] } as unknown as TsirTypeDecl,
  { k: "union", id: "t:m#T" as TypeId, name: "T", tagField: "tag", variants: [{ tag: "leaf", record: "t:m#Leaf" }, { tag: "node", record: "t:m#Node" }] } as unknown as TsirTypeDecl,
  { k: "enum", id: "t:m#E" as TypeId, name: "E", members: ["x", "y"] } as unknown as TsirTypeDecl,
]
const types = typeTable(decls)
const codec = valueCodec(types)
const R: TsirType = { k: "ref", decl: "t:m#R" as TypeId }
const T: TsirType = { k: "ref", decl: "t:m#T" as TypeId }
const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }

const v = (json: unknown): TslValue => fromJson(json)
const eq = (node: unknown, lean: unknown, ty: TsirType | null = null) => compareValues(v(node), v(lean), ty, types)

describe("compareValues: the EL-COMP-009 equivalences (and only those)", () => {
  it("-0 equals -0 alone (§2)", () => {
    expect(eq({ negZero: true }, { negZero: true }, NUM)).toBeNull()
    expect(eq({ negZero: true }, { int: "0" }, NUM)).not.toBeNull()
    expect(eq({ int: "0" }, { negZero: true }, NUM)).not.toBeNull()
    expect(eq({ negZero: true }, { int: "1" }, NUM)).not.toBeNull()
    expect(eq({ negZero: true }, { frac: "5e-1" }, NUM)).not.toBeNull()
    expect(eq({ negZero: true }, "NaN", NUM)).not.toBeNull()
  })

  it("two fractions are equal when they are the same double (§7.4), however they are written; never an integer or a sentinel", () => {
    expect(eq({ frac: "1.5" }, { frac: "15e-1" }, NUM)).toBeNull()
    expect(eq({ frac: "-0.1" }, { frac: fractionText(-0.1) }, NUM)).toBeNull()
    expect(eq({ frac: "5e-324" }, { frac: fractionText(5e-324) }, NUM)).toBeNull()
    expect(eq({ int: "2" }, { frac: "15e-1" }, NUM)).not.toBeNull()
    expect(eq("NaN", { frac: "15e-1" }, NUM)).not.toBeNull()
    expect(eq("+Inf", { frac: "15e-1" }, NUM)).not.toBeNull()
    expect(eq({ frac: "1.5" }, { frac: "1.25" }, NUM)).not.toBeNull()
    expect(eq({ frac: "0.1" }, { frac: fractionText(-0.1) }, NUM)).not.toBeNull()
    expect(eq({ frac: String(0.1 + 0.2) }, { frac: fractionText(0.3) }, NUM)).not.toBeNull()
    expect(() => eq({ frac: "1.5" }, { frac: "" }, NUM)).toThrow("names no fraction")
  })

  it("NaN equals NaN (the same outcome), the infinities only themselves; integers are exact beyond 2^53", () => {
    expect(eq("NaN", "NaN", NUM)).toBeNull()
    expect(eq("NaN", { int: "0" }, NUM)).not.toBeNull()
    expect(eq("+Inf", "+Inf", NUM)).toBeNull()
    expect(eq("+Inf", "-Inf", NUM)).not.toBeNull()
    expect(eq({ int: "1180591620717411303424" }, { int: "1180591620717411303424" }, NUM)).toBeNull()
    expect(eq({ int: "9007199254740993" }, { int: "9007199254740992" }, NUM)).not.toBeNull()
  })

  it("an absent OPTIONAL field equals one holding undefined (§7.4); a required one never does", () => {
    expect(eq({ rec: [["a", { int: "1" }], ["u", { undef: true }]] }, { rec: [["a", { int: "1" }], ["opt", { undef: true }], ["u", { undef: true }]] }, R)).toBeNull()
    expect(eq({ rec: [["a", { int: "1" }], ["opt", { undef: true }], ["u", { undef: true }]] }, { rec: [["a", { int: "1" }], ["u", { undef: true }]] }, R)).toBeNull()
    // `u: number | undefined` is REQUIRED: absent ≠ undefined.
    expect(eq({ rec: [["a", { int: "1" }]] }, { rec: [["a", { int: "1" }], ["u", { undef: true }]] }, R)).toMatch(/\.u: field present on the Lean side only/)
    // Optional field present with a value vs absent: different.
    expect(eq({ rec: [["a", { int: "1" }], ["opt", "s"], ["u", { undef: true }]] }, { rec: [["a", { int: "1" }], ["u", { undef: true }]] }, R)).toMatch(/\.opt/)
    // Without a declared record (structural, an opaque throw): a Node field holding undefined that Lean lacks is
    // the optional-field `none` (Lean omits it); the converse, and any other one-sided field, is a mismatch.
    expect(eq({ rec: [["k", { undef: true }]] }, { rec: [] }, null)).toBeNull()
    expect(eq({ rec: [["x", { int: "1" }], ["z", { undef: true }]] }, { rec: [["x", { int: "1" }]] }, null)).toBeNull()
    expect(eq({ rec: [] }, { rec: [["k", { undef: true }]] }, null)).toMatch(/\.k: field present on the Lean side only/)
    expect(eq({ rec: [["k", { int: "1" }]] }, { rec: [] }, null)).toMatch(/\.k: field present on the Node side only/)
    expect(eq({ rec: [["k", { int: "1" }], ["z", { undef: true }]] }, { rec: [["k", { int: "2" }]] }, null)).toMatch(/\.k: number/)
    // present on both sides, undefined vs a value: still a mismatch
    expect(eq({ rec: [["k", { undef: true }]] }, { rec: [["k", { int: "1" }]] }, null)).not.toBeNull()
  })

  it("undeclared, duplicate and missing record fields are mismatches; field ORDER is not (both sides emit declaration order)", () => {
    expect(eq({ rec: [["a", { int: "1" }], ["u", { undef: true }], ["zz", true]] }, { rec: [["a", { int: "1" }], ["u", { undef: true }]] }, R)).toMatch(/not declared/)
    expect(eq({ rec: [["a", { int: "1" }], ["a", { int: "1" }], ["u", { undef: true }]] }, { rec: [["a", { int: "1" }], ["u", { undef: true }]] }, R)).toMatch(/duplicate/)
    expect(eq({ rec: [["u", { undef: true }], ["a", { int: "1" }]] }, { rec: [["a", { int: "1" }], ["u", { undef: true }]] }, R)).toBeNull()
  })

  it("strings compare by UTF-16 code unit: plain and {utf16} forms of one string are equal; a lone surrogate never equals U+FFFD", () => {
    expect(eq("ab", { utf16: [0x61, 0x62] }, STR)).toBeNull()
    expect(eq("😀", { utf16: [0xd83d, 0xde00] }, STR)).toBeNull()
    expect(eq({ utf16: [0xd800] }, "�", STR)).not.toBeNull()
    expect(eq({ utf16: [0xd800] }, { utf16: [0xd801] }, STR)).not.toBeNull()
    expect(eq("\u00e9", "e\u0301", STR)).not.toBeNull() // NFC vs NFD: different code units
    expect(eq("a", "ab", STR)).not.toBeNull()
  })

  it("maps and sets compare in insertion order (JavaScript iteration order is observable)", () => {
    const m = (...entries: [unknown, unknown][]) => ({ map: entries })
    expect(eq(m(["a", { int: "1" }], ["b", { int: "2" }]), m(["a", { int: "1" }], ["b", { int: "2" }]), { k: "map", key: STR, value: NUM })).toBeNull()
    expect(eq(m(["a", { int: "1" }], ["b", { int: "2" }]), m(["b", { int: "2" }], ["a", { int: "1" }]), { k: "map", key: STR, value: NUM })).not.toBeNull()
    expect(eq({ set: ["a", "b"] }, { set: ["b", "a"] }, { k: "set", elem: STR })).not.toBeNull()
    expect(eq({ set: ["a"] }, { set: ["a", "b"] }, { k: "set", elem: STR })).not.toBeNull()
  })

  it("kinds never cross: undefined, booleans, numbers, strings, arrays, variants", () => {
    expect(eq({ undef: true }, false)).not.toBeNull()
    expect(eq({ undef: true }, { int: "0" })).not.toBeNull()
    expect(eq("1", { int: "1" })).not.toBeNull()
    expect(eq(true, "true")).not.toBeNull()
    expect(eq({ arr: [] }, { set: [] })).not.toBeNull()
    expect(eq({ arr: [] }, { rec: [] })).not.toBeNull()
    expect(eq({ variant: ["leaf", { rec: [["v", { int: "1" }]] }] }, { variant: ["node", { rec: [["kids", { arr: [] }]] }] }, T)).toMatch(/variant tag/)
  })

  it("a shared envelope compares by its resolved root; an unresolved ref never agrees", () => {
    const shared = { shared: { slots: [{ arr: [{ int: "1" }] }], root: { arr: [{ ref: 0 }, { ref: 0 }] } } }
    expect(eq(shared, { arr: [{ arr: [{ int: "1" }] }, { arr: [{ int: "1" }] }] })).toBeNull()
    expect(() => resolveShared(v({ ref: 0 }))).toThrow(/unresolved/)
    expect(parseLeanLine('{"ok":{"ref":0}}').k).toBe("garbled")
  })
})

/* ---------------- mutation tests: seeded mismatches ---------------- */

/** Agreeing (type, value) pairs spanning every value form. */
const AGREEING: readonly (readonly [TsirType | null, unknown])[] = [
  [NUM, { int: "42" }],
  [NUM, { int: "-9007199254740993" }],
  [NUM, "NaN"],
  [NUM, "-Inf"],
  [NUM, { frac: "0.5" }],
  [STR, "hello"],
  [STR, { utf16: [0x61, 0xdc00, 0x62] }],
  [{ k: "bool" }, true],
  [{ k: "option", some: NUM, none: "undef" }, { undef: true }],
  [{ k: "array", elem: STR, readonly: true }, { arr: ["a", "b", "c"] }],
  [{ k: "tuple", elems: [NUM, STR], readonly: true }, { arr: [{ int: "1" }, "x"] }],
  [{ k: "map", key: STR, value: NUM }, { map: [["a", { int: "1" }], ["b", "NaN"]] }],
  [{ k: "set", elem: NUM }, { set: [{ int: "3" }, { int: "1" }] }],
  [R, { rec: [["a", { int: "1" }], ["opt", "s"], ["u", { int: "7" }]] }],
  [T, { variant: ["node", { rec: [["kids", { arr: [{ variant: ["leaf", { rec: [["v", { int: "0" }]] }] }] }]] }] }],
  [{ k: "ref", decl: "t:m#E" as TypeId }, "x"],
]

type Mutant = (x: unknown) => unknown | undefined

/** Mutation operators: each yields a value that differs in JavaScript
 * semantics from its input (or `undefined` when it does not apply). */
const MUTANTS: Readonly<Record<string, Mutant>> = {
  "int+1": (x) => mapFirst(x, (n) => (isObj(n) && "int" in n ? { int: String(BigInt(n.int as string) + 1n) } : undefined)),
  "int→frac": (x) => mapFirst(x, (n) => (isObj(n) && "int" in n ? { frac: "5e-1" } : undefined)),
  "frac→int": (x) => mapFirst(x, (n) => (isObj(n) && "frac" in n ? { int: "0" } : undefined)),
  "NaN→0": (x) => mapFirst(x, (n) => (n === "NaN" ? { int: "0" } : undefined)),
  "Inf sign": (x) => mapFirst(x, (n) => (n === "-Inf" ? "+Inf" : n === "+Inf" ? "-Inf" : undefined)),
  "bool flip": (x) => mapFirst(x, (n) => (typeof n === "boolean" ? !n : undefined)),
  "string unit": (x) => mapFirst(x, (n) => (typeof n === "string" && n !== "NaN" && n !== "+Inf" && n !== "-Inf" && n.length > 0 ? `${n}x` : undefined)),
  "lone surrogate → U+FFFD": (x) => mapFirst(x, (n) => (isObj(n) && "utf16" in n ? { utf16: (n.utf16 as number[]).map((u) => (u >= 0xd800 && u <= 0xdfff ? 0xfffd : u)) } : undefined)),
  "undef → value": (x) => mapFirst(x, (n) => (isObj(n) && "undef" in n ? { int: "0" } : undefined)),
  "drop array element": (x) => mapFirst(x, (n) => (isObj(n) && "arr" in n && (n.arr as unknown[]).length > 0 ? { arr: (n.arr as unknown[]).slice(1) } : undefined)),
  "reverse map": (x) => mapFirst(x, (n) => (isObj(n) && "map" in n && (n.map as unknown[]).length > 1 ? { map: [...(n.map as unknown[])].reverse() } : undefined)),
  "reverse set": (x) => mapFirst(x, (n) => (isObj(n) && "set" in n && (n.set as unknown[]).length > 1 ? { set: [...(n.set as unknown[])].reverse() } : undefined)),
  "drop required field": (x) => mapFirst(x, (n) => (isObj(n) && "rec" in n && (n.rec as [string, unknown][]).some(([k]) => k === "a") ? { rec: (n.rec as [string, unknown][]).filter(([k]) => k !== "a") } : undefined)),
  "drop optional field with a value": (x) => mapFirst(x, (n) => (isObj(n) && "rec" in n && (n.rec as [string, unknown][]).some(([k]) => k === "opt") ? { rec: (n.rec as [string, unknown][]).filter(([k]) => k !== "opt") } : undefined)),
  "add undeclared field": (x) => mapFirst(x, (n) => (isObj(n) && "rec" in n ? { rec: [...(n.rec as unknown[]), ["extra", true]] } : undefined)),
  "variant tag": (x) => mapFirst(x, (n) => (isObj(n) && "variant" in n ? { variant: [(n.variant as [string, unknown])[0] === "leaf" ? "node" : "leaf", (n.variant as [string, unknown])[1]] } : undefined)),
  "arr → set": (x) => mapFirst(x, (n) => (isObj(n) && "arr" in n ? { set: n.arr } : undefined)),
}

const isObj = (x: unknown): x is Record<string, unknown> => x !== null && typeof x === "object" && !Array.isArray(x)

/** Apply `f` to the first node (pre-order) where it applies. */
function mapFirst(x: unknown, f: (n: unknown) => unknown): unknown {
  const direct = f(x)
  if (direct !== undefined) return direct
  if (Array.isArray(x)) {
    for (let i = 0; i < x.length; i += 1) {
      const m = mapFirst(x[i], f)
      if (m !== undefined) return x.map((y, j) => (j === i ? m : y))
    }
    return undefined
  }
  // `{undef: true}` / `{negZero: true}` carry no payload to mutate.
  if (isObj(x) && !("undef" in x) && !("negZero" in x)) {
    for (const k of Object.keys(x)) {
      const m = mapFirst(x[k], f)
      if (m !== undefined) return { ...x, [k]: m }
    }
  }
  return undefined
}

describe("seeded comparator mutants (every one must be detected)", () => {
  it("each agreeing pair agrees with itself", () => {
    for (const [ty, value] of AGREEING) expect(eq(value, value, ty), JSON.stringify(value)).toBeNull()
  })

  it("every applicable mutant of every agreeing pair is a mismatch, on either side", () => {
    let applied = 0
    const missed: string[] = []
    for (const [ty, value] of AGREEING) {
      for (const [name, mutate] of Object.entries(MUTANTS)) {
        const mutant = mutate(value)
        if (mutant === undefined) continue
        let parsed: TslValue
        try {
          parsed = fromJson(mutant)
        } catch {
          continue
        }
        applied += 1
        if (compareValues(v(value), parsed, ty, types) === null) missed.push(`${name} (lean side) on ${JSON.stringify(value)}`)
        if (compareValues(parsed, v(value), ty, types) === null) missed.push(`${name} (node side) on ${JSON.stringify(value)}`)
      }
    }
    expect(missed).toEqual([])
    expect(applied).toBeGreaterThanOrEqual(30)
  })

  it("random pairs: two generated values compare equal exactly when their canonical encodings are equal up to the granted equivalences", () => {
    // Property over INDEPENDENT samples of each declared type: agreement iff
    // the canonical tsl-value/0 forms are equal after folding exactly the
    // §2/§7.4 equivalences that can arise between two TS-side encodings
    // (the one optional field `R.opt` absent = undefined).
    const tys: TsirType[] = [NUM, STR, R, T, { k: "map", key: STR, value: NUM }, { k: "set", elem: NUM }, { k: "array", elem: { k: "option", some: STR, none: "undef" }, readonly: true }]
    const canon = (j: unknown): string => JSON.stringify(j, (_k, x: unknown) => {
      if (isObj(x) && "rec" in x) return { rec: (x.rec as [string, unknown][]).filter(([k, y]) => !(k === "opt" && isObj(y) && "undef" in y)) }
      return x
    })
    let equalPairs = 0
    for (const ty of tys) {
      const one = caseArbitrary({ params: [ty] } as unknown as DrtFunction, codec, { strings: ["a"], numbers: [0, -0, 1] })
      fc.assert(fc.property(fc.tuple(one, one), ([[a], [b]]) => {
        const ea = codec.encode(a, ty)
        const eb = codec.encode(b, ty)
        const same = canon(toJson(ea)) === canon(toJson(eb))
        if (same) equalPairs += 1
        return (compareValues(ea, eb, ty, types) === null) === same && (compareValues(eb, ea, ty, types) === null) === same
      }), { seed: 20260930, numRuns: 400 })
    }
    // The literal pools make equal pairs common, so both directions are exercised.
    expect(equalPairs).toBeGreaterThan(100)
  })
})

/* ---------------- parsing the oracle's answers ---------------- */

describe("parseLeanLine: exactly the five §7.2 shapes", () => {
  it("parses each shape", () => {
    expect(parseLeanLine('{"ok":{"int":"3"}}')).toEqual({ k: "ok", value: { k: "int", digits: "3" } })
    expect(parseLeanLine('{"throw":"x"}')).toEqual({ k: "throw", value: { k: "str", value: "x" } })
    expect(parseLeanLine('{"fail":"nonIntegral"}')).toEqual({ k: "fail", reason: "nonIntegral" })
    expect(parseLeanLine('{"none":"external"}')).toEqual({ k: "none", reason: "external" })
    expect(parseLeanLine('{"error":"arity"}')).toEqual({ k: "error", message: "arity" })
  })

  it("anything else is garbled (a harness defect), never a value", () => {
    for (const line of ["", "ok", "null", "[]", "{}", '{"ok":1}', '{"ok":null}', '{"ok":true,"fail":"x"}', '{"fail":""}', '{"none":"maybe"}', '{"value":true}', '{"ok":{"int":"1.5"}}', '{"ok":{"int":"1","frac":""}}']) {
      expect(parseLeanLine(line).k, line).toBe("garbled")
    }
  })
})

/* ---------------- classification ---------------- */

const SIG: CompareSignature = { result: NUM, throws: "opaque", mutated: [] }
const okNode = (json: unknown, violations: string[] = []): NodeCapture => ({ k: "ok", value: v(json), post: [], violations })
const okLean = (json: unknown): LeanAnswer => ({ k: "ok", value: v(json) })
const label = (node: NodeCapture, lean: LeanAnswer, sig = SIG) => verdictLabel(classify(node, lean, sig, types))

describe("classify: four buckets, never a hidden mismatch", () => {
  it("agreement", () => {
    expect(label(okNode({ int: "1" }), okLean({ int: "1" }))).toBe("agree:ok")
    expect(label({ k: "throw", value: v("boom"), post: [], violations: [] }, { k: "throw", value: v("boom") })).toBe("agree:throw")
  })

  it("Lean outside the model is outside whatever Node did — a third bucket, not a pass", () => {
    for (const [lean, reason] of [
      [{ k: "fail", reason: "nonIntegral" }, "fail:nonIntegral"], [{ k: "fail", reason: "unsafeNumber" }, "fail:unsafeNumber"],
      [{ k: "fail", reason: "unsupported" }, "fail:unsupported"], [{ k: "fail", reason: "input:nonIntegral" }, "fail:input:nonIntegral"],
      [{ k: "none", reason: "external" }, "none:external"], [{ k: "none", reason: "divergence" }, "none:divergence"],
      [{ k: "timeout", ms: 5 }, "div?"], [{ k: "crash", detail: "x" }, "crash"],
    ] as const) {
      expect(label(okNode({ int: "1" }), lean as LeanAnswer)).toBe(`outside:${reason}`)
      expect(label({ k: "timeout", ms: 5 }, lean as LeanAnswer)).toBe(`outside:${reason}`)
    }
    expect(label({ k: "stack" }, okLean({ int: "1" }))).toBe("outside:node-stack")
    expect(label({ k: "size" }, okLean({ int: "1" }))).toBe("outside:node-size")
  })

  it("oracle request errors, protocol violations and runner errors are harness failures", () => {
    expect(label(okNode({ int: "1" }), { k: "error", message: "arity" })).toBe("harness")
    expect(label(okNode({ int: "1" }), parseLeanLine("garbage"))).toBe("harness")
    expect(label({ k: "harness", message: "cannot load module" }, okLean({ int: "1" }))).toBe("harness")
  })

  it("every outcome-pair mismatch is a divergence of its own kind", () => {
    expect(label(okNode({ int: "1" }), okLean({ int: "2" }))).toBe("divergence:ok/ok")
    expect(label({ k: "throw", value: v("a"), post: [], violations: [] }, { k: "throw", value: v("b") })).toBe("divergence:throw/throw")
    expect(label(okNode({ int: "1" }), { k: "throw", value: v({ int: "1" }) })).toBe("divergence:ok/throw")
    expect(label({ k: "throw", value: v({ int: "1" }), post: [], violations: [] }, okLean({ int: "1" }))).toBe("divergence:throw/ok")
    expect(label({ k: "timeout", ms: 5 }, okLean({ int: "1" }))).toBe("divergence:timeout/ok")
    expect(label({ k: "timeout", ms: 5 }, { k: "throw", value: v("x") })).toBe("divergence:timeout/throw")
    expect(label({ k: "unencodable", what: "result", message: "num-typed value is not a number" }, okLean({ int: "1" }))).toBe("divergence:unencodable/ok")
  })

  it("a JavaScript Error equals only the modelled error record { name, message } (T-P6-43), never a data value", () => {
    const err: NodeCapture = { k: "error", error: { ctor: "TypeError", name: "TypeError", message: "boom" }, post: [], violations: [] }
    expect(label(err, { k: "throw", value: v("boom") })).toBe("divergence:error/throw")
    expect(label(err, { k: "throw", value: v({ rec: [["name", "TypeError"], ["message", "boom"]] }) })).toBe("agree:throw")
    expect(label(err, { k: "throw", value: v({ rec: [["name", "TypeError"], ["message", "bang"]] }) })).toBe("divergence:error/throw")
    expect(label(err, okLean({ int: "1" }))).toBe("divergence:error/ok")
  })

  it("equal values with a Node-side observation the model lacks (extra field, class instance, mutation) are a shape divergence", () => {
    expect(label(okNode({ int: "1" }, ["$.b: undeclared field on the Node value"]), okLean({ int: "1" }))).toBe("divergence:shape")
    // …but a different value is reported as the value mismatch first.
    expect(label(okNode({ int: "1" }, ["x"]), okLean({ int: "2" }))).toBe("divergence:ok/ok")
  })

  it("thrown values compare at the declared thrown type; results at the result type", () => {
    const sig: CompareSignature = { result: STR, throws: R, mutated: [] }
    const thrownN: NodeCapture = { k: "throw", value: v({ rec: [["a", { int: "1" }], ["u", { undef: true }]] }), post: [], violations: [] }
    expect(label(thrownN, { k: "throw", value: v({ rec: [["a", { int: "1" }], ["opt", { undef: true }], ["u", { undef: true }]] }) }, sig)).toBe("agree:throw")
    expect(label(thrownN, { k: "throw", value: v({ rec: [["a", { int: "2" }], ["u", { undef: true }]] }) }, sig)).toBe("divergence:throw/throw")
  })
})

describe("the post-state channel: okPost / throwPost (T-RUN-06, ADR-EL-012, ADR-EL-014)", () => {
  const postOf = (line: string): readonly TslValue[] | undefined => (parseLeanLine(line) as Extract<LeanAnswer, { k: "ok" | "throw" }>).post

  it("parses okPost and throwPost into an ok / throw answer carrying the post-state, in order", () => {
    expect(parseLeanLine('{"okPost":[{"int":"3"},[{"int":"4"}]]}')).toEqual({ k: "ok", value: { k: "int", digits: "3" }, post: [{ k: "int", digits: "4" }] })
    expect(parseLeanLine('{"throwPost":["x",[{"int":"1"},true,"y"]]}')).toEqual({ k: "throw", value: { k: "str", value: "x" }, post: [{ k: "int", digits: "1" }, { k: "bool", value: true }, { k: "str", value: "y" }] })
    expect(postOf('{"okPost":[{"int":"1"},[]]}')).toEqual([]) // an empty post-state is still a post answer
    // The forward shapes are unchanged: no post at all, not an empty one.
    expect("post" in parseLeanLine('{"ok":{"int":"3"}}')).toBe(false)
    expect("post" in parseLeanLine('{"throw":"x"}')).toBe(false)
  })

  it("resolves a shared envelope in the value and in each post-state value", () => {
    const shared = '{"shared":{"slots":[{"arr":[{"int":"1"}]}],"root":{"arr":[{"ref":0},{"ref":0}]}}}'
    const a = parseLeanLine(`{"okPost":[${shared},[${shared}]]}`) as Extract<LeanAnswer, { k: "ok" }>
    expect(a.value).toEqual({ k: "arr", items: [{ k: "arr", items: [{ k: "int", digits: "1" }] }, { k: "arr", items: [{ k: "int", digits: "1" }] }] })
    expect(a.post).toEqual([a.value])
  })

  it("a malformed post payload is garbled, never a value", () => {
    const bad = [
      '{"okPost":null}', '{"okPost":1}', '{"okPost":{"int":"1"}}', '{"okPost":[]}', '{"okPost":[{"int":"1"}]}',
      '{"okPost":[{"int":"1"},[],[]]}', '{"throwPost":[{"int":"1"},{"int":"2"}]}', '{"throwPost":[{"int":"1"},"x"]}',
      '{"okPost":[{"int":"1.5"},[]]}', '{"okPost":[{"int":"1"},[{"int":"1.5"}]]}', '{"throwPost":[{"int":"1"},[true,null]]}',
      '{"okPost":[{"ref":0},[]]}', '{"okPost":[{"int":"1"},[{"ref":0}]]}',
      // exactly one key per answer (`onlyKey`): a post answer next to another key is a protocol violation
      '{"okPost":[{"int":"1"},[]],"ok":{"int":"1"}}', '{"okPost":[{"int":"1"},[]],"throwPost":[{"int":"1"},[]]}',
    ]
    for (const line of bad) expect(parseLeanLine(line).k, line).toBe("garbled")
    expect(parseLeanLine('{"okPost":[{"int":"1"}]}')).toMatchObject({ k: "garbled", problem: expect.stringContaining("[value, [post-state") })
    expect(parseLeanLine('{"okPost":[{"int":"1"},[{"int":"1.5"}]]}')).toMatchObject({ problem: expect.stringContaining("malformed tsl-value/0 payload") })
    expect(parseLeanLine('{"throwPost":[{"int":"1"},{"int":"2"}]}')).toMatchObject({ k: "garbled", problem: "the post-state of a post answer is an array" })
    expect(parseLeanLine('{"okPost":{"int":"1"}}')).toMatchObject({ k: "garbled", problem: expect.stringContaining("[value, [post-state") })
  })

  const sigOf = (...mutated: [number, TsirType][]): CompareSignature => ({ result: NUM, throws: "opaque", mutated: mutated.map(([index, type]) => ({ index, type })) })
  const SIG1 = sigOf([0, NUM])
  const okN = (post: unknown[], violations: string[] = [], value: unknown = { int: "1" }): NodeCapture => ({ k: "ok", value: v(value), post: post.map(v), violations })
  const throwN = (post: unknown[], violations: string[] = []): NodeCapture => ({ k: "throw", value: v("e"), post: post.map(v), violations })
  const okL = (post: unknown[] | undefined, value: unknown = { int: "1" }): LeanAnswer => (post === undefined ? { k: "ok", value: v(value) } : { k: "ok", value: v(value), post: post.map(v) })
  const throwL = (post: unknown[] | undefined): LeanAnswer => (post === undefined ? { k: "throw", value: v("e") } : { k: "throw", value: v("e"), post: post.map(v) })
  const detail = (node: NodeCapture, lean: LeanAnswer, sig: CompareSignature): string => {
    const verdict = classify(node, lean, sig, types)
    return verdict.bucket === "divergence" || verdict.bucket === "harness" ? verdict.detail : verdict.bucket
  }

  it("agreement needs equal post-state on the return path AND on the throw path", () => {
    expect(label(okN([{ int: "5" }]), okL([{ int: "5" }]), SIG1)).toBe("agree:ok")
    expect(label(throwN([{ int: "5" }]), throwL([{ int: "5" }]), SIG1)).toBe("agree:throw")
  })

  it("a differing post-state is a post/ok or post/throw divergence naming the argument", () => {
    expect(label(okN([{ int: "5" }]), okL([{ int: "6" }]), SIG1)).toBe("divergence:post/ok")
    expect(label(throwN([{ int: "5" }]), throwL([{ int: "6" }]), SIG1)).toBe("divergence:post/throw")
    expect(detail(okN([{ int: "5" }]), okL([{ int: "6" }]), SIG1)).toBe('post-state $arg0: number {"k":"int","digits":"5"} vs {"k":"int","digits":"6"}')
    // The Node update that the translation dropped: Lean answers the entry value.
    expect(label(throwN([{ int: "1" }]), throwL([{ int: "0" }]), SIG1)).toBe("divergence:post/throw")
  })

  it("names the declared parameter index, not the position in the post-state, and a field path below it", () => {
    const sig = sigOf([1, NUM], [3, R])
    const rec = (a: string) => ({ rec: [["a", { int: a }], ["u", { undef: true }]] })
    expect(label(okN([{ int: "1" }, rec("1")]), okL([{ int: "1" }, rec("1")]), sig)).toBe("agree:ok")
    expect(detail(okN([{ int: "1" }, rec("1")]), okL([{ int: "2" }, rec("1")]), sig)).toMatch(/^post-state \$arg1: number/)
    expect(detail(okN([{ int: "1" }, rec("1")]), okL([{ int: "1" }, rec("2")]), sig)).toMatch(/^post-state \$arg3\.a: number/)
    // The first differing parameter is reported.
    expect(detail(okN([{ int: "1" }, rec("1")]), okL([{ int: "2" }, rec("2")]), sig)).toMatch(/\$arg1/)
  })

  it("a missing post-state for a declaration with declared-mutated parameters is a harness failure, never agreement", () => {
    expect(label(okN([{ int: "5" }]), okL(undefined), SIG1)).toBe("harness")
    expect(label(throwN([{ int: "5" }]), throwL(undefined), SIG1)).toBe("harness")
    expect(detail(okN([{ int: "5" }]), okL(undefined), SIG1)).toBe("the oracle answered no post-state for a declaration with declared-mutated parameters ($arg0)")
    expect(detail(okN([{ int: "5" }, { int: "5" }]), okL(undefined), sigOf([0, NUM], [2, NUM]))).toContain("($arg0, $arg2)")
  })

  it("an unexpected post-state for a declaration with none declared is a harness failure", () => {
    expect(label(okN([]), okL([{ int: "5" }]), SIG)).toBe("harness")
    expect(label(okN([]), okL([]), SIG)).toBe("harness") // even an empty one: the declaration is a forward one
    expect(detail(okN([]), okL([{ int: "5" }]), SIG)).toContain("no declared-mutated parameter")
    expect(label(okN([]), okL(undefined), SIG)).toBe("agree:ok") // the forward answer is unchanged
  })

  it("a wrongly sized post-state (either side) is a harness failure", () => {
    const sig = sigOf([0, NUM], [1, NUM])
    expect(label(okN([{ int: "1" }, { int: "2" }]), okL([{ int: "1" }]), sig)).toBe("harness")
    expect(label(okN([{ int: "1" }, { int: "2" }]), okL([{ int: "1" }, { int: "2" }, { int: "3" }]), sig)).toBe("harness")
    expect(label(okN([{ int: "1" }]), okL([{ int: "1" }, { int: "2" }]), sig)).toBe("harness") // Node captured one
    expect(label(okN([]), okL([{ int: "1" }, { int: "2" }]), sig)).toBe("harness")
    expect(label(okN([{ int: "1" }]), okL([]), SIG1)).toBe("harness")
    expect(detail(okN([{ int: "1" }, { int: "2" }]), okL([{ int: "1" }]), sig)).toBe("post-state of the wrong size: 2 declared-mutated parameter(s), the oracle answered 1 value(s), Node captured 2")
  })

  it("post-state equivalences are the value equivalences: a Lean fraction without digits, absent = undefined optional", () => {
    expect(label(okN([{ negZero: true }]), okL([{ int: "0" }]), SIG1)).toBe("divergence:post/ok")
    expect(label(throwN([{ int: "0" }]), throwL([{ negZero: true }]), SIG1)).toBe("divergence:post/throw")
    expect(label(okN([{ frac: "1.5" }]), okL([{ frac: "15e-1" }]), SIG1)).toBe("agree:ok")
    expect(label(okN([{ frac: "1.5" }]), okL([{ frac: "25e-1" }]), SIG1)).toBe("divergence:post/ok")
    expect(label(okN([{ int: "2" }]), okL([{ frac: "15e-1" }]), SIG1)).toBe("divergence:post/ok")
    const sig = sigOf([0, R])
    const withOpt = { rec: [["a", { int: "1" }], ["opt", { undef: true }], ["u", { undef: true }]] }
    const without = { rec: [["a", { int: "1" }], ["u", { undef: true }]] }
    expect(label(okN([withOpt]), okL([without]), sig)).toBe("agree:ok")
    expect(label(throwN([without]), throwL([withOpt]), sig)).toBe("agree:throw")
    // A required field is not optional: absent on one side only is a post divergence.
    expect(label(okN([{ rec: [["u", { undef: true }]] }]), okL([without]), sig)).toBe("divergence:post/ok")
    // …and the guide is the PARAMETER type: the same pair at `null` compares structurally
    expect(label(okN([withOpt]), okL([without]), sigOf([0, { k: "lib", name: "X", args: [] } as unknown as TsirType]))).toBe("agree:ok")
  })

  it("the value is compared before the post-state, the post-state before a Node shape violation", () => {
    expect(label(okN([{ int: "5" }]), okL([{ int: "6" }], { int: "2" }), SIG1)).toBe("divergence:ok/ok")
    expect(label(okN([{ int: "5" }], ["$arg1: argument mutated by the call"]), okL([{ int: "6" }]), SIG1)).toBe("divergence:post/ok")
    expect(label(okN([{ int: "5" }], ["$arg1: argument mutated by the call"]), okL([{ int: "5" }]), SIG1)).toBe("divergence:shape")
    expect(label(throwN([{ int: "5" }], ["x"]), throwL([{ int: "6" }]), SIG1)).toBe("divergence:post/throw")
  })

  it("outcome-pair mismatches and out-of-model answers need no post-state (a model fault / divergence carries none)", () => {
    expect(label(okN([{ int: "5" }]), throwL([{ int: "5" }]), SIG1)).toBe("divergence:ok/throw")
    expect(label(throwN([{ int: "5" }]), okL([{ int: "5" }]), SIG1)).toBe("divergence:throw/ok")
    for (const lean of [{ k: "fail", reason: "nonIntegral" }, { k: "none", reason: "external" }, { k: "none", reason: "divergence" }, { k: "timeout", ms: 5 }, { k: "crash", detail: "x" }] as const) {
      expect(verdictLabel(classify(okN([{ int: "5" }]), lean as LeanAnswer, SIG1, types)), lean.k).toMatch(/^outside:/)
    }
    expect(label({ k: "stack" }, okL([{ int: "5" }]), SIG1)).toBe("outside:node-stack")
    // A Node-side Error is still the error/* divergence, post-state or not.
    expect(label({ k: "error", error: { ctor: "TypeError", name: "TypeError", message: "m" }, post: [v({ int: "5" })], violations: [] }, throwL([{ int: "5" }]), SIG1)).toBe("divergence:error/throw")
  })

  it("a Node post-state that does not encode at its type is an unencodable divergence naming the post-state", () => {
    const node: NodeCapture = { k: "unencodable", what: "post", message: "$arg0: expected a number, got a string" }
    expect(label(node, okL([{ int: "5" }]), SIG1)).toBe("divergence:unencodable/ok")
    expect(label(node, throwL([{ int: "5" }]), SIG1)).toBe("divergence:unencodable/throw")
    expect(detail(node, okL([{ int: "5" }]), SIG1)).toContain("the Node post leaves its declared type")
  })
})

describe("the canonical wire: sentinel-spelled strings and the sentinel numbers (T-BUG-03, T-VAL-01)", () => {
  // The canonical Lean wire (spec 009 §3): a sentinel-spelled string answers
  // as `{"utf16":[...]}`, a bare "NaN" is only ever the number, so every
  // answer reads the same at every position — no type is needed.
  const leanJson = (json: string) => (parseLeanLine(`{"ok":${json}}`) as Extract<LeanAnswer, { k: "ok" }>).value
  const nanString: TslValue = { k: "str", value: "NaN" }
  const nanUtf16 = leanJson('{"utf16":[78,97,78]}')

  it("a {utf16} answer equals a Node string at STR, at null, and nested in a record/array/map key", () => {
    for (const ty of [STR, null]) expect(compareValues(nanString, nanUtf16, ty, types), `ty=${JSON.stringify(ty)}`).toBeNull()
    const recNode: TslValue = { k: "rec", fields: [["a", { k: "int", digits: "1" }], ["opt", nanString], ["u", { k: "undef" }]] }
    const recLean = leanJson('{"rec":[["a",{"int":"1"}],["opt",{"utf16":[78,97,78]}],["u",{"undef":true}]]}')
    expect(compareValues(recNode, recLean, R, types)).toBeNull()
    const arrNode: TslValue = { k: "arr", items: [nanString, { k: "str", value: "-Inf" }] }
    const arrLean = leanJson('{"arr":[{"utf16":[78,97,78]},{"utf16":[45,73,110,102]}]}')
    expect(compareValues(arrNode, arrLean, { k: "array", elem: STR, readonly: true }, types)).toBeNull()
    const mapNode: TslValue = { k: "map", entries: [[nanString, { k: "int", digits: "1" }]] }
    const mapLean = leanJson('{"map":[[{"utf16":[78,97,78]},{"int":"1"}]]}')
    expect(compareValues(mapNode, mapLean, { k: "map", key: STR, value: NUM }, types)).toBeNull()
  })

  it("a bare \"NaN\" answer is the number: against a Node string it is a divergence at every type, null included", () => {
    const bare = leanJson('"NaN"')
    for (const ty of [STR, NUM, null, { k: "ref", decl: "t:m#E" as TypeId } as TsirType]) {
      expect(compareValues(nanString, bare, ty, types), `ty=${JSON.stringify(ty)}`).toContain("number on one side only")
    }
    expect(compareValues({ k: "nan" }, bare, null, types)).toBeNull()
  })

  it("a Node NaN number against a Lean {utf16} answer is a mismatch, not agreement", () => {
    expect(compareValues({ k: "nan" }, nanUtf16, NUM, types)).toContain("number on one side only")
  })

  it("at an opaque thrown position a string/number sentinel mix-up is a divergence, never a harness failure", () => {
    const sig: CompareSignature = { result: NUM, throws: "opaque", mutated: [] }
    const lean = { k: "throw", value: leanJson('"NaN"') } as Extract<LeanAnswer, { k: "throw" }>
    const v1 = classify({ k: "throw", value: nanString, post: [], violations: [] }, lean, sig, types)
    expect(v1.bucket).toBe("divergence")
    const v2 = classify({ k: "throw", value: { k: "nan" }, post: [], violations: [] }, lean, sig, types)
    expect(v2).toEqual({ bucket: "agree", outcome: "throw" })
    const v3 = classify({ k: "throw", value: nanString, post: [], violations: [] }, { k: "throw", value: nanUtf16 }, sig, types)
    expect(v3).toEqual({ bucket: "agree", outcome: "throw" })
  })

  it("seeded: a random sentinel-spelled string agrees with its {utf16} form and never with the number", () => {
    fc.assert(fc.property(fc.constantFrom("NaN", "+Inf", "-Inf", "x"), fc.constantFrom<TslValue>({ k: "nan" }, { k: "posInf" }, { k: "negInf" }), (s, num) => {
      const lean = fromJson({ utf16: Array.from(s, (c) => c.charCodeAt(0)) })
      expect(compareValues(num, lean, null, types)).not.toBeNull()
      expect(compareValues({ k: "str", value: s }, lean, null, types)).toBeNull()
    }), { seed: 4012, numRuns: 50 })
  })
})

describe("holdsUndeclared: what the encoding at the type leaves out (T-P6-831)", () => {
  const num = { k: "num" } as TsirType
  const list = { k: "array", elem: { k: "option", some: num, none: "undef" }, readonly: true } as TsirType
  const loses = (x: unknown, ty: TsirType): boolean => holdsUndeclared(x, ty, types)

  it("a list with a key that is no place, or a hole, in a list, a tuple, a record, a map, or a value typed unknown", () => {
    const more = Object.assign([1], { extra: 1 })
    const both = Object.assign(new Array<number>(1), { extra: 1 })
    // eslint-disable-next-line no-sparse-arrays
    for (const xs of [more, both, "a".match(/a/), [1, , 2]]) {
      expect(loses(xs, list)).toBe(true)
      expect(loses([0, xs], UNKNOWN_TYPE)).toBe(true)
      expect(loses({ a: xs }, UNKNOWN_TYPE)).toBe(true)
      expect(loses(new Map([["k", xs]]), { k: "map", key: { k: "str" }, value: list } as TsirType)).toBe(true)
    }
    expect(loses(more, { k: "tuple", elems: [num], readonly: true } as TsirType)).toBe(true)
  })

  it("not where every key is read", () => {
    const shared = [1, undefined, 2]
    for (const [x, ty] of [[shared, list], [[], list], [[shared, shared], UNKNOWN_TYPE], [new Set([1]), { k: "set", elem: num } as TsirType], [{ a: 1, u: undefined }, R]] as const) expect(loses(x, ty)).toBe(false)
  })
})

describe("undeclaredFields: exact records on the raw Node value", () => {
  it("finds extra own fields through arrays, unions and options", () => {
    expect(undeclaredFields({ a: 1, u: undefined }, R, types)).toEqual([])
    expect(undeclaredFields({ a: 1, u: undefined, b: 2 }, R, types)).toEqual(["$.b: undeclared field on the Node value"])
    const tree = { tag: "node", kids: [{ tag: "leaf", v: 1, extra: 0 }] }
    expect(undeclaredFields(tree, T, types)).toEqual(["$.kids[0].extra: undeclared field on the Node value"])
    expect(undeclaredFields([{ a: 1, u: 1, z: 1 }], { k: "array", elem: R, readonly: true }, types)).toEqual(["$[0].z: undeclared field on the Node value"])
    expect(undeclaredFields(undefined, { k: "option", some: R, none: "undef" }, types)).toEqual([])
  })
})

/* ---------------- determinism and replay alignment ---------------- */

describe("seeded generation", () => {
  const fn = { key: "v:m#f", params: [T, NUM], kind: "function" } as unknown as DrtFunction

  it("the per-function seed depends on the run seed and the key only", () => {
    expect(functionSeed(1, "v:a#f")).toBe(functionSeed(1, "v:a#f"))
    expect(functionSeed(1, "v:a#f")).not.toBe(functionSeed(2, "v:a#f"))
    expect(functionSeed(1, "v:a#f")).not.toBe(functionSeed(1, "v:a#g"))
    expect(functionSeed(0xffffffff, "x")).toBeGreaterThanOrEqual(0)
  })

  it("cases are byte-identical across runs", () => {
    const a = generateCases(fn, 77, 50, codec, undefined).map((c) => c.request)
    const b = generateCases(fn, 77, 50, codec, undefined).map((c) => c.request)
    expect(b).toEqual(a)
    expect(new Set(a).size).toBeGreaterThan(10)
  })

  it("fast-check's replay path `i` regenerates exactly case i (what the shrinker starts from)", async () => {
    const cases = generateCases(fn, 99, 40, codec, undefined)
    for (const i of [0, 1, 7, 39]) {
      let seen: string | null = null
      await fc.check(fc.asyncProperty(caseArbitrary(fn, codec, undefined), async (raw) => {
        if (seen === null) seen = JSON.stringify(raw.map((x, j) => toJson(codec.encode(x, fn.params[j]!))))
        return false
      }), { seed: 99, path: String(i), numRuns: i + 1, endOnFailure: true })
      expect(seen, `case ${i}`).toBe(JSON.stringify(JSON.parse(cases[i]!.request).args))
    }
  })
})
