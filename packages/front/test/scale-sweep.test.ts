import * as fs from "node:fs"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { API } from "typescript/unstable/sync"
import { afterAll, describe, expect, it } from "vitest"
import { programFlows, type SourceSpan, type TsirProgram } from "@ts-lean/tsir"
import { BUILTIN_FLOW_FACTS } from "@ts-lean/tsir/builtins"
import { extractProgram } from "../src/extract.ts"
import { MAX_SYNTAX_DEPTH } from "../src/nesting.ts"
import type { Node } from "../src/tsapi.ts"
import { memoInTests } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"

/** T-CHK-16 (C09.14, C09.22): a size and shape sweep of the front. `extractProgram` and the flow walk under it return a
 * result or a located refusal on every input below, never a `RangeError: Maximum call stack size exceeded` and never a
 * `ts-lean internal error`. The inputs are generated here (linear generation, nothing committed in bulk):
 *
 *  - SIZE: modules of 1k, 5k and 20k functions (each calling the previous: the call graph is as deep as the module is
 *    wide), a 50k-element array literal, a 50k-field object literal, a 5k-member union, a call with 50k arguments, a 1 MB
 *    string, and a function with 600k `@ts-ignore` comments (the trust list of one module is longer than a call spread
 *    can carry: `push(...trust)` threw);
 *  - SHAPE: nesting 2,000 deep (parentheses, arrays, objects, lambdas, conditionals, `else if` ladders, call chains,
 *    sums, concatenations, generic types), which the loader refuses `TSL-E006` at the first node past the bound;
 *  - the bound itself: the deepest source below it is extracted and translated, the first one past it is refused;
 *  - ill-typed library arguments that used to reach `ts-lean internal error: array literal of non-array type`.
 *
 * Every case runs `extractProgram` on a project of its own and then `programFlows` on the result. */

const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i)
const repeat = (text: string, n: number): string => text.repeat(n)

interface Run {
  /** The project directory (its `tsconfig.json` and `index.ts`), kept until the file's `afterAll`. */
  readonly dir: string
  readonly program: TsirProgram
  readonly statuses: ReadonlyMap<string, string>
  readonly counts: ReadonlyMap<string, number>
  readonly typeErrors: readonly string[]
  readonly flows: "ok" | string
  readonly ms: number
  /** The same run on {@link threadCpu}'s clock, in ms. */
  readonly cpu: number
}

/** The CPU time of the calling thread in ms (`process.threadCpuUsage`: Node 23.9 and 22.19).
 * Unlike the wall clock it counts neither the time the thread waits for a core nor the time it waits for the checker
 * process, so other processes change it little; unlike `process.cpuUsage` it does not count the threads V8
 * uses to compile and to collect. An older runtime that `engines` still admits has only the wall clock. */
const threadCpuUsage = (process as unknown as { readonly threadCpuUsage?: () => { readonly user: number; readonly system: number } }).threadCpuUsage
const HAS_THREAD_CPU = typeof threadCpuUsage === "function"
const threadCpu = (): number => {
  if (!HAS_THREAD_CPU) return performance.now()
  const { user, system } = threadCpuUsage!.call(process)
  return (user + system) / 1000
}

async function run(source: string): Promise<Run> {
  const dir = mkdtempSync(join(tmpdir(), "tslean-scale-"))
  dirs.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "esnext", strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, module: "nodenext", moduleResolution: "nodenext", noEmit: true, types: [] }, include: ["./**/*.ts"] }))
  writeFileSync(join(dir, "index.ts"), source)
  const typeErrors: string[] = []
  const started = Date.now()
  const startedCpu = threadCpu()
  const { program, outcomes } = await extractProgram(join(dir, "tsconfig.json"), {
    repoRoot: dir,
    onLoaded: (project) => {
      for (const error of project.errors) typeErrors.push(`${error.code} line ${error.span.line}`)
    },
  })
  let flows = "ok"
  try {
    programFlows(program, BUILTIN_FLOW_FACTS)
  } catch (error) {
    flows = String((error as Error).message)
  }
  const statuses = new Map<string, string>()
  const counts = new Map<string, number>()
  for (const o of outcomes) {
    const key = `${o.status}${o.codes.length === 0 ? "" : `:${o.codes.join(",")}`}`
    statuses.set(o.decl.split("#")[1] ?? o.decl, key)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return { dir, program, statuses, counts, typeErrors, flows, ms: Date.now() - started, cpu: threadCpu() - startedCpu }
}

/** The loader's refusal of a whole project (`TSL-E005`, `TSL-E006`): no modules, one located diagnostic. */
function loaderRefusal(r: Run): { readonly code: string; readonly span: SourceSpan; readonly message: string } | undefined {
  const d = r.program.diagnostics[0]
  return d === undefined || r.program.modules.length > 0 ? undefined : { code: d.code, span: d.span as SourceSpan, message: d.message }
}

/** The time limit of a case: on a hang only, no measurement (T-P6-193). It is wall-clock time, and that depends on what else the machine runs. */
const HANG_MS = 900_000
/** The budget of one extraction and its flow walk, on {@link threadCpu}'s clock (T-P6-193: it was 150 s of wall-clock time, and a linear lowering
 * took 153 s at a load of 86). It fails a cubic blow-up. Where the size matters the quotients of {@link extractScales} fail a quadratic one. */
const CPU_BUDGET_MS = HAS_THREAD_CPU ? 75_000 : 150_000
/** The budget of the rows with one literal of 50,000 parts. They take 7 to 10 s. A search through all fields for each field made it 52 s, which
 * stayed below the budget above until a busy machine made it 76 (T-P6-535). */
const WIDE_BUDGET_MS = HAS_THREAD_CPU ? 40_000 : 80_000

/** The bounds of {@link extractScales}, per case. All are quotients (T-P4-23: no absolute bound holds on both the GitHub
 * runner and the development machine). `growth` is the thread CPU time of n declarations against n/4 (T-P2-137). The other
 * two compare the extraction with a {@link checkerPass} over the same project, measured in the same thread right after it:
 *  - `cpu`: the thread CPU time of the extraction against that of the pass;
 *  - `roundTrips`: the requests the extraction sends to the checker process against those of the pass.
 *
 * What the calibration reads: the TypeScript 7 checker itself (another process, answering over its synchronous API),
 * through the raw `typescript/unstable/sync` objects and never through front's code. It opens its own API session on
 * the project, collects the same diagnostics `withProject` collects, and asks the native checker
 * (`getTypeAtLocation`, `typeToString`, `getPropertiesOfType`, `getTypeOfSymbol`) about every declared name. So it pays
 * for the requests and the decoding of their answers, and for none of front's code: not the checker adapter
 * (`CheckerAdapter`, `contain`, `wrapType` in `src/tsapi.ts`), not the loader's own passes, not the lowering. A
 * constant-factor slowdown anywhere in front raises the quotient; a slower host slows both sides. (Until review F1 of
 * T-P4-23 the pass read the checker through the adapter, and a slowdown there was not caught.)
 *
 * T-P6-122: the two sides were wall-clock times, and other processes moved the quotient over its bound (7.86 against 6)
 * on unchanged code. The CPU clock leaves out the waits, for a core and for the checker process, so it moves little with
 * the load, and a slowdown of front stands out more: an extraction made twice as slow has about 2.5 times the quotient.
 * It hides the checker's side of the cost, which the round trips cover: they are a count, the same in every run, so
 * their bound can be close. What neither sees is a question that costs the checker more at the same number of questions.
 *
 * Measured (T-P6-122 handoff). Unchanged code: the interfaces over 200 runs of this file at loads of 11 to 57, the
 * literals over 50 at loads of 20 to 57 (n is 20,000 there since the review of T-P6-122). Against it, the least single
 * measurement under the planted regressions: a walk of every declaration per literal (24 runs), 0.01 ms more per question
 * to the checker (`slower`, 21 runs), a copying checkpoint, and every question asked twice (3 runs or more each):
 *
 *   | case       | growth                          | cpu                                 | round trips             |
 *   | interfaces | 3.1 to 6.1, copy 13.8           | 3.4 to 6.7, slower 8.0              | 2.72 always, twice 5.43 |
 *   | literals   | 4.0 to 6.2, walk 7.8, copy 15.0 | 7.6 to 11.9, slower 14.3, walk 18.9 | 3.57 always, twice 7.07 |
 *
 * Each bound lies between the two, with one exception: `slower` on the literals had one measurement of 42 below 15. The
 * interfaces failed it in all 21 runs. The literals' cpu bound keeps its distance from 11.9 because the quotient rises
 * with the load (at most 9.2 in the 9 runs at 19 to 23, up to 11.9 above 40).
 *
 * T-P6-829: on GitHub the literals had 15.1 and 15.3, on one commit, and 3.93 round trips. It was front: the scan for values of type `any` asked the checker for the type of each
 * node alone, 25 of the 55 requests for a literal. It asks for 64 nodes at once now: 2.17 round trips always, and about a quarter less CPU time.
 *
 * `chain` (T-P6-193) is the module of functions that call each other. One checker pass over it takes only half a second of CPU time, too little to compare
 * with, so the mean of `passes` of them is taken. (Until T-P6-829 {@link CPU_BUDGET_MS} stood in its place. It is absolute: the extraction takes 30 s here
 * and 83 s on GitHub.) The quotient was 53 to 75 in six runs at loads of 59 to 95, under Node 22.22.0 and 26;
 * an extraction twice as slow has 106 or more. Growth 3.7 to 4.9 at loads of 34 to 101; round trips 19.33 always.
 *
 * `cpu` and `roundTrips` hold for uninstrumented code only: Stryker instruments front, not the checker pass. A change of
 * front that asks the checker more on purpose raises `roundTrips` here, with its reason. */
interface ScaleBounds {
  readonly growth: number
  readonly cpu: number
  readonly roundTrips: number
  /** How often the checker pass is made, 1 by default. */
  readonly passes?: number
}
const SCALE_BOUNDS = {
  chain: { growth: 7, cpu: 100, roundTrips: 21, passes: 6 },
  interfaces: { growth: 8, cpu: 7.5, roundTrips: 3 },
  literals: { growth: 7, cpu: 15, roundTrips: 2.6 },
} satisfies Record<string, ScaleBounds>

/** The requests `work` sends to the checker processes it opens. They are counted where every request of an API session
 * passes, the channel under `API.client`, which the package does not declare: a version of TypeScript that moves it makes
 * the count 0, and {@link extractScales} fails on that instead of judging nothing. */
async function countRoundTrips<A>(work: () => A | Promise<A>): Promise<{ readonly value: A; readonly roundTrips: number }> {
  type Send = (this: unknown, ...args: unknown[]) => unknown
  interface Session {
    readonly client?: { readonly channel?: { requestBytesSync?: Send } }
  }
  const prototype = API.prototype as unknown as { updateSnapshot: Send }
  const updateSnapshot = prototype.updateSnapshot
  const counted = new Set<unknown>()
  let roundTrips = 0
  // Opening a project is the first thing a session does, so its channel is counted from there.
  prototype.updateSnapshot = function (...args) {
    const channel = (this as Session).client?.channel
    const send = channel?.requestBytesSync
    if (channel !== undefined && send !== undefined && !counted.has(channel)) {
      counted.add(channel)
      channel.requestBytesSync = function (...request) {
        roundTrips++
        return send.apply(this, request)
      }
    }
    return updateSnapshot.apply(this, args)
  }
  try {
    const value = await work()
    return { value, roundTrips }
  } finally {
    prototype.updateSnapshot = updateSnapshot
  }
}

/** The calibration of {@link SCALE_BOUNDS}: the thread CPU ms of opening the project at `dir` in a fresh native API
 * session, collecting its diagnostics, and asking the native checker, for every name a top-level statement of
 * `index.ts` declares, its type and that type's text, and the type and text of each of its properties. It calls the
 * `typescript/unstable/sync` objects directly: no front module (adapter, loader, lowering) runs inside it. */
function checkerPass(dir: string): number {
  const started = threadCpu()
  const tsconfig = join(dir, "tsconfig.json")
  let answers = 0
  const api = new API({ cwd: dir })
  try {
    const snapshot = api.updateSnapshot({ openProjects: [tsconfig] })
    const project = snapshot.getProject(tsconfig) ?? snapshot.getProjects()[0]
    if (project === undefined) throw new Error(`checker pass: no project for ${tsconfig}`)
    const { program, checker } = project
    const fileName = join(dir, "index.ts")
    // The diagnostics withProject collects before any pass (a full check of the file), so both sides pay them.
    answers += program.getConfigFileParsingDiagnostics().length + program.getProgramDiagnostics().length + program.getGlobalDiagnostics().length
    answers += program.getSyntacticDiagnostics(fileName).length + program.getSemanticDiagnostics(fileName).length
    const file = program.getSourceFile(fileName)
    if (file === undefined) throw new Error(`checker pass: no source file ${fileName}`)
    file.forEachChild((statement: Node) => {
      const view = statement as unknown as { readonly name?: Node; readonly declarationList?: { readonly declarations: ReadonlyArray<{ readonly name: Node }> } }
      const names = view.name !== undefined ? [view.name] : (view.declarationList?.declarations ?? []).map((declaration) => declaration.name)
      for (const name of names) {
        const type = checker.getTypeAtLocation(name)
        if (type === undefined) continue
        answers += checker.typeToString(type).length
        for (const property of checker.getPropertiesOfType(type)) {
          const propertyType = checker.getTypeOfSymbol(property)
          if (propertyType !== undefined) answers += checker.typeToString(propertyType).length
        }
      }
      return undefined
    })
  } finally {
    api.close()
  }
  // A pass that asked nothing measures nothing: the quotient would compare the lowering with a project load alone.
  expect(answers).toBeGreaterThan(0)
  return threadCpu() - started
}

const SCALE_LOG = process.env.TSL_SCALE_LOG
/** `node:fs` as this file uses it (the packages declare node's modules by hand, without `appendFileSync`). */
const appendFileSync = (fs as unknown as { appendFileSync(path: string, text: string): void }).appendFileSync
const loadAverage = (): string => {
  try {
    return readFileSync("/proc/loadavg", "utf8").split(" ")[0] ?? "?"
  } catch {
    return "?"
  }
}

/** Extract `source(n)` and judge its cost by quotients of measures taken in this thread (T-P2-137, T-P4-23, T-P6-122):
 *  - growth: the CPU time of n declarations against n/4, under `bounds.growth`, which fails a lowering that is
 *    not linear (a walk of every declaration per declaration, a checkpoint that copies the mapper's tables);
 *  - host: the CPU time of n against a {@link checkerPass} over the same project, under `bounds.cpu`, which fails front
 *    (its checker adapter or its lowering) becoming a constant factor slower;
 *  - round trips: the checker requests of n against those of that pass, under `bounds.roundTrips`, which fails front
 *    asking the checker more.
 * The last two are judged on uninstrumented code only (`globalThis.__stryker__` is defined by Stryker's vitest setup),
 * and host only where the runtime has the CPU clock (its bound is no bound of wall-clock times).
 * n is large enough that each run takes seconds (a ratio of short timings is noise), and a warm-up run at n/16 keeps the
 * JIT's start-up cost out of the n/4 run. When a time quotient is over its bound the measurement is repeated once and the
 * lower quotient decides, and the output says so (a collection of the heap this thread shares with other test files can land on one run; a
 * lowering that is not linear, or slower, is over the bound in both). `check` judges the first n run's result.
 * `firstQuarter` is the first n/4 run, for a case that another test judges too; a repeated measurement makes its own. */
async function extractScales(name: string, source: (size: number) => string, n: number, bounds: ScaleBounds, check: (r: Run) => void, firstQuarter = () => run(source(n / 4))): Promise<void> {
  const instrumented = "__stryker__" in globalThis
  const measure = async (runQuarter: () => Promise<Run>) => {
    const quarter = await runQuarter()
    const { value: full, roundTrips } = await countRoundTrips(() => run(source(n)))
    const growth = full.cpu / quarter.cpu
    const times = `n/4: ${quarter.cpu.toFixed(0)}, n: ${full.cpu.toFixed(0)} (wall ${full.ms}), growth ${growth.toFixed(2)}`
    if (instrumented) return { full, growth, host: 0, asked: undefined, text: `${times}, checker pass not judged (instrumented)` }
    const passes = bounds.passes ?? 1
    const pass = await countRoundTrips(() => range(passes).reduce((cpu) => cpu + checkerPass(full.dir), 0) / passes)
    const host = full.cpu / pass.value
    const asked = { extraction: roundTrips, pass: pass.roundTrips / passes }
    return { full, growth, host: HAS_THREAD_CPU ? host : 0, asked, text: `${times}, checker pass: ${pass.value.toFixed(0)}, host ${host.toFixed(2)}, round trips ${asked.extraction} / ${asked.pass}` }
  }
  await run(source(n / 16))
  const first = await measure(firstQuarter)
  check(first.full)
  const over = first.growth >= bounds.growth || first.host >= bounds.cpu
  if (over) console.log(`scale-sweep: ${name} is over a bound and is measured again: ${first.text}`)
  const second = over ? await measure(() => run(source(n / 4))) : undefined
  const measured = `${HAS_THREAD_CPU ? "thread CPU" : "wall"} ms, ${first.text}${second === undefined ? "" : `; repeated: ${second.text}`}`
  // TSL_SCALE_LOG=<file> appends one line per case, so the quotients of passing runs (a loop, a loaded gate) can be read.
  if (SCALE_LOG !== undefined) appendFileSync(SCALE_LOG, `${name} ${n} load ${loadAverage()}: ${measured}\n`)
  expect(Math.min(first.growth, second?.growth ?? Infinity), `growth: ${measured}`).toBeLessThan(bounds.growth)
  expect(Math.min(first.host, second?.host ?? Infinity), `host: ${measured}`).toBeLessThan(bounds.cpu)
  if (first.asked !== undefined) {
    expect(first.asked.pass, `the requests of the checker pass are counted: ${measured}`).toBeGreaterThan(0)
    expect(first.asked.extraction, `the requests of the extraction are counted: ${measured}`).toBeGreaterThan(0)
    expect(first.asked.extraction / first.asked.pass, `round trips: ${measured}`).toBeLessThan(bounds.roundTrips)
  }
}

// ---------------------------------------------------------------------------
// SIZE
// ---------------------------------------------------------------------------

const chainOfFunctions = (n: number): string => range(n).map((i) => (i === 0 ? "export const f0 = (n: number): number => n" : `export const f${i} = (n: number): number => f${i - 1}(n) + 1`)).join("\n")

describe("size: a wide module is a result (T-CHK-16)", () => {
  const checkChain = (n: number) => (r: Run): void => {
    expect(r.typeErrors).toEqual([])
    expect(r.counts.get("extracted")).toBe(n)
    expect(r.flows).toBe("ok")
  }
  it("1000 functions, each calling the previous one, are all extracted and walked", async () => {
    checkChain(1_000)(await run(chainOfFunctions(1_000)))
  }, HANG_MS)

  // One run for two tests: the quarter of the 20,000 functions, and the 5,000 functions of the test after it. That order makes the run after
  // the warm-up of the first, as the growth needs it; alone, the second test makes it itself.
  const chainOf5000 = memoInTests(() => run(chainOfFunctions(5_000)))
  // T-P6-193: judged by the quotients too, not by a wall-clock budget.
  it("20000 functions, each calling the previous one, are all extracted and walked", async () => {
    await extractScales("chain", chainOfFunctions, 20_000, SCALE_BOUNDS.chain, checkChain(20_000), chainOf5000)
  }, HANG_MS)

  it("5000 functions, each calling the previous one, are all extracted and walked", async () => {
    checkChain(5_000)(await chainOf5000())
  }, HANG_MS)

  it("a 50,000-element array literal is extracted and walked", async () => {
    const r = await run(`export const xs: ReadonlyArray<number> = [${range(50_000).join(",")}]\nexport const f = (): number => xs.length`)
    expect(r.typeErrors).toEqual([])
    expect([...r.counts.keys()]).toEqual(["extracted"])
    expect(r.flows).toBe("ok")
    expect(r.cpu).toBeLessThan(WIDE_BUDGET_MS)
  }, HANG_MS)

  it("a 50,000-field object literal is extracted and walked (the slot lookup is indexed, not a scan per field)", async () => {
    const r = await run(`export const o = {${range(50_000).map((i) => `k${i}: ${i}`).join(",")}}\nexport const f = (): number => o.k1`)
    expect(r.typeErrors).toEqual([])
    expect([...r.counts.keys()]).toEqual(["extracted"])
    expect(r.flows).toBe("ok")
    expect(r.cpu).toBeLessThan(WIDE_BUDGET_MS)
  }, HANG_MS)

  // T-CHK-45 (C09.48): lowering is linear in the declarations of a module. Each top-level declaration is lowered under a
  // checkpoint of the type mapper; a checkpoint that copied the mapper's tables made N interfaces cost N x N entry copies
  // (20,000 interfaces took about 50 s).
  //
  // T-P4-23: the bound was an absolute 20 s, which the GitHub runner failed in half its runs and which caught the copy only
  // because the copy is slow in absolute terms. It is now the quotients of `extractScales`: the growth from n/4 to n
  // fails the copying checkpoint on any host, and the multiples of a checker pass fail a constant-factor slowdown. The
  // title keeps "within 20 s": it is the id of this test's budget in check-step 68 (`scripts/test-time-budgets.json`).
  it("20,000 interfaces in one module are extracted within 20 s (a checkpoint is a journal position, not a copy)", async () => {
    const n = 20_000
    const source = (size: number): string => range(size).map((i) => `export interface I${i} { readonly a${i}: number; readonly b: string }`).join("\n")
    await extractScales("interfaces", source, n, SCALE_BOUNDS.interfaces, (r) => {
      expect(r.typeErrors).toEqual([])
      expect([...r.counts]).toEqual([["typeOnly", n]])
      expect(r.flows).toBe("ok")
    })
  }, HANG_MS)

  // Each object literal maps its type and checks its keys: the record of that shape, the record's slot names and the tag
  // fields of the unions it is a variant of are index lookups, not a walk of every declaration per literal.
  //
  // T-P2-137: the growth from n/4 to n is the bound that fails those walks. A wall-clock bound alone failed in front's
  // instrumented mutation dry run (21.6 s against about 7 s uninstrumented), and it caught the regressions it guards only
  // on a loaded machine. Instrumentation slows both runs alike, so the ratio holds there too. n was 10,000.
  // T-P6-122: n is 20,000. The share of a quadratic walk grows with n, and at 10,000 the quotients of a walk overlapped
  // those of a linear lowering (1 of 24 runs of the walk passed). With the walk one measurement takes one to two
  // minutes, so the timeout leaves room for the repeat: the failure then names the quotients.
  // T-P4-23: the absolute 20 s bound T-P2-137 kept for the uninstrumented run failed on the GitHub runner in every run
  // (21 to 31 s for a linear lowering); it is now a multiple of a checker pass over the same project (`SCALE_BOUNDS`),
  // which fails the same constant-factor slowdown on both hosts.
  it("20,000 interfaces, each with an object literal of its record, are extracted in time linear in n (and within a multiple of a checker pass)", async () => {
    const n = 20_000
    const source = (size: number): string =>
      range(size)
        .map((i) => `export interface I${i} { readonly a${i}: number; readonly b: string }\nexport const v${i}: I${i} = { a${i}: ${i}, b: "s" }`)
        .join("\n")
    await extractScales("literals", source, n, SCALE_BOUNDS.literals, (r) => {
      expect(r.typeErrors).toEqual([])
      expect([...r.counts]).toEqual([["typeOnly", n], ["extracted", n]])
      expect(r.flows).toBe("ok")
    })
  }, HANG_MS)

  it("a union of 5,000 members is extracted", async () => {
    const r = await run(`export type U = ${range(5_000).map((i) => `"m${i}"`).join(" | ")}\nexport const f = (u: U): number => (u === "m1" ? 1 : 2)`)
    expect(r.typeErrors).toEqual([])
    expect(r.statuses.get("f")).toBe("extracted")
    expect(r.flows).toBe("ok")
    expect(r.cpu).toBeLessThan(CPU_BUDGET_MS)
  }, HANG_MS)

  it("a call with 50,000 arguments is a located refusal (a library spread form), not a crash", async () => {
    const r = await run(`export const g = (...xs: number[]): number => xs.length\nexport const f = (): number => g(${range(50_000).join(",")})`)
    expect(r.typeErrors).toEqual([])
    expect([...r.counts.keys()].every((k) => k === "extracted" || /^refused:TSL-E\d+$/.test(k))).toBe(true)
    expect(r.flows).toBe("ok")
    expect(r.cpu).toBeLessThan(CPU_BUDGET_MS)
  }, HANG_MS)

  it("a 1 MB string literal is extracted", async () => {
    const r = await run(`export const s = "${"a".repeat(1_000_000)}"\nexport const f = (): number => s.length`)
    expect(r.typeErrors).toEqual([])
    expect([...r.counts.keys()]).toEqual(["extracted"])
    expect(r.flows).toBe("ok")
    expect(r.cpu).toBeLessThan(CPU_BUDGET_MS)
  }, HANG_MS)

  it("600,000 @ts-ignore comments in one module are 600,000 assumptions (the trust list is appended in a loop, not spread into a call)", async () => {
    const r = await run(`export const f = (n: number): number => {\n${repeat("// @ts-ignore\n", 600_000)}return n\n}`)
    expect(r.typeErrors).toEqual([])
    expect(r.statuses.get("f")).toBe("extracted")
    const ignores = r.program.modules.flatMap((m) => m.assumptions).filter((a) => a.k === "tsIgnore")
    expect(ignores.length).toBe(600_000)
    expect(r.flows).toBe("ok")
    expect(r.cpu).toBeLessThan(CPU_BUDGET_MS)
  }, HANG_MS)
})

// ---------------------------------------------------------------------------
// SHAPE
// ---------------------------------------------------------------------------

const DEEP = 2_000
const shapes: ReadonlyArray<{ readonly name: string; readonly source: (n: number) => string }> = [
  { name: "parentheses", source: (n) => `export const f = (n: number): number => ${repeat("(", n)}n${repeat(")", n)}` },
  { name: "nested array literals", source: (n) => `export const f = (): unknown => ${repeat("[", n)}${repeat("]", n)}` },
  { name: "nested object literals", source: (n) => `export const f = (): unknown => ${repeat("{a: ", n)}1${repeat("}", n)}` },
  { name: "nested lambdas called at once", source: (n) => `export const f = (n: number): number => ${repeat("((x: number): number => ", n)}n${repeat(")(n)", n)}` },
  { name: "nested conditionals", source: (n) => `export const f = (n: number): number => ${range(n).map((i) => `n === ${i} ? ${i} : `).join("")}0` },
  { name: "an else-if ladder", source: (n) => `export const f = (n: number): number => { ${range(n).map((i) => `if (n === ${i}) { return ${i} } else `).join("")}{ return 0 } }` },
  { name: "a call chain", source: (n) => `export const f = (n: number): number => n${repeat(".valueOf()", n)}` },
  { name: "a left-nested sum", source: (n) => `export const f = (n: number): number => ${range(n).map(() => "n").join(" + ")}` },
  { name: "a left-nested string concatenation", source: (n) => `export const f = (s: string): string => ${range(n).map(() => "s").join(" + ")}` },
  { name: "nested generic types", source: (n) => `export const f = (x: ${repeat("ReadonlyArray<", n)}number${repeat(">", n)}): number => x.length` },
  { name: "nested blocks", source: (n) => `export const f = (n: number): number => { ${repeat("{ ", n)}${repeat("} ", n)} return n }` },
]

describe(`shape: nesting ${DEEP} deep is a located loader refusal, never a stack overflow (T-CHK-16)`, () => {
  for (const shape of shapes) {
    it(shape.name, async () => {
      const r = await run(shape.source(DEEP))
      expect(r.flows).toBe("ok")
      const refusal = loaderRefusal(r)
      expect(refusal?.code).toBe("TSL-E006")
      expect(refusal?.span.file).toBe("index.ts")
      expect(refusal?.span.line).toBeGreaterThanOrEqual(1)
      expect(refusal?.message).toContain(`${MAX_SYNTAX_DEPTH} levels`)
      expect(r.cpu).toBeLessThan(CPU_BUDGET_MS)
    }, HANG_MS)
  }
})

describe("the bound: the deepest source below it is read, the first one past it is refused (T-CHK-16)", () => {
  it("is the 256 levels spec 008 states for TSL-E006", () => {
    expect(MAX_SYNTAX_DEPTH).toBe(256)
  })

  // A parenthesised body is `ParenthesizedExpression` x n below arrow (depth 4) and ends in the identifier at depth 5 + n.
  const parenDepth = (n: number): number => 5 + n
  it("n parentheses reaching exactly the bound are extracted and walked", async () => {
    const n = MAX_SYNTAX_DEPTH - 5
    expect(parenDepth(n)).toBe(MAX_SYNTAX_DEPTH)
    const r = await run(shapes[0]!.source(n))
    expect(r.statuses.get("f")).toBe("extracted")
    expect(r.flows).toBe("ok")
    expect(r.program.diagnostics.map((d) => d.code)).not.toContain("TSL-E006")
  })

  it("one more level is the loader refusal, located at the first node past the bound", async () => {
    const r = await run(shapes[0]!.source(MAX_SYNTAX_DEPTH - 4))
    expect(loaderRefusal(r)?.code).toBe("TSL-E006")
  })

  it("two branches past the bound: the refusal is located in the FIRST one in source order (reviewer)", async () => {
    const branch = (leaf: string): string => `${"(".repeat(MAX_SYNTAX_DEPTH + 4)}${leaf}${")".repeat(MAX_SYNTAX_DEPTH + 4)}`
    const source = `export const f = (): number[] => [${branch("1")}, ${branch("2")}]`
    const firstBranchEnd = source.indexOf("), (") + 1
    const refusal = loaderRefusal(await run(source))
    expect(refusal?.code).toBe("TSL-E006")
    expect(refusal?.span.line).toBe(1)
    expect(refusal?.span.column).toBeLessThanOrEqual(firstBranchEnd)
  })

  it("the refusal names the first file and counts the others", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tslean-scale-"))
    dirs.push(dir)
    writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "esnext", strict: true, module: "nodenext", moduleResolution: "nodenext", noEmit: true, types: [] }, include: ["./**/*.ts"] }))
    for (const name of ["a", "b", "c"]) writeFileSync(join(dir, `${name}.ts`), shapes[0]!.source(MAX_SYNTAX_DEPTH))
    const { program } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
    expect(program.diagnostics).toHaveLength(1)
    expect(program.diagnostics[0]!.code).toBe("TSL-E006")
    expect(program.diagnostics[0]!.message).toContain("2 more source files nest past it too")
    expect(program.diagnostics[0]!.span.file).toBe("a.ts")
    expect(program.diagnostics[0]!.message).toContain("at a.ts:")
  })
})

// ---------------------------------------------------------------------------
// Ill-typed library arguments (C09.14, the flows.ts crash)
// ---------------------------------------------------------------------------

describe("an array literal at a position that is no array is not an internal error (T-CHK-16, C09.14)", () => {
  const cases: ReadonlyArray<{ readonly name: string; readonly source: string }> = [
    { name: "Number.parseFloat([[\"a\", 1]])", source: `export const f = (): number => Number.parseFloat([["a", 1]])` },
    { name: "Math.abs([1])", source: `export const f = (): number => Math.abs([1])` },
    { name: "a spread item at a string parameter", source: `export const f = (xs: ReadonlyArray<string>): number => Number.parseFloat([...xs])` },
    { name: "a tuple literal longer than its tuple type", source: `export const f = (): readonly [number] => [1, 2]` },
    { name: "an array literal where a record is declared", source: `export interface R { readonly a: number }\nexport const f = (): R => [1, 2]` },
  ]
  for (const c of cases) {
    it(c.name, async () => {
      const r = await run(c.source)
      // The program is ill-typed: the loader reports the type error (the CLI refuses on it before any pass runs, T-PIPE-04)...
      expect(r.typeErrors.length).toBeGreaterThan(0)
      // ...and the entry point still returns, with a flow walk that does not throw.
      expect(r.flows).toBe("ok")
    }, HANG_MS)
  }
})
