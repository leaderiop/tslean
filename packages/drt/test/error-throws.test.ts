import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { fromJson, typeTable, valueCodec } from "@ts-lean/tsir"
import type { TslValue, TsirType, TsirTypeDecl, TypeId } from "@ts-lean/tsir"
import { ERROR_VALUE_TYPE } from "@ts-lean/tsir/builtins"
import { classify, verdictLabel } from "../src/compare.ts"
import type { CompareSignature, JsErrorInfo, LeanAnswer, NodeCapture } from "../src/compare.ts"
import { captureNode, runDrt } from "../src/run.ts"
import { describeNode } from "../src/report.ts"
import type { DrtCase, DrtFunction, DrtOptions } from "../src/run.ts"

/* T-P6-43: the DRT compares a Node-thrown `Error` (constructor, name, message) with the Lean error record
 * `TsLean.JsError.toValue` = `.recV [("name", .str n), ("message", .str m)]` that `new Error(m)` and the six NativeErrors
 * build since T-P6-17. Equal `name` and `message` agree; anything else, an error class the model never builds, a Lean
 * value that is not the record, or a Lean return, stays a divergence. The Lean side here is the oracle line the
 * translated declaration answers (`{"throw": {"rec": [["name", n], ["message", m]]}}`, the record's tsl-value/0 view);
 * its agreement with Node in real Lean is `packages/translate/test/error-constructors.test.ts`. */

const types = typeTable([])
const v = (json: unknown): TslValue => fromJson(json)
const errorRecord = (name: unknown, message: unknown): unknown => ({ rec: [["name", name], ["message", message]] })
const SIG: CompareSignature = { result: { k: "num" }, throws: ERROR_VALUE_TYPE, mutated: [] }
const nodeError = (error: JsErrorInfo, post: TslValue[] = [], violations: string[] = []): NodeCapture => ({ k: "error", error, post, violations })
const leanThrow = (json: unknown, post?: unknown[]): LeanAnswer => (post === undefined ? { k: "throw", value: v(json) } : { k: "throw", value: v(json), post: post.map(v) })
const verdict = (node: NodeCapture, lean: LeanAnswer, sig = SIG) => classify(node, lean, sig, types)
const label = (node: NodeCapture, lean: LeanAnswer, sig = SIG) => verdictLabel(verdict(node, lean, sig))
const detail = (node: NodeCapture, lean: LeanAnswer, sig = SIG): string => {
  const out = verdict(node, lean, sig)
  return out.bucket === "divergence" || out.bucket === "harness" ? out.detail : ""
}
const typeError = (message: string): JsErrorInfo => ({ ctor: "TypeError", name: "TypeError", message })

describe("classify: a Node Error against the Lean error record (T-P6-43)", () => {
  it("new TypeError(\"m\") agrees with the record { name: \"TypeError\", message: \"m\" }", () => {
    expect(label(nodeError(typeError("m")), leanThrow(errorRecord("TypeError", "m")))).toBe("agree:throw")
  })

  it("new Error() agrees with the record { name: \"Error\", message: \"\" } (the prototype's empty message)", () => {
    expect(label(nodeError({ ctor: "Error", name: "Error", message: "" }), leanThrow(errorRecord("Error", "")))).toBe("agree:throw")
  })

  it("every NativeError constructor the model builds agrees on its own name", () => {
    for (const ctor of ["Error", "EvalError", "RangeError", "ReferenceError", "SyntaxError", "TypeError", "URIError"]) {
      expect(label(nodeError({ ctor, name: ctor, message: "x" }), leanThrow(errorRecord(ctor, "x"))), ctor).toBe("agree:throw")
    }
  })

  it("an opaque thrown type (the structural carrier) is compared by the same rule", () => {
    const sig: CompareSignature = { ...SIG, throws: "opaque" }
    expect(label(nodeError(typeError("m")), leanThrow(errorRecord("TypeError", "m")), sig)).toBe("agree:throw")
    expect(label(nodeError(typeError("m")), leanThrow(errorRecord("TypeError", "n")), sig)).toBe("divergence:error/throw")
  })

  it("a mismatched message is a divergence naming both sides and the differing code unit", () => {
    const d = detail(nodeError(typeError("too big")), leanThrow(errorRecord("TypeError", "too bag")))
    expect(label(nodeError(typeError("too big")), leanThrow(errorRecord("TypeError", "too bag")))).toBe("divergence:error/throw")
    expect(d).toContain('Node threw TypeError: "too big"')
    expect(d).toContain('"too bag"')
    expect(d).toContain("message string differs at code unit 5")
  })

  it("a mismatched name is a divergence (a TypeError is not a RangeError)", () => {
    expect(label(nodeError(typeError("m")), leanThrow(errorRecord("RangeError", "m")))).toBe("divergence:error/throw")
    expect(detail(nodeError(typeError("m")), leanThrow(errorRecord("RangeError", "m")))).toContain("name string length")
  })

  it("strings are compared by UTF-16 code unit: a lone surrogate never equals a replacement character", () => {
    expect(label(nodeError(typeError("\uD800")), leanThrow(errorRecord("TypeError", "�")))).toBe("divergence:error/throw")
    expect(label(nodeError(typeError("\uD800")), leanThrow(errorRecord("TypeError", { utf16: [0xd800] })))).toBe("agree:throw")
  })

  it("a user class E extends Error stays a divergence when nothing shows its native base, even when name and message match", () => {
    const user: JsErrorInfo = { ctor: "E", name: "Error", message: "m" }
    expect(label(nodeError(user), leanThrow(errorRecord("Error", "m")))).toBe("divergence:error/throw")
    expect(detail(nodeError(user), leanThrow(errorRecord("Error", "m")))).toContain("the model builds no E")
    expect(label(nodeError({ ...user, native: null, ownKeys: [] }), leanThrow(errorRecord("Error", "m")))).toBe("divergence:error/throw")
  })

  it("T-P6-06: a user subclass of a modelled error that adds nothing to the instance is the error its native base builds", () => {
    const user: JsErrorInfo = { ctor: "E", native: "TypeError", ownKeys: [], name: "TypeError", message: "m" }
    expect(label(nodeError(user), leanThrow(errorRecord("TypeError", "m")))).toBe("agree:throw")
    // Still held to name and message: the record of another native base, or another message, diverges.
    expect(label(nodeError(user), leanThrow(errorRecord("Error", "m")))).toBe("divergence:error/throw")
    expect(label(nodeError(user), leanThrow(errorRecord("TypeError", "n")))).toBe("divergence:error/throw")
  })

  it("T-P6-06: a user subclass with an own property beyond message and stack, or of an unmodelled native, stays a divergence", () => {
    const withCode: JsErrorInfo = { ctor: "E", native: "Error", ownKeys: ["code"], name: "Error", message: "m" }
    expect(label(nodeError(withCode), leanThrow(errorRecord("Error", "m")))).toBe("divergence:error/throw")
    expect(detail(nodeError(withCode), leanThrow(errorRecord("Error", "m")))).toContain("the model builds no E")
    const aggregateSub: JsErrorInfo = { ctor: "A", native: "AggregateError", ownKeys: [], name: "AggregateError", message: "m" }
    expect(label(nodeError(aggregateSub), leanThrow(errorRecord("AggregateError", "m")))).toBe("divergence:error/throw")
  })

  it("an AggregateError (not built by the model) stays a divergence", () => {
    const agg: JsErrorInfo = { ctor: "AggregateError", name: "AggregateError", message: "m" }
    expect(label(nodeError(agg), leanThrow(errorRecord("AggregateError", "m")))).toBe("divergence:error/throw")
  })

  it("a Lean value that is not exactly the two-string record { name, message } is a divergence", () => {
    const node = nodeError(typeError("m"))
    for (const json of [
      "m",
      { rec: [["message", "m"], ["name", "TypeError"]] },
      { rec: [["name", "TypeError"]] },
      { rec: [["name", "TypeError"], ["message", "m"], ["cause", "c"]] },
      { rec: [["name", "TypeError"], ["message", { int: "1" }]] },
      { rec: [["name", true], ["message", "m"]] },
      { arr: ["TypeError", "m"] },
    ]) {
      expect(label(node, leanThrow(json)), JSON.stringify(json)).toBe("divergence:error/throw")
      expect(detail(node, leanThrow(json)), JSON.stringify(json)).toContain("not the error record")
    }
  })

  it("a declaration whose thrown type is not the error record never agrees with a Node Error", () => {
    const R = "t:fx#R" as TypeId
    const decls = [{ k: "record", id: R, name: "R", exact: true, fields: [{ name: "name", type: { k: "str" }, optional: false }, { name: "message", type: { k: "str" }, optional: false }] }] as unknown as TsirTypeDecl[]
    const t = typeTable(decls)
    for (const throws of [{ k: "ref", decl: R } as TsirType, { k: "str" } as TsirType, null]) {
      const out = classify(nodeError(typeError("m")), leanThrow(errorRecord("TypeError", "m")), { ...SIG, throws }, t)
      expect(verdictLabel(out), JSON.stringify(throws)).toBe("divergence:error/throw")
    }
  })

  it("a Node Error where Lean returns is an error/ok divergence", () => {
    expect(label(nodeError(typeError("m")), { k: "ok", value: v({ int: "0" }) })).toBe("divergence:error/ok")
  })

  it("an agreeing Error throw is still held to the post-state and to the Node-side violations", () => {
    const sig: CompareSignature = { ...SIG, mutated: [{ index: 0, type: { k: "num" } }] }
    expect(label(nodeError(typeError("m"), [v({ int: "2" })]), leanThrow(errorRecord("TypeError", "m"), [{ int: "2" }]), sig)).toBe("agree:throw")
    expect(label(nodeError(typeError("m"), [v({ int: "2" })]), leanThrow(errorRecord("TypeError", "m"), [{ int: "1" }]), sig)).toBe("divergence:post/throw")
    expect(label(nodeError(typeError("m"), [v({ int: "2" })]), leanThrow(errorRecord("TypeError", "m")), sig)).toBe("harness")
    expect(label(nodeError(typeError("m")), leanThrow(errorRecord("TypeError", "m"), [{ int: "1" }]))).toBe("harness")
    expect(label(nodeError(typeError("m"), [], ["$arg0: argument mutated by the call (its encoding changed); the model has no post-state for it"]), leanThrow(errorRecord("TypeError", "m")))).toBe("divergence:shape")
  })
})

/* ---------------- the real Node runner against an oracle answering the error record ---------------- */

const FIXTURE = `
export interface P { a: number }
export function typeErr(b: boolean): number { if (b) throw new TypeError("m"); return 0 }
export function bareErr(b: boolean): number { if (b) throw new Error(); return 0 }
export function wrongMsg(b: boolean): number { if (b) throw new RangeError("too big"); return 0 }
class E extends Error {}
export function userErr(b: boolean): number { if (b) throw new E("m"); return 0 }
class R extends RangeError { constructor(m: string) { super(m) } }
class R2 extends R {}
export function userRangeErr(b: boolean): number { if (b) throw new R2("r"); return 0 }
class F extends Error { readonly code = 7 }
export function fieldErr(b: boolean): number { if (b) throw new F("m"); return 0 }
class TypeErrorLookalike extends Error { constructor(m: string) { super(m); this.name = "TypeError" } }
export function lookalikeErr(b: boolean): number { if (b) throw new TypeErrorLookalike("m"); return 0 }
export function aggregate(b: boolean): number { if (b) throw new AggregateError([], "m"); return 0 }
export function errorWhereLeanReturns(b: boolean): number { if (b) throw new Error("m"); return 0 }
export function bumpThenErr(c: P): number { c.a = c.a + 1; throw new TypeError("m") }
export function bumpThenErrWrongPost(c: P): number { c.a = c.a + 1; throw new TypeError("m") }
export function mutateThenErr(c: P): number { c.a = c.a + 1; throw new Error("m") }
export function errWhereNumThrown(b: boolean): number { if (b) throw new TypeError("m"); return 0 }
`

/** The answers of the translated declarations: `JsError.construct n m` travels as its record view. */
const FAKE_ORACLE = `
const zero = { int: "0" }
const err = (name, message) => ({ rec: [["name", name], ["message", message]] })
const recA = (n) => ({ rec: [["a", { int: String(n) }]] })
const intOf = (r) => { const x = r.rec[0][1]; return x !== null && typeof x === "object" && "int" in x && Number.isSafeInteger(Number(x.int)) ? Number(x.int) : x !== null && typeof x === "object" && "negZero" in x ? 0 : null }
const withInt = (arg, f) => { const n = intOf(arg); return n === null ? { fail: "nonIntegral" } : f(n) }
const models = {
  typeErr: ([b]) => (b ? { throw: err("TypeError", "m") } : { ok: zero }),
  bareErr: ([b]) => (b ? { throw: err("Error", "") } : { ok: zero }),
  wrongMsg: ([b]) => (b ? { throw: err("RangeError", "too large") } : { ok: zero }),
  userErr: ([b]) => (b ? { throw: err("Error", "m") } : { ok: zero }),
  userRangeErr: ([b]) => (b ? { throw: err("RangeError", "r") } : { ok: zero }),
  fieldErr: ([b]) => (b ? { throw: err("Error", "m") } : { ok: zero }),
  lookalikeErr: ([b]) => (b ? { throw: err("TypeError", "m") } : { ok: zero }),
  aggregate: ([b]) => (b ? { throw: err("AggregateError", "m") } : { ok: zero }),
  errorWhereLeanReturns: () => ({ ok: zero }),
  bumpThenErr: ([c]) => withInt(c, (n) => ({ throwPost: [err("TypeError", "m"), [recA(n + 1)]] })),
  bumpThenErrWrongPost: ([c]) => withInt(c, (n) => ({ throwPost: [err("TypeError", "m"), [recA(n)]] })),
  mutateThenErr: () => ({ throw: err("Error", "m") }),
  errWhereNumThrown: ([b]) => (b ? { throw: { int: "0" } } : { ok: zero }),
}
let buf = ""
process.stdin.setEncoding("utf8")
process.stdin.on("data", (chunk) => {
  buf += chunk
  let nl
  while ((nl = buf.indexOf("\\n")) >= 0) {
    const req = JSON.parse(buf.slice(0, nl)); buf = buf.slice(nl + 1)
    const model = models[req.fn.slice(req.fn.indexOf("#") + 1)]
    process.stdout.write(JSON.stringify(model === undefined ? { error: "unknown function " + req.fn } : model(req.args)) + "\\n")
  }
})
`

const ENV = (globalThis as unknown as { readonly process: { readonly execPath: string } }).process
const SEED = 0x7e6043

describe("runDrt: Node-thrown errors against the Lean error record (T-P6-43)", () => {
  const P = "t:fx#P" as TypeId
  const codec = valueCodec(typeTable([{ k: "record", id: P, name: "P", exact: true, fields: [{ name: "a", type: { k: "num" }, optional: false }] } as unknown as TsirTypeDecl]))
  const BOOL: TsirType = { k: "bool" }
  const REC: TsirType = { k: "ref", decl: P }
  let fixtureDir: string
  let modulePath: string
  let oracle: DrtOptions["oracle"]
  const fn = (name: string, params: TsirType[], extra: Partial<DrtFunction> = {}): DrtFunction => ({
    key: `v:fx.ts#${name}`, module: "fx.ts", name, kind: "function", exported: true, params, result: { k: "num" }, throws: ERROR_VALUE_TYPE, refused: null,
    modulePath, mutatesParams: [], mutatesCaptures: false, async: false, ...extra,
  })
  const run = (functions: DrtFunction[], cases = 20) =>
    runDrt({ functions, codec, oracle, modules: [{ path: "fx.ts", tsirHash: "e".repeat(64) }], seed: SEED, casesPerFunction: cases, timeoutMs: 5000, profile: "test", maxShrinks: 20 })
  const kindsOf = (report: Awaited<ReturnType<typeof run>>) => Object.fromEntries(report.divergences.map((d) => [d.key.slice(d.key.indexOf("#") + 1), d.kind]))

  beforeAll(() => {
    fixtureDir = mkdtempSync(join(tmpdir(), "tsl-drt-error-throws-"))
    modulePath = join(fixtureDir, "fx.ts")
    writeFileSync(modulePath, FIXTURE)
    writeFileSync(join(fixtureDir, "fake-oracle.mjs"), FAKE_ORACLE)
    oracle = { command: ENV.execPath, args: [join(fixtureDir, "fake-oracle.mjs")], cwd: fixtureDir }
  })
  afterAll(() => rmSync(fixtureDir, { recursive: true, force: true }))

  it("new TypeError(\"m\"), new Error() and a declared-mutated parameter's post-state agree: the gate passes", async () => {
    const report = await run([fn("typeErr", [BOOL]), fn("bareErr", [BOOL]), fn("bumpThenErr", [REC], { mutatesParams: [0] })])
    expect(report.divergences).toEqual([])
    expect(report.verdict).toBe("pass")
    const byName = new Map(report.functions.map((f) => [f.key.slice(f.key.indexOf("#") + 1), f]))
    expect(byName.get("typeErr")!.throw).toBeGreaterThan(0)
    expect(byName.get("bareErr")!.throw).toBeGreaterThan(0)
    expect(byName.get("bumpThenErr")!.throw).toBeGreaterThan(0)
  }, 120000)

  it("T-P6-06: a thrown user subclass that adds nothing to the instance (through a chain, a forwarding constructor) agrees", async () => {
    const report = await run([fn("userErr", [BOOL]), fn("userRangeErr", [BOOL])])
    expect(report.divergences).toEqual([])
    expect(report.verdict).toBe("pass")
    for (const f of report.functions) expect(f.throw, f.key).toBeGreaterThan(0)
  }, 120000)

  it("a mismatched message, a user Error subclass with an own field or a set name, an AggregateError, a Lean return, a wrong post-state and an undeclared mutation each diverge", async () => {
    const report = await run([
      fn("wrongMsg", [BOOL]), fn("fieldErr", [BOOL]), fn("lookalikeErr", [BOOL]), fn("aggregate", [BOOL]), fn("errorWhereLeanReturns", [BOOL]),
      fn("bumpThenErrWrongPost", [REC], { mutatesParams: [0] }), fn("mutateThenErr", [REC]),
      fn("errWhereNumThrown", [BOOL], { throws: { k: "num" } }),
    ])
    expect(report.verdict).toBe("fail")
    expect(kindsOf(report)).toEqual({
      wrongMsg: "error/throw",
      fieldErr: "error/throw",
      lookalikeErr: "error/throw",
      aggregate: "error/throw",
      errorWhereLeanReturns: "error/ok",
      bumpThenErrWrongPost: "post/throw",
      mutateThenErr: "shape",
      errWhereNumThrown: "error/throw",
    })
    const detailOf = (name: string) => report.divergences.find((d) => d.key === `v:fx.ts#${name}`)!.detail
    expect(detailOf("wrongMsg")).toContain('Node threw RangeError: "too big"')
    expect(detailOf("wrongMsg")).toContain("message string length 7 vs 9")
    expect(detailOf("fieldErr")).toContain("the model builds no F")
    expect(detailOf("lookalikeErr")).toContain("the model builds no TypeErrorLookalike")
    expect(detailOf("aggregate")).toContain("the model builds no AggregateError")
    expect(detailOf("mutateThenErr")).toContain("$arg0: argument mutated by the call")
    // The Error arm of the node description carries the Node-side violations, as the throw arm does.
    const nodeOf = (name: string) => report.divergences.find((d) => d.key === `v:fx.ts#${name}`)!.minimal!.node
    expect(nodeOf("mutateThenErr")).toMatch(/^threw Error: "m" \[\$arg0: argument mutated by the call/)
    // A Node Error under a declared non-error thrown type is captured as the Error (error/throw), never as an unencodable thrown value.
    expect(detailOf("errWhereNumThrown")).toContain('Node threw TypeError: "m"')
    expect(nodeOf("errWhereNumThrown")).toBe('threw TypeError: "m"')
  }, 120000)
})

describe("classify: an error that the model has without its message (T-P6-644)", () => {
  const unsaid = (name: unknown = "SyntaxError", tag = "TsLean.JsError.withoutMessage", more: readonly unknown[] = []): unknown => ({ variant: [tag, { rec: [["name", name], ...more] }] })
  const syntaxError = { ctor: "SyntaxError", name: "SyntaxError", message: "Unexpected token" }
  const sig: CompareSignature = { ...SIG, throws: "opaque" }

  it("the same error is outside the model, and not agreed", () => {
    expect(verdict(nodeError(syntaxError), leanThrow(unsaid()), sig)).toEqual({ bucket: "outside", reason: "error-message" })
    expect(verdict(nodeError({ ...syntaxError, message: "" }), leanThrow(unsaid()), sig)).toEqual({ bucket: "outside", reason: "error-message" })
  })

  it("another error, another name, a value and a return stay a difference", () => {
    const others: readonly JsErrorInfo[] = [typeError("m"), { ctor: "RangeError", name: "RangeError", message: "SyntaxError" }, { ...syntaxError, name: "Mine" }, { ...syntaxError, ctor: "Mine" }]
    for (const error of others) expect(label(nodeError(error), leanThrow(unsaid()), sig), JSON.stringify(error)).toBe("divergence:error/throw")
    expect(detail(nodeError(typeError("m")), leanThrow(unsaid()), sig)).toContain("the model throws a SyntaxError")
    expect(label({ k: "throw", value: v("SyntaxError"), post: [], violations: [] }, leanThrow(unsaid()), sig)).toBe("divergence:throw/throw")
    expect(label({ k: "ok", value: v({ int: "1" }), post: [], violations: [] }, leanThrow(unsaid()), sig)).toBe("divergence:ok/throw")
    expect(label(nodeError(syntaxError), { k: "ok", value: v({ int: "1" }) }, sig)).toBe("divergence:error/ok")
  })

  it("a write and a mutation that differ stay a difference", () => {
    const writes: CompareSignature = { ...sig, mutated: [{ index: 0, type: { k: "num" } }] }
    expect(label(nodeError(syntaxError, [v({ int: "1" })]), leanThrow(unsaid(), [{ int: "1" }]), writes)).toBe("outside:error-message")
    expect(label(nodeError(syntaxError, [v({ int: "1" })]), leanThrow(unsaid(), [{ int: "2" }]), writes)).toBe("divergence:post/throw")
    expect(label(nodeError(syntaxError, [], ["$arg0: argument mutated by the call"]), leanThrow(unsaid()), sig)).toBe("divergence:shape")
  })

  it("only the library's own form says it: the text, another tag and a record with more in it do not", () => {
    for (const lean of ["SyntaxError", unsaid("SyntaxError", "SyntaxError"), unsaid({ int: "1" }), unsaid("SyntaxError", undefined, [["message", "m"]])]) {
      expect(label(nodeError(syntaxError), leanThrow(lean), sig), JSON.stringify(lean)).toBe("divergence:error/throw")
    }
  })
})

/* ---------------- captureNode / describeNode on a Node Error ---------------- */

describe("captureNode: a Node Error is captured as the Error whatever the declared thrown type (T-P6-43)", () => {
  const P = "t:fx#P" as TypeId
  const codec = valueCodec(typeTable([{ k: "record", id: P, name: "P", exact: true, fields: [{ name: "a", type: { k: "num" }, optional: false }] } as unknown as TsirTypeDecl]))
  const fn = (params: TsirType[], throws: DrtFunction["throws"], mutatesParams: number[] = []): DrtFunction => ({
    key: "v:fx.ts#f", module: "fx.ts", name: "f", kind: "function", exported: true, params, result: { k: "num" }, throws, refused: null,
    modulePath: "fx.ts", mutatesParams, mutatesCaptures: false, async: false,
  })
  const kase = (args: TslValue[]): DrtCase => ({ index: 0, args, request: "", illTyped: false, illTypedReason: null }) as unknown as DrtCase
  const threw = (argsAfter: unknown[]) => ({ k: "threw" as const, thrown: { k: "error" as const, error: typeError("m") }, argsAfter, erased: [] })

  it("a declared data thrown type (num, str) with a Node TypeError is k:error, not an unencodable thrown value", () => {
    for (const throws of [{ k: "num" }, { k: "str" }, ERROR_VALUE_TYPE, "opaque", null] as DrtFunction["throws"][]) {
      const node = captureNode(fn([{ k: "bool" }], throws), kase([v(true)]), threw([true]), codec)
      expect(node, JSON.stringify(throws)).toEqual({ k: "error", error: typeError("m"), post: [], violations: [] })
      expect(label(node, leanThrow({ int: "0" }), { ...SIG, throws: throws as CompareSignature["throws"] }), JSON.stringify(throws)).toBe("divergence:error/throw")
    }
  })

  it("the Error capture carries the declared-mutated post-state and the undeclared-mutation violations, and describeNode prints them", () => {
    const REC: TsirType = { k: "ref", decl: P }
    const declared = captureNode(fn([REC], ERROR_VALUE_TYPE, [0]), kase([v({ rec: [["a", { int: "1" }]] })]), threw([{ a: 2 }]), codec)
    expect(declared).toEqual({ k: "error", error: typeError("m"), post: [v({ rec: [["a", { int: "2" }]] })], violations: [] })
    const undeclared = captureNode(fn([REC], ERROR_VALUE_TYPE), kase([v({ rec: [["a", { int: "1" }]] })]), threw([{ a: 2 }]), codec)
    expect(undeclared.k === "error" && undeclared.violations).toEqual(["$arg0: argument mutated by the call (its encoding changed); the model has no post-state for it"])
    expect(describeNode(undeclared)).toBe('threw TypeError: "m" [$arg0: argument mutated by the call (its encoding changed); the model has no post-state for it]')
    expect(describeNode(declared)).toBe(`threw TypeError: "m" post ${JSON.stringify([{ rec: [["a", { int: "2" }]] }])}`)
  })
})
