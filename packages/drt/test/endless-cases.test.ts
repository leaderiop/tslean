import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirType } from "@ts-lean/tsir"
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { CaseBudget, processTime } from "../src/given-time.ts"
import type { ProcessTime } from "../src/given-time.ts"
import { OracleProcess, functionSeed, generateCases, mergeReports, runDrt } from "../src/run.ts"
import type { DrtFunction, DrtOptions, DrtReport } from "../src/run.ts"
import { openTsRunner } from "../src/tsrunner.ts"
import type { TsOutcome } from "../src/tsrunner.ts"

/* T-P6-408: cases that have no end. The oracle is a shell script that is told what to do for each request, and takes its
 * time in processor time, so the rows do not depend on the load of the machine. The limits: 300 ms, 1.8 s for the retry,
 * and 30 ms once three cases of a declaration were confirmed to have no end. */
const LIMIT = 300
const STR: TsirType = { k: "str" }
const NUM: TsirType = { k: "num" }
const codec = valueCodec(typeTable([]))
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
    *uses200*) spin 200; echo "$ok" ;;
    *uses60*) spin 60; echo "$ok" ;;
    *uses140*) spin 140; echo "$ok" ;;
    *fails200*) spin 200; exit 3 ;;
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

const fnOf = (module: string): DrtFunction => ({
  key: `v:${module}#f`, module, name: "f", kind: "function", exported: true, params: [STR], result: NUM, throws: null, refused: null,
  modulePath: join(dir, module), mutatesParams: [], mutatesCaptures: false, async: false,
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
  const functions = plans.map(() => fnOf(`m${String(count++).padStart(4, "0")}.ts`)) // the report is in the order of the names
  for (let seed = 1; ; seed += 1) {
    const cases = functions.map((fn) => generateCases(fn, functionSeed(seed, fn.key), casesPerFunction, codec, undefined))
    if (cases.some((cs) => new Set(cs.map((c) => c.request)).size < casesPerFunction)) continue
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

/** Keeps this process from its event loop. */
const block = (ms: number): void => { for (const end = performance.now() + ms; performance.now() < end; ) { /* nothing else runs here */ } }

describe("cases with no end on the Lean side (T-P6-408, EL-COMP-009 §8.5)", () => {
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

  it.each([["free", 0, 0], ["held up for 30 ms at a time", 30, 40], ["held up for 200 ms at a time", 200, 30], ["held up for a second at a time", 1000, 200]])("lanes and shards change nothing: the count follows the order of the cases of each declaration (this process is %s)", async (_, hold, every) => {
    const timer = hold === 0 ? null : setInterval(() => block(hold), every)
    const all = options([{ lean: ["endless", "endless", "endless", 120, "ends"] }, { lean: ["ends", 120, "endless", "ends", "endless"] }])
    const [one, two, first, second] = await Promise.all([runDrt({ ...all, jobs: 1 }), runDrt({ ...all, jobs: 2 }), runDrt({ ...all, shard: { index: 0, count: 2 } }), runDrt({ ...all, shard: { index: 1, count: 2 } })])
    if (timer !== null) clearInterval(timer)
    expect(one.functions.map((f) => [f.ok, f.outside["div?"], f.cutShort])).toEqual([[1, 4, 1], [3, 2, undefined]])
    expect(two).toEqual(one)
    expect(mergeReports([first, second])).toEqual(one)
  }, 240000)
})

const pause = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms))

describe("a DRT process that is kept waiting changes no verdict (T-P6-408, EL-COMP-009 §8.5)", () => {
  // The short limit is 100 ms, far from both the 60 and the 140 ms that a case takes, and from the unit of the system's account (10 ms).
  const FULL = 1000
  const cut = (): CaseBudget => {
    const budget = new CaseBudget(FULL, true)
    for (let i = 0; i < 3; i += 1) budget.missed()
    return budget
  }
  const PLACES = ["nowhere", "before the request", "while the answer waits", "all the time"] as const
  type Place = (typeof PLACES)[number]
  /** Holds this process up for a second at `place`, around the start of `ask`. */
  const heldUp = async <T>(place: Place, ask: () => Promise<T>): Promise<T> => {
    if (place === "before the request") setTimeout(() => block(1000), 0)
    if (place === "before the request") await pause(0)
    const answer = ask()
    if (place === "while the answer waits") {
      await pause(20)
      block(1000)
    }
    const timer = place === "all the time" ? setInterval(() => block(300), 1) : null
    try {
      return await answer
    } finally {
      if (timer !== null) clearInterval(timer)
    }
  }

  it.each(PLACES)("the oracle, held up %s: a request below the short limit is answered, one above it is not, in any order", async (place) => {
    const oracle = new OracleProcess(oracleOf([]), FULL)
    try {
      const answers = await heldUp(place, () => oracle.ask(["uses60 a", "uses140 b", "uses60 c", "uses60 d", "uses140 e", "uses60 f", "uses140 g", "uses140 last"], cut(), 7))
      expect(answers.map((a) => a.k)).toEqual(["ok", "timeout", "ok", "ok", "timeout", "ok", "timeout", "ok"])
      expect(answers[1]).toEqual({ k: "timeout", ms: 100 })
    } finally {
      oracle.close()
    }
  }, 60000)

  it.each(PLACES)("an oracle that ends after the short limit without an answer, held up %s: the request has no end within it, one that ends before it is a crash", async (place) => {
    const oracle = new OracleProcess(oracleOf([["at once", "dies"]]), FULL)
    try {
      expect((await heldUp(place, () => oracle.ask(["uses60 a", "fails200 b", "at once", "uses60 c", "fails200 d"], cut()))).map((a) => a.k)).toEqual(["ok", "timeout", "crash", "ok", "timeout"])
    } finally {
      oracle.close()
    }
  }, 60000)

  it("the start of an oracle is not the time of the case that follows it", async () => {
    const { command } = oracleOf([])
    const text = script([]).replace("while IFS=", "spin 200\nwhile IFS=")
    writeFileSync(command, text)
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
      expect(await heldUp("while the answer waits", () => runner.run([{ exportName: async ? "later" : "now", kind: "function", async, args: [140], timeoutMs: cut().next }]))).toEqual([{ k: "timeout", ms: 100 }])
      expect(runner.faults()).toEqual([])
      expect(runner.restarts).toBe(1)
    } finally {
      runner.close()
    }
  }, 60000)

  it("an oracle that cannot be asked before the case is asked for the case alone", async () => {
    const oracle = new OracleProcess(oracleOf([["{\"fn\":\"v:tsl-drt-sync#start@0\",\"args\":[]}", "dies"]]), FULL)
    try {
      expect((await oracle.ask(["uses60 a", "uses200 b", "uses60 c"], cut())).map((a) => a.k)).toEqual(["ok", "timeout", "ok"])
    } finally {
      oracle.close()
    }
  }, 60000)

  it.each(PLACES.flatMap((place) => [["per-module", place], ["per-call", place]] as const))("the TypeScript runner (%s), held up %s: the same", async (isolation, place) => {
    const file = join(dir, `held${count++}.ts`)
    writeFileSync(file, `const used = (): number => { const { user, system } = process.threadCpuUsage(); return (user + system) / 1000 }
export function f(ms: number, exits: boolean): number { for (const end = used() + ms; used() < end; ) { /* uses the processor */ } if (exits) process.exit(3); return 7 }
`)
    const runner = openTsRunner(file, { timeoutMs: FULL, isolation })
    const budget = cut()
    const call = (ms: number, exits = false): Promise<readonly TsOutcome[]> => runner.run([{ exportName: "f", kind: "function", async: false, args: [ms, exits], timeoutMs: budget.next }])
    try {
      const outcomes = (await heldUp(place, () => Promise.all([call(60), call(140), call(60), call(140), call(140), call(140, true), call(60), call(1, true)]))).flat()
      expect(outcomes.map((o) => o.k)).toEqual(["returned", "timeout", "returned", "timeout", "timeout", "timeout", "returned", "runner"])
      expect(outcomes[1]).toEqual({ k: "timeout", ms: 100 })
      expect(runner.faults()).toEqual([])
    } finally {
      runner.close()
    }
  }, 60000)

  it.each(["lean", "node"] as const)("the report of a run that is held up again and again is that of one that is not (%s)", async (side) => {
    const ways: Way[] = ["endless", "endless", "endless", 200, "ends", 200, "ends"]
    const all = options([{ [side]: ways }], { maxShrinks: 0 })
    const free = await runDrt(all)
    expect(free.functions[0]).toMatchObject({ ok: 2, cutShort: 2 })
    const timer = setInterval(() => block(150), 50)
    try {
      expect(await runDrt(all)).toEqual(free)
    } finally {
      clearInterval(timer)
    }
  }, 240000)

  it("an oracle that is held up instead is given its time: nothing is cut for it", async () => {
    const report = await run({ lean: ["endless", "endless", "endless", "pauses", "ends", 200, "pauses"] })
    expect(report.functions[0]).toMatchObject({ ok: 3, outside: { "div?": 4 }, cutShort: 1, harness: 0 })
  }, 120000)
})

describe("cases with no end on the Node side (T-P6-408)", () => {
  it("the same rule for the divergence `timeout/ok`: the others are cut and counted, the example comes from a full limit", async () => {
    const report = await run({ node: ["ends", "endless", "endless", "endless", "endless", "ends", 120] })
    expect(report.functions[0]).toMatchObject({ ok: 2, divergences: 5, cutShort: 2 })
    expect(report.verdict).toBe("fail")
    expect(report.divergences).toHaveLength(1)
    expect(report.divergences[0]).toMatchObject({ kind: "timeout/ok", status: "confirmed", caseIndex: 1, occurrences: 5, detail: "Node did not finish within 1800 ms; Lean answered ok {\"k\":\"int\",\"digits\":\"7\"}" })
    expect(report.divergences[0]!.minimal).toMatchObject({ detail: "Node did not finish within 1800 ms; Lean answered ok {\"k\":\"int\",\"digits\":\"7\"}", node: "timeout after 1800 ms" })
  }, 120000)
})

describe("the example of a divergence without an end (T-P6-408)", () => {
  it("a shrunk input that is only slow is not shown: it ends within the full limit", async () => {
    const report = await run({ node: ["endless"], others: 700 })
    expect(report.divergences).toHaveLength(1)
    expect(report.divergences[0]).toMatchObject({ kind: "timeout/ok", status: "confirmed", caseIndex: 0, minimal: null })
  }, 120000)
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
    const accounts: ProcessTime[] = [{ used: 0, queued: 0 }]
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
