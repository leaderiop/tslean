import { pushAll } from "@ts-lean/tsir"
import type { CutValue, DeclaredValues, TsirExpr, TsirFunction, TsirModule, TsirStmt, TsirType, TslValue, ValueCodec } from "@ts-lean/tsir"
import { REPORTED_CHARS, RESULT_LOCAL, cutText, cutTo, idModule, idName, moduleHash, programTypeTable, reportedRequest, reportedText, reportedValue, toJson, valueCodec, valueText } from "@ts-lean/tsir"
import { solveQueries } from "@ts-lean/smt"
import { replayCounterexample, type ReplayEvidence, type ReplayStatus } from "@ts-lean/smt/reify.ts"
import type { LeanReplay, MadeInput, ReplayFault, ReplayFinding, ReplayTarget } from "@ts-lean/smt"
import { ORACLE_START_FAILURE, leftEnded } from "@ts-lean/drt/without-runner"
import type { DrtFunction, OracleCommand } from "@ts-lean/drt"
import { openReplayTarget, type ReplayTargetOptions } from "../replay-target.ts"
import { emittedForm, sourcesRanLine, type EmittedForm } from "../pipeline/emitted-form.ts"
import { mkdtempSync, realpathSync, statSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { formatDiagnostic, ProjectRefused } from "../corpus.ts"
import { BENCH_CATALOGUE, BENCH_MODULE, LEAST_VALUE_CHARS, claimInvariants, judgeSpec, type Judgement, type QueryEvidence, type ReplayOutcome } from "../claims.ts"
import { leanComparisonLines, notAnalyzedLines, outsideScopeLines, readFromTsirLines, translatorFailureLines, type ReplayedInLean } from "../lean-comparison.ts"
import type { NoOracle } from "../pipeline/drt-corpus.ts"
import { corpusOracleAsync, corpusFunctions, oracleBuildTimeoutSeconds, parseOracleBuildTimeout, ORACLE_BUILD_TIMEOUT_ENV, ORACLE_BUILD_TIMEOUT_SECONDS } from "../pipeline/drt-corpus.ts"
import { DEFECT_HELP, NO_RESULT_HELP, NoResult, failingOnDefects, failureOf, sayFailure } from "../pipeline/defects.ts"
import type { TranslatorFailure } from "../pipeline/defects.ts"
import { documentedContracts, extractTypeValid, unreadAnnotations } from "../pipeline/extract.ts"
import type { CliExtractResult } from "../pipeline/extract.ts"
import { defaultRepositoryRoot, installInterruptCleanup, processProgramOracleAsync, removeTree } from "../pipeline/oracle-build.ts"
import type { InterruptGuard } from "../pipeline/oracle-build.ts"
import { CORPUS, projectLayout } from "../pipeline/layout.ts"

/** Exit codes: 0 report written; 2 usage/project problems; 4 a defect of ts-lean met while the replay's table or oracle was made; 5 the TypeScript process was ended. */

export interface AnalyzeArgs {
  bench: boolean
  out?: string
  project?: string
  depth: number
  timeoutMs: number
  /** `--oracle <exe>`: the Lean oracle every replay asks (also the test seam for a fake one). */
  oracle?: string
  /** `--lean-replay auto|off` (default `auto`). */
  leanReplay: "auto" | "off"
  /** `--root <dir>`: the repository providing `TsLean` and `tsl-oracle` (default: the one that this program
   * belongs to). */
  root?: string
  /** `--oracle-build-timeout <seconds>`: the bound on each `lake` call of an oracle build (default: the environment
   * variable `TSL_ORACLE_BUILD_TIMEOUT`, else `ORACLE_BUILD_TIMEOUT_SECONDS`). */
  oracleBuildTimeout?: number
  /** `--keep-workspace`: keep the generated oracle workspaces of the run (and print where) instead of removing them. */
  keepWorkspace?: boolean
  /** A usage error found while parsing (exit 2). */
  usageError?: string
  help: boolean
  /** `--value-limit <characters>`: how much of a value stands in the report and on stdout. */
  valueLimit?: number
}

export function parseAnalyzeArgs(argv: readonly string[]): AnalyzeArgs {
  const args: AnalyzeArgs = { bench: false, depth: 3, timeoutMs: 2000, leanReplay: "auto", help: false }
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
    } else if (a === "--oracle") {
      const v = argv[++i]
      if (v === undefined || v === "") args.usageError = "--oracle needs an executable path"
      else args.oracle = v
    } else if (a === "--lean-replay") {
      const v = argv[++i]
      if (v === "auto" || v === "off") args.leanReplay = v
      else args.usageError = "--lean-replay needs auto or off"
    } else if (a === "--root") {
      const v = argv[++i]
      if (v === undefined || v === "") args.usageError = "--root needs a directory"
      else args.root = v
    } else if (a === "--oracle-build-timeout") {
      const v = argv[++i]
      const seconds = v === undefined ? null : parseOracleBuildTimeout(v)
      if (seconds === null) args.usageError = "--oracle-build-timeout needs a positive number of seconds"
      else args.oracleBuildTimeout = seconds
    } else if (a === "--value-limit") {
      const v = Number(argv[++i])
      if (Number.isSafeInteger(v) && v >= LEAST_VALUE_CHARS) args.valueLimit = v
      else args.usageError = `--value-limit needs a number of characters from ${LEAST_VALUE_CHARS} on`
    } else if (a === "--keep-workspace") args.keepWorkspace = true
    else if (a === "--help" || a === "-h") args.help = true
    i++
  }
  return args
}

export const ANALYZE_HELP = `ts-lean analyze — bounded SMT analysis over a corpus

Usage: ts-lean analyze [--bench] [--project <tsconfig>] [--out file]
                      [--depth n] [--timeout ms]
                      [--oracle <exe>] [--lean-replay auto|off]
                      [--root <dir>] [--oracle-build-timeout <seconds>]
                      [--keep-workspace] [--value-limit <characters>]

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
  --oracle <exe>         The Lean oracle every replay asks (an executable; a
                         .mjs/.js script runs under node). Default in corpus
                         mode: tsl-oracle, built lazily by \`lake build
                         tsl-oracle\` at the first replay that can reach it.
                         --project builds the oracle of the analyzed
                         program, and --bench the oracle of the bench's
                         seeded functions, each in a generated Lake
                         workspace (a temporary directory), once per run,
                         lazily, at the first replay that can reach it.
  --value-limit <n>      How many characters of a value stand in the report
                         and on stdout (default 20000, at least 100). A large value has
                         its equal parts written once ({"shared": …}) and
                         reads back whole; one that is still longer is cut
                         and says how much. Every replay runs on the whole
                         value.
  --lean-replay <m>      auto (default): replay asks the Lean oracle too;
                         off: the Lean side of every row is skipped
                         ("disabled"); the TypeScript replay still runs
                         and no oracle is built.
  --root <dir>           The repository providing TsLean and tsl-oracle
                         (default: the one this program belongs to). Its
                         lakefile and lean-toolchain are run with your
                         rights: the corpus oracle is built there, and the generated workspaces of
                         --project and --bench require it. A directory that
                         is not this repository gives the reason "--root <dir>
                         has no lakefile.toml (it must be this repository,
                         which provides TsLean)" on every Lean side.
  --oracle-build-timeout <seconds>
                         The bound on each lake call of an oracle build
                         (default ${ORACLE_BUILD_TIMEOUT_SECONDS}, or the environment variable
                         ${ORACLE_BUILD_TIMEOUT_ENV} when set). A build that outlives it is killed and
                         every Lean side is skipped with "oracle unavailable:
                         oracle build timed out after <N>s"; the report is
                         otherwise unchanged.
  --keep-workspace       Keep the generated oracle workspaces (and their
                         .lake) instead of removing them when the run ends;
                         stdout names each one. Never reused implicitly.
                         Without it, SIGINT and SIGTERM remove them too (the
                         run then ends with the signal's own status); SIGKILL
                         cannot be handled and leaves them behind.

Exit codes:
  0  report written
  2  usage error (including a bad --lean-replay value), or project refused (ill-typed: TSL-E001; strict missing:
     TSL-E002), with the located diagnostics; nothing written
${DEFECT_HELP}
${NO_RESULT_HELP}. The same where
     the Lean program to ask is not the one that its build made
  137  (1 on Windows) before Node 22.15 and on Windows only: report written and complete, but a replayed function
     goes on that Node cannot stop, so the process ended itself; stderr says so, with the exit code it would have had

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
the scratch directory as \`<bench>\`, and so do the oracle build's. stdout prints one line per such row;
an unconfirmed model is labelled as one, not as a bug.

Every replay attempt runs on BOTH sides, the real TypeScript and the Lean
oracle. The Lean side never changes a verdict: a REFUTED or unconfirmed row
carries \`lean\` ({k: agree} | {k: diverge, kind, ts, lean} | {k: outside,
reason} | {k: harness, detail} | {k: skipped, reason}) and \`findings\` (every
attempt's translation divergence: the TS and Lean sides disagree at an
attempted input, a translator or model defect; a harness finding; a fault).
A translation divergence carries the tsl-value/0 request line and a
\`pnpm ts-lean drt --only <fn>\` replay command; stdout prints one line per
finding. A Lean side is skipped, with its reason, when the function has no
oracle entry, an argument has no tsl-value/0 form (a bigint), the oracle is
unavailable (the toolchain or the build, with the first error, or an
executable that cannot be started) or replay is off. stdout says after the
results on how many counterexamples Lean was compared, and why not and what to
do for the others: exit 0 is no sign that Lean was compared; \`diverge\` holds exactly
when the row has a translation-divergence finding (a TS timeout against a
Lean value is \`outside\`). \`replayStatus\` (ok | thrown | outside | failed | timeout) is the TS
side of the replay, the only thing to branch on; \`faults\` lists the
unhandled promise rejections and uncaught timer exceptions the module left
during the replay (never a change of verdict, printed as \`fault:\`). Only
a fault the runner observes is listed: one raised before the call's reply, or
by a timer or I/O request the module still holds then that completes within
100 ms; a later timer, an unref()ed timer and anything raised after the
replay ends are not observable.

smt-analyze/4: no timestamps and no times — the report content is a pure
function of the corpus and the flags, byte-identical across runs. \`modules\`
lists each analyzed module with its TSIR hash; each \`bench.entries[i]\`
names its seeded \`bug\`, its \`module\` (\`bench.ts\`) and its \`fn\`. Times go to the timings file
beside it (\`<out>.timings.json\`: per function, total, the one-time oracle
build \`oracleBuildMs\`, and the TSL-E5 bench times, its own \`oracleBuildMs\`
and median; no per-function or per-entry time includes an oracle build).`

const NUM: TsirType = { k: "num" }
const SPAN = { file: BENCH_MODULE, start: 0, end: 0, line: 1, column: 1 }

function benchFn(name: string, paramId: string, body: readonly unknown[], ensures: readonly unknown[]): TsirModule {
  return {
    path: BENCH_MODULE,
    types: [],
    functions: [
      {
        id: `v:${BENCH_MODULE}#${name}`,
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
// the param id `l:bench.ts_<fn>_x` (`l:${BENCH_MODULE}_<fn>_x`) and the reserved `RESULT_LOCAL`.
const benchVar = (id: string) => ({ k: "var", ref: id, type: NUM, span: SPAN }) as unknown as TsirExpr
const RESULT = { k: "var", ref: RESULT_LOCAL, type: NUM, span: SPAN } as unknown as TsirExpr
const lit = (n: number) => ({ k: "lit", value: n, type: NUM, span: SPAN }) as unknown as TsirExpr
const numOp = (op: string, ...args: readonly TsirExpr[]) =>
  ({ k: "num", op, args, type: NUM, span: SPAN }) as unknown as TsirExpr

/** The seeded-bug bench set: the T-P4-07 mutation classes representable as
 * scalar-numeric TSIR (the remaining classes — string order, slice
 * off-by-one on arrays, `??` short-circuit, evaluation order — need the
 * DRT lane's value coverage and are reported as skipped). */
export function benchSet(): readonly { readonly bug: string; readonly tsir: TsirModule; readonly source: string }[] {
  // The function of each seeded bug is the catalogue's (claims.BENCH_CATALOGUE): the report names the entry by it.
  const mk = (bug: string, body: (x: TsirExpr) => TsirExpr, ensures: (x: TsirExpr) => TsirExpr) => {
    const name = BENCH_CATALOGUE.find((c) => c.bug === bug)!.fn
    const paramId = `l:${BENCH_MODULE}_${name}_x`
    const x = benchVar(paramId)
    return benchFn(name, paramId, [{ k: "return", value: body(x) }], [ensures(x)])
  }
  return [
    {
      // wrong arithmetic op: the body multiplies, the ensures claims add.
      bug: "wrong-arithmetic-op",
      tsir: mk("wrong-arithmetic-op", (x) => numOp("mul", x, x), (x) => numOp("eq", RESULT, numOp("add", x, x))),
      source: "export function wrongOp(x: number): number {\n  return x * x\n}\n",
    },
    {
      // Int.emod instead of Int.tmod: the body uses remainder, the ensures
      // claims the floored-division relation.
      bug: "emod-vs-tmod",
      tsir: mk("emod-vs-tmod", (x) => numOp("mod", x, lit(3)), (x) => numOp("eq", RESULT, numOp("floorDiv", x, lit(3)))),
      source: "export function emodBug(x: number): number {\n  return x % 3\n}\n",
    },
    {
      // off-by-one bound: the body decrements, the ensures claims the
      // result never drops below the input.
      bug: "off-by-one-bound",
      tsir: mk("off-by-one-bound", (x) => numOp("sub", x, lit(1)), (x) => numOp("ge", RESULT, x)),
      source: "export function offByOne(x: number): number {\n  return x - 1\n}\n",
    },
    {
      // dropped negation: the body returns x, the ensures claims -x.
      bug: "dropped-negation",
      tsir: mk("dropped-negation", (x) => x, (x) => numOp("eq", RESULT, numOp("neg", x))),
      source: "export function droppedNeg(x: number): number {\n  return x\n}\n",
    },
  ]
}

/** A value as the report shows it: its tsl-value/0 encoding, or — for a
 * value tsl-value/0 has no form for (a bigint) — its JavaScript spelling
 * under the tag `unencodable`, which no tsl-value decoder accepts. */
export type ShownValue = { readonly tsl: TslValue } | { readonly unencodable: string } | CutValue

/** The replayed counterexample of a replayed (REFUTED or unconfirmed) query (T-PS-20):
 * the inputs the real TypeScript ran on, in parameter order, and what it
 * did. `defaulted` names the parameters the model left unconstrained (any
 * value works; replay gave them their type's default). The result is absent
 * when the replay never ran the function to an outcome (the inputs did not
 * decode or violate the requires, or the runner failed or timed out). */
export interface Counterexample {
  readonly input?: ReadonlyArray<readonly [string, ShownValue]>
  readonly defaulted?: readonly string[]
  /** How a caller gets the objects of classes in the input (T-P6-648). */
  readonly made?: readonly MadeInput[]
  readonly result?:
    | { readonly kind: "returned"; readonly actual: ShownValue; readonly expected?: ShownValue }
    | { readonly kind: "threw"; readonly message: string }
}

/** The facts a report row shows beside its level: what the query was, how deep, why, and the replay record of a
 * counterexample. None of them is a level: the row's level is `judgement`, which only `claims.judgeSpec` produces. */
export interface RowFacts {
  readonly query?: string
  readonly depth?: number
  readonly reason?: string
  /** A replayed query only: the replayed counterexample. */
  readonly counterexample?: Counterexample
  /** A replayed query only: what the replay reported beside its confirmation (spec 010 §7). */
  readonly replay?: ReplayView
}

/** One query's row (or a function's, or a bench entry's): its facts and the claims judgement of its evidence. */
export interface AnsweredQuery extends RowFacts {
  readonly judgement: Judgement
}

/** What a replay reports beside its confirmation, in report form (T-RUN-03, D-06 Decisions 6 and 7). */
export interface ReplayView {
  /** The TS side of the replay: the only thing a consumer may branch on (the `reason` text is prose). */
  readonly status: ReplayStatus
  /** The Lean side of the reported attempt; it never changes the confirmation. */
  readonly lean: LeanReplay
  /** Every attempt's findings, as report JSON, with the text of their stdout line. */
  readonly findings: readonly { readonly json: Readonly<Record<string, unknown>>; readonly text: string }[]
  /** The runner faults of the replay (non-empty only when it left some). */
  readonly faults: readonly ReplayFault[]
}

/** One report row (per query), in the smt-analyze/4 key order. */
interface FunctionRow {
  readonly module: string
  readonly fn: string
  readonly verdict: Judgement["level"]
  readonly depth?: number
  readonly query?: string
  readonly reason?: string
  readonly input?: Readonly<Record<string, unknown>>
  readonly defaulted?: readonly string[]
  readonly made?: readonly MadeInput[]
  readonly result?: Readonly<Record<string, unknown>>
  /** After `result`, on every REFUTED / unconfirmed row (T-RUN-03): */
  readonly lean?: LeanReplay
  readonly findings?: readonly Readonly<Record<string, unknown>>[]
  readonly replayStatus?: ReplayStatus
  /** Present only when the replay left runner faults. */
  readonly faults?: readonly ReplayFault[]
}

/** A value's encoding: type-guided tsl-value/0 (records in declaration
 * order, `-0` as `{negZero}`, NaN and the infinities as the sentinel
 * strings, a string spelled like one of those sentinels as `{utf16}` per
 * spec 009 §1/§3 rev 1.3); structural when the type does not guide it. At most `chars` characters: a large value has its equal parts once,
 * and one that is still too long is cut ({@link reportedValue}). */
export function showValue(value: unknown, type: TsirType | null, codec: ValueCodec, chars: number = REPORTED_CHARS): ShownValue {
  const reported = (whole: TslValue): ShownValue => {
    const shown = reportedValue(whole, chars)
    return "whole" in shown ? { tsl: shown.whole } : shown
  }
  if (type !== null) {
    const typed = codec.encodeAt(value, type)
    if (typed.ok) return reported(typed.value)
  }
  try {
    return reported(codec.encodeUntyped(value))
  } catch {
    // no tsl-value/0 form at all
  }
  return { unencodable: reportedText(typeof value === "bigint" ? `${value}n` : String(value), chars) }
}

const shownJson = (v: ShownValue): unknown => ("tsl" in v ? toJson(v.tsl) : v)

/** The report form of a counterexample: `input` keyed by parameter name (in
 * parameter order), values and results as tsl-value/0 JSON. */
export function counterexampleJson(cex: Counterexample): Pick<FunctionRow, "input" | "defaulted" | "made" | "result"> {
  const result = cex.result
  return {
    ...(cex.input === undefined ? {} : { input: Object.fromEntries(cex.input.map(([name, v]) => [name, shownJson(v)])) }),
    ...(cex.defaulted === undefined || cex.defaulted.length === 0 ? {} : { defaulted: cex.defaulted }),
    ...(cex.made === undefined ? {} : { made: cex.made }),
    ...(result === undefined
      ? {}
      : result.kind === "threw"
        ? { result: { threw: result.message } }
        : { result: { actual: shownJson(result.actual), ...(result.expected === undefined ? {} : { expected: shownJson(result.expected) }) } }),
  }
}

/** The text of a value on stdout: {@link valueText}, whatever its size. */
export const formatTsl = valueText

const formatShown = (v: ShownValue): string => ("tsl" in v ? formatTsl(v.tsl) : "cut" in v ? `${cutText(v)}; \`--value-limit <characters>\` writes more` : v.unencodable)

/** The stdout line of one REFUTED or unconfirmed row (T-PS-20). An
 * unconfirmed model is labelled as such, never as a bug. */
export function counterexampleLine(row: { readonly module: string; readonly fn: string } & AnsweredQuery): string {
  const cex = row.counterexample
  const label = row.judgement.level === "REFUTED" ? "REFUTED" : `unconfirmed model — not a confirmed bug (${row.reason ?? "replay did not confirm"})`
  const parts = [`  ${row.module} ${row.fn}`, `${label}${row.query === undefined ? "" : ` [${row.query}]`}`]
  if (cex?.input !== undefined) {
    const defaulted = new Set(cex.defaulted ?? [])
    parts.push(`input {${cex.input.map(([name, v]) => `${name}: ${formatShown(v)}${defaulted.has(name) ? " (unconstrained)" : ""}`).join(", ")}}`)
  }
  for (const { at, call, literal } of cex?.made ?? []) parts.push(call === undefined ? `${at} is an object literal, no object that the constructor of ${literal} made` : `${at} = ${call}`)
  const result = cex?.result
  if (result?.kind === "threw") parts.push(`threw ${result.message}`)
  else if (result !== undefined) {
    parts.push(`returned ${formatShown(result.actual)}${result.expected === undefined ? "" : `, expected ${formatShown(result.expected)}`}`)
  }
  return parts.join("  ")
}

const moduleCodecs = new WeakMap<TsirModule, ValueCodec>()
/** One codec per module (the lens over that module's declarations), built on first use. */
function moduleCodec(mod: TsirModule): ValueCodec {
  let codec = moduleCodecs.get(mod)
  if (codec === undefined) {
    codec = valueCodec(programTypeTable([mod]))
    moduleCodecs.set(mod, codec)
  }
  return codec
}

/** The row facts of a replayed counterexample: the replayed inputs and outcome (T-PS-20) and the replay record
 * (T-RUN-03). It decides no level: the row's level is `judgeSpec` of the `QueryEvidence` of the same replay. */
export function replayedRow(evidence: ReplayEvidence, fn: TsirFunction, mod: TsirModule, chars: number = REPORTED_CHARS): Pick<AnsweredQuery, "depth" | "reason" | "counterexample" | "replay"> {
  const codec = moduleCodec(mod)
  const reason = evidence.reason ?? (isConfirmed(evidence) ? "replay-confirmed on real TypeScript" : undefined)
  // Replay records no inputs when they did not decode (`args` is then empty
  // for a function that has parameters).
  const decoded = evidence.args.length === fn.params.length
  const replay = evidence.replay
  const result: Counterexample["result"] =
    replay.status === "thrown"
      ? { kind: "threw", message: reportedText(String(replay.detail), chars) }
      : replay.status === "ok"
        ? {
            kind: "returned",
            actual: showValue(replay.detail, fn.result, codec, chars),
            ...(evidence.expected === undefined ? {} : { expected: showValue(evidence.expected.value, fn.result, codec, chars) }),
          }
        : undefined
  const counterexample: Counterexample = {
    ...(decoded ? { input: fn.params.map((p, i) => [p.name, showValue(evidence.args[i], p.type, codec, chars)] as const) } : {}),
    ...(evidence.defaulted === undefined || evidence.defaulted.length === 0 ? {} : { defaulted: evidence.defaulted }),
    ...(evidence.made === undefined ? {} : { made: evidence.made.map((one) => ({ ...one, ...(one.call === undefined ? {} : { call: reportedText(one.call, chars) }) })) }),
    ...(result === undefined ? {} : { result }),
  }
  return {
    depth: evidence.depth,
    ...(reason === undefined ? {} : { reason: reportedText(reason, chars) }),
    counterexample,
    replay: {
      status: evidence.replay.status,
      lean: leanWithin(evidence.lean, chars),
      findings: evidence.findings.map((f) => findingView(f, fn, codec, chars)),
      faults: faultsWithin(evidence.faults, chars),
    },
  }
}

/** The report JSON of one finding and the text of its stdout line. The arguments are the attempt's own, in
 * parameter order, as tsl-value/0 JSON; the replay command is the DRT run over the same declaration. */
/** What Lean said, and the faults, with texts of at most `chars` characters. */
const leanWithin = (lean: ReplayView["lean"], chars: number): ReplayView["lean"] =>
  lean.k === "diverge" ? { ...lean, ts: reportedText(lean.ts, chars), lean: reportedText(lean.lean, chars) }
    : lean.k === "harness" ? { ...lean, detail: reportedText(lean.detail, chars) }
      : lean.k === "agree" ? lean : { ...lean, reason: reportedText(lean.reason, chars) }
const faultsWithin = (faults: ReplayView["faults"], chars: number): ReplayView["faults"] => faults.map((f) => ({ ...f, message: reportedText(f.message, chars) }))

function findingView(f: ReplayFinding, fn: TsirFunction, codec: ValueCodec, chars: number): ReplayView["findings"][number] {
  const shown = fn.params.map((p, i) => showValue(f.args[i], p.type, codec, chars))
  const args = shown.map(shownJson)
  const inputText = `{${fn.params.map((p, i) => `${p.name}: ${formatShown(shown[i]!)}`).join(", ")}}`
  const command = `pnpm ts-lean drt --only ${String(fn.id)}`
  switch (f.k) {
    case "translation-divergence": {
      const request = f.request === null ? null : reportedRequest(f.request, chars)
      const [ts, lean] = [reportedText(f.ts, chars), reportedText(f.lean, chars)]
      return {
        json: { k: f.k, args, request, kind: f.kind, ts, lean, replay: command },
        text: `translation divergence [${f.kind}]: TS ${ts}, Lean ${lean}  input ${inputText}${request === null ? "" : `  request ${request}`}  replay: ${command}`,
      }
    }
    case "harness": {
      const detail = reportedText(f.detail, chars)
      return { json: { k: f.k, args, detail, replay: command }, text: `harness finding: ${detail}  input ${inputText}  replay: ${command}` }
    }
    case "fault": {
      const message = reportedText(f.message, chars)
      return { json: { k: f.k, args, message, afterCall: f.afterCall }, text: `fault: ${message}` }
    }
    default: {
      const unreachable: never = f
      return unreachable
    }
  }
}

/** One solved query (solve.ts's SolvedQuery; the package exports the driver only). */
export type SolvedQuery = Awaited<ReturnType<typeof solveQueries>>[number]
type SolverCounterexample = Extract<SolvedQuery, { readonly kind: "counterexample" }>

/**
 * What the replay is asked about a solved counterexample: the model, its depth, which query it answers and the solver's
 * `exact` flag. The flag lives here and nowhere in the evidence (C08.12): the replay spends it (an exact
 * counterexample is never re-solved, a havoc one is block-and-re-solved, spec 010 section 7), and `claims` then judges
 * the replay alone. The one mapping for the project run and the bench, so neither can drop it.
 */
export function replayRequestOf(s: SolverCounterexample): Parameters<typeof replayCounterexample>[3] {
  return { model: s.model, depth: s.depth, query: s.name === "no-fail" ? "no-fail" : "spec", exact: s.exact }
}

/** The function a replay ran, when a caller wants the inputs and the outcome shown as tsl-value/0 JSON. */
interface ReplaySubject {
  readonly fn: TsirFunction
  readonly mod: TsirModule
}

/** Whether a replay record confirms: its own `confirmed` AND a `replayStatus` that can (`ok`, `thrown`). The status is
 * read here, never recomputed: `outside`, `failed` and `timeout` are never confirmed whatever else the record says. */
const isConfirmed = (evidence: ReplayEvidence): boolean => evidence.confirmed && (evidence.replay.status === "ok" || evidence.replay.status === "thrown")

/** The raw facts of one replay as claims' `ReplayOutcome` (D-08). `confirmed` is read from the replay's own
 * `replayStatus`: only `ok` and `thrown` ever confirm, so `outside`, `failed` and `timeout` never do, whatever
 * else the evidence says. Nothing here is a level. */
function replayOutcome(evidence: ReplayEvidence, subject: ReplaySubject | undefined): ReplayOutcome {
  const shown = subject === undefined ? undefined : replayedRow(evidence, subject.fn, subject.mod).counterexample
  const cx = shown === undefined ? undefined : counterexampleJson(shown)
  return {
    confirmed: isConfirmed(evidence),
    ...(evidence.reason === undefined ? {} : { reason: evidence.reason }),
    input: shown?.input === undefined ? [] : shown.input.map(([, v]) => shownJson(v)),
    ts: cx?.result ?? evidence.replay.detail,
    lean: evidence.lean,
    rounds: (evidence.refinements ?? 0) + 1,
  }
}

/** One solved query as claims' evidence, with the replay it went through (a counterexample goes through `replay`,
 * the only way to a confirmation, TSL-S8). Judging it is `claims.judgeSpec`'s. */
export async function queryEvidence(
  s: SolvedQuery,
  replay: (cex: SolverCounterexample) => Promise<ReplayEvidence>,
  subject?: ReplaySubject,
): Promise<QueryEvidence> {
  return (await answerQuery(s, replay, subject)).evidence
}

/** A solved query's evidence and, for a counterexample, the replay record it was built from (the row shows both). */
interface Answer {
  readonly evidence: QueryEvidence
  readonly replayed?: ReplayEvidence
}

async function answerQuery(s: SolvedQuery, replay: (cex: SolverCounterexample) => Promise<ReplayEvidence>, subject?: ReplaySubject): Promise<Answer> {
  const query = s.name === "no-fail" ? "no-fail" : "spec"
  if (s.kind === "bounded") return { evidence: { query, tier: "bounded", depth: s.depth } }
  if (s.kind === "unknown") return { evidence: { query, tier: "unknown", reason: s.reason } }
  const replayed = await replay(s)
  return { evidence: { query, tier: "counterexample", replay: replayOutcome(replayed, subject) }, replayed }
}

/** The facts of a row that answers no replay: a bounded query shows its depth, an unknown one its reason. */
function plainFacts(s: SolvedQuery): RowFacts {
  return s.kind === "bounded" ? { query: s.name, depth: s.depth } : s.kind === "unknown" ? { query: s.name, reason: reportedText(s.reason) } : { query: s.name }
}

/** The reason a judgement records, when it has one. */
const reasonOf = (j: Judgement): string | undefined => ("reason" in j ? j.reason : undefined)

/**
 * The entry of a bench from its solved queries (T-PS-21), orchestration only. The `spec` query (the seeded false
 * property) is decided first; a confirmed replay ends the entry (the remaining counterexamples are not replayed, so
 * the entry's time stays the false-property to confirmed-counterexample time). Every other query counts: the level is
 * `claims.judgeSpec` of everything seen, so a `spec` BOUNDED beside a `no-fail` counterexample, or a `no-fail`
 * BOUNDED beside a `spec` timeout, is never BOUNDED. `query` and `evidence` name the query that decides the level
 * (the first one whose own judgement has it; a BOUNDED entry has none), for the entry's facts.
 */
export async function benchEntryVerdict(
  solved: readonly SolvedQuery[],
  replay: (cex: SolverCounterexample) => Promise<ReplayEvidence>,
  subject?: ReplaySubject,
): Promise<{ readonly judgement: Judgement; readonly query?: string; readonly evidence?: ReplayEvidence }> {
  const ordered = [...solved.filter((s) => s.name === "spec"), ...solved.filter((s) => s.name !== "spec")]
  const seen: { readonly s: SolvedQuery; readonly answer: Answer }[] = []
  for (const s of ordered) {
    const answer = await answerQuery(s, replay, subject)
    seen.push({ s, answer })
    if (answer.evidence.tier === "counterexample" && answer.evidence.replay.confirmed) break
  }
  const judgement = judgeSpec(seen.map((x) => x.answer.evidence))
  const deciding = judgement.level === "BOUNDED" ? undefined : seen.find((x) => judgeSpec([x.answer.evidence]).level === judgement.level)
  return {
    judgement,
    ...(deciding === undefined ? {} : { query: deciding.s.name }),
    ...(deciding?.answer.replayed === undefined ? {} : { evidence: deciding.answer.replayed }),
  }
}

/**
 * Per-query counts of report rows (T-PS-21 review), by the level `judgeSpec` gave each. Only rows of an answered
 * query (with a `query` name) count: a function with no planned query, or whose solve threw, has one function-level
 * `unknown` row that answers no query. The per-function summary cannot carry these counts: a function REFUTED by one
 * query hides an unconfirmed counterexample of another, and TSL-S8 counts every unconfirmed counterexample.
 */
export function summarizeQueries(rows: readonly Pick<AnsweredQuery, "judgement" | "query">[]): {
  readonly total: number
  readonly refuted: number
  readonly unconfirmed: number
  readonly bounded: number
  readonly unknown: number
} {
  const answered = rows.filter((r) => r.query !== undefined)
  const count = (level: Judgement["level"]) => answered.filter((r) => r.judgement.level === level).length
  return {
    total: answered.length,
    refuted: count("REFUTED"),
    unconfirmed: count("unconfirmed"),
    bounded: count("BOUNDED"),
    unknown: count("unknown"),
  }
}

/** One query row before serialization: the function it belongs to and its verdict. */
type QueryRow = { readonly module: string; readonly fn: string } & AnsweredQuery

/** The report form of one row, in the smt-analyze/4 key order: module, fn,
 * verdict, depth, query, reason, input, defaulted, made, result, then (replayed rows) lean, findings, replayStatus, faults. No time: timings
 * live in the timings file, so the report is byte-identical across runs. */
export function rowJson(row: QueryRow): FunctionRow {
  return {
    module: row.module,
    fn: row.fn,
    verdict: row.judgement.level,
    ...(row.depth === undefined ? {} : { depth: row.depth }),
    ...(row.query === undefined ? {} : { query: row.query }),
    ...(row.reason === undefined ? {} : { reason: row.reason }),
    ...(row.counterexample === undefined ? {} : counterexampleJson(row.counterexample)),
    ...(row.replay === undefined ? {} : replayJson(row.replay)),
  }
}

/** The characters of a whole report. A string holds some 5 · 10^8, and a reader of the report has to hold it, too. */
const REPORT_CHARS = 100_000_000
/** A row up to this size stays whole in every report: the values of large ones take no space from it. */
const SMALL_ROW = 4_000

/** The rows with the values that fit into a report of `limit` characters, in their order, and how many are without theirs. Each value has a
 * limit of its own, but there can be any number of rows. */
export function withinReport(rows: readonly QueryRow[], limit: number = REPORT_CHARS): { readonly rows: readonly QueryRow[]; readonly leftOut: number } {
  let used = 0
  let leftOut = 0
  const fitting = rows.map((row) => {
    if (row.counterexample === undefined && row.replay === undefined) return row
    // A line of the report is indented by four more characters than here.
    const json = JSON.stringify(rowJson(row), null, 2)
    const size = json.length + 4 * json.split("\n").length + counterexampleLine(row).length + findingLines(row).reduce((n, line) => n + line.length, 0)
    if (size <= SMALL_ROW) return row
    if (used + size <= limit) {
      used += size
      return row
    }
    leftOut += 1
    return withoutValues(row)
  })
  return { rows: fitting, leftOut }
}

/** `row` with each value that is not small cut to nothing: that there was one, and its size, stay. */
function withoutValues(row: QueryRow): QueryRow {
  const still = ({ cut }: CutValue): CutValue => ({ cut: { ...cut, begins: "", written: 0 } })
  const none = (v: ShownValue): ShownValue => {
    if ("cut" in v) return still(v)
    const text = formatShown(v)
    return text.length <= LEAST_VALUE_CHARS ? v : cutTo(text, 0, JSON.stringify(shownJson(v)))
  }
  const noneOf = (arg: unknown): unknown => {
    if (typeof arg === "object" && arg !== null && "cut" in arg) return still(arg as CutValue)
    const text = JSON.stringify(arg)
    return text.length <= LEAST_VALUE_CHARS ? arg : cutTo(text, 0)
  }
  const { counterexample: cex, replay } = row
  const result = cex?.result
  const short = (text: string): string => reportedText(text, SMALL_ROW / 10)
  return {
    ...row,
    ...(row.reason === undefined ? {} : { reason: short(row.reason) }),
    ...(cex === undefined ? {} : { counterexample: {
      ...cex,
      ...(cex.input === undefined ? {} : { input: cex.input.map(([name, v]) => [name, none(v)] as const) }),
      ...(cex.made === undefined ? {} : { made: cex.made.map((one) => ({ ...one, ...(one.call === undefined ? {} : { call: short(one.call) }) })) }),
      ...(result === undefined ? {} : { result: result.kind === "threw" ? { kind: "threw", message: short(result.message) } : { kind: "returned", actual: none(result.actual), ...(result.expected === undefined ? {} : { expected: none(result.expected) }) } }),
    } }),
    ...(replay === undefined ? {} : { replay: {
      ...replay,
      lean: leanWithin(replay.lean, SMALL_ROW / 10),
      faults: faultsWithin(replay.faults, SMALL_ROW / 10),
      findings: replay.findings.map((f) => ({ json: Object.fromEntries(Object.entries(f.json).map(([key, x]) => [key, key === "args" ? (x as readonly unknown[]).map(noneOf) : typeof x === "string" && key !== "replay" ? short(x) : x])), text: short(f.text) })),
    } }),
  }
}

/** The keys a replay adds after `result`: `lean`, `findings`, `replayStatus`, and `faults` only when the replay left some. */
export function replayJson(replay: ReplayView): Pick<FunctionRow, "lean" | "findings" | "replayStatus" | "faults"> {
  return {
    lean: replay.lean,
    findings: replay.findings.map((f) => f.json),
    replayStatus: replay.status,
    ...(replay.faults.length === 0 ? {} : { faults: replay.faults.map((f) => ({ message: f.message, afterCall: f.afterCall })) }),
  }
}

/** The stdout lines under a REFUTED / unconfirmed row: one per finding, a fault as `  fault: <message>` (T-RUN-03). */
export function findingLines(row: RowFacts): string[] {
  const lines = (row.replay?.findings ?? []).map((f) => `  ${f.text}`)
  return lines.filter((line, i) => lines.indexOf(line) === i)
}

const isFile = (path: string): boolean => {
  try {
    return !statSync(path).isDirectory()
  } catch {
    return false
  }
}

/** `--oracle <exe>`: an executable, or a script (`.mjs`, `.js`, `.cjs`) run under the current node. */
export function oracleCommandOf(path: string, cwd: string): OracleCommand {
  const abs = resolve(path)
  return /\.(?:mjs|cjs|js)$/.test(abs) ? { command: process.execPath, args: [abs], cwd } : { command: abs, args: [], cwd }
}

/** The report's name for a skip reason's class (`summary.leanSkipped` counts rows per class). */
export function skipClass(reason: string): string {
  if (reason === "disabled") return "disabled"
  if (reason.startsWith("oracle unavailable")) return "oracle unavailable"
  if (reason.startsWith("no oracle entry")) return "no oracle entry"
  if (reason.startsWith("argument")) return "argument has no tsl-value form"
  if (reason === "the replay did not run" || reason.startsWith("not replayed: ")) return "replay did not run"
  return "other"
}

/** The real call's budget in one replay attempt, in milliseconds (not the
 * solver's `--timeout`: the call runs the user's program). */
const REPLAY_CALL_TIMEOUT_MS = 5000

async function analyzeModule(
  mod: TsirModule,
  repoRoot: string,
  depth: number,
  timeoutMs: number,
  target: ReplayTarget,
  /** The milliseconds spent building an oracle so far: a function's time excludes what was built during it. */
  building: () => number,
  /** The characters of a value in the report. */
  chars: number | undefined,
  /** What the declared types have where the TSIR has a wider type. */
  declared: DeclaredValues | undefined,
): Promise<{ readonly rows: QueryRow[]; readonly functions: Array<FunctionJudgement> }> {
  const rows: QueryRow[] = []
  const functions: FunctionJudgement[] = []
  for (const fn of mod.functions) {
    const started = process.hrtime.bigint()
    const buildingBefore = building()
    let parts: AnsweredQuery[] = []
    let evidence: QueryEvidence[] = []
    try {
      const solved = await solveQueries(mod, fn.name, depth, { timeoutMs, ...(declared === undefined ? {} : { declared }) })
      const replay = (s: SolverCounterexample): Promise<ReplayEvidence> =>
        replayCounterexample(resolve(repoRoot, mod.path), mod, fn.name, replayRequestOf(s), { target, depth, ...(declared === undefined ? {} : { declared }) })
      parts = []
      evidence = []
      for (const s of solved) {
        const answer = await answerQuery(s, replay, { fn, mod })
        evidence.push(answer.evidence)
        parts.push({ judgement: judgeSpec([answer.evidence]), ...(answer.replayed === undefined ? plainFacts(s) : { query: s.name, ...replayedRow(answer.replayed, fn, mod, chars) }) })
      }
      // A function with no planned query is listed, unknown: dropping it
      // would shrink the TSL-C6 denominator (T-PS-21).
      if (parts.length === 0) parts = [unanswered(judgeSpec([]))]
    } catch (error) {
      // No answer at all: the evidence is one unknown query, judged like any other (the row names no query).
      evidence = [{ query: "spec", tier: "unknown", reason: error instanceof Error ? error.message : String(error) }]
      parts = [unanswered(judgeSpec(evidence))]
    }
    const ms = Math.max(0, Number(process.hrtime.bigint() - started) / 1e6 - (building() - buildingBefore))
    pushAll(rows, parts.map((p) => ({ module: mod.path, fn: fn.name, ...p })))
    functions.push({ judgement: judgeSpec(evidence), module: mod.path, fn: fn.name, ms })
  }
  return { rows, functions }
}

/** One analyzed function: the claims judgement of all its queries (the summary's unit) and its time. */
type FunctionJudgement = { readonly judgement: Judgement; readonly module: string; readonly fn: string; readonly ms: number }

/** The row of a function that answered no query (none planned, or the solve threw): it carries the judgement's
 * reason and no query name. */
function unanswered(judgement: Judgement): AnsweredQuery {
  const reason = reasonOf(judgement)
  return { judgement, ...(reason === undefined ? {} : { reason }) }
}

/** The bench's scratch directory (`<tmp>/tslean-bench-XXXXXX`, in any
 * spelling: a path, its real path, a `file://` URL) as a report shows it. */
const BENCH_DIR = /(?:file:\/\/)?[^\s'"`()]*tslean-bench-[A-Za-z0-9_-]{6}/g

/** A bench label with the scratch directory's random name replaced by
 * `<bench>` in its reason and thrown message: a runner error names the
 * module path, and the report must not change from run to run (T-PS-20). */
export function redactBenchLabel(label: AnsweredQuery): AnsweredQuery {
  const redact = (text: string): string => text.replace(BENCH_DIR, "<bench>")
  const redactDeep = (v: unknown): unknown =>
    typeof v === "string" ? redact(v) : Array.isArray(v) ? v.map(redactDeep) : v !== null && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, redactDeep(x)])) : v
  const result = label.counterexample?.result
  const replay = label.replay
  return {
    ...label,
    ...(label.reason === undefined ? {} : { reason: redact(label.reason) }),
    ...(label.counterexample === undefined || result?.kind !== "threw"
      ? {}
      : { counterexample: { ...label.counterexample, result: { kind: "threw", message: redact(result.message) } } }),
    // A runner error or a fault message may name the scratch module too.
    ...(replay === undefined ? {} : { replay: redactDeep(replay) as ReplayView }),
  }
}

/** TSL-E5 times the seeded false property to its confirmed counterexample: the times (ascending) of the entries whose
 * judgement is REFUTED by the `spec` query (a confirmed `no-fail` input is a real failure, but not the seeded one). */
export function benchConfirmedMs(entries: readonly { readonly label: Pick<AnsweredQuery, "judgement" | "query">; readonly ms: number }[]): number[] {
  return entries.filter((e) => e.label.judgement.level === "REFUTED" && e.label.query === "spec").map((e) => e.ms).sort((a, b) => a - b)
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
export async function runAnalyze(
  args: AnalyzeArgs,
  /** The replay target of the run (default: the production one over the given environment, opened once and closed in
   * `finally`). A test seam: it receives the environment (the program's codec, the oracle table, the lazy oracle). */
  openTarget: (env: ReplayTargetOptions) => ReplayTarget & { close(): void } = (env) => openReplayTarget(env),
  /** The type-valid extraction of the run (default: the pipeline's). A test seam, as `ExtractDeps` of `extract` is: a
   * test of the report reads recorded TSIR (T-P6-370). */
  extract: AnalyzeExtract = extractTypeValid,
): Promise<AnalyzeRun> {
  // The bound on the oracle build is refused up front when the environment spells it wrongly (a usage error, exit 2).
  let timeoutSeconds: number
  try {
    timeoutSeconds = oracleBuildTimeoutSeconds(args.oracleBuildTimeout)
  } catch (error) {
    throw new Error(`analyze: ${error instanceof Error ? error.message : String(error)}`)
  }
  // SIGINT and SIGTERM remove the run's temporary directories (T-RUN-09); installed for the run, removed after it.
  const guard = installInterruptCleanup()
  try {
    return await analyzeRun(args, openTarget, extract, guard, timeoutSeconds)
  } finally {
    guard.dispose()
  }
}

/** What the run asks of an extraction: the program, and what of it the front end refused. */
type AnalyzeExtract = (tsconfig: string, projectDir: string) => Promise<Pick<CliExtractResult, "program"> & Partial<Pick<CliExtractResult, "listedExports" | "callableMembers" | "plainTypes" | "openTypes" | "classTypes" | "declaredValues" | "unreadRequires" | "notEs">> & { readonly outcomes?: readonly { readonly decl: string; readonly status: string }[] }>

interface AnalyzeRun {
  readonly report: Record<string, unknown>
  readonly timings: Record<string, unknown>
  readonly stdout: string
}

async function analyzeRun(
  args: AnalyzeArgs,
  openTarget: (env: ReplayTargetOptions) => ReplayTarget & { close(): void },
  extract: AnalyzeExtract,
  guard: InterruptGuard,
  timeoutSeconds: number,
): Promise<AnalyzeRun> {
  const project = args.project
  const explicit = project !== undefined
  // The root is the tsconfig's own directory (`projectLayout`, the one
  // derivation `extract` and `verify` share), not a `tsconfig.json`-only
  // regex (C07.9). The default is the corpus.
  const { dir: repoRoot, tsconfig } = projectLayout(explicit ? project : CORPUS.tsconfig)

  const allRows: QueryRow[] = []
  // One aggregate per analyzed function (the summary's unit; rows are per query).
  const perFunction: FunctionJudgement[] = []
  const specDiagnostics: { readonly code: string; readonly file: string; readonly line: number; readonly column: number; readonly message: string }[] = []
  // The extraction refuses an error-category TypeScript diagnostic
  // (TSL-E001) or a missing `strict` (TSL-E002) before anything is lowered
  // (ADR-EL-006): a `ProjectRefused` escapes unchanged (B2), everything else
  // is still wrapped as a generic "project refused" error.
  const { program, outcomes = [], listedExports, callableMembers, plainTypes, openTypes, classTypes, declaredValues, unreadRequires, notEs = [] } = await (async () => {
    try {
      return await extract(tsconfig, repoRoot)
    } catch (error) {
      if (error instanceof ProjectRefused || error instanceof NoResult) throw error
      throw new Error(`analyze: project refused: ${error instanceof Error ? error.message : String(error)}`)
    }
  })()
  // `//@` annotations that could not be attached (T-PS-12): reported, never
  // silently dropped — the function is then analyzed without its spec. After them the contracts in the words of a comment (T-P6-697).
  for (const d of [...unreadAnnotations(program), ...documentedContracts(program)]) {
    specDiagnostics.push({ code: d.code, file: d.span.file, line: d.span.line, column: d.span.column, message: d.message })
  }
  let bench: Record<string, unknown> | undefined
  let benchLean: readonly string[] = []
  let benchTimings: { readonly entries: ReadonlyArray<{ readonly bug: string; readonly ms: number }>; readonly confirmedCount: number; readonly medianMs: number | null; readonly oracleBuildMs?: number; readonly target: string } | undefined

  // The replay environment (D-06 Decisions 5 and 6). Every analyzed function has the oracle table of its program
  // (translator refusals included), and the Lean side asks an oracle built lazily by the toolchain port at the first
  // attempt that can reach it, once per run and per scope:
  //   - corpus mode: the repository's own `tsl-oracle`;
  //   - `--project`: the oracle of the analyzed program, generated and built in a temporary workspace;
  //   - the bench: the oracle of the seeded functions, in a temporary workspace of its own.
  // `--oracle` replaces the oracle in every mode; `--lean-replay off` builds nothing.
  const corpusMode = !explicit
  const repository = resolve(args.root ?? defaultRepositoryRoot())
  const keepWorkspace = args.keepWorkspace === true
  const inProgram = new Set<TsirModule>(program.modules)
  const benchEntries = args.bench ? benchSet() : []
  const benchModule = benchEntries.length === 0 ? undefined : { ...benchEntries[0]!.tsir, functions: benchEntries.flatMap((e) => e.tsir.functions) }
  // The translator refuses a declaration by name; that it throws on the program is a fault of ts-lean. The replay goes on, and the run says so.
  let translatorStopped: TranslatorFailure | undefined
  const readFromTsir = new Set<string>()
  const tableFor = (scope: readonly TsirModule[]): ReadonlyMap<string, DrtFunction> => {
    try {
      return new Map(corpusFunctions(scope, repoRoot).functions.map((f) => [f.key, f] as const))
    } catch (error) {
      // No table: every function is derived from its TSIR.
      translatorStopped = failureOf(error)
      return new Map()
    }
  }
  let table: ReadonlyMap<string, DrtFunction> | undefined
  const tableOf = (): ReadonlyMap<string, DrtFunction> => (table ??= tableFor(corpusMode ? program.modules.filter((m) => m.path.startsWith(CORPUS.scopePrefix)) : program.modules))
  let benchTable: ReadonlyMap<string, DrtFunction> | undefined
  const benchTableOf = (): ReadonlyMap<string, DrtFunction> => (benchTable ??= tableFor(benchModule === undefined ? [] : [benchModule]))
  // The one-time builds, timed apart from the replay (TSL-E5's median is replay time) and kept out of every function's and entry's time.
  const buildMs: { program: number | null; bench: number | null } = { program: null, bench: null }
  let spentBuilding = 0
  const timedBuild = async <T>(which: "program" | "bench", build: () => Promise<T>): Promise<T> => {
    const started = process.hrtime.bigint()
    try {
      return await build()
    } finally {
      const ms = Number(process.hrtime.bigint() - started) / 1e6
      buildMs[which] = (buildMs[which] ?? 0) + ms
      spentBuilding += ms
    }
  }
  // The generated workspaces of the run: removed in `finally` unless `--keep-workspace`.
  const workspaces: string[] = []
  const workspace = (prefix: string): string => {
    const dir = mkdtempSync(join(tmpdir(), prefix))
    workspaces.push(dir)
    // Kept workspaces survive an interrupt as they survive the run (`--keep-workspace`).
    if (!keepWorkspace) guard.track(dir)
    return dir
  }
  // A reason names no random temp directory: the report is a pure function of the corpus and the flags.
  const redactWorkspace = (reason: string, dir: string): string => {
    let real = dir
    try {
      real = realpathSync(dir)
    } catch {
      // not there: only the given spelling
    }
    return [...new Set([real, dir])].sort((a, b) => b.length - a.length).reduce((text, d) => text.split(d).join("<workspace>"), reason)
  }
  const buildOptions = { timeoutSeconds, signal: guard.signal }
  const programOracle = async (modules: readonly TsirModule[], prefix: string): Promise<OracleCommand | NoOracle> => {
    const dir = workspace(prefix)
    const built = await processProgramOracleAsync({ modules, repository }, dir, buildOptions)
    return "unavailable" in built ? { ...built, unavailable: redactWorkspace(built.unavailable, dir) } : built
  }
  // A program that its build did not make is not asked, and the run does not go on without one: it has no result (T-P6-636).
  let noResult: string | undefined
  const asBuilt = (built: OracleCommand | NoOracle): OracleCommand | NoOracle => {
    if ("unavailable" in built && built.noResult === true) noResult = built.unavailable
    return built
  }
  const needResult = (): void => {
    if (noResult !== undefined) throw new NoResult(noResult)
  }
  // A project with files that are no ES modules for TypeScript runs from the output of its compiler, made at the first replay (T-P6-627).
  let form: Promise<EmittedForm> | undefined
  let sourcesRan: EmittedForm["sourcesRan"]
  const formOf = (): Promise<EmittedForm> => (form ??= emittedForm({ tsconfig: resolve(repoRoot, tsconfig), sources: repoRoot, notEs, work: workspace("tslean-form-"), repository, signal: guard.signal }).then((made) => {
    sourcesRan = made.sourcesRan
    if (sourcesRan !== undefined) console.error(`analyze: ${sourcesRanLine(sourcesRan)}`)
    return made
  }))
  const env: ReplayTargetOptions = {
    ...(notEs.length === 0 ? {} : { fileInNode: async (source: string) => (await formOf()).fileOf(source) }),
    timeoutMs: REPLAY_CALL_TIMEOUT_MS,
    codec: valueCodec(programTypeTable(program.modules)),
    leanReplay: args.leanReplay,
    ...(listedExports === undefined ? {} : { listedExports }),
    ...(callableMembers === undefined ? {} : { callableMembers }),
    ...(plainTypes === undefined ? {} : { plainTypes }),
    ...(openTypes === undefined ? {} : { openTypes }),
    ...(classTypes === undefined ? {} : { classTypes }),
    ...(declaredValues === undefined ? {} : { declared: declaredValues }),
    ...(unreadRequires === undefined ? {} : { unreadRequires }),
    modules: program.modules,
    scope: (request) => (inProgram.has(request.module) ? "program" : "bench"),
    functions: (fnId, request) => {
      const found = (inProgram.has(request.module) ? tableOf() : benchTableOf()).get(fnId)
      if (found === undefined) readFromTsir.add(`${request.module.path} ${request.fn.name}`)
      return found
    },
    oracle: async (scope) => {
      if (args.oracle !== undefined) {
        // A path that does not exist is reported up front the way a spawn failure is (a skip with its cause, not a Lean crash).
        if (!isFile(resolve(args.oracle))) return { unavailable: `oracle unavailable: ${ORACLE_START_FAILURE}${args.oracle}: no such file` }
        return oracleCommandOf(args.oracle, repoRoot)
      }
      if (scope === "bench") return asBuilt(await timedBuild("bench", () => programOracle(benchModule === undefined ? [] : [benchModule], "tslean-bench-")))
      return asBuilt(await timedBuild("program", () => (corpusMode ? corpusOracleAsync(repository, buildOptions) : programOracle(program.modules, "tslean-analyze-"))))
    },
  }
  // One replay target for the whole run (the module loop and the bench): its
  // runners and its oracle process start on first use and are closed in `finally` (D-06 Decision 5).
  const target = openTarget(env)
  guard.onInterrupt(() => target.close())
  const analyzedModules: TsirModule[] = []
  const notInScope: string[] = []
  try {
    for (const mod of program.modules) {
      // Default corpus scope: the apps fixtures. An explicit --project
      // analyzes everything it contains.
      if (!explicit && !mod.path.startsWith(CORPUS.scopePrefix)) {
        notInScope.push(mod.path)
        continue
      }
      const analyzed = await analyzeModule(mod, repoRoot, args.depth, args.timeoutMs, target, () => spentBuilding, args.valueLimit, declaredValues)
      needResult()
      analyzedModules.push(mod)
      pushAll(allRows, analyzed.rows)
      pushAll(perFunction, analyzed.functions)
    }

    if (args.bench) {
      const inLean: ReplayedInLean[] = []
      const entries: Array<{ bug: string; fn: string; label: AnsweredQuery; ms: number }> = []
      // Replay needs the real TypeScript: each seeded function is written to a
      // scratch module (a missing module once "confirmed" every bench entry:
      // the runner reported the import failure as a throw — T-PS-11).
      const { mkdtempSync, writeFileSync } = await import("node:fs")
      const { tmpdir } = await import("node:os")
      const benchDir = mkdtempSync(resolve(tmpdir(), "tslean-bench-"))
      guard.track(benchDir)
      try {
        for (const { bug, tsir, source } of benchEntries) {
          const started = process.hrtime.bigint()
          const buildingBefore = spentBuilding
          let label: AnsweredQuery
          try {
            const fn = tsir.functions[0]!
            const solved = await solveQueries(tsir, fn.name, 3, { timeoutMs: args.timeoutMs })
            const modulePath = resolve(benchDir, `${bug}.ts`)
            const entry = await benchEntryVerdict(solved, async (cex) => {
              writeFileSync(modulePath, source)
              return replayCounterexample(modulePath, tsir, fn.name, replayRequestOf(cex), { target })
            }, { fn, mod: tsir })
            // The bench label carries no depth (a seeded bug's entry).
            const reason = reasonOf(entry.judgement)
            label = {
              judgement: entry.judgement,
              ...(entry.query === undefined ? {} : { query: entry.query }),
              ...(entry.evidence === undefined ? (reason === undefined ? {} : { reason }) : (({ depth: _depth, ...facts }) => facts)(replayedRow(entry.evidence, fn, tsir))),
            }
          } catch (error) {
            const unknown = judgeSpec([{ query: "spec", tier: "unknown", reason: error instanceof Error ? error.message : String(error) }])
            label = unanswered(unknown)
          }
          if (label.replay !== undefined) inLean.push({ at: tsir.functions[0]!.name, lean: label.replay.lean })
          // The entry's time is its replay: the one-time oracle build (lazy, so inside the first entry that reached Lean) is not part of it.
          entries.push({ bug, fn: tsir.functions[0]!.name, label: redactBenchLabel(label), ms: Math.max(0, Number(process.hrtime.bigint() - started) / 1e6 - (spentBuilding - buildingBefore)) })
        }
      } finally {
        removeTree(benchDir)
      }
      const confirmed = benchConfirmedMs(entries)
      const median = confirmed.length === 0 ? null : confirmed[Math.floor(confirmed.length / 2)]!
      bench = {
        set: "T-P4-07 scalar-representable classes (4 of 7; string/array/evaluation-order classes need the DRT lane)",
        // Each entry names its function (T-CLAIM-09): `module` and `fn` are the declaration id `v:<module>#<fn>`.
        entries: entries.map(({ bug, fn, label }) => ({
          module: BENCH_MODULE,
          fn,
          bug,
          verdict: label.judgement.level,
          ...(label.query === undefined ? {} : { query: label.query }),
          ...(label.reason === undefined ? {} : { reason: label.reason }),
          ...(label.counterexample === undefined ? {} : counterexampleJson(label.counterexample)),
          ...(label.replay === undefined ? {} : replayJson(label.replay)),
        })),
        confirmedCount: confirmed.length,
      }
      benchLean = leanComparisonLines("analyze: bench", inLean)
      benchTimings = {
        entries: entries.map(({ bug, ms }) => ({ bug, ms })),
        confirmedCount: confirmed.length,
        medianMs: median,
        // The one-time `lake build tsl-oracle` of the bench's seeded functions: beside the median, never in it.
        ...(buildMs.bench === null ? {} : { oracleBuildMs: Math.round(buildMs.bench) }),
        // TSL-E5 soft target: median < 1000 ms.
        target: "median < 1000 ms (soft)",
      }
      needResult()
    }
  } finally {
    target.close()
    if (!keepWorkspace) for (const dir of workspaces) removeTree(dir)
  }

  const { rows, leftOut } = withinReport(allRows)
  // Per function, not per row (T-PS-21): a function is BOUNDED only when all
  // its queries are (claims.judgeSpec). `queries` counts the answered queries
  // by verdict: a function's REFUTED hides an unconfirmed query beside it,
  // and every unconfirmed counterexample counts for TSL-S8.
  const replayed = rows.filter((r) => r.replay !== undefined)
  const skippedBy = new Map<string, number>()
  for (const r of replayed) if (r.replay!.lean.k === "skipped") skippedBy.set(skipClass(r.replay!.lean.reason), (skippedBy.get(skipClass(r.replay!.lean.reason)) ?? 0) + 1)
  const leanCount = (k: LeanReplay["k"]): number => replayed.filter((r) => r.replay!.lean.k === k).length
  const outsideBy = new Map<string, number>()
  for (const r of replayed) {
    const lean = r.replay!.lean
    if (lean.k === "outside") outsideBy.set(lean.reason, (outsideBy.get(lean.reason) ?? 0) + 1)
  }
  const translatorFailure = translatorStopped === undefined ? undefined : { message: translatorStopped.what, functions: [...readFromTsir].sort() }
  const statusCount = (status: ReplayStatus): number => replayed.filter((r) => r.replay!.status === status).length
  const summary = {
    functions: perFunction.length,
    refuted: perFunction.filter((f) => f.judgement.level === "REFUTED").length,
    unconfirmed: perFunction.filter((f) => f.judgement.level === "unconfirmed").length,
    bounded: perFunction.filter((f) => f.judgement.level === "BOUNDED").length,
    unknown: perFunction.filter((f) => f.judgement.level === "unknown").length,
    queries: summarizeQueries(rows),
    // Findings: every translation divergence of every replayed row (a TS/Lean disagreement, never a verdict change).
    translationDivergences: replayed.reduce((n, r) => n + r.replay!.findings.filter((f) => f.json.k === "translation-divergence").length, 0),
    // Rows whose Lean side was skipped, per reason class (sorted: the report is deterministic).
    leanSkipped: Object.fromEntries([...skippedBy].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))),
    // The Lean side of every replayed row by outcome (every key present, so an oracle that crashes on every attempt is
    // visible as `outside` beside `agree`), and the `outside` rows by reason (a crash, a timeout, a Lean `fail`).
    leanOutcomes: { agree: leanCount("agree"), diverge: leanCount("diverge"), outside: leanCount("outside"), harness: leanCount("harness"), skipped: leanCount("skipped") },
    leanOutside: Object.fromEntries([...outsideBy].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))),
    // Only when the translator threw on the program: a fault of ts-lean.
    ...(translatorFailure === undefined ? {} : { translatorFailure }),
    replayOutside: statusCount("outside"),
    replayFailed: statusCount("failed"),
    replayTimeout: statusCount("timeout"),
    replayFaults: replayed.filter((r) => r.replay!.faults.length > 0).length,
  }
  const report = {
    reportVersion: "smt-analyze/4",
    source: tsconfig,
    depth: args.depth,
    solverTimeoutMs: args.timeoutMs,
    // The analyzed modules and the hash of each one's TSIR (D-08 §7, D-10 §8): evidence names what it is about.
    modules: analyzedModules.map((m) => ({ path: m.path as string, tsirHash: moduleHash(m) })).sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0)),
    summary,
    // Only where a counterexample was replayed in the sources, although TypeScript writes another module form for `files` (T-P6-627).
    ...(sourcesRan === undefined ? {} : { sourcesRan }),
    ...(bench === undefined ? {} : { bench }),
    functions: rows.map(rowJson),
    specDiagnostics,
  }
  // A function's time once (its rows share it, T-PS-21).
  const totalMs = Math.round(perFunction.reduce((n, f) => n + f.ms, 0))
  const timings = {
    reportVersion: "smt-analyze-timings/1",
    totalMs,
    // The one-time oracle build of the analyzed program (`lake build tsl-oracle` in the repository for the corpus, in a
    // generated workspace for `--project`; at the first replay that reached the oracle), never in the report and never in a time below.
    ...(buildMs.program === null ? {} : { oracleBuildMs: Math.round(buildMs.program) }),
    functions: perFunction.map((f) => ({ module: f.module, fn: f.fn, ms: f.ms })),
    ...(benchTimings === undefined ? {} : { bench: benchTimings }),
  }
  // Functions and constants (`v:`): a refused type is no function that this command would have looked at.
  const refused = outcomes.filter((o) => o.status === "refused" && o.decl.startsWith(corpusMode ? `v:${CORPUS.scopePrefix}` : "v:")).map((o) => `${idModule(o.decl) ?? "?"} ${idName(o.decl)}`)
  const boundedShare = summary.functions === 0 ? 0 : Math.round((summary.bounded / summary.functions) * 100)
  const stdout = [
    `analyze: ${summary.functions} functions — ${summary.refuted} REFUTED, ${summary.bounded} BOUNDED, ${summary.unconfirmed} unconfirmed, ${summary.unknown} unknown (${totalMs} ms)`,
    // One line per replayed counterexample: the input and what the real
    // TypeScript did (T-PS-20).
    // Then one line per finding of that row (a fault is `  fault: <message>`).
    ...rows.filter((r) => r.judgement.level === "REFUTED" || r.judgement.level === "unconfirmed").flatMap((r) => [counterexampleLine(r), ...findingLines(r)]),
    // Beside the results, and before the shares: what these results leave out.
    ...leanComparisonLines("analyze", replayed.map((r) => ({ at: `${r.module} ${r.fn}`, lean: r.replay!.lean }))),
    ...benchLean,
    ...(translatorFailure === undefined ? readFromTsirLines("analyze", [...readFromTsir].sort()) : []),
    ...outsideScopeLines("analyze", "NOT ANALYZED", CORPUS.scopePrefix, notInScope),
    ...notAnalyzedLines(refused),
    ...(leftOut === 0 ? [] : [`analyze: the report is at its limit of ${REPORT_CHARS} characters: the values of ${leftOut} row(s) are left out of it and of these lines`]),
    `TSL-C6 bounded share: ${boundedShare}% of analyzed functions`,
    `TSL-S8 unconfirmed counterexamples: ${summary.queries.unconfirmed} of ${summary.queries.total} answered queries`,
    ...specDiagnostics.map((d) => `spec annotation: ${d.file}:${d.line}:${d.column} ${d.code} ${d.message}`),
    ...(keepWorkspace ? workspaces.map((dir) => `analyze: oracle workspace kept: ${dir}`) : []),
    ...(benchTimings === undefined ? [] : [`TSL-E5 bench median: ${String(benchTimings.medianMs)} ms over ${benchTimings.confirmedCount} confirmed seeded bug(s)`]),
  ].join("\n")
  if (translatorFailure !== undefined) for (const line of translatorFailureLines("analyze", translatorFailure)) sayFailure(translatorFailure.message, line)
  return { report, timings, stdout }
}

/** Canonical CLI entry point (see main.ts dispatcher). `analyze` is a test seam: the pass whose report is written. */
export const run = failingOnDefects(async (argv: readonly string[], analyze: typeof runAnalyze = runAnalyze): Promise<number> => {
  try {
    return await analyzeAndWrite(argv, analyze)
  } finally {
    await leftEnded()
  }
})

async function analyzeAndWrite(argv: readonly string[], analyze: typeof runAnalyze): Promise<number> {
  const args = parseAnalyzeArgs(argv)
  if (args.help) {
    console.log(ANALYZE_HELP)
    return 0
  }
  if (args.usageError !== undefined) {
    console.error(`analyze: ${args.usageError}`)
    return 2
  }
  let result
  try {
    result = await analyze(args)
  } catch (error) {
    if (error instanceof ProjectRefused) {
      for (const d of error.diagnostics) console.log(formatDiagnostic(d))
      console.error(`analyze: project refused: ${error.diagnostics.length} error diagnostic(s); no report written`)
      return 2
    }
    if (error instanceof NoResult) throw error
    console.error(error instanceof Error ? error.message : String(error))
    return 2
  }
  // The report checks itself before it is written (TSL-S8, C08.7): `claims` re-judges every level the document records
  // from the evidence it records, and a document that fails is an internal error, never a silent report.
  const problems = claimInvariants(result.report)
  if (problems.length > 0) {
    console.error(`ts-lean internal error: invalid smt-analyze/4: ${problems.join("; ")}`)
    return 1
  }
  const { writeFileSync, mkdirSync } = await import("node:fs")
  const out = args.out ?? ".reports/tsl/smt/analyze.json"
  // The findings first: a report that cannot be written takes nothing from them.
  console.log(result.stdout)
  try {
    mkdirSync(dirname(resolve(out)), { recursive: true })
    writeFileSync(resolve(out), `${JSON.stringify(result.report, null, 2)}\n`, "utf8")
    writeFileSync(resolve(timingsPath(out)), `${JSON.stringify(result.timings, null, 2)}\n`, "utf8")
  } catch (error) {
    console.error(`analyze: THE REPORT WAS NOT WRITTEN to ${out}: ${error instanceof Error ? error.message : String(error)}. The lines above are all there is of this run`)
    return 1
  }
  console.log(`analyze: report written to ${out} (timings: ${timingsPath(out)})`)
  return 0
}
