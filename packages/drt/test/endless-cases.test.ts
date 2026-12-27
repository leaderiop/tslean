import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirType } from "@ts-lean/tsir"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { CaseBudget, processTime, usedMs } from "../src/given-time.ts"
import { OracleProcess, functionSeed, generateCases, mergeReports, runDrt } from "../src/run.ts"
import type { DrtFunction, DrtOptions, DrtReport } from "../src/run.ts"

/* T-P6-408: cases that have no end. The oracle is a shell script that is told what to do for each request, and takes its
 * time in processor time, so the rows do not depend on the load of the machine. The limits: 300 ms, 1.8 s for the retry,
 * and 30 ms once three cases of a declaration were confirmed to have no end. */
const LIMIT = 300
const STR: TsirType = { k: "str" }
const NUM: TsirType = { k: "num" }
const codec = valueCodec(typeTable([]))
/** What a side does with a case: answer, loop for ever, stop its own process, or answer after so many ms of processor time. */
type Way = "ends" | "endless" | "stops" | number
const chmod = chmodSync as unknown as (path: string, mode: number) => void

const quote = (s: string): string => `'${s.replaceAll("'", "'\\''")}'`
/** The requests of the oracle and what it does: `ways` by request line; any other line of the module is answered at once. */
const script = (ways: readonly (readonly [string, Way])[]): string => `#!/bin/bash
used() { read -r s < /proc/$$/stat; s=($s); u=$(((\${s[13]} + \${s[14]}) * 10)); }
spin() { used; local end=$((u + $1)); while [ $u -lt $end ]; do used; done; }
ok='{"ok":{"int":"7"}}'
while IFS= read -r line; do
  case "$line" in
${ways.filter(([, way]) => way !== "ends").map(([request, way]) => `    ${quote(request)}) ${way === "endless" ? "while :; do :; done" : way === "stops" ? "kill -STOP $$" : `spin ${way}; echo "$ok"`} ;;`).join("\n")}
    *stops*) kill -STOP $$ ;;
    *sleeps*) sleep 1.5; echo "$ok" ;;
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
}
/** One module for each plan, with a case for each of its ways: the first seed that draws a different input for each. */
function options(plans: readonly Plan[], over: Partial<DrtOptions> = {}): DrtOptions {
  const casesPerFunction = Math.max(...plans.map((p) => (p.lean ?? p.node)!.length))
  const functions = plans.map(() => fnOf(`m${count++}.ts`))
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
const used = (): number => { const { user, system } = process.threadCpuUsage(); return (user + system) / 1000 }
export function f(s: string): number {
  if (endless.has(s)) for (;;) { /* for ever */ }
  for (const end = slow.has(s) ? used() + slow.get(s)! : 0; used() < end; ) { /* uses the processor */ }
  return 7
}
`)
    })
    return { functions, codec, oracle: oracleOf(lean), modules: [], seed, casesPerFunction, timeoutMs: LIMIT, profile: "test", maxShrinks: 3, ...over }
  }
}
const run = async (plan: Plan, over: Partial<DrtOptions> = {}): Promise<DrtReport> => runDrt(options([plan], over))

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

  it("with `fullLimits` every case has the full time", async () => {
    const report = await run({ lean: ["endless", "endless", "endless", 120, "endless"] }, { fullLimits: true })
    expect(report.functions[0]).toMatchObject({ ok: 1, outside: { "div?": 4 } })
    expect(report.functions[0]).not.toHaveProperty("cutShort")
  }, 120000)

  it("lanes and shards change nothing: the count follows the order of the cases of each declaration", async () => {
    const all = options([{ lean: ["endless", "endless", "endless", 120, "ends"] }, { lean: ["ends", 120, "endless", "ends", "endless"] }])
    const [one, two, first, second] = await Promise.all([runDrt({ ...all, jobs: 1 }), runDrt({ ...all, jobs: 2 }), runDrt({ ...all, shard: { index: 0, count: 2 } }), runDrt({ ...all, shard: { index: 1, count: 2 } })])
    expect(one.functions.map((f) => [f.ok, f.outside["div?"], f.cutShort])).toEqual([[1, 4, 1], [3, 2, undefined]])
    expect(two).toEqual(one)
    expect(mergeReports([first, second])).toEqual(one)
  }, 240000)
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
  const ask = async (lines: readonly string[], patienceMs?: number): Promise<{ answers: readonly { k: string }[]; restarts: number }> => {
    const oracle = new OracleProcess(oracleOf([["endless", "endless"]]), LIMIT, patienceMs)
    try {
      return { answers: await oracle.ask(lines), restarts: oracle.restarts }
    } finally {
      oracle.close()
    }
  }

  it("is processor time: a request whose process waits longer than the limit on the wall is answered", async () => {
    expect(await ask(["sleeps", "next"])).toMatchObject({ answers: [{ k: "ok" }, { k: "ok" }], restarts: 0 })
  }, 60000)

  it("a process that loops has no answer; the next request goes to a new one", async () => {
    expect(await ask(["endless", "next"])).toMatchObject({ answers: [{ k: "timeout", ms: LIMIT }, { k: "ok" }] })
  }, 60000)

  it("a process that stands still is a fault of the machine: a harness failure, never `div?`", async () => {
    expect(await ask(["stops", "next"], 300)).toMatchObject({ answers: [{ k: "stuck", idleMs: 300 }, { k: "ok" }] })
    const report = await run({ lean: ["ends", "stops", "ends"] }, { patienceMs: 300 })
    expect(report.functions[0]).toMatchObject({ ok: 2, outOfModel: 0, harness: 1 })
    expect(report.harness[0]!.detail).toContain("the oracle process stood still for 300 ms")
    expect(report.verdict).toBe("fail")
  }, 60000)

  it("is read over all threads, and is unknown for a process that is not there", () => {
    const { pid } = (globalThis as unknown as { process: { pid: number } }).process
    const before = usedMs(pid)!
    const until = Date.now() + 120
    while (Date.now() < until) { /* uses the processor */ }
    const after = processTime(pid)!
    expect(after.used).toBeGreaterThan(before)
    expect(after.queued).toBeGreaterThanOrEqual(0)
    expect(usedMs(undefined)).toBeNull()
    expect(processTime(2 ** 30)).toBeNull()
  })
})
