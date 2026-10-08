import { spawn, spawnSync } from "node:child_process"
import type { OracleChild } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createInterface } from "node:readline"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { fromJson, programTypeTable, toJson, valueCodec } from "@ts-lean/tsir"
import type { TsirExpr, ValueCodec } from "@ts-lean/tsir"
import { resolveLake } from "../../cli/src/lean/index.ts"
import { openTsRunner } from "../../drt/src/tsrunner.ts"
import type { TsOutcome } from "../../drt/src/tsrunner.ts"
import { moduleNamespace } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import type { OracleEntry } from "../src/oracle.ts"
import { C, COUNTER, MODULE, REL, TYPES, bumpCounter, call, cn, e, fn, lit, local, ret } from "./support/backward-module.ts"
import { moduleOf } from "./support/translate-one.ts"
import { REPO, moduleText } from "./support/lean-probe.ts"

/* T-RUN-06 (ADR-EL-012, ADR-EL-014, EL-COMP-009 §7.2): the generated oracle of a backward-mode declaration answers
 * `{"okPost": [v, [p…]]}` / `{"throwPost": [e, [p…]]}`: the result AND the post-state of each mutated parameter, in
 * parameter order, on the return path and on the throw path.
 *
 * The backward fixtures of T-OUT-03 (`fixtures/backward/probes.ts`, with their synthetic TSIR in
 * `support/backward-module.ts`: the front end admits no mutated parameter yet, T-P3-10) go through `translate()`; the
 * generated oracle is compiled to a NATIVE executable by the real Lean compiler against this repository's `TsLean`
 * build, and its answer line for every one of T-OUT-03's probe rows 1 to 8 (and the rows with a throw) equals the one
 * the real TypeScript gives, with the result, the thrown value and the post-state each encoded at their declared types
 * by `codec.encode`. The runner is the one DRT uses (`tsrunner.ts`): `argsAfter` is the post-state. */

const LAKE = resolveLake().path
const key = (name: string): string => `v:${REL}#${name}`

/** A long-lived oracle process: one request line in, one answer line out. */
class Oracle {
  private readonly child: OracleChild
  private readonly lines: string[] = []
  private waiter: ((line: string) => void) | null = null

  constructor(command: string, cwd: string) {
    this.child = spawn(command, [], { cwd, stdio: ["pipe", "pipe", "pipe"] })
    this.child.stderr.resume()
    createInterface({ input: this.child.stdout }).on("line", (line: string) => {
      if (this.waiter !== null) {
        const w = this.waiter
        this.waiter = null
        w(line)
      } else this.lines.push(line)
    })
  }

  ask(request: unknown, ms = 30000): Promise<string> {
    this.child.stdin.write(`${JSON.stringify(request)}\n`)
    const queued = this.lines.shift()
    if (queued !== undefined) return Promise.resolve(queued)
    return new Promise((done, fail) => {
      const timer = setTimeout(() => {
        this.waiter = null
        fail(new Error(`no answer within ${ms} ms`))
      }, ms)
      this.waiter = (line) => {
        clearTimeout(timer)
        done(line)
      }
    })
  }

  close(): void {
    this.child.stdin.end()
    this.child.kill("SIGKILL")
  }
}

describe("the generated oracle of a backward-mode declaration answers the post-state (T-RUN-06, T-OUT-03 rows 1-8)", () => {
  const translation = translate([MODULE])
  const table = translation.oracle
  const entryOf = (name: string): OracleEntry => table.find((e) => e.key === key(name))!
  let dir: string
  let oracle: Oracle
  let codec: ValueCodec

  beforeAll(() => {
    codec = valueCodec(programTypeTable([MODULE]))
    const file = (rel: string): string => translation.files[`${translation.root}/${rel}`]!
    const noImports = (t: string): string => t.split("\n").filter((l) => !l.startsWith("import ")).join("\n")
    // A throwaway Lake package that requires this repository: the generated oracle compiles to a NATIVE executable
    // against the repository's own TsLean build (the pattern of `oracle.test.ts`).
    dir = mkdtempSync(join(tmpdir(), "tsl-oracle-post-"))
    writeFileSync(join(dir, "lean-toolchain"), readFileSync(join(REPO, "lean-toolchain"), "utf8"))
    writeFileSync(join(dir, "lakefile.toml"), `name = "probe"\n\n[[require]]\nname = "effect-lean"\npath = ${JSON.stringify(REPO)}\n\n[[lean_exe]]\nname = "probe"\nroot = "Probe"\n`)
    writeFileSync(join(dir, "Probe.lean"), [
      "import TsLean", "import TsLean.Value", "import TsLean.Oracle", "open TsLean",
      noImports(file("Shapes.lean")), ...moduleText(MODULE), noImports(file(`${moduleNamespace(MODULE.path).split(".").join("/")}/Oracle.lean`)), noImports(file("Oracle.lean")), "",
    ].join("\n"))
    const build = spawnSync(LAKE, ["build", "probe"], { cwd: dir, encoding: "utf8", timeout: 900000 })
    expect(build.status, `${build.stdout}${build.stderr}`).toBe(0)
    oracle = new Oracle(join(dir, ".lake/build/bin/probe"), dir)
  }, 900000)
  afterAll(() => {
    oracle?.close()
    if (dir !== undefined) rmSync(dir, { recursive: true, force: true })
  })

  /** The answer the oracle protocol would give for what Node did: the result (or thrown value) and, for a backward-mode
   * entry, the post-state of its mutated parameters, each encoded at its declared type. */
  const nodeAnswer = (entry: OracleEntry, outcome: TsOutcome): unknown => {
    const post = (after: readonly unknown[]): unknown[] => entry.post.map((i) => toJson(codec.encode(after[i], entry.params[i]!)))
    switch (outcome.k) {
      case "returned": {
        const value = toJson(codec.encode(outcome.value, entry.result))
        return entry.post.length > 0 ? { okPost: [value, post(outcome.argsAfter)] } : { ok: value }
      }
      case "threw": {
        if (outcome.thrown.k !== "value") throw new Error(`${entry.name}: Node threw an Error object`)
        const type = entry.throws === null || entry.throws === "opaque" ? null : entry.throws
        const value = toJson(type === null ? codec.encodeUntyped(outcome.thrown.value) : codec.encode(outcome.thrown.value, type))
        return entry.post.length > 0 ? { throwPost: [value, post(outcome.argsAfter)] } : { throw: value }
      }
      default:
        throw new Error(`${entry.name}: the TypeScript call did not complete (${outcome.k})`)
    }
  }

  /** Both sides on the same arguments (plain JavaScript values, encoded at the declared parameter types). */
  const both = async (name: string, args: readonly unknown[]): Promise<{ readonly lean: unknown; readonly node: unknown; readonly entry: OracleEntry }> => {
    const entry = entryOf(name)
    expect(entry.refused, name).toBeNull()
    const request = { fn: entry.key, args: args.map((a, i) => toJson(codec.encode(a, entry.params[i]!))) }
    const lean = JSON.parse(await oracle.ask(request)) as unknown
    // Node gets the arguments decoded from the very encoding the oracle received.
    const runner = openTsRunner(join(REPO, REL), { timeoutMs: 5000, isolation: "per-call" })
    try {
      const [outcome] = await runner.run([{ exportName: name, kind: "function", async: false, args: request.args.map((a, i) => codec.decode(fromJson(a), entry.params[i]!)) }])
      return { lean, node: nodeAnswer(entry, outcome!), entry }
    } finally {
      runner.close()
    }
  }

  const counter = (n: number) => ({ n })
  const num = (k: number) => ({ int: String(k) })
  const recN = (k: number) => ({ rec: [["n", num(k)]] })

  it("the backward entries are real entries (not refused) naming their mutated parameters; forward entries answer as before", () => {
    for (const [name, post] of [["bump", [0]], ["setInner", [0]], ["setV", [0]], ["setBoth", [0, 1]], ["bumpThenThrow", [0]], ["outer", [0]], ["bumpThenFail", [0]], ["loopThrow", [0]], ["twice", [0]], ["mix", [0, 2]], ["onlyB", [1]], ["threeWrites", [0, 1, 2]]] as const) {
      expect(entryOf(name).refused, name).toBeNull()
      expect(entryOf(name).post, name).toEqual(post)
    }
    for (const name of ["useBump", "useFresh", "useSetBoth", "fail"]) expect(entryOf(name).post, name).toEqual([])
    // A function the translator refused (rows 9, 10) is a refused entry, whatever its mutation.
    expect(entryOf("bumpShared").refused).toMatch(/^the translator refused it \(TSL-E501/)
    expect(entryOf("bumpShared").post).toEqual([])
  })

  it("rows 1, 2, 3, 8: the answer carries the result and the post-state of every mutated parameter, equal to Node's", async () => {
    // Row 1: bump(c) returns the new value and leaves it in c.
    for (const k of [41, 0, -5]) {
      const { lean, node } = await both("bump", [counter(k)])
      expect(lean).toEqual({ okPost: [num(k + 1), [recN(k + 1)]] })
      expect(lean).toEqual(node)
    }
    // Row 2: a write below a field chain; the post-state is the whole mutated record.
    {
      const { lean, node } = await both("setInner", [{ inner: { v: 1 } }])
      expect(lean).toEqual({ okPost: [{ undef: true }, [{ rec: [["inner", { rec: [["v", num(7)]] }]] }]] })
      expect(lean).toEqual(node)
      const v = await both("setV", [{ v: 3 }])
      expect(v.lean).toEqual({ okPost: [{ undef: true }, [{ rec: [["v", num(7)]] }]] })
      expect(v.lean).toEqual(v.node)
    }
    // Row 3: two mutated parameters, in parameter order.
    {
      const { lean, node } = await both("setBoth", [counter(1), counter(2)])
      expect(lean).toEqual({ okPost: [num(0), [recN(10), recN(20)]] })
      expect(lean).toEqual(node)
    }
    // Row 8: chained backward calls (twice) leave 5 + 2.
    {
      const { lean, node } = await both("twice", [counter(5)])
      expect(lean).toEqual({ okPost: [num(7), [recN(7)]] })
      expect(lean).toEqual(node)
    }
  }, 120000)

  it("a mutated parameter that is not the first, and the order of several: the post-state follows PARAMETER order", async () => {
    // mix(a, x, b): mutates a and b (positions 0 and 2), not x.
    {
      const { lean, node, entry } = await both("mix", [counter(1), 5, counter(2)])
      expect(entry.post).toEqual([0, 2])
      expect(lean).toEqual({ okPost: [num(7), [recN(6), recN(502)]] })
      expect(lean).toEqual(node)
    }
    // onlyB(a, b): only b is mutated; a is not part of the post-state.
    {
      const { lean, node } = await both("onlyB", [counter(1), counter(2)])
      expect(lean).toEqual({ okPost: [{ undef: true }, [recN(99)]] })
      expect(lean).toEqual(node)
    }
    // Three mutated parameters.
    {
      const { lean, node } = await both("threeWrites", [counter(0), counter(0), counter(0)])
      expect(lean).toEqual({ okPost: [{ undef: true }, [recN(1), recN(10), recN(100)]] })
      expect(lean).toEqual(node)
    }
  }, 120000)

  it("post-state on the throw path: rows 5, 6, 7 (JavaScript preserves a partial mutation), equal to Node's", async () => {
    // Row 5: bumpThenThrow throws "x" after c.n + 1; `outer` is a backward caller and rethrows with its own post-state.
    for (const name of ["bumpThenThrow", "outer"]) {
      const { lean, node } = await both(name, [counter(0)])
      expect(lean, name).toEqual({ throwPost: ["x", [recN(1)]] })
      expect(lean, name).toEqual(node)
    }
    // Row 6: a throw from a FORWARD callee after a mutation (c.n + 5): the post-state is the mutated value.
    {
      const { lean, node } = await both("bumpThenFail", [counter(1)])
      expect(lean).toEqual({ throwPost: ["y", [recN(6)]] })
      expect(lean).toEqual(node)
    }
    // Row 7: a mutation in a loop, then a throw from the loop body (at c.n = 3); without a throw the loop completes.
    {
      const { lean, node } = await both("loopThrow", [counter(0)])
      expect(lean).toEqual({ throwPost: ["stop", [recN(3)]] })
      expect(lean).toEqual(node)
      const done = await both("loopThrow", [counter(10)])
      expect(done.lean).toEqual({ okPost: [{ undef: true }, [recN(20)]] })
      expect(done.lean).toEqual(done.node)
    }
  }, 120000)

  it("a model fault carries no post-state (fail), exactly as a forward entry's; a forward entry answers ok / throw with no post", async () => {
    const entry = entryOf("bump")
    // A fraction enters the model as nonIntegral; the sum of two safe integers leaves the safe range.
    expect(JSON.parse(await oracle.ask({ fn: entry.key, args: [{ rec: [["n", { frac: "0.5" }]] }] }))).toEqual({ fail: "nonIntegral" })
    expect(JSON.parse(await oracle.ask({ fn: entry.key, args: [recN(9007199254740991)] }))).toEqual({ fail: "unsafeNumber" })
    // Row 4 and the callers: a forward entry keeps the `ok` shape (rows 1 and 4 observed through their forward callers).
    expect(JSON.parse(await oracle.ask({ fn: key("useBump"), args: [] }))).toEqual({ ok: num(84) })
    expect(JSON.parse(await oracle.ask({ fn: key("useFresh"), args: [] }))).toEqual({ ok: num(2) })
    // A forward caller of a throwing backward function lets the throw through: no post-state (row 15).
    expect(JSON.parse(await oracle.ask({ fn: key("useThrow"), args: [] }))).toEqual({ throw: "x" })
    // The request errors are unchanged.
    expect(JSON.parse(await oracle.ask({ fn: entry.key, args: [] }))).toEqual({ error: "arity: expected 1 argument(s), got 0" })
    expect(String((JSON.parse(await oracle.ask({ fn: entry.key, args: [true] })) as { error?: string }).error)).toMatch(/^malformed argument: /)
  }, 120000)
})

/* T-RUN-11 (T-RUN-06 review, survivor O3): the `reachesExternal` flag of a BACKWARD entry. A backward-mode declaration
 * whose call closure reaches an unmodelled external (`extCall`) answers `{"none":"external"}` when the run is `none` (out
 * of model, ADR-EL-014), exactly as a forward one; a flag hard-coded `false` in `oracle.ts` would answer
 * `{"none":"divergence"}`, which the DRT gate counts as a different bucket.
 *
 * The program is its own tiny module, not a function of `support/backward-module.ts`: that module's Lean is compiled by
 * `backward-mode.test.ts` against the committed `External.lean` of the corpus, which declares no new external. */
describe("a backward-mode entry whose call closure reaches an external answers out of model, not divergence (T-RUN-11)", () => {
  const external = (args: TsirExpr[]): TsirExpr => e("extCall", { k: "num" }, { ext: "x:test/backward#opaqueOp", args })
  const EXT_MODULE = moduleOf(REL, {
    types: TYPES,
    functions: [
      // Direct: the written parameter, then an external in the result.
      fn("bumpExternal", C, { k: "num" }, [bumpCounter("c"), ret(external([cn("c")]))], { mutates: ["c"] }),
      // Transitive: a backward caller of the above; the external is reached over a call edge.
      fn("viaExternal", C, { k: "num" }, [ret(call("bumpExternal", [local("c", COUNTER)], { k: "num" }))], { mutates: ["c"] }),
      // Control: a backward function that reaches no external.
      fn("bump", C, { k: "num" }, [bumpCounter("c"), ret(cn("c"))], { mutates: ["c"] }),
    ],
  })
  const translation = translate([EXT_MODULE])
  const entryOf = (name: string): OracleEntry => translation.oracle.find((x) => x.key === key(name))!
  let dir: string
  let oracle: Oracle

  beforeAll(() => {
    const file = (rel: string): string => translation.files[`${translation.root}/${rel}`]!
    const noImports = (t: string): string => t.split("\n").filter((l) => !l.startsWith("import ")).join("\n")
    dir = mkdtempSync(join(tmpdir(), "tsl-oracle-post-ext-"))
    writeFileSync(join(dir, "lean-toolchain"), readFileSync(join(REPO, "lean-toolchain"), "utf8"))
    writeFileSync(join(dir, "lakefile.toml"), `name = "probe"\n\n[[require]]\nname = "effect-lean"\npath = ${JSON.stringify(REPO)}\n\n[[lean_exe]]\nname = "probe"\nroot = "Probe"\n`)
    writeFileSync(join(dir, "Probe.lean"), [
      "import TsLean", "import TsLean.Value", "import TsLean.Oracle", "open TsLean",
      noImports(file("Shapes.lean")), noImports(file("External.lean")), ...moduleText(EXT_MODULE), noImports(file(`${moduleNamespace(EXT_MODULE.path).split(".").join("/")}/Oracle.lean`)), noImports(file("Oracle.lean")), "",
    ].join("\n"))
    const build = spawnSync(LAKE, ["build", "probe"], { cwd: dir, encoding: "utf8", timeout: 900000 })
    expect(build.status, `${build.stdout}${build.stderr}`).toBe(0)
    oracle = new Oracle(join(dir, ".lake/build/bin/probe"), dir)
  }, 900000)
  afterAll(() => {
    oracle?.close()
    if (dir !== undefined) rmSync(dir, { recursive: true, force: true })
  })

  it("the entries are backward entries, and the translator knows which of them reach an external", () => {
    for (const name of ["bumpExternal", "viaExternal", "bump"]) {
      expect(entryOf(name).refused, name).toBeNull()
      expect(entryOf(name).post, name).toEqual([0])
    }
    expect(entryOf("bumpExternal").reachesExternal).toBe(true)
    expect(entryOf("viaExternal").reachesExternal).toBe(true)
    expect(entryOf("bump").reachesExternal).toBe(false)
  })

  it("the generated Lean passes the flag to observeBackward: true for the closure that reaches an external, false for the control", () => {
    const oracleText = translation.files[`${translation.root}/${moduleNamespace(EXT_MODULE.path).split(".").join("/")}/Oracle.lean`]!
    const flag = (name: string): string => {
      const line = oracleText.split("\n").find((l) => l.includes("observeBackward") && l.includes(`.${name} `) )
      return /\) (true|false) \(/.exec(line ?? "")?.[1] ?? "none"
    }
    expect(flag("bumpExternal")).toBe("true")
    expect(flag("viaExternal")).toBe("true")
    expect(flag("bump")).toBe("false")
  })

  it("the run answers {\"none\":\"external\"} for a closure that reaches an external, and an ordinary okPost for the control", async () => {
    const rec = { rec: [["n", { int: "4" }]] }
    expect(JSON.parse(await oracle.ask({ fn: key("bumpExternal"), args: [rec] }))).toEqual({ none: "external" })
    expect(JSON.parse(await oracle.ask({ fn: key("viaExternal"), args: [rec] }))).toEqual({ none: "external" })
    expect(JSON.parse(await oracle.ask({ fn: key("bump"), args: [rec] }))).toEqual({ okPost: [{ int: "5" }, [{ rec: [["n", { int: "5" }]] }]] })
  }, 120000)
})
