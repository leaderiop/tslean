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

The report records, per query of each analyzed function (\`spec\`,
\`no-fail\`), the bounded verdict — REFUTED (replay-confirmed on real
TypeScript), unconfirmed (encoder bug, TSL-S8), BOUNDED(N), or unknown —
plus per-function and summary times. The summary and the bench label one
verdict per function, the weakest claim its queries support: REFUTED when
one query is replay-confirmed, BOUNDED only when every query is bounded,
otherwise unconfirmed or unknown with that query's reason. The summary's
\`queries\` counts the answered queries by verdict (every unconfirmed
counterexample, TSL-S8).
No timestamps: the report content is a pure function of the corpus.`

const NUM: TsirType = { k: "num" }
const SPAN = { file: "bench.ts", start: 0, end: 0, line: 1, column: 1 }

function benchFn(name: string, paramId: string, body: readonly unknown[], ensures: readonly unknown[]): TsirModule {
  return {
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

export type Verdict = "REFUTED" | "unconfirmed" | "BOUNDED" | "unknown"

/** One query's verdict (or an aggregate of several, see aggregateVerdict). */
export interface QueryVerdict {
  readonly verdict: Verdict
  readonly query?: string
  readonly depth?: number
  readonly reason?: string
}

interface FunctionVerdict extends QueryVerdict {
  readonly module: string
  readonly fn: string
  readonly ms: number
}

/** The reason of an aggregate over no query at all: nothing was established. */
export const NO_QUERY_REASON = "no query planned: the function has no `//@ ensures` and its result is not a number"

/**
 * The verdict of a function (or bench entry) from the verdicts of its
 * queries (T-PS-21). An aggregate never claims more than its queries
 * established (ADR-EL-015):
 * - REFUTED is an existential claim (a replay-confirmed failing input), so
 *   one REFUTED query establishes it; the first one is returned;
 * - BOUNDED is a universal claim, so it needs EVERY query bounded (and at
 *   least one query); its depth is the smallest query depth;
 * - otherwise the first unconfirmed query (a counterexample replay did not
 *   confirm — an encoder bug or a havoc artifact, TSL-S8), else the first
 *   unknown one, with its reason.
 */
export function aggregateVerdict(parts: readonly QueryVerdict[]): QueryVerdict {
  if (parts.length === 0) return { verdict: "unknown", reason: NO_QUERY_REASON }
  for (const rank of ["REFUTED", "unconfirmed", "unknown"] as const) {
    const hit = parts.find((p) => p.verdict === rank)
    if (hit !== undefined) return hit
  }
  const depths = parts.flatMap((p) => (p.depth === undefined ? [] : [p.depth]))
  return { verdict: "BOUNDED", ...(depths.length === 0 ? {} : { depth: Math.min(...depths) }) }
}

/** One solved query (solve.ts's SolvedQuery; the package exports the driver only). */
export type SolvedQuery = Awaited<ReturnType<typeof solveQueries>>[number]
type Counterexample = Extract<SolvedQuery, { readonly kind: "counterexample" }>

/** The verdict of one solved query; a counterexample goes through `replay`
 * (the only way to REFUTED, TSL-S8). */
async function queryVerdict(s: SolvedQuery, replay: (cex: Counterexample) => Promise<QueryVerdict>): Promise<QueryVerdict> {
  if (s.kind === "bounded") return { verdict: "BOUNDED", query: s.name, depth: s.depth }
  if (s.kind === "unknown") return { verdict: "unknown", query: s.name, reason: s.reason }
  return { ...(await replay(s)), query: s.name }
}

/**
 * The label of a bench entry from its solved queries (T-PS-21). The `spec`
 * query (the seeded false property) is decided first; a REFUTED answer ends
 * the entry (the remaining counterexamples are not replayed, so the entry's
 * time stays the false-property → confirmed-counterexample time). Every
 * other query counts: a `spec` BOUNDED beside a `no-fail` counterexample,
 * or a `no-fail` BOUNDED beside a `spec` timeout, is never BOUNDED.
 */
export async function benchEntryVerdict(
  solved: readonly SolvedQuery[],
  replay: (cex: Counterexample) => Promise<QueryVerdict>,
): Promise<QueryVerdict> {
  const ordered = [...solved.filter((s) => s.name === "spec"), ...solved.filter((s) => s.name !== "spec")]
  const parts: QueryVerdict[] = []
  for (const s of ordered) {
    const v = await queryVerdict(s, replay)
    if (v.verdict === "REFUTED") return v
    parts.push(v)
  }
  return aggregateVerdict(parts)
}

/**
 * Per-query counts of report rows (T-PS-21 review). Only rows of an answered
 * query (with a `query` name) count: a function with no planned query, or
 * whose solve threw, has one function-level `unknown` row that answers no
 * query. The per-function summary cannot carry these counts: a function
 * REFUTED by one query hides an unconfirmed counterexample of another, and
 * TSL-S8 counts every unconfirmed counterexample.
 */
export function summarizeQueries(rows: readonly QueryVerdict[]): {
  readonly total: number
  readonly refuted: number
  readonly unconfirmed: number
  readonly bounded: number
  readonly unknown: number
} {
  const answered = rows.filter((r) => r.query !== undefined)
  const count = (v: Verdict) => answered.filter((r) => r.verdict === v).length
  return {
    total: answered.length,
    refuted: count("REFUTED"),
    unconfirmed: count("unconfirmed"),
    bounded: count("BOUNDED"),
    unknown: count("unknown"),
  }
}

async function analyzeModule(
  mod: TsirModule,
  repoRoot: string,
  depth: number,
  timeoutMs: number,
): Promise<{ readonly rows: FunctionVerdict[]; readonly functions: Array<QueryVerdict & { readonly ms: number }> }> {
  const rows: FunctionVerdict[] = []
  const functions: Array<QueryVerdict & { readonly ms: number }> = []
  for (const fn of mod.functions) {
    const started = process.hrtime.bigint()
    let parts: QueryVerdict[] = []
    try {
      const solved = await solveQueries(mod, fn.name, depth, { timeoutMs })
      const replay = async (s: Counterexample): Promise<QueryVerdict> => {
        const evidence = await replayCounterexample(resolve(repoRoot, mod.path), mod, fn.name, {
          model: s.model,
          depth: s.depth,
          query: s.name === "no-fail" ? "no-fail" : "spec",
          exact: s.exact,
        })
        const reason = evidence.reason ?? (evidence.verdict === "REFUTED" ? "replay-confirmed on real TypeScript" : undefined)
        return {
          verdict: evidence.verdict === "REFUTED" ? "REFUTED" : "unconfirmed",
          depth: evidence.depth,
          ...(reason === undefined ? {} : { reason }),
        }
      }
      parts = []
      for (const s of solved) parts.push(await queryVerdict(s, replay))
      // A function with no planned query is listed, unknown: dropping it
      // would shrink the TSL-C6 denominator (T-PS-21).
      if (parts.length === 0) parts = [{ verdict: "unknown", reason: NO_QUERY_REASON }]
    } catch (error) {
      parts = [{ verdict: "unknown", reason: error instanceof Error ? error.message : String(error) }]
    }
    const ms = Number(process.hrtime.bigint() - started) / 1e6
    // Row keys in the smt-analyze/1 order: verdict, depth, query, reason, ms.
    rows.push(
      ...parts.map((p) => ({
        module: mod.path,
        fn: fn.name,
        verdict: p.verdict,
        ...(p.depth === undefined ? {} : { depth: p.depth }),
        ...(p.query === undefined ? {} : { query: p.query }),
        ...(p.reason === undefined ? {} : { reason: p.reason }),
        ms,
      })),
    )
    functions.push({ ...aggregateVerdict(parts), ms })
  }
  return { rows, functions }
}

/** Run the analyze pass and return the report object (pure: no timestamps). */
export async function runAnalyze(args: AnalyzeArgs): Promise<{ readonly report: Record<string, unknown>; readonly stdout: string }> {
  const project = args.project
  const explicit = project !== undefined
  const repoRoot = resolve(explicit ? project.replace(/[/\\]tsconfig\.json$/, "") : "fixtures")
  const tsconfig = project ?? "tsconfig.json"

  const functions: FunctionVerdict[] = []
  // One aggregate per analyzed function (the summary's unit; rows are per query).
  const perFunction: Array<QueryVerdict & { readonly ms: number }> = []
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
      const analyzed = await analyzeModule(mod, repoRoot, args.depth, args.timeoutMs)
      functions.push(...analyzed.rows)
      perFunction.push(...analyzed.functions)
    }
  } catch (error) {
    throw new Error(`analyze: project refused: ${error instanceof Error ? error.message : String(error)}`)
  }

  let bench: Record<string, unknown> | undefined
  if (args.bench) {
    const entries: Array<{ bug: string; verdict: Verdict; query?: string; reason?: string; ms: number }> = []
    // Replay needs the real TypeScript: each seeded function is written to a
    // scratch module (a missing module once "confirmed" every bench entry:
    // the runner reported the import failure as a throw — T-PS-11).
    const { mkdtempSync, rmSync, writeFileSync } = await import("node:fs")
    const { tmpdir } = await import("node:os")
    const benchDir = mkdtempSync(resolve(tmpdir(), "tslean-bench-"))
    try {
    for (const { bug, tsir, source } of benchSet()) {
      const started = process.hrtime.bigint()
      let label: QueryVerdict
      try {
        const fnName = tsir.functions[0]!.name
        const solved = await solveQueries(tsir, fnName, 3, { timeoutMs: args.timeoutMs })
        const modulePath = resolve(benchDir, `${bug}.ts`)
        label = await benchEntryVerdict(solved, async (cex) => {
          writeFileSync(modulePath, source)
          const evidence = await replayCounterexample(modulePath, tsir, fnName, {
            model: cex.model,
            depth: cex.depth,
            query: cex.name === "no-fail" ? "no-fail" : "spec",
            exact: cex.exact,
          })
          return {
            verdict: evidence.verdict === "REFUTED" ? "REFUTED" : "unconfirmed",
            ...(evidence.reason === undefined ? {} : { reason: evidence.reason }),
          }
        })
      } catch (error) {
        label = { verdict: "unknown", reason: error instanceof Error ? error.message : String(error) }
      }
      entries.push({
        bug,
        verdict: label.verdict,
        ...(label.query === undefined ? {} : { query: label.query }),
        ms: Number(process.hrtime.bigint() - started) / 1e6,
        ...(label.reason === undefined ? {} : { reason: label.reason }),
      })
    }
    } finally {
      rmSync(benchDir, { recursive: true, force: true })
    }
    // TSL-E5 times the seeded false property to its confirmed counterexample:
    // only a REFUTED `spec` counts (a confirmed `no-fail` input is a real
    // failure, but not the seeded one).
    const confirmed = entries.filter((e) => e.verdict === "REFUTED" && e.query === "spec").map((e) => e.ms).sort((a, b) => a - b)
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

  // Per function, not per row (T-PS-21): a function is BOUNDED only when all
  // its queries are (aggregateVerdict), and its time is counted once — the
  // rows repeat it for every query. `queries` counts the answered queries by
  // verdict: a function's REFUTED hides an unconfirmed query beside it, and
  // every unconfirmed counterexample counts for TSL-S8.
  const summary = {
    functions: perFunction.length,
    refuted: perFunction.filter((f) => f.verdict === "REFUTED").length,
    unconfirmed: perFunction.filter((f) => f.verdict === "unconfirmed").length,
    bounded: perFunction.filter((f) => f.verdict === "BOUNDED").length,
    unknown: perFunction.filter((f) => f.verdict === "unknown").length,
    queries: summarizeQueries(functions),
    totalMs: Math.round(perFunction.reduce((n, f) => n + f.ms, 0)),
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
    `TSL-S8 unconfirmed counterexamples: ${summary.queries.unconfirmed} of ${summary.queries.total} answered queries`,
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
