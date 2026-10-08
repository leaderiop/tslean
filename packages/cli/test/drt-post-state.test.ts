import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { argsFromJson, openDifferentialProbe, runDrt } from "@ts-lean/drt"
import type { DrtFunction, DrtOptions, DrtReport, OracleCommand } from "@ts-lean/drt"
import { translate } from "@ts-lean/translate"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import type { LeanToolchain } from "../src/lean/index.ts"
import { PROJECT_LEAN_ROOT } from "../src/pipeline/layout.ts"
import { corpusFunctions } from "../src/pipeline/drt-corpus.ts"
import { buildProgramOracle } from "../src/pipeline/oracle-build.ts"
import { MODULE, PATH } from "./fixtures/drt-post-state/module.ts"

/* T-RUN-06 (C06.7, ADR-EL-012, ADR-EL-014): the DRT gate over backward-mode functions, end to end.
 *
 * The fixture program (`fixtures/drt-post-state/backward.ts`, with its synthetic TSIR in `module.ts`: the front end
 * admits no mutated parameter yet, T-P3-10) is translated and its oracle is BUILT (`buildProgramOracle`, T-RUN-04) by
 * the real Lean toolchain; `corpusFunctions` (T-PIPE-05) turns it into the functions DRT runs, and `runDrt` runs each on
 * 200 generated cases against the real TypeScript.
 *
 * (a) every function runs (none "not run"), with 0 divergences and 0 harness failures: the post-state of every mutated
 *     parameter agrees, on the return path and on the throw path;
 * (b) a SEEDED translation bug on the throw path (the throw carries the entry value of the parameter, not the mutated
 *     one) is a confirmed `post/throw` divergence with a shrunk minimal input;
 * (c) a SEEDED bug on the return path (the returned post-state is the entry value) is a confirmed `post/ok` divergence.
 *
 * The seeded variants are made here by rewriting one generated line of the module in the build workspace before Lake
 * compiles it; no committed file carries a bug. */

const REPO = resolve(import.meta.dirname, "../../..")
const FIXTURE = join(import.meta.dirname, "fixtures/drt-post-state")
const SEED = 0x5eed4061
const CASES = 200
const HASH = "0".repeat(64)

const scratch: string[] = []
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})

/** The module's generated Lean file, relative to a workspace. */
const MODULE_FILE = translate([MODULE], { root: PROJECT_LEAN_ROOT }).modules.get(PATH)!.file

/** `rewrite` applied to the text of `def <name> …` (up to the next blank line): it must change it (a seeded bug that
 * edits nothing would prove nothing). */
function inFunction(text: string, name: string, rewrite: (body: string) => string): string {
  const start = text.indexOf(`\ndef ${name} `)
  if (start < 0) throw new Error(`no generated def ${name}`)
  const end = text.indexOf("\n\n", start + 1)
  const body = text.slice(start, end < 0 ? text.length : end)
  const changed = rewrite(body)
  if (changed === body) throw new Error(`the seeded rewrite of ${name} changed nothing`)
  return text.slice(0, start) + changed + text.slice(start + body.length)
}

/** Translates and builds the fixture program's oracle; `patch` rewrites the generated module between the write and the
 * Lake build. */
function buildOracleOf(patch: ((moduleText: string) => string) | null): OracleCommand {
  const dir = mkdtempSync(join(tmpdir(), "tsl-drt-post-"))
  scratch.push(dir)
  const real = processToolchain(resolveLake())
  const tc: LeanToolchain = patch === null ? real : {
    id: real.id,
    elaborate: (workspace, program) => real.elaborate(workspace, program),
    version: (workspace) => real.version(workspace),
    build: (workspace, targets) => {
      const file = join(workspace, MODULE_FILE)
      writeFileSync(file, patch(readFileSync(file, "utf8")))
      return real.build(workspace, targets)
    },
  }
  const built = buildProgramOracle(tc, { modules: [MODULE], repository: REPO }, dir)
  if ("unavailable" in built) throw new Error(built.unavailable)
  return built
}

const corpus = corpusFunctions([MODULE], FIXTURE)
const fnOf = (name: string): DrtFunction => corpus.functions.find((f) => f.name === name)!
const options = (oracle: OracleCommand, functions: readonly DrtFunction[]): DrtOptions => ({
  functions, codec: corpus.codec, literals: corpus.literals, oracle, modules: [{ path: PATH, tsirHash: HASH }],
  seed: SEED, casesPerFunction: CASES, timeoutMs: 8000, profile: "test", maxShrinks: 60,
})

/** Re-run a reported minimal input on fresh processes: it must diverge with the same kind. */
async function rerunMinimal(report: DrtReport, fn: DrtFunction, oracle: OracleCommand): Promise<string> {
  const d = report.divergences.find((x) => x.key === fn.key)!
  const args = argsFromJson(d.minimal!.input)
  const c = { index: 0, args, request: JSON.stringify({ fn: fn.key, args: d.minimal!.input }), illTyped: false, illTypedReason: null, outside: null }
  const probe = openDifferentialProbe({ codec: corpus.codec, timeoutMs: 8000, oracle }, "per-call")
  try {
    const { verdict } = await probe.runCase(fn, c)
    return verdict!.bucket === "divergence" ? verdict!.kind : verdict!.bucket
  } finally {
    probe.close()
  }
}

const BACKWARD = ["bump", "bumpGuarded", "drain", "setLevel"] as const

describe("the fixture program as DRT sees it", () => {
  it("the declared-mutated parameters of the effect summary are exactly the oracle entries' post-state positions", () => {
    const table = translate([MODULE], { root: PROJECT_LEAN_ROOT }).oracle
    expect(corpus.functions.map((f) => f.name).sort()).toEqual(["bump", "bumpGuarded", "drain", "peek", "setLevel", "useBump"])
    for (const f of corpus.functions) {
      const entry = table.find((e) => e.key === f.key)!
      expect(entry.refused, f.name).toBeNull()
      expect(f.mutatesParams, f.name).toEqual(entry.post)
    }
    expect(fnOf("drain").mutatesParams).toEqual([0, 1])
    expect(fnOf("bumpGuarded").mutatesParams).toEqual([0])
    expect(fnOf("peek").mutatesParams).toEqual([])
    expect(fnOf("useBump").mutatesParams).toEqual([])
  })
})

describe("DRT runs backward-mode functions and compares result and post-state (T-RUN-06)", () => {
  let oracle: OracleCommand
  beforeAll(() => {
    oracle = buildOracleOf(null)
  }, 900000)

  it("(a) agreement: every function runs, with 0 divergences and 0 harness failures; both paths are exercised", async () => {
    const report = await runDrt(options(oracle, corpus.functions))
    expect(report.notRun).toEqual([])
    expect(report.divergences).toEqual([])
    expect(report.harness).toEqual([])
    expect(report.verdict).toBe("pass")
    const byName = new Map(report.functions.map((f) => [f.key.slice(f.key.indexOf("#") + 1), f]))
    for (const name of BACKWARD) {
      const f = byName.get(name)!
      expect(f.cases, name).toBe(CASES)
      expect(f.ok + f.throw, `${name}: cases compared`).toBeGreaterThan(CASES / 4)
    }
    // The throw path is compared: `bumpGuarded` throws on a share of the cases and its post-state agrees there too.
    expect(byName.get("bumpGuarded")!.throw).toBeGreaterThan(5)
    expect(byName.get("bumpGuarded")!.ok).toBeGreaterThan(5)
    // The forward declarations of the same program are unchanged: compared on the result alone.
    expect(byName.get("peek")!.ok).toBeGreaterThan(CASES / 4)
    expect(byName.get("useBump")!).toMatchObject({ cases: 1, ok: 1 })
    expect(report.totals.harness + report.totals.divergences + report.totals.flaky).toBe(0)
  }, 600000)

  it("the differential probe (T-RUN-03) carries the post comparison through `classify`: no new ProbeRun field, on both paths", async () => {
    const probe = openDifferentialProbe({ codec: corpus.codec, timeoutMs: 8000, oracle }, "per-call")
    try {
      const rec = (n: number) => ({ k: "rec", fields: [["n", { k: "int", digits: String(n) }]] })
      const returned = await probe.run(fnOf("bump"), [{ n: 41 }])
      expect(Object.keys(returned).sort()).toEqual(["faults", "lean", "node", "request", "ts", "unsolicited", "verdict"])
      expect(returned.node).toMatchObject({ k: "ok", post: [rec(42)] })
      expect(returned.lean).toMatchObject({ k: "answered", answer: { k: "ok", post: [rec(42)] } })
      expect(returned.verdict).toEqual({ bucket: "agree", outcome: "ok" })
      // The throw path: the limit is below the incremented counter.
      const thrown = await probe.run(fnOf("bumpGuarded"), [{ n: 9 }, 3])
      expect(thrown.node).toMatchObject({ k: "throw", post: [rec(10)] })
      expect(thrown.lean).toMatchObject({ k: "answered", answer: { k: "throw", post: [rec(10)] } })
      expect(thrown.verdict).toEqual({ bucket: "agree", outcome: "throw" })
    } finally {
      probe.close()
    }
  }, 120000)

  it("the blind-spot entry says what is and is not compared", async () => {
    const report = await runDrt(options(oracle, [fnOf("useBump")]))
    expect(report.blindSpots.some((b) => b.startsWith("post-state is compared only for the parameters the effect summary declares mutated"))).toBe(true)
    expect(report.blindSpots.some((b) => b.includes("the translator refuses it today"))).toBe(false)
  }, 120000)

  it("an oracle that answers no post-state for a declared-mutated function is a harness failure, never agreement", async () => {
    // The harness declares `peek`'s parameter mutated, but the generated oracle (a forward entry) answers `ok`.
    const lying = { ...fnOf("peek"), mutatesParams: [0] }
    const report = await runDrt(options(oracle, [lying]))
    expect(report.verdict).toBe("fail")
    expect(report.totals.agree).toBe(0)
    expect(report.harness.length).toBeGreaterThan(0)
    expect(report.harness[0]!.detail).toContain("answered no post-state for a declaration with declared-mutated parameters ($arg0)")
  }, 120000)

  it("an oracle that answers a post-state for a function the harness does not declare mutated is a harness failure", async () => {
    const hiding = { ...fnOf("bump"), mutatesParams: [] as number[] }
    const report = await runDrt(options(oracle, [hiding]))
    expect(report.verdict).toBe("fail")
    expect(report.totals.agree).toBe(0)
    expect(report.harness[0]!.detail).toContain("no declared-mutated parameter")
  }, 120000)
})

describe("a seeded post-state bug is caught and shrunk (T-RUN-06)", () => {
  it("(b) the throw path drops the write-back (`throwJs (e, entryP)` for `throwJs (e, currentP)`): a confirmed post/throw divergence with a minimal input", async () => {
    const oracle = buildOracleOf((text) => inFunction(text, "bumpGuarded", (body) =>
      body.replace("    let mut c := c", "    let entry_c := c\n    let mut c := c").replace(/(throwJs \(.*), c\)$/m, "$1, entry_c)")))
    const fn = fnOf("bumpGuarded")
    const report = await runDrt(options(oracle, corpus.functions))
    expect(report.verdict).toBe("fail")
    // Only the seeded function diverges, and only on the throw path: the return path of the same function agrees.
    expect(report.divergences.map((d) => [d.key.slice(d.key.indexOf("#") + 1), d.kind, d.status])).toEqual([["bumpGuarded", "post/throw", "confirmed"]])
    const d = report.divergences[0]!
    expect(d.detail).toMatch(/^post-state \$arg0\.n: number /)
    expect(d.minimal).not.toBeNull()
    expect(d.minimal!.detail).toMatch(/^post-state \$arg0\.n: /)
    expect(d.minimal!.node).toMatch(/^throw "limit" post \[/)
    expect(d.minimal!.lean).toMatch(/^\{"throwPost":\["limit",\[/)
    // Shrunk: no larger than the first failing input, and it still diverges when re-run on fresh processes.
    expect(JSON.stringify(d.minimal!.input).length).toBeLessThanOrEqual(JSON.stringify(d.input).length)
    expect(d.minimal!.shrinks).toBeGreaterThanOrEqual(0)
    expect(await rerunMinimal(report, fn, oracle)).toBe("post/throw")
    expect(d.replay).toContain(`--seed ${SEED}`)
    expect(report.totals.divergences).toBeGreaterThan(0)
  }, 900000)

  it("(c) the returned post-state is the entry value: a confirmed post/ok divergence", async () => {
    const oracle = buildOracleOf((text) => inFunction(text, "bump", (body) =>
      body.replace("    let mut c := c", "    let entry_c := c\n    let mut c := c").replace("return (c.n, c)", "return (c.n, entry_c)")))
    const fn = fnOf("bump")
    const report = await runDrt(options(oracle, corpus.functions))
    expect(report.verdict).toBe("fail")
    // `useBump` calls `bump` and reads its caller's variable back: the stale post-state reaches the caller, so its RESULT
    // diverges too (ok/ok). Nothing else does.
    expect(report.divergences.map((d) => [d.key.slice(d.key.indexOf("#") + 1), d.kind, d.status])).toEqual([["bump", "post/ok", "confirmed"], ["useBump", "ok/ok", "confirmed"]])
    const d = report.divergences.find((x) => x.key.endsWith("#bump"))!
    // The result is right (the divergence is only the post-state), so the value comparison did not fire first.
    expect(d.detail).toMatch(/^post-state \$arg0\.n: number /)
    expect(d.minimal).not.toBeNull()
    expect(d.minimal!.node).toMatch(/^ok .* post \[/)
    expect(d.minimal!.lean).toMatch(/^\{"okPost":\[/)
    expect(JSON.stringify(d.minimal!.input).length).toBeLessThanOrEqual(JSON.stringify(d.input).length)
    expect(await rerunMinimal(report, fn, oracle)).toBe("post/ok")
    // The probe (replay, confirmation) reports the same post divergence, with the same fields as for an agreement.
    const probe = openDifferentialProbe({ codec: corpus.codec, timeoutMs: 8000, oracle }, "per-call")
    try {
      const run = await probe.run(fn, [{ n: 41 }])
      expect(run.verdict).toMatchObject({ bucket: "divergence", kind: "post/ok" })
      expect(Object.keys(run).sort()).toEqual(["faults", "lean", "node", "request", "ts", "unsolicited", "verdict"])
    } finally {
      probe.close()
    }
  }, 900000)
})
