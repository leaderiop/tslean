import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import * as fc from "fast-check"
import { toJson, typeTable, valueCodec } from "@ts-lean/tsir"
import type { TslValue, TsirType, TsirTypeDecl, TypeId } from "@ts-lean/tsir"
import { classify, parseLeanLine } from "../src/compare.ts"
import type { LeanAnswer } from "../src/compare.ts"
import { argumentCheckedScript, captureEffect, classifyEffect, effectCall, effectCaseArbitrary, makeEffectCase } from "../src/effect-gate.ts"
import type { DrtEffect, EffectCase, EffectNode } from "../src/effect-gate.ts"
import type { EffectOutcome } from "../src/effect.ts"
import { caseArbitrary, casesFor, functionSeed, generateCases, openCaseProbe, runDrt } from "../src/run.ts"
import type { DrtFunction, DrtOptions, EffectFunction } from "../src/run.ts"

/* T-P5-11: the DRT gate runs an Effect function (EL-COMP-009 §7.6, EL-COMP-011 §2, §5). Node runs the corpus fixture
 * `fixtures/apps/service-port.ts#activate` through `TsRunner.runEffect` with one sampled reply per port operation; a
 * hand-written model of it speaks the oracle protocol (its services script, its `success`/`failure`/`defect`/
 * `unscripted` answers). The gate agrees with the faithful model, and reports as a divergence: a swap of the failure
 * and defect channels on the Lean side (the model) and on the Node side (a wrapper module that swaps them), and a port
 * call the model makes with an argument list Node did not use. The real `tsl-oracle` is exercised by
 * packages/cli/test/effect-gate-corpus.test.ts. */

const ENV = (globalThis as unknown as { readonly process: { readonly execPath: string } }).process
const REPO = resolve(import.meta.dirname, "../../..")
const SEED = 0x5eed4051
const MODULES: DrtOptions["modules"] = [{ path: "apps/service-port.ts", tsirHash: "a".repeat(64) }]

/** The repository's `effect` package. A scratch module lives under the OS temp dir (never the repository) and links
 * it as `node_modules/effect`, so it, the runner's `require.resolve("effect")` from it, and the corpus fixture it
 * imports all load the one runtime (Node resolves the link to its real path). */
const EFFECT_PACKAGE = dirname(createRequire(join(REPO, "package.json")).resolve("effect/package.json"))
const scratchDir = (prefix: string): string => {
  const made = mkdtempSync(join(tmpdir(), prefix))
  mkdirSync(join(made, "node_modules"))
  symlinkSync(EFFECT_PACKAGE, join(made, "node_modules", "effect"))
  return made
}

const USER = "t:apps/service-port.ts#User" as TypeId
const decls: TsirTypeDecl[] = [
  { k: "record", id: USER, name: "User", exact: false, fields: [{ name: "id", type: { k: "str" }, optional: false }, { name: "name", type: { k: "str" }, optional: false }, { name: "active", type: { k: "bool" }, optional: false }] } as unknown as TsirTypeDecl,
]
const codec = valueCodec(typeTable(decls))
const STR: TsirType = { k: "str" } as TsirType
const BOOL: TsirType = { k: "bool" } as TsirType
const NUM: TsirType = { k: "num" } as TsirType
const NEVER: TsirType = { k: "lib", model: "lib:ts/never#type", args: [] } as unknown as TsirType
const USER_T: TsirType = { k: "ref", decl: USER } as unknown as TsirType
const INACTIVE: TsirType = { k: "lit", value: "InactiveUser" } as unknown as TsirType
const EFFECT: DrtEffect = {
  success: USER_T,
  failure: INACTIVE,
  ports: [
    { key: "Audit", ops: [{ name: "record", params: [STR], success: BOOL, failure: NEVER }] },
    { key: "Database", ops: [{ name: "findUser", params: [STR], success: USER_T, failure: NEVER }] },
  ],
}

const activate = (modulePath: string): EffectFunction => ({
  key: "v:apps/service-port.ts#activate", module: "apps/service-port.ts", name: "activate", kind: "function", exported: true,
  params: [STR], result: { k: "lib", model: "pkg:effect/Effect#Effect", args: [USER_T, INACTIVE, NEVER] } as unknown as TsirType,
  throws: "opaque", refused: null, modulePath, mutatesParams: [], mutatesCaptures: false, async: false, effect: EFFECT,
})

/** A model of `activate` speaking the oracle protocol. `MODE` (argv) perturbs it: `swap` answers a failure as a defect
 * and a defect as a failure; `arg` calls `Audit.record` with another argument list than the program; `ok` answers a
 * success as a plain `ok`. `ways:<json>` says what it does first, by the id of the user: use the processor for so many
 * ms, or `null` for ever, or `"stop"` its own process. */
const FAKE_ORACLE = String.raw`
const MODE = process.argv[2] ?? "faithful"
const MARKER = process.argv[3]
const { existsSync, writeFileSync } = await import("node:fs")
// \`hang-once\`: the first request is never answered, and uses the processor as a program that loops does; every later one is.
const hangOnce = () => { if (MODE !== "hang-once" || existsSync(MARKER)) return false; writeFileSync(MARKER, "1"); return true }
const WAYS = new Map(MODE.startsWith("ways:") ? JSON.parse(MODE.slice(5)) : [])
const used = () => { const { user, system } = process.cpuUsage(); return (user + system) / 1000 }
const first = (id) => {
  const way = WAYS.has(str(id)) ? WAYS.get(str(id)) : 0
  if (way === "stop") process.kill(process.pid, "SIGSTOP")
  for (const end = used() + (way ?? 0); way === null || used() < end; ) { /* uses the processor */ }
}
const str = (v) => typeof v === "string" ? v : String.fromCharCode(...v.utf16)
const lone = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/
const enc = (s) => lone.test(s) || s === "NaN" || s === "+Inf" || s === "-Inf" ? { utf16: Array.from(s, (_, i) => s.charCodeAt(i)) } : s
const field = (rec, name) => rec.rec.find(([n]) => n === name)?.[1]
function call(script, key, op, args) {
  const ops = field(script, key)
  const s = field(ops, op)
  const rows = field(s, "replies")?.arr ?? []
  const row = rows.find((r) => JSON.stringify(field(r, "args").arr) === JSON.stringify(args))
  const reply = row !== undefined ? field(row, "reply") : field(s, "default")
  if (reply === undefined) return { unscripted: { rec: [["key", key], ["op", op], ["args", { arr: args }]] } }
  const k = field(reply, "k")
  return k === "succeed" ? { value: field(reply, "value") } : k === "fail" ? { failure: field(reply, "error") } : { defect: field(reply, "defect") }
}
const fail = (e) => MODE === "swap" ? { defect: e } : { failure: e }
const die = (d) => MODE === "swap" ? { failure: d } : { defect: d }
function activate([id, script]) {
  const found = call(script, "Database", "findUser", [id])
  if (found.unscripted) return found
  if (found.defect !== undefined) return die(found.defect)
  const user = found.value
  if (field(user, "active") === false) return fail("InactiveUser")
  const event = enc((MODE === "arg" ? "activated!" : "activated:") + str(field(user, "name")))
  const stamped = call(script, "Audit", "record", [event])
  if (stamped.unscripted) return stamped
  if (stamped.defect !== undefined) return die(stamped.defect)
  if (stamped.value === false) return fail("InactiveUser")
  return MODE === "ok" ? { ok: user } : { success: user }
}
// \`sizeOf\`: the oracle decodes the whole request first; a map with two fractional keys anywhere in it (\`checkDistinct\`'s
// \`.outside\`) is declined. A fractional value, or one fractional key, is inside.
const twoFracKeys = (v) => v !== null && typeof v === "object" && (
  (Array.isArray(v.map) && v.map.filter(([k]) => k !== null && typeof k === "object" && "frac" in k).length >= 2) ||
  Object.values(v).some(twoFracKeys))
function sizeOf([go, script]) {
  if (twoFracKeys(script)) return { fail: "input:nonIntegral" }
  if (go === false) return { success: { int: "0" } }
  const got = call(script, "P", "get", [{ int: "1" }])
  if (got.unscripted) return got
  if (got.defect !== undefined) return { defect: got.defect }
  return { success: { int: String(got.value.map.length) } }
}
let buf = ""
process.stdin.setEncoding("utf8")
process.stdin.on("data", (chunk) => {
  buf += chunk
  let nl
  while ((nl = buf.indexOf("\n")) >= 0) {
    const req = JSON.parse(buf.slice(0, nl)); buf = buf.slice(nl + 1)
    if (req.fn === "v:apps/service-port.ts#activate" && hangOnce()) for (;;) { /* for ever */ }
    if (req.fn === "v:apps/service-port.ts#activate") first(req.args[0])
    const answer = req.fn === "v:apps/service-port.ts#activate" ? activate(req.args) : req.fn === "v:slow.ts#slowOnce" ? { success: req.args[0] } : req.fn === "v:probe-map.ts#sizeOf" ? sizeOf(req.args) : { error: "unknown function " + req.fn }
    process.stdout.write(JSON.stringify(answer) + "\n")
  }
})
`

/** A Node-side mutant of the fixture: the same program with its failure and defect channels swapped. */
const SWAPPED_MODULE = (base: string): string => `import { Cause, Effect, Exit } from "effect"
import * as base from ${JSON.stringify(base)}
export const activate = (id: string) => Effect.flatMap(Effect.exit(base.activate(id)), (exit) => {
  if (Exit.isSuccess(exit)) return Effect.succeed(exit.value)
  const first = exit.cause.reasons[0]
  if (first !== undefined && Cause.isFailReason(first)) return Effect.die(first.error)
  if (first !== undefined && Cause.isDieReason(first)) return Effect.fail(first.defect)
  return Effect.failCause(exit.cause)
})
`

/** A port whose reply is a number-keyed map: `sizeOf(go)` calls `P.get(1)` only when `go`. */
const MAP_MODULE = `import { Context, Effect } from "effect"
export interface PService { get(n: number): Effect.Effect<Map<number, number>> }
export const P = Context.Service<PService>("P")
export const sizeOf = (go: boolean) => Effect.gen(function* () {
  if (!go) return 0
  const p = yield* P
  const m = yield* p.get(1)
  return m.size
})
`

/** An Effect whose first run spins past the case budget (a machine-load timeout on the Node side), then runs at once. */
const SLOW_MODULE = (marker: string): string => `import { Effect } from "effect"
import { existsSync, writeFileSync } from "node:fs"
export const slowOnce = (n: number) => Effect.sync(() => {
  if (!existsSync(${JSON.stringify(marker)})) { writeFileSync(${JSON.stringify(marker)}, "1"); const end = Date.now() + 3000; while (Date.now() < end) {} }
  return n
})
`

let dir: string
const fixture = join(REPO, "fixtures/apps/service-port.ts")
const oracleOf = (mode: string): DrtOptions["oracle"] => ({ command: ENV.execPath, args: [join(dir, "fake-oracle.mjs"), mode, join(dir, `marker-${mode}`)], cwd: dir })

beforeAll(() => {
  dir = scratchDir("drt-effect-gate-")
  writeFileSync(join(dir, "fake-oracle.mjs"), FAKE_ORACLE)
  writeFileSync(join(dir, "swapped.ts"), SWAPPED_MODULE(fixture))
  writeFileSync(join(dir, "slow.ts"), SLOW_MODULE(join(dir, "slow-marker")))
  writeFileSync(join(dir, "probe-map.ts"), MAP_MODULE)
})
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const run = (fn: DrtFunction, mode: string, cases = 60) =>
  runDrt({ functions: [fn], codec, oracle: oracleOf(mode), modules: MODULES, seed: SEED, casesPerFunction: cases, timeoutMs: 5000, profile: "test", maxShrinks: 30 })

/** One crafted case: `id`, then the Audit.record and Database.findUser replies. */
const user = (active: boolean, name = "Ada") => ({ id: "u1", name, active })
const crafted = (fn: EffectFunction, record: { k: "succeed" | "fail" | "die"; value: unknown }, findUser: { k: "succeed" | "fail" | "die"; value: unknown }): EffectCase =>
  makeEffectCase(fn, { args: ["u1"], replies: [[record], [findUser]] }, 0, codec)

describe("T-P5-11: an Effect function in the DRT gate (a model of service-port#activate)", () => {
  it("agrees with a faithful model on every channel: success, typed failure (the program's and the port's), defect (either port)", async () => {
    const fn = activate(fixture)
    const probe = openCaseProbe({ codec, timeoutMs: 5000, oracle: oracleOf("faithful") }, "per-module")
    try {
      const verdictOf = async (c: EffectCase) => (await probe.runCase(fn, c)).verdict
      expect(await verdictOf(crafted(fn, { k: "succeed", value: true }, { k: "succeed", value: user(true) }))).toEqual({ bucket: "agree", outcome: "success" })
      expect(await verdictOf(crafted(fn, { k: "succeed", value: true }, { k: "succeed", value: user(false) }))).toEqual({ bucket: "agree", outcome: "failure" })
      expect(await verdictOf(crafted(fn, { k: "succeed", value: false }, { k: "succeed", value: user(true) }))).toEqual({ bucket: "agree", outcome: "failure" })
      expect(await verdictOf(crafted(fn, { k: "die", value: "port down" }, { k: "succeed", value: user(true) }))).toEqual({ bucket: "agree", outcome: "defect" })
      expect(await verdictOf(crafted(fn, { k: "succeed", value: true }, { k: "die", value: "defect" }))).toEqual({ bucket: "agree", outcome: "defect" })
      // A name the canonical encoding spells as UTF-16 units still keys the port call by its model image.
      expect(await verdictOf(crafted(fn, { k: "succeed", value: true }, { k: "succeed", value: user(true, "\uD800") }))).toEqual({ bucket: "agree", outcome: "success" })
    } finally {
      probe.close()
    }
    const report = await run(fn, "faithful")
    expect(report.verdict).toBe("pass")
    expect(report.notRun).toEqual([])
    expect(report.functions.map((f) => [f.key, f.cases, f.divergences, f.harness])).toEqual([[fn.key, 60, 0, 0]])
    // Successes count with the normal completions, typed failures and defects with the throws.
    expect(report.functions[0]!.ok).toBeGreaterThan(0)
    expect(report.functions[0]!.throw).toBeGreaterThan(0)
    expect(report.functions[0]!.ok + report.functions[0]!.throw).toBe(60)
    expect(report.blindSpots.filter((x) => x.startsWith("Effect functions run under sampled port stubs, never the module's own Layers"))).toHaveLength(1)
  }, 120000)

  it("a swap of the failure and defect channels in the oracle's answer is a confirmed divergence, the reported input carrying the replies", async () => {
    const report = await run(activate(fixture), "swap")
    expect(report.verdict).toBe("fail")
    const kinds = report.divergences.map((d) => [d.kind, d.status])
    expect(kinds).toContainEqual(["failure/defect", "confirmed"])
    expect(kinds).toContainEqual(["defect/failure", "confirmed"])
    const d = report.divergences.find((x) => x.kind === "failure/defect")!
    expect(d.detail).toContain("EL-COMP-011 §2")
    // The input is the argument, then the sampled replies as a services script answering them by default.
    expect(d.input).toHaveLength(2)
    expect(JSON.stringify(d.input[1])).toContain('"default"')
    expect(d.minimal?.lean).toMatch(/^\{"defect":/)
    expect(d.minimal?.node).toMatch(/^failure /)
  }, 180000)

  it("a swap of the failure and defect channels on the Node side is a confirmed divergence", async () => {
    const report = await run(activate(join(dir, "swapped.ts")), "faithful")
    expect(report.verdict).toBe("fail")
    const kinds = report.divergences.map((d) => [d.kind, d.status])
    // Node's failure carries the port's defect payload, which `E` does not admit: the value leaves its type, reported as such.
    expect(kinds).toContainEqual(["defect/failure", "confirmed"])
    expect(kinds).toContainEqual(["unencodable/defect", "confirmed"])
    expect(kinds.map(([k]) => k)).not.toContain("unscripted")
  }, 180000)

  it("a port call the model makes with an argument list Node did not use is a divergence (argument-checked script), never a skip", async () => {
    const report = await run(activate(fixture), "arg")
    expect(report.verdict).toBe("fail")
    const d = report.divergences.find((x) => x.kind === "unscripted")
    expect(d?.status).toBe("confirmed")
    expect(d?.detail).toContain("the model called Audit.record with")
    // The fake model's own event (`activated!<name>`), which Node never sent: the oracle names it.
    expect(d?.detail).toMatch(/activated!|\[97,99,116,105,118,97,116,101,100,33/)
  }, 180000)

  it("what a port gives keeps to the limits of a value too, and the report names the operation and the data field (T-P6-496)", async () => {
    const chain = Array.from({ length: 200 }, (_, i) => ({ k: "record", id: `t:deep#C${i}`, name: `C${i}`, exact: true, fields: [{ name: "n", type: i === 199 ? NUM : { k: "ref", decl: `t:deep#C${i + 1}` }, optional: false }] })) as unknown as TsirTypeDecl[]
    const deep: TsirType = { k: "option", some: { k: "ref", decl: "t:deep#C0" as TypeId }, none: "undef" }
    const far = { key: "Far", ops: [{ name: "look", params: [STR], success: deep, failure: NEVER }, { name: "seek", params: [STR], success: BOOL, failure: deep }], data: [{ name: "at", type: deep, optional: false }] }
    const fn: EffectFunction = { ...activate(fixture), effect: { ...EFFECT, ports: [...EFFECT.ports, far] } }
    const report = await runDrt({ functions: [fn], codec: valueCodec(typeTable([...decls, ...chain])), oracle: oracleOf("faithful"), modules: MODULES, seed: SEED, casesPerFunction: 5, timeoutMs: 5000, profile: "test", maxShrinks: 1 })
    expect(report.functions.map((f) => [f.cases, f.shallower, f.shallowerReplies])).toEqual([[5, undefined, [{ of: "Far.look", depth: -1 }, { of: "Far.seek (its failure)", depth: -1 }, { of: "Far.at", depth: -1 }]]])
    expect(report.warnings).toContain(`${fn.key}: what Far.look gives is not compared with Node beyond 100000 parts or 200 levels of a value: only the smallest values of its type were drawn`)
  }, 120000)

  it("a case the oracle does not answer in time is re-run on fresh processes as an Effect case, and its verdict is the re-run's", async () => {
    const report = await runDrt({ functions: [activate(fixture)], codec, oracle: oracleOf("hang-once"), modules: MODULES, seed: SEED, casesPerFunction: 20, timeoutMs: 1000, profile: "test", maxShrinks: 10 })
    expect(report.harness).toEqual([])
    expect(report.divergences).toEqual([])
    expect(report.functions[0]!.outside).toEqual({})
    expect(report.functions[0]!.ok + report.functions[0]!.throw).toBe(20)
  }, 120000)

  it("a Node run that times out is re-run on fresh processes with the longer budget, as a plain case is (`timeout/<channel>`)", async () => {
    const slow: EffectFunction = {
      key: "v:slow.ts#slowOnce", module: "slow.ts", name: "slowOnce", kind: "function", exported: true, params: [NUM], result: NUM, throws: null, refused: null,
      modulePath: join(dir, "slow.ts"), mutatesParams: [], mutatesCaptures: false, async: false, effect: { success: NUM, failure: NEVER, ports: [] },
    }
    const report = await runDrt({ functions: [slow], codec, oracle: oracleOf("faithful"), modules: MODULES, seed: SEED, casesPerFunction: 10, timeoutMs: 1000, profile: "test", maxShrinks: 10 })
    expect(report.divergences).toEqual([])
    expect(report.harness).toEqual([])
    expect(report.functions[0]!.ok).toBe(10)
  }, 120000)

  it("an oracle answering `ok` to an Effect request is a harness failure", async () => {
    const report = await run(activate(fixture), "ok", 20)
    expect(report.verdict).toBe("fail")
    expect(report.totals.harness).toBeGreaterThan(0)
    expect(report.harness[0]!.detail).toContain("answered ok to an Effect function's request")
  }, 120000)
})

describe("T-P5-11: sampling an Effect case", () => {
  const fn = activate(fixture)

  it("samples one reply per port operation, never at a `never` channel; an Effect function with ports has inputs", () => {
    expect(casesFor(fn, 50)).toBe(50)
    expect(casesFor({ ...fn, params: [], effect: { ...EFFECT, ports: [] } }, 50)).toBe(1)
    // No parameter, but port replies to vary: as many cases as a function with parameters.
    expect(casesFor({ ...fn, params: [] }, 50)).toBe(50)
    const { effect: _dropped, ...plainFn } = fn
    expect(casesFor({ ...plainFn, params: [] }, 50)).toBe(1)
    const cases = generateCases(fn, SEED, 300, codec, undefined) as EffectCase[]
    expect(cases.every((c) => !c.illTyped && c.replies.length === 2 && c.replies.every((p) => p.length === 1))).toBe(true)
    const kinds = new Set(cases.flatMap((c) => c.replies.flat().map((r) => r.k)))
    expect([...kinds].sort()).toEqual(["die", "succeed"]) // both failure channels are `never`
    // A channel with values gets `fail` replies too.
    const both: DrtEffect = { ...EFFECT, ports: [{ key: "P", ops: [{ name: "get", params: [NUM], success: NUM, failure: STR }] }] }
    const sampled = fc.sample(effectCaseArbitrary(both, caseArbitrary(fn, codec, undefined), codec, undefined), { seed: SEED, numRuns: 300 })
    expect(new Set(sampled.map((s) => s.replies[0]![0]!.k))).toEqual(new Set(["succeed", "fail", "die"]))
  })

  it("Node runs the replies as one-reply stubs and binds no layer; the request carries them as defaults", () => {
    const c = crafted(fn, { k: "fail", value: "x" }, { k: "succeed", value: user(true) })
    // `fail` at a `never` channel has no form: the case is ill-typed (a generator defect), never sent as a value.
    expect(c.illTyped).toBe(true)
    const ok = crafted(fn, { k: "succeed", value: true }, { k: "succeed", value: user(true) })
    expect(ok.illTyped).toBe(false)
    const call = effectCall(fn, ok, codec)
    expect(call.services).toEqual({ layers: [], stubs: [{ key: "Audit", ops: { record: [{ k: "succeed", value: true }] } }, { key: "Database", ops: { findUser: [{ k: "succeed", value: user(true) }] } }] })
    expect(JSON.parse(ok.request)).toEqual({
      fn: fn.key,
      args: ["u1", { rec: [
        ["Audit", { rec: [["record", { rec: [["default", { rec: [["k", "succeed"], ["value", true]] }]] }]] }],
        ["Database", { rec: [["findUser", { rec: [["default", { rec: [["k", "succeed"], ["value", { rec: [["id", "u1"], ["name", "Ada"], ["active", true]] }]] }]] }]] }],
      ] }],
    })
  })

  it("a scripted reply or argument list the model cannot tell apart is outside the model, as such an argument is; a reply of an operation Node did not call is never judged", () => {
    const MAP: TsirType = { k: "map", key: NUM, value: NUM } as unknown as TsirType
    const effect: DrtEffect = { success: NUM, failure: NEVER, ports: [{ key: "P", ops: [{ name: "get", params: [MAP], success: MAP, failure: NEVER }] }] }
    const f: EffectFunction = { ...fn, params: [NUM], effect }
    const fractional = new Map([[0.5, 1], [1.5, 2]])
    const integral = new Map([[1, 1], [2, 2]])
    // The case's own `outside` judges the arguments only: a reply reaches the compared request only through a row.
    const outsideReply = makeEffectCase(f, { args: [1], replies: [[{ k: "succeed", value: fractional }]] }, 0, codec)
    expect(outsideReply.outside).toBeNull()
    expect(makeEffectCase({ ...f, params: [MAP] }, { args: [fractional], replies: [[{ k: "succeed", value: integral }]] }, 0, codec).outside).not.toBeNull()
    const inside = makeEffectCase(f, { args: [1], replies: [[{ k: "succeed", value: integral }]] }, 0, codec)
    expect(inside.outside).toBeNull()
    const row = (m: Map<number, number>) => [{ port: 0, op: 0, args: [codec.encode(m, MAP)] }]
    // A scripted argument list, and a scripted reply, the model cannot tell apart.
    expect(argumentCheckedScript(effect, inside, row(fractional), codec).outside).not.toBeNull()
    expect(argumentCheckedScript(effect, inside, row(integral), codec).outside).toBeNull()
    expect(argumentCheckedScript(effect, outsideReply, row(integral), codec).outside).toBe("outside: nonIntegral")
    // No call of the operation: no row, so its reply is not in the request and not judged.
    expect(argumentCheckedScript(effect, outsideReply, [], codec).outside).toBeNull()
    // A reply is judged at its own channel's type: a `fail` reply at the failure type `E` (here the number-keyed map).
    const failing: DrtEffect = { success: NUM, failure: NEVER, ports: [{ key: "P", ops: [{ name: "get", params: [NUM], success: NUM, failure: MAP }] }] }
    const failF: EffectFunction = { ...fn, params: [NUM], effect: failing }
    const failCase = (m: Map<number, number>) => makeEffectCase(failF, { args: [1], replies: [[{ k: "fail", value: m }]] }, 0, codec)
    expect(failCase(fractional).illTyped).toBe(false)
    const numRow = [{ port: 0, op: 0, args: [codec.encode(1, NUM)] }]
    expect(argumentCheckedScript(failing, failCase(fractional), numRow, codec).outside).toBe("outside: nonIntegral")
    expect(argumentCheckedScript(failing, failCase(integral), numRow, codec).outside).toBeNull()
  })

  /** `probe-map.ts#sizeOf(go)`: its port `P.get(1)` replies with a number-keyed map; Node calls it only when `go`. */
  const MAP_T: TsirType = { k: "map", key: NUM, value: NUM } as unknown as TsirType
  const sizeOfFn = (): EffectFunction => ({
    key: "v:probe-map.ts#sizeOf", module: "probe-map.ts", name: "sizeOf", kind: "function", exported: true, params: [BOOL], result: NUM, throws: null, refused: null,
    modulePath: join(dir, "probe-map.ts"), mutatesParams: [], mutatesCaptures: false, async: false,
    effect: { success: NUM, failure: NEVER, ports: [{ key: "P", ops: [{ name: "get", params: [NUM], success: MAP_T, failure: NEVER }] }] },
  })

  it("end to end: a reply the model cannot tell apart is outside when Node calls its operation, and agrees when Node does not", async () => {
    const f = sizeOfFn()
    const fractional = new Map([[0.5, 1], [1.5, 2]])
    const caseOf = (go: boolean) => makeEffectCase(f, { args: [go], replies: [[{ k: "succeed", value: fractional }]] }, 0, codec)
    const probe = openCaseProbe({ codec, timeoutMs: 5000, oracle: oracleOf("faithful") }, "per-module")
    try {
      expect((await probe.runCase(f, caseOf(true))).verdict).toEqual({ bucket: "outside", reason: "fail:input:nonIntegral" })
      expect((await probe.runCase(f, caseOf(false))).verdict).toEqual({ bucket: "agree", outcome: "success" })
    } finally {
      probe.close()
    }
  }, 120000)

  it("in the gate (runDrt, the chunk path): a called operation's reply the model cannot tell apart is outside, never harness; an uncalled one's agrees", async () => {
    const f = sizeOfFn()
    const n = 60
    // The gate's own cases (the function seed, sample i = run i): which ones carry a reply with two fractional keys.
    const cases = generateCases(f, functionSeed(SEED, f.key), n, codec, undefined) as EffectCase[]
    const fractional = (c: EffectCase) => c.replies[0]![0]!.k === "succeed" && codec.outside(c.replies[0]![0]!.payload, MAP_T) !== null
    const go = (c: EffectCase) => toJson(c.args[0]!) === true
    const called = cases.filter((c) => go(c) && fractional(c)).length
    const uncalled = cases.filter((c) => !go(c) && fractional(c)).length
    // The sample exercises both: an outside reply Node reads, and an outside reply of an operation Node never calls.
    expect(called).toBeGreaterThan(0)
    expect(uncalled).toBeGreaterThan(0)
    expect(cases.every((c) => c.outside === null)).toBe(true) // the argument (a boolean) is never outside
    const report = await run(f, "faithful", n)
    expect(report.harness).toEqual([])
    expect(report.divergences).toEqual([])
    const r = report.functions[0]!
    expect([r.cases, r.harness, r.divergences]).toEqual([n, 0, 0])
    // Exactly the called ones are outside; every other case (the uncalled outside replies included) agrees.
    expect(r.outside).toEqual({ "fail:input:nonIntegral": called })
    expect(r.ok + r.throw).toBe(n - called)
    expect(report.verdict).toBe("pass")
  }, 120000)

  it("the compared script is argument-checked: each operation's rows are exactly Node's calls (once each), and no default", () => {
    const c = crafted(fn, { k: "succeed", value: true }, { k: "die", value: "defect" })
    const calls = [{ port: 1, op: 0, args: [{ k: "str", value: "u1" }] as TslValue[] }, { port: 1, op: 0, args: [{ k: "str", value: "u1" }] as TslValue[] }]
    const { script, outside } = argumentCheckedScript(EFFECT, c, calls, codec)
    expect(outside).toBeNull()
    expect(script).toEqual({ rec: [
      ["Audit", { rec: [["record", { rec: [["replies", { arr: [] }]] }]] }],
      ["Database", { rec: [["findUser", { rec: [["replies", { arr: [{ rec: [["args", { arr: ["u1"] }], ["reply", { rec: [["k", "die"], ["defect", "defect"]] }]] }] }]] }]] }],
    ] })
  })
})

describe("T-P5-11: the Node capture and the classification of an Effect case", () => {
  const fn = activate(fixture)
  const c = crafted(fn, { k: "succeed", value: true }, { k: "succeed", value: user(true) })
  const exit = (x: Extract<EffectOutcome, { k: "exit" }>["exit"], over: Partial<Extract<EffectOutcome, { k: "exit" }>> = {}): EffectOutcome =>
    ({ k: "exit", exit: x, others: 0, portCalls: [{ key: "Database", op: "findUser", args: ["u1"] }], argsAfter: ["u1"], erased: [], ...over })
  const enc = (v: unknown, ty: TsirType) => codec.encode(v, ty)
  const lean = (line: unknown): LeanAnswer => parseLeanLine(JSON.stringify(line))

  it("captures each channel at its type, the port calls at their parameter types", () => {
    const success = captureEffect(fn, c, exit({ k: "success", value: user(true) }), codec)
    expect(success).toMatchObject({ k: "ran", channel: "success", node: { k: "ok", value: enc(user(true), USER_T) }, calls: [{ port: 1, op: 0, args: [{ k: "str", value: "u1" }] }] })
    expect(captureEffect(fn, c, exit({ k: "failure", error: "InactiveUser" }), codec)).toMatchObject({ k: "ran", channel: "failure", node: { k: "throw", value: { k: "str", value: "InactiveUser" } } })
    expect(captureEffect(fn, c, exit({ k: "defect", defect: { k: "value", value: "boom" } }), codec)).toMatchObject({ k: "ran", channel: "defect", node: { k: "throw", value: { k: "str", value: "boom" } } })
    expect(captureEffect(fn, c, exit({ k: "defect", defect: { k: "error", error: { ctor: "TypeError", name: "TypeError", message: "x" } } }), codec)).toMatchObject({ k: "ran", channel: "defect", node: { k: "error" } })
    // The success value is captured at `A`: a plain object with an extra own key is the record (T-P6-69: not held to its
    // keys), and a value outside `A` leaves the declared type.
    const wider = captureEffect(fn, c, exit({ k: "success", value: { ...user(true), extra: 1 } }), codec)
    expect(wider).toMatchObject({ k: "ran", channel: "success", node: { k: "ok", value: enc(user(true), USER_T), violations: [] } })
    expect(classifyEffect(fn, c, null, wider, parseLeanLine(JSON.stringify({ success: toJson(enc(user(true), USER_T)) })), codec)).toEqual({ bucket: "agree", outcome: "success" })
    expect(captureEffect(fn, c, exit({ k: "success", value: 7 }), codec)).toMatchObject({ k: "other", node: { k: "unencodable", what: "result" } })
    // A failure outside `E` leaves the declared type.
    expect(captureEffect(fn, c, exit({ k: "failure", error: "Other" }), codec)).toMatchObject({ k: "other", node: { k: "unencodable" } })
    expect(captureEffect(fn, c, { k: "threw", thrown: { k: "value", value: "early" }, argsAfter: ["u1"], erased: [] }, codec)).toMatchObject({ k: "ran", channel: "threw", node: { k: "throw" }, calls: [] })
  })

  it("an interruption, an empty cause and a runner cause are harness verdicts; a port argument outside its type is unencodable; further reasons and an erased port argument are violations", () => {
    for (const x of [{ k: "interrupt" }, { k: "empty" }] as const) expect(captureEffect(fn, c, exit(x), codec)).toMatchObject({ k: "other", node: { k: "harness" } })
    expect(captureEffect(fn, c, { k: "runner", cause: "async-effect", message: "needs an asynchronous boundary" }, codec)).toMatchObject({ k: "other", node: { k: "harness", message: "async-effect: needs an asynchronous boundary" } })
    expect(captureEffect(fn, c, exit({ k: "success", value: user(true) }, { portCalls: [{ key: "Database", op: "findUser", args: [7] }] }), codec)).toMatchObject({ k: "other", node: { k: "unencodable", message: expect.stringContaining("$port0.arg0") } })
    const twice = captureEffect(fn, c, exit({ k: "failure", error: "InactiveUser" }, { others: 1 }), codec)
    expect(twice.k === "ran" && twice.node.violations).toEqual(["the run's cause holds 1 further reason(s) after the one that decided its failure: the model's run ends at its first fault"])
    const erased = captureEffect(fn, c, exit({ k: "success", value: user(true) }, { erased: [{ path: "$port0.arg0", what: "instance", detail: "Box" }] }), codec)
    expect(erased.k === "ran" && erased.node.violations).toEqual(["$port0.arg0: an instance of Box (the model has plain values only)"])
    const node = erased as EffectNode
    expect(classifyEffect(fn, c, null, node, lean({ success: toJson(enc(user(true), USER_T)) }), codec)).toMatchObject({ bucket: "divergence", kind: "shape" })
  })

  it("a port call with more or fewer arguments than its operation declares leaves the declared types (unencodable), never silently trimmed", () => {
    for (const args of [["u1", "extra"], []]) {
      const got = captureEffect(fn, c, exit({ k: "success", value: user(true) }, { portCalls: [{ key: "Database", op: "findUser", args }] }), codec)
      expect(got).toMatchObject({ k: "other", node: { k: "unencodable", what: "result", message: `$port0: Database.findUser was called with ${args.length} argument(s); it declares 1` } })
    }
    expect(captureEffect(fn, c, exit({ k: "success", value: user(true) }, { portCalls: [{ key: "Database", op: "findUser", args: ["u1"] }] }), codec)).toMatchObject({ k: "ran" })
  })

  it("an erased fact under a port-call argument is judged against that call only: reported once, admitted by that call's parameter type", () => {
    const calls = [{ key: "Database", op: "findUser", args: ["u1"] }, { key: "Audit", op: "record", args: ["activated:Ada"] }]
    const once = captureEffect(fn, c, exit({ k: "success", value: user(true) }, { portCalls: calls, erased: [{ path: "$port1.arg0", what: "instance", detail: "Box" }] }), codec)
    expect(once.k === "ran" && once.node.violations).toEqual(["$port1.arg0: an instance of Box (the model has plain values only)"])
    // The second call's argument is a record the front end admits as a class's record; the first call's is a string.
    const recordPort: EffectFunction = { ...fn, effect: { ...EFFECT, ports: [EFFECT.ports[1]!, { key: "Audit", ops: [{ name: "record", params: [USER_T], success: BOOL, failure: NEVER }] }] } }
    const admitted = captureEffect(recordPort, c, exit({ k: "success", value: user(true) }, {
      portCalls: [{ key: "Database", op: "findUser", args: ["u1"] }, { key: "Audit", op: "record", args: [user(true)] }],
      erased: [{ path: "$port1.arg0", what: "instance", detail: "User" }],
    }), codec)
    expect(admitted).toMatchObject({ k: "ran", channel: "success", node: { violations: [] } })
  })

  it("an admitted class instance on the failure channel is read at the thrown position, typed at `E`: no violation", () => {
    const recordFailure: EffectFunction = { ...fn, effect: { ...EFFECT, failure: USER_T } }
    const got = captureEffect(recordFailure, c, exit({ k: "failure", error: user(false) }, { erased: [{ path: "$<failure>", what: "instance", detail: "User" }] }), codec)
    expect(got).toMatchObject({ k: "ran", channel: "failure", node: { k: "throw", value: enc(user(false), USER_T), violations: [] } })
    // An instance of another class there is still a violation, named at the thrown position.
    const other = captureEffect(recordFailure, c, exit({ k: "failure", error: user(false) }, { erased: [{ path: "$<failure>", what: "instance", detail: "Box" }] }), codec)
    expect(other.k === "ran" && other.node.violations).toEqual(["$<thrown>: an instance of Box (the model has plain values only)"])
  })

  it("an Effect Result/Option on a channel is captured at its declared type, as the oracle answers it: a tagged error inside a Result failure is the declared variant, never the record of its fields plus `_tag` (T-P5-18)", () => {
    // `v:apps/workflow-effect-rows.ts#resultRow`'s types: `Effect<Result<number, LookupError>>`, LookupError a tagged union.
    const LOOKUP = "t:apps/workflow-effect-rows.ts#LookupError" as TypeId
    const rec = (id: string): TsirTypeDecl => ({ k: "record", id, name: id.split("#")[1], exact: true, fields: [{ name: "key", type: NUM, optional: false }] }) as unknown as TsirTypeDecl
    const rowsCodec = valueCodec(typeTable([
      ...decls,
      rec("t:apps/workflow-effect-rows.ts#LookupErrorNotFound"),
      rec("t:apps/workflow-effect-rows.ts#LookupErrorTooLarge"),
      { k: "union", id: LOOKUP, name: "LookupError", tagField: "_tag", variants: [{ record: "t:apps/workflow-effect-rows.ts#LookupErrorNotFound", tag: "NotFound" }, { record: "t:apps/workflow-effect-rows.ts#LookupErrorTooLarge", tag: "TooLarge" }] } as unknown as TsirTypeDecl,
    ]))
    const result = (a: TsirType, e: TsirType): TsirType => ({ k: "lib", model: "pkg:effect/Result#Result", args: [a, e] }) as unknown as TsirType
    const option = (a: TsirType): TsirType => ({ k: "lib", model: "pkg:effect/Option#Option", args: [a] }) as unknown as TsirType
    const rows: EffectFunction = { ...fn, effect: { ...EFFECT, success: result(NUM, { k: "ref", decl: LOOKUP } as unknown as TsirType), failure: option(STR) } }
    const notFound = { rec: [["_tag", "Failure"], ["failure", { variant: ["NotFound", { rec: [["key", { int: "0" }]] }] }]] }
    // The runner's capture (T-P5-18): the Result as its tagged record, the tagged error inside it the record of its fields.
    const success = captureEffect(rows, c, exit({ k: "success", value: { _tag: "Failure", failure: { _tag: "NotFound", key: 0 } } }), rowsCodec)
    expect(success.k === "ran" && success.node.k === "ok" && toJson(success.node.value)).toEqual(notFound)
    expect(classifyEffect(rows, c, null, success, lean({ success: notFound }), rowsCodec)).toEqual({ bucket: "agree", outcome: "success" })
    // A tag the union does not declare is a value outside the declared type, never compared.
    expect(captureEffect(rows, c, exit({ k: "success", value: { _tag: "Failure", failure: { _tag: "Gone", key: 0 } } }), rowsCodec)).toMatchObject({ k: "other", node: { k: "unencodable", what: "result" } })
    expect(captureEffect(rows, c, exit({ k: "success", value: { _tag: "Success", success: 7 } }), rowsCodec)).toMatchObject({ k: "ran", node: { k: "ok", value: { k: "rec", fields: [["_tag", { k: "str", value: "Success" }], ["success", { k: "int", digits: "7" }]] } } })
    // The failure channel is encoded the same way, at `E`.
    const failure = captureEffect(rows, c, exit({ k: "failure", error: { _tag: "Some", value: "e" } }), rowsCodec)
    expect(failure.k === "ran" && failure.node.k === "throw" && toJson(failure.node.value)).toEqual({ rec: [["_tag", "Some"], ["value", "e"]] })
    expect(captureEffect(rows, c, exit({ k: "failure", error: { _tag: "Success", success: "e" } }), rowsCodec)).toMatchObject({ k: "other", node: { k: "unencodable", what: "thrown" } })
  })

  it("classifies channel by channel: the same channel compares values, two channels never agree, unscripted is a divergence, the model's own faults are outside", () => {
    const node = (x: Extract<EffectOutcome, { k: "exit" }>["exit"]) => captureEffect(fn, c, exit(x), codec)
    const ok = node({ k: "success", value: user(true) })
    const failure = node({ k: "failure", error: "InactiveUser" })
    const defect = node({ k: "defect", defect: { k: "value", value: "boom" } })
    const userJson = toJson(enc(user(true), USER_T))
    expect(classifyEffect(fn, c, null, ok, lean({ success: userJson }), codec)).toEqual({ bucket: "agree", outcome: "success" })
    expect(classifyEffect(fn, c, null, ok, lean({ success: toJson(enc(user(false), USER_T)) }), codec)).toMatchObject({ bucket: "divergence", kind: "success/success" })
    expect(classifyEffect(fn, c, null, failure, lean({ failure: "InactiveUser" }), codec)).toEqual({ bucket: "agree", outcome: "failure" })
    expect(classifyEffect(fn, c, null, defect, lean({ defect: "boom" }), codec)).toEqual({ bucket: "agree", outcome: "defect" })
    expect(classifyEffect(fn, c, null, defect, lean({ defect: "bang" }), codec)).toMatchObject({ bucket: "divergence", kind: "defect/defect" })
    // Either side swapped: a divergence naming both channels.
    expect(classifyEffect(fn, c, null, failure, lean({ defect: "InactiveUser" }), codec)).toMatchObject({ bucket: "divergence", kind: "failure/defect" })
    expect(classifyEffect(fn, c, null, defect, lean({ failure: "boom" }), codec)).toMatchObject({ bucket: "divergence", kind: "defect/failure" })
    expect(classifyEffect(fn, c, null, ok, lean({ failure: "InactiveUser" }), codec)).toMatchObject({ bucket: "divergence", kind: "success/failure" })
    expect(classifyEffect(fn, c, null, failure, lean({ throw: "InactiveUser" }), codec)).toMatchObject({ bucket: "divergence", kind: "failure/throw" })
    // A JavaScript Error defect agrees with the model's error record, as a thrown one does.
    const errorDefect = node({ k: "defect", defect: { k: "error", error: { ctor: "TypeError", native: "TypeError", ownKeys: [], name: "TypeError", message: "bad" } } })
    expect(classifyEffect(fn, c, null, errorDefect, lean({ defect: { rec: [["name", "TypeError"], ["message", "bad"]] } }), codec)).toEqual({ bucket: "agree", outcome: "defect" })
    expect(classifyEffect(fn, c, null, errorDefect, lean({ defect: { rec: [["name", "TypeError"], ["message", "worse"]] } }), codec)).toMatchObject({ bucket: "divergence", kind: "defect/defect" })
    // Unscripted: a divergence for a declared operation, a harness failure for an undeclared one.
    const call = (key: string, op: string) => ({ unscripted: { rec: [["key", key], ["op", op], ["args", { arr: ["x"] }]] } })
    expect(classifyEffect(fn, c, null, ok, lean(call("Audit", "record")), codec)).toMatchObject({ bucket: "divergence", kind: "unscripted" })
    expect(classifyEffect(fn, c, null, ok, lean(call("Audit", "erase")), codec)).toMatchObject({ bucket: "harness" })
    // The model's own faults are outside, never compared; Node's call stack is outside too.
    expect(classifyEffect(fn, c, null, ok, lean({ fail: "unsafeNumber" }), codec)).toEqual({ bucket: "outside", reason: "fail:unsafeNumber" })
    expect(classifyEffect(fn, c, null, ok, lean({ none: "external" }), codec)).toEqual({ bucket: "outside", reason: "none:external" })
    expect(classifyEffect(fn, c, null, { k: "other", node: { k: "stack" } }, lean({ success: userJson }), codec)).toEqual({ bucket: "outside", reason: "node-stack" })
    expect(classifyEffect(fn, c, null, { k: "other", node: { k: "size" } }, lean({ success: userJson }), codec)).toEqual({ bucket: "outside", reason: "node-size" })
    expect(classifyEffect(fn, c, null, { k: "other", node: { k: "timeout", ms: 5 } }, lean({ success: userJson }), codec)).toMatchObject({ bucket: "divergence", kind: "timeout/success" })
    // Without an answer of Node its port calls are not known: any call of the model is answered `unscripted`, and that
    // Node has no end is the difference. When Node did answer, whatever it was, the call is the difference (T-P6-408).
    const nodeEnds = { k: "other", node: { k: "timeout", ms: 5 } } as const
    expect(classifyEffect(fn, c, null, nodeEnds, lean(call("Audit", "record")), codec)).toEqual({ bucket: "divergence", kind: "timeout/unscripted", detail: `Node did not finish within 5 ms, so its port calls are not known; the model called Audit.record with {"arr":["x"]}` })
    expect(classifyEffect(fn, c, null, nodeEnds, lean(call("Audit", "erase")), codec)).toMatchObject({ bucket: "harness" })
    for (const answered of [failure, defect, node({ k: "success", value: 7 })]) expect(classifyEffect(fn, c, null, answered, lean(call("Audit", "record")), codec)).toMatchObject({ bucket: "divergence", kind: "unscripted" })
    // An oracle that stood still says nothing about the model.
    expect(classifyEffect(fn, c, null, ok, { k: "stuck", idleMs: 60000 }, codec)).toMatchObject({ bucket: "harness", detail: expect.stringContaining("stood still for 60000 ms") })
    // The codec and the oracle must agree on what is outside the model.
    expect(classifyEffect(fn, c, "outside: nonIntegral", ok, lean({ success: userJson }), codec)).toMatchObject({ bucket: "harness" })
    expect(classifyEffect(fn, c, null, ok, lean({ fail: "input:nonIntegral" }), codec)).toMatchObject({ bucket: "harness" })
    expect(classifyEffect(fn, c, "outside: nonIntegral", ok, lean({ fail: "input:nonIntegral" }), codec)).toEqual({ bucket: "outside", reason: "fail:input:nonIntegral" })
    // Answers that are not a run's: harness.
    expect(classifyEffect(fn, c, null, ok, lean({ ok: userJson }), codec)).toMatchObject({ bucket: "harness" })
    expect(classifyEffect(fn, c, null, ok, lean({ error: "arity" }), codec)).toMatchObject({ bucket: "harness" })
  })

  it("the plain comparator reads an Effect answer as a protocol mismatch; the answers parse strictly", () => {
    expect(classify({ k: "ok", value: { k: "undef" }, post: [], violations: [] }, lean({ success: { int: "1" } }), { result: NUM, throws: null, mutated: [] }, codec.types)).toMatchObject({ bucket: "harness" })
    expect(lean({ success: { int: "1" } })).toEqual({ k: "success", value: { k: "int", digits: "1" } })
    expect(lean({ unscripted: { rec: [] } })).toEqual({ k: "unscripted", call: { k: "rec", fields: [] } })
    expect(lean({ defect: { bad: 1 } })).toMatchObject({ k: "garbled" })
  })
})

describe("T-P6-408: an Effect function that is slow or has no end", () => {
  /** How a side treats a case first: it uses the processor for so many ms, or `null` for ever. */
  type Ways = readonly (number | null)[]
  /** A run of `activate` with a case for each way: the first seed that draws a different id for each. */
  const slowed = async ({ node, lean }: { readonly node?: Ways; readonly lean?: Ways }) => {
    const n = (node ?? lean)!.length
    const modulePath = join(dir, `slowed-${(node ?? []).join("-")}.ts`)
    const fn = activate(modulePath)
    let seed = 1
    const idsOf = (): unknown[] => generateCases(fn, functionSeed(seed, fn.key), n, codec, undefined).map((c) => codec.decode(c.args[0]!, STR))
    while (new Set(idsOf()).size < n) seed += 1
    const ids = idsOf()
    const table = (ways: Ways | undefined): string => JSON.stringify((ways ?? []).map((way, i) => [ids[i], way]))
    writeFileSync(modulePath, `import * as base from ${JSON.stringify(fixture)}
const ways = new Map<string, number | null>(${table(node)})
const used = (): number => { const { user, system } = process.threadCpuUsage(); return (user + system) / 1000 }
export const activate = (id: string) => {
  const way = ways.has(id) ? ways.get(id)! : 0
  for (const end = used() + (way ?? 0); way === null || used() < end; ) { /* uses the processor */ }
  return base.activate(id)
}
`)
    return runDrt({ functions: [fn], codec, oracle: oracleOf(`ways:${table(lean)}`), modules: MODULES, seed, casesPerFunction: n, timeoutMs: 400, profile: "test", maxShrinks: 3 })
  }

  it("Node slow before its port calls: the case has its second try and agrees, however many were slow before it", async () => {
    const report = await slowed({ node: [600, 600, 600, 160, 0] })
    expect(report.functions[0]).toMatchObject({ divergences: 0, harness: 0, outOfModel: 0 })
    expect(report.verdict).toBe("pass")
  }, 120000)

  it("Node without an end before its port calls: one divergence, `timeout/unscripted`, cut and counted as that of a plain declaration", async () => {
    const report = await slowed({ node: [null, null, null, null, 0, 160] })
    expect(report.functions[0]).toMatchObject({ divergences: 5, cutShort: 2, harness: 0 })
    expect(report.divergences.map((d) => [d.kind, d.status, d.occurrences])).toEqual([["timeout/unscripted", "confirmed", 5]])
    expect(report.divergences[0]!.detail).toContain("Node did not finish within 2400 ms, so its port calls are not known; the model called Database.findUser with ")
  }, 120000)

  it("the model without an end: after three confirmed cases the others have the short limit", async () => {
    const report = await slowed({ lean: [null, null, null, 160, 0] })
    expect(report.functions[0]).toMatchObject({ divergences: 0, outside: { "div?": 4 }, cutShort: 1 })
  }, 120000)

  it("the second try waits as long for an oracle that stands still as the first", async () => {
    const fn = activate(fixture)
    const c = crafted(fn, { k: "succeed", value: true }, { k: "succeed", value: user(true) })
    const probe = openCaseProbe({ codec, timeoutMs: 200, patienceMs: 300, oracle: oracleOf(`ways:[["u1","stop"]]`) }, "per-call")
    try {
      expect((await probe.runCase(fn, c)).verdict).toMatchObject({ bucket: "harness", detail: expect.stringContaining("stood still for 300 ms") })
    } finally {
      probe.close()
    }
  }, 20000)
})
