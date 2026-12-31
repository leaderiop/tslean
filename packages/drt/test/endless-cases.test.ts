import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirType } from "@ts-lean/tsir"
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { CaseBudget, judgeCase, processTime } from "../src/given-time.ts"
import type { CaseTime, ProcessTime } from "../src/given-time.ts"
import { OracleProcess, functionSeed, generateCases, outOfStep, runDrt, syncProbe } from "../src/run.ts"
import { mergeReports } from "../src/report.ts"
import type { DrtFunction, DrtOptions } from "../src/run.ts"
import type { DrtReport } from "../src/report.ts"
import { openTsRunner } from "../src/tsrunner.ts"
import type { TsOutcome } from "../src/tsrunner.ts"

/* T-P6-408: cases that have no end. The oracle is a shell script that is told what to do for each request, and takes its
 * time in processor time, so the rows do not depend on the load of the machine. The limits: 300 ms, 1.8 s for the retry,
 * and 30 ms once three cases of a declaration were confirmed to have no end. */
const LIMIT = 300
const STR: TsirType = { k: "str" }
const NUM: TsirType = { k: "num" }
const codec = valueCodec(typeTable([]))
// The rows that run side by side mostly wait for a case to reach its limit.
vi.setConfig({ maxConcurrency: 10 })
/** What a side does with a case: answer, loop for ever, stop or end its own process, or answer after so many ms of processor time. */
type Way = "ends" | "endless" | "stops" | "dies" | "pauses" | number
const chmod = chmodSync as unknown as (path: string, mode: number) => void

const quote = (s: string): string => `'${s.replaceAll("'", "'\\''")}'`
/** The requests of the oracle and what it does: `ways` by request line; any other line of the module is answered at once. */
const script = (ways: readonly (readonly [string, Way])[]): string => `#!/bin/bash
used() { read -r s < /proc/$$/stat; s=($s); u=$(((\${s[13]} + \${s[14]}) * 10)); }
spin() { used; local end=$((u + $1)); while [ $u -lt $end ]; do used; done; }
ok='{"ok":{"int":"7"}}'
while IFS= read -r line; do
  case "$line" in
${ways.filter(([, way]) => way !== "ends").map(([request, way]) => `    ${quote(request)}) ${way === "endless" ? "while :; do :; done" : way === "stops" ? "kill -STOP $$" : way === "dies" ? "exit 1" : way === "pauses" ? `(sleep 1; kill -CONT $$) & kill -STOP $$; echo "$ok"` : `spin ${way}; echo "$ok"`} ;;`).join("\n")}
    *stops*) kill -STOP $$ ;;
    *sleeps*) sleep 1.5; echo "$ok" ;;
    *leaves*) sleep 0.6; exit 3 ;;
    *answers-behind*) setsid sleep 5 & sleep 0.3; echo "$ok"; exit 3 ;;
    *answers-last*) echo "$ok"; exit 3 ;;
    *uses200*) spin 200; echo "$ok" ;;
    *dozes*) sleep 0.6; exit 3 ;;
    *uses300*) spin 300; echo "$ok" ;;
    *uses1000*) spin 1000; echo "$ok" ;;
    *uses60*) spin 60; echo "$ok" ;;
    *uses140*) spin 140; echo "$ok"; : > "$0.done" ;;
    *fails200*) spin 200; : > "$0.done"; exit 3 ;;
    *tsl-drt-sync*) f="\${line#*\\"fn\\":\\"}"; echo "{\\"error\\":\\"unknown function \${f%%\\"*}\\"}" ;;
    *) echo "$ok" ;;
  esac
done
`

let dir: string
let count = 0
beforeAll(() => { dir = mkdtempSync(join(tmpdir(), "tsl-endless-")) })
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const oracleOf = (ways: readonly (readonly [string, Way])[]): DrtOptions["oracle"] => {
  const command = join(dir, `oracle-${count++}`)
  writeFileSync(command, script(ways))
  chmod(command, 0o755)
  return { command, args: [], cwd: dir }
}

const fnOf = (home: string, module: string): DrtFunction => ({
  key: `v:${module}#f`, module, name: "f", kind: "function", exported: true, params: [STR], result: NUM, throws: null, refused: null,
  modulePath: join(home, module), mutatesParams: [], mutatesCaptures: false, async: false,
})

interface Plan {
  readonly lean?: readonly Way[]
  readonly node?: readonly Way[]
  /** What Node does with an input of no case (what the shrinker tries). */
  readonly others?: number
}
/** One module for each plan, with a case for each of its ways: the first seed that draws a different input for each. */
function options(plans: readonly Plan[], over: Partial<DrtOptions> = {}): DrtOptions {
  const casesPerFunction = Math.max(...plans.map((p) => (p.lean ?? p.node)!.length))
  // The names decide which inputs are drawn, so they are the same in every run, whatever runs beside it.
  const home = join(dir, `plans-${count++}`)
  mkdirSync(home)
  const functions = plans.map((_, i) => fnOf(home, `m${i}.ts`))
  for (let seed = 1; ; seed += 1) {
    const cases = functions.map((fn) => generateCases(fn, functionSeed(seed, fn.key), casesPerFunction, codec, undefined))
    if (cases.some((cs) => new Set(cs.map((c) => c.request)).size < casesPerFunction)) continue
    // What the shrinker is to replace is not the smallest input already.
    if (plans.some((plan, i) => plan.others !== undefined && cases[i]!.some((c) => codec.decode(c.args[0]!, STR) === ""))) continue
    const lean: (readonly [string, Way])[] = []
    plans.forEach((plan, i) => {
      const waysOf = (ways: readonly Way[] | undefined): readonly (readonly [number, Way])[] => (ways ?? []).map((way, at) => [at, way] as const)
      for (const [at, way] of waysOf(plan.lean)) lean.push([cases[i]![at]!.request, way])
      const endless = waysOf(plan.node).filter(([, way]) => way === "endless").map(([at]) => codec.decode(cases[i]![at]!.args[0]!, STR))
      const slow = waysOf(plan.node).filter(([, way]) => typeof way === "number").map(([at, way]) => [codec.decode(cases[i]![at]!.args[0]!, STR), way])
      writeFileSync(functions[i]!.modulePath, `const endless = new Set<string>(${JSON.stringify(endless)})
const slow = new Map<string, number>(${JSON.stringify(slow)})
const others = ${plan.others ?? 0}
const used = (): number => { const { user, system } = process.threadCpuUsage(); return (user + system) / 1000 }
export function f(s: string): number {
  if (endless.has(s)) for (;;) { /* for ever */ }
  for (const end = used() + (slow.get(s) ?? others); used() < end; ) { /* uses the processor */ }
  return 7
}
`)
    })
    return { functions, codec, oracle: oracleOf(lean), modules: [], seed, casesPerFunction, timeoutMs: LIMIT, profile: "test", maxShrinks: 3, ...over }
  }
}
const run = async (plan: Plan, over: Partial<DrtOptions> = {}): Promise<DrtReport> => runDrt(options([plan], over))

const exists = (file: string): boolean => {
  try {
    readFileSync(file, "utf8")
    return true
  } catch {
    return false
  }
}
/** The same until the other side says with a file that it ends, and for the time it takes to end. */
const blockUntil = (file: string): void => {
  while (!exists(file)) block(10)
  block(300)
}

/** Lanes and shards of two declarations: the count follows the order of the cases of each. */
const lanesAndShards = async (): Promise<void> => {
  const all = options([{ lean: ["endless", "endless", "endless", 120, "ends"] }, { lean: ["ends", 120, "endless", "ends", "endless"] }])
  const [one, two, first, second] = await Promise.all([runDrt({ ...all, jobs: 1 }), runDrt({ ...all, jobs: 2 }), runDrt({ ...all, shard: { index: 0, count: 2 } }), runDrt({ ...all, shard: { index: 1, count: 2 } })])
  expect(one.functions.map((f) => [f.ok, f.outside["div?"], f.cutShort])).toEqual([[1, 4, 1], [3, 2, undefined]])
  expect(two).toEqual(one)
  expect(mergeReports([first, second])).toEqual(one)
}

const bothSides = (): DrtOptions => {
  const ways: Way[] = ["endless", "endless", "endless", 200, "ends", 200, "ends"]
  return options([{ lean: ways }, { node: ways }], { maxShrinks: 0, jobs: 2 })
}
let free: { readonly all: DrtOptions; readonly report: Promise<DrtReport> } | null = null
/** What `bothSides` gives when nothing holds this process up; run once. */
const freeReport = (): Promise<DrtReport> => {
  if (free === null) {
    const all = bothSides()
    free = { all, report: runDrt(all) }
  }
  return free.report
}

/** Keeps this process from its event loop. */
const block = (ms: number): void => { for (const end = performance.now() + ms; performance.now() < end; ) { /* nothing else runs here */ } }

describe.concurrent("cases with no end on the Lean side (T-P6-408, EL-COMP-009 §8.5)", () => {
  it("lanes and shards change nothing: the count follows the order of the cases of each declaration", lanesAndShards, 240000)

  it("each side cuts by its own time: two slow cases of an oracle, and two of a worker", async () => {
    expect((await freeReport()).functions.map((f) => [f.ok, f.cutShort])).toEqual([[2, 2], [2, 2]])
  }, 120000)

  it("an oracle that is held up instead is given its time: nothing is cut for it", async () => {
    const report = await run({ lean: ["endless", "endless", "endless", "pauses", "ends", 200, "pauses"] })
    expect(report.functions[0]).toMatchObject({ ok: 3, outside: { "div?": 4 }, cutShort: 1, harness: 0 })
  }, 120000)

  it("after three confirmed ones the others get the short limit: one that ends within it is compared, a slower one is cut and counted", async () => {
    const report = await run({ lean: ["endless", "ends", "endless", "endless", 120, "ends", "endless", "ends"] })
    expect(report.functions[0]).toMatchObject({ cases: 8, ok: 3, outOfModel: 5, outside: { "div?": 5 }, cutShort: 2, harness: 0, divergences: 0 })
    expect(report.verdict).toBe("pass")
    const key = report.functions[0]!.key
    expect(report.warnings).toContain(`${key}: 3 cases had no end within 1.8 s, so the others were not given that long: 2 more had no end and were stopped early (after 0.03 s, or 0.3 s at most). They count as having no end, though a slow answer is possible. To give every case the full time: ts-lean drt --only ${key} --full-limits`)
  }, 120000)

  it("with two of them nothing is cut: the slow case is compared, and the report has no such count", async () => {
    const report = await run({ lean: ["endless", "endless", 120, "ends"] })
    expect(report.functions[0]).toMatchObject({ ok: 2, outside: { "div?": 2 } })
    expect(report.functions[0]).not.toHaveProperty("cutShort")
    expect(report.warnings.join()).not.toContain("--full-limits")
  }, 120000)

  it("a case that ends in the retry is no confirmed one: the cases after it are not cut on its account", async () => {
    const report = await run({ lean: [700, "endless", "endless", 120, "ends"] })
    expect(report.functions[0]).toMatchObject({ ok: 3, outside: { "div?": 2 } })
    expect(report.functions[0]).not.toHaveProperty("cutShort")
  }, 120000)

  it("the confirmed ones are counted for each verdict: two on each side cut nothing", async () => {
    const report = await run({ lean: ["endless", "ends", "endless", "ends", "ends"], node: ["ends", "endless", "ends", "endless", "ends"] })
    expect(report.functions[0]).toMatchObject({ ok: 1, outside: { "div?": 2 }, divergences: 2 })
    expect(report.functions[0]).not.toHaveProperty("cutShort")
  }, 120000)

  it("an oracle that ends without an answer is no case without an end: each has its second try", async () => {
    const report = await run({ lean: ["dies", "dies", "dies", "dies", "ends"] })
    expect(report.functions[0]).toMatchObject({ ok: 1, outside: { crash: 4 } })
    expect(report.functions[0]).not.toHaveProperty("cutShort")
  }, 120000)

  it("with `fullLimits` every case has the full time", async () => {
    const report = await run({ lean: ["endless", "endless", "endless", 120, "endless"] }, { fullLimits: true })
    expect(report.functions[0]).toMatchObject({ ok: 1, outside: { "div?": 4 } })
    expect(report.functions[0]).not.toHaveProperty("cutShort")
  }, 120000)
})

const pause = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms))

describe.concurrent("cases with no end on the Node side (T-P6-408)", () => {
  it("the same rule for the divergence `timeout/ok`: the others are cut and counted, the example comes from a full limit", async () => {
    const report = await run({ node: ["ends", "endless", "endless", "endless", "endless", "ends", 120] })
    expect(report.functions[0]).toMatchObject({ ok: 2, divergences: 5, cutShort: 2 })
    expect(report.verdict).toBe("fail")
    expect(report.divergences).toHaveLength(1)
    expect(report.divergences[0]).toMatchObject({ kind: "timeout/ok", status: "confirmed", caseIndex: 1, occurrences: 5, detail: "Node did not finish within 1800 ms; Lean answered ok {\"k\":\"int\",\"digits\":\"7\"}" })
    expect(report.divergences[0]!.minimal).toMatchObject({ detail: "Node did not finish within 1800 ms; Lean answered ok {\"k\":\"int\",\"digits\":\"7\"}", node: "timeout after 1800 ms" })
  }, 120000)
})

describe.concurrent("the example of a divergence without an end (T-P6-408)", () => {
  it("a shrunk input that is only slow is not shown: it ends within the full limit", async () => {
    const report = await run({ node: ["endless"], others: 700 })
    expect(report.divergences).toHaveLength(1)
    expect(report.divergences[0]).toMatchObject({ kind: "timeout/ok", status: "confirmed", caseIndex: 0, minimal: null })
  }, 120000)
})

describe("a DRT process that is kept waiting changes no verdict (T-P6-408, EL-COMP-009 §8.5)", () => {
  // The short limit is 100 ms, far from both the 60 and the 140 ms that a case takes, and from the unit of the system's account (10 ms).
  const FULL = 1000
  const cut = (full = FULL): CaseBudget => {
    const budget = new CaseBudget(full, true)
    for (let i = 0; i < 3; i += 1) budget.missed()
    return budget
  }
  type Clock = (pid: number | undefined) => ProcessTime | null
  /** An account that is read in turn: `took` is what each request has used when its answer is read, however late that is. */
  const readings = (took: readonly number[]): Clock => {
    let used = 5000
    let reads = 0
    return () => {
      // The even readings are before a request, the odd ones at its answer.
      if (reads % 2 === 1) used += took[(reads - 1) / 2]!
      reads += 1
      return { used, queued: 0 }
    }
  }
  const lean = async (oracle: OracleProcess, lines: readonly string[], budgeted = lines.length): Promise<string[]> => {
    try {
      return (await oracle.ask(lines, cut(), budgeted)).map((a) => a.k)
    } finally {
      oracle.close()
    }
  }

  it("a request is judged by the account at its answer: at the short limit there is none, just below it there is; a new process is made to answer first", async () => {
    // Every answer is here long before the limit has passed on the wall. The first reading of each process is of the synchronization request, which may take long.
    const clock = readings([999, 99, 100, 500, 99, 0, 100, 1, 999])
    expect(await lean(new OracleProcess(oracleOf([]), FULL, undefined, clock), ["a 99", "b 100", "c 99", "d 0", "e 100", "after 999"], 5)).toEqual(["ok", "timeout", "ok", "ok", "timeout", "ok"])
  }, 60000)

  it("the oracle, for real: below and above the short limit, answered or ended; each new process starts from nothing", async () => {
    expect(await lean(new OracleProcess(oracleOf([["at once", "dies"], ["endless", "endless"]]), FULL), ["uses60 a", "uses140 b", "at once", "endless", "uses60 d", "uses140 e", "uses140 after"], 6)).toEqual(["ok", "timeout", "crash", "timeout", "ok", "timeout", "ok"])
  }, 60000)

  it("this process is held up while an oracle answers late, or ends late: the answer does not count, and the end is a crash", async () => {
    for (const [line, verdict] of [["uses140 a", "timeout"], ["fails200 a", "crash"]] as const) {
      const command = oracleOf([])
      const oracle = new OracleProcess(command, FULL)
      // It has answered before, so the case is what it does while this process is held up.
      await oracle.ask(["ready"])
      const answer = lean(oracle, [line])
      await pause(5)
      blockUntil(`${command.command}.done`)
      expect(await answer).toEqual([verdict])
    }
  }, 60000)

  it.each([["below", "first"], ["below", "second"], ["above", "first"], ["above", "second"]])("an oracle that ends by itself %s its limit in the turn in which another one is stopped, started %s: it has crashed", async (side, place) => {
    const command = oracleOf([["endless", "endless"]])
    const oracles = [0, 1].map(() => new OracleProcess(command, FULL))
    const [ends, stopped] = place === "first" ? [oracles[0]!, oracles[1]!] : [oracles[1]!, oracles[0]!]
    try {
      // Both have started, in this order, and have answered.
      for (const oracle of oracles) await oracle.ask(["ready"])
      const own = ends.ask([side === "below" ? "dozes" : "fails200"], cut())
      if (side === "above") await pause(5)
      const other = stopped.ask(["endless"], cut())
      if (side === "above") {
        // The other one is stopped by hand, as the limit does it: this process does not return to its loop before both have ended.
        ;(stopped as unknown as { kill(): void }).kill()
        blockUntil(`${command.command}.done`)
      } else {
        expect(await other).toEqual([{ k: "timeout", ms: 100 }])
        block(900)
      }
      expect((await own)[0]!.k).toBe("crash")
    } finally {
      for (const oracle of oracles) oracle.close()
    }
  }, 60000)

  /** It uses `ms` before it reads its first request, and notes each start. */
  const slowToStart = (ms: number): { command: string; starts: () => number } => {
    const { command } = oracleOf([])
    writeFileSync(command, script([]).replace("while IFS=", `echo >> "$0.starts"\nspin ${ms}\nwhile IFS=`))
    return { command, starts: () => readFileSync(`${command}.starts`, "utf8").length }
  }

  it("a request with the full limit does not pay for the start either: the first one, one after a restart and one that is no case (T-P6-527)", async () => {
    const { command, starts } = slowToStart(400)
    const oracle = new OracleProcess({ command, args: [], cwd: dir }, 200)
    try {
      expect((await oracle.ask(["first", "uses1000", "after", syncProbe("a chunk", 0).request])).map((a) => a.k)).toEqual(["ok", "timeout", "ok", "error"])
      expect([starts(), oracle.restarts]).toEqual([2, 1])
    } finally {
      oracle.close()
    }
  }, 60000)

  it("an oracle that does not start in time is no verdict: every request says so, and no other one is started (T-P6-527)", async () => {
    const { command, starts } = slowToStart(1000)
    const oracle = new OracleProcess({ command, args: [], cwd: dir }, 5000, undefined, undefined, 300)
    try {
      for (const lines of [["a", "b"], ["c"]]) {
        const answers = await oracle.ask(lines, cut())
        expect(answers).toEqual(lines.map(() => ({ k: "unstarted", detail: expect.stringMatching(/^the oracle did not start in time: it used 300 ms of processor time/) })))
      }
      expect([starts(), oracle.restarts]).toEqual([1, 0])
    } finally {
      oracle.close()
    }
  }, 60000)

  it("the closing request of a chunk names an oracle that did not start; another wrong answer is out of step (T-P6-527)", () => {
    const probe = syncProbe("a chunk", 0)
    expect(outOfStep(probe, { k: "error", message: `unknown declaration ${JSON.parse(probe.request).fn}` })).toBeNull()
    expect(outOfStep(probe, { k: "unstarted", detail: "it did not start" })).toEqual({ bucket: "harness", detail: "it did not start" })
    expect(outOfStep(probe, { k: "timeout", ms: 5 })).toMatchObject({ bucket: "harness", detail: expect.stringContaining("out of step") })
  })

  describe("an oracle that ended before its answers were read (T-P6-527)", () => {
    type Held = { child: { stdout: { pause(): void; resume(): void }; on(event: "exit", listener: () => void): void } }
    /** The answers to `lines` when nothing is read from the pipe between their sending and the end of the process. */
    const askHeld = async (lines: readonly string[], budget?: CaseBudget): Promise<{ answers: readonly { k: string }[]; next: readonly { k: string }[]; restarts: number }> => {
      const oracle = new OracleProcess(oracleOf([]), LIMIT)
      try {
        await oracle.ask(["first"])
        const { child } = oracle as unknown as Held
        child.stdout.pause()
        // After the listener of the class: it has seen the end when the reading goes on.
        child.on("exit", () => child.stdout.resume())
        return { answers: await oracle.ask(lines, budget), next: await oracle.ask(["next"]), restarts: oracle.restarts }
      } finally {
        oracle.close()
      }
    }

    it("its last answer is the answer; the process after it is no restart", async () => {
      expect(await askHeld(["answers-last"])).toMatchObject({ answers: [{ k: "ok" }], next: [{ k: "ok" }], restarts: 0 })
    }, 20000)

    it("the end counts for the first request that has no answer, not for one that has", async () => {
      expect(await askHeld(["a", "answers-last", "b", "c"])).toMatchObject({ answers: [{ k: "ok" }, { k: "ok" }, { k: "crash", detail: "oracle exited (code 3, signal null)" }, { k: "ok" }], next: [{ k: "ok" }], restarts: 1 })
    }, 20000)

    it("a request that it was never sent, since the one before has a short limit, is asked of another process", async () => {
      const budget = new CaseBudget(LIMIT, true)
      for (let i = 0; i < 3; i += 1) budget.missed()
      expect(await askHeld(["answers-last", "b"], budget)).toMatchObject({ answers: [{ k: "ok" }, { k: "ok" }], next: [{ k: "ok" }], restarts: 0 })
    }, 20000)

    // In a group of its own, since the group of the oracle is ended with it.
    it.runIf(readdirSync("/usr/bin").includes("setsid"))("what it left behind has its pipe too: the wait for the rest has an end", async () => {
      const from = performance.now()
      expect(await askHeld(["answers-behind", "b"])).toMatchObject({ answers: [{ k: "ok" }, { k: "crash" }], restarts: 1 })
      const took = performance.now() - from
      expect(took, "nothing had the pipe").toBeGreaterThan(1900)
      expect(took).toBeLessThan(4500)
    }, 20000)
  })

  it("the start of an oracle is not the time of the case that follows it", async () => {
    const { command } = slowToStart(200)
    const oracle = new OracleProcess({ command, args: [], cwd: dir }, FULL)
    try {
      expect((await oracle.ask(["uses60 a", "uses140 b", "uses60 c"], cut())).map((a) => a.k)).toEqual(["ok", "timeout", "ok"])
    } finally {
      oracle.close()
    }
  }, 60000)

  it.each([["at once", false], ["and waits", true]] as const)("a call above the limit that leaves a timer behind, answers %s, and is read late: made once, no fault of the module", async (_, async) => {
    const file = join(dir, `leaves${count++}.ts`)
    writeFileSync(file, `const used = (): number => { const { user, system } = process.threadCpuUsage(); return (user + system) / 1000 }
const spin = (ms: number): void => { for (const end = used() + ms; used() < end; ) { /* uses the processor */ } }
export function now(ms: number): number { setTimeout(() => {}, 60000); spin(ms); return 7 }
export async function later(ms: number): Promise<number> { spin(ms); setTimeout(() => {}, 60000); return 7 }
export function first(): number { return 1 }
`)
    const runner = openTsRunner(file, { timeoutMs: FULL, isolation: "per-module" })
    try {
      await runner.run([{ exportName: "first", kind: "function", async: false, args: [] }])
      const outcome = runner.run([{ exportName: async ? "later" : "now", kind: "function", async, args: [140], timeoutMs: cut().next }])
      await pause(5)
      block(500)
      expect(await outcome).toEqual([{ k: "timeout", ms: 100 }])
      expect(runner.faults()).toEqual([])
      expect(runner.restarts).toBe(1)
    } finally {
      runner.close()
    }
  }, 60000)

  it.each(["per-module", "per-call"] as const)("a call that ends its worker above the limit while this process is held up is a death, not a call without an end (%s)", async (isolation) => {
    const file = join(dir, `endsLate${count++}.ts`)
    writeFileSync(file, `import { writeFileSync } from "node:fs"
export function f(ms: number): number { if (ms > 0) writeFileSync(${JSON.stringify(`${file}.runs`)}, ""); const used = (): number => { const c = process.cpuUsage(); return (c.user + c.system) / 1000 }; for (const end = used() + ms; used() < end; ) { /* uses the processor */ } if (ms > 0) { writeFileSync(${JSON.stringify(`${file}.done`)}, ""); process.exit(3) }; return 7 }
`)
    const runner = openTsRunner(file, { isolation, timeoutMs: FULL })
    try {
      const call = (ms: number): Promise<readonly TsOutcome[]> => runner.run([{ exportName: "f", kind: "function", async: false, args: [ms], timeoutMs: cut().next }])
      // The worker has loaded the module.
      await call(0)
      const outcome = call(140)
      while (!exists(`${file}.runs`)) await pause(1)
      blockUntil(`${file}.done`)
      expect((await outcome)[0]).toMatchObject({ k: "runner", cause: "died" })
    } finally {
      await runner.close()
    }
  }, 60000)

  // Only here the start of the oracle counts for the case. It begins as a copy of this process, and giving the copy up costs about 50 ms when this one has
  // 2.5 GB: so five times the time of the other rows, a limit of 500 ms.
  it("an oracle that cannot be asked before the case is asked for the case alone", async () => {
    const oracle = new OracleProcess(oracleOf([["{\"fn\":\"v:tsl-drt-sync#start@0\",\"args\":[]}", "dies"]]), 5 * FULL)
    try {
      expect((await oracle.ask(["uses300 a", "uses1000 b", "uses300 c"], cut(5 * FULL))).map((a) => a.k)).toEqual(["ok", "timeout", "ok"])
    } finally {
      oracle.close()
    }
  }, 60000)

  it.each([["per-module", false], ["per-module", true], ["per-call", false], ["per-call", true]] as const)("the TypeScript runner (%s, held up: %s): below and above the short limit, and one that ends its worker", async (isolation, held) => {
    const file = join(dir, `held${count++}.ts`)
    writeFileSync(file, `const used = (): number => { const { user, system } = process.threadCpuUsage(); return (user + system) / 1000 }
export function f(ms: number, exits: boolean): number { for (const end = used() + ms; used() < end; ) { /* uses the processor */ } if (exits) process.exit(3); return 7 }
`)
    const runner = openTsRunner(file, { timeoutMs: FULL, isolation })
    const budget = cut()
    const call = (ms: number, exits = false): Promise<readonly TsOutcome[]> => runner.run([{ exportName: "f", kind: "function", async: false, args: [ms, exits], timeoutMs: budget.next }])
    try {
      const timer = held ? setInterval(() => block(200), 1) : null
      const outcomes = (await Promise.all([call(60), call(140), call(60), call(60), call(1, true)])).flat()
      if (timer !== null) clearInterval(timer)
      expect(outcomes.map((o) => o.k)).toEqual(["returned", "timeout", "returned", "returned", "runner"])
      expect(outcomes[1]).toEqual({ k: "timeout", ms: 100 })
      expect(runner.faults()).toEqual([])
    } finally {
      runner.close()
    }
  }, 60000)

  it("a run that is held up again and again gives the report of one that is not, in lanes and shards too", async () => {
    const report = await freeReport()
    const timer = setInterval(() => block(200), 30)
    try {
      const [again] = await Promise.all([runDrt(free!.all), lanesAndShards()])
      expect(again).toEqual(report)
    } finally {
      clearInterval(timer)
    }
  }, 240000)
})

describe("judgeCase: the time of a case (T-P6-408)", () => {
  it.each<[CaseTime["seen"], number | null, number | null, ReturnType<typeof judgeCase>]>([
    ["answer", 5000, 5099.9, "answer"], ["answer", 5000, 5100, "timeout"], ["answer", 5000, 9000, "timeout"], ["answer", null, 5100, "answer"], ["answer", 5000, null, "answer"], ["answer", null, null, "answer"],
    // It ended and nobody here stopped it: a crash, below, at and above the limit, and whatever is not known.
    ["end", 5000, 5099.9, "crash"], ["end", 5000, 5100, "crash"], ["end", 5000, 9000, "crash"], ["end", null, 5100, "crash"], ["end", 5000, null, "crash"], ["end", null, null, "crash"],
    ["nothing", 5000, 5099.9, "wait"], ["nothing", 5000, 5100, "timeout"], ["nothing", 5000, 9000, "timeout"], ["nothing", 5000, null, "wait"], ["nothing", null, null, "timeout"], ["nothing", null, 5100, "timeout"],
  ])("%s, account %s before and %s now, limit 100: %s; one that was stopped here had its limit", (seen, before, now, verdict) => {
    expect(judgeCase({ before, now, limit: 100, seen, stopped: false })).toBe(verdict)
    expect(judgeCase({ before, now, limit: 100, seen, stopped: true })).toBe("timeout")
  })
})

describe("CaseBudget: the limits of the cases of a declaration (T-P6-408)", () => {
  const limits = (cut: boolean): number[] => {
    const budget = new CaseBudget(5000, cut)
    return Array.from({ length: 5 }, () => {
      budget.missed()
      return budget.next()
    })
  }
  it("is a tenth from the third case with no answer on, and always the full one when nothing may be cut", () => {
    expect(new CaseBudget(5000, true).next()).toBe(5000)
    expect(limits(true)).toEqual([5000, 5000, 500, 500, 500])
    expect(limits(false)).toEqual([5000, 5000, 5000, 5000, 5000])
  })
})

describe("the time of the oracle (T-P6-408)", () => {
  type Clock = (pid: number | undefined) => ProcessTime | null
  const askOf = async (oracle: OracleProcess, lines: readonly string[], budget?: CaseBudget, budgeted?: number): Promise<{ answers: readonly { k: string }[]; restarts: number }> => {
    try {
      return { answers: await oracle.ask(lines, budget, budgeted), restarts: oracle.restarts }
    } finally {
      oracle.close()
    }
  }
  const ask = (lines: readonly string[], patienceMs?: number, clock?: Clock) => askOf(new OracleProcess(oracleOf([["endless", "endless"]]), LIMIT, patienceMs, clock), lines)
  afterEach(() => { vi.restoreAllMocks() })

  it("is processor time: a request whose process waits longer than the limit on the wall is answered", async () => {
    expect(await ask(["sleeps", "next"])).toMatchObject({ answers: [{ k: "ok" }, { k: "ok" }], restarts: 0 })
  }, 60000)

  it("is that of the request, not that since the process started", async () => {
    expect(await ask(["uses200 a", "uses200 b", "uses200 c"])).toMatchObject({ answers: [{ k: "ok" }, { k: "ok" }, { k: "ok" }], restarts: 0 })
  }, 60000)

  it("a process that loops has no answer; the next request goes to a new one", async () => {
    expect(await ask(["endless", "next"])).toMatchObject({ answers: [{ k: "timeout", ms: LIMIT }, { k: "ok" }] })
  }, 60000)

  it("a script that starts the oracle: one that loops has no answer, one that is slow is answered", async () => {
    const { command } = oracleOf([["endless", "endless"]])
    const wrapper = join(dir, `wrapper-${count++}`)
    writeFileSync(wrapper, `#!/bin/bash\n${quote(command)}\nexit $?\n`)
    chmod(wrapper, 0o755)
    expect(await askOf(new OracleProcess({ command: wrapper, args: [], cwd: dir }, LIMIT, 5000), ["uses200 a", "uses200 b", "sleeps", "endless", "next"]))
      .toMatchObject({ answers: [{ k: "ok" }, { k: "ok" }, { k: "ok" }, { k: "timeout", ms: LIMIT }, { k: "ok" }], restarts: 1 })
  }, 60000)

  it("a process that stands still is a fault of the machine: a harness failure, never `div?`", async () => {
    expect(await ask(["stops", "next"], 300)).toMatchObject({ answers: [{ k: "stuck", idleMs: 300 }, { k: "ok" }] })
    const report = await run({ lean: ["ends", "stops", "ends"] }, { patienceMs: 300 })
    expect(report.functions[0]).toMatchObject({ ok: 2, outOfModel: 0, harness: 1 })
    expect(report.harness[0]!.detail).toContain("the oracle stood still for 300 ms")
    expect(report.harness[0]!.detail).toContain("has the work done elsewhere")
    expect(report.verdict).toBe("fail")
  }, 60000)

  it("standing still is measured on a clock that nobody sets: a date that jumps ahead is no fault of the machine", async () => {
    let jumps = 0
    const now = Date.now()
    vi.spyOn(Date, "now").mockImplementation(() => now + 3600000 * ++jumps)
    expect(await ask(["sleeps", "next"])).toMatchObject({ answers: [{ k: "ok" }, { k: "ok" }], restarts: 0 })
  }, 60000)

  it("a process that waits for a processor, or uses one slowly, does not stand still", async () => {
    // Three times slower than the wall, from another start than zero: the limit is reached after 900 ms.
    const start = performance.now()
    const slowly = (rest: "queued" | "none"): Clock => () => {
      const wall = performance.now() - start
      return { used: 5000 + wall / 3, queued: rest === "queued" ? 7000 + (wall * 2) / 3 : 7000 }
    }
    expect((await ask(["stops"], 200, slowly("queued"))).answers).toEqual([{ k: "timeout", ms: LIMIT }])
    // When the limit passes on the wall it has 200 ms of its 300 left, and stands still for two thirds of the 600 ms after that.
    expect((await ask(["stops"], 500, slowly("none"))).answers).toEqual([{ k: "timeout", ms: LIMIT }])
    expect((await ask(["stops"], 100, slowly("none"))).answers).toEqual([{ k: "stuck", idleMs: 100 }])
  }, 60000)

  it("a system that keeps no account: the limit is time on the wall", async () => {
    expect((await ask(["stops"], 60000, () => null)).answers).toEqual([{ k: "timeout", ms: LIMIT }])
  }, 20000)

  it("a process whose account is gone has ended: its exit answers, not the limit", async () => {
    // One for the start of the process, one for the case.
    const accounts: ProcessTime[] = [{ used: 0, queued: 0 }, { used: 0, queued: 0 }]
    expect((await ask(["leaves"], 60000, () => accounts.shift() ?? null)).answers).toMatchObject([{ k: "crash", detail: "oracle exited (code 3, signal null)" }])
  }, 20000)

  it("the request that follows the cases has the full limit, whatever they had", async () => {
    const budget = new CaseBudget(LIMIT, true)
    for (let i = 0; i < 3; i += 1) budget.missed()
    expect(await askOf(new OracleProcess(oracleOf([]), LIMIT), ["uses200 case", "uses200 after"], budget, 1)).toMatchObject({ answers: [{ k: "timeout", ms: 30 }, { k: "ok" }] })
  }, 60000)
})

describe("processTime (T-P6-408)", () => {
  it("adds the user and system time and the waiting of all threads, of awaited children and of every descendant", () => {
    const proc = join(dir, "proc")
    // A process: its fields 14 to 17 (ticks of 10 ms), and for each thread its wait (ns) and its children.
    const process = (pid: number, ticks: readonly number[], threads: readonly { queued: string | null; children: string | null }[]): void => {
      threads.forEach(({ queued, children }, i) => {
        const task = join(proc, String(pid), "task", String(pid + i))
        ;(mkdirSync as unknown as (path: string, options: { recursive: true }) => void)(task, { recursive: true })
        if (queued !== null) writeFileSync(join(task, "schedstat"), `999000000 ${queued} 5\n`)
        if (children !== null) writeFileSync(join(task, "children"), children)
      })
      writeFileSync(join(proc, String(pid), "stat"), `${pid} (a ) b (c) S 1 2 3 4 5 6 7 8 9 10 ${ticks.join(" ")} 20 0 1 0 99\n`)
    }
    process(10, [1, 20, 300, 4000], [{ queued: "1000000", children: "20 " }, { queued: "20000000", children: "30 40 " }])
    process(20, [50000, 0, 0, 0], [{ queued: "300000000", children: "21 " }])
    process(21, [0, 600000, 0, 0], [{ queued: "4000000000", children: "" }])
    // One whose kernel keeps neither account of a thread; 40 has ended since the list was read.
    process(30, [7000000, 0, 0, 0], [{ queued: null, children: null }])
    expect(processTime(10, proc)).toEqual({ used: 76543210, queued: 4321 })
    expect(processTime(40, proc)).toBeNull()
    expect(processTime(undefined, proc)).toBeNull()
  })

  it("reads the accounts of this system", () => {
    const { pid } = (globalThis as unknown as { process: { pid: number } }).process
    const before = processTime(pid)!
    const until = performance.now() + 120
    while (performance.now() < until) { /* uses the processor */ }
    const after = processTime(pid)!
    expect(after.used + after.queued).toBeGreaterThan(before.used + before.queued)
    expect(processTime(2 ** 30)).toBeNull()
  })
})
