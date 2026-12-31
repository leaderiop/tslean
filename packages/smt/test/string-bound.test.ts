// T-RUN-10 (C06.10): a string input's length bound covers the literals the
// function compares it with. Before, every top-level string parameter was
// asserted `(<= (seq.len s) depth)`, so `coupon === "FLASH"` was dead at the
// default depth 3 and a buggy function was reported BOUNDED. The bound is now
// S = max(depth, L), L derived from the function's own string literals and
// `.length` thresholds (spec 010 section 6), capped at STRING_BOUND_CAP. The
// TSIR mirrors what the front-end emits for the quoted TypeScript.

import { createHash } from "node:crypto"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"

import type { TsirExpr, TsirModule, TsirStmt, TsirType } from "@ts-lean/tsir"
import { RESULT_LOCAL, programTypeTable } from "@ts-lean/tsir"
import { STRING_BOUND_CAP, encodeFunction, smtName, stringBound } from "../src/encode.ts"
import { canonicalSymbol } from "../src/names.ts"
import { parseModel, replayCounterexample } from "../src/reify.ts"
import { solveQueries, type SolvedQuery } from "../src/solve.ts"
import { inProcessTarget } from "./support/in-process-target.ts"

const target = inProcessTarget()

const SP = { file: "index.ts", start: 0, end: 0, line: 1, column: 1 }
const NUM: TsirType = { k: "num" }
const BOOL: TsirType = { k: "bool" }
const STR: TsirType = { k: "str" }
const litType = (value: string): TsirType => ({ k: "lit", value }) as TsirType
const REC: TsirType = { k: "ref", decl: "t:index.ts#R" } as TsirType
const x = <T>(node: unknown): T => node as T
const v = (name: string, type: TsirType = NUM): TsirExpr => x({ k: "var", ref: `l:${name}`, type, span: SP })
const n = (value: number): TsirExpr =>
  value < 0
    ? x({ k: "num", op: "neg", args: [{ k: "lit", value: -value, type: { k: "lit", value: -value }, span: SP }], type: NUM, span: SP })
    : x({ k: "lit", value, type: { k: "lit", value }, span: SP })
const s = (value: string): TsirExpr => x({ k: "lit", value, type: litType(value), span: SP })
const op = (o: string, ...args: TsirExpr[]): TsirExpr =>
  x({ k: "num", op: o, args, type: ["lt", "le", "gt", "ge", "eq", "ne"].includes(o) ? BOOL : NUM, span: SP })
const eq = (l: TsirExpr, r: TsirExpr): TsirExpr => x({ k: "eq", l, r, negate: false, strict: true, type: BOOL, span: SP })
const and = (l: TsirExpr, r: TsirExpr): TsirExpr => x({ k: "logic", op: "and", l, r, type: BOOL, span: SP })
const len = (obj: TsirExpr): TsirExpr => x({ k: "field", obj, name: "length", optionalChain: false, type: NUM, span: SP })
const field = (obj: TsirExpr, name: string, type: TsirType): TsirExpr => x({ k: "field", obj, name, optionalChain: false, type, span: SP })
const at = (arr: TsirExpr, index: TsirExpr, type: TsirType): TsirExpr => x({ k: "index", arr, index, type, span: SP })
const concat = (...parts: TsirExpr[]): TsirExpr => x({ k: "strConcat", parts, type: STR, span: SP })
const floor = (arg: TsirExpr): TsirExpr =>
  x({ k: "libCall", form: "Math.floor", model: "lib:es/Math#floor", receiver: null, args: [arg], type: NUM, span: SP })
const R = x<TsirExpr>({ k: "var", ref: RESULT_LOCAL, type: NUM, span: SP })
const ret = (value: TsirExpr): TsirStmt => x({ k: "return", value })
const iff = (cond: TsirExpr, then: TsirStmt[], otherwise: TsirStmt[] = []): TsirStmt => x({ k: "if", cond, then, else: otherwise })
const letConst = (name: string, init: TsirExpr): TsirStmt => x({ k: "let", id: `l:${name}`, name, type: NUM, mutable: false, init })
const ge0 = op("ge", R, n(0))

function moduleOf(
  name: string,
  params: readonly { readonly name: string; readonly type: TsirType }[],
  body: readonly TsirStmt[],
  ensures: readonly TsirExpr[],
  requires: readonly TsirExpr[] = [],
): TsirModule {
  return x({
    path: "index.ts",
    types: [
      { k: "record", id: "t:index.ts#R", name: "R", exact: true, fields: [{ name: "s", type: STR, optional: false }, { name: "n", type: NUM, optional: false }] },
    ],
    functions: [
      {
        id: `v:index.ts#${name}`,
        name,
        exported: true,
        typeParams: [],
        params: params.map((p) => ({ id: `l:${p.name}`, name: p.name, type: p.type })),
        result: NUM,
        throws: null,
        effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] },
        ownership: null,
        body,
        span: SP,
        specs: { requires, ensures },
      },
    ],
    constants: [],
    externals: [],
    assumptions: [],
  })
}

function binding(model: string, name: string): string | undefined {
  return parseModel(model).find((e) => canonicalSymbol(e.name) === canonicalSymbol(smtName(`l:${name}`)))?.value
}

async function specOf(tsir: TsirModule, fnName: string, depth: number, localize = false): Promise<SolvedQuery> {
  const results = await solveQueries(tsir, fnName, depth, { timeoutMs: 20_000, localize })
  const spec = results.find((r) => r.name === "spec")
  if (spec === undefined) throw new Error(`${fnName}: no spec query`)
  return spec
}

function scriptHash(tsir: TsirModule, fnName: string, depth: number): string {
  const fn = tsir.functions.find((f) => f.name === fnName)!
  return createHash("sha256").update(encodeFunction(tsir, fnName, depth, fn.specs ?? undefined).script).digest("hex")
}

const tempDirs: string[] = []
afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

// //@ requires qty >= 1 && qty <= 100
// //@ ensures __result >= 0
// export function price(qty: number, coupon: string): number {
//   const n = Math.floor(qty)
//   if (coupon === "FLASH" && n > 10) { return -1 }
//   return n
// }
const priceOf = (buggy: boolean): TsirModule =>
  moduleOf(
    "price",
    [{ name: "qty", type: NUM }, { name: "coupon", type: STR }],
    [letConst("n", floor(v("qty"))), iff(and(eq(v("coupon", STR), s("FLASH")), op("gt", v("n"), n(10))), [ret(buggy ? n(-1) : n(0))]), ret(v("n"))],
    [ge0],
    [and(op("ge", v("qty"), n(1)), op("le", v("qty"), n(100)))],
  )
const PRICE_SRC = [
  "export function price(qty: number, coupon: string): number {",
  "  const n = Math.floor(qty)",
  '  if (coupon === "FLASH" && n > 10) { return -1 }',
  "  return n",
  "}",
  "",
].join("\n")

/** `if (<cond>) return -1; return 0` over one string parameter `s`, `ensures __result >= 0`. */
const guarded = (name: string, cond: TsirExpr, type: TsirType = STR): TsirModule =>
  moduleOf(name, [{ name: "s", type }], [iff(cond, [ret(n(-1))]), ret(n(0))], [ge0])

describe("the string bound reaches the function's own literals (T-RUN-10)", () => {
  it("case 1: coupon === \"FLASH\" is refuted at every depth, not BOUNDED below its length", async () => {
    for (const depth of [1, 3, 4, 5]) {
      const spec = await specOf(priceOf(true), "price", depth)
      expect(spec, `depth ${depth}`).toMatchObject({ kind: "counterexample" })
      if (spec.kind !== "counterexample") continue
      const coupon = binding(spec.model, "coupon")
      expect(coupon, `depth ${depth}`).toBeDefined()
    }
  }, 120_000)

  it("case 1: the counterexample {qty: 11.., coupon: \"FLASH\"} replays on the real TypeScript (a string longer than depth decodes)", async () => {
    const tsir = priceOf(true)
    const spec = await specOf(tsir, "price", 3)
    expect(spec).toMatchObject({ kind: "counterexample", exact: true })
    if (spec.kind !== "counterexample") return
    const dir = mkdtempSync(join(tmpdir(), "tslean-strbound-"))
    tempDirs.push(dir)
    writeFileSync(join(dir, "index.ts"), PRICE_SRC)
    const evidence = await replayCounterexample(join(dir, "index.ts"), tsir, "price", { model: spec.model, depth: spec.depth }, { target })
    expect(evidence.confirmed).toBe(true)
    expect(evidence.args[1]).toBe("FLASH")
    expect(evidence.args[0]).toBeGreaterThanOrEqual(11)
    expect(evidence.replay).toEqual({ status: "ok", detail: -1 })
  }, 120_000)

  it("case 2: s.length > 10 (either operand order) is refuted at depth 3", async () => {
    expect(await specOf(guarded("lenGt", op("gt", len(v("s", STR)), n(10))), "lenGt", 3)).toMatchObject({ kind: "counterexample" })
    expect(await specOf(guarded("lenLt", op("lt", n(10), len(v("s", STR)))), "lenLt", 3)).toMatchObject({ kind: "counterexample" })
  }, 120_000)

  it("case 2: s.length === 6 is refuted at depth 3", async () => {
    expect(await specOf(guarded("lenEq", op("eq", len(v("s", STR)), n(6))), "lenEq", 3)).toMatchObject({ kind: "counterexample" })
  }, 60_000)

  // The task text writes `s + "x" === "abcdef"`, which no s satisfies (it ends in "f"); "abcdex" keeps its point: the input is 5 long.
  it("case 2: s + \"x\" === \"abcdex\" is refuted at depth 3 (the input s = \"abcde\" is 5 long)", async () => {
    const spec = await specOf(guarded("cat", eq(concat(v("s", STR), s("x")), s("abcdex"))), "cat", 3)
    expect(spec).toMatchObject({ kind: "counterexample" })
    if (spec.kind === "counterexample") expect(binding(spec.model, "s")).toBeDefined()
  }, 60_000)

  it("case 2: a string literal type parameter longer than depth is not vacuous (coupon: \"FLASH\")", async () => {
    const tsir = moduleOf("lit", [{ name: "coupon", type: litType("FLASH") }], [ret(n(-1))], [ge0])
    expect(await specOf(tsir, "lit", 3)).toMatchObject({ kind: "counterexample" })
  }, 60_000)

  it("case 3: the fixed function stays BOUNDED at depth 3", async () => {
    expect(await specOf(priceOf(false), "price", 3)).toMatchObject({ kind: "bounded", depth: 3 })
    const fixedLen = moduleOf("fixedLen", [{ name: "s", type: STR }], [iff(op("gt", len(v("s", STR)), n(10)), [ret(n(1))]), ret(n(0))], [ge0])
    expect(await specOf(fixedLen, "fixedLen", 3)).toMatchObject({ kind: "bounded", depth: 3 })
  }, 120_000)

  it("case 4: a literal longer than the cap is unknown with the cap reason at every depth, never BOUNDED", async () => {
    const long = "x".repeat(STRING_BOUND_CAP + 1)
    const tsir = guarded("long", eq(v("s", STR), s(long)))
    for (const depth of [1, 3, 5]) {
      const spec = await specOf(tsir, "long", depth)
      expect(spec, `depth ${depth}`).toEqual({
        name: "spec",
        kind: "unknown",
        reason: `unsupported forms truncate the unrolling: string literal of ${STRING_BOUND_CAP + 1} code units exceeds the string bound cap ${STRING_BOUND_CAP}`,
      })
    }
    const threshold = guarded("longLen", op("gt", len(v("s", STR)), n(1000)))
    const spec = await specOf(threshold, "longLen", 3)
    expect(spec.kind).toBe("unknown")
    if (spec.kind === "unknown") expect(spec.reason).toContain(`string length threshold of 1001 code units exceeds the string bound cap ${STRING_BOUND_CAP}`)
  }, 120_000)

  it("case 4: a literal of exactly the cap is reached; the cap never lowers a --depth the user chose", () => {
    const types = programTypeTable([])
    const atCap = guarded("atCap", eq(v("s", STR), s("y".repeat(STRING_BOUND_CAP))))
    expect(stringBound(atCap.functions[0]!, undefined, 3, types)).toEqual({ bound: STRING_BOUND_CAP, reasons: [] })
    const over = guarded("over", eq(v("s", STR), s("y".repeat(STRING_BOUND_CAP + 1))))
    // At a depth that already covers the literal nothing is widened, so nothing is refused.
    expect(stringBound(over.functions[0]!, undefined, STRING_BOUND_CAP + 1, types)).toEqual({ bound: STRING_BOUND_CAP + 1, reasons: [] })
    expect(encodeFunction(over, "over", STRING_BOUND_CAP + 1, over.functions[0]!.specs ?? undefined).unsupported).toEqual([])
  })

  it("a timed-out string query is unknown, never BOUNDED (T-TRK-22 precedent)", async () => {
    const tsir = guarded("slow", eq(v("s", STR), s("z".repeat(STRING_BOUND_CAP))))
    const results = await solveQueries(tsir, "slow", 3, { timeoutMs: 1, localize: false })
    const spec = results.find((r) => r.name === "spec")
    expect(spec?.kind).not.toBe("bounded")
  }, 60_000)

  it("case 5: a function whose strings fit in depth encodes byte-identically to main", () => {
    // Golden sha256 of each script, captured from main's encode.ts (caa941ed) before the change. Since T-P6-448
    // the declaration of the module's record, which none of them uses, is left out, since T-P6-683 the number type and its functions have -0, and since T-P6-782
    // there is the line of `numAbs`; nothing else differs (without that line each script has the hash that it had).
    const shortLit = guarded("shortLit", eq(v("s", STR), s("ab")))
    const shortLen = guarded("shortLen", op("gt", len(v("s", STR)), n(2)))
    const arr = moduleOf(
      "arr",
      [{ name: "xs", type: { k: "array", elem: STR, readonly: true } as TsirType }, { name: "s", type: STR }],
      [iff(and(eq(v("s", STR), s("abc")), op("gt", len(v("xs", { k: "array", elem: STR, readonly: true } as TsirType)), n(1))), [ret(n(-1))]), ret(n(0))],
      [ge0],
    )
    expect(scriptHash(shortLit, "shortLit", 3)).toBe("fcbe5b81f4b445cf75054077e6c841678fc45e4a96ee8f5874b76adc78f3de12")
    expect(scriptHash(shortLen, "shortLen", 3)).toBe("2417e0b5baa3c80e152fe87546da396f05d39a24077a9a2280f63d1928ddfec5")
    expect(scriptHash(priceOf(true), "price", 5)).toBe("fa0eb5b2bbd727026e34d0cd714e65d1da8d17b9dc3ca21393d71ee08d22ca8c")
    expect(scriptHash(arr, "arr", 3)).toBe("072360ad66f1730e7e22fea708058df5ccb5cc539df742284f1bdeb718e9bdf0")
  })

  it("case 6: localization reports the smallest unroll depth without dropping a counterexample that needs L = 5", async () => {
    for (const depth of [5, 8]) {
      const spec = await specOf(priceOf(true), "price", depth, true)
      expect(spec, `depth ${depth}`).toMatchObject({ kind: "counterexample", depth: 1 })
    }
  }, 120_000)
})

describe("which positions the string bound applies to (spec 010 section 6, T-RUN-10)", () => {
  const ARR_NUM: TsirType = { k: "array", elem: NUM, readonly: true } as TsirType
  const ARR_STR: TsirType = { k: "array", elem: STR, readonly: true } as TsirType

  it("a top-level string parameter gets S, an array parameter keeps depth", async () => {
    // f(xs: number[], s: string) { if (s === "FLASH" && xs.length > 3) return -1; return 0 }
    const tsir = moduleOf(
      "mixed",
      [{ name: "xs", type: ARR_NUM }, { name: "s", type: STR }],
      [iff(and(eq(v("s", STR), s("FLASH")), op("gt", len(v("xs", ARR_NUM)), n(3))), [ret(n(-1))]), ret(n(0))],
      [ge0],
    )
    const { script } = encodeFunction(tsir, "mixed", 3, tsir.functions[0]!.specs ?? undefined)
    expect(script).toContain(`(assert (<= (seq.len ${smtName("l:xs")}) 3))`)
    expect(script).toContain(`(assert (<= (seq.len ${smtName("l:s")}) 5))`)
    // Array inputs have at most N elements: the branch needs four, so BOUNDED(3) is the true answer.
    expect(await specOf(tsir, "mixed", 3)).toMatchObject({ kind: "bounded", depth: 3 })
  }, 60_000)

  it("a string record field is unbounded in length (no widening, no bound)", async () => {
    // f(r: R) { if (r.n >= 5 && r.s.length > r.n) return -1; return 0 }: needs r.s of length >= 6
    const rs = field(v("r", REC), "s", STR)
    const rn = field(v("r", REC), "n", NUM)
    const tsir = moduleOf("rec", [{ name: "r", type: REC }], [iff(and(op("ge", rn, n(5)), op("gt", len(rs), rn)), [ret(n(-1))]), ret(n(0))], [ge0])
    const { script } = encodeFunction(tsir, "rec", 3, tsir.functions[0]!.specs ?? undefined)
    expect(script).not.toMatch(/\(assert \(<= \(seq\.len \(/)
    expect(await specOf(tsir, "rec", 3)).toMatchObject({ kind: "counterexample" })
  }, 60_000)

  it("a string array element is unbounded in length (the array keeps depth)", async () => {
    // f(xs: string[]) { if (xs.length > 0 && xs[0].length > 5) return -1; return 0 }
    const xs = v("xs", ARR_STR)
    const tsir = moduleOf("elems", [{ name: "xs", type: ARR_STR }], [iff(and(op("gt", len(xs), n(0)), op("gt", len(at(xs, n(0), STR)), n(5))), [ret(n(-1))]), ret(n(0))], [ge0])
    const { script } = encodeFunction(tsir, "elems", 3, tsir.functions[0]!.specs ?? undefined)
    expect(script).toContain(`(assert (<= (seq.len ${smtName("l:xs")}) 3))`)
    expect(script).not.toMatch(/\(assert \(<= \(seq\.len \(seq\.nth/)
    expect(await specOf(tsir, "elems", 3)).toMatchObject({ kind: "counterexample" })
  }, 60_000)
})

describe("stringBound (T-RUN-10)", () => {
  const types = programTypeTable([])
  const fnOf = (tsir: TsirModule) => tsir.functions[0]!
  it("is depth when every literal fits, else the longest literal or one more than a length threshold", () => {
    expect(stringBound(fnOf(guarded("a", eq(v("s", STR), s("ab")))), undefined, 3, types)).toEqual({ bound: 3, reasons: [] })
    expect(stringBound(fnOf(priceOf(true)), undefined, 3, types)).toEqual({ bound: 5, reasons: [] })
    expect(stringBound(fnOf(guarded("b", op("ge", len(v("s", STR)), n(7)))), undefined, 3, types)).toEqual({ bound: 8, reasons: [] })
    // A `.length` of an array is not a string threshold.
    const ARR_NUM: TsirType = { k: "array", elem: NUM, readonly: true } as TsirType
    expect(stringBound(fnOf(guarded("c", op("gt", len(v("s", ARR_NUM)), n(9)), ARR_NUM)), undefined, 3, types)).toEqual({ bound: 3, reasons: [] })
  })

  it("reads the spec expressions it is given", () => {
    const fn = fnOf(guarded("d", eq(v("s", STR), s("a"))))
    expect(stringBound(fn, { requires: [eq(v("s", STR), s("abcdefg"))], ensures: [] }, 3, types).bound).toBe(7)
    expect(stringBound(fn, { requires: [], ensures: [op("lt", len(v("s", STR)), n(12))] }, 3, types).bound).toBe(13)
  })

  it("counts UTF-16 code units, not code points", () => {
    expect(stringBound(fnOf(guarded("e", eq(v("s", STR), s("😀😀")))), undefined, 1, types).bound).toBe(4)
  })

  it("reads switch case literals", () => {
    const sw = x<TsirStmt>({ k: "switch", scrutinee: v("s", STR), cases: [{ match: { k: "literal", values: ["SUMMER"] }, body: [ret(n(-1))], fallsThrough: false }], default: null })
    const tsir = moduleOf("sw", [{ name: "s", type: STR }], [sw, ret(n(0))], [ge0])
    expect(stringBound(fnOf(tsir), undefined, 3, types).bound).toBe(6)
  })
})

describe("the walk for the bound (T-P6-435)", () => {
  const boundOf = (type: TsirType, body: readonly TsirStmt[] = []): number => {
    const module = moduleOf("f", [{ name: "a", type }], body, [])
    return stringBound(module.functions[0]!, undefined, 3, programTypeTable([module])).bound
  }

  it("enters a type that is held twice once, however many ways lead to it", () => {
    let reads = 0
    const leaf = Object.defineProperty({ k: "lit" }, "value", { enumerable: true, get: () => (reads++, "FLASH") })
    let type = x<TsirType>(leaf)
    for (let i = 0; i < 18; i++) type = x({ k: "tuple", elems: [type, type], readonly: true })
    expect(boundOf(type)).toBe(5)
    expect(reads).toBeLessThan(10)
  })

  it("does not use the stack for the depth of a type or of an expression", () => {
    let type = litType("FLASH")
    let sum = op("add", len(v("a", STR)), n(1))
    for (let i = 0; i < 50_000; i++) {
      type = x({ k: "array", elem: type, readonly: true })
      sum = op("add", sum, n(1))
    }
    expect(boundOf(type, [ret(sum)])).toBe(5)
  })
})
