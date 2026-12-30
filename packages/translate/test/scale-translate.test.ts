import * as fs from "node:fs"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirStmt, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { translate } from "../src/translation.ts"
import type { Translation } from "../src/translation.ts"
import { functionOf, moduleOf } from "./support/translate-one.ts"

/** T-OUT-22 (C10.19, D-05): `translate()` takes time linear in the locals of a function and in the declarations of a
 * module. Two costs were quadratic: the scoped renaming of locals (`scoped-names.ts` `bind`) copied the function's whole
 * environment per binding (20,000 locals: 32 s), and every declaration recomputed the Lean names of every function,
 * constant and type of its module to reserve them from its fresh supply (`lean-names.ts` `declarationNames`; a class of
 * 5,000 methods: 17 s).
 *
 * Each case is generated here (linearly; nothing is committed in bulk) and translated at a size and at a quarter of it. A
 * linear translator takes about four times as long for four times the input, a quadratic one about sixteen times; the
 * ratio is asserted under 8, next to a generous absolute budget, because the absolute time alone would flake on the loaded
 * gate. The ratio's verdict must not depend on the load of the machine (T-TRK-38, D-01), so the sizes are compared on the
 * time the test's own thread spent on the CPU, as the median of several interleaved runs (see {@link linearIn}). The
 * emitted text is not under test here: the name-capture, name-collision and shadowing tests pin it, and the TSIR goldens,
 * the Lean corpus and the report digest regenerate byte-identical. */

/** The absolute budget of the full size, on a loaded machine, in wall-clock ms: a hang guard, not the verdict. */
const BUDGET_MS = 10_000
/** The full size is compared with a quarter of it. At 4x the input a linear translator takes about 4x, a quadratic one
 * about 16x, so {@link MAX_RATIO} sits a factor 2 from both (T-TRK-38: at n / 2 the threshold 3 sat a factor 1.5 from
 * linear, and loaded gates crossed it at 3.27 and 3.41). */
const SPLIT = 4
/** The largest admitted ratio between the full size and a quarter of it (linear: about 4; quadratic: about 16). */
const MAX_RATIO = 8
/** Runs per size, interleaved; the median counts. */
const RUNS = 7

const PATH = "input.ts"
const SPAN = { file: PATH, start: 0, end: 0, line: 1, column: 1 }
const NUM: TsirType = { k: "num" }
const lit = (value: number): TsirExpr => ({ k: "lit", value, type: NUM, span: SPAN }) as unknown as TsirExpr
const variable = (ref: string, type: TsirType = NUM): TsirExpr => ({ k: "var", ref, type, span: SPAN }) as unknown as TsirExpr
const ret = (value: TsirExpr): TsirStmt => ({ k: "return", value }) as unknown as TsirStmt
const num = (op: string, args: readonly TsirExpr[], type: TsirType = NUM): TsirExpr => ({ k: "num", op, args, type, span: SPAN }) as unknown as TsirExpr

/* ------------------------------------------------------------------ *
 * The generated cases
 * ------------------------------------------------------------------ */

/** One function of `n` independent locals, `const aI = I`, then `return a0`: the shape of the reviewer's probe. */
function locals(n: number): TsirModule {
  const body: TsirStmt[] = []
  for (let i = 0; i < n; i++) body.push({ k: "let", id: `l:a${i}`, name: `a${i}`, type: NUM, mutable: false, init: lit(i) } as unknown as TsirStmt)
  body.push(ret(variable("l:a0")))
  return moduleOf(PATH, { functions: [functionOf(PATH, "f", { result: NUM, body })] })
}

/** A class of `n` methods, the way the front-end lowers it (`lowerClass`): the record type `C` and one module function
 * `C.mI` per method, whose first parameter is `self : C`. */
function classMethods(n: number): TsirModule {
  const type = { k: "record", id: `t:${PATH}#C`, name: "C", fields: [{ name: "x", type: NUM, optional: false }], exact: true } as unknown as TsirTypeDecl
  const self: TsirType = { k: "ref", decl: `t:${PATH}#C` } as unknown as TsirType
  const functions = Array.from({ length: n }, (_, i) => functionOf(PATH, `C.m${i}`, { params: { self }, result: NUM, body: [ret(lit(i))] }))
  return moduleOf(PATH, { types: [type], functions })
}

/** `n` top-level functions, `function fI() { return I }`. */
function topLevel(n: number): TsirModule {
  return moduleOf(PATH, { functions: Array.from({ length: n }, (_, i) => functionOf(PATH, `f${i}`, { result: NUM, body: [ret(lit(i))] })) })
}

/* ------------------------------------------------------------------ *
 * The measurement
 * ------------------------------------------------------------------ */

/** The CPU time of the calling thread in ms, where the runtime has it (`process.threadCpuUsage`: Node 23.9, also in the
 * Node 22 line; the 22.23 and 26.13 of this machine both have it). Unlike the wall clock it does not count the time the
 * thread waits for a core on a loaded machine; unlike `process.cpuUsage` it does not count V8's concurrent GC
 * and compiler helper threads. Without it (an older runtime: `engines` admits Node 22.12) the ratio falls back to the wall
 * clock, still as a median of interleaved runs. */
const threadCpuUsage = (process as unknown as { readonly threadCpuUsage?: () => { readonly user: number; readonly system: number } }).threadCpuUsage
const threadCpu: (() => number) | undefined =
  typeof threadCpuUsage === "function"
    ? () => {
        const { user, system } = threadCpuUsage.call(process)
        return (user + system) / 1000
      }
    : undefined
const CLOCK = threadCpu === undefined ? "wall ms" : "thread CPU ms"

const SCALE_LOG = (process as unknown as { readonly env: Readonly<Record<string, string | undefined>> }).env.TSL_SCALE_LOG
/** `node:fs` as this file uses it (the packages declare node's modules by hand, without `appendFileSync`). */
const files = fs as unknown as { appendFileSync(path: string, text: string): void; readFileSync(path: string, encoding: "utf8"): string }
const loadAverage = (): string => {
  try {
    return files.readFileSync("/proc/loadavg", "utf8").split(" ")[0] ?? "?"
  } catch {
    return "?"
  }
}

/** One translation of `mod`: its wall-clock time and its time on the ratio's clock, in ms. */
function timed(mod: TsirModule): { readonly wall: number; readonly time: number; readonly translation: Translation } {
  const cpu = threadCpu?.()
  const start = performance.now()
  const translation = translate([mod])
  const wall = performance.now() - start
  return { wall, time: threadCpu === undefined ? wall : threadCpu() - cpu!, translation }
}

const median = (xs: readonly number[]): number => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!

/** One measurement of {@link linearIn}: the ratio of the medians, the fastest full-size wall clock, its description, and the
 * last full-size translation. */
interface Measurement {
  readonly ratio: number
  readonly fullWall: number
  readonly measured: string
  readonly translation: Translation
}

/** {@link RUNS} runs of each size, interleaved, on the ratio's clock (see {@link linearIn}). A full-size run over the budget
 * stops the measurement (a quadratic translator fails at once). */
function measure(smallCase: TsirModule, fullCase: TsirModule, n: number): Measurement {
  const small: number[] = []
  const full: number[] = []
  let fullWall = Infinity
  let translation: Translation | undefined
  for (let run = 0; run < RUNS; run++) {
    small.push(timed(smallCase).time)
    translation = undefined
    const last = timed(fullCase)
    full.push(last.time)
    fullWall = Math.min(fullWall, last.wall)
    translation = last.translation
    if (last.wall > BUDGET_MS) break
  }
  const ratio = median(full) / Math.max(median(small), 1)
  const measured = `${CLOCK}, median of ${full.length} runs: ${n / SPLIT}: ${median(small).toFixed(0)}, ${n}: ${median(full).toFixed(0)}, ratio ${ratio.toFixed(2)}; fastest ${n} wall ${fullWall.toFixed(0)} ms`
  return { ratio, fullWall, measured, translation: translation! }
}

/** Translate the case at `n / SPLIT` and at `n`; assert the budget and the ratio. Returns the full size's translation.
 *
 * T-TRK-38: the ratio compares the MEDIAN of {@link RUNS} runs of each size, timed alternately on the calling thread's
 * CPU clock. The fastest of a few wall-clock runs (T-OUT-22) was biased by sample length under load: a short run escapes
 * preemption far more often than a run several times as long, so the small size's minimum fell towards its idle cost
 * while the full size's did not, and the ratio rose with the load. A median is estimated the same way for both sizes,
 * alternation lets a load that comes and goes weigh on both alike, and the CPU clock drops the time spent waiting for a
 * core. Only the last full-size translation is kept (for the caller's assertions), and it is dropped before the next
 * full run, so every run of either size allocates over the same live heap. One untimed small run first compiles the
 * translator.
 *
 * T-P4-23: one measurement of the linear translator once crossed the bound on the GitHub runner (20,000 locals, ratio
 * 8.01, in 1 of 16 runs; 4.7 to 5.3 on the development machine, idle, loaded or pinned to 4 cores beside 4 busy loops,
 * so it was not reproduced). A likely cause is garbage collection: the thread CPU clock counts the collector's work on
 * the test's own thread, for a heap the test shares with the other files of its worker (`isolate: false`), and a full
 * collection lands on a large run more often than on a small one. A one-off of that kind inflates one measurement, so a
 * measurement over the bound is repeated once, and the lower of the two ratios decides. A translator
 * that is not linear is over the bound in both (quadratic: about 16, measured in the T-P4-23 handoff), and a full-size
 * run over the budget fails at once, without a repeat. */
function linearIn(generate: (n: number) => TsirModule, n: number): Translation {
  const smallCase = generate(n / SPLIT)
  const fullCase = generate(n)
  translate([smallCase])
  const first = measure(smallCase, fullCase, n)
  const second = first.ratio >= MAX_RATIO && first.fullWall <= BUDGET_MS ? measure(smallCase, fullCase, n) : undefined
  const decisive = second !== undefined && second.ratio < first.ratio ? second : first
  const measured = second === undefined ? first.measured : `${first.measured}; repeated: ${second.measured}`
  // TSL_SCALE_LOG=<file> appends one line per case, so the ratios of passing runs (a loop, a loaded gate) can be read.
  if (SCALE_LOG !== undefined) files.appendFileSync(SCALE_LOG, `${generate.name} ${n} load ${loadAverage()}: ${measured}\n`)
  expect(decisive.fullWall, `under ${BUDGET_MS} ms (${measured})`).toBeLessThan(BUDGET_MS)
  expect(decisive.ratio, `ratio under ${MAX_RATIO} (${measured})`).toBeLessThan(MAX_RATIO)
  expect(decisive.translation.projectRefusals).toEqual([])
  return decisive.translation
}

/* ------------------------------------------------------------------ *
 * The tests
 * ------------------------------------------------------------------ */

describe("translate() is linear in the locals of a function (scoped-names.ts: no copy of the environment per binding)", () => {
  it("20,000 locals in one function", () => {
    const translation = linearIn(locals, 20_000)
    // The function is far over the Lean elaboration budget (T-OUT-21), so it is refused, located, after its emission: the
    // renaming of its locals ran (it comes first, `LeanNames.forDeclaration`).
    const outcome = translation.declarations.get(`v:${PATH}#f`)
    expect(outcome?.status).toBe("refused")
    expect(outcome?.status === "refused" ? outcome.code : undefined).toBe("TSL-E500")
  }, 180_000)
})

describe("translate() is linear in the declarations of a module (lean-names.ts: the module's names once per module)", () => {
  it("5,000 methods of one class", () => {
    const translation = linearIn(classMethods, 5_000)
    expect([...translation.declarations.values()].filter((d) => d.kind === "function" && d.status === "emitted")).toHaveLength(5_000)
  }, 180_000)

  it("5,000 top-level functions", () => {
    const translation = linearIn(topLevel, 5_000)
    expect([...translation.declarations.values()].filter((d) => d.kind === "function" && d.status === "emitted")).toHaveLength(5_000)
  }, 180_000)
})

describe("what is asked of each function of a module (T-P6-711)", () => {
  /** How often `translate` reads the name of a function, for a class of `n` methods. */
  const namesRead = (n: number): number => {
    let reads = 0
    const mod = classMethods(n)
    const counted = mod.functions.map((fn) => Object.defineProperty({ ...fn }, "name", { enumerable: true, get: () => (reads++, fn.name) }))
    expect(translate([{ ...mod, functions: counted }]).declarations.size).toBeGreaterThan(n)
    return reads
  }

  it("four times the methods of a class read four times the names, not sixteen: no method searches the others for its constructor", () => {
    const few = namesRead(50)
    expect(few).toBeGreaterThan(50)
    expect(namesRead(200) / few).toBeLessThan(5)
  })
})

describe("the module's reserved names reach every declaration (the per-module layer is shared, not lost)", () => {
  // `p` counts up in a loop: alone, its supply invents `loop_1` (and `loop_1_st`, `loop_1_…` from it), `lt_2` and
  // `add_3`. Beside module functions spelled like those candidates, the supply skips them: a function spelled exactly like
  // a candidate (`lt_2`), and one that extends a candidate with `_…` (`loop_1_st`). The module `a.ts` is emitted first,
  // so a layer built for the first module and reused for `b.ts` would be seen.
  const loopUp = (path: string): TsirModule["functions"][number] =>
    functionOf(path, "p", {
      params: { a: NUM },
      result: NUM,
      body: [
        { k: "let", id: "l:s", name: "s", type: NUM, mutable: true, init: variable("l:a") } as unknown as TsirStmt,
        {
          k: "loop",
          init: [],
          cond: num("lt", [variable("l:s"), lit(10)], { k: "bool" } as TsirType),
          update: [],
          body: [{ k: "assign", target: { k: "local", local: "l:s" }, value: num("add", [variable("l:s"), lit(1)]) }],
        } as unknown as TsirStmt,
        ret(variable("l:s")),
      ],
    })
  const constant = (path: string, name: string): TsirModule["functions"][number] => functionOf(path, name, { result: NUM, body: [ret(lit(0))] })
  const invented = (translation: Translation, path: string): readonly string[] => {
    const outcome = translation.declarations.get(`v:${path}#p`)
    expect(outcome?.status).toBe("emitted")
    return outcome?.status === "emitted" ? outcome.invented : []
  }

  it("alone, `p` invents the candidates the namesakes below are spelled like", () => {
    expect(invented(translate([moduleOf("b.ts", { functions: [loopUp("b.ts")] })]), "b.ts")).toEqual(["loop_1", "lt_2", "add_3"])
  })

  it("beside its namesakes, `p` invents none of their names, nor a name one of them extends with `_…`", () => {
    const namesakes = ["loop_1_st", "lt_2", "lt_3", "lt_4", "lt_5", "add_3", "add_4", "add_5", "add_6"]
    const translation = translate([
      moduleOf("a.ts", { functions: [loopUp("a.ts"), constant("a.ts", "q")] }),
      moduleOf("b.ts", { functions: [loopUp("b.ts"), ...namesakes.map((name) => constant("b.ts", name))] }),
    ])
    expect(translation.projectRefusals).toEqual([])
    const names = invented(translation, "b.ts")
    expect(names).toHaveLength(3)
    for (const name of names) {
      expect(namesakes, name).not.toContain(name)
      expect(namesakes.filter((held) => held.startsWith(`${name}_`)), name).toEqual([])
    }
    // `a.ts` has no namesakes: its supply is the one `p` has alone.
    expect(invented(translation, "a.ts")).toEqual(["loop_1", "lt_2", "add_3"])
  })
})
