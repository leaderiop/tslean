import { describe, expect, it } from "vitest"
import * as fc from "fast-check"
import { encodeValue, fromJson, toJson } from "@ts-lean/tsir"
import type { TslValue, TsirType, TsirTypeDecl, TypeId, ValueTypeContext } from "@ts-lean/tsir"
import { classify, compareDetailed, compareValues, parseLeanLine, resolveShared, undeclaredFields, verdictLabel } from "../src/compare.ts"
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
const byId = new Map(decls.map((d) => [d.id as string, d] as const))
const ctx: ValueTypeContext = { resolve: (id: TypeId) => byId.get(id) }
const R: TsirType = { k: "ref", decl: "t:m#R" as TypeId }
const T: TsirType = { k: "ref", decl: "t:m#T" as TypeId }
const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }

const v = (json: unknown): TslValue => fromJson(json)
const eq = (node: unknown, lean: unknown, ty: TsirType | null = null) => compareValues(v(node), v(lean), ty, ctx)

describe("compareValues: the EL-COMP-009 equivalences (and only those)", () => {
  it("-0 equals int 0 (§2), and only zero", () => {
    expect(eq({ negZero: true }, { int: "0" }, NUM)).toBeNull()
    expect(eq({ int: "0" }, { negZero: true }, NUM)).toBeNull()
    expect(eq({ negZero: true }, { int: "1" }, NUM)).not.toBeNull()
    expect(eq({ negZero: true }, { frac: "" }, NUM)).not.toBeNull()
    expect(eq({ negZero: true }, "NaN", NUM)).not.toBeNull()
  })

  it("a Lean {frac: \"\"} equals any TS fraction (§7.4), never an integer or a sentinel", () => {
    expect(eq({ frac: "1.5" }, { frac: "" }, NUM)).toBeNull()
    expect(eq({ frac: "-0.1" }, { frac: "" }, NUM)).toBeNull()
    expect(eq({ int: "2" }, { frac: "" }, NUM)).not.toBeNull()
    expect(eq("NaN", { frac: "" }, NUM)).not.toBeNull()
    expect(eq("+Inf", { frac: "" }, NUM)).not.toBeNull()
    // A Lean fraction WITH digits is exact.
    expect(eq({ frac: "1.5" }, { frac: "1.5" }, NUM)).toBeNull()
    expect(eq({ frac: "1.5" }, { frac: "1.25" }, NUM)).not.toBeNull()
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
    // Without a declared record (structural), undefined ≠ absent.
    expect(eq({ rec: [["k", { undef: true }]] }, { rec: [] }, null)).not.toBeNull()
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
  "int→frac": (x) => mapFirst(x, (n) => (isObj(n) && "int" in n ? { frac: "" } : undefined)),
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
        if (compareValues(v(value), parsed, ty, ctx) === null) missed.push(`${name} (lean side) on ${JSON.stringify(value)}`)
        if (compareValues(parsed, v(value), ty, ctx) === null) missed.push(`${name} (node side) on ${JSON.stringify(value)}`)
      }
    }
    expect(missed).toEqual([])
    expect(applied).toBeGreaterThanOrEqual(30)
  })

  it("random pairs: two generated values compare equal exactly when their canonical encodings are equal up to the granted equivalences", () => {
    // Property over INDEPENDENT samples of each declared type: agreement iff
    // the canonical tsl-value/0 forms are equal after folding exactly the
    // §2/§7.4 equivalences that can arise between two TS-side encodings
    // (-0 = 0, and the one optional field `R.opt` absent = undefined).
    const types: TsirType[] = [NUM, STR, R, T, { k: "map", key: STR, value: NUM }, { k: "set", elem: NUM }, { k: "array", elem: { k: "option", some: STR, none: "undef" }, readonly: true }]
    const canon = (j: unknown): string => JSON.stringify(j, (_k, x: unknown) => {
      if (isObj(x) && "negZero" in x) return { int: "0" }
      if (isObj(x) && "rec" in x) return { rec: (x.rec as [string, unknown][]).filter(([k, y]) => !(k === "opt" && isObj(y) && "undef" in y)) }
      return x
    })
    let equalPairs = 0
    for (const ty of types) {
      const one = caseArbitrary({ params: [ty] } as unknown as DrtFunction, ctx, { strings: ["a"], numbers: [0, -0, 1] })
      fc.assert(fc.property(fc.tuple(one, one), ([[a], [b]]) => {
        const ea = encodeValue(a, ty, ctx)
        const eb = encodeValue(b, ty, ctx)
        const same = canon(toJson(ea)) === canon(toJson(eb))
        if (same) equalPairs += 1
        return (compareValues(ea, eb, ty, ctx) === null) === same && (compareValues(eb, ea, ty, ctx) === null) === same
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

const SIG: CompareSignature = { result: NUM, throws: "opaque" }
const okNode = (json: unknown, violations: string[] = []): NodeCapture => ({ k: "ok", value: v(json), violations })
const okLean = (json: unknown): LeanAnswer => ({ k: "ok", value: v(json) })
const label = (node: NodeCapture, lean: LeanAnswer, sig = SIG) => verdictLabel(classify(node, lean, sig, ctx))

describe("classify: four buckets, never a hidden mismatch", () => {
  it("agreement", () => {
    expect(label(okNode({ int: "1" }), okLean({ int: "1" }))).toBe("agree:ok")
    expect(label({ k: "throw", value: v("boom"), violations: [] }, { k: "throw", value: v("boom") })).toBe("agree:throw")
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
  })

  it("oracle request errors, protocol violations and runner errors are harness failures", () => {
    expect(label(okNode({ int: "1" }), { k: "error", message: "arity" })).toBe("harness")
    expect(label(okNode({ int: "1" }), parseLeanLine("garbage"))).toBe("harness")
    expect(label({ k: "harness", message: "cannot load module" }, okLean({ int: "1" }))).toBe("harness")
  })

  it("every outcome-pair mismatch is a divergence of its own kind", () => {
    expect(label(okNode({ int: "1" }), okLean({ int: "2" }))).toBe("divergence:ok/ok")
    expect(label({ k: "throw", value: v("a"), violations: [] }, { k: "throw", value: v("b") })).toBe("divergence:throw/throw")
    expect(label(okNode({ int: "1" }), { k: "throw", value: v({ int: "1" }) })).toBe("divergence:ok/throw")
    expect(label({ k: "throw", value: v({ int: "1" }), violations: [] }, okLean({ int: "1" }))).toBe("divergence:throw/ok")
    expect(label({ k: "timeout", ms: 5 }, okLean({ int: "1" }))).toBe("divergence:timeout/ok")
    expect(label({ k: "timeout", ms: 5 }, { k: "throw", value: v("x") })).toBe("divergence:timeout/throw")
    expect(label({ k: "unencodable", what: "result", message: "num-typed value is not a number" }, okLean({ int: "1" }))).toBe("divergence:unencodable/ok")
  })

  it("a JavaScript Error is never equal to a modeled thrown value, whatever its message", () => {
    const err: NodeCapture = { k: "error", error: { ctor: "TypeError", name: "TypeError", message: "boom" } }
    expect(label(err, { k: "throw", value: v("boom") })).toBe("divergence:error/throw")
    expect(label(err, { k: "throw", value: v({ rec: [["name", "TypeError"], ["message", "boom"]] }) })).toBe("divergence:error/throw")
    expect(label(err, okLean({ int: "1" }))).toBe("divergence:error/ok")
  })

  it("equal values with a Node-side observation the model lacks (extra field, class instance, mutation) are a shape divergence", () => {
    expect(label(okNode({ int: "1" }, ["$.b: undeclared field on the Node value"]), okLean({ int: "1" }))).toBe("divergence:shape")
    // …but a different value is reported as the value mismatch first.
    expect(label(okNode({ int: "1" }, ["x"]), okLean({ int: "2" }))).toBe("divergence:ok/ok")
  })

  it("thrown values compare at the declared thrown type; results at the result type", () => {
    const sig: CompareSignature = { result: STR, throws: R }
    const thrownN: NodeCapture = { k: "throw", value: v({ rec: [["a", { int: "1" }], ["u", { undef: true }]] }), violations: [] }
    expect(label(thrownN, { k: "throw", value: v({ rec: [["a", { int: "1" }], ["opt", { undef: true }], ["u", { undef: true }]] }) }, sig)).toBe("agree:throw")
    expect(label(thrownN, { k: "throw", value: v({ rec: [["a", { int: "2" }], ["u", { undef: true }]] }) }, sig)).toBe("divergence:throw/throw")
  })
})

describe("the sentinel spellings \"NaN\"/\"+Inf\"/\"-Inf\" (T-P4-12): typed reading, never agreement by spelling", () => {
  const nanNode: TslValue = { k: "nan" }
  const nanStringNode: TslValue = { k: "str", value: "NaN" }
  const leanJson = (json: string) => parseLeanLine(`{"ok":${json}}`) as Extract<LeanAnswer, { k: "ok" }>

  it("at a string-typed position the Lean spelling is the string; at a number-typed one the number", () => {
    expect(compareValues(nanStringNode, leanJson('"NaN"').value, STR, ctx)).toBeNull()
    expect(compareValues(nanNode, leanJson('"NaN"').value, STR, ctx)).not.toBeNull()
    expect(compareValues(nanNode, leanJson('"NaN"').value, NUM, ctx)).toBeNull()
    expect(compareValues(nanStringNode, leanJson('"NaN"').value, NUM, ctx)).not.toBeNull()
    expect(compareValues({ k: "str", value: "+Inf" }, leanJson('"+Inf"').value, { k: "ref", decl: "t:m#E" as TypeId }, ctx)).toBeNull()
    // Through `T | undefined` (the nightly profile's find: `findReceipt(): string | undefined`).
    const optStr: TsirType = { k: "option", some: STR, none: "undef" }
    expect(compareValues({ k: "str", value: "+Inf" }, leanJson('"+Inf"').value, optStr, ctx)).toBeNull()
    expect(compareValues({ k: "posInf" }, leanJson('"+Inf"').value, optStr, ctx)).not.toBeNull()
    expect(compareValues({ k: "undef" }, leanJson('{"undef":true}').value, optStr, ctx)).toBeNull()
    expect(compareValues({ k: "rec", fields: [["a", { k: "int", digits: "1" }], ["opt", { k: "str", value: "NaN" }], ["u", { k: "undef" }]] }, leanJson('{"rec":[["a",{"int":"1"}],["opt","NaN"],["u",{"undef":true}]]}').value, R, ctx)).toBeNull()
    // Inside containers and records, by the element / field type.
    expect(compareValues({ k: "arr", items: [nanStringNode, { k: "str", value: "-Inf" }] }, leanJson('{"arr":["NaN","-Inf"]}').value, { k: "array", elem: STR, readonly: true }, ctx)).toBeNull()
    expect(compareValues({ k: "map", entries: [[nanStringNode, nanNode]] }, leanJson('{"map":[["NaN","NaN"]]}').value, { k: "map", key: STR, value: NUM }, ctx)).toBeNull()
    expect(compareValues({ k: "map", entries: [[nanStringNode, nanStringNode]] }, leanJson('{"map":[["NaN","NaN"]]}').value, { k: "map", key: STR, value: NUM }, ctx)).not.toBeNull()
  })

  it("at a position with no type guidance a matching spelling is ambiguous: a harness failure, never agreement", () => {
    const sig: CompareSignature = { result: NUM, throws: "opaque" }
    for (const node of [nanNode, nanStringNode]) {
      const v = classify({ k: "throw", value: node, violations: [] }, { k: "throw", value: parseLeanLine('{"throw":"NaN"}').k === "throw" ? (parseLeanLine('{"throw":"NaN"}') as Extract<LeanAnswer, { k: "throw" }>).value : node }, sig, ctx)
      expect(v.bucket).toBe("harness")
      if (v.bucket === "harness") expect(v.detail).toContain("T-P4-12")
    }
    // A non-matching value is a plain divergence.
    expect(label({ k: "throw", value: v({ int: "1" }), violations: [] }, { k: "throw", value: v("NaN") }, sig)).toBe("divergence:throw/throw")
    expect(label({ k: "throw", value: { k: "str", value: "+Inf" }, violations: [] }, { k: "throw", value: v("NaN") }, sig)).toBe("divergence:throw/throw")
  })

  it("seeded: random strings drawn with the sentinel spellings never agree with a number at a string position", () => {
    fc.assert(fc.property(fc.constantFrom("NaN", "+Inf", "-Inf", "x"), fc.constantFrom<TslValue>({ k: "nan" }, { k: "posInf" }, { k: "negInf" }), (s, num) => {
      const lean = fromJson(s)
      return compareValues(num, lean, STR, ctx) !== null && compareValues({ k: "str", value: s }, lean, STR, ctx) === null
    }), { seed: 4012, numRuns: 50 })
  })
})

describe("the canonical {utf16} spelling of a sentinel-spelled string (T-BUG-03)", () => {
  // The canonical Lean wire (spec 009 §1/§3 rev 1.3): a sentinel-spelled
  // string answers as `{"utf16":[...]}`, never the bare sentinel string, so
  // it reads unambiguously as the string at every position — no retyping
  // needed.
  const leanUtf16 = (json: string) => (parseLeanLine(`{"ok":${json}}`) as Extract<LeanAnswer, { k: "ok" }>).value
  const nanString: TslValue = { k: "str", value: "NaN" }
  const nanUtf16 = leanUtf16('{"utf16":[78,97,78]}')

  it("compares equal to a Node string, never ambiguous, at STR, at null, and nested in a record/array/map key", () => {
    for (const ty of [STR, null]) {
      const d = compareDetailed(nanString, nanUtf16, ty, ctx)
      expect(d.detail, `ty=${JSON.stringify(ty)}`).toBeNull()
      expect(d.ambiguous, `ty=${JSON.stringify(ty)}`).toBe(false)
    }
    const recTy: TsirType = R
    const recNode: TslValue = { k: "rec", fields: [["a", { k: "int", digits: "1" }], ["opt", nanString], ["u", { k: "undef" }]] }
    const recLean = leanUtf16('{"rec":[["a",{"int":"1"}],["opt",{"utf16":[78,97,78]}],["u",{"undef":true}]]}')
    const recD = compareDetailed(recNode, recLean, recTy, ctx)
    expect(recD.detail).toBeNull()
    expect(recD.ambiguous).toBe(false)

    const arrTy: TsirType = { k: "array", elem: STR, readonly: true }
    const arrNode: TslValue = { k: "arr", items: [nanString, { k: "str", value: "-Inf" }] }
    const arrLean = leanUtf16('{"arr":[{"utf16":[78,97,78]},{"utf16":[45,73,110,102]}]}')
    const arrD = compareDetailed(arrNode, arrLean, arrTy, ctx)
    expect(arrD.detail).toBeNull()
    expect(arrD.ambiguous).toBe(false)

    const mapTy: TsirType = { k: "map", key: STR, value: NUM }
    const mapNode: TslValue = { k: "map", entries: [[nanString, { k: "int", digits: "1" }]] }
    const mapLean = leanUtf16('{"map":[[{"utf16":[78,97,78]},{"int":"1"}]]}')
    const mapD = compareDetailed(mapNode, mapLean, mapTy, ctx)
    expect(mapD.detail).toBeNull()
    expect(mapD.ambiguous).toBe(false)
  })

  it("a Node NaN number against the same Lean {utf16} answer is a mismatch, not agreement", () => {
    const detail = compareValues({ k: "nan" }, nanUtf16, NUM, ctx)
    expect(detail).not.toBeNull()
    expect(detail).toContain("number on one side only")
  })
})

describe("undeclaredFields: exact records on the raw Node value", () => {
  it("finds extra own fields through arrays, unions and options", () => {
    expect(undeclaredFields({ a: 1, u: undefined }, R, ctx)).toEqual([])
    expect(undeclaredFields({ a: 1, u: undefined, b: 2 }, R, ctx)).toEqual(["$.b: undeclared field on the Node value"])
    const tree = { tag: "node", kids: [{ tag: "leaf", v: 1, extra: 0 }] }
    expect(undeclaredFields(tree, T, ctx)).toEqual(["$.kids[0].extra: undeclared field on the Node value"])
    expect(undeclaredFields([{ a: 1, u: 1, z: 1 }], { k: "array", elem: R, readonly: true }, ctx)).toEqual(["$[0].z: undeclared field on the Node value"])
    expect(undeclaredFields(undefined, { k: "option", some: R, none: "undef" }, ctx)).toEqual([])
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
    const a = generateCases(fn, 77, 50, ctx, undefined).map((c) => c.request)
    const b = generateCases(fn, 77, 50, ctx, undefined).map((c) => c.request)
    expect(b).toEqual(a)
    expect(new Set(a).size).toBeGreaterThan(10)
  })

  it("fast-check's replay path `i` regenerates exactly case i (what the shrinker starts from)", async () => {
    const cases = generateCases(fn, 99, 40, ctx, undefined)
    for (const i of [0, 1, 7, 39]) {
      let seen: string | null = null
      await fc.check(fc.asyncProperty(caseArbitrary(fn, ctx, undefined), async (raw) => {
        if (seen === null) seen = JSON.stringify(raw.map((x, j) => toJson(encodeValue(x, fn.params[j]!, ctx))))
        return false
      }), { seed: 99, path: String(i), numRuns: i + 1, endOnFailure: true })
      expect(seen, `case ${i}`).toBe(JSON.stringify(JSON.parse(cases[i]!.request).args))
    }
  })
})
