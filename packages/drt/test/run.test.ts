import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { FORM_REFUSALS, exportNameOf, typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirType, TsirTypeDecl, TypeId } from "@ts-lean/tsir"
import { outputOf } from "../../../tests/support/run-command.mjs"
import type { LeanAnswer, NodeCapture } from "../src/compare.ts"
import { captureNode, caseOf, classifyCase, functionSeed, generateCases, makeCase, placeFaults, runDrt, signatureOf } from "../src/run.ts"
import { OUTSIDE_PIN_EXEMPT, mergeReports, outsideDrift } from "../src/report.ts"
import type { CallLedger, DrtCase, DrtFunction, DrtOptions } from "../src/run.ts"
import type { DrtReport, FunctionReport } from "../src/report.ts"

/* T-P4-05: Node-side observations against a hand-written fake oracle, and
 * `captureNode`. Nothing here needs the corpus or the real `tsl-oracle`; the
 * sections that do (the mutating proxy, the T-P4-12 sentinel strings,
 * determinism) moved to packages/cli/test/drt-gate.test.ts (T-PIPE-05). */

const ENV = (globalThis as unknown as { readonly process: { readonly env: Readonly<Record<string, string | undefined>>; readonly execPath: string } }).process
const SEED = 0x5eed4051
/** Deliberately unsorted: the report must sort `modules` by path (T-CLAIM-04). */
const MODULES: DrtOptions["modules"] = [
  { path: "apps/zeta.ts", tsirHash: "b".repeat(64) },
  { path: "apps/alpha.ts", tsirHash: "a".repeat(64) },
]

/* ---------------- 2. Node-side observations against a fake oracle ---------------- */

const FIXTURE = `
export interface P { a: number }
export interface Thrown { code: number }
export function extraField(n: number): P { return { a: 1, b: n } as P }
export function classInstance(n: number): P { class Box { a = 1 } return new Box() }
export function mutateArg(xs: number[]): number { xs.push(1); return 0 }
export function typeError(n: number): number { if (n > 5) throw new TypeError("too big"); return 0 }
export function spin(n: number): number { while (n > 0) { /* never */ } return 0 }
export function negZero(n: number): number { return -0 }
export function lostSign(n: number): number { return -0 }
export function quarter(n: number): number { return n / 4 }
export function offQuarter(n: number): number { return n / 4 }
export function echo(s: string): string { return s }
export function wrongType(n: number): number { return (n > 0 ? "pos" : 0) as unknown as number }
export function throwsRecord(n: number): number { if (n > 0) throw { code: n }; return 0 }
export function nanString(n: number): string { return "NaN" }
export function throwNanString(n: number): number { throw "NaN" }
export function throwNan(n: number): number { throw Number.NaN }
export function bump(c: P): number { c.a = c.a + 1; return c.a }
export function bumpWrongPost(c: P): number { c.a = c.a + 1; return c.a }
export function bumpNoPost(c: P): number { c.a = c.a + 1; return c.a }
export function bumpThenThrow(c: P): number { c.a = c.a + 1; throw "x" }
export function bumpThenThrowWrongPost(c: P): number { c.a = c.a + 1; throw "x" }
export function bumpAt(n: number, c: P): number { c.a = c.a + n; return n }
export function bumpBoth(a: P, b: P): number { a.a = a.a + 1; b.a = b.a + 10; return 0 }
export function bumpBothWrongSecond(a: P, b: P): number { a.a = a.a + 1; b.a = b.a + 10; return 0 }
export function bumpUndeclaredSecond(a: P, b: P): number { a.a = a.a + 1; b.a = b.a + 1; return 0 }
export function pureButPosted(n: number): number { return n }
let calls = 0
export function counter(n: number): number { calls += 1; return calls }
export const echoAt = <T>(x: T): T => x
export default function pickFirst<T>(a: T, b: T): T { return a }
export class Init { readonly a = 6; readonly b: number; readonly c = "x"; constructor(b: number) { this.b = b } get twice(): number { return this.b * 2 } get thrice(): number { return this.b * 3 } static of(b: number): Init { return new Init(b) } }
export function initRecord(b: number): Init { return new Init(b) }
export function initPair(b: number): readonly Init[] { return [new Init(b), Init.of(b)] }
export function initExtra(b: number): Init { const i = new Init(b); (i as unknown as { d: number }).d = 1; return i }
`

/** A second module (one default export per module): a plain function the module exports as its default export (T-P4-18). */
const DEFAULT_FIXTURE = `
export default function quadruple(n: number): number { return n * 4 }
`

/** A hand-written model of the fixture speaking the oracle protocol. */
const FAKE_ORACLE = `
const zero = { int: "0" }
const initRec = (v) => ({ rec: [["a", { int: "6" }], ["b", v], ["c", "x"]] })
const num = (v) => v === "NaN" ? NaN : v === "+Inf" ? Infinity : v === "-Inf" ? -Infinity : "negZero" in v ? -0 : "int" in v ? Number(v.int) : null
const whole = (n) => Object.is(n, -0) ? { negZero: true } : { int: String(n) }
const models = {
  extraField: () => ({ ok: { rec: [["a", { int: "1" }]] } }),
  classInstance: () => ({ ok: { rec: [["a", { int: "1" }]] } }),
  mutateArg: () => ({ ok: zero }),
  typeError: () => ({ ok: zero }),
  spin: () => ({ ok: zero }),
  negZero: () => ({ ok: { negZero: true } }),
  // Planted: the model answers 0 where Node answers -0.
  lostSign: () => ({ ok: zero }),
  quarter: ([v]) => {
    const n = num(v)
    if (n === null) return { fail: "nonIntegral" }
    if (Number.isNaN(n)) return { ok: "NaN" }
    if (!Number.isFinite(n)) return { ok: n > 0 ? "+Inf" : "-Inf" }
    if (!Number.isSafeInteger(n)) return { fail: "unsafeNumber" }
    return { ok: n % 4 === 0 ? whole(n / 4) : { frac: String(n / 4) } }
  },
  // Planted: a fraction that is off by its last place, which a comparison of the kinds does not see.
  offQuarter: ([v]) => {
    const right = models.quarter([v])
    return typeof right.ok === "object" && "frac" in right.ok ? { ok: { frac: String(Number(right.ok.frac) * (1 + 2 ** -52)) } } : right
  },
  echo: ([s]) => ({ ok: s }),
  wrongType: () => ({ ok: zero }),
  throwsRecord: ([v]) => {
    const n = num(v)
    if (n === null) return { fail: "nonIntegral" }
    return n > 0 ? { throw: { rec: [["code", v]] } } : { ok: zero }
  },
  counter: () => ({ ok: { int: "1" } }),
  // T-P6-49: the record an admitted class's constructor builds.
  initRecord: ([v]) => ({ ok: initRec(v) }),
  "Init.constructor": ([v]) => ({ ok: initRec(v) }),
  "Init.of": ([v]) => ({ ok: initRec(v) }),
  "Init.thrice": () => ({ ok: zero }),
  "Init.twice on a new object": ([v]) => {
    const n = num(v)
    if (n === null || (Number.isFinite(n) && !Number.isSafeInteger(n * 2))) return { fail: "nonIntegral" }
    if (!Number.isFinite(n)) return { ok: v }
    return { ok: whole(n * 2) }
  },
  initPair: ([v]) => ({ ok: { arr: [initRec(v), initRec(v)] } }),
  initExtra: ([v]) => ({ ok: initRec(v) }),
  nanString: () => ({ ok: { utf16: [78, 97, 78] } }),
  throwNanString: () => ({ throw: { utf16: [78, 97, 78] } }),
  throwNan: () => ({ throw: "NaN" }),
  // Monomorphized instances (T-P4-17): the oracle knows them by their instance ids; Node has only their generics.
  echoAt__str: ([s]) => ({ ok: s }),
  pickFirst__num: ([a]) => ({ ok: a }),
  // A plain default-exported function (T-P4-18): the oracle knows it by its own id; Node has only \`default\`.
  quadruple: ([v]) => {
    const n = num(v)
    if (n === null || !Number.isSafeInteger(n) || !Number.isSafeInteger(n * 4)) return { fail: "nonIntegral" }
    return { ok: whole(n * 4) }
  },
}
// Backward-mode models (T-RUN-06): the answer carries the post-state of each mutated parameter. A non-integer input
// is outside the model (the fake only knows integers).
const intOf = (r) => { const n = num(r.rec[0][1]); return n !== null && Number.isSafeInteger(n) ? n : null }
const recA = (n) => ({ rec: [["a", whole(n)]] })
const withInt = (arg, f) => { const n = intOf(arg); return n === null ? { fail: "nonIntegral" } : f(n) }
Object.assign(models, {
  bump: ([c]) => withInt(c, (n) => ({ okPost: [whole(n + 1), [recA(n + 1)]] })),
  bumpWrongPost: ([c]) => withInt(c, (n) => ({ okPost: [whole(n + 1), [recA(n)]] })),
  bumpNoPost: ([c]) => withInt(c, (n) => ({ ok: { int: String(n + 1) } })),
  bumpThenThrow: ([c]) => withInt(c, (n) => ({ throwPost: ["x", [recA(n + 1)]] })),
  bumpThenThrowWrongPost: ([c]) => withInt(c, (n) => ({ throwPost: ["x", [recA(n)]] })),
  bumpAt: ([v, c]) => { const k = num(v); return k === null || !Number.isSafeInteger(k) ? { fail: "nonIntegral" } : withInt(c, (n) => ({ okPost: [v, [recA(n + k)]] })) },
  bumpBoth: ([a, b]) => withInt(a, (x) => withInt(b, (y) => ({ okPost: [zero, [recA(x + 1), recA(y + 10)]] }))),
  bumpBothWrongSecond: ([a, b]) => withInt(a, (x) => withInt(b, (y) => ({ okPost: [zero, [recA(x + 1), recA(y)]] }))),
  bumpUndeclaredSecond: ([a, b]) => withInt(a, (x) => withInt(b, (y) => ({ okPost: [zero, [recA(x + 1)]] }))),
  pureButPosted: ([v]) => ({ okPost: [v, [v]] }),
})
let buf = ""
process.stdin.setEncoding("utf8")
process.stdin.on("data", (chunk) => {
  buf += chunk
  let nl
  while ((nl = buf.indexOf("\\n")) >= 0) {
    const req = JSON.parse(buf.slice(0, nl)); buf = buf.slice(nl + 1)
    const name = req.fn.slice(req.fn.indexOf("#") + 1)
    const model = models[name]
    process.stdout.write(JSON.stringify(model === undefined ? { error: "unknown function " + req.fn } : model(req.args)) + "\\n")
  }
})
`

describe("Node-side observations against a fake oracle (T-P4-05)", () => {
  const P = "t:fx#P" as TypeId
  const THROWN = "t:fx#Thrown" as TypeId
  const decls: TsirTypeDecl[] = [
    { k: "record", id: P, name: "P", exact: true, fields: [{ name: "a", type: { k: "num" }, optional: false }] } as unknown as TsirTypeDecl,
    { k: "record", id: THROWN, name: "Thrown", exact: true, fields: [{ name: "code", type: { k: "num" }, optional: false }] } as unknown as TsirTypeDecl,
  ]
  const INIT = "t:fx#Init" as TypeId
  decls.push({ k: "record", id: INIT, name: "Init", exact: true, fields: [{ name: "a", type: { k: "num" }, optional: false }, { name: "b", type: { k: "num" }, optional: false }, { name: "c", type: { k: "str" }, optional: false }] } as unknown as TsirTypeDecl)
  const codec = valueCodec(typeTable(decls))
  const NUM: TsirType = { k: "num" }
  let fixtureDir: string
  let modulePath: string
  let oracle: DrtOptions["oracle"]
  const fn = (name: string, params: TsirType[], result: TsirType, extra: Partial<DrtFunction> = {}): DrtFunction => ({
    key: `v:fx.ts#${name}`, module: "fx.ts", name, kind: "function", exported: true, params, result, throws: null, refused: null,
    modulePath, mutatesParams: [], mutatesCaptures: false, async: false, ...extra,
  })

  beforeAll(() => {
    fixtureDir = mkdtempSync(join(tmpdir(), "tsl-drt-fixture-"))
    modulePath = join(fixtureDir, "fx.ts")
    writeFileSync(modulePath, FIXTURE)
    writeFileSync(join(fixtureDir, "fx-default.ts"), DEFAULT_FIXTURE)
    writeFileSync(join(fixtureDir, "fake-oracle.mjs"), FAKE_ORACLE)
    oracle = { command: ENV.execPath, args: [join(fixtureDir, "fake-oracle.mjs")], cwd: fixtureDir }
  })
  afterAll(() => rmSync(fixtureDir, { recursive: true, force: true }))

  const run = (functions: DrtFunction[], cases = 40, timeoutMs = 2000, drt = runDrt) =>
    drt({ functions, codec, oracle, modules: MODULES, seed: SEED, casesPerFunction: cases, timeoutMs, profile: "test", maxShrinks: 40 })

  it("an answer of -0 where the model has 0 is a divergence (T-P6-683)", async () => {
    const report = await run([fn("lostSign", [NUM], NUM)], 5)
    expect(report.divergences.map((d) => [d.key, d.status])).toEqual([["v:fx.ts#lostSign", "confirmed"]])
    expect(report.verdict).toBe("fail")
  })

  it("equal values agree: -0, fraction magnitudes, lone surrogates, thrown records", async () => {
    const report = await run([
      fn("negZero", [NUM], NUM), fn("quarter", [NUM], NUM), fn("echo", [{ k: "str" }], { k: "str" }),
      fn("throwsRecord", [NUM], NUM, { throws: { k: "ref", decl: THROWN } }),
    ], 200)
    expect(report.divergences).toEqual([])
    expect(report.verdict).toBe("pass")
    const byKey = new Map(report.functions.map((f) => [f.key, f]))
    expect(byKey.get("v:fx.ts#throwsRecord")!.throw).toBeGreaterThan(0)
    expect(byKey.get("v:fx.ts#quarter")!.ok).toBeGreaterThanOrEqual(40)
    expect(byKey.get("v:fx.ts#echo")!.ok).toBe(200)
  }, 120000)

  it("a type whose values are too large is bounded, and the report says so; the other functions run (T-P6-448)", async () => {
    const chain = (levels: number, next: (t: TsirType) => TsirType): TsirType => Array.from({ length: levels }).reduce<TsirType>((t) => next(t), NUM)
    const pairs = chain(30, (t) => ({ k: "tuple", elems: [t, t], readonly: true }))
    // Its smallest value is a pair of nothing; one that is drawn as deep as others has far more than the limit.
    const lists = chain(40, (t) => ({ k: "tuple", elems: [{ k: "array", elem: t, readonly: true }, { k: "option", some: t, none: "undef" }], readonly: true }))
    const report = await run([fn("negZero", [NUM], NUM), fn("quarter", [pairs], NUM), fn("initRecord", [lists], NUM)], 5)
    expect(report.functions.map((f) => [f.key, f.shallower])).toEqual([["v:fx.ts#initRecord", [{ param: 0, depth: -1 }]], ["v:fx.ts#negZero", undefined]])
    expect(report.notRun.map((n) => [n.key, n.reason])).toEqual([["v:fx.ts#quarter", expect.stringContaining("not compared with Node beyond 100000 parts of a value")]])
    const said = "v:fx.ts#initRecord: parameter 1 is not compared with Node beyond 100000 parts or 200 levels of a value: only the smallest values of its type were drawn"
    expect(report.warnings).toContain(said)
    // Derived from the function's own record, so a merged report says it once.
    expect(mergeReports([report]).warnings.filter((w) => w === said)).toHaveLength(1)
  }, 120000)

  it("the second try of a case has no verdict when a line came with its answer that answers nothing: the right value first, then the wrong one of the model (T-P6-527)", async () => {
    const file = join(fixtureDir, "stray-at-the-second-try.mjs")
    writeFileSync(file, `import { existsSync, writeFileSync } from "node:fs"
import { createInterface } from "node:readline"
createInterface({ input: process.stdin }).on("line", (line) => {
  const { fn, args } = JSON.parse(line)
  if (!fn.endsWith("#echo")) return console.log(JSON.stringify({ error: "unknown function " + fn }))
  const seen = ${JSON.stringify(join(fixtureDir, "seen"))}
  if (!existsSync(seen)) { writeFileSync(seen, ""); process.exit(3) }
  process.stdout.write(JSON.stringify({ ok: args[0] }) + "\\n" + JSON.stringify({ ok: { int: "0" } }) + "\\n")
})
`)
    const report = await runDrt({ functions: [fn("echo", [{ k: "str" }], { k: "str" })], codec, oracle: { command: ENV.execPath, args: [file], cwd: fixtureDir }, modules: MODULES, seed: SEED, casesPerFunction: 1, timeoutMs: 2000, profile: "test", maxShrinks: 40 })
    expect(report.harness.map((h) => h.detail)).toEqual([expect.stringContaining("1 answer line(s) with no request pending")])
    expect([report.verdict, report.functions[0]!.ok]).toEqual(["fail", 0])
  }, 120000)

  it("T-P6-49: a returned instance of an admitted record class agrees with the model's record; an extra own property still diverges; a class member runs through its class (T-P6-610)", async () => {
    const init: TsirType = { k: "ref", decl: INIT } as unknown as TsirType
    const report = await run([
      fn("initRecord", [NUM], init),
      fn("initPair", [NUM], { k: "array", elem: init, readonly: true } as TsirType),
      fn("initExtra", [NUM], init),
      // T-P6-610: the members run by themselves, `twice` on an object that the constructor has made of the case's argument.
      fn("Init.constructor", [NUM], init), { ...fn("Init.twice", [NUM], NUM), oracleKey: "v:fx.ts#Init.twice on a new object", made: { args: 1 } }, fn("Init.of", [NUM], init),
      // Without an object the accessor cannot be called, which is a failure of the run, not an answer.
      fn("Init.thrice", [NUM], NUM), { ...fn("Hidden.of", [NUM], NUM), exported: false },
    ])
    const byName = new Map(report.functions.map((f) => [f.key.slice(f.key.indexOf("#") + 1), f]))
    expect([...byName.keys()].sort()).toEqual(["Init.constructor", "Init.of", "Init.thrice", "Init.twice", "initExtra", "initPair", "initRecord"])
    for (const name of ["Init.constructor", "Init.of", "Init.twice"]) expect([name, byName.get(name)!.ok > 10, byName.get(name)!.divergences, byName.get(name)!.harness]).toEqual([name, true, 0, 0])
    expect(byName.get("Init.thrice")!.harness).toBeGreaterThan(0)
    expect([report.harness[0]!.detail, report.harness.every((h) => h.key === "v:fx.ts#Init.thrice")]).toEqual([`node runner: export "Init.thrice" is not a function`, true])
    expect([byName.get("initRecord")!.ok, byName.get("initRecord")!.divergences, byName.get("initRecord")!.harness]).toEqual([40, 0, 0])
    expect([byName.get("initPair")!.ok, byName.get("initPair")!.divergences, byName.get("initPair")!.harness]).toEqual([40, 0, 0])
    expect(report.divergences.map((d) => [d.key, d.kind, d.status])).toEqual([["v:fx.ts#initExtra", "shape", "confirmed"]])
    expect(report.divergences[0]!.detail).toContain("$.d: undeclared field")
    expect(report.divergences[0]!.detail).not.toContain("an instance of")
    expect(report.notRun).toEqual([
      { exported: false, key: "v:fx.ts#Hidden.of", reason: "not exported: Node cannot call it; it is compared only where a compared function calls it" },
    ])
    expect(report.blindSpots.filter((b) => b.startsWith("class members: "))).toHaveLength(1)
    expect(report.blindSpots.filter((b) => b.startsWith("an instance of a class admitted as a record is compared by its own enumerable data properties"))).toHaveLength(1)
  }, 120000)

  it("each Node-side difference is a divergence of its own kind, confirmed and shrunk", async () => {
    const report = await run([
      fn("extraField", [NUM], { k: "ref", decl: P }),
      fn("classInstance", [NUM], { k: "ref", decl: P }),
      fn("mutateArg", [{ k: "array", elem: NUM, readonly: false }], NUM),
      fn("typeError", [NUM], NUM),
      fn("wrongType", [NUM], NUM),
    ])
    expect(report.verdict).toBe("fail")
    const kinds = Object.fromEntries(report.divergences.map((d) => [d.key.slice(d.key.indexOf("#") + 1), [d.kind, d.status]]))
    // T-P6-69: `extraField` (`{ a: 1, b: n } as P`) is a plain object at the declared plain record `P`: compared by its
    // declared fields, its extra own key `b` is no divergence (EL-COMP-009 §8.3). An admitted record class's instance with
    // an extra own key still is (T-P6-49, `initExtra` above).
    expect(report.functions.find((f) => f.key === "v:fx.ts#extraField")).toMatchObject({ ok: 40, divergences: 0, harness: 0 })
    expect(kinds).toEqual({
      classInstance: ["shape", "confirmed"],
      mutateArg: ["shape", "confirmed"],
      typeError: ["error/ok", "confirmed"],
      wrongType: ["unencodable/ok", "confirmed"],
    })
    const detail = (name: string) => report.divergences.find((d) => d.key === `v:fx.ts#${name}`)!
    expect(detail("classInstance").detail).toContain("an instance of Box")
    expect(detail("mutateArg").detail).toContain("$arg0: argument mutated")
    expect(detail("typeError").detail).toContain('TypeError: "too big"')
    // Shrinking preserved the failure: the minimal input still throws (n > 5).
    const minimal = detail("typeError").minimal!
    const n = Number((minimal.input[0] as { int?: string; frac?: string }).int ?? (minimal.input[0] as { frac: string }).frac)
    expect(n).toBeGreaterThan(5)
    expect(minimal.node).toContain("TypeError")
    // The replay command reproduces the run: same seed AND same case count.
    expect(detail("typeError").replay).toContain("--seed ")
    expect(detail("typeError").replay).toContain("--cases 40")
  }, 300000)

  it("a model that answers the next fraction is a divergence, and one that answers Node's is none (T-P6-680)", async () => {
    const report = await run([fn("quarter", [NUM], NUM), fn("offQuarter", [NUM], NUM)])
    expect(report.divergences.map((d) => [d.key, d.kind, d.status])).toEqual([["v:fx.ts#offQuarter", "ok/ok", "confirmed"]])
    expect(report.functions.map((f) => f.outside["crash"])).toEqual([undefined, undefined])
  }, 120000)

  describe("backward-mode declarations run and are compared on result and post-state (T-RUN-06)", () => {
    const rec: TsirType = { k: "ref", decl: P }
    const bw = (name: string, params: TsirType[], mutatesParams: number[], extra: Partial<DrtFunction> = {}) => fn(name, params, NUM, { mutatesParams, ...extra })
    const kindsOf = (report: Awaited<ReturnType<typeof run>>) => Object.fromEntries(report.divergences.map((d) => [d.key.slice(d.key.indexOf("#") + 1), [d.kind, d.status]]))

    it("a declared-mutated function is RUN (not a harness failure): the right post-state on the return and on the throw path agrees", async () => {
      const report = await run([bw("bump", [rec], [0]), bw("bumpThenThrow", [rec], [0], { throws: "opaque" }), bw("bumpAt", [NUM, rec], [1]), bw("bumpBoth", [rec, rec], [0, 1])], 60)
      expect(report.divergences).toEqual([])
      expect(report.harness).toEqual([])
      expect(report.notRun).toEqual([])
      expect(report.verdict).toBe("pass")
      const byKey = new Map(report.functions.map((f) => [f.key.slice(f.key.indexOf("#") + 1), f]))
      expect(byKey.get("bump")!.ok).toBeGreaterThan(5)
      expect(byKey.get("bumpThenThrow")!.throw).toBeGreaterThan(5)
      expect(byKey.get("bumpAt")!.ok).toBeGreaterThan(5)
      expect(byKey.get("bumpBoth")!.ok).toBeGreaterThan(5)
      expect(report.totals.cases).toBe(240)
    }, 300000)

    it("a wrong post-state is a confirmed post/ok or post/throw divergence naming the argument, shrunk", async () => {
      const report = await run([bw("bumpWrongPost", [rec], [0]), bw("bumpThenThrowWrongPost", [rec], [0], { throws: "opaque" }), bw("bumpBothWrongSecond", [rec, rec], [0, 1])], 40)
      expect(report.verdict).toBe("fail")
      expect(kindsOf(report)).toEqual({
        bumpWrongPost: ["post/ok", "confirmed"],
        bumpThenThrowWrongPost: ["post/throw", "confirmed"],
        bumpBothWrongSecond: ["post/ok", "confirmed"],
      })
      const detail = (name: string) => report.divergences.find((d) => d.key === `v:fx.ts#${name}`)!
      expect(detail("bumpWrongPost").detail).toMatch(/^post-state \$arg0\.a: number/)
      expect(detail("bumpThenThrowWrongPost").detail).toMatch(/^post-state \$arg0\.a: number/)
      expect(detail("bumpBothWrongSecond").detail).toMatch(/^post-state \$arg1\.a: number/)
      // The minimal input still shows both sides' post-state.
      const minimal = detail("bumpWrongPost").minimal!
      expect(minimal.node).toContain("post [")
      expect(minimal.lean).toContain('"okPost"')
      expect(detail("bumpThenThrowWrongPost").minimal!.lean).toContain('"throwPost"')
    }, 300000)

    it("an oracle that answers no post-state for a declared-mutated parameter is a harness failure, never agreement", async () => {
      const report = await run([bw("bumpNoPost", [rec], [0])], 20)
      expect(report.verdict).toBe("fail")
      expect(report.divergences).toEqual([])
      expect(report.totals.agree).toBe(0)
      expect(report.totals.harness).toBeGreaterThan(0)
      expect(report.harness[0]!.detail).toContain("answered no post-state for a declaration with declared-mutated parameters ($arg0)")
    }, 120000)

    it("an oracle that answers a post-state for a declaration with no declared-mutated parameter is a harness failure", async () => {
      const report = await run([fn("pureButPosted", [NUM], NUM)], 20)
      expect(report.verdict).toBe("fail")
      expect(report.totals.agree).toBe(0)
      expect(report.harness[0]!.detail).toContain("no declared-mutated parameter")
    }, 120000)

    it("a mutation of an argument the effect summary does not declare mutated is still a shape divergence", async () => {
      // `b` is written by the call but only `a` is declared: the post-state of `a` agrees, `b`'s update has no counterpart.
      const report = await run([bw("bumpUndeclaredSecond", [rec, rec], [0])], 30)
      expect(report.verdict).toBe("fail")
      expect(kindsOf(report)).toEqual({ bumpUndeclaredSecond: ["shape", "confirmed"] })
      expect(report.divergences[0]!.detail).toContain("$arg1: argument mutated by the call")
      expect(report.divergences[0]!.detail).not.toContain("$arg0")
    }, 300000)
  })

  it("a declaration whose parameter has no form is not run with the codec's refusal text (`no oracle: ...`); a raw position and a type with no finite value keep `no generator: ...` (T-VAL-06); the report states the aliasing and function-typed blind spots (CCR-EL-284)", async () => {
    const LOOP = "t:fx#Loop" as TypeId
    const loopCodec = valueCodec(typeTable([...decls, { k: "record", id: LOOP, name: "Loop", exact: true, fields: [{ name: "next", type: { k: "ref", decl: LOOP }, optional: false }] } as unknown as TsirTypeDecl]))
    const report = await runDrt({
      functions: [
        fn("echo", [{ k: "bigint" }], NUM), fn("quarter", [{ k: "fn", params: [], result: NUM, throws: null }], NUM),
        fn("negZero", [{ k: "option", some: { k: "bigint" }, none: "null" }], NUM), fn("typeError", [{ k: "opaque", origin: "unknown" as never }], NUM),
        fn("counter", [{ k: "ref", decl: LOOP }], NUM), { ...fn("pure", [NUM], NUM), refused: "the oracle has no entry" },
      ],
      codec: loopCodec, oracle, modules: MODULES, seed: SEED, casesPerFunction: 5, timeoutMs: 2000, profile: "test",
    })
    const reason = (name: string): string | undefined => report.notRun.find((n) => n.key === `v:fx.ts#${name}`)?.reason
    expect(reason("echo")).toBe(`no oracle: ${FORM_REFUSALS.bigint}`)
    expect(reason("quarter")).toBe(`no oracle: ${FORM_REFUSALS.fn}`)
    expect(reason("negZero")).toBe(`no oracle: ${FORM_REFUSALS.bigint}`)
    expect(reason("typeError")).toBe("no generator: no generator for a raw position")
    expect(reason("counter")).toMatch(/^no generator: tsl-value: type Loop has no finite value/)
    expect(reason("pure")).toBe("no oracle: the oracle has no entry")
    // Each is exported, so the run owed it a comparison (T-P6-411).
    expect(report.notRun.map((n) => n.exported)).toEqual(Array(6).fill(true))
    expect([report.verdict, report.totals.exported, report.totals.compared, report.totals.cases]).toEqual(["nothing-compared", 6, 0, 0])
    // ADR-EL-014 as amended by CCR-EL-284: the report states both generator properties it does not have.
    expect(report.blindSpots.filter((b) => b.startsWith("functions that a caller hands in: a parameter that is a function gets one that gives one of three answers, by all its arguments, never throws"))).toHaveLength(1)
    expect(report.blindSpots.filter((b) => b.startsWith("argument aliasing: a request is a tree; in every second case Node is called with equal objects of the arguments made one object"))).toHaveLength(1)
  }, 120000)

  /** `n` records, each held by the one before: a value of the first has n + 1 levels. */
  const chainOf = (n: number): TsirTypeDecl[] => Array.from({ length: n }, (_, i) => ({ k: "record", id: `t:fx#C${i}`, name: `C${i}`, exact: true, fields: [{ name: "n", type: i === n - 1 ? NUM : { k: "ref", decl: `t:fx#C${i + 1}` }, optional: false }] })) as unknown as TsirTypeDecl[]
  const C0: TsirType = { k: "ref", decl: "t:fx#C0" as TypeId }

  it.each([[200, 201], [10_000, 10_001]])("a chain of %i records takes only its own function out of the run, with the limit and its depth; an optional one and a list of them are drawn without it, and the report says so (T-P6-496)", async (records, levels) => {
    const chained = valueCodec(typeTable([...decls, ...chainOf(records)]))
    // One refused beforehand on each side of it: the report lists the three by their keys, not by when they were met.
    const opts: DrtOptions = {
      functions: [fn("wrongType", [NUM], NUM, { refused: "no form" }), fn("echo", [C0], NUM), fn("quarter", [NUM], NUM), fn("mutateArg", [{ k: "array", elem: C0, readonly: true }], NUM), fn("negZero", [{ k: "option", some: C0, none: "undef" }], NUM), fn("bump", [NUM], NUM, { refused: "no form" })],
      codec: chained, oracle, modules: MODULES, seed: 1, casesPerFunction: 20, timeoutMs: 2000, profile: "test",
    }
    const report = await runDrt(opts)
    expect(report.notRun).toEqual([
      { key: "v:fx.ts#bump", exported: true, reason: "no oracle: no form" },
      { key: "v:fx.ts#echo", exported: true, reason: `no generator: not compared with Node beyond 200 levels of a value, and the value drawn as the smallest of the type C0 has ${levels}` },
      { key: "v:fx.ts#wrongType", exported: true, reason: "no oracle: no form" },
    ])
    expect(report.functions.map((f) => [f.key, f.cases, f.shallower])).toEqual([["v:fx.ts#mutateArg", 20, [{ param: 0, depth: -1 }]], ["v:fx.ts#negZero", 20, [{ param: 0, depth: -1 }]], ["v:fx.ts#quarter", 20, undefined]])
    for (const name of ["mutateArg", "negZero"]) expect(report.warnings).toContain(`v:fx.ts#${name}: parameter 1 is not compared with Node beyond 100000 parts or 200 levels of a value: only the smallest values of its type were drawn`)
    expect(report.blindSpots.filter((b) => b.startsWith("deep values: a generated value has at most 200 levels"))).toHaveLength(1)
    // The shards of `--jobs` make the same report.
    const shards = await Promise.all([0, 1].map((index) => runDrt({ ...opts, shard: { index, count: 2 } })))
    expect(mergeReports(shards)).toEqual(report)
  }, 120000)

  it("the free stack of the engine decides nothing: with a chain at the limit, drawn, encoded and shrunk, one report at three sizes of the stack, and in a process that drew other values before (T-P6-496)", async () => {
    const script = join(fixtureDir, "one-report.mjs")
    const functions = [fn("negZero", [C0], { k: "bool" }), fn("echo", [{ k: "ref", decl: "t:fx#C1" as TypeId }, { k: "option", some: C0, none: "undef" }], { k: "bool" }), fn("quarter", [NUM], NUM)]
    const options = { functions, oracle, modules: MODULES, seed: 7, casesPerFunction: 12, timeoutMs: 20_000, profile: "test", maxShrinks: 40 }
    writeFileSync(script, `import { runDrt } from ${JSON.stringify(join(import.meta.dirname, "../src/run.ts"))}
import { typeTable, valueCodec } from ${JSON.stringify(join(import.meta.dirname, "../../tsir/src/index.ts"))}
const options = { ...${JSON.stringify(options)}, codec: valueCodec(typeTable(${JSON.stringify([...decls, ...chainOf(199)])})) }
// Code that has run often is compiled, and then needs less of the stack.
if (process.argv[2] === "used") for (let seed = 8; seed < 12; seed++) await runDrt({ ...options, seed, casesPerFunction: 100 })
const report = await runDrt(options)
process.stdout.write(JSON.stringify(report), () => process.exit(0))
`)
    // 984 kB is what Node gives itself.
    const [half, usual, twice, used] = [[492], [984], [1968], [984, "used"]].map(([kilobytes, ...before]) => outputOf(ENV.execPath, ["--no-warnings", `--stack-size=${kilobytes}`, script, ...before.map(String)], { limitMs: 100_000 }))
    expect(half).toBe(usual)
    expect(twice).toBe(usual)
    expect(used).toBe(usual)
    const report = JSON.parse(usual!) as DrtReport
    expect(report.notRun).toEqual([])
    expect(report.divergences.map((d) => [d.key, d.status, d.minimal !== null && d.minimal.shrinks > 0, d.shrinkEnded])).toEqual([["v:fx.ts#echo", "confirmed", true, undefined], ["v:fx.ts#negZero", "confirmed", true, undefined]])
  }, 400000)

  it("a divergence whose shrinking finds no stack left stands without a smaller one and says so, and the run goes on (T-P6-484, T-P6-496)", async () => {
    // No value is so deep any more, so the failure is given, and not provoked.
    // Only this row has the other fast-check, in modules of its own: a file that ran before in the same worker may have loaded the real one.
    let failure: Error | null = null
    let undrawn: Error | null = null
    let shrinking = false
    vi.resetModules()
    vi.doMock("fast-check", async (original) => {
      const real = await original<typeof import("fast-check")>()
      const check = async (...args: Parameters<typeof real.check>): Promise<unknown> => {
        const now = failure
        failure = null
        if (now !== null) throw now
        shrinking = true
        return real.check(...args)
      }
      const sample = (...args: Parameters<typeof real.sample>): unknown => {
        const now = undrawn
        undrawn = null
        if (now !== null) throw now
        return real.sample(...args)
      }
      return { ...real, check, sample }
    })
    try {
      const { runDrt: drt } = await import("../src/run.ts")
      const functions = [fn("negZero", [NUM], { k: "bool" }), fn("quarter", [NUM], NUM)]
      failure = new RangeError("Maximum call stack size exceeded")
      const report = await run(functions, 5, 2000, drt)
      expect(failure).toBeNull()
      expect(report.divergences.map((d) => [d.key, d.status, d.minimal, d.shrinkEnded])).toEqual([["v:fx.ts#negZero", "confirmed", null, expect.stringContaining("so another run may find a smaller one")]])
      expect(report.functions.map((f) => [f.key, f.cases])).toEqual([["v:fx.ts#negZero", 5], ["v:fx.ts#quarter", 5]])
      // The same while the values of a function are drawn: only that function is left out, and the reason says what another run may do.
      undrawn = new RangeError("Maximum call stack size exceeded")
      const without = await run(functions, 5, 2000, drt)
      expect(undrawn).toBeNull()
      expect(without.notRun).toEqual([{ key: expect.any(String), exported: true, reason: "no generator: no value could be drawn: the engine had no stack left for one of at most 200 levels, so another run may differ (Maximum call stack size exceeded)" }])
      expect(without.functions).toHaveLength(1)
      // The same while a smaller input is encoded: once, at the first step of the shrinking.
      shrinking = false
      let once = true
      const full = Object.assign(Object.create(codec) as typeof codec, {
        encodeAt: (...args: Parameters<typeof codec.encodeAt>): ReturnType<typeof codec.encodeAt> => {
          if (!shrinking || !once) return codec.encodeAt(...args)
          once = false
          return { ok: false, path: "$", reason: "Maximum call stack size exceeded" }
        },
      })
      const ended = await drt({ functions: functions.slice(0, 1), codec: full, oracle, modules: MODULES, seed: SEED, casesPerFunction: 5, timeoutMs: 2000, profile: "test", maxShrinks: 40 })
      expect([once, ended.divergences.map((d) => [d.key, d.status, d.shrinkEnded])]).toEqual([false, [["v:fx.ts#negZero", "confirmed", expect.stringContaining("so another run may find a smaller one")]]])
      // Any other failure ends the run, as before.
      failure = new RangeError("Invalid array length")
      await expect(run(functions, 5, 2000, drt)).rejects.toThrow("Invalid array length")
    } finally {
      vi.doUnmock("fast-check")
      vi.resetModules()
    }
  }, 120000)

  it("a deep sample is a case (T-P6-598), and one for which the codec has no stack is no case and no defect of the generator (T-P6-484)", () => {
    const LINK = "t:fx#Link" as TypeId
    const link = { k: "record", id: LINK, name: "Link", exact: true, fields: [{ name: "n", type: { k: "option", some: { k: "ref", decl: LINK }, none: "undef" }, optional: false }] } as unknown as TsirTypeDecl
    const linked = valueCodec(typeTable([...decls, link]))
    const echo = fn("echo", [{ k: "ref", decl: LINK }], NUM)
    let value: unknown = { n: undefined }
    for (let i = 0; i < 20_000; i += 1) value = { n: value }
    expect(caseOf(echo, [value], 0, linked).illTypedReason).toBeNull()
    // The codec needs no stack for it, so its failure is given, and not provoked.
    const short: typeof linked = { ...linked, encodeAt: () => ({ ok: false, path: "$", reason: "Maximum call stack size exceeded" }) }
    expect(() => caseOf(echo, [value], 0, short)).toThrow(new RangeError("Maximum call stack size exceeded"))
    expect(caseOf(echo, [{ n: "x" }], 0, linked).illTypedReason).toContain("does not encode at its type")
  })

  it("the report is tsl-drt-report/2: it records the modules it read, sorted by path, and names no claim level (T-CLAIM-04)", async () => {
    const report = await run([fn("quarter", [NUM], NUM)], 5)
    expect(report.format).toBe("tsl-drt-report/2")
    expect(report.modules).toEqual([{ path: "apps/alpha.ts", tsirHash: "a".repeat(64) }, { path: "apps/zeta.ts", tsirHash: "b".repeat(64) }])
    expect(Object.keys(report).slice(0, 3)).toEqual(["format", "modules", "profile"])
    expect(MODULES.map((m) => m.path)).toEqual(["apps/zeta.ts", "apps/alpha.ts"])
  }, 120000)

  it("mergeReports refuses shards whose module lists differ, and keeps the list when they agree (T-CLAIM-04)", async () => {
    const fns = [fn("quarter", [NUM], NUM), fn("negZero", [NUM], NUM)]
    const shard = (index: number, modules: DrtOptions["modules"]) => runDrt({ functions: fns, codec, oracle, modules, seed: SEED, casesPerFunction: 3, timeoutMs: 2000, profile: "test", shard: { index, count: 2 } })
    const [a, b] = await Promise.all([shard(0, MODULES), shard(1, MODULES)])
    expect(mergeReports([a!, b!]).modules).toEqual(a!.modules)
    const other = await shard(1, [{ path: "apps/alpha.ts", tsirHash: "c".repeat(64) }, MODULES[0]!])
    expect(() => mergeReports([a!, other])).toThrow("drt: shard reports of different runs")
    const fewer = await shard(1, [MODULES[0]!])
    expect(() => mergeReports([a!, fewer])).toThrow("drt: shard reports of different runs")
  }, 120000)

  it("a call that does not terminate while the model answers is a divergence (timeout/ok), not a pass", async () => {
    const report = await run([fn("spin", [NUM], NUM)], 8, 300)
    expect(report.verdict).toBe("fail")
    expect(report.divergences[0]).toMatchObject({ kind: "timeout/ok", status: "confirmed" })
  }, 300000)

  it("the canonical wire (T-VAL-01): a sentinel-spelled string and the number agree with their own spelling, at typed and opaque positions alike", async () => {
    const typed = await run([fn("nanString", [NUM], { k: "str" })], 10)
    expect(typed.verdict).toBe("pass")
    expect(typed.functions[0]!.ok).toBe(10)
    // throwNanString throws the string "NaN" and the fake model answers {utf16}; throwNan throws the number and the model answers the bare "NaN".
    for (const name of ["throwNanString", "throwNan"]) {
      const report = await run([fn(name, [NUM], NUM, { throws: "opaque" })], 5)
      expect(report.verdict, name).toBe("pass")
      expect(report.totals.agree, name).toBe(5)
    }
  }, 120000)

  it("module state: a module whose function mutates captured state runs each call in a fresh worker", async () => {
    const shared = await run([fn("counter", [NUM], NUM)], 5)
    // The effect summary lied (no mutatesCaptures): the shared worker shows it.
    expect(shared.divergences[0]?.kind).toBe("ok/ok")
    const isolated = await run([fn("counter", [NUM], NUM, { mutatesCaptures: true })], 5)
    expect(isolated.verdict).toBe("pass")
  }, 120000)

  it("a monomorphized instance runs through its generic's Node export (`exportName`: the generic's name, or `default`) and agrees (T-P4-17)", async () => {
    const STR: TsirType = { k: "str" }
    const report = await run([
      fn("echoAt__str", [STR], STR, { exportName: "echoAt" }),
      fn("pickFirst__num", [NUM, NUM], NUM, { exportName: "default" }),
    ], 30)
    expect(report.harness).toEqual([])
    expect(report.divergences).toEqual([])
    expect(report.notRun).toEqual([])
    expect(report.verdict).toBe("pass")
    const byKey = new Map(report.functions.map((f) => [f.key, f]))
    expect(byKey.get("v:fx.ts#echoAt__str")!.ok).toBe(30)
    expect(byKey.get("v:fx.ts#pickFirst__num")!.ok).toBeGreaterThan(0)
    // The instance's own name is no export of the module: called by it, every case is a harness failure (the T-P0-74
    // measurement, `export "permissionKey__str_str" is not a function`).
    const byName = await run([fn("echoAt__str", [STR], STR)], 5)
    expect(byName.totals.harness).toBe(5)
    expect(byName.harness[0]!.detail).toContain('node runner: export "echoAt__str" is not a function')
  }, 120000)

  it("a plain `export default function f` runs through `default` (`exportNameOf` of its TSIR, tsir/0.12) and agrees (T-P4-18)", async () => {
    // The DRT function as the pipeline builds it: its export name is the TSIR function's (`corpusFunctions` copies the
    // oracle entry's `exportName`, which is `exportNameOf(fn)`).
    const tsir = { name: "quadruple", defaultExport: true } as const
    const quadruple = (exportName?: string) => fn("quadruple", [NUM], NUM, { key: "v:fx-default.ts#quadruple", module: "fx-default.ts", modulePath: join(fixtureDir, "fx-default.ts"), ...(exportName === undefined ? {} : { exportName }) })
    expect(exportNameOf(tsir)).toBe("default")
    const report = await run([quadruple(exportNameOf(tsir))], 30)
    expect(report.harness).toEqual([])
    expect(report.divergences).toEqual([])
    expect(report.notRun).toEqual([])
    expect(report.verdict).toBe("pass")
    expect(report.functions.find((f) => f.key === "v:fx-default.ts#quadruple")!.ok).toBeGreaterThan(0)
    // Called by its own name (the pre-T-P4-18 export name), every case is a harness failure: the module exports no `quadruple`.
    const byName = await run([quadruple(exportNameOf({ name: "quadruple" }))], 5)
    expect(byName.totals.harness).toBe(5)
    expect(byName.harness[0]!.detail).toContain('node runner: export "quadruple" is not a function')
  }, 120000)

  it("a module that does not load, and a missing export, are harness failures", async () => {
    const missing = await run([fn("nope", [NUM], NUM)], 3)
    expect(missing.verdict).toBe("fail")
    expect(missing.totals.harness).toBe(3)
    const broken = await run([{ ...fn("echo", [{ k: "str" }], { k: "str" }), modulePath: join(fixtureDir, "absent.ts") }], 3)
    expect(broken.totals.harness).toBe(3)
    expect(broken.harness[0]!.detail).toContain("cannot load module")
  }, 120000)

  it("makeCase flags an ill-typed sample (a harness defect), never compares it silently", () => {
    const c = makeCase(fn("echo", [{ k: "str" }], { k: "str" }), [42], 0, codec)
    expect(c.illTyped).toBe(true)
  })

  it("makeCase records why a sample is ill-typed, and which inputs the codec says the oracle declines", () => {
    const bad = makeCase(fn("echo", [{ k: "str" }], { k: "str" }), [42], 0, codec)
    expect(bad.illTypedReason).toMatch(/argument 0 does not encode at its type/)
    const setNum: TsirType = { k: "set", elem: NUM }
    const fractions = makeCase(fn("size", [setNum], NUM), [new Set([0.5, 0.25])], 0, codec)
    expect(fractions).toMatchObject({ illTyped: false, illTypedReason: null, outside: "outside: nonIntegral" })
    const fine = makeCase(fn("size", [setNum], NUM), [new Set([1, 2])], 0, codec)
    expect(fine).toMatchObject({ illTyped: false, outside: null })
  })

  it("classifyCase: the oracle declines exactly the inputs the codec calls outside (input:nonIntegral), else harness", () => {
    const setNum: TsirType = { k: "set", elem: NUM }
    const f = fn("size", [setNum], NUM)
    const declined: LeanAnswer = { k: "fail", reason: "input:nonIntegral" }
    const answered: LeanAnswer = { k: "ok", value: { k: "int", digits: "2" } }
    const node: NodeCapture = { k: "ok", value: { k: "int", digits: "2" }, post: [], violations: [] }
    const sig = { result: NUM, throws: null, mutated: [] } as const
    const outside = makeCase(f, [new Set([0.5, 0.25])], 0, codec)
    const inside = makeCase(f, [new Set([1, 2])], 0, codec)
    expect(classifyCase(outside, node, declined, sig, codec)).toEqual({ bucket: "outside", reason: "fail:input:nonIntegral" })
    expect(classifyCase(outside, node, answered, sig, codec)).toMatchObject({ bucket: "harness", detail: expect.stringContaining("outside: nonIntegral") })
    expect(classifyCase(inside, node, declined, sig, codec)).toMatchObject({ bucket: "harness", detail: expect.stringContaining("declined the input") })
    expect(classifyCase(inside, node, answered, sig, codec).bucket).toBe("agree")
    const ill = makeCase(f, ["x"], 0, codec)
    expect(classifyCase(ill, node, answered, sig, codec)).toMatchObject({ bucket: "harness", detail: expect.stringContaining("generator defect: argument 0") })
  })
})

describe("captureNode: a bigint the call left behind (T-RUN-01, deviation 5)", () => {
  const codec = valueCodec(typeTable([]))
  const num = { k: "num" } as const
  const arr = { k: "array", elem: num, readonly: false } as const
  const fn: DrtFunction = { key: "k", module: "m", name: "f", kind: "function", exported: true, params: [arr], result: num, throws: null, refused: null, modulePath: "/x.ts", mutatesParams: [], mutatesCaptures: false, async: false }
  const input = codec.encodeAt([2], arr)
  const c = { index: 0, args: input.ok ? [input.value] : [], request: "", illTyped: false, illTypedReason: null, outside: null }

  it("names every position of a bigint in an argument after the call, as the old worker did, then the mutation", () => {
    const capture = captureNode(fn, c, { k: "returned", value: 1, argsAfter: [[1n, 2, 3n]], erased: [] }, codec)
    expect(capture).toMatchObject({ k: "ok" })
    expect((capture as unknown as { violations: string[] }).violations).toEqual([
      "$arg0[0]: a bigint value",
      "$arg0[2]: a bigint value",
      "$arg0: argument mutated by the call (it no longer encodes ($[0]: expected a number, got a bigint)); the model has no post-state for it",
    ])
  })

  it("a bigint result is unencodable, as before", () => {
    expect(captureNode(fn, c, { k: "returned", value: 5n, argsAfter: [[2]], erased: [] }, codec)).toMatchObject({ k: "unencodable", what: "result" })
  })
  // Deviation 5b: the walk is over the structured clone the parent received, so the text differs from the old
  // worker's in exotic combinations (none on the corpus). Pinned so the accepted wording cannot drift.
  const P = "t:fx#P" as TypeId
  const record: TsirTypeDecl[] = [{ k: "record", id: P, name: "P", exact: true, fields: [{ name: "a", type: num, optional: false }] } as unknown as TsirTypeDecl]
  const rcodec = valueCodec(typeTable(record))
  const lines = (f: DrtFunction, args: unknown[], outcome: Parameters<typeof captureNode>[2], cc = codec): string[] => {
    const inputs = f.params.map((p, i) => cc.encodeAt(args[i], p))
    const cs = { ...c, args: inputs.map((e) => (e.ok ? e.value : (undefined as never))) }
    return (captureNode(f, cs, outcome, cc) as unknown as { violations: string[] }).violations
  }
  const withParams = (params: DrtFunction["params"], result: DrtFunction["result"] = num): DrtFunction => ({ ...fn, params, result })
  const mutated = (path: string): string => `${path}: argument mutated by the call (it no longer encodes`

  it("names a bigint in a Map key, a Map value and a Set member by their path text", () => {
    const m = withParams([{ k: "map", key: num, value: num }])
    const v = lines(m, [new Map([[1, 2]])], { k: "returned", value: 1, argsAfter: [new Map<unknown, unknown>([[1n, 2], [3, 4n]])], erased: [] })
    expect(v.slice(0, 2)).toEqual(["$arg0<key #0>: a bigint value", "$arg0<value #1>: a bigint value"])
    const s = withParams([{ k: "set", elem: num }])
    const w = lines(s, [new Set([1])], { k: "returned", value: 1, argsAfter: [new Set([1, 2n])], erased: [] })
    expect(w[0]).toBe("$arg0{#1}: a bigint value")
  })

  it("names a bigint left in an undeclared field of the result (the only way the result walk is observable), and of a thrown value", () => {
    const r = withParams([], { k: "ref", decl: P } as unknown as TsirType)
    const v = lines(r, [], { k: "returned", value: { a: 1, extra: 7n }, argsAfter: [], erased: [] }, rcodec)
    expect(v).toContain("$.extra: a bigint value")
    const t = { ...r, throws: { k: "ref", decl: P } } as unknown as DrtFunction
    const u = lines(t, [], { k: "threw", thrown: { k: "value", value: { a: 1, extra: 7n } }, argsAfter: [], erased: [] }, rcodec)
    expect(u).toContain("$<thrown>.extra: a bigint value")
  })

  it("lists at most nine bigint positions per list", () => {
    const f = withParams([arr])
    const many = Array.from({ length: 20 }, () => 1n)
    const v = lines(f, [[2]], { k: "returned", value: 1, argsAfter: [many], erased: [] })
    expect(v.filter((x) => x.endsWith(": a bigint value"))).toHaveLength(9)
    expect(v.filter((x) => x.startsWith("$arg0["))).toHaveLength(9)
    expect(v.at(-1)).toContain("argument mutated")
  })

  it("deviation 5b (A): the erased facts come before the bigint lines (the old text interleaved them in walk order)", () => {
    const f = withParams([arr])
    const v = lines(f, [[2]], {
      k: "returned", value: 1, argsAfter: [[1n, , 2n]], // eslint-disable-line no-sparse-arrays
      erased: [{ path: "$arg0[1]", what: "hole" }],
    })
    expect(v.slice(0, 3)).toEqual(["$arg0[1]: an array hole", "$arg0[0]: a bigint value", "$arg0[2]: a bigint value"])
  })

  it("deviation 5b (B): a bigint field of a class instance is named after the instance line (the clone lost the prototype)", () => {
    const f = withParams([], { k: "ref", decl: P } as unknown as TsirType)
    const v = lines(f, [], { k: "returned", value: { a: 1, b: 2n }, argsAfter: [], erased: [{ path: "$", what: "instance", detail: "K" }] }, rcodec)
    expect(v.slice(0, 2)).toEqual(["$: an instance of K (the model has plain values only)", "$.b: a bigint value"])
  })

  describe("the post-state of a declared-mutated parameter (T-RUN-06)", () => {
    const rec = { k: "ref", decl: P } as unknown as TsirType
    const two = (mutatesParams: number[]): DrtFunction => ({ ...fn, params: [rec, rec], mutatesParams })
    const args = (a: number, b: number): unknown[] => [{ a }, { a: b }]
    const caseOf = (f: DrtFunction, raw: unknown[]) => ({ ...c, args: f.params.map((p, i) => { const e = rcodec.encodeAt(raw[i], p); return e.ok ? e.value : (undefined as never) }) })
    const recV = (n: number) => ({ k: "rec", fields: [["a", { k: "int", digits: String(n) }]] })
    const capture = (f: DrtFunction, raw: unknown[], outcome: Parameters<typeof captureNode>[2]) => captureNode(f, caseOf(f, raw), outcome, rcodec) as unknown as { k: string; post: unknown[]; violations: string[]; what?: string; message?: string }

    it("is encoded at the parameter's type, in parameter order, on the return path and on the throw path, with no violation", () => {
      const f = two([0, 1])
      const returned = capture(f, args(1, 2), { k: "returned", value: 0, argsAfter: [{ a: 11 }, { a: 22 }], erased: [] })
      expect(returned).toMatchObject({ k: "ok", post: [recV(11), recV(22)], violations: [] })
      const threw = capture(f, args(1, 2), { k: "threw", thrown: { k: "value", value: 7 }, argsAfter: [{ a: 12 }, { a: 2 }], erased: [] })
      expect(threw).toMatchObject({ k: "throw", post: [recV(12), recV(2)], violations: [] })
      // An unchanged declared parameter is still part of the post-state (the oracle answers every declared one).
      expect(capture(f, args(1, 2), { k: "returned", value: 0, argsAfter: [{ a: 1 }, { a: 2 }], erased: [] }).post).toEqual([recV(1), recV(2)])
    })

    it("only the declared parameters: an undeclared one has no post entry, and its mutation stays a shape violation", () => {
      const f = two([1])
      const out = capture(f, args(1, 2), { k: "returned", value: 0, argsAfter: [{ a: 99 }, { a: 5 }], erased: [] })
      expect(out.post).toEqual([recV(5)])
      expect(out.violations).toHaveLength(1)
      expect(out.violations[0]).toContain("$arg0: argument mutated by the call")
      expect(capture(f, args(1, 2), { k: "returned", value: 0, argsAfter: [{ a: 1 }, { a: 5 }], erased: [] }).violations).toEqual([])
    })

    it("a post-state that leaves its declared type is unencodable (what \"post\"), naming the argument and the path", () => {
      const f = two([0])
      const out = capture(f, args(1, 2), { k: "returned", value: 0, argsAfter: [{ a: "text" }, { a: 2 }], erased: [] })
      expect(out).toMatchObject({ k: "unencodable", what: "post" })
      expect(out.message).toMatch(/^\$arg0\.a: /)
    })

    it("an undeclared field or a bigint in a declared-mutated parameter is still a Node-side violation", () => {
      const f = two([0])
      const extra = capture(f, args(1, 2), { k: "returned", value: 0, argsAfter: [{ a: 1, zz: 2 }, { a: 2 }], erased: [] })
      expect(extra.post).toEqual([recV(1)])
      expect(extra.violations).toEqual(["$arg0.zz: undeclared field on the Node value"])
      const big = capture(f, args(1, 2), { k: "returned", value: 0, argsAfter: [{ a: 3n }, { a: 2 }], erased: [] })
      expect(big).toMatchObject({ k: "unencodable", what: "post" })
    })

    it("signatureOf lists the declared-mutated parameters in parameter order, once, with their types", () => {
      expect(signatureOf(two([1, 0, 1])).mutated).toEqual([{ index: 0, type: rec }, { index: 1, type: rec }])
      expect(signatureOf(two([])).mutated).toEqual([])
      expect(signatureOf(two([5])).mutated).toEqual([]) // not a parameter: nothing to compare
      expect(signatureOf({ ...two([1]), result: num, throws: "opaque" })).toEqual({ result: num, throws: "opaque", mutated: [{ index: 1, type: rec }] })
    })
  })
})

/* ---------------- runner faults: which case's window each one surfaced in (D-06 A1; T-RUN-03 review F4) ---------------- */

describe("placeFaults: a fault belongs to its call; without one, to the case after the last reply", () => {
  const caseAt = (index: number): DrtCase => ({ index, args: [], request: `r${index}`, illTyped: false, illTypedReason: null, outside: null })
  const fnNamed = (name: string): DrtFunction => ({ key: `v:m.ts#${name}`, module: "m.ts", name } as unknown as DrtFunction)
  const a = fnNamed("a")
  const b = fnNamed("b")
  // Two spans of one module's runner: `a`'s three cases are calls 0-2, `b`'s two cases are calls 3-4.
  const ledger: CallLedger = { issued: 5, spans: [{ base: 0, fn: a, cases: [caseAt(0), caseAt(1), caseAt(2)] }, { base: 3, fn: b, cases: [caseAt(0), caseAt(1)] }] }
  const placed = (afterCall: number): [string, number] => {
    const [p] = placeFaults(ledger, [{ message: "m", afterCall }])
    return [p!.fn.name, p!.first.index]
  }

  it("inside the first span, across the span boundary, and in the second span", () => {
    expect(placed(-1)).toEqual(["a", 0])
    expect(placed(0)).toEqual(["a", 1])
    expect(placed(1)).toEqual(["a", 2])
    // After call 2 (a's last) the window is call 3: the FIRST case of the second span, which belongs to another function.
    expect(placed(2)).toEqual(["b", 0])
    expect(placed(3)).toEqual(["b", 1])
  })

  it("after the last reply (no later call) the fault belongs to the module's LAST case, in the last span", () => {
    expect(placed(4)).toEqual(["b", 1])
    expect(placed(40)).toEqual(["b", 1])
  })

  it("whenever it came, a fault with a call is that call's, and one of no call is the module's, at its first case (T-P6-604)", () => {
    const of = (call: number | null, afterCall: number): [string, number] => {
      const [p] = placeFaults(ledger, [{ message: "m", afterCall, call }])
      return [p!.fn.name, p!.first.index]
    }
    for (const afterCall of [-1, 2, 4, 40]) expect([of(0, afterCall), of(2, afterCall), of(3, afterCall), of(null, afterCall)]).toEqual([["a", 0], ["a", 2], ["b", 0], ["a", 0]])
  })

  it("keeps the fault's own text and afterCall, and an empty or missing ledger places nothing", () => {
    expect(placeFaults(ledger, [{ message: "boom", afterCall: 0 }])[0]).toMatchObject({ message: "boom", afterCall: 0 })
    expect(placeFaults(undefined, [{ message: "m", afterCall: 0 }])).toEqual([])
    expect(placeFaults({ issued: 0, spans: [] }, [{ message: "m", afterCall: 0 }])).toEqual([])
  })
})

describe("outsideDrift: the outside pin (T-P4-13, EL-COMP-009 §8.6)", () => {
  const H = (c: string) => c.repeat(64)
  const fr = (key: string, outside: Record<string, number>, cases = 10): FunctionReport => {
    const out = Object.values(outside).reduce((a, b) => a + b, 0)
    return { key, seed: 1, cases, distinctInputs: cases, ok: cases - out, throw: 0, outOfModel: out, outside, outOfModelRatio: out / cases, divergences: 0, harness: 0 }
  }
  const report = (functions: readonly FunctionReport[], over: Partial<DrtReport> = {}): DrtReport => ({
    format: "tsl-drt-report/2", modules: [{ path: "apps/a.ts", tsirHash: H("a") }, { path: "apps/b.ts", tsirHash: H("b") }],
    profile: "pr", seed: 7, casesPerFunction: 10, timeoutMs: 5000, verdict: "pass",
    totals: { exported: functions.length, compared: functions.length, functions: functions.length, cases: 0, agree: 0, ok: 0, throw: 0, outOfModel: 0, outside: {}, situations: {}, divergences: 0, flaky: 0, harness: 0 },
    functions, notRun: [], warnings: [], blindSpots: [], divergences: [], harness: [], ...over,
  })
  const pin = report([fr("v:apps/a.ts#f", {}), fr("v:apps/a.ts#g", { "fail:nonIntegral": 3 }), fr("v:apps/b.ts#h", { "none:external": 10 })])

  it("the unmodified run against its own pin: no rise, every declaration compared", () => {
    const d = outsideDrift(pin, pin)
    expect(d).toEqual({ compared: 3, rises: [], unpinned: [], stale: [], undecided: [], loose: [] })
  })

  it("a model failure where the pinned run answered is a rise, named by declaration and reason", () => {
    const now = report([fr("v:apps/a.ts#f", { "fail:unsupported": 4 }), fr("v:apps/a.ts#g", { "fail:nonIntegral": 3, "fail:unsupported": 1 }), fr("v:apps/b.ts#h", { "none:external": 10 })])
    expect(outsideDrift(pin, now)).toEqual({
      compared: 3,
      rises: [
        { key: "v:apps/a.ts#f", reason: "fail:unsupported", pinned: 0, now: 4 },
        { key: "v:apps/a.ts#g", reason: "fail:unsupported", pinned: 0, now: 1 },
      ],
      unpinned: [],
      stale: [],
      undecided: [],
      loose: [],
    })
  })

  it("a rise of a pinned reason counts; a fall, or a reason trading places with a lower count, does not", () => {
    const up = report([fr("v:apps/a.ts#f", {}), fr("v:apps/a.ts#g", { "fail:nonIntegral": 4 }), fr("v:apps/b.ts#h", { "none:external": 10 })])
    expect(outsideDrift(pin, up)).toMatchObject({ rises: [{ key: "v:apps/a.ts#g", reason: "fail:nonIntegral", pinned: 3, now: 4 }] })
    const down = report([fr("v:apps/a.ts#f", {}), fr("v:apps/a.ts#g", { "fail:nonIntegral": 2 }), fr("v:apps/b.ts#h", { "none:external": 9 })])
    expect(outsideDrift(pin, down)).toMatchObject({ rises: [] })
  })

  it("the time- and engine-limit reasons are exempt: a timeout, a crash or a Node stack overflow under load is not drift", () => {
    expect([...OUTSIDE_PIN_EXEMPT]).toEqual(["crash", "div?", "node-stack"])
    const now = report([fr("v:apps/a.ts#f", { "div?": 1, crash: 1, "node-stack": 1 }), fr("v:apps/a.ts#g", { "fail:nonIntegral": 3 }), fr("v:apps/b.ts#h", { "none:external": 10 })])
    expect(outsideDrift(pin, now)).toMatchObject({ rises: [] })
  })

  it("a declaration with more cases cut short than its pin is not decided, and a rise is held only above what the pinned run cut (T-P6-408)", () => {
    const cut = (f: FunctionReport, cutShort: number): FunctionReport => ({ ...f, cutShort })
    const h = fr("v:apps/b.ts#h", { "none:external": 10 })
    const g = fr("v:apps/a.ts#g", { "fail:nonIntegral": 3 })
    // Now: no rise, but one of the 4 may be one. A real rise is named as well.
    const now = report([cut(fr("v:apps/a.ts#f", { "div?": 7 }), 4), g, h])
    expect(outsideDrift(pin, now)).toMatchObject({ rises: [], undecided: [{ key: "v:apps/a.ts#f", pinned: 0, now: 4 }], loose: [] })
    const rise = report([cut(fr("v:apps/a.ts#f", { "div?": 7, "fail:unsupported": 1 }), 4), g, h])
    expect(outsideDrift(pin, rise)).toMatchObject({ rises: [{ key: "v:apps/a.ts#f", reason: "fail:unsupported", pinned: 0, now: 1 }] })
    // In the pin: up to 4 more may be those cases, a fifth is a rise.
    const at = (n: number): DrtReport => report([fr("v:apps/a.ts#f", { "fail:unsupported": n }), g, h])
    expect(outsideDrift(now, at(4))).toMatchObject({ rises: [], undecided: [], loose: [{ key: "v:apps/a.ts#f", pinned: 4, now: 0 }] })
    expect(outsideDrift(now, at(5))).toMatchObject({ rises: [{ key: "v:apps/a.ts#f", pinned: 0, now: 5 }] })
    // As many now as in the pin is held; one more is not decided.
    const cutAgain = (n: number): DrtReport => report([cut(fr("v:apps/a.ts#f", { "div?": 7 }), n), g, h])
    expect(outsideDrift(now, cutAgain(4))).toMatchObject({ undecided: [], loose: [{ pinned: 4, now: 4 }] })
    expect(outsideDrift(now, cutAgain(5))).toMatchObject({ undecided: [{ pinned: 4, now: 5 }], loose: [] })
  })

  it("a declaration whose module TSIR changed, that is new, or whose case count differs is unpinned, never compared", () => {
    const now = report(
      [fr("v:apps/a.ts#f", { "fail:unsupported": 4 }), fr("v:apps/a.ts#g", { "fail:nonIntegral": 3 }), fr("v:apps/b.ts#h", { "none:external": 1 }, 1), fr("v:apps/b.ts#k", { "fail:unsupported": 10 })],
      { modules: [{ path: "apps/a.ts", tsirHash: H("c") }, { path: "apps/b.ts", tsirHash: H("b") }] },
    )
    expect(outsideDrift(pin, now)).toEqual({
      compared: 0,
      rises: [],
      unpinned: [
        { key: "v:apps/a.ts#f", why: "its module's TSIR changed since the pin" },
        { key: "v:apps/a.ts#g", why: "its module's TSIR changed since the pin" },
        { key: "v:apps/b.ts#h", why: "10 cases in the pin, 1 now" },
        { key: "v:apps/b.ts#k", why: "not in the pin" },
      ],
      stale: [{ path: "apps/a.ts", pinned: H("a"), now: H("c") }],
      undecided: [],
      loose: [],
    })
  })

  it("the pin is stale (T-P4-14): a module whose TSIR changed, a module the pin lacks and a module the run lacks are each named", () => {
    const changed = report(pin.functions, { modules: [{ path: "apps/a.ts", tsirHash: H("a") }, { path: "apps/b.ts", tsirHash: H("d") }] })
    expect(outsideDrift(pin, changed)).toMatchObject({ stale: [{ path: "apps/b.ts", pinned: H("b"), now: H("d") }] })
    const added = report(pin.functions, { modules: [{ path: "apps/0.ts", tsirHash: H("e") }, ...pin.modules] })
    expect(outsideDrift(pin, added)).toMatchObject({ compared: 3, rises: [], stale: [{ path: "apps/0.ts", pinned: null, now: H("e") }] })
    const removed = report(pin.functions.slice(0, 2), { modules: [pin.modules[0]!] })
    expect(outsideDrift(pin, removed)).toMatchObject({ compared: 2, stale: [{ path: "apps/b.ts", pinned: H("b"), now: null }] })
    // Sorted by path, whatever order the lists are in.
    const all = report(pin.functions, { modules: [{ path: "apps/c.ts", tsirHash: H("f") }, { path: "apps/a.ts", tsirHash: H("9") }] })
    expect(outsideDrift(pin, all)).toMatchObject({ stale: [
      { path: "apps/a.ts", pinned: H("a"), now: H("9") },
      { path: "apps/b.ts", pinned: H("b"), now: null },
      { path: "apps/c.ts", pinned: null, now: H("f") },
    ] })
  })

  it("a pin of another run (profile, seed, cases per function, timeout, report format) is refused with the difference", () => {
    expect(outsideDrift(report([], { seed: 8 }), pin)).toBe("the pin is of another run: seed 8, this run 7")
    expect(outsideDrift(report([], { profile: "nightly" }), pin)).toBe("the pin is of another run: profile nightly, this run pr")
    expect(outsideDrift(report([], { casesPerFunction: 3 }), pin)).toBe("the pin is of another run: casesPerFunction 3, this run 10")
    expect(outsideDrift(report([], { timeoutMs: 100 }), pin)).toBe("the pin is of another run: timeoutMs 100, this run 5000")
    expect(outsideDrift({ ...pin, format: "tsl-drt-report/0" } as unknown as DrtReport, pin)).toBe("the pin is not a tsl-drt-report/2 report (regenerate it: ts-lean drt --profile pr)")
  })
})
