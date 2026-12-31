import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import type { ValueCodec } from "@ts-lean/tsir"
import { fromJson, toJson } from "@ts-lean/tsir"
import { translate } from "../src/translation.ts"
import type { OracleEntry } from "../src/oracle.ts"
import { leanBuild, moduleText } from "./support/lean-probe.ts"
import { Oracle, REPO, SEED, classify, contextOf, leanOutcome, nodeOutcome, settleDivergent, watched } from "./support/oracle-process.ts"
import type { Outcome } from "./support/oracle-process.ts"
import { openTsRunner } from "../../drt/src/tsrunner.ts"
import type { TsOutcome } from "../../drt/src/tsrunner.ts"
import { DEFAULT_LEAN_ROOT, moduleNamespace } from "../src/lean-names.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { fractions } from "../../../tests/support/random.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean")

const recorded = recordings(import.meta.url)

/* T-P4-02, the native fixture oracle: part 3 of `oracle.test.ts`, a file of its own since T-P6-119. */

const FIXTURE = "packages/translate/test/fixtures/oracle/input.ts"
const key = (name: string) => `v:${FIXTURE}#${name}`

describe("native fixture oracle: thrown values, divergence, known disagreements (T-P4-02)", () => {
  let dir: string
  let oracle: Oracle
  let exports: Record<string, unknown>
  let table: readonly OracleEntry[]
  let codec: ValueCodec

  beforeAll(async () => {
    const { program } = await recorded("packages/translate/test/fixtures/oracle/tsconfig.json")
    const mod = program.modules.find((m) => m.path === FIXTURE)!
    const translation = translate([mod], { root: DEFAULT_LEAN_ROOT })
    table = translation.oracle
    codec = contextOf([mod])
    const file = (rel: string): string => translation.files[`${DEFAULT_LEAN_ROOT}/${rel}`]!
    const noImports = (t: string) => t.split("\n").filter((l) => !l.startsWith("import ")).join("\n")
    // A throwaway Lake package that requires this repository: the fixture
    // compiles to a NATIVE executable against the repository's own TsLean build.
    dir = mkdtempSync(join(tmpdir(), "tsl-oracle-probe-"))
    writeFileSync(join(dir, "lean-toolchain"), readFileSync(join(REPO, "lean-toolchain"), "utf8"))
    writeFileSync(join(dir, "lakefile.toml"), `name = "probe"\n\n[[require]]\nname = "effect-lean"\npath = ${JSON.stringify(REPO)}\n\n[[lean_exe]]\nname = "probe"\nroot = "Probe"\n`)
    writeFileSync(join(dir, "Probe.lean"), [
      "import TsLean", "import TsLean.Value", "import TsLean.Oracle", "open TsLean",
      noImports(file("Shapes.lean")), noImports(file("External.lean")), ...moduleText(mod), noImports(file(`${moduleNamespace(mod.path).split(".").join("/")}/Oracle.lean`)), noImports(file("Oracle.lean")), "",
    ].join("\n"))
    const build = leanBuild(dir, ["probe"], 900000)
    expect(build.status, build.output).toBe(0)
    oracle = new Oracle(join(dir, ".lake/build/bin/probe"), [], dir)
    exports = (await import(pathToFileURL(join(REPO, FIXTURE)).href)) as Record<string, unknown>
  }, 900000)
  afterAll(() => {
    for (const w of watched.splice(0)) w.child.kill("SIGKILL")
    oracle?.close()
    if (dir !== undefined) rmSync(dir, { recursive: true, force: true })
  })

  /** Lean's outcome: a fixed `ms` (a request known to diverge), or the budgeted ask (T-TRK-03):
   * `expectTimeout` when Node diverged too, so a timeout is the expected outcome and is not retried. */
  const run = async (name: string, args: readonly unknown[], how: number | { readonly expectTimeout: boolean } = { expectTimeout: false }) => {
    const entry = table.find((e) => e.key === key(name))!
    const request = { fn: entry.key, args }
    const lean = leanOutcome(typeof how === "number" ? await oracle.ask(request, how) : await oracle.askBudgeted(request, how.expectTimeout))
    const values = args.map((a) => fromJson(a))
    return { entry, lean, values }
  }
  /** Node through the T-P4-04 runner (worker isolation, per-call timeout):
   * the real TS module, a divergent call reports `timeout`. */
  const viaRunner = (outcome: TsOutcome, entry: OracleEntry): Outcome => {
    try {
      return mapRunner(outcome, entry)
    } catch (failure) {
      return { k: "error", message: `result outside the model: ${failure instanceof Error ? failure.message : String(failure)}` }
    }
  }
  const mapRunner = (outcome: TsOutcome, entry: OracleEntry): Outcome => {
    switch (outcome.k) {
      case "returned": return { k: "ok", v: toJson(codec.encode(outcome.value, entry.result)) }
      case "threw": {
        const thrownType = entry.throws === null || entry.throws === "opaque" ? null : entry.throws
        // An Error carries no model state: its message is the observable content (EL-COMP-009 §5).
        if (outcome.thrown.k === "error") return { k: "throw", v: toJson({ k: "str", value: outcome.thrown.error.message }) }
        return { k: "throw", v: toJson(thrownType === null ? codec.encodeUntyped(outcome.thrown.value) : codec.encode(outcome.thrown.value, thrownType)) }
      }
      case "stack": return { k: "nodeStack" }
      case "timeout": return { k: "timeout" }
      case "runner": return { k: "error", message: outcome.message }
    }
  }
  const compare = async (name: string, args: readonly unknown[]) => {
    const entry = table.find((e) => e.key === key(name))!
    const values = args.map((a) => fromJson(a))
    // Node first: when it diverges (the runner times out) the oracle's timeout is the expected outcome (no retry).
    const runner = openTsRunner(join(REPO, FIXTURE), { timeoutMs: 3000, isolation: "per-call" })
    let node: Outcome
    try {
      const [outcome] = await runner.run([{ exportName: entry.exportName, kind: "function", async: false, args: values.map((v, i) => codec.decode(v, entry.params[i]!)) }])
      node = viaRunner(outcome!, entry)
    } finally {
      runner.close()
    }
    const { lean } = await run(name, args, { expectTimeout: node.k === "timeout" })
    return { lean, node, verdict: classify(node, lean) }
  }
  /** Node in-process: an engine stack overflow is visible as a RangeError. */
  const compareInProcess = async (name: string, args: readonly unknown[]) => {
    const { entry, lean, values } = await run(name, args)
    const node = await nodeOutcome(exports, entry, values, codec)
    return { lean, node, verdict: classify(node, lean) }
  }

  it("encodes a thrown record faithfully and agrees with Node's thrown value", async () => {
    const denied = { rec: [["_tag", "Denied"], ["reason", "division by zero"]] }
    expect(await compare("checkedDiv", [{ int: "4" }, { int: "0" }])).toEqual({ lean: { k: "throw", v: denied }, node: { k: "throw", v: denied }, verdict: "agree" })
    // `-0 === 0` in JS; the model folds `-0` to `int 0`: both throw.
    expect((await compare("checkedDiv", [{ int: "4" }, { negZero: true }])).verdict).toBe("agree")
    // 3 / 2 = 1.5 on both sides; Lean writes the exact value of the double.
    expect(await compare("checkedDiv", [{ int: "3" }, { int: "2" }])).toMatchObject({ lean: { k: "ok", v: { frac: "15e-1" } }, node: { k: "ok", v: { frac: "1.5" } }, verdict: "agree" })
  }, 60000)

  it("an unmodelled external's compiled default is `none`: reported, never a value, outside the model (T-P2-26 moved it here)", async () => {
    expect(table.find((e) => e.key === key("safeOrZero"))).toMatchObject({ reachesExternal: true, refused: null })
    for (const arg of [{ int: "3" }, "NaN"]) {
      const { lean, node, verdict } = await compare("safeOrZero", [arg])
      expect(lean).toEqual({ k: "none", reason: "external" })
      expect(node.k).toBe("ok")
      expect(verdict).toBe("outside:none:external")
    }
  }, 60000)

  it("reports model failures and NaN paths as outcomes, never as values", async () => {
    expect(await compare("half", [{ frac: "0.5" }])).toMatchObject({ lean: { k: "fail", reason: "nonIntegral" }, verdict: "outside:fail:nonIntegral" })
    expect(await compare("half", [{ int: "4" }])).toMatchObject({ lean: { k: "ok", v: { int: "2" } }, verdict: "agree" })
    expect(await compare("isNaNSelf", ["NaN"])).toMatchObject({ lean: { k: "ok", v: true }, verdict: "agree" })
    expect(await compare("isNaNSelf", ["+Inf"])).toMatchObject({ lean: { k: "ok", v: false }, verdict: "agree" })
    expect(await compare("sumTo", [{ frac: "0.5" }])).toMatchObject({ lean: { k: "fail", reason: "nonIntegral" } })
  }, 60000)

  it("runs partial_fixpoint recursion natively; Node's stack limit is outside the model", async () => {
    expect(await compare("sumTo", [{ int: "100" }])).toMatchObject({ lean: { k: "ok", v: { int: "5050" } }, verdict: "agree" })
    // 10^5 frames: the native Lean oracle answers; Node exhausts its stack
    // (a RangeError is an engine limit, not ECMAScript semantics).
    const deep = await compareInProcess("sumTo", [{ int: "100000" }])
    expect(deep.lean).toEqual({ k: "ok", v: { int: "5000050000" } })
    expect(["agree", "outside:node-stack"]).toContain(deep.verdict)
  }, 60000)

  it("a known-divergent partial_fixpoint times out (div?); the process stays alive", async () => {
    const { lean } = await run("spin", [{ int: "1" }], 3000)
    expect(lean).toEqual({ k: "timeout" })
    expect(oracle.exited).toBe(false)
  }, 30000)

  it("loops agree with Node; a divergent loop is a timeout, never a value (T-P2-32)", async () => {
    // Before T-P2-32 the emitted Lean replaced the `while` with a comment:
    // `sumBelow(4)` answered 0 (TS: 6) and `forever(1)` answered 1 (TS
    // diverges). A FRESH process: the one above is still spinning.
    oracle.close()
    oracle = new Oracle(join(dir, ".lake/build/bin/probe"), [], dir)
    for (const name of ["sumBelow", "forever", "breakContinue", "firstAbove"]) expect(table.find((e) => e.key === key(name))!.refused).toBeNull()
    expect(await compare("sumBelow", [{ int: "4" }])).toMatchObject({ lean: { k: "ok", v: { int: "6" } }, node: { k: "ok", v: { int: "6" } }, verdict: "agree" })
    // NaN never enters the loop: both return NaN.
    expect(await compare("forever", ["NaN"])).toMatchObject({ verdict: "agree" })
    // A fraction in the loop test: the model fails instead of guessing.
    expect(await compare("sumBelow", [{ frac: "0.5" }])).toMatchObject({ lean: { k: "fail", reason: "nonIntegral" }, verdict: "outside:fail:nonIntegral" })
    // A seeded differential over the loop functions (seed logged): agreement,
    // or a timeout on BOTH sides for the inputs where the JS loop never ends.
    const rand = fractions(SEED)
    const ints = Array.from({ length: 12 }, () => Math.floor(rand() * 25) - 6)
    console.log(`loop oracle seed: ${SEED}, inputs ${JSON.stringify(ints)}`)
    for (const n of ints) {
      for (const [name, args] of [["sumBelow", [n]], ["breakContinue", [n]], ["firstAbove", [n, 20]]] as const) {
        const outcome = await compare(name, args.map((a) => ({ int: String(a) })))
        if (outcome.lean.k === "timeout") {
          // Restart: the timed-out request leaves the process spinning (EL-COMP-009 §7).
          oracle.close()
          oracle = new Oracle(join(dir, ".lake/build/bin/probe"), [], dir)
          expect(outcome.node, `${name}(${JSON.stringify(args)})`).toEqual({ k: "timeout" })
        } else if (outcome.lean.k === "fail") {
          // Doubling a negative number leaves the safe integers (JS reaches
          // -Infinity and then loops forever): the model stops there.
          expect([name, outcome.lean.reason, outcome.node.k], `${name}(${JSON.stringify(args)})`).toEqual(["firstAbove", "unsafeNumber", "timeout"])
        } else {
          expect(outcome.verdict, `${name}(${JSON.stringify(args)})`).toBe("agree")
        }
      }
    }
    // `forever(1)` diverges in TS (the runner times out) and in the model:
    // the oracle's request times out (div?), never answers a value.
    const div = await compare("forever", [{ int: "1" }])
    expect(div).toMatchObject({ lean: { k: "timeout" }, node: { k: "timeout" }, verdict: "outside:div?" })
    oracle.close()
    oracle = new Oracle(join(dir, ".lake/build/bin/probe"), [], dir)
    // `firstAbove(0, 20)`: 0 * 2 = 0 forever.
    expect(await compare("firstAbove", [{ int: "0" }, { int: "20" }])).toMatchObject({ lean: { k: "timeout" }, node: { k: "timeout" } })
  }, 300000)

  it("`++`/`--`, compound assignment, `continue outer` and case jumps agree with Node (T-P0-52)", async () => {
    oracle.close()
    oracle = new Oracle(join(dir, ".lake/build/bin/probe"), [], dir)
    const names = ["sumUpTo", "stepDown", "compound", "bump", "skipRows", "caseJumps"] as const
    for (const name of names) expect(table.find((e) => e.key === key(name))!.refused).toBeNull()
    // A seeded differential (seed logged): small integers, and the values
    // where `++`/`*=`/`%=` leave the integers (NaN, ±Infinity, a fraction).
    const rand = fractions(SEED ^ 0x52)
    const ints = Array.from({ length: 16 }, () => Math.floor(rand() * 21) - 5)
    console.log(`T-P0-52 oracle seed: ${SEED ^ 0x52}, inputs ${JSON.stringify(ints)}`)
    const specials: readonly unknown[] = ["NaN", "+Inf", "-Inf", { negZero: true }, { frac: "0.5" }, { frac: "-2.5" }]
    const verdicts = new Map<string, number>()
    for (const name of names) {
      for (const arg of [...ints.map((n) => ({ int: String(n) })), ...specials]) {
        const outcome = await compare(name, [arg])
        verdicts.set(outcome.verdict, (verdicts.get(outcome.verdict) ?? 0) + 1)
        if (outcome.lean.k === "timeout") {
          // `i < Infinity` never fails (JS: `i++` stops changing at 2^53):
          // both sides diverge. Restart (EL-COMP-009 §7).
          oracle.close()
          oracle = new Oracle(join(dir, ".lake/build/bin/probe"), [], dir)
          expect(outcome.node, `${name}(${JSON.stringify(arg)})`).toEqual({ k: "timeout" })
          continue
        }
        // Agreement, or a model failure where JavaScript computes with a
        // fraction, and the model does not: never a wrong value.
        const ok = outcome.verdict === "agree" || outcome.verdict === "outside:fail:nonIntegral"
        expect(ok, `${name}(${JSON.stringify(arg)}): ${JSON.stringify(outcome)}`).toBe(true)
      }
    }
    console.log(`T-P0-52 oracle verdicts: ${JSON.stringify([...verdicts].sort())}`)
    expect(verdicts.get("agree")).toBeGreaterThan(100)
  }, 300000)

  it("a plain `export default function f` is called through `default` and agrees with the native oracle (tsir/0.12, T-P4-18)", async () => {
    oracle.close()
    oracle = new Oracle(join(dir, ".lake/build/bin/probe"), [], dir)
    const entry = table.find((e) => e.key === key("quadruple"))!
    expect(entry).toMatchObject({ name: "quadruple", exportName: "default", kind: "function", exported: true, refused: null })
    expect(typeof exports["default"]).toBe("function")
    expect("quadruple" in exports).toBe(false)
    for (const arg of [{ int: "0" }, { int: "3" }, { int: "-7" }, { int: "1000000" }, { negZero: true }, "NaN", "+Inf"]) {
      const viaWorker = await compare("quadruple", [arg])
      expect(viaWorker.verdict, `quadruple(${JSON.stringify(arg)}): ${JSON.stringify(viaWorker)}`).toBe("agree")
      expect((await compareInProcess("quadruple", [arg])).verdict).toBe("agree")
    }
    expect(await compare("quadruple", [{ int: "3" }])).toMatchObject({ lean: { k: "ok", v: { int: "12" } }, node: { k: "ok", v: { int: "12" } } })
    // Called by its own name (what `exportName` was before T-P4-18), Node has no such export: a runner error, never a value.
    const runner = openTsRunner(join(REPO, FIXTURE), { timeoutMs: 3000, isolation: "per-call" })
    try {
      const [byName] = await runner.run([{ exportName: entry.name, kind: "function", async: false, args: [3] }])
      expect(byName).toMatchObject({ k: "runner", message: 'export "quadruple" is not a function' })
    } finally {
      runner.close()
    }
  }, 120000)

  // Last of the file, so the windows of the watched processes (a Node-divergent request that outlived the first
  // budget) have mostly elapsed while the tests above ran: the oracle answering one of them is a disagreement.
  it("no request that Node diverged on was answered by the oracle within the old 20 s window (T-TRK-03)", async () => {
    await expect(settleDivergent()).resolves.toBeUndefined()
  }, 60000)
})
