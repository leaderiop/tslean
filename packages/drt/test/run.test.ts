import { spawnSync } from "node:child_process"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirType, TsirTypeDecl, TypeId } from "@ts-lean/tsir"
import { corpusFunctions } from "../../cli/src/commands/drt.ts"
import { readTsirGoldens } from "../../cli/src/corpus.ts"
import { compareValues } from "../src/compare.ts"
import type { LeanAnswer, NodeCapture } from "../src/compare.ts"
import { OracleProcess, argsFromJson, captureNode, classifyCase, makeCase, mergeReports, runDrt, runSingle } from "../src/run.ts"
import { openTsRunner } from "../src/tsrunner.ts"
import type { DrtFunction, DrtOptions, DrtReport } from "../src/run.ts"

/* T-P4-05: the DRT gate end to end.
 *
 * 1. The real corpus `tsl-oracle` behind a MUTATING PROXY: each seeded
 *    translator-style bug (a wrong integer, a flipped boolean, a dropped
 *    element) must fail the gate with a confirmed, shrunk divergence whose
 *    minimal input still diverges when re-run; timeouts and crashes are
 *    outside the model (restarted, the rest still compared); protocol
 *    violations, request errors and non-reproducible divergences fail the
 *    gate as harness errors / flaky.
 * 2. A fixture module against a hand-written fake oracle: the Node-side
 *    observations the model has no counterpart for (an undeclared field, a
 *    class instance, an argument mutation, a JavaScript Error, a
 *    non-terminating call, a value outside its declared type, module state)
 *    are divergences, and the granted equivalences (-0, fractions, lone
 *    surrogates, thrown records) agree.
 * 3. Determinism: the report is byte-identical across runs and lane counts. */

const REPO = resolve(import.meta.dirname, "../../..")
const ENV = (globalThis as unknown as { readonly process: { readonly env: Readonly<Record<string, string | undefined>>; readonly execPath: string } }).process
const LAKE = join(ENV.env.HOME ?? "", ".elan/bin/lake")
const ORACLE = join(REPO, ".lake/build/bin/tsl-oracle")
const SEED = 0x5eed4051

/** A proxy in front of the real oracle that perturbs the answers to one
 * declaration (`target`), or misbehaves once (a marker file makes "once"
 * survive the restarts). */
const PROXY = `
import { spawn } from "node:child_process"
import { existsSync, writeFileSync } from "node:fs"
const [real, mutation, target, marker] = process.argv.slice(2)
const child = spawn(real, [], { stdio: ["pipe", "pipe", "inherit"] })
const pending = []
let inBuf = "", outBuf = "", hung = false
const once = () => { if (existsSync(marker)) return false; writeFileSync(marker, "1"); return true }
process.stdin.setEncoding("utf8")
process.stdin.on("data", (chunk) => {
  inBuf += chunk
  let nl
  while ((nl = inBuf.indexOf("\\n")) >= 0) { const line = inBuf.slice(0, nl); inBuf = inBuf.slice(nl + 1); onRequest(line) }
})
process.stdin.on("end", () => child.stdin.end())
function onRequest(line) {
  if (hung) return
  const isTarget = JSON.parse(line).fn === target
  if (isTarget && mutation === "hang-once" && once()) { hung = true; return }
  if (isTarget && mutation === "crash-once" && once()) process.exit(3)
  if (isTarget && mutation === "hang-always") { hung = true; return }
  if (isTarget && mutation === "crash-always") process.exit(3)
  pending.push(isTarget)
  child.stdin.write(line + "\\n")
}
function mutate(line) {
  switch (mutation) {
    case "int+1": return line.startsWith('{"ok"') ? line.replace(/\\{"int":"(-?\\d+)"\\}/, (_m, d) => '{"int":"' + (BigInt(d) + 1n) + '"}') : line
    case "flaky-int+1": return line.startsWith('{"ok"') && /\\{"int":/.test(line) && once() ? line.replace(/\\{"int":"(-?\\d+)"\\}/, (_m, d) => '{"int":"' + (BigInt(d) + 1n) + '"}') : line
    case "bool": return line === '{"ok":true}' ? '{"ok":false}' : line === '{"ok":false}' ? '{"ok":true}' : line
    case "drop-last": return line.replace(/,("[^"]*"|\\{"int":"-?\\d+"\\})\\]\\}\\}$/, "]}}")
    case "fail": return '{"fail":"unsupported"}'
    case "garbled": return "not json"
    case "error": return '{"error":"injected"}'
    default: return line
  }
}
child.stdout.setEncoding("utf8")
child.stdout.on("data", (chunk) => {
  outBuf += chunk
  let nl
  while ((nl = outBuf.indexOf("\\n")) >= 0) {
    const line = outBuf.slice(0, nl); outBuf = outBuf.slice(nl + 1)
    const isTarget = pending.shift()
    process.stdout.write((isTarget ? mutate(line) : line) + "\\n")
    if (isTarget && mutation === "double") process.stdout.write(line + "\\n")
  }
})
child.on("exit", (code) => process.exit(code ?? 1))
`

let dir: string
const corpus = (() => {
  const modules = readTsirGoldens(join(REPO, "fixtures/golden/tsir")).modules.filter((m) => m.path.startsWith("apps/"))
  return corpusFunctions(modules, join(REPO, "fixtures"))
})()
const pick = (...keys: string[]): DrtFunction[] => keys.map((k) => {
  const f = corpus.functions.find((x) => x.key === k)
  if (f === undefined) throw new Error(`no corpus function ${k}`)
  return f
})

let markerCount = 0
function proxied(mutation: string, target: string): DrtOptions["oracle"] {
  markerCount += 1
  return { command: ENV.execPath, args: [join(dir, "proxy.mjs"), ORACLE, mutation, target, join(dir, `marker-${markerCount}`)], cwd: REPO }
}

const baseOptions = (functions: DrtFunction[], oracle: DrtOptions["oracle"], cases = 30, timeoutMs = 5000): DrtOptions => ({
  functions, codec: corpus.codec, literals: corpus.literals, oracle, seed: SEED, casesPerFunction: cases, timeoutMs, profile: "test", maxShrinks: 60,
})

const RULE_COUNT = "v:apps/rule-policy-mutual.ts#ruleCount"
const EVAL_TREE = "v:apps/predicate-tree.ts#evalTree"
const FLATTEN = "v:apps/role-permissions.ts#flattenPermissions"
const LOOKUP = "v:apps/ledger-service.ts#lookupBalance"

beforeAll(() => {
  const build = spawnSync(LAKE, ["build", "tsl-oracle"], { cwd: REPO, encoding: "utf8", timeout: 900000 })
  expect(build.status, `${build.stdout}${build.stderr}`).toBe(0)
  dir = mkdtempSync(join(tmpdir(), "tsl-drt-gate-"))
  writeFileSync(join(dir, "proxy.mjs"), PROXY)
}, 900000)
afterAll(() => {
  if (dir !== undefined) rmSync(dir, { recursive: true, force: true })
})

/** Re-run a reported minimal input through the (still mutating) oracle and
 * a fresh worker: it must diverge with the same kind. */
async function rerunMinimal(report: DrtReport, fn: DrtFunction, oracle: DrtOptions["oracle"]): Promise<string> {
  const d = report.divergences.find((x) => x.key === fn.key)!
  const input = argsFromJson(d.minimal!.input)
  const c = { index: 0, args: input, request: JSON.stringify({ fn: fn.key, args: d.minimal!.input }), illTyped: false, illTypedReason: null, outside: null }
  const fresh = { oracle: new OracleProcess(oracle, 5000), runner: openTsRunner(fn.modulePath, { timeoutMs: 5000, isolation: "per-call" }) }
  try {
    const r = await runSingle(fn, c, { oracle, timeoutMs: 5000, codec: corpus.codec }, fresh)
    return r.verdict.bucket === "divergence" ? r.verdict.kind : r.verdict.bucket
  } finally {
    fresh.oracle.close()
    fresh.runner.close()
  }
}

describe("the real oracle behind a mutating proxy (T-P4-05)", () => {
  it("the unmutated proxy passes: agreement, no divergence", async () => {
    const report = await runDrt(baseOptions(pick(RULE_COUNT, EVAL_TREE, FLATTEN), proxied("none", "")))
    expect(report.verdict).toBe("pass")
    expect(report.totals.divergences + report.totals.harness + report.totals.flaky).toBe(0)
    expect(report.totals.agree).toBeGreaterThan(0)
  }, 120000)

  for (const [mutation, target, kind] of [["int+1", RULE_COUNT, "ok/ok"], ["bool", EVAL_TREE, "ok/ok"], ["drop-last", FLATTEN, "ok/ok"]] as const) {
    it(`a seeded bug (${mutation} on ${target}) fails the gate with a confirmed, shrunk, reproducible divergence`, async () => {
      const oracle = proxied(mutation, target)
      const [fn] = pick(target)
      const report = await runDrt(baseOptions([fn!], oracle))
      expect(report.verdict).toBe("fail")
      expect(report.totals.divergences).toBeGreaterThan(0)
      const d = report.divergences.find((x) => x.key === target)!
      expect(d).toMatchObject({ kind, status: "confirmed" })
      expect(d.minimal).not.toBeNull()
      // The shrunk input is no larger than the first failing one, and it still diverges.
      expect(JSON.stringify(d.minimal!.input).length).toBeLessThanOrEqual(JSON.stringify(d.input).length)
      expect(await rerunMinimal(report, fn!, oracle)).toBe(kind)
      expect(d.replay).toContain(`--seed ${SEED}`)
    }, 300000)
  }

  it("the seeded bug is found with any seed (not a lucky case)", async () => {
    for (const seed of [1, 2, 3]) {
      const report = await runDrt({ ...baseOptions(pick(RULE_COUNT), proxied("int+1", RULE_COUNT), 20), seed })
      expect(report.verdict, `seed ${seed}`).toBe("fail")
    }
  }, 300000)

  it("model failures are outside the model: counted, not passed, not failed", async () => {
    const report = await runDrt(baseOptions(pick(LOOKUP), proxied("fail", LOOKUP)))
    expect(report.verdict).toBe("pass")
    expect(report.totals.agree).toBe(0)
    expect(report.functions[0]).toMatchObject({ outOfModel: 30, outside: { "fail:unsupported": 30 }, outOfModelRatio: 1 })
    expect(report.warnings.some((w) => w.includes(LOOKUP) && w.includes("100 %"))).toBe(true)
  }, 120000)

  it("a request that times out once (machine load) is re-run with a longer budget: no spurious div?", async () => {
    const report = await runDrt(baseOptions(pick(EVAL_TREE, RULE_COUNT), proxied("hang-once", EVAL_TREE), 30, 1500))
    expect(report.verdict).toBe("pass")
    expect(report.totals.outside["div?"]).toBeUndefined()
    expect(report.totals.agree + report.totals.outOfModel).toBe(report.totals.cases)
  }, 120000)

  it("a request that never answers is div? (outside); the process restarts and every other case is still compared", async () => {
    const report = await runDrt(baseOptions(pick(EVAL_TREE, RULE_COUNT), proxied("hang-always", EVAL_TREE), 3, 300))
    expect(report.verdict).toBe("pass")
    const byKey = new Map(report.functions.map((f) => [f.key, f]))
    expect(byKey.get(EVAL_TREE)).toMatchObject({ cases: 3, outOfModel: 3, outside: { "div?": 3 }, ok: 0 })
    expect(byKey.get(RULE_COUNT)!.ok + byKey.get(RULE_COUNT)!.outOfModel).toBe(3)
    expect(report.totals.divergences + report.totals.harness).toBe(0)
  }, 120000)

  it("a process that dies once is re-run; one that always dies is a crash (outside), and the rest is still compared", async () => {
    const once = await runDrt(baseOptions(pick(EVAL_TREE), proxied("crash-once", EVAL_TREE)))
    expect(once.verdict).toBe("pass")
    expect(once.totals.outside.crash).toBeUndefined()
    const always = await runDrt(baseOptions(pick(EVAL_TREE, RULE_COUNT), proxied("crash-always", EVAL_TREE), 4))
    expect(always.verdict).toBe("pass")
    expect(always.functions.find((f) => f.key === EVAL_TREE)).toMatchObject({ outOfModel: 4, outside: { crash: 4 } })
    expect(always.functions.find((f) => f.key === RULE_COUNT)!.divergences).toBe(0)
  }, 120000)

  for (const mutation of ["garbled", "error"]) {
    it(`an oracle ${mutation} answer is a harness failure, never a pass`, async () => {
      const report = await runDrt(baseOptions(pick(EVAL_TREE), proxied(mutation, EVAL_TREE), 10))
      expect(report.verdict).toBe("fail")
      expect(report.totals.harness).toBe(10)
      expect(report.totals.agree).toBe(0)
    }, 120000)
  }

  it("an oracle that answers one request twice is out of step: every case of the chunk is a harness failure, never paired silently", async () => {
    const report = await runDrt(baseOptions(pick(EVAL_TREE, RULE_COUNT), proxied("double", EVAL_TREE), 10))
    expect(report.verdict).toBe("fail")
    expect(report.totals.harness).toBeGreaterThanOrEqual(10)
    expect(report.harness.some((h) => h.detail.includes("out of step"))).toBe(true)
  }, 120000)

  it("a divergence that does not reproduce on fresh processes is flaky, and fails the gate", async () => {
    const report = await runDrt(baseOptions(pick(RULE_COUNT), proxied("flaky-int+1", RULE_COUNT)))
    expect(report.verdict).toBe("fail")
    expect(report.totals.flaky).toBe(1)
    expect(report.divergences[0]).toMatchObject({ status: "flaky", minimal: null })
  }, 120000)
})

describe("strings spelled like number sentinels (T-P4-12)", () => {
  const PARSE = "v:apps/field-path-shape.ts#parseFieldPath"
  const ANON = "v:apps/decisions-fail-closed.ts#resolverAnonymous"

  it("a string input spelled \"NaN\"/\"+Inf\"/\"-Inf\" reaches the oracle as the string ({utf16}), reads back as that string at every type, and is compared", async () => {
    const report = await runDrt(baseOptions(pick(PARSE, ANON), { command: ORACLE, args: [], cwd: REPO }, 200))
    expect(report.verdict).toBe("pass")
    expect(report.totals.harness + report.totals.divergences + report.totals.outOfModel).toBe(0)
    const [anon] = pick(ANON)
    for (const s of ["NaN", "+Inf", "-Inf"]) {
      const c = makeCase(anon!, [s], 0, corpus.codec)
      expect(c.request).toContain('{"utf16":[')
      // fromJson keeps the {utf16} in-memory kind until T-VAL-02; at every type (null included) it is the string, never a number.
      const [back] = argsFromJson(JSON.parse(c.request).args)
      for (const ty of [null, { k: "str" } as const, { k: "num" } as const]) expect(compareValues({ k: "str", value: s }, back!, ty, corpus.codec.types), s).toBeNull()
      const fresh = { oracle: new OracleProcess({ command: ORACLE, args: [], cwd: REPO }, 5000), runner: openTsRunner(anon!.modulePath, { timeoutMs: 5000, isolation: "per-module" }) }
      try {
        const r = await runSingle(anon!, c, { oracle: { command: ORACLE, args: [], cwd: REPO }, timeoutMs: 5000, codec: corpus.codec }, fresh)
        expect(r.verdict, s).toEqual({ bucket: "agree", outcome: "ok" })
      } finally {
        fresh.oracle.close()
        fresh.runner.close()
      }
    }
    // The generated inputs included the spellings (the literal pool holds them).
    const pool = corpus.literals.get("apps/field-path-shape.ts")!.strings!
    expect(pool).toEqual(expect.arrayContaining(["NaN", "+Inf", "-Inf"]))
  }, 120000)

  it("a Lean string answer spelled \"NaN\"/\"+Inf\" is the {utf16} string, and agrees with Node's string", async () => {
    const [fn] = pick(PARSE)
    const fresh = { oracle: new OracleProcess({ command: ORACLE, args: [], cwd: REPO }, 5000), runner: openTsRunner(fn!.modulePath, { timeoutMs: 5000, isolation: "per-module" }) }
    try {
      for (const input of ["a.NaN", "+Inf.-Inf", "NaN.b"]) {
        const r = await runSingle(fn!, makeCase(fn!, [input], 0, corpus.codec), { oracle: { command: ORACLE, args: [], cwd: REPO }, timeoutMs: 5000, codec: corpus.codec }, fresh)
        expect(r.verdict, input).toEqual({ bucket: "agree", outcome: "ok" })
      }
      // The same answer compared with a NUMBER NaN on the Node side is never agreement.
      const c = makeCase(fn!, ["a.NaN"], 0, corpus.codec)
      const r = await runSingle(fn!, c, { oracle: { command: ORACLE, args: [], cwd: REPO }, timeoutMs: 5000, codec: corpus.codec }, fresh)
      const forged = { k: "ok", value: { k: "arr", items: [{ k: "str", value: "a" }, { k: "nan" }] }, violations: [] } as const
      const { classify } = await import("../src/compare.ts")
      expect(classify(forged, r.lean, { result: fn!.result, throws: fn!.throws }, corpus.codec.types).bucket).toBe("divergence")
    } finally {
      fresh.oracle.close()
      fresh.runner.close()
    }
  }, 120000)
})

describe("determinism", () => {
  it("the report is byte-identical across runs and lane counts", async () => {
    const fns = pick(RULE_COUNT, EVAL_TREE, FLATTEN, LOOKUP, "v:apps/label-lattice.ts#joinLabel", "v:apps/payment-service.ts#withStoredReceipt")
    const a = await runDrt({ ...baseOptions(fns, { command: ORACLE, args: [], cwd: REPO }, 40), jobs: 1 })
    const b = await runDrt({ ...baseOptions(fns, { command: ORACLE, args: [], cwd: REPO }, 40), jobs: 3 })
    expect(JSON.stringify(b)).toBe(JSON.stringify(a))
    expect(a.verdict).toBe("pass")
    expect(a.totals.cases).toBe(240)
    // Process shards (`--jobs`): disjoint, covering, and merged into the same bytes.
    const parts = await Promise.all([0, 1, 2].map((index) => runDrt({ ...baseOptions(fns, { command: ORACLE, args: [], cwd: REPO }, 40), shard: { index, count: 3 } })))
    expect(parts.reduce((n, p) => n + p.functions.length, 0)).toBe(a.functions.length)
    expect(JSON.stringify(mergeReports(parts))).toBe(JSON.stringify(a))
  }, 300000)
})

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
export function quarter(n: number): number { return n / 4 }
export function echo(s: string): string { return s }
export function wrongType(n: number): number { return (n > 0 ? "pos" : 0) as unknown as number }
export function throwsRecord(n: number): number { if (n > 0) throw { code: n }; return 0 }
export function nanString(n: number): string { return "NaN" }
export function throwNanString(n: number): number { throw "NaN" }
export function throwNan(n: number): number { throw Number.NaN }
let calls = 0
export function counter(n: number): number { calls += 1; return calls }
`

/** A hand-written model of the fixture speaking the oracle protocol. */
const FAKE_ORACLE = `
const zero = { int: "0" }
const num = (v) => v === "NaN" ? NaN : v === "+Inf" ? Infinity : v === "-Inf" ? -Infinity : "negZero" in v ? 0 : "int" in v ? Number(v.int) : null
const models = {
  extraField: () => ({ ok: { rec: [["a", { int: "1" }]] } }),
  classInstance: () => ({ ok: { rec: [["a", { int: "1" }]] } }),
  mutateArg: () => ({ ok: zero }),
  typeError: () => ({ ok: zero }),
  spin: () => ({ ok: zero }),
  negZero: () => ({ ok: zero }),
  quarter: ([v]) => {
    const n = num(v)
    if (n === null) return { fail: "nonIntegral" }
    if (Number.isNaN(n)) return { ok: "NaN" }
    if (!Number.isFinite(n)) return { ok: n > 0 ? "+Inf" : "-Inf" }
    if (!Number.isSafeInteger(n)) return { fail: "unsafeNumber" }
    return { ok: n % 4 === 0 ? { int: String(n / 4) } : { frac: "" } }
  },
  echo: ([s]) => ({ ok: s }),
  wrongType: () => ({ ok: zero }),
  throwsRecord: ([v]) => {
    const n = num(v)
    if (n === null) return { fail: "nonIntegral" }
    return n > 0 ? { throw: { rec: [["code", v]] } } : { ok: zero }
  },
  counter: () => ({ ok: { int: "1" } }),
  nanString: () => ({ ok: { utf16: [78, 97, 78] } }),
  throwNanString: () => ({ throw: { utf16: [78, 97, 78] } }),
  throwNan: () => ({ throw: "NaN" }),
}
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
    writeFileSync(join(fixtureDir, "fake-oracle.mjs"), FAKE_ORACLE)
    oracle = { command: ENV.execPath, args: [join(fixtureDir, "fake-oracle.mjs")], cwd: fixtureDir }
  })
  afterAll(() => rmSync(fixtureDir, { recursive: true, force: true }))

  const run = (functions: DrtFunction[], cases = 40, timeoutMs = 2000) =>
    runDrt({ functions, codec, oracle, seed: SEED, casesPerFunction: cases, timeoutMs, profile: "test", maxShrinks: 40 })

  it("the granted equivalences agree: -0, fraction magnitudes, lone surrogates, thrown records", async () => {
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
    expect(kinds).toEqual({
      extraField: ["shape", "confirmed"],
      classInstance: ["shape", "confirmed"],
      mutateArg: ["shape", "confirmed"],
      typeError: ["error/ok", "confirmed"],
      wrongType: ["unencodable/ok", "confirmed"],
    })
    const detail = (name: string) => report.divergences.find((d) => d.key === `v:fx.ts#${name}`)!
    expect(detail("extraField").detail).toContain("$.b: undeclared field")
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

  it("a declaration whose effect summary declares a mutated parameter is a harness failure, never run: its post-state cannot be compared", async () => {
    // The oracle protocol answers no post-state (EL-COMP-009 §7.2), so comparing
    // only the result would silently skip the update the caller observes.
    const report = await run([fn("mutateArg", [{ k: "array", elem: NUM, readonly: false }], NUM, { mutatesParams: [0] })], 5)
    expect(report.verdict).toBe("fail")
    expect(report.totals.agree).toBe(0)
    expect(report.totals.cases).toBe(0)
    expect(report.totals.harness).toBe(1)
    expect(report.harness[0]!.detail).toContain("post-state")
    expect(report.notRun.map((n) => n.key)).toEqual(["v:fx.ts#mutateArg"])
    // A process shard reports it once (shard 0), so merged shards equal one process.
    const shards = await Promise.all([0, 1].map((index) => runDrt({ functions: [fn("mutateArg", [{ k: "array", elem: NUM, readonly: false }], NUM, { mutatesParams: [0] })], codec, oracle, seed: SEED, casesPerFunction: 5, timeoutMs: 2000, profile: "test", shard: { index, count: 2 } })))
    expect(JSON.stringify(mergeReports(shards))).toBe(JSON.stringify(report))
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
    const node: NodeCapture = { k: "ok", value: { k: "int", digits: "2" }, violations: [] }
    const sig = { result: NUM, throws: null } as const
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

})
