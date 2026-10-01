import type { TsirExpr, TsirFunction, TsirModule, TsirStmt, TsirType, TslValue, ValueTypeContext } from "@ts-lean/tsir"
import { encodeValue, hasLoneSurrogate, toJson } from "@ts-lean/tsir"
import { solveQueries } from "@ts-lean/smt"
import { replayCounterexample, type ReplayEvidence } from "@ts-lean/smt/reify.ts"
import { dirname, resolve } from "node:path"
import { extractTypeValid, formatDiagnostic, ProjectRefused } from "../corpus.ts"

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
  2  usage error, or project refused (ill-typed: TSL-E001; strict missing:
     TSL-E002), with the located diagnostics; nothing written

\`//@ requires <expr>\` / \`//@ ensures <expr>\` lines directly above a
function are its spec (\`__result\` names the result); annotations that
cannot be attached are listed as located diagnostics (TSL-E260–E263).

The report records, per query of each analyzed function (\`spec\`,
\`no-fail\`), the bounded verdict — REFUTED (replay-confirmed on real
TypeScript), unconfirmed (encoder bug, TSL-S8), BOUNDED(N), or unknown.
The summary and the bench label one
verdict per function, the weakest claim its queries support: REFUTED when
one query is replay-confirmed, BOUNDED only when every query is bounded,
otherwise unconfirmed or unknown with that query's reason. The summary's
\`queries\` counts the answered queries by verdict (every unconfirmed
counterexample, TSL-S8).

A REFUTED or unconfirmed row carries the replayed counterexample: \`input\`
keyed by parameter name, \`defaulted\` (parameters the model left
unconstrained: any value works, replay used the type's default) and
\`result\` (\`actual\`, plus \`expected\` when the violated ensures is
\`__result === e\`; or \`threw\`). Values are tsl-value/0 JSON: \`{"int":
"18"}\`, \`{"frac": "0.5"}\`, \`{"negZero": true}\`, \`"NaN"\`, \`"+Inf"\`,
\`"-Inf"\`; a string spelled like a sentinel is written as \`{"utf16":
[…]}\`, so every value reads back without the signature. \`expected\` is
omitted when \`e\` is NaN (no value is \`===\` NaN). Bench reasons name
the scratch directory as \`<bench>\`. stdout prints one line per such row;
an unconfirmed model is labelled as one, not as a bug.

smt-analyze/2: no timestamps and no times — the report content is a pure
function of the corpus and the flags, byte-identical across runs. Times go
to the timings file beside it (\`<out>.timings.json\`: per function, total,
and the TSL-E5 bench times and median).`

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

/** A value as the report shows it: its tsl-value/0 encoding, or — for a
 * value tsl-value/0 has no form for (a bigint) — its JavaScript spelling
 * under the tag `unencodable`, which no tsl-value decoder accepts. */
export type ShownValue = { readonly tsl: TslValue } | { readonly unencodable: string }

/** The replayed counterexample of a REFUTED or unconfirmed query (T-PS-20):
 * the inputs the real TypeScript ran on, in parameter order, and what it
 * did. `defaulted` names the parameters the model left unconstrained (any
 * value works; replay gave them their type's default). The result is absent
 * when the replay never ran the function to an outcome (the inputs did not
 * decode or violate the requires, or the runner failed or timed out). */
export interface Counterexample {
  readonly input?: ReadonlyArray<readonly [string, ShownValue]>
  readonly defaulted?: readonly string[]
  readonly result?:
    | { readonly kind: "returned"; readonly actual: ShownValue; readonly expected?: ShownValue }
    | { readonly kind: "threw"; readonly message: string }
}

/** One query's verdict (or an aggregate of several, see aggregateVerdict). */
export interface QueryVerdict {
  readonly verdict: Verdict
  readonly query?: string
  readonly depth?: number
  readonly reason?: string
  /** REFUTED / unconfirmed only: the replayed counterexample. */
  readonly counterexample?: Counterexample
}

/** One report row (per query), in the smt-analyze/2 key order. */
interface FunctionRow {
  readonly module: string
  readonly fn: string
  readonly verdict: Verdict
  readonly depth?: number
  readonly query?: string
  readonly reason?: string
  readonly input?: Readonly<Record<string, unknown>>
  readonly defaulted?: readonly string[]
  readonly result?: Readonly<Record<string, unknown>>
}

/** A value's encoding: type-guided tsl-value/0 (records in declaration
 * order, `-0` as `{negZero}`, NaN and the infinities as the sentinel
 * strings); structural when the type does not guide it. */
export function showValue(value: unknown, type: TsirType | null, ctx?: ValueTypeContext): ShownValue {
  for (const guide of type === null ? [null] : [type, null]) {
    try {
      return { tsl: unambiguous(encodeValue(value, guide, ctx)) }
    } catch {
      // try the structural encoding, then give up on tsl-value/0
    }
  }
  return { unencodable: typeof value === "bigint" ? `${value}n` : String(value) }
}

/** tsl-value/0 spells a string "NaN", "+Inf" or "-Inf" exactly as the
 * number sentinels, so an untyped reader (`fromJson`, the Lean decoder)
 * reads it as a number, and a type does not tell them apart in a union or
 * untyped position. The report writes such a string in the `{utf16}` form,
 * which both decoders read back as that exact string (spec 009 §3), so every
 * value in the report reads back without the function signature. */
const SENTINEL_SPELLINGS: ReadonlySet<string> = new Set(["NaN", "+Inf", "-Inf"])
export function unambiguous(v: TslValue): TslValue {
  switch (v.k) {
    case "str":
      return SENTINEL_SPELLINGS.has(v.value) ? { k: "utf16", units: Array.from({ length: v.value.length }, (_, i) => v.value.charCodeAt(i)) } : v
    case "arr": return { k: "arr", items: v.items.map(unambiguous) }
    case "rec": return { k: "rec", fields: v.fields.map(([k, x]) => [k, unambiguous(x)] as const) }
    case "map": return { k: "map", entries: v.entries.map(([k, x]) => [unambiguous(k), unambiguous(x)] as const) }
    case "set": return { k: "set", values: v.values.map(unambiguous) }
    case "variant": return { k: "variant", tag: v.tag, value: unambiguous(v.value) }
    case "shared": return { k: "shared", slots: v.slots.map(unambiguous), root: unambiguous(v.root) }
    default: return v
  }
}

const shownJson = (v: ShownValue): unknown => ("tsl" in v ? toJson(v.tsl) : { unencodable: v.unencodable })

/** The report form of a counterexample: `input` keyed by parameter name (in
 * parameter order), values and results as tsl-value/0 JSON. */
export function counterexampleJson(cex: Counterexample): Pick<FunctionRow, "input" | "defaulted" | "result"> {
  const result = cex.result
  return {
    ...(cex.input === undefined ? {} : { input: Object.fromEntries(cex.input.map(([name, v]) => [name, shownJson(v)])) }),
    ...(cex.defaulted === undefined || cex.defaulted.length === 0 ? {} : { defaulted: cex.defaulted }),
    ...(result === undefined
      ? {}
      : result.kind === "threw"
        ? { result: { threw: result.message } }
        : { result: { actual: shownJson(result.actual), ...(result.expected === undefined ? {} : { expected: shownJson(result.expected) }) } }),
  }
}

/** A tsl-value as a reader types it in JavaScript (stdout only; the report
 * keeps the unambiguous tsl-value/0 JSON). */
export function formatTsl(v: TslValue): string {
  switch (v.k) {
    case "int": return v.digits
    case "negZero": return "-0"
    case "frac": return v.decimal
    case "nan": return "NaN"
    case "posInf": return "Infinity"
    case "negInf": return "-Infinity"
    case "bool": return String(v.value)
    case "undef": return "undefined"
    case "str": return JSON.stringify(v.value)
    case "utf16": {
      // A string the report spells in units only to keep it apart from a
      // number sentinel prints as the string; a lone surrogate as escapes.
      const text = String.fromCharCode(...v.units)
      return hasLoneSurrogate(text) ? `"${v.units.map((u) => `\\u${u.toString(16).padStart(4, "0")}`).join("")}"` : JSON.stringify(text)
    }
    case "arr": return `[${v.items.map(formatTsl).join(", ")}]`
    case "rec": return v.fields.length === 0 ? "{}" : `{${v.fields.map(([k, x]) => `${k}: ${formatTsl(x)}`).join(", ")}}`
    case "map": return `Map {${v.entries.map(([k, x]) => `${formatTsl(k)} => ${formatTsl(x)}`).join(", ")}}`
    case "set": return `Set {${v.values.map(formatTsl).join(", ")}}`
    case "variant": return `${v.tag} ${formatTsl(v.value)}`
    case "ref": case "shared": return JSON.stringify(toJson(v))
  }
}

const formatShown = (v: ShownValue): string => ("tsl" in v ? formatTsl(v.tsl) : v.unencodable)

/** The stdout line of one REFUTED or unconfirmed row (T-PS-20). An
 * unconfirmed model is labelled as such, never as a bug. */
export function counterexampleLine(row: { readonly module: string; readonly fn: string } & QueryVerdict): string {
  const cex = row.counterexample
  const label = row.verdict === "REFUTED" ? "REFUTED" : `unconfirmed model — not a confirmed bug (${row.reason ?? "replay did not confirm"})`
  const parts = [`  ${row.module} ${row.fn}`, `${label}${row.query === undefined ? "" : ` [${row.query}]`}`]
  if (cex?.input !== undefined) {
    const defaulted = new Set(cex.defaulted ?? [])
    parts.push(`input {${cex.input.map(([name, v]) => `${name}: ${formatShown(v)}${defaulted.has(name) ? " (unconstrained)" : ""}`).join(", ")}}`)
  }
  const result = cex?.result
  if (result?.kind === "threw") parts.push(`threw ${result.message}`)
  else if (result !== undefined) {
    parts.push(`returned ${formatShown(result.actual)}${result.expected === undefined ? "" : `, expected ${formatShown(result.expected)}`}`)
  }
  return parts.join("  ")
}

/** The verdict of a replayed counterexample, with the replayed inputs and
 * outcome (T-PS-20). REFUTED comes only from a replay that confirmed. */
export function replayedVerdict(evidence: ReplayEvidence, fn: TsirFunction, mod: TsirModule): QueryVerdict {
  const ctx: ValueTypeContext = { resolve: (id) => mod.types.find((d) => d.id === id) }
  const reason = evidence.reason ?? (evidence.verdict === "REFUTED" ? "replay-confirmed on real TypeScript" : undefined)
  // Replay records no inputs when they did not decode (`args` is then empty
  // for a function that has parameters).
  const decoded = evidence.args.length === fn.params.length
  const replay = evidence.replay
  const result: Counterexample["result"] =
    replay.status === "thrown"
      ? { kind: "threw", message: String(replay.detail) }
      : replay.status === "ok"
        ? {
            kind: "returned",
            actual: showValue(replay.detail, fn.result, ctx),
            ...(evidence.expected === undefined ? {} : { expected: showValue(evidence.expected.value, fn.result, ctx) }),
          }
        : undefined
  const counterexample: Counterexample = {
    ...(decoded ? { input: fn.params.map((p, i) => [p.name, showValue(evidence.args[i], p.type, ctx)] as const) } : {}),
    ...(evidence.defaulted === undefined || evidence.defaulted.length === 0 ? {} : { defaulted: evidence.defaulted }),
    ...(result === undefined ? {} : { result }),
  }
  return {
    verdict: evidence.verdict === "REFUTED" ? "REFUTED" : "unconfirmed",
    depth: evidence.depth,
    ...(reason === undefined ? {} : { reason }),
    counterexample,
  }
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
type SolverCounterexample = Extract<SolvedQuery, { readonly kind: "counterexample" }>

/** The verdict of one solved query; a counterexample goes through `replay`
 * (the only way to REFUTED, TSL-S8). */
async function queryVerdict(s: SolvedQuery, replay: (cex: SolverCounterexample) => Promise<QueryVerdict>): Promise<QueryVerdict> {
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
  replay: (cex: SolverCounterexample) => Promise<QueryVerdict>,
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

/** One query row before serialization: the function it belongs to and its verdict. */
type QueryRow = { readonly module: string; readonly fn: string } & QueryVerdict

/** The report form of one row, in the smt-analyze/2 key order: module, fn,
 * verdict, depth, query, reason, input, defaulted, result. No time: timings
 * live in the timings file, so the report is byte-identical across runs. */
export function rowJson(row: QueryRow): FunctionRow {
  return {
    module: row.module,
    fn: row.fn,
    verdict: row.verdict,
    ...(row.depth === undefined ? {} : { depth: row.depth }),
    ...(row.query === undefined ? {} : { query: row.query }),
    ...(row.reason === undefined ? {} : { reason: row.reason }),
    ...(row.counterexample === undefined ? {} : counterexampleJson(row.counterexample)),
  }
}

async function analyzeModule(
  mod: TsirModule,
  repoRoot: string,
  depth: number,
  timeoutMs: number,
): Promise<{ readonly rows: QueryRow[]; readonly functions: Array<QueryVerdict & { readonly module: string; readonly fn: string; readonly ms: number }> }> {
  const rows: QueryRow[] = []
  const functions: Array<QueryVerdict & { readonly module: string; readonly fn: string; readonly ms: number }> = []
  for (const fn of mod.functions) {
    const started = process.hrtime.bigint()
    let parts: QueryVerdict[] = []
    try {
      const solved = await solveQueries(mod, fn.name, depth, { timeoutMs })
      const replay = async (s: SolverCounterexample): Promise<QueryVerdict> =>
        replayedVerdict(
          await replayCounterexample(resolve(repoRoot, mod.path), mod, fn.name, {
            model: s.model,
            depth: s.depth,
            query: s.name === "no-fail" ? "no-fail" : "spec",
            exact: s.exact,
          }),
          fn,
          mod,
        )
      parts = []
      for (const s of solved) parts.push(await queryVerdict(s, replay))
      // A function with no planned query is listed, unknown: dropping it
      // would shrink the TSL-C6 denominator (T-PS-21).
      if (parts.length === 0) parts = [{ verdict: "unknown", reason: NO_QUERY_REASON }]
    } catch (error) {
      parts = [{ verdict: "unknown", reason: error instanceof Error ? error.message : String(error) }]
    }
    const ms = Number(process.hrtime.bigint() - started) / 1e6
    rows.push(...parts.map((p) => ({ module: mod.path, fn: fn.name, ...p })))
    functions.push({ ...aggregateVerdict(parts), module: mod.path, fn: fn.name, ms })
  }
  return { rows, functions }
}

/** The bench's scratch directory (`<tmp>/tslean-bench-XXXXXX`, in any
 * spelling: a path, its real path, a `file://` URL) as a report shows it. */
const BENCH_DIR = /(?:file:\/\/)?[^\s'"`()]*tslean-bench-[A-Za-z0-9_-]{6}/g

/** A bench label with the scratch directory's random name replaced by
 * `<bench>` in its reason and thrown message: a runner error names the
 * module path, and the report must not change from run to run (T-PS-20). */
export function redactBenchLabel(label: QueryVerdict): QueryVerdict {
  const redact = (text: string): string => text.replace(BENCH_DIR, "<bench>")
  const result = label.counterexample?.result
  return {
    ...label,
    ...(label.reason === undefined ? {} : { reason: redact(label.reason) }),
    ...(label.counterexample === undefined || result?.kind !== "threw"
      ? {}
      : { counterexample: { ...label.counterexample, result: { kind: "threw", message: redact(result.message) } } }),
  }
}

/** The timings file beside a report: `analyze.json` → `analyze.timings.json`. */
export function timingsPath(out: string): string {
  return out.endsWith(".json") ? `${out.slice(0, -".json".length)}.timings.json` : `${out}.timings.json`
}

/**
 * Run the analyze pass. `report` is a pure function of the corpus and the
 * flags (no timestamp, no time: two runs write byte-identical files, T-PS-20);
 * wall-clock times go to `timings` (per function once, the total, and the
 * TSL-E5 bench times).
 */
export async function runAnalyze(args: AnalyzeArgs): Promise<{
  readonly report: Record<string, unknown>
  readonly timings: Record<string, unknown>
  readonly stdout: string
}> {
  const project = args.project
  const explicit = project !== undefined
  // The root is the tsconfig's own directory (as `extract` derives it), not
  // a `tsconfig.json`-only regex: a tsconfig named anything else used to
  // leave the tsconfig file itself as the "root" (C07.9).
  let repoRoot: string
  let tsconfig: string
  if (explicit) {
    const tsconfigAbs = resolve(project)
    repoRoot = dirname(tsconfigAbs)
    const prefix = repoRoot.endsWith("/") ? repoRoot : `${repoRoot}/`
    tsconfig = tsconfigAbs.startsWith(prefix) ? tsconfigAbs.slice(prefix.length) : tsconfigAbs
  } else {
    repoRoot = resolve("fixtures")
    tsconfig = "tsconfig.json"
  }

  const rows: QueryRow[] = []
  // One aggregate per analyzed function (the summary's unit; rows are per query).
  const perFunction: Array<QueryVerdict & { readonly module: string; readonly fn: string; readonly ms: number }> = []
  const specDiagnostics: { readonly code: string; readonly file: string; readonly line: number; readonly column: number; readonly message: string }[] = []
  // `extractTypeValid` refuses an error-category TypeScript diagnostic
  // (TSL-E001) or a missing `strict` (TSL-E002) before anything is lowered
  // (ADR-EL-006): a `ProjectRefused` escapes unchanged (B2), everything else
  // is still wrapped as a generic "project refused" error.
  const { program } = await (async () => {
    try {
      return await extractTypeValid(tsconfig, repoRoot)
    } catch (error) {
      if (error instanceof ProjectRefused) throw error
      throw new Error(`analyze: project refused: ${error instanceof Error ? error.message : String(error)}`)
    }
  })()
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
    rows.push(...analyzed.rows)
    perFunction.push(...analyzed.functions)
  }

  let bench: Record<string, unknown> | undefined
  let benchTimings: { readonly entries: ReadonlyArray<{ readonly bug: string; readonly ms: number }>; readonly confirmedCount: number; readonly medianMs: number | null; readonly target: string } | undefined
  if (args.bench) {
    const entries: Array<{ bug: string; label: QueryVerdict; ms: number }> = []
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
          const fn = tsir.functions[0]!
          const solved = await solveQueries(tsir, fn.name, 3, { timeoutMs: args.timeoutMs })
          const modulePath = resolve(benchDir, `${bug}.ts`)
          label = await benchEntryVerdict(solved, async (cex) => {
            writeFileSync(modulePath, source)
            const evidence = await replayCounterexample(modulePath, tsir, fn.name, {
              model: cex.model,
              depth: cex.depth,
              query: cex.name === "no-fail" ? "no-fail" : "spec",
              exact: cex.exact,
            })
            // The bench label carries no depth (a seeded bug's entry).
            const { depth: _depth, ...verdict } = replayedVerdict(evidence, fn, tsir)
            return verdict
          })
        } catch (error) {
          label = { verdict: "unknown", reason: error instanceof Error ? error.message : String(error) }
        }
        entries.push({ bug, label: redactBenchLabel(label), ms: Number(process.hrtime.bigint() - started) / 1e6 })
      }
    } finally {
      rmSync(benchDir, { recursive: true, force: true })
    }
    // TSL-E5 times the seeded false property to its confirmed counterexample:
    // only a REFUTED `spec` counts (a confirmed `no-fail` input is a real
    // failure, but not the seeded one).
    const confirmed = entries.filter((e) => e.label.verdict === "REFUTED" && e.label.query === "spec").map((e) => e.ms).sort((a, b) => a - b)
    const median = confirmed.length === 0 ? null : confirmed[Math.floor(confirmed.length / 2)]!
    bench = {
      set: "T-P4-07 scalar-representable classes (4 of 7; string/array/evaluation-order classes need the DRT lane)",
      entries: entries.map(({ bug, label }) => ({
        bug,
        verdict: label.verdict,
        ...(label.query === undefined ? {} : { query: label.query }),
        ...(label.reason === undefined ? {} : { reason: label.reason }),
        ...(label.counterexample === undefined ? {} : counterexampleJson(label.counterexample)),
      })),
      confirmedCount: confirmed.length,
    }
    benchTimings = {
      entries: entries.map(({ bug, ms }) => ({ bug, ms })),
      confirmedCount: confirmed.length,
      medianMs: median,
      // TSL-E5 soft target: median < 1000 ms.
      target: "median < 1000 ms (soft)",
    }
  }

  // Per function, not per row (T-PS-21): a function is BOUNDED only when all
  // its queries are (aggregateVerdict). `queries` counts the answered queries
  // by verdict: a function's REFUTED hides an unconfirmed query beside it,
  // and every unconfirmed counterexample counts for TSL-S8.
  const summary = {
    functions: perFunction.length,
    refuted: perFunction.filter((f) => f.verdict === "REFUTED").length,
    unconfirmed: perFunction.filter((f) => f.verdict === "unconfirmed").length,
    bounded: perFunction.filter((f) => f.verdict === "BOUNDED").length,
    unknown: perFunction.filter((f) => f.verdict === "unknown").length,
    queries: summarizeQueries(rows),
  }
  const report = {
    reportVersion: "smt-analyze/2",
    source: tsconfig,
    depth: args.depth,
    solverTimeoutMs: args.timeoutMs,
    summary,
    ...(bench === undefined ? {} : { bench }),
    functions: rows.map(rowJson),
    specDiagnostics,
  }
  // A function's time once (its rows share it, T-PS-21).
  const totalMs = Math.round(perFunction.reduce((n, f) => n + f.ms, 0))
  const timings = {
    reportVersion: "smt-analyze-timings/1",
    totalMs,
    functions: perFunction.map((f) => ({ module: f.module, fn: f.fn, ms: f.ms })),
    ...(benchTimings === undefined ? {} : { bench: benchTimings }),
  }
  const boundedShare = summary.functions === 0 ? 0 : Math.round((summary.bounded / summary.functions) * 100)
  const stdout = [
    `analyze: ${summary.functions} functions — ${summary.refuted} REFUTED, ${summary.bounded} BOUNDED, ${summary.unconfirmed} unconfirmed, ${summary.unknown} unknown (${totalMs} ms)`,
    // One line per replayed counterexample: the input and what the real
    // TypeScript did (T-PS-20).
    ...rows.filter((r) => r.verdict === "REFUTED" || r.verdict === "unconfirmed").map(counterexampleLine),
    `TSL-C6 bounded share: ${boundedShare}% of analyzed functions`,
    `TSL-S8 unconfirmed counterexamples: ${summary.queries.unconfirmed} of ${summary.queries.total} answered queries`,
    ...specDiagnostics.map((d) => `spec annotation: ${d.file}:${d.line}:${d.column} ${d.code} ${d.message}`),
    ...(benchTimings === undefined ? [] : [`TSL-E5 bench median: ${String(benchTimings.medianMs)} ms over ${benchTimings.confirmedCount} confirmed seeded bug(s)`]),
  ].join("\n")
  return { report, timings, stdout }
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
    if (error instanceof ProjectRefused) {
      for (const d of error.diagnostics) console.log(formatDiagnostic(d))
      console.error(`analyze: project refused: ${error.diagnostics.length} error diagnostic(s); no report written`)
      return 2
    }
    console.error(error instanceof Error ? error.message : String(error))
    return 2
  }
  const { writeFileSync, mkdirSync } = await import("node:fs")
  const out = args.out ?? ".reports/tsl/smt/analyze.json"
  mkdirSync(dirname(resolve(out)), { recursive: true })
  writeFileSync(resolve(out), `${JSON.stringify(result.report, null, 2)}\n`, "utf8")
  writeFileSync(resolve(timingsPath(out)), `${JSON.stringify(result.timings, null, 2)}\n`, "utf8")
  console.log(result.stdout)
  console.log(`analyze: report written to ${out} (timings: ${timingsPath(out)})`)
  return 0
}
