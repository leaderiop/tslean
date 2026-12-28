import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { runDrt } from "@ts-lean/drt"
import type { DrtFunction, DrtOptions, DrtReport } from "@ts-lean/drt"
import { moduleHash } from "@ts-lean/tsir"
import { readTsirGoldens } from "../src/corpus.ts"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { CORPUS } from "../src/pipeline/layout.ts"
import { EFFECT_NOT_WIRED, buildOracle, corpusFunctions, isOracleCommand } from "../src/pipeline/drt-corpus.ts"
import { runDrtCommand } from "../src/commands/drt.ts"

/* T-P5-11: the DRT gate runs the corpus Effect functions against the real `tsl-oracle` (EL-COMP-009 §7.6). The gate's
 * view of the corpus (`corpusFunctions(…, { effects: "run" })`, what `ts-lean drt` takes) carries every answered Effect
 * entry's channels and ports; the run agrees on all of them; and the gate reports, with a confirmed divergence:
 *
 * - a swap of the failure and defect channels in the oracle's answers (a proxy in front of the real oracle);
 * - a swap of the failure and defect channels on the Node side (a module that runs the corpus function and swaps them);
 * - a model whose port calls are not Node's (a proxy that alters the scripted argument lists, so the real model's own
 *   calls are unscripted: the argument check of §7.6 Decision 2 on the real oracle). */

const REPO = resolve(import.meta.dirname, "../../..")
const ENV = (globalThis as unknown as { readonly process: { readonly execPath: string } }).process
const SEED = 0x5eed4051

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

const scopeModules = readTsirGoldens(join(REPO, CORPUS.goldens)).modules.filter((m) => m.path.startsWith(CORPUS.scopePrefix))
const MODULES: DrtOptions["modules"] = scopeModules.map((m) => ({ path: m.path as string, tsirHash: moduleHash(m) }))
const gate = corpusFunctions(scopeModules, join(REPO, CORPUS.sourceRoot), { effects: "run" })
const plain = corpusFunctions(scopeModules, join(REPO, CORPUS.sourceRoot))
const effects = gate.functions.filter((f) => f.effect !== undefined)
const pick = (key: string): DrtFunction => {
  const f = gate.functions.find((x) => x.key === key)
  if (f === undefined) throw new Error(`no corpus function ${key}`)
  return f
}
const CHECKOUT = "v:apps/payment-port.ts#checkout"
const ACTIVATE = "v:apps/service-port.ts#activate"
const LOOKUP_NAME = "v:apps/class-service-port.ts#lookupName"

/** A proxy in front of the real oracle. `swap` exchanges the `failure` and `defect` answers; `args` alters every string
 * of every scripted argument list of the request (the model's calls then match no row). Only requests for `target`. */
const PROXY = String.raw`
import { spawn } from "node:child_process"
const [real, mutation, target] = process.argv.slice(2)
const child = spawn(real, [], { stdio: ["pipe", "pipe", "inherit"] })
const pending = []
let inBuf = "", outBuf = ""
const alter = (v) => typeof v === "string" ? v + "~" : Array.isArray(v) ? v.map(alter) : v !== null && typeof v === "object" && "rec" in v ? { rec: v.rec.map(([k, x]) => [k, alter(x)]) } : v !== null && typeof v === "object" && "arr" in v ? { arr: v.arr.map(alter) } : v
const scriptArgs = (v) => {
  if (v === null || typeof v !== "object") return v
  if (Array.isArray(v)) return v.map(scriptArgs)
  if ("rec" in v) return { rec: v.rec.map(([k, x]) => [k, k === "args" ? alter(x) : scriptArgs(x)]) }
  if ("arr" in v) return { arr: v.arr.map(scriptArgs) }
  return v
}
process.stdin.setEncoding("utf8")
process.stdin.on("data", (chunk) => {
  inBuf += chunk
  let nl
  while ((nl = inBuf.indexOf("\n")) >= 0) {
    let line = inBuf.slice(0, nl); inBuf = inBuf.slice(nl + 1)
    const req = JSON.parse(line)
    const isTarget = req.fn === target
    if (isTarget && mutation === "args") { req.args[req.args.length - 1] = scriptArgs(req.args[req.args.length - 1]); line = JSON.stringify(req) }
    pending.push(isTarget)
    child.stdin.write(line + "\n")
  }
})
process.stdin.on("end", () => child.stdin.end())
const swap = (line) => line.startsWith('{"failure":') ? '{"defect":' + line.slice(11) : line.startsWith('{"defect":') ? '{"failure":' + line.slice(10) : line
child.stdout.setEncoding("utf8")
child.stdout.on("data", (chunk) => {
  outBuf += chunk
  let nl
  while ((nl = outBuf.indexOf("\n")) >= 0) {
    const line = outBuf.slice(0, nl); outBuf = outBuf.slice(nl + 1)
    process.stdout.write((pending.shift() && mutation === "swap" ? swap(line) : line) + "\n")
  }
})
child.on("close", (code) => process.exit(code ?? 1))
`

/** A module that runs a corpus Effect export and swaps its failure and defect channels (the Node-side mutant). */
const SWAPPED = (base: string, name: string, params: string): string => `import { Cause, Effect, Exit } from "effect"
import * as base from ${JSON.stringify(base)}
export const ${name} = (${params}) => Effect.flatMap(Effect.exit((base as any).${name}(${params.replace(/: [^,]+/g, "")})), (exit) => {
  if (Exit.isSuccess(exit)) return Effect.succeed(exit.value)
  const first = exit.cause.reasons[0]
  if (first !== undefined && Cause.isFailReason(first)) return Effect.die(first.error)
  if (first !== undefined && Cause.isDieReason(first)) return Effect.fail(first.defect)
  return Effect.failCause(exit.cause)
})
`

let ORACLE = ""
let dir: string
beforeAll(() => {
  const built = buildOracle(processToolchain(resolveLake()), REPO)
  if (!isOracleCommand(built)) throw new Error(built.detail)
  ORACLE = built.command
  dir = scratchDir("effect-gate-corpus-")
  writeFileSync(join(dir, "proxy.mjs"), PROXY)
  writeFileSync(join(dir, "checkout.ts"), SWAPPED(join(REPO, "fixtures/apps/payment-port.ts"), "checkout", "id: string, state: unknown, amount: number"))
}, 900000)
afterAll(() => {
  if (dir !== undefined) rmSync(dir, { recursive: true, force: true })
})

const options = (functions: DrtFunction[], oracle: DrtOptions["oracle"], cases = 40): DrtOptions => ({
  functions, codec: gate.codec, literals: gate.literals, oracle, modules: MODULES, seed: SEED, casesPerFunction: cases, timeoutMs: 5000, profile: "test", maxShrinks: 30,
})
const real = (): DrtOptions["oracle"] => ({ command: ORACLE, args: [], cwd: REPO })
const proxied = (mutation: string, target: string): DrtOptions["oracle"] => ({ command: ENV.execPath, args: [join(dir, "proxy.mjs"), ORACLE, mutation, target], cwd: REPO })
const kinds = (r: DrtReport, key: string) => r.divergences.filter((d) => d.key === key).map((d) => [d.kind, d.status])

describe("T-P5-11: the DRT gate runs the corpus Effect functions against the real oracle", () => {
  it("the gate's view carries every answered Effect entry; a plain-call view still lists it as not run", () => {
    expect(effects.map((f) => f.key)).toEqual(expect.arrayContaining([ACTIVATE, CHECKOUT, LOOKUP_NAME, "v:apps/workflow-effect-rows.ts#catchTagRow", "v:apps/ledger-service.ts#transfer"]))
    for (const f of effects) {
      expect(f.refused, f.key).toBeNull()
      expect(plain.functions.find((x) => x.key === f.key)?.refused, f.key).toBe(EFFECT_NOT_WIRED)
      expect(plain.functions.find((x) => x.key === f.key)?.effect, f.key).toBeUndefined()
    }
    expect(pick(ACTIVATE).effect?.ports.map((p) => p.key)).toEqual(["Audit", "Database"])
    // An Effect Option/Result on a channel is answered since T-P5-18 (EL-COMP-009 §7.6): the gate's view runs both rows,
    // their success at `Option<number>` / `Result<number, LookupError>`.
    for (const key of ["v:apps/workflow-effect-rows.ts#optionRow", "v:apps/workflow-effect-rows.ts#resultRow"]) {
      expect(pick(key).refused, key).toBeNull()
      expect(pick(key).effect?.success, key).toMatchObject({ k: "lib" })
    }
  })

  it("every corpus Effect function runs (none listed as not run but the class members) and agrees: the report is green", async () => {
    const report = await runDrt(options(effects, real()))
    expect(report.harness).toEqual([])
    expect(report.divergences).toEqual([])
    expect(report.verdict).toBe("pass")
    // The class members (a port's own static accessor) are not module exports; they run through the functions that use
    // them. T-P5-21: `SignatureHistory.signaturesFor` is answered now (its port's optional `name` is absent on both sides).
    expect(report.notRun.map((n) => n.key)).toEqual(["v:apps/class-service-port.ts#Directory.findUser", "v:apps/signature-history.ts#SignatureHistory.signaturesFor"])
    const run = new Map(report.functions.map((f) => [f.key, f]))
    for (const f of effects.filter((x) => !x.name.includes("."))) expect(run.get(f.key)?.cases, f.key).toBe(40)
    // The Option/Result rows (T-P5-18) agreed on their success, a `Result` failure holding the declared `LookupError`
    // variant on both sides.
    for (const key of ["v:apps/workflow-effect-rows.ts#optionRow", "v:apps/workflow-effect-rows.ts#resultRow"]) expect(run.get(key)!.ok, key).toBeGreaterThan(0)
    // The services ports ran on both channels: successes and failures or defects agreed.
    // T-P5-21: a port with an optional data field runs: `signatureCount` agreed on its successes and its failures.
    expect(run.get("v:apps/signature-history.ts#signatureCount")!.ok).toBeGreaterThan(0)
    for (const key of [ACTIVATE, CHECKOUT, LOOKUP_NAME]) {
      expect(run.get(key)!.ok, key).toBeGreaterThan(0)
      expect(run.get(key)!.throw, key).toBeGreaterThan(0)
    }
  }, 600000)

  it("`ts-lean drt` takes the gate's view: an Effect function is run, not listed under notRun", async () => {
    const out = join(dir, "drt-command")
    expect(await runDrtCommand(["--root", REPO, "--oracle", ORACLE, "--only", ACTIVATE, "--cases", "10", "--out", out])).toBe(0)
    const report = JSON.parse(readFileSync(join(out, "pr.json"), "utf8")) as DrtReport
    expect(report.functions.map((f) => [f.key, f.cases, f.divergences, f.harness])).toEqual([[ACTIVATE, 10, 0, 0]])
    expect(report.notRun).toEqual([])
  }, 600000)

  it("a swap of the failure and defect channels in the oracle's answers is a confirmed divergence", async () => {
    const report = await runDrt(options([pick(CHECKOUT), pick(ACTIVATE)], proxied("swap", CHECKOUT)))
    expect(report.verdict).toBe("fail")
    expect(kinds(report, CHECKOUT)).toContainEqual(["failure/defect", "confirmed"])
    expect(kinds(report, CHECKOUT)).toContainEqual(["defect/failure", "confirmed"])
    expect(kinds(report, ACTIVATE)).toEqual([])
  }, 600000)

  it("a swap of the failure and defect channels on the Node side is a confirmed divergence", async () => {
    const report = await runDrt(options([{ ...pick(CHECKOUT), modulePath: join(dir, "checkout.ts") }], real()))
    expect(report.verdict).toBe("fail")
    expect(kinds(report, CHECKOUT)).toContainEqual(["failure/defect", "confirmed"])
    expect(kinds(report, CHECKOUT)).toContainEqual(["defect/failure", "confirmed"])
  }, 600000)

  it("the real model's port calls are argument-checked: a script whose rows are not Node's calls is a confirmed `unscripted` divergence", async () => {
    const report = await runDrt(options([pick(LOOKUP_NAME)], proxied("args", LOOKUP_NAME)))
    expect(report.verdict).toBe("fail")
    expect(kinds(report, LOOKUP_NAME)).toEqual([["unscripted", "confirmed"]])
    expect(report.divergences[0]!.detail).toContain("the model called qadi/Directory.findUser with")
  }, 600000)
})
