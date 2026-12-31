import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { runDrt } from "@ts-lean/drt"
import type { DrtOptions, DrtReport, OracleCommand } from "@ts-lean/drt"
import type { TsirModule } from "@ts-lean/tsir"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { corpusFunctions } from "../src/pipeline/drt-corpus.ts"
import { buildProgramOracle } from "../src/pipeline/oracle-build.ts"
import { recordings } from "../../translate/test/support/recorded-tsir.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean")

const recorded = recordings(import.meta.url)

/* T-P5-21 (EL-COMP-009 §7.6): the DRT gate, end to end, over an Effect computation whose port record has data
 * (non-function) fields. The fixture (`fixtures/effect-oracle-port-data/input.ts`) is extracted, translated and its
 * oracle BUILT by the real Lean toolchain; `runDrt` runs each function on Node (`TsRunner.runEffect`, the port bound by a
 * generated stub) and in the oracle (its pure `R` built from the services script). A required data field (`prefix`,
 * `limit`) takes a sampled value both sides read from the script; the optional `name` is absent on both sides. Every
 * function READS a data field, so the agreement is a comparison of what each side read: a proxy that changes the
 * scripted `prefix` on its way to the oracle turns `greet` into a confirmed divergence. */

const REPO = resolve(import.meta.dirname, "../../..")
const REL = "packages/cli/test/fixtures/effect-oracle-port-data/input.ts"
const SEED = 0x7e5021
const CASES = 80
const ENV = (globalThis as unknown as { readonly process: { readonly execPath: string } }).process

/** A proxy in front of the oracle that appends `~` to the scripted value of the `prefix` data field (only in requests for
 * `target`): the oracle then reads another value than Node's stub binds. */
const PROXY = String.raw`
import { spawn } from "node:child_process"
const [real, target] = process.argv.slice(2)
const child = spawn(real, [], { stdio: ["pipe", "inherit", "inherit"] })
const alter = (v) => {
  if (v === null || typeof v !== "object") return v
  if (Array.isArray(v)) return v.map(alter)
  if ("rec" in v) return { rec: v.rec.map(([k, x]) => [k, k === "prefix" && typeof x === "string" ? x + "~" : alter(x)]) }
  return v
}
let buf = ""
process.stdin.setEncoding("utf8")
process.stdin.on("data", (chunk) => {
  buf += chunk
  let nl
  while ((nl = buf.indexOf("\n")) >= 0) {
    let line = buf.slice(0, nl); buf = buf.slice(nl + 1)
    const req = JSON.parse(line)
    if (req.fn === target) { req.args[req.args.length - 1] = alter(req.args[req.args.length - 1]); line = JSON.stringify(req) }
    child.stdin.write(line + "\n")
  }
})
process.stdin.on("end", () => child.stdin.end())
child.on("exit", (code) => process.exit(code ?? 1))
`

let dir = ""
let module: TsirModule
let oracle: OracleCommand
afterAll(() => {
  if (dir !== "") rmSync(dir, { recursive: true, force: true })
})

beforeAll(async () => {
  const { program } = await recorded(`${REPO}/packages/cli/test/fixtures/effect-oracle-port-data/tsconfig.json`)
  module = program.modules.find((m) => m.path === REL) as TsirModule
  dir = mkdtempSync(join(tmpdir(), "tsl-effect-oracle-port-data-"))
  writeFileSync(join(dir, "proxy.mjs"), PROXY)
  const built = buildProgramOracle(processToolchain(resolveLake()), { modules: [module], repository: REPO }, dir)
  if ("unavailable" in built) throw new Error(built.unavailable)
  oracle = built
}, 900000)

const corpus = () => corpusFunctions([module], REPO, { effects: "run" })

async function run(names: readonly string[], via: DrtOptions["oracle"] = oracle): Promise<DrtReport> {
  const { functions, codec, literals } = corpus()
  const selected = functions.filter((f) => names.includes(f.name))
  expect(selected.map((f) => f.name).sort()).toEqual([...names].sort())
  return runDrt({
    functions: selected, codec, literals, oracle: via, modules: [{ path: REL, tsirHash: "0".repeat(64) }],
    seed: SEED, casesPerFunction: CASES, timeoutMs: 8000, profile: "test", maxShrinks: 30,
  })
}

describe("T-P5-21: the DRT gate runs an Effect computation whose port record has data fields", () => {
  it("the gate's view carries each port's data fields: required ones scripted, the optional one absent", () => {
    const greet = corpus().functions.find((f) => f.name === "greet")!
    expect(greet.refused).toBeNull()
    expect(greet.effect?.ports.map((p) => [p.key, p.ops.map((o) => o.name), (p.data ?? []).map((d) => [d.name, d.optional])])).toEqual([
      ["Greeter", ["lookup"], [["prefix", false], ["limit", false], ["name", true]]],
    ])
  })

  it("every function runs and agrees with Node: 0 divergences, 0 harness, and each sees more than one input", { timeout: 900000 }, async () => {
    const report = await run(["greet", "capped", "nameOr"])
    expect(report.notRun).toEqual([])
    expect(report.divergences).toEqual([])
    expect(report.totals.harness).toBe(0)
    expect(report.verdict).toBe("pass")
    for (const f of report.functions) {
      expect(f.ok + f.throw, f.key).toBeGreaterThan(CASES / 4)
      // `capped` takes no parameter and calls no operation: its only inputs are the sampled data fields.
      expect(f.distinctInputs, f.key).toBeGreaterThan(1)
    }
  })

  it("both sides read the scripted value: an oracle that reads another `prefix` is a confirmed divergence", { timeout: 900000 }, async () => {
    const target = `v:${REL}#greet`
    const report = await run(["greet"], { command: ENV.execPath, args: [join(dir, "proxy.mjs"), oracle.command, target], cwd: oracle.cwd })
    expect(report.verdict).toBe("fail")
    expect(report.divergences.map((d) => [d.key, d.kind, d.status])).toEqual([[target, "success/success", "confirmed"]])
    // The reported input is the case's: the argument, then the services script, whose port record carries the data
    // values the case sampled (the optional `name` is not in it).
    const script = report.divergences[0]!.input.at(-1) as { readonly rec: readonly (readonly [string, { readonly rec: readonly (readonly [string, unknown])[] }])[] }
    expect(script.rec.map(([key, port]) => [key, port.rec.map(([name]) => name)])).toEqual([["Greeter", ["lookup", "prefix", "limit"]]])
    const prefix = script.rec[0]![1].rec.find(([name]) => name === "prefix")![1]
    expect(typeof prefix === "string" || (typeof prefix === "object" && prefix !== null && "utf16" in prefix), JSON.stringify(prefix)).toBe(true)
  })
})
