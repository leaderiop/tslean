// T-PS-16: the SMT symbols spelled from program names are injective. Before
// the fix, `smtName` mapped `:` and `#` to `_` and a fresh copy appended
// `_<n>`, record symbols dropped `|`/`\` and used the record's bare name,
// and reify fell back to a parameter's bare source name when its symbol was
// missing from the model. Each `describe` below failed on that code with a
// wrong verdict or a lost one (recorded per test).

import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"

import type { TsirExpr, TsirModule, TsirStmt, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { RESULT_LOCAL } from "@ts-lean/tsir"
import { runCheck } from "../src/check.ts"
import { encodeFunction } from "../src/encode.ts"
import {
  canonicalSymbol,
  decodeSymbol,
  escapeName,
  localCopySymbol,
  localSymbol,
  recordCtorSymbol,
  recordSortSymbol,
  selectorSymbol,
  unescapeName,
} from "../src/names.ts"
import { parseModel, reifyInputs, replayCounterexample, symbolForParam } from "../src/reify.ts"
import { solveQueries } from "../src/solve.ts"
import { inProcessTarget } from "./support/in-process-target.ts"

const target = inProcessTarget()

const SP = { file: "index.ts", start: 0, end: 0, line: 1, column: 1 }
const NUM: TsirType = { k: "num" }
const BOOL: TsirType = { k: "bool" }
const local = (id: string, type: TsirType = NUM): TsirExpr => ({ k: "var", ref: id, type, span: SP }) as unknown as TsirExpr
const v = (name: string, type: TsirType = NUM): TsirExpr => local(`l:${name}`, type)
const lit = (value: number): TsirExpr => ({ k: "lit", value, type: NUM, span: SP }) as unknown as TsirExpr
const op = (o: string, ...args: TsirExpr[]): TsirExpr => ({ k: "num", op: o, args, type: ["lt", "le", "gt", "ge", "eq", "ne"].includes(o) ? BOOL : NUM, span: SP }) as unknown as TsirExpr
const field = (obj: TsirExpr, name: string, type: TsirType = NUM): TsirExpr => ({ k: "field", obj, name, optionalChain: false, type, span: SP }) as unknown as TsirExpr
const R = { k: "var", ref: RESULT_LOCAL, type: NUM, span: SP } as unknown as TsirExpr
const ret = (value: TsirExpr): TsirStmt => ({ k: "return", value }) as TsirStmt
const letS = (id: string, init: TsirExpr, type: TsirType = NUM): TsirStmt => ({ k: "let", id, name: id.replace(/^l:/, "").replace(/#.*$/, ""), type, init, mutable: false, span: SP }) as unknown as TsirStmt
const assign = (id: string, value: TsirExpr): TsirStmt => ({ k: "assign", target: { k: "local", local: id }, value, span: SP }) as unknown as TsirStmt

interface Param { readonly name: string; readonly type?: TsirType }

function moduleOf(name: string, params: readonly Param[], body: readonly TsirStmt[], ensures: readonly TsirExpr[], types: readonly TsirTypeDecl[] = []): TsirModule {
  return {
    path: "index.ts",
    types,
    functions: [
      {
        id: `v:index.ts#${name}`,
        name,
        exported: true,
        typeParams: [],
        params: params.map((p) => ({ id: `l:${p.name}`, name: p.name, type: p.type ?? NUM })),
        result: NUM,
        throws: null,
        effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] },
        ownership: null,
        body,
        span: SP,
        specs: { requires: [], ensures },
      },
    ],
    constants: [],
    externals: [],
    assumptions: [],
  } as unknown as TsirModule
}

const tempDirs: string[] = []
afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function moduleFile(source: string): string {
  const dir = mkdtempSync(join(tmpdir(), "tslean-names-"))
  tempDirs.push(dir)
  writeFileSync(join(dir, "index.ts"), source)
  return join(dir, "index.ts")
}

/** Every symbol the script declares (constants, functions, sorts,
 * constructors, selectors), as SMT-LIB compares them. */
function declaredSymbols(script: string): readonly string[] {
  const symbols: string[] = []
  const sym = String.raw`(\|[^|]*\||[^\s()|]+)`
  for (const m of script.matchAll(new RegExp(String.raw`\((?:declare-const|declare-fun|define-fun)\s+${sym}`, "g"))) symbols.push(m[1]!)
  for (const m of script.matchAll(new RegExp(String.raw`\(declare-datatypes \(\(${sym} 0\)\) \(\(\(${sym}((?:\s+\(${sym}[^()]*(?:\([^()]*(?:\([^()]*\)[^()]*)*\)[^()]*)*\))*)\)\)\)`, "g"))) {
    symbols.push(m[1]!, m[2]!)
    for (const s of m[3]!.matchAll(new RegExp(String.raw`\(${sym}`, "g"))) symbols.push(s[1]!)
  }
  return symbols.map(canonicalSymbol)
}

function expectDistinct(symbols: readonly string[]): void {
  const seen = new Map<string, number>()
  for (const s of symbols) seen.set(s, (seen.get(s) ?? 0) + 1)
  expect([...seen].filter(([, count]) => count > 1).map(([s]) => s)).toEqual([])
}

describe("a parameter and a numbered local that spelled one symbol (T-P0-58 ids)", () => {
  // `let r = x; { const x = r + x_2_1; r = x } return r` — the inner `x`
  // shadows the parameter, so the front end gives it the id `l:x#2`, and
  // the encoder's first fresh copy of it was `l_x_2_1`: the parameter
  // `x_2_1`'s symbol. Main: Z3 rejected the second declaration and both
  // queries were `unknown` ("constant 'l_x_2_1' … already declared"), a
  // real bug unreported.
  const params = ["x", "x_2_1", "x_2_2", "x_2_3"].map((name) => ({ name }))
  const body = [
    letS("l:r", v("x")),
    letS("l:x#2", op("add", v("r"), v("x_2_1"))),
    assign("l:r", local("l:x#2")),
    ret(v("r")),
  ]
  const source = "export function shadow(x: number, x_2_1: number, x_2_2: number, x_2_3: number): number {\n  let r = x\n  {\n    const x = r + x_2_1\n    r = x\n  }\n  return r\n}\n"
  const tsir = moduleOf("shadow", params, body, [op("gt", R, v("x"))])

  it("declares one symbol for each, and the query runs", () => {
    const encoded = encodeFunction(tsir, "shadow", 3, { requires: [], ensures: [op("gt", R, v("x"))] })
    expect(encoded.unsupported).toEqual([])
    const symbols = declaredSymbols(encoded.script)
    expectDistinct(symbols)
    for (const p of params) expect(symbols).toContain(canonicalSymbol(localSymbol(`l:${p.name}`)))
    expect(symbols.filter((s) => decodeSymbol(s)?.kind === "v" && (decodeSymbol(s) as { id: string }).id === "l:x#2")).not.toHaveLength(0)
  })

  it("is REFUTED (x_2_1 <= 0), confirmed on the real TypeScript", async () => {
    const [spec] = await solveQueries(tsir, "shadow", 3, { timeoutMs: 60_000 })
    expect(spec).toMatchObject({ name: "spec", kind: "counterexample", exact: true })
    if (spec?.kind !== "counterexample") return
    const evidence = await replayCounterexample(moduleFile(source), tsir, "shadow", { model: spec.model, depth: spec.depth, query: "spec", exact: spec.exact }, { target })
    expect(evidence.confirmed).toBe(true)
    // The real result is not above x (x_2_1 <= 0, or a NaN / infinity).
    const [x] = evidence.args as number[]
    expect(evidence.replay.status).toBe("ok")
    expect((evidence.replay.detail as number) > x!).toBe(false)
  }, 120_000)
})

describe("a parameter spelled like an encoder symbol (reify's reverse map)", () => {
  // `half(result, x)` reads only `x`: the model binds no symbol for the
  // parameter `result`, so replay must default it. Main: reify fell back to
  // the parameter's bare name, found the encoder's `result` constant (the
  // JsNum 0.5-ish fraction), decoded it as the boolean input, and the real
  // bug `half(false, 1) === 0.5` was reported as an unconfirmed "encoder
  // bug" instead of REFUTED.
  const tsir = moduleOf("half", [{ name: "result", type: BOOL }, { name: "x" }], [ret(op("div", v("x"), lit(2)))], [])
  const source = "export function half(result: boolean, x: number): number {\n  return x / 2\n}\n"

  it("defaults the unread parameter and confirms the no-fail counterexample", async () => {
    const [noFail] = await solveQueries(tsir, "half", 3, { timeoutMs: 60_000 })
    expect(noFail).toMatchObject({ name: "no-fail", kind: "counterexample" })
    if (noFail?.kind !== "counterexample") return
    expect(parseModel(noFail.model).map((e) => canonicalSymbol(e.name))).toContain("result")
    const evidence = await replayCounterexample(moduleFile(source), tsir, "half", { model: noFail.model, depth: noFail.depth, query: "no-fail", exact: noFail.exact }, { target })
    expect(evidence.confirmed).toBe(true)
    expect(evidence.defaulted).toEqual(["result"])
    expect(evidence.args[0]).toBe(false)
  }, 120_000)

  it("never reads a parameter from a model entry under its bare name", () => {
    const fn = tsir.functions[0]!
    const inputs = reifyInputs("(define-fun result () JsNum\n  (jsFrac 3))\n(define-fun x () JsNum\n  (jsInt 7))", fn, [0.5], tsir)
    expect(inputs.defaulted).toEqual(["result", "x"])
    expect(inputs.args).toEqual([false, 0])
  })
})

describe("record symbols: field names with `|`, and two records of one name", () => {
  // Main: `quoted` mapped `|` and `\` to `_`, so the fields "a|b" and "a_b"
  // of one record spelled one selector `|R.a_b|` (Z3 rejected the second:
  // `unknown`; had it accepted, `r["a|b"]` and `r.a_b` would be one value and
  // `__result === r.a_b` a false BOUNDED). Records were keyed by their bare
  // name, so two declarations named `P` declared the sort `|rec:P|` twice.
  const R_DECL = { k: "record", id: "t:index.ts#R", name: "R", exact: false, fields: [
    { name: "a|b", type: NUM, optional: false },
    { name: "a_b", type: NUM, optional: false },
    { name: "a\\b", type: NUM, optional: false },
  ] } as unknown as TsirTypeDecl
  const R_REF = { k: "ref", decl: "t:index.ts#R" } as TsirType

  it("`return r[\"a|b\"]` with `ensures __result === r.a_b` is REFUTED, confirmed on the real TypeScript", async () => {
    const tsir = moduleOf("pick", [{ name: "r", type: R_REF }], [ret(field(v("r", R_REF), "a|b"))], [op("eq", R, field(v("r", R_REF), "a_b"))], [R_DECL])
    const encoded = encodeFunction(tsir, "pick", 3, { requires: [], ensures: [op("eq", R, field(v("r", R_REF), "a_b"))] })
    expectDistinct(declaredSymbols(encoded.script))
    const [spec] = await solveQueries(tsir, "pick", 3, { timeoutMs: 60_000 })
    expect(spec).toMatchObject({ name: "spec", kind: "counterexample", exact: true })
    if (spec?.kind !== "counterexample") return
    const source = "export interface R { \"a|b\": number; a_b: number; \"a\\\\b\": number }\nexport function pick(r: R): number {\n  return r[\"a|b\"]\n}\n"
    const evidence = await replayCounterexample(moduleFile(source), tsir, "pick", { model: spec.model, depth: spec.depth, query: "spec", exact: spec.exact }, { target })
    expect(evidence.confirmed).toBe(true)
    const [r] = evidence.args as Record<string, number>[]
    expect(Object.keys(r!)).toEqual(["a|b", "a_b", "a\\b"])
    expect(r!["a|b"]).not.toBe(r!.a_b)
  }, 120_000)

  it("two record declarations named P are two sorts", async () => {
    const P1 = { k: "record", id: "t:index.ts#P", name: "P", exact: false, fields: [{ name: "x", type: NUM, optional: false }] } as unknown as TsirTypeDecl
    const P2 = { k: "record", id: "t:index.ts#f/P", name: "P", exact: false, fields: [{ name: "x", type: BOOL, optional: false }] } as unknown as TsirTypeDecl
    const P1_REF = { k: "ref", decl: "t:index.ts#P" } as TsirType
    const P2_REF = { k: "ref", decl: "t:index.ts#f/P" } as TsirType
    const cond = { k: "cond", test: field(v("q", P2_REF), "x", BOOL), then: field(v("p", P1_REF), "x"), else: lit(0), type: NUM, span: SP } as unknown as TsirExpr
    const tsir = moduleOf("both", [{ name: "p", type: P1_REF }, { name: "q", type: P2_REF }], [ret(cond)], [op("ge", R, lit(0))], [P1, P2])
    const encoded = encodeFunction(tsir, "both", 3, { requires: [], ensures: [op("ge", R, lit(0))] })
    expectDistinct(declaredSymbols(encoded.script))
    const [spec] = await solveQueries(tsir, "both", 3, { timeoutMs: 60_000 })
    expect(spec).toMatchObject({ name: "spec", kind: "counterexample" })
    if (spec?.kind !== "counterexample") return
    const inputs = reifyInputs(spec.model, tsir.functions[0]!, [0.5], tsir)
    const [p, q] = inputs.args as [{ x: number }, { x: boolean }]
    expect(q.x).toBe(true)
    expect(p.x >= 0).toBe(false)
  }, 120_000)
})

// A seeded generator (no randomness in outcomes: the seed is fixed).
function lcg(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 2 ** 32
  }
}

/** The alphabet of the adversarial names: SMT-LIB's special characters,
 * the old mapping's collapsed characters, the escape and separator
 * characters, non-ASCII, lone surrogates and whitespace. */
const ALPHABET = [":", "#", "_", "|", "\\", "%", "/", "a", "x", "2", "0", ".", "$", "é", "π", "\uD800", "\uDC00", " ", "(", ")", "\"", ";", "\n", "%0", "%005F", "l:", "-"]
/** The characters the pre-T-PS-16 spellings confused or split on. */
const CORE = [":", "#", "_", "|", "\\", "%", "/", "2"]

function strings(alphabet: readonly string[], length: number): readonly string[] {
  let layer = [""]
  for (let depth = 0; depth < length; depth += 1) layer = layer.flatMap((prefix) => alphabet.map((ch) => prefix + ch))
  return layer
}

function adversarialNames(): readonly string[] {
  const names = new Set<string>([""])
  // Every string of up to two symbols of the alphabet, every string of up to
  // four core characters …
  for (const length of [1, 2]) for (const name of strings(ALPHABET, length)) names.add(name)
  for (const length of [3, 4]) for (const name of strings(CORE, length)) names.add(name)
  // … seeded longer ones, and the spellings of the known collisions.
  const random = lcg(0x7516)
  for (let i = 0; i < 2000; i += 1) {
    const length = 3 + Math.floor(random() * 12)
    let name = ""
    for (let j = 0; j < length; j += 1) name += ALPHABET[Math.floor(random() * ALPHABET.length)]!
    names.add(name)
  }
  for (const name of ["l:x#2", "l:x_2", "l:x_2_7", "l:x#2_7", "l_x_2", "result", "g_4", "l:__result", "a|b", "a_b", "a\\b", "rec:P", "P.x"]) names.add(name)
  return [...names]
}

describe("injectivity over adversarial names (property)", () => {
  const names = adversarialNames()

  it("escapeName is a bijection onto its image: unescapeName inverts it, distinct names escape distinctly", () => {
    const problems: string[] = []
    const seen = new Map<string, string>()
    for (const name of names) {
      const escaped = escapeName(name)
      if (!/^[A-Za-z0-9_$#:.@%-]*$/.test(escaped)) problems.push(`${JSON.stringify(name)} escapes to ${escaped}`)
      if (unescapeName(escaped) !== name) problems.push(`${JSON.stringify(name)} does not round-trip`)
      const other = seen.get(escaped)
      if (other !== undefined && other !== name) problems.push(`${JSON.stringify(name)} and ${JSON.stringify(other)} both escape to ${escaped}`)
      seen.set(escaped, name)
    }
    expect(problems).toEqual([])
    expect(names.length).toBeGreaterThan(6000)
    // A non-canonical spelling is not an output of escapeName.
    expect(unescapeName("%0061")).toBeUndefined()
    expect(unescapeName("%00")).toBeUndefined()
    expect(unescapeName("%005f")).toBeUndefined()
    expect(unescapeName("a/b")).toBeUndefined()
  })

  it("every program symbol decodes back to exactly the name it was spelled from, and no two coincide", () => {
    const problems: string[] = []
    const owner = new Map<string, string>()
    const claim = (symbol: string, what: string, decoded: unknown): void => {
      // A valid SMT-LIB quoted symbol of printable ASCII, without the
      // characters the model parser splits on.
      if (!/^\|[!-~]*\|$/.test(symbol) || /[|\\()\s"]/.test(symbol.slice(1, -1))) problems.push(`${what}: ${symbol} is not a plain quoted symbol`)
      const before = owner.get(canonicalSymbol(symbol))
      if (before !== undefined && before !== what) problems.push(`${what} and ${before} both spell ${symbol}`)
      owner.set(canonicalSymbol(symbol), what)
      if (JSON.stringify(decodeSymbol(symbol)) !== JSON.stringify(decoded)) problems.push(`${what}: ${symbol} decodes to ${JSON.stringify(decodeSymbol(symbol))}`)
    }
    for (const [i, name] of names.entries()) {
      const partner = names[(i * 7 + 3) % names.length]!
      const q = JSON.stringify(name)
      claim(localSymbol(name), `v ${q}`, { kind: "v", id: name })
      for (const n of [0, 1, 2, 7, 12, 123]) claim(localCopySymbol(name, n), `v ${q} #${n}`, { kind: "v", id: name, copy: n })
      claim(recordSortSymbol(name), `rec ${q}`, { kind: "rec", record: name })
      claim(recordCtorSymbol(name), `mk ${q}`, { kind: "mk", record: name })
      claim(selectorSymbol(name, partner), `sel ${q} ${JSON.stringify(partner)}`, { kind: "sel", record: name, field: partner })
      claim(selectorSymbol(partner, name), `sel ${JSON.stringify(partner)} ${q}`, { kind: "sel", record: partner, field: name })
    }
    expect(problems.slice(0, 20)).toEqual([])
  })

  it("program symbols are disjoint from every internal symbol the encoder writes", () => {
    const internal = /^[A-Za-z0-9_-]+$/
    const clashes = names.flatMap((name) =>
      [localSymbol(name), localCopySymbol(name, 3), recordSortSymbol(name), recordCtorSymbol(name), selectorSymbol(name, name)].filter((symbol) => internal.test(canonicalSymbol(symbol))),
    )
    expect(clashes).toEqual([])
    for (const internalName of ["result", "bound-exceeded", "model-fail", "model-escape", "g_4", "fid_2", "iter_3", "hv_div0_5", "hv_le", "hv_fdiv", "fint", "fpart", "wf", "ordLt", "ordLe", "numFloor", "JsNum", "jsInt"]) {
      expect(decodeSymbol(internalName)).toBeUndefined()
    }
  })

  it("Z3 accepts one declaration per adversarial name, and the model names read back through the same map", async () => {
    const sample = names.filter((_, i) => i % 23 === 0)
    const decls = sample.map((name, i) => `(declare-const ${localSymbol(name)} Int)\n(assert (= ${localSymbol(name)} ${i}))`)
    const result = await runCheck(decls.join("\n"))
    expect(result.status).toBe("sat")
    const entries = parseModel(result.model ?? "")
    expect(entries).toHaveLength(sample.length)
    const misread = sample.filter((name, i) => {
      const entry = entries.find((e) => canonicalSymbol(e.name) === canonicalSymbol(symbolForParam({ id: name, name: "p", type: NUM } as never)))
      return entry?.value !== String(i) || JSON.stringify(decodeSymbol(entry.name)) !== JSON.stringify({ kind: "v", id: name })
    })
    expect(misread).toEqual([])
  }, 60_000)
})
