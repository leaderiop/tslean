import type { TsirExpr, TsirModule, TsirStmt, TsirType } from "@ts-lean/tsir"
import { extractProgram } from "@ts-lean/front"
import { solveQueries } from "@ts-lean/smt"
import { replayCounterexample } from "@ts-lean/smt/reify.ts"
import { resolve } from "node:path"

/** Exit codes: 0 report written; 2 usage/project problems. */

/** The spec-annotation diagnostics (EL-COMP-008, CCR-EL-157). */
const SPEC_CODES: ReadonlySet<string> = new Set(["TSL-E260", "TSL-E261", "TSL-E262", "TSL-E263"])

export interface AnalyzeArgs {
  bench: boolean
  out?: string
  project?: string
  depth: number
  timeoutMs: number
  help: boolean
}

export function parseAnalyzeArgs(argv: readonly string[]): AnalyzeArgs {
  const args: AnalyzeArgs = { bench: false, depth: 3, timeoutMs: 2000, help: false }
  let i = 0
  while (i < argv.length) {
    const a = argv[i]!
    if (a === "--bench") args.bench = true
    else if (a === "--out" || a === "-o") {
      const v = argv[++i]
      if (v !== undefined) args.out = v
    } else if (a === "--project" || a === "-p") {
      const v = argv[++i]
      if (v !== undefined) args.project = v
    } else if (a === "--depth") {
      const v = Number(argv[++i])
      if (Number.isInteger(v) && v > 0) args.depth = v
    } else if (a === "--timeout") {
      const v = Number(argv[++i])
      if (Number.isFinite(v) && v > 0) args.timeoutMs = v
    } else if (a === "--help" || a === "-h") args.help = true
    i++
  }
  return args
}

export const ANALYZE_HELP = `ts-lean analyze — bounded SMT analysis over a corpus

Usage: ts-lean analyze [--bench] [--project <tsconfig>] [--out file]
                      [--depth n] [--timeout ms]

Options:
  --bench                Also run the TSL-E5 seeded-bug bench (T-P4-07's
                         scalar-representable bug classes) and record the
                         median false-property → confirmed-counterexample
                         time.
  --project, -p <path>   tsconfig of the project to analyze
                         (default: fixtures/tsconfig.json)
  --out, -o <file>       Report path (default: .reports/tsl/smt/analyze.json)
  --depth <n>            Unroll depth per query (default 3)
  --timeout <ms>         Solver timeout per query (default 2000)

Exit codes:
  0  report written
  2  usage or project refusal

\`//@ requires <expr>\` / \`//@ ensures <expr>\` lines directly above a
function are its spec (\`__result\` names the result); annotations that
cannot be attached are listed as located diagnostics (TSL-E260–E263).

The report records, per analyzed function, the bounded verdict —
REFUTED (replay-confirmed on real TypeScript), unconfirmed (encoder bug,
TSL-S8), BOUNDED(N), or unknown — plus per-function and summary times.
No timestamps: the report content is a pure function of the corpus.`

const NUM: TsirType = { k: "num" }
const SPAN = { file: "bench.ts", start: 0, end: 0, line: 1, column: 1 }

function benchFn(name: string, paramId: string, body: readonly unknown[], ensures: readonly unknown[]): TsirModule {
  return {
    schemaVersion: "tsir/0",
    path: "bench.ts",
    types: [],
    functions: [
      {
        id: `v:bench.ts#${name}`,
        name,
        exported: true,
        typeParams: [],
        params: [{ id: paramId, name: "x", type: NUM }],
        result: NUM,
        throws: null,
        effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] },
        ownership: null,
        body: body as TsirStmt[],
        span: SPAN,
        specs: { requires: [], ensures: ensures as TsirExpr[] },
      },
    ],
    constants: [],
    externals: [],
    assumptions: [],
    diagnostics: [],
    project: { tsconfig: "tsconfig.json", compilerOptions: {}, typescriptVersion: "7.0.2" },
    dependencies: {},
    contentHash: "bench",
  } as unknown as TsirModule
}

// Bench expression variables must reference the encoder's declared symbols:
// the param id `l:bench.ts_<fn>_x` and the reserved `__result`.
const benchVar = (id: string) => ({ k: "var", ref: id, type: NUM, span: SPAN }) as unknown as TsirExpr
const RESULT = { k: "var", ref: "__result", type: NUM, span: SPAN } as unknown as TsirExpr
const lit = (n: number) => ({ k: "lit", value: n, type: NUM, span: SPAN }) as unknown as TsirExpr
const numOp = (op: string, ...args: readonly TsirExpr[]) =>
  ({ k: "num", op, args, type: NUM, span: SPAN }) as unknown as TsirExpr

/** The seeded-bug bench set: the T-P4-07 mutation classes representable as
 * scalar-numeric TSIR (the remaining classes — string order, slice
 * off-by-one on arrays, `??` short-circuit, evaluation order — need the
 * DRT lane's value coverage and are reported as skipped). */
export function benchSet(): readonly { readonly bug: string; readonly tsir: TsirModule; readonly source: string }[] {
  const mk = (name: string, body: (x: TsirExpr) => TsirExpr, ensures: (x: TsirExpr) => TsirExpr) => {
    const paramId = `l:bench.ts_${name}_x`
    const x = benchVar(paramId)
    return benchFn(name, paramId, [{ k: "return", value: body(x) }], [ensures(x)])
  }
  return [
    {
      // wrong arithmetic op: the body multiplies, the ensures claims add.
      bug: "wrong-arithmetic-op",
      tsir: mk("wrongOp", (x) => numOp("mul", x, x), (x) => numOp("eq", RESULT, numOp("add", x, x))),
      source: "export function wrongOp(x: number): number {\n  return x * x\n}\n",
    },
    {
      // Int.emod instead of Int.tmod: the body uses remainder, the ensures
      // claims the floored-division relation.
      bug: "emod-vs-tmod",
      tsir: mk("emodBug", (x) => numOp("mod", x, lit(3)), (x) => numOp("eq", RESULT, numOp("floorDiv", x, lit(3)))),
      source: "export function emodBug(x: number): number {\n  return x % 3\n}\n",
    },
    {
      // off-by-one bound: the body decrements, the ensures claims the
      // result never drops below the input.
      bug: "off-by-one-bound",
      tsir: mk("offByOne", (x) => numOp("sub", x, lit(1)), (x) => numOp("ge", RESULT, x)),
      source: "export function offByOne(x: number): number {\n  return x - 1\n}\n",
    },
    {
      // dropped negation: the body returns x, the ensures claims -x.
      bug: "dropped-negation",
      tsir: mk("droppedNeg", (x) => x, (x) => numOp("eq", RESULT, numOp("neg", x))),
      source: "export function droppedNeg(x: number): number {\n  return x\n}\n",
    },
  ]
}

interface FunctionVerdict {
  readonly module: string
  readonly fn: string
  readonly verdict: "REFUTED" | "unconfirmed" | "BOUNDED" | "unknown"
  readonly depth?: number
  readonly query?: string
  readonly reason?: string
  readonly ms: number
}

async function analyzeModule(mod: TsirModule, repoRoot: string, depth: number, timeoutMs: number): Promise<FunctionVerdict[]> {
  const verdicts: FunctionVerdict[] = []
  for (const fn of mod.functions) {
    const started = process.hrtime.bigint()
    let entries: FunctionVerdict[] = []
    try {
      const solved = await solveQueries(mod, fn.name, depth, { timeoutMs })
      entries = []
      for (const s of solved) {
        if (s.kind === "bounded") {
          entries.push({ module: mod.path, fn: fn.name, verdict: "BOUNDED", depth: s.depth, query: s.name, ms: 0 })
        } else if (s.kind === "unknown") {
          entries.push({ module: mod.path, fn: fn.name, verdict: "unknown", query: s.name, reason: s.reason, ms: 0 })
        } else {
          const evidence = await replayCounterexample(resolve(repoRoot, mod.path), mod, fn.name, {
            model: s.model,
            depth: s.depth,
            query: s.name === "no-fail" ? "no-fail" : "spec",
            exact: s.exact,
          })
          const reason = evidence.reason ?? (evidence.verdict === "REFUTED" ? "replay-confirmed on real TypeScript" : undefined)
          entries.push({
            module: mod.path,
            fn: fn.name,
            verdict: evidence.verdict === "REFUTED" ? "REFUTED" : "unconfirmed",
            depth: evidence.depth,
            query: s.name,
            ...(reason === undefined ? {} : { reason }),
            ms: 0,
          })
        }
      }
    } catch (error) {
      entries = [{ module: mod.path, fn: fn.name, verdict: "unknown", reason: error instanceof Error ? error.message : String(error), ms: 0 }]
    }
    const ms = Number(process.hrtime.bigint() - started) / 1e6
    verdicts.push(...entries.map((e) => ({ ...e, ms })))
  }
  return verdicts
}

/** Run the analyze pass and return the report object (pure: no timestamps). */
export async function runAnalyze(args: AnalyzeArgs): Promise<{ readonly report: Record<string, unknown>; readonly stdout: string }> {
  const project = args.project
  const explicit = project !== undefined
  const repoRoot = resolve(explicit ? project.replace(/[/\\]tsconfig\.json$/, "") : "fixtures")
  const tsconfig = project ?? "tsconfig.json"

  const functions: FunctionVerdict[] = []
  const specDiagnostics: { readonly code: string; readonly file: string; readonly line: number; readonly column: number; readonly message: string }[] = []
  try {
    const { program } = await extractProgram(tsconfig, { repoRoot })
    // `//@` annotations that could not be attached (T-PS-12): reported, never
    // silently dropped — the function is then analyzed without its spec.
    for (const d of program.diagnostics) {
      if (!SPEC_CODES.has(d.code)) continue
      specDiagnostics.push({ code: d.code, file: d.span.file, line: d.span.line, column: d.span.column, message: d.message })
    }
    for (const mod of program.modules) {
      // Default corpus scope: the apps fixtures. An explicit --project
      // analyzes everything it contains.
      if (!explicit && !mod.path.startsWith("apps/")) continue
      functions.push(...(await analyzeModule(mod, repoRoot, args.depth, args.timeoutMs)))
    }
  } catch (error) {
    throw new Error(`analyze: project refused: ${error instanceof Error ? error.message : String(error)}`)
  }

  let bench: Record<string, unknown> | undefined
  if (args.bench) {
    const entries: Array<{ bug: string; verdict: string; ms: number }> = []
    // Replay needs the real TypeScript: each seeded function is written to a
    // scratch module (a missing module once "confirmed" every bench entry:
    // the runner reported the import failure as a throw — T-PS-11).
    const { mkdtempSync, rmSync, writeFileSync } = await import("node:fs")
    const { tmpdir } = await import("node:os")
    const benchDir = mkdtempSync(resolve(tmpdir(), "tslean-bench-"))
    try {
    for (const { bug, tsir, source } of benchSet()) {
      const started = process.hrtime.bigint()
      let verdict = "unknown"
      let reason: string | undefined
      try {
        const solved = await solveQueries(tsir, tsir.functions[0]!.name, 3, { timeoutMs: args.timeoutMs })
        const cex = solved.find((s) => s.name === "spec" && s.kind === "counterexample")
        if (cex !== undefined && cex.kind === "counterexample") {
          const modulePath = resolve(benchDir, `${bug}.ts`)
          writeFileSync(modulePath, source)
          const evidence = await replayCounterexample(modulePath, tsir, tsir.functions[0]!.name, {
            model: cex.model,
            depth: cex.depth,
            query: cex.name === "no-fail" ? "no-fail" : "spec",
            exact: cex.exact,
          })
          verdict = evidence.verdict === "REFUTED" ? "REFUTED" : "unconfirmed"
          reason = evidence.reason
        } else if (solved.some((s) => s.kind === "bounded")) {
          verdict = "BOUNDED"
        } else if (solved.some((s) => s.kind === "unknown")) {
          const u = solved.find((s) => s.kind === "unknown")
          reason = u !== undefined && u.kind === "unknown" ? u.reason : undefined
        }
      } catch (error) {
        reason = error instanceof Error ? error.message : String(error)
      }
      entries.push({ bug, verdict, ms: Number(process.hrtime.bigint() - started) / 1e6, ...(reason === undefined ? {} : { reason }) })
    }
    } finally {
      rmSync(benchDir, { recursive: true, force: true })
    }
    const confirmed = entries.filter((e) => e.verdict === "REFUTED").map((e) => e.ms).sort((a, b) => a - b)
    const median = confirmed.length === 0 ? null : confirmed[Math.floor(confirmed.length / 2)]!
    bench = {
      set: "T-P4-07 scalar-representable classes (4 of 7; string/array/evaluation-order classes need the DRT lane)",
      entries,
      confirmedCount: confirmed.length,
      medianMs: median,
      // TSL-E5 soft target: median < 1000 ms.
      target: "median < 1000 ms (soft)",
    }
  }

  const summary = {
    functions: functions.length,
    refuted: functions.filter((f) => f.verdict === "REFUTED").length,
    unconfirmed: functions.filter((f) => f.verdict === "unconfirmed").length,
    bounded: functions.filter((f) => f.verdict === "BOUNDED").length,
    unknown: functions.filter((f) => f.verdict === "unknown").length,
    totalMs: Math.round(functions.reduce((n, f) => n + f.ms, 0)),
  }
  const report = {
    reportVersion: "smt-analyze/1",
    source: tsconfig,
    depth: args.depth,
    solverTimeoutMs: args.timeoutMs,
    summary,
    ...(bench === undefined ? {} : { bench }),
    functions,
    specDiagnostics,
  }
  const boundedShare = summary.functions === 0 ? 0 : Math.round((summary.bounded / summary.functions) * 100)
  const stdout = [
    `analyze: ${summary.functions} functions — ${summary.refuted} REFUTED, ${summary.bounded} BOUNDED, ${summary.unconfirmed} unconfirmed, ${summary.unknown} unknown (${summary.totalMs} ms)`,
    `TSL-C6 bounded share: ${boundedShare}% of analyzed functions`,
    ...specDiagnostics.map((d) => `spec annotation: ${d.file}:${d.line}:${d.column} ${d.code} ${d.message}`),
    ...(bench === undefined ? [] : [`TSL-E5 bench median: ${String((bench as { medianMs: number | null }).medianMs)} ms over ${(bench as { confirmedCount: number }).confirmedCount} confirmed seeded bug(s)`]),
  ].join("\n")
  return { report, stdout }
}

/** Canonical CLI entry point (see main.ts dispatcher). */
export async function run(argv: readonly string[]): Promise<number> {
  const args = parseAnalyzeArgs(argv)
  if (args.help) {
    console.log(ANALYZE_HELP)
    return 0
  }
  let result
  try {
    result = await runAnalyze(args)
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    return 2
  }
  const { writeFileSync, mkdirSync } = await import("node:fs")
  const out = args.out ?? ".reports/tsl/smt/analyze.json"
  const { dirname } = await import("node:path")
  mkdirSync(dirname(resolve(out)), { recursive: true })
  writeFileSync(resolve(out), `${JSON.stringify(result.report, null, 2)}\n`, "utf8")
  console.log(result.stdout)
  console.log(`analyze: report written to ${out}`)
  return 0
}
