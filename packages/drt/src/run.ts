import { CYCLIC, fitted, fromJson, isStackLimit, jsonText, minOf, pushAll, reportedData, reportedJson, reportedText, STACK_LIMIT, toJson, TOO_MANY_PARTS, TslValueError } from "@ts-lean/tsir"
import type { DeclaredValues, EncodeResult, TsirType, TslValue, ValueCodec, ValuePlace } from "@ts-lean/tsir"
import { spawn } from "node:child_process"
import * as fc from "fast-check"
import type { DrtChild, DrtSpawn } from "node:child_process"
import { argumentsArbitrary, DEPTH_LIMIT, shallowerDepth } from "./arbitrary.ts"
import type { LiteralPools } from "./arbitrary.ts"
import { CALL_SITUATIONS, calledWith, inputSituations, notComparedOf } from "./as-called.ts"
import type { CallSituation, InputSituation } from "./as-called.ts"
import { classify, holdsUndeclared, parseLeanLine, recordClassPaths, undeclaredFields } from "./compare.ts"
import type { CompareSignature, DivergenceKind, LeanAnswer, NodeCapture, Verdict } from "./compare.ts"
import { argumentCheckedScript, captureEffect, classifyEffect, defaultScript, describeEffectNode, effectCall, effectCaseArbitrary, effectRequest, isEffectCase, isNever, makeEffectCase, requiredData } from "./effect-gate.ts"
import type { DrtEffect, EffectCase, EffectSample } from "./effect-gate.ts"
import { CaseBudget, CONFIRMED_ENDLESS, judgeCase, processTime, RETRY_FACTOR } from "./given-time.ts"
import type { ProcessTime } from "./given-time.ts"
import { declsOf } from "./handed.ts"
import { helperEnded, helperStarted } from "./helper-watch.ts"
import { openDifferentialProbe, patienceOf } from "./probe.ts"
import type { ProbeEnv } from "./probe.ts"
import { byKey, describeLean, describeNode, describeUndecided, FAULT_WARNING, finalizeReport, ORACLE_RECORD, ORACLE_START_FAILURE, pendingWarning, sortedRecord, tooManyLines, withZone } from "./report.ts"
import type { DivergenceRecord, DrtInputDomain, DrtModuleHash, DrtReport, FunctionReport, HarnessRecord, NotRun, SituationCount, SourcesRan } from "./report.ts"
import { hostZoneName, zonelessProblem, zoneProblem } from "./run-zone.ts"
import type { DrtZone } from "./run-zone.ts"
import { dischargeInputDomain, drawnFrom, SchemaDraw, SchemaFailure, SchemaValue, schemaArbitrary, schemaArgumentsArbitrary } from "./schema.ts"
import type { SchemaParam } from "./schema.ts"
import { DEFAULT_PATIENCE_MS, openTsRunner } from "./tsrunner.ts"
import type { Erased, MadeObject, TsCall, TsCallback, TsFault, TsOutcome, TsRunner, TsRunnerOptions } from "./tsrunner.ts"

export type { DrtEffect, DrtPort, DrtPortOp, EffectCase } from "./effect-gate.ts"

/* T-P4-05 — the DRT run: generate → Node (the real TypeScript) → Lean (the
 * `tsl-oracle`) → compare, per exported function, seeded and deterministic
 * (ADR-EL-014, EL-COMP-009 §7–§8).
 *
 * - Inputs come from the T-P4-03 deriver (`arbitraryFor`, with the module's
 *   literal pools) under a per-function seed derived from the run seed and
 *   the declaration id, so one function's cases never depend on which other
 *   functions ran, in which order, or on how many lanes ran them.
 * - Both sides receive the SAME serialized `tsl-value/0` input: Lean the
 *   request line, Node the value decoded from it.
 * - Node runs in a worker thread per module (the module is imported once;
 *   the effect summary says no corpus function mutates module state — a
 *   module whose function does runs every call in a fresh worker), with a
 *   per-call timeout. Lean runs in one long-lived oracle process per lane,
 *   pipelined: answers come back in request order, and a request with no
 *   answer within the timeout is `div?` — the process is restarted and the
 *   requests after it are re-sent (EL-COMP-009 §7.2).
 * - A divergence is confirmed by re-running it on a fresh worker and a
 *   fresh oracle process (a divergence that does not reproduce is `flaky`
 *   and fails the gate), then shrunk with fast-check's replay (`seed` +
 *   `path`) under a property that holds unless the SAME divergence kind
 *   recurs, so every shrink step is itself a re-run divergence; the minimal
 *   input is re-run once more before it is reported. */

/* ---------------- inputs ---------------- */

/** One dispatchable declaration (the `OracleEntry` of `@ts-lean/translate`
 * plus what the Node side needs). */
export interface DrtFunction {
  /** The TSIR declaration id, `v:<module path>#<name>` (the oracle key). */
  readonly key: string
  readonly module: string
  readonly name: string
  /** The key of the oracle entry that answers it, where that is not {@link key} (T-P6-610). */
  readonly oracleKey?: string
  /** A member of a class that needs an object (T-P6-610): the first `args` of {@link params} are the arguments of the constructor, which makes
   * the object in Node as in the oracle; `rest`: the last of them is a rest list. */
  readonly made?: MadeObject
  /** As in `TsCall`. */
  readonly onObject?: true
  /** The parameters that are functions (T-P6-610). Their type in {@link params} is that of the table that a request holds. */
  readonly callbacks?: readonly TsCallback[]
  /** What an entry of the report assumes of the functions that are handed in: that they write nothing they are given (`writes`), or read no
   * argument that their type does not show (`reads`). No case hands in one that does. */
  readonly assumes?: { readonly writes: boolean; readonly reads: boolean }
  /** An entry of the report assumes that no list that is handed in has an own key but its elements and `length` (`a:own-keys.<name>.<n>`, T-P6-839), so
   * no case hands in one that has. Absent: nothing is assumed. */
  readonly listKeysAssumed?: true
  /** The texts that the module writes: each may be a hidden own key of an object that takes any key. Absent: no parameter holds such an object, or an
   * entry assumes that it has none (`a:own-keys.<name>.<n>`, `a:prototype.<name>.<n>`). */
  readonly hiddenNames?: readonly string[]
  /** An entry of the report assumes of which kind a value is that is handed in (`a:realm.6.<name>.<n>`, T-P6-843), so no case hands in a function, a list or
   * a text for a record or a dictionary. The worker of an Effect program makes none either. */
  readonly kindsKept?: true
  /** The module export Node calls (the oracle entry's `exportName`): a monomorphized instance `f__<key>` is run through its
   * generic's export (`f`, or `default`; `tsir/0.11`, T-P4-17): the module exports no `f__<key>`, and type arguments are
   * erased, so the generic called with the instance's arguments is the instance. Absent: `name`. */
  readonly exportName?: string
  readonly kind: "function" | "constant"
  readonly exported: boolean
  readonly params: readonly TsirType[]
  /** The parameter names, in order, when the declaration is known by name (the differential probe names the
   * argument that has no tsl-value/0 form; absent: `#<index>`). Never part of a DRT report. */
  readonly paramNames?: readonly string[]
  /** The last parameter is a REST parameter (`tsir/0.6`, T-CHK-25): its sampled list is the call's trailing arguments, so
   * Node calls the export with the list SPREAD (`TsCall.rest`). Absent: no rest parameter. */
  readonly rest?: boolean
  readonly result: TsirType
  readonly throws: TsirType | "opaque" | null
  /** Why the oracle has no entry for it (it is not run; the report says why). */
  readonly refused: string | null
  /** The TypeScript file Node imports (absolute). */
  readonly modulePath: string
  /** Parameter indices the effect summary says the function mutates, in parameter order. The oracle answers the
   * post-state of exactly these parameters (a backward-mode declaration, T-OUT-03 / T-RUN-06: `okPost` /
   * `throwPost`), and the harness compares each with Node's, on the return and on the throw path (ADR-EL-012,
   * ADR-EL-014). Every OTHER argument must be unchanged by the call: a mutation of it is a `shape` violation. */
  readonly mutatesParams: readonly number[]
  /** The function writes module-level state: its module runs every call in
   * a fresh worker. */
  readonly mutatesCaptures: boolean
  readonly async: boolean
  /** Present for an Effect function (its result, a constant's type, is `Effect<A, E, R>`) whose oracle entry answers its
   * RUN (T-P5-14, EL-COMP-009 §7.6): the channels and the ports of `R`. The gate runs it through `TsRunner.runEffect`
   * under sampled port replies and compares the run channel by channel (`effect-gate.ts`, T-P5-11). */
  readonly effect?: DrtEffect
  /** The parameters declared with an Effect schema's decoded type (the manifest's `schemaDomains`, T-P5-12), each with
   * its schema when the harness could load it (`SchemaModules`; undefined: not exported, or not a schema). A
   * parameter with a loaded schema is drawn from the schema (`schemaArgumentsArbitrary`), and the report records one
   * {@link DrtInputDomain} per domain (`DrtReport.inputDomains`). Absent or empty: every parameter is drawn from its
   * TSIR type. */
  readonly schemaDomains?: readonly SchemaParam[]
  /** What the declared types of the parameters have where the TSIR has a wider type (T-P6-678), and the place of each parameter in it: the arguments of
   * the constructor of {@link made} are at places of the constructor. Absent: every value of the TSIR type is drawn. */
  readonly declared?: { readonly values: DeclaredValues; readonly places: readonly ValuePlace[] }
  /** The program reads local time (the oracle entry's `readsLocalTime`, realm.8, T-P6-54): its oracle instantiates the
   * zone from `TSL_ZONE` (UTC when unset) and Node reads the process's, so a run without a stated zone is admitted only
   * in UTC ({@link zonelessProblem}). Absent: the program reads no zone. */
  readonly readsLocalTime?: boolean
  /** The declaration's run can read the host clock (the oracle entry's `readsClock`, H-18, T-P6-60): its oracle runs with
   * one fixed clock, so a case whose run in Node reads the clock is excluded (`clock-read`) and the others are compared.
   * Absent: no clock is read. */
  readonly readsClock?: boolean
}

/** A {@link DrtFunction} the gate runs as an Effect. */
export type EffectFunction = DrtFunction & { readonly effect: DrtEffect }
export const isEffectFunction = (fn: DrtFunction): fn is EffectFunction => fn.effect !== undefined

/** Whether a declaration has inputs to sample: parameters, or (an Effect function) a port operation whose reply varies. */
export const hasInputs = (fn: DrtFunction): boolean => fn.params.length > 0 || (fn.effect?.ports.some((p) => p.ops.length > 0 || requiredData(p).length > 0) ?? false)

export interface OracleCommand {
  readonly command: string
  readonly args: readonly string[]
  readonly cwd: string
}

const hostEnv = (): Readonly<Record<string, string | undefined>> => (globalThis as unknown as { readonly process: { readonly env: Readonly<Record<string, string | undefined>> } }).process.env

export interface DrtOptions {
  readonly functions: readonly DrtFunction[]
  /** The TSIR modules the run read (the corpus scope the caller filtered to), with their `moduleHash`; recorded in
   * the report so a consumer can tell which TSIR was tested. Order does not matter: the report sorts them by path. */
  readonly modules: readonly DrtModuleHash[]
  /** The one encoder, decoder and inhabitation judge of the run, built from the program's type table. */
  readonly codec: ValueCodec
  readonly oracle: OracleCommand
  readonly seed: number
  /** Cases per function with parameters (a constant or a nullary function
   * is one case: it has one input). */
  readonly casesPerFunction: number
  /** Per-call timeout on each side (ms). */
  readonly timeoutMs: number
  /** Say of each function how many different answers its equal cases gave ({@link FunctionReport.answers}; absent: false). */
  readonly countAnswers?: true
  /** Give every case the full limits: none is cut short (T-P6-408; absent: false). */
  readonly fullLimits?: boolean
  /** How long the TypeScript runner waits beyond a budget for a worker the machine does not run (`TsRunnerOptions.patienceMs`; absent: its
   * default), and how long the oracle may stand still. */
  readonly patienceMs?: number
  /** Literal pools per module path (`literalPools`). */
  readonly literals?: ReadonlyMap<string, LiteralPools>
  /** Argument lists that a function is given besides the drawn ones, by its key (T-P6-632): calls that somebody made of it. One that does not
   * fit the parameters, or repeats another case, is left out. Not read of an Effect function, of a member of a class, or of a function that takes one. */
  readonly given?: ReadonlyMap<string, readonly (readonly unknown[])[]>
  /** The argument lists of `given` that are a copy and not exactly what somebody gave. The report counts those that were compared. */
  readonly givenInexact?: ReadonlySet<readonly unknown[]>
  /** By the key of the function: how many more calls somebody made of it that could not be given, by reason. The report counts them as left out. */
  readonly notGiven?: ReadonlyMap<string, Readonly<Record<string, number>>>
  /** Parallel lanes (an oracle process and module workers each). Results do
   * not depend on it. */
  readonly jobs?: number
  /** Run only this shard of the modules (a `--jobs` child process). */
  readonly shard?: { readonly index: number; readonly count: number }
  /** Upper bound on fast-check shrink steps per divergence. */
  readonly maxShrinks?: number
  readonly profile: string
  /** The zone the run is in (realm.8): checked against the process's environment ({@link zoneProblem}; a mismatch
   * throws before anything runs) and recorded in the report. Absent: the run states no zone. */
  readonly zone?: DrtZone
  /** The files that TypeScript does not take for ES modules, by their real paths, with their names (EL-COMP-005 §2.1, `filesNotEs` of the front end). The
   * report names those that Node ran as ES modules (T-P6-626). Absent: the caller knows of none. */
  readonly notEs?: ReadonlyMap<string, string>
  /** Why the caller has Node run the sources and not what TypeScript writes for them; the report repeats it. */
  readonly sourcesRan?: SourcesRan
  /** Progress lines (stderr in the CLI); never part of the report. */
  readonly log?: (line: string) => void
}

/** The per-function seed: FNV-1a of the declaration id mixed with the run
 * seed (a 31-bit integer, as fast-check expects). */
export function functionSeed(seed: number, key: string): number {
  let h = 0x811c9dc5 ^ (seed >>> 0)
  for (let i = 0; i < key.length; i += 1) {
    h ^= key.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b) >>> 0
  h ^= h >>> 13
  return h & 0x7fffffff
}

/** The generator of one function's inputs (the argument tuple): the
 * T-P4-03 deriver with the module's literal pools, the function's
 * parameter-directed pools and correlated values (`argumentsArbitrary`,
 * T-P4-07). A function with a loaded schema domain (T-P5-12) draws that
 * parameter from its schema and every other one from its TSIR type with the
 * module's literal pools (`schemaArgumentsArbitrary`): no directed pool and no
 * correlation, which would replace a schema-drawn value by one the schema
 * never produced. Such an argument is a `SchemaDraw` until {@link settled} asks the schema for its value. */
export function caseArbitrary(fn: DrtFunction, codec: ValueCodec, literals: LiteralPools | undefined): fc.Arbitrary<unknown[]> {
  const drawn = wideArbitrary(fn, codec, literals)
  const { declared } = fn
  if (declared === undefined) return drawn
  // No caller can pass a value that TypeScript does not take. Where nobody can say which ones it takes, the drawn one stays. A schema gives values of its own type.
  return drawn.map((args) => args.map((arg, i) => arg instanceof SchemaDraw ? arg : fitted(arg, fn.params[i]!, declared.places[i]!, declared.values, codec.types)))
}

/** The inputs by the TSIR types alone. */
function wideArbitrary(fn: DrtFunction, codec: ValueCodec, literals: LiteralPools | undefined): fc.Arbitrary<unknown[]> {
  const domains = fn.schemaDomains ?? []
  if (domains.some((d) => d.schema !== undefined)) return schemaArgumentsArbitrary(fn.params, codec, domains, literals === undefined ? {} : { literals })
  if (literals === undefined) return argumentsArbitrary(fn.params, codec)
  const paramPools = literals.params?.[fn.key]
  return argumentsArbitrary(fn.params, codec, paramPools === undefined ? { literals } : { literals, paramPools })
}

/** The generator of one declaration's raw samples: the argument tuple (`caseArbitrary`), and for an Effect function
 * also one reply per port operation (`effectCaseArbitrary`). */
export function sampleArbitrary(fn: DrtFunction, codec: ValueCodec, literals: LiteralPools | undefined): fc.Arbitrary<unknown> {
  const args = caseArbitrary(fn, codec, literals)
  return isEffectFunction(fn) ? effectCaseArbitrary(fn.effect, args, codec, literals) : args
}

/** Raw samples of {@link sampleArbitrary} with the values that the schemas of `fn` give. Throws a `SchemaFailure` when one gives none. */
async function settled(fn: DrtFunction, samples: readonly unknown[], codec: ValueCodec): Promise<readonly unknown[]> {
  if (!(fn.schemaDomains ?? []).some((d) => d.schema !== undefined)) return samples
  if (!isEffectFunction(fn)) return await drawnFrom(samples as readonly unknown[][], fn.params, codec)
  const args = await drawnFrom((samples as readonly EffectSample[]).map((sample) => sample.args), fn.params, codec)
  return samples.map((sample, i) => ({ ...(sample as EffectSample), args: args[i]! }))
}

/** A case from a raw sample of {@link sampleArbitrary}. A sample that the engine has no stack to encode is a `RangeError`, as one too deep to draw
 * is: the codec gives the engine's text as its reason, and that is no defect of the generator (T-P6-484). */
export function caseOf(fn: DrtFunction, raw: unknown, index: number, codec: ValueCodec): DrtCase {
  const c = isEffectFunction(fn) ? makeEffectCase(fn, raw as EffectSample, index, codec) : makeCase(fn, raw as unknown[], index, codec)
  if (c.illTypedReason?.endsWith(STACK_LIMIT) === true) throw new RangeError(STACK_LIMIT)
  return c
}

/** The case's input as a report records it: the arguments, and for an Effect case one more value, the sampled replies
 * as a services script whose operations answer them by default (EL-COMP-009 §7.6; the request the gate compared
 * scripts the same replies by Node's port calls instead). A long one is cut; the replay command draws it again. */
export function inputOf(fn: DrtFunction, c: DrtCase): unknown[] {
  const args = c.args.map((arg) => reportedJson(arg))
  return isEffectFunction(fn) && isEffectCase(c) ? [...args, reportedData(defaultScript(fn.effect, c.replies, c.data))] : args
}

/* ---------------- the Lean side: a pipelined oracle process ---------------- */

interface Pending {
  readonly line: string
  readonly done: (answer: LeanAnswer) => void
  /** Whose limits the request has; absent: the process's own. */
  readonly budget?: CaseBudget
  /** The first request of a new process, which is no case: it has the time of the start. */
  readonly ready?: true
}

/** The time of the head request: its limit, the time of the process when it began (`null`: the system does not
 * say), and what the process had when the limit first passed on the wall with time left: from there on it may stand still. */
interface Watch {
  readonly limit: number
  readonly base: ProcessTime | null
  late: { readonly at: number; readonly time: ProcessTime } | null
  /** The process had nothing behind this request when its time began: what it used since then is the request's. */
  readonly alone: boolean
}
/** The time (ms) that an oracle has for its start: far more than any needs, since it is given up only once. */
const START_MS = 60_000
/** How long (ms) the output of an ended oracle is read when something that it started keeps the pipe open. */
const PIPE_MS = 2000
/** The least wait (ms) before the time of the process is read again. */
const RECHECK_MS = 10

/** A long-lived `tsl-oracle` process answering pipelined requests in order.
 * A request at the head of the queue that has used its limit of processor time
 * (`timeoutMs`, or what its `CaseBudget` says) with no answer is `div?`. The time
 * is that of all threads of the process and of its descendants (the command may be
 * a script that starts the oracle), so a busy machine takes nothing from it
 * (T-P6-408); a system that does not tell it (no `/proc`) leaves the clock on the
 * wall. A process that stands still for `patienceMs` is `stuck`, a fault of the
 * machine. A process that exits with requests pending answers the
 * head `crash`. Either way the process is replaced and the requests behind
 * the head are re-sent (answers carry no request id, so a late answer must
 * never be paired with a later request).
 *
 * The start of the process is not the time of a request (T-P6-527): each new one is asked something that no oracle knows first, with
 * the time `startMs`, whatever the limit of the requests. One that does not answer that has not started: every request is then
 * answered `unstarted`, a fault of the harness, and no other process is started.
 *
 * A request with a short limit has no second try, so its verdict must not depend on when this process looks. It is sent
 * alone, and the next one after its answer. What the process used from
 * then on is what the request took, and it is read again when the answer arrives: one that took the limit or more is `div?`,
 * like one that was stopped there. The same is done for every request that is alone. */
export class OracleProcess {
  private child: DrtChild | null = null
  private generation = 0
  private readonly queue: Pending[] = []
  /** How many requests of the queue the process has. */
  private sent = 0
  /** The process has answered; or an earlier one ended at the first request, so the next ones are asked their requests at once. */
  private warm = false
  private warmable = true
  /** The process has ended, and what it wrote is being read. */
  private leaving = false
  /** What every request is answered since a process did not start. */
  private unstarted: LeanAnswer | null = null
  private buffer = ""
  private stderrTail = ""
  private timer: ReturnType<typeof setTimeout> | null = null
  /** Restarts after a timeout or a crash (reported with the run). */
  restarts = 0
  /** Answer lines that arrived with no request pending (§7.1 violation). */
  unsolicited = 0
  /** Cases asked with {@link askCase}: each has a closing request of its own. */
  private asked = 0

  private readonly spec: OracleCommand
  private readonly timeoutMs: number
  private readonly patienceMs: number
  private readonly startMs: number
  /** Reads the time of the process. */
  private readonly clock: (pid: number | undefined) => ProcessTime | null
  /** The request whose time is measured; a new one for each head. */
  private watch: Watch | null = null

  constructor(spec: OracleCommand, timeoutMs: number, patienceMs: number = DEFAULT_PATIENCE_MS, clock: (pid: number | undefined) => ProcessTime | null = processTime, startMs = START_MS) {
    this.spec = spec
    this.clock = clock
    this.timeoutMs = timeoutMs
    this.patienceMs = patienceMs
    this.startMs = startMs
  }

  private start(): void {
    const gen = ++this.generation
    this.sent = 0
    this.warm = false
    this.leaving = false
    const child = (spawn as unknown as DrtSpawn)(this.spec.command, this.spec.args, { cwd: this.spec.cwd, detached: true, stdio: ["pipe", "pipe", "pipe"] })
    // It leads a process group: what an oracle behind a proxy leaves goes with it, and it ends with this process.
    helperStarted(child.pid)
    this.child = child
    this.buffer = ""
    this.stderrTail = ""
    child.stdout.setEncoding("utf8")
    child.stdout.on("data", (chunk: string) => {
      if (gen !== this.generation) return
      this.buffer += chunk
      let nl = this.buffer.indexOf("\n")
      if (nl < 0) return
      while (nl >= 0 && gen === this.generation) {
        const line = this.buffer.slice(0, nl)
        this.buffer = this.buffer.slice(nl + 1)
        this.answer(parseLeanLine(line))
        nl = this.buffer.indexOf("\n")
      }
      if (gen === this.generation) this.advance()
    })
    child.stderr.setEncoding("utf8")
    child.stderr.on("data", (chunk: string) => {
      if (gen === this.generation) this.stderrTail = (this.stderrTail + chunk).slice(-400)
    })
    child.on("exit", (code: number | null, signal: string | null) => {
      helperEnded(child.pid)
      // One that was stopped here was judged then.
      if (judgeCase({ before: null, now: null, limit: 0, seen: "end", stopped: gen !== this.generation }) === "timeout") return
      if (this.queue.length === 0) {
        this.child = null
        return
      }
      // Its last answers can still be in the pipe: they are read first, and it gets no more requests.
      this.leaving = true
      clearTimeout(this.timer ?? undefined)
      const judged = (): void => {
        clearTimeout(late)
        if (gen === this.generation && this.leaving) this.left(`oracle exited (code ${code}, signal ${signal})${this.stderrTail === "" ? "" : `: ${this.stderrTail.trim()}`}`)
      }
      const late = setTimeout(judged, PIPE_MS)
      child.on("close", judged)
    })
    child.stdin.on("error", () => {
      // EPIPE after a crash: the exit handler classifies the head request.
    })
    child.on("error", (failure: Error) => {
      // The executable cannot be started (missing, not executable): the head request is a crash,
      // never an uncaught `error` event (the probe never rejects, and neither does the process).
      if (gen !== this.generation) return
      this.child = null
      if (this.queue.length > 0) this.fault({ k: "crash", detail: `${ORACLE_START_FAILURE}${failure.message}` })
    })
  }

  /** The process has ended and its answers are read. The head request has none: it is to blame, unless it was never sent. */
  private left(detail: string): void {
    this.leaving = false
    this.child = null
    if (this.queue.length === 0) return
    if (this.sent > 0) {
      this.fault({ k: "crash", detail })
      return
    }
    this.start()
    this.advance()
  }

  /** The queue has another head: its time begins, and the process gets what it may have. */
  private advance(): void {
    this.clearTimer()
    let head = this.queue[0]
    if (head === undefined || this.leaving) return
    if (this.sent === 0 && !this.warm && this.warmable && head.ready !== true) {
      head = { line: syncProbe("start", 0).request, done: (a) => { if (a.k === "crash") this.warmable = false }, ready: true }
      this.queue.unshift(head)
    }
    // The account is read before the request goes out.
    const base = this.clock(this.child?.pid)
    this.send()
    this.armTimer(head, base, this.sent === 1)
  }

  /** Sends the requests of the queue that the process may have now: a request with a short limit is alone with it. */
  private send(): void {
    if (this.leaving) return
    const from = this.sent
    const short = (p: Pending | undefined): boolean => p?.budget?.short() === true
    while (this.sent < this.queue.length && (this.sent === 0 || !(short(this.queue[0]) || short(this.queue[this.sent])))) this.sent += 1
    if (this.sent > from) this.child!.stdin.write(this.queue.slice(from, this.sent).map((p) => `${p.line}\n`).join(""))
  }

  private armTimer(head: Pending, base: ProcessTime | null, alone: boolean): void {
    const watch: Watch = { limit: head.ready === true ? this.startMs : (head.budget?.next() ?? this.timeoutMs), base, late: null, alone }
    this.watch = watch
    this.timer = setTimeout(() => this.judge(watch), watch.limit)
  }

  private clearTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer)
    this.timer = null
    this.watch = null
  }

  /** The head request has had its limit on the wall. An answer that has arrived meanwhile is read first: this process may
   * itself have been kept waiting. */
  private judge(watch: Watch): void {
    this.timer = setTimeout(() => {
      if (watch !== this.watch) return
      const read = watch.base === null ? null : this.clock(this.child?.pid)
      if (watch.base === null || judgeCase({ before: watch.base.used, now: read?.used ?? null, limit: watch.limit, seen: "nothing", stopped: false }) === "timeout") {
        this.over(watch)
        return
      }
      const now = read ?? watch.base
      const left = watch.limit - (now.used - watch.base.used)
      watch.late ??= { at: performance.now(), time: now }
      const since = performance.now() - watch.late.at
      const idle = since - (now.used - watch.late.time.used) - (now.queued - watch.late.time.queued)
      if (idle >= this.patienceMs) this.fault({ k: "stuck", idleMs: this.patienceMs })
      else this.timer = setTimeout(() => this.judge(watch), Math.max(RECHECK_MS, Math.min(left, this.patienceMs - idle)))
    }, 0)
  }

  /** The head request has used its limit. */
  private over(watch: Watch): void {
    this.queue[0]?.budget?.missed()
    this.fault({ k: "timeout", ms: watch.limit })
  }

  private answer(a: LeanAnswer): void {
    const watch = this.watch
    // The answer is here, but it may have taken more than the limit while this process was kept from looking.
    if (watch?.alone === true && this.sent === 1 && watch.base !== null && judgeCase({ before: watch.base.used, now: this.clock(this.child?.pid)?.used ?? null, limit: watch.limit, seen: "answer", stopped: false }) === "timeout") {
      this.over(watch)
      return
    }
    this.clearTimer()
    this.warm = true
    // A request that the process does not have yet is not answered by this line.
    const head = this.sent === 0 ? undefined : this.queue.shift()
    if (head !== undefined) this.sent -= 1
    if (head === undefined) {
      // More answer lines than requests: the one-line-per-request protocol
      // is broken, so every pairing is suspect (reported as harness).
      this.unsolicited += 1
      return
    }
    head.done(a)
  }

  /** The head request gets `a`; the process is replaced and the rest re-sent. */
  private fault(a: LeanAnswer): void {
    const head = this.queue.shift()
    this.kill()
    if (head?.ready === true && (a.k === "timeout" || a.k === "stuck")) {
      const seen = a.k === "timeout" ? `used ${a.ms} ms of processor time` : `stood still for ${a.idleMs} ms`
      this.unstarted = { k: "unstarted", detail: `the oracle did not start in time: it ${seen} and had not answered its first request, which is no case, so nothing is known about any case` }
      for (const { done } of this.queue.splice(0)) done(this.unstarted)
      return
    }
    if (head?.ready !== true) this.restarts += 1
    head?.done(a)
    if (this.queue.length > 0) this.start()
    this.advance()
  }

  private kill(): void {
    this.generation += 1
    this.clearTimer()
    const child = this.child
    this.child = null
    if (child !== null) {
      child.stdin.end()
      child.kill("SIGKILL")
    }
  }

  /** Send every request (one JSON line each) and resolve with the answers in
   * request order. The first `budgeted` of them have the limits of `budget`. */
  ask(lines: readonly string[], budget?: CaseBudget, budgeted: number = lines.length): Promise<LeanAnswer[]> {
    if (lines.length === 0) return Promise.resolve([])
    if (this.unstarted !== null) return Promise.resolve(lines.map(() => this.unstarted!))
    if (this.child === null) this.start()
    const wasIdle = this.queue.length === 0
    const answers = lines.map((line, i) => new Promise<LeanAnswer>((done) => this.queue.push({ line, done, ...(budget !== undefined && i < budgeted ? { budget } : {}) })))
    if (wasIdle) this.advance()
    else this.send()
    return Promise.all(answers)
  }

  /** Asks one case. `unproved` is null when the pairing of the answer is proven: the request behind it, which names itself, got its own
   * answer, as for a chunk, and no line came that answers nothing. Such a line and the answer look the same from here when they arrive
   * together: which of the two the case got is not known. */
  async askCase(line: string): Promise<{ readonly answer: LeanAnswer; readonly unproved: Verdict | null }> {
    const before = this.unsolicited
    const answer = (await this.ask([line]))[0]!
    // None of these is a line of the oracle, and its process is gone.
    if (ended(answer)) return { answer, unproved: null }
    const probe = syncProbe("a case", this.asked++)
    const unproved = outOfStep(probe, (await this.ask([probe.request]))[0]!)
    return { answer, unproved: unproved ?? (this.unsolicited > before ? { bucket: "harness", detail: tooManyLines(this.unsolicited - before) } : null) }
  }

  close(): void {
    this.kill()
  }
}

/* ---------------- the Node side: the one TS runner (tsrunner.ts) ---------------- */

/* ---------------- one case ---------------- */

/** A generated case: the encoded input both sides receive. */
export interface DrtCase {
  readonly index: number
  readonly args: readonly TslValue[]
  /** The oracle request line. */
  readonly request: string
  /** The sample itself was ill-typed (a generator defect: harness). */
  readonly illTyped: boolean
  /** Why: the first argument whose typed encoding failed or whose encoding the codec's `inhabits` rejects. */
  readonly illTypedReason: string | null
  /** The codec's `outside` answer for the arguments (`"outside: nonIntegral"`: two fractional keys in one
   * map/set), which the Lean oracle declines with `fail input:nonIntegral`; `null` for every other case. */
  readonly outside: string | null
}

/** What the oracle answers to an input the model cannot tell apart (`Oracle.lean`, `.outside` -> `input:<reason>`). */
const ORACLE_OUTSIDE_INPUT = "input:nonIntegral"

/** Classify one case: a sample that does not inhabit its declared types is
 * a generator defect (harness), never compared silently. The oracle and the
 * codec must agree on which inputs are outside the model (`ValueCodec.outside`
 * against `fail input:nonIntegral`): a disagreement is a harness defect. */
export function classifyCase(c: DrtCase, node: NodeCapture, lean: LeanAnswer, sig: CompareSignature, codec: ValueCodec): Verdict {
  if (c.illTyped) return { bucket: "harness", detail: `the generated sample does not inhabit its declared parameter types (generator defect${c.illTypedReason === null ? "" : `: ${c.illTypedReason}`})` }
  const declined = lean.k === "fail" && lean.reason === ORACLE_OUTSIDE_INPUT
  const answered = lean.k === "ok" || lean.k === "throw" || lean.k === "none" || lean.k === "fail"
  if (c.outside !== null && answered && !declined) return { bucket: "harness", detail: `the codec says the input is ${c.outside}, but the oracle answered ${lean.k}${lean.k === "fail" ? ` ${lean.reason}` : ""}` }
  if (c.outside === null && declined) return { bucket: "harness", detail: "the oracle declined the input as outside the model (input:nonIntegral), but the codec says it is inside" }
  return classify(node, lean, sig, codec.types)
}

export function makeCase(fn: DrtFunction, raw: readonly unknown[], index: number, codec: ValueCodec): DrtCase {
  let illTypedReason: string | null = null
  let outside: string | null = null
  let args: TslValue[] = []
  for (let i = 0; i < fn.params.length && illTypedReason === null; i += 1) {
    const given = raw[i]
    if (given instanceof SchemaDraw) throw new Error(`the schema ${given.domain.schemaId} was not asked for its value`)
    const encoded = given instanceof SchemaValue ? given.encoded : codec.encodeAt(given, fn.params[i]!)
    if (!encoded.ok) {
      illTypedReason = `argument ${i} does not encode at its type: ${encoded.path}: ${encoded.reason}`
      break
    }
    const mismatch = codec.inhabits(encoded.value, fn.params[i]!)
    if (mismatch !== null) {
      illTypedReason = `argument ${i} is not accepted by the oracle's decoders: ${mismatch}`
      break
    }
    outside ??= codec.outside(encoded.value, fn.params[i]!)
    args.push(encoded.value)
  }
  if (illTypedReason !== null) args = fn.params.map(() => ({ k: "undef" }))
  return { index, args, request: jsonText({ fn: fn.oracleKey ?? fn.key, args: args.map(toJson) }), illTyped: illTypedReason !== null, illTypedReason, outside: illTypedReason === null ? outside : null }
}

const isVoid = (ty: TsirType, codec: ValueCodec): boolean => {
  const form = codec.form(ty)
  return "form" in form && form.form.k === "void"
}

/** The Node call of a case: the arguments decoded from the same tsl-value
 * the oracle's request line serializes. The typed values are decoded
 * directly; the request line and the typed values agree without a type,
 * because the canonical encoding gives the string "NaN" and the number NaN
 * distinct spellings (EL-COMP-009 §3). */
export function nodeCall(fn: DrtFunction, c: DrtCase, codec: ValueCodec): TsCall {
  const { args, situations, hidden, disguised } = calledWith(fn, c, codec)
  return {
    exportName: fn.exportName ?? fn.name,
    kind: fn.kind,
    async: fn.async,
    ...(fn.rest === true ? { rest: true } : {}),
    ...(fn.made === undefined ? {} : { made: fn.made }),
    ...(fn.onObject === undefined ? {} : { onObject: fn.onObject }),
    ...(isVoid(fn.result, codec) ? { drops: true } : {}),
    ...(fn.callbacks === undefined ? {} : { callbacks: fn.callbacks }),
    ...(situations.includes("callback-writes") ? { callbacksAlso: "write" } : situations.includes("callback-reads-more") ? { callbacksAlso: "read-more" } : {}),
    args,
    ...(hidden === undefined ? {} : { hidden }),
    ...(disguised === undefined ? {} : { disguised }),
  }
}

/** Arguments read back from their JSON form (a reported input, a replay). */
export function argsFromJson(json: readonly unknown[]): TslValue[] {
  return json.map((j) => fromJson(j))
}

/** A kind-exact serialization (the internal form: the string "NaN" and the
 * number NaN differ, unlike their JSON spellings). */
const canonical = (v: TslValue): string => jsonText(v)

/** The wording of one fact the structured clone erased (the violation text of the report). */
export const erasedText = (e: Erased): string => {
  switch (e.what) {
    case "instance": return `${e.path}: an instance of ${e.detail ?? "an anonymous class"} (the model has plain values only)`
    case "accessor": return `${e.path}: an accessor property`
    case "symbol-keys": return `${e.path}: symbol-keyed properties`
    case "hole": return `${e.path}: an array hole`
    case "written": return `${e.path}: the member wrote the object that it was called on, at ${e.detail}; the model has no such write`
    case "misfit": return `${e.path}: the function that was handed in got an argument that is not of its type (${e.detail})`
  }
}

/** Where a bigint sits inside a value the runner returned (the runner lets bigint through the clone and does not
 * judge it, D-06; the model has no tsl-value form for it, so the report names each position). The walk is over the
 * structured CLONE the parent received: it holds plain objects, arrays, Maps and Sets only (no class prototypes,
 * accessors or symbol keys survive the clone), and it ends on any of them: one that holds itself, or one part at many places (T-P6-831). So a bigint field of a class instance is named too. It is NOT the old
 * worker's text exactly (deviation 5b): the bigint lines come after the erased facts, and the nine-line cap is per list. */
function bigintPaths(v: unknown, path: string, out: string[], depth = 0, met = new Map<object, number>()): void {
  if (depth > 64 || out.length > 8) return
  if (typeof v === "bigint") {
    out.push(`${path}: a bigint value`)
    return
  }
  if (v === null || typeof v !== "object") return
  // Walked from here or from a higher level, and nothing was found in it: not once more.
  if ((met.get(v) ?? Number.POSITIVE_INFINITY) <= depth) return
  met.set(v, depth)
  const before = out.length
  bigintsIn(v, path, out, depth + 1, met)
  if (out.length > before) met.delete(v)
}

function bigintsIn(v: object, path: string, out: string[], depth: number, met: Map<object, number>): void {
  if (v instanceof Map) {
    let i = 0
    for (const [k, x] of v as Map<unknown, unknown>) {
      bigintPaths(k, `${path}<key #${i}>`, out, depth, met)
      bigintPaths(x, `${path}<value #${i}>`, out, depth, met)
      i += 1
    }
    return
  }
  if (v instanceof Set) {
    let i = 0
    for (const x of v as Set<unknown>) {
      bigintPaths(x, `${path}{#${i}}`, out, depth, met)
      i += 1
    }
    return
  }
  if (Array.isArray(v)) {
    for (let i = 0; i < v.length; i += 1) bigintPaths(v[i], `${path}[${i}]`, out, depth, met)
    return
  }
  for (const key of Object.keys(v)) {
    bigintPaths((v as Record<string, unknown>)[key], `${path}.${key}`, out, depth, met)
  }
}

/** Whether an erased fact is a `Date` where the declared type is one (T-P6-632), or an instance of a class the front end admitted as a record, at a path the declared type reads
 * as that class's record (T-P6-49, `recordClassPaths`): the model's value there is the record, so the instance is compared
 * by its own data properties (the structured clone keeps them; a getter or method is on the prototype, which the record
 * never holds) and is no `instance` divergence. Its root is the result (`$`), the thrown value (`$<thrown>`, at a declared
 * thrown type) or an argument after the call (`$arg<i>`, at its parameter type). */
function recordClassInstance(e: Erased, fn: DrtFunction, r: { readonly value: unknown; readonly args: readonly unknown[] }, thrown: boolean, codec: ValueCodec): boolean {
  if (e.what !== "instance" || e.detail === undefined) return false
  const root = /^\$(<thrown>|arg\d+)?/.exec(e.path)![0]
  let value: unknown
  let type: TsirType | null
  if (root === "$") [value, type] = thrown ? [undefined, null] : [r.value, fn.result]
  else if (root === "$<thrown>") [value, type] = thrown && fn.throws !== null && fn.throws !== "opaque" ? [r.value, fn.throws] : [undefined, null]
  else {
    const i = Number(root.slice(4))
    ;[value, type] = [r.args[i], fn.params[i] ?? null]
  }
  return recordClassPaths(value, type, codec.types, root).get(e.path) === e.detail
}

/** Whether the fact at `path` is at or inside one of the `void` places `dropped` (paths of the codec, which writes the
 * value of a `Map` entry as `[i].value`; the walks of a value write `<value #i>`). */
function insideDropped(path: string, dropped: readonly string[]): boolean {
  const at = path.replace(/<value #(\d+)>/g, "[$1].value")
  return dropped.some((d) => at.startsWith(d) && /^(?:$|[.[<{])/.test(at.slice(d.length)))
}

/** Encode what the worker saw into a `NodeCapture` (type-guided), with the
 * Node-side observations the model has no counterpart for as violations. `encodeValue` encodes the result or thrown
 * value at its declared type (default `codec.encodeAt`); the Effect gate passes the encoder of an Effect channel, which
 * reads an Effect `Option`/`Result` as the tagged record the runner captured (T-P5-18, EL-COMP-009 §7.6). The
 * arguments and the post-state are always `codec.encodeAt`'s. */
export function captureNode(fn: DrtFunction, c: DrtCase, outcome: TsOutcome, codec: ValueCodec, encodeValue: (x: unknown, ty: TsirType, dropped: string[]) => EncodeResult = (x, ty, dropped) => codec.encodeAt(x, ty, dropped)): NodeCapture {
  // The oracle's clock is not Node's (T-P6-60): nothing such a run gives (a value, a throw, a post-state) is comparable.
  // Read only for a declaration whose translation reads the clock: a read the model does not have is never excused.
  if (fn.readsClock === true && "clockRead" in outcome && outcome.clockRead === true) return { k: "clock" }
  /** What does not encode has left its declared type, unless the stack was too short to look: that says nothing about the program (T-P6-598).
   * Only for the reasons of the codec: a message of the worker may be a text of the program. */
  const unencodable = (what: "result" | "thrown" | "post", message: string): NodeCapture => (message.endsWith(STACK_LIMIT) ? { k: "stack" } : message.endsWith(TOO_MANY_PARTS) ? { k: "size" } : { k: "unencodable", what, message })
  switch (outcome.k) {
    case "timeout": return { k: "timeout", ms: outcome.ms }
    case "stack": return { k: "stack" }
    case "runner":
      return outcome.cause === "uncloneable"
        ? { k: "unencodable", what: "result", message: `the outcome cannot be copied out of the worker: ${outcome.message}` }
        : { k: "harness", message: outcome.message }
  }
  // A thrown `Error` has no tsl-value/0 encoding of its own (the comparator reads its constructor, name and message), but
  // its arguments are captured as on any throw: the post-state of the declared-mutated parameters and the violations
  // (an undeclared mutation, an erased argument), so an Error throw that agrees with the model is still held to both (T-P6-43).
  const error = outcome.k === "threw" && outcome.thrown.k === "error" ? outcome.thrown.error : null
  const r = { value: outcome.k === "returned" ? outcome.value : outcome.thrown.k === "value" ? outcome.thrown.value : undefined, args: outcome.argsAfter }
  const thrown = outcome.k === "threw"
  /** The places, the result and the arguments, whose value has no encoding at its type: no walk over one of them is known to end. */
  const unwritten = new Set<string>()
  const ty = thrown ? (fn.throws === "opaque" || fn.throws === null ? null : fn.throws) : fn.result
  const violations: string[] = []
  // The `void` places that hold a value (T-P6-262): the model holds none there, so nothing is compared at or inside them.
  const dropped: string[] = outcome.k === "returned" && outcome.dropped === true ? ["$"] : []
  // Typed where the declaration guides; structural exactly where it does not (an opaque or non-throwing
  // `throws`, `ty === null`): forcing a type there would reject a correct translation.
  // An Error has no value to encode (the placeholder is never read on that path): the comparator reads the error itself.
  let value: TslValue = { k: "undef" }
  const root = thrown ? "$<thrown>" : "$"
  let tooLarge = false
  if (error === null) {
    if (ty === null) {
      try {
        value = codec.encodeUntyped(r.value)
      } catch (failure) {
        if (!(failure instanceof TslValueError) || failure.reason !== TOO_MANY_PARTS) return unencodable(thrown ? "thrown" : "result", failure instanceof Error ? failure.message : String(failure))
        tooLarge = true
        unwritten.add(root)
      }
    } else {
      const paths: string[] = []
      const encoded = encodeValue(r.value, ty, paths)
      if (encoded.ok) {
        value = encoded.value
        pushAll(dropped, paths.map((p) => p.replace(/^\$/, () => root)))
      } else if (encoded.reason === TOO_MANY_PARTS) {
        tooLarge = true
        unwritten.add(root)
      } else return unencodable(thrown ? "thrown" : "result", `${encoded.path}: ${encoded.reason}`)
    }
  }
  const encodedArgs = fn.params.map((p, i) => codec.encodeAt(r.args?.[i], p, fn.mutatesParams.includes(i) ? [] : undefined))
  encodedArgs.forEach((e, i) => { if (!e.ok) unwritten.add(`$arg${i}`) })
  const instances = outcome.erased.filter((e) => !unwritten.has(/^\$(?:<thrown>|arg\d+)?/.exec(e.path)?.[0] ?? "") && recordClassInstance(e, fn, r, thrown, codec))
  if (error === null && !tooLarge) {
    // T-P6-69: in the result and the thrown value only an admitted class's instance is held to its record's keys; a plain
    // object at a declared plain record type may hold more (`undeclaredFields`, EL-COMP-009 §8.3). An argument after the
    // call still is, below: a key there that its type does not declare was written by the call, and no post-state holds it.
    pushAll(violations, undeclaredFields(r.value, ty, codec.types, root, new Set(instances.map((e) => e.path))))
  }
  // Post-state (ADR-EL-012, ADR-EL-014). A parameter the effect summary declares mutated is encoded at its type,
  // on the return AND on the throw path (JavaScript preserves a partial mutation): the oracle answers it and the
  // comparator compares it. Every other argument must be unchanged: a mutation the summary did not declare is a
  // `shape` violation, because the model has no post-state for it.
  const declared = new Set(fn.mutatesParams)
  const post: TslValue[] = []
  fn.params.forEach((p, i) => {
    const encoded = encodedArgs[i]!
    const extra = encoded.ok ? undeclaredFields(r.args?.[i], p, codec.types, `$arg${i}`) : []
    if (declared.has(i)) {
      if (!encoded.ok && encoded.reason === TOO_MANY_PARTS) tooLarge = true
      pushAll(violations, extra)
      return
    }
    let changed: string | null = null
    if (!encoded.ok) changed = `it no longer encodes (${encoded.path}: ${encoded.reason})`
    else if (canonical(encoded.value) !== canonical(c.args[i]!)) changed = "its encoding changed"
    if (changed !== null) violations.push(`$arg${i}: argument mutated by the call (${changed}); the model has no post-state for it`)
    pushAll(violations, extra)
  })
  // An argument that is not declared as written had an encoding when it was given: one that has none now was changed, also where it has become too large.
  if (tooLarge) return violations.length === 0 ? { k: "size" } : { k: "size", violations }
  for (const i of [...declared].sort((a, b) => a - b)) {
    const type = fn.params[i]
    if (type === undefined) continue
    const paths: string[] = []
    const encoded = codec.encodeAt(r.args?.[i], type, paths)
    if (!encoded.ok) return unencodable("post", `$arg${i}${encoded.path.replace(/^\$/, "")}: ${encoded.reason}`)
    post.push(encoded.value)
    pushAll(dropped, paths.map((p) => p.replace(/^\$/, () => `$arg${i}`)))
  }
  const bigints: string[] = []
  if (r.value !== undefined) bigintPaths(r.value, root, bigints)
  r.args.forEach((a, i) => { bigintPaths(a, `$arg${i}`, bigints) })
  const facts = [
    ...outcome.erased.filter((e) => !instances.includes(e) && !insideDropped(e.path, dropped)).map(erasedText),
    ...bigints.filter((text) => !insideDropped(text.slice(0, text.lastIndexOf(": ")), dropped)),
  ]
  const seen = { post, violations: [...facts, ...violations], ...(dropped.length === 0 ? {} : { dropped }), ...(outcome.got === undefined ? {} : { got: outcome.got }) }
  if (error !== null) return { k: "error", error, ...seen }
  return { k: thrown ? "throw" : "ok", value, ...seen }
}

/** What the comparison needs of `fn`: its result and thrown types, and the declared-mutated parameters with their types
 * (ascending index: the order the oracle answers the post-state in, `Backward.lean` / `oracle.ts`). */
export const signatureOf = (fn: DrtFunction): CompareSignature => ({
  result: fn.result,
  throws: fn.throws,
  mutated: [...new Set(fn.mutatesParams)].sort((a, b) => a - b).flatMap((index) => (fn.params[index] === undefined ? [] : [{ index, type: fn.params[index]! }])),
})

/* ---------------- the run ---------------- */

export interface FunctionRun {
  readonly report: FunctionReport
  /** The evidence of each of the function's schema input domains, from its cases (T-P5-12). */
  readonly inputDomains: readonly DrtInputDomain[]
  readonly divergent: Map<DivergenceKind, { first: DrtCase; firstVerdict: Verdict; count: number }>
  /** The harness failures of its cases, then the settles the runner gave up (T-P6-281), added when its module's runner closed. */
  readonly harness: HarnessRecord[]
  /** The runner faults placed on this function's cases, read when its module's runner closed (D-06 A1). */
  faults: PlacedFault[]
}

/** The calls issued to one module's runner, in the order the runner numbered them (ids are assigned at `run`,
 * synchronously, so a span's `base` is exactly its first call's id). A runner fault names the id of the last
 * call whose reply preceded it (`afterCall`); the ledger turns that into the case whose window it surfaced in. */
export interface CallLedger {
  issued: number
  readonly spans: { readonly base: number; readonly fn: DrtFunction; readonly cases: readonly DrtCase[] }[]
}

interface Lane {
  readonly oracle: OracleProcess
  readonly workers: Map<string, TsRunner>
  readonly ledgers: Map<string, CallLedger>
}

/** What the worker of a module needs for the functions that its declarations take (T-P6-610). */
export function handedIn(functions: readonly DrtFunction[], codec: ValueCodec): Pick<TsRunnerOptions, "handed"> {
  const types = functions.flatMap((f) => f.callbacks ?? []).flatMap((c) => c.takes ?? [])
  return types.length === 0 ? {} : { handed: declsOf(types.filter((t) => t !== null), codec) }
}

const laneWorker = (lane: Lane, fn: DrtFunction, opts: DrtOptions, isolateModules: ReadonlySet<string>): TsRunner => {
  let w = lane.workers.get(fn.module)
  if (w === undefined) {
    const observeClock = opts.functions.some((f) => f.module === fn.module && f.readsClock === true)
    w = openTsRunner(fn.modulePath, { timeoutMs: opts.timeoutMs, isolation: isolateModules.has(fn.module) ? "per-call" : "per-module", observeClock, ...handedIn(opts.functions.filter((f) => f.module === fn.module), opts.codec), ...(opts.notEs === undefined ? {} : { watched: [...opts.notEs.keys()] }), ...patienceOf(opts) })
    lane.workers.set(fn.module, w)
  }
  return w
}

/** Record a chunk's calls in the module's ledger (which call id each case got). */
function record(lane: Lane, fn: DrtFunction, chunk: readonly DrtCase[]): void {
  const ledger = lane.ledgers.get(fn.module) ?? { issued: 0, spans: [] }
  lane.ledgers.set(fn.module, ledger)
  ledger.spans.push({ base: ledger.issued, fn, cases: chunk })
  ledger.issued += chunk.length
}

/** Run a chunk of cases on the module's runner and record which call id each one got. */
function runChunk(lane: Lane, worker: TsRunner, fn: DrtFunction, chunk: readonly DrtCase[], codec: ValueCodec, budget: CaseBudget): Promise<TsOutcome[]> {
  record(lane, fn, chunk)
  return callEach(chunk, budget, (c, timeoutMs) => worker.run([{ ...nodeCall(fn, c, codec), timeoutMs }]))
}

/** The outcomes of `cases` on a runner, in order: one request for each, so that the limit of a call knows how the one before it ended. */
const callEach = <C, O extends { readonly k: string }>(cases: readonly C[], budget: CaseBudget, call: (c: C, limit: () => number) => Promise<readonly O[]>): Promise<O[]> =>
  Promise.all(cases.map(async (c) => {
    const [outcome] = await call(c, budget.next)
    if (outcome!.k === "timeout") budget.missed()
    return outcome!
  }))

/** The limits of a declaration's cases on the two sides. */
interface CaseBudgets {
  readonly node: CaseBudget
  readonly lean: CaseBudget
}

/** The verdicts of a chunk of a plain declaration: Node and the oracle run in parallel on the same encoded inputs. */
async function plainChunk(fn: DrtFunction, chunk: readonly DrtCase[], start: number, lane: Lane, worker: TsRunner, opts: DrtOptions, budgets: CaseBudgets, texts: Map<number, string>): Promise<Verdict[]> {
  const sig = signatureOf(fn)
  const probe = syncProbe(fn.key, start)
  const [answers, nodes] = await Promise.all([
    lane.oracle.ask([...chunk.map((c) => c.request), probe.request], budgets.lean, chunk.length),
    runChunk(lane, worker, fn, chunk, opts.codec, budgets.node),
  ])
  // Answers carry no request id: the self-identifying probe after the
  // chunk proves every answer before it was paired with its own request.
  const unproved = outOfStep(probe, answers[chunk.length]!)
  return chunk.map((c, i) => {
    const node = captureNode(fn, c, nodes[i]!, opts.codec)
    if (opts.countAnswers === true && node.k === "ok") texts.set(c.index, jsonText([node.value, ...node.post].map(toJson)))
    return unproved ?? classifyCase(c, node, answers[i]!, sig, opts.codec)
  })
}

/** The verdict of every case of a chunk, or of one case, whose closing request got `last`: null when that proves the pairing. */
export function outOfStep(probe: { matches(a: LeanAnswer): boolean }, last: LeanAnswer): Verdict | null {
  if (probe.matches(last)) return null
  if (last.k === "unstarted") return { bucket: "harness", detail: last.detail }
  const got = ended(last) ? `no answer ${describeLean(last)}` : "another answer"
  return { bucket: "harness", detail: `the oracle's answers are out of step with its requests (the synchronization probe behind them got ${got}, EL-COMP-009 §7.1)` }
}

/** Not an answer that the oracle gave: it had none, and its process was replaced or never started. */
const ended = (a: LeanAnswer): boolean => a.k === "timeout" || a.k === "stuck" || a.k === "crash" || a.k === "unstarted"

/** The verdicts of a chunk of an Effect function (T-P5-11, `effect-gate.ts`): Node runs first, with the sampled replies
 * as its stubs; the oracle is then asked with the services script built from the port calls Node made, every
 * operation argument-checked (EL-COMP-009 §7.6 Decision 2). */
async function effectChunk(fn: EffectFunction, chunk: readonly DrtCase[], start: number, lane: Lane, worker: TsRunner, opts: DrtOptions, budgets: CaseBudgets): Promise<Verdict[]> {
  const cases = chunk as readonly EffectCase[]
  record(lane, fn, cases)
  const outcomes = await callEach(cases, budgets.node, (c, timeoutMs) => worker.runEffect([{ ...effectCall(fn, c, opts.codec), timeoutMs }]))
  const nodes = cases.map((c, i) => captureEffect(fn, c, outcomes[i]!, opts.codec))
  const scripts = cases.map((c, i) => argumentCheckedScript(fn.effect, c, nodes[i]!.calls ?? [], opts.codec))
  const probe = syncProbe(fn.key, start)
  const answers = await lane.oracle.ask([...cases.map((c, i) => effectRequest(fn, c, scripts[i]!.script)), probe.request], budgets.lean, cases.length)
  const unproved = outOfStep(probe, answers[cases.length]!)
  return cases.map((c, i) => unproved ?? classifyEffect(fn, c, c.outside ?? scripts[i]!.outside, nodes[i]!, answers[i]!, opts.codec))
}

/** One runner fault, placed on the case of the window it surfaced in (D-06 A1). */
export interface PlacedFault {
  readonly fn: DrtFunction
  readonly first: DrtCase
  readonly message: string
  readonly afterCall: number
  /** Whose fault it is (`TsFault.call`). */
  readonly call?: number | null
  /** Nothing came, and what might have is of the calls from this one to `afterCall` (`TsFault.since`). */
  readonly since?: number
  /** The runner gave up the settle and knows nothing about the module (`TsFault.undecided`): a harness record, not a divergence. */
  readonly undecided?: true
}

/** Which case each of a module's runner faults belongs to: that of the call it comes from, whenever it arrived (T-P6-604). A fault that is no
 * call's belongs to the module, and stands at its first case. Of a worker that died or was blocked between two calls only the last reply is known:
 * it is placed on the case after it, or on the module's last one. */
export function placeFaults(ledger: CallLedger | undefined, faults: readonly TsFault[]): PlacedFault[] {
  if (ledger === undefined || ledger.spans.length === 0) return []
  const last = ledger.issued - 1
  return faults.map((fault): PlacedFault => {
    const id = Math.min(Math.max(fault.call === undefined ? fault.afterCall + 1 : fault.since ?? fault.call ?? 0, 0), last)
    const span = ledger.spans.find((s) => id >= s.base && id < s.base + s.cases.length)!
    return { fn: span.fn, first: span.cases[id - span.base]!, message: fault.message, afterCall: fault.afterCall, ...(fault.call === undefined ? {} : { call: fault.call }), ...(fault.since === undefined ? {} : { since: fault.since }), ...(fault.undecided === true ? { undecided: true } : {}) }
  })
}

/** What the record of a function says when its module left a fault that no known call answers for. */
export function describeNotJudged({ message, afterCall, since, undecided }: Pick<PlacedFault, "message" | "afterCall" | "since" | "undecided">): string {
  return `not judged: ${since !== undefined ? message : undecided === true ? describeUndecided(message, afterCall) : `the module left a runner fault that belongs to no known call (${JSON.stringify(message)})`}, and it may be this function's`
}

/** The run of a function whose agreeing cases say nothing, since `fault` may be its own: they become harness failures, so that no reader of the
 * report counts the function as compared. */
export function notJudged(run: FunctionRun, fault: PlacedFault): FunctionRun {
  const { dropped: _dropped, ...report } = run.report
  // The function where an undecided fault stands has its record already.
  const said = fault.undecided === true && fault.since === undefined && fault.fn.key === report.key
  return {
    ...run,
    report: { ...report, ok: 0, throw: 0, harness: report.harness + report.ok + report.throw },
    harness: said ? run.harness : [...run.harness, { key: report.key, caseIndex: -1, input: [], detail: reportedText(describeNotJudged(fault)) }],
  }
}

/** How a runner fault is reported. `divergence` fails the gate as a section 8.3 observation (EL-COMP-009; the
 * decision is D-06 A1 / CCR-EL-198: a fault is module behaviour the Lean model has no counterpart for, so a
 * pass would let a module differ from its translation); `warning` would list it without failing. The ONE place
 * the severity is set; the reversal is this one line plus a CCR amendment. */
export const FAULT_SEVERITY: "divergence" | "warning" = "divergence"

/** The report's wording of a runner fault: the call it comes from, or that none is known. Where only the last reply is known, it names that. */
export function describeFault({ message, afterCall, call }: Pick<PlacedFault, "message" | "afterCall" | "call">): string {
  const from = call === undefined ? `surfaced after call ${afterCall}; may originate from an earlier call or a timer` : call === null ? "it belongs to no known call, like one that the module raises while it loads" : `raised by call ${call}, or by a timer, promise or request that it left behind`
  return `the module left a runner fault: ${JSON.stringify(message)} (${from})`
}

/** How many harness records of one declaration carry their input. */
const HARNESS_WITH_INPUT = 20
/** Add a harness failure of a case; beyond the first `HARNESS_WITH_INPUT` it is counted without its input. */
function pushHarness(records: HarnessRecord[], fn: DrtFunction, c: DrtCase, detail: string): void {
  if (records.length < HARNESS_WITH_INPUT) records.push({ key: fn.key, caseIndex: c.index, input: inputOf(fn, c), detail: reportedText(detail) })
  else records.push({ key: fn.key, caseIndex: c.index, input: [], detail: "(further harness errors elided)" })
}

/** The number of cases a function gets (one for a nullary function or a
 * constant: it has exactly one input). */
export const casesFor = (fn: DrtFunction, perFunction: number): number => (hasInputs(fn) ? perFunction : 1)

/** The evidence of each schema input domain of `fn` from the cases it ran (T-P5-12): the argument a case checks is the
 * value Node is called with (the case's tsl-value decoded at the parameter's type, as {@link nodeCall} decodes it; an
 * ill-typed case's placeholder is `undefined`, which no schema of a parameter accepts), counted by T-P5-07's
 * `dischargeInputDomain`. No case (a declaration that was not run): 0 checked. */
export async function inputDomainsOf(fn: DrtFunction, cases: readonly DrtCase[], codec: ValueCodec): Promise<DrtInputDomain[]> {
  const domains = [...(fn.schemaDomains ?? [])].sort((a, b) => a.param - b.param)
  if (domains.length === 0) return []
  const tuples = cases.map((c) => (c.illTyped ? c.args.map(() => undefined) : c.args.map((a, i) => codec.decode(a, fn.params[i]!))))
  return await Promise.all(domains.map(async (d): Promise<DrtInputDomain> => {
    const checked = await dischargeInputDomain(fn.key, d, tuples)
    return { decl: fn.key, param: d.param, schemaId: d.schemaId, drawn: d.schema === undefined ? "type" : "schema", cases: checked.cases, outside: checked.outside }
  }))
}

/** The raw samples of a function's cases: sample `i` is fast-check's run `i` under the function seed, so `path: String(i)` replays it (shrinking). */
const samplesOf = (fn: DrtFunction, seed: number, n: number, codec: ValueCodec, literals: LiteralPools | undefined): readonly unknown[] => {
  if (hasInputs(fn)) return fc.sample(sampleArbitrary(fn, codec, literals), { seed, numRuns: n })
  const none = isEffectFunction(fn) ? { args: [], replies: fn.effect.ports.map(() => []) } : []
  return Array.from({ length: n }, () => none)
}

/** Generate the cases of a function that no schema gives a value: one that has such a parameter throws here ({@link drawCases}). */
export const generateCases = (fn: DrtFunction, seed: number, n: number, codec: ValueCodec, literals: LiteralPools | undefined): DrtCase[] =>
  samplesOf(fn, seed, n, codec, literals).map((raw, i) => caseOf(fn, raw, i, codec))

/** Generate the cases of any function. Throws a `SchemaFailure` when a schema of its parameters gives no value. */
export async function drawCases(fn: DrtFunction, seed: number, n: number, codec: ValueCodec, literals: LiteralPools | undefined): Promise<DrtCase[]> {
  return (await settled(fn, samplesOf(fn, seed, n, codec, literals), codec)).map((raw, i) => caseOf(fn, raw, i, codec))
}

/** Why a call that was given is no case (T-P6-831). */
export const LEFT_OUT = {
  made: "the run makes a part of its inputs itself",
  type: "not of the parameters' types",
  cyclic: "a value holds itself",
  size: "too large to be written out",
} as const
/** The characters of all requests that are made of the calls given for one function: they are held until the last one is answered. */
const GIVEN_TEXT = 64_000_000

/** The cases of `opts.given` for `fn`, numbered after the drawn ones, how many calls are equal to another case, how many of both are no exact input, and how many are no case, by reason. */
function givenCases(fn: DrtFunction, drawn: readonly DrtCase[], opts: DrtOptions): { readonly cases: readonly DrtCase[]; readonly same: number; readonly inexact: number; readonly left: Readonly<Record<string, number>> } {
  const given = opts.given?.get(fn.key) ?? []
  const left: Record<string, number> = { ...opts.notGiven?.get(fn.key) }
  const leave = (reason: string, n = 1): void => { left[reason] = (left[reason] ?? 0) + n }
  // Without inputs every call is the one case that is drawn.
  if (given.length === 0 || !hasInputs(fn)) return { cases: [], same: given.length, inexact: 0, left }
  if (isEffectFunction(fn) || fn.made !== undefined || (fn.callbacks ?? []).length > 0) {
    leave(LEFT_OUT.made, given.length)
    return { cases: [], same: 0, inexact: 0, left }
  }
  const met = new Set(drawn.map((c) => c.request))
  const out: DrtCase[] = []
  let text = 0
  let same = 0
  let inexact = 0
  for (const args of given) {
    const c = makeCase(fn, args, drawn.length + out.length, opts.codec)
    if (c.illTyped) {
      leave(c.illTypedReason!.endsWith(CYCLIC) ? LEFT_OUT.cyclic : c.illTypedReason!.endsWith(TOO_MANY_PARTS) ? LEFT_OUT.size : LEFT_OUT.type)
      continue
    }
    // A field that the type does not declare is not in the request, and both sides run without it.
    const loses = opts.givenInexact?.has(args) === true || fn.params.some((p, i) => holdsUndeclared(args[i], p, opts.codec.types)) ? 1 : 0
    if (met.has(c.request)) {
      same += 1
      inexact += loses
      continue
    }
    if (text + c.request.length > GIVEN_TEXT) {
      leave(LEFT_OUT.size)
      continue
    }
    text += c.request.length
    met.add(c.request)
    out.push(c)
    inexact += loses
  }
  return { cases: out, same, inexact, left }
}

const CHUNK = 2000

const timeSensitive = (v: Verdict): boolean =>
  // A Node timeout against any Lean answer: `timeout/ok`, `timeout/throw`, and an Effect run's `timeout/<channel>`.
  (v.bucket === "outside" && (v.reason === "div?" || v.reason === "crash")) || (v.bucket === "divergence" && v.kind.startsWith("timeout/"))
/** What a verdict of no answer says, for the count of the confirmed ones; `null` for any other (a crash is none: it needs no
 * limit to end, so its retry is short). */
const noAnswer = (v: Verdict): string | null => (v.bucket === "divergence" && v.kind.startsWith("timeout/") ? v.kind : v.bucket === "outside" && v.reason === "div?" ? v.reason : null)
/** Functions in flight per lane. */
const WINDOW = 4

/** What a failure to draw says when the engine had no stack left for a value; `null` for any other failure. No drawn value has more than
 * {@link DEPTH_LIMIT} levels, far from what the stack holds, so this is the last net: how much is free depends on the run (T-P6-484). */
const tooDeep = (failure: unknown): string | null =>
  isStackLimit(failure) ? `no value could be drawn: the engine had no stack left for one of at most ${DEPTH_LIMIT} levels, so another run may differ (${failure.message})` : null

/** Why the run leaves a function out. `failed`: code of the program took the answer away, so the run is no pass. */
interface LeftOut {
  readonly reason: string
  readonly failed: boolean
}

/** What a failure to draw the cases of a function makes of it; any other failure is thrown on. */
function leftOut(failure: unknown): LeftOut {
  if (failure instanceof SchemaFailure) return { reason: `no generator: ${failure.message}`, failed: true }
  const why = tooDeep(failure)
  if (why === null) throw failure
  return { reason: `no generator: ${why}`, failed: false }
}

/** By how many values a schema is judged: the cases of the PR profile. A run of few cases can meet one value of an honest schema again and again by chance, so it
 * draws the others for this question only. */
const JUDGED_DRAWS = 200
/** The part of them that one value may have. */
const COLLAPSE_SHARE = 0.95

/** Whether `type` has one value only, so a schema for it has no more. */
function oneValued(type: TsirType, codec: ValueCodec, within: readonly string[] = []): boolean {
  if (type.k === "lit" || type.k === "null" || type.k === "undef" || type.k === "void") return true
  if (type.k === "tuple") return type.elems.every((elem) => oneValued(elem, codec, within))
  if (type.k !== "ref" || within.includes(type.decl)) return false
  const decl = codec.types.decl(type.decl)
  const inside = [...within, type.decl]
  if (decl?.k === "alias") return oneValued(decl.target, codec, inside)
  if (decl?.k === "enum") return decl.members.length === 1
  return decl?.k === "record" && decl.fields.every((field) => !field.optional && oneValued(field.type, codec, inside))
}

/** The value that `texts` has most often, by its number, and how many different ones there are. */
function mostOf(texts: readonly string[]): { readonly most: number; readonly different: number } {
  const times = new Map<string, number>()
  for (const text of texts) times.set(text, (times.get(text) ?? 0) + 1)
  return { most: [...times.values()].reduce((a, b) => Math.max(a, b), 0), different: times.size }
}

/** The parameters whose schema gives (nearly) one value again and again (T-P6-868). The schema is code of the program and alone decides which inputs there are: a
 * comparison of one input many times is none of many, and it must not look like one. A type with one value only has a schema with one: nothing is missing there. */
async function collapsed(fn: DrtFunction, seed: number, cases: readonly DrtCase[], codec: ValueCodec): Promise<HarnessRecord[]> {
  const records: HarnessRecord[] = []
  for (const { param, schemaId, schema } of fn.schemaDomains ?? []) {
    const type = fn.params[param]!
    if (schema === undefined || oneValued(type, codec)) continue
    const textOf = (value: TslValue): string => jsonText(toJson(value))
    let { most, different } = mostOf(cases.map((c) => textOf(c.args[param]!)))
    let draws = cases.length
    if (most < COLLAPSE_SHARE * draws) continue
    if (draws < JUDGED_DRAWS) {
      const tuples = fc.sample(schemaArbitrary({ param, schemaId, schema }), { seed, numRuns: JUDGED_DRAWS }).map((draw) => [draw])
      const values = (await drawnFrom(tuples, [type], codec)).map(([value]) => (value as SchemaValue).encoded)
      draws = JUDGED_DRAWS
      ;({ most, different } = mostOf(values.map((encoded) => (encoded.ok ? textOf(encoded.value) : `${encoded.path}: ${encoded.reason}`))))
      if (most < COLLAPSE_SHARE * draws) continue
    }
    records.push({ key: fn.key, caseIndex: -1, input: [], detail: `the schema ${schemaId} gives one value ${most} times in ${draws} draws (different values: ${different}): too few inputs for a comparison` })
  }
  return records
}

/** Run one function's cases, or say why the run leaves the function out: a value of its cases could not be drawn, or a schema of its parameters gave
 * no answer. Nothing was asked of a worker or of the oracle by then. */
async function runFunction(fn: DrtFunction, lane: Lane, opts: DrtOptions, isolateModules: ReadonlySet<string>): Promise<FunctionRun | LeftOut> {
  const seed = functionSeed(opts.seed, fn.key)
  const n = casesFor(fn, opts.casesPerFunction)
  const unknownDomain = fn.schemaDomains?.find((d) => d.failure !== undefined)
  if (unknownDomain !== undefined) return { reason: `no generator: the schema ${unknownDomain.schemaId}: ${unknownDomain.failure!}`, failed: true }
  let cases: DrtCase[]
  try {
    cases = await drawCases(fn, seed, n, opts.codec, opts.literals?.get(fn.module))
  } catch (failure) {
    return leftOut(failure)
  }
  const drawn = cases.length
  const given = givenCases(fn, cases, opts)
  pushAll(cases, given.cases)
  // Before any case runs: a schema that gives no answer leaves nothing half done.
  let inputDomains: readonly DrtInputDomain[]
  let fewInputs: readonly HarnessRecord[]
  try {
    fewInputs = await collapsed(fn, seed, cases.slice(0, drawn), opts.codec)
    inputDomains = await inputDomainsOf(fn, cases, opts.codec)
  } catch (failure) {
    return leftOut(failure)
  }
  let givenOk = 0
  const texts = new Map<number, string>()
  const answers = new Set<string>()
  const worker = laneWorker(lane, fn, opts, isolateModules)
  const outside = new Map<string, number>()
  const divergent = new Map<DivergenceKind, { first: DrtCase; firstVerdict: Verdict; count: number }>()
  const harness: HarnessRecord[] = []
  const faults: PlacedFault[] = []
  let ok = 0
  let thrown = 0
  let dropped = 0
  let divergences = 0
  let outOfModel = 0
  let cutShort = 0
  const situations = new Map<CallSituation | InputSituation, SituationCount>()
  const cut = opts.fullLimits !== true
  const budgets: CaseBudgets = { node: new CaseBudget(opts.timeoutMs, cut), lean: new CaseBudget(opts.timeoutMs, cut) }
  /** How many cases were confirmed to have no answer, by what they say. Counted in the order of the cases. */
  const confirmed = new Map<string, number>()
  for (let start = 0; start < cases.length; start += CHUNK) {
    const chunk = cases.slice(start, start + CHUNK)
    const verdicts = isEffectFunction(fn) ? await effectChunk(fn, chunk, start, lane, worker, opts, budgets) : await plainChunk(fn, chunk, start, lane, worker, opts, budgets, texts)
    // A timeout or a crash on either side may be the machine, not the
    // program: such a case is re-run once on fresh processes with a
    // RETRY_FACTOR× longer budget, and that verdict is the case's verdict (a
    // program that really does not terminate times out again). This keeps
    // the report independent of machine load. Once CONFIRMED_ENDLESS cases
    // of the declaration have the same verdict of no answer from a retry,
    // the next case with that verdict keeps it untried (T-P6-408).
    for (let i = 0; i < chunk.length; i += 1) {
      if (!timeSensitive(verdicts[i]!)) continue
      const first = noAnswer(verdicts[i]!)
      if (cut && first !== null && (confirmed.get(first) ?? 0) >= CONFIRMED_ENDLESS) {
        cutShort += 1
        continue
      }
      const fresh = openCaseProbe({ codec: opts.codec, timeoutMs: opts.timeoutMs * RETRY_FACTOR, ...patienceOf(opts), oracle: opts.oracle }, "per-call")
      try {
        const again = await fresh.runCase(fn, chunk[i]!)
        verdicts[i] = again.verdict!
        // What the module left behind there may be what cost the case its first answer: it is reported like a fault of the first run.
        for (const { message, undecided } of again.faults) {
          const afterCall = chunk[i]!.index - 1
          if (undecided === true) pushHarness(harness, fn, chunk[i]!, describeUndecided(message, afterCall))
          else faults.push({ fn, first: chunk[i]!, message, afterCall })
        }
      } finally {
        fresh.close()
      }
      const again = noAnswer(verdicts[i]!)
      if (again !== null) confirmed.set(again, (confirmed.get(again) ?? 0) + 1)
    }
    chunk.forEach((c, i) => {
      const verdict = verdicts[i]!
      for (const s of [...calledWith(fn, c, opts.codec).situations, ...inputSituations(c.args)]) {
        const { cases, outside } = situations.get(s) ?? { cases: 0, outside: 0 }
        situations.set(s, { cases: cases + 1, outside: outside + (verdict.bucket === "outside" ? 1 : 0) })
      }
      switch (verdict.bucket) {
        case "agree":
          // An Effect run's success counts with the normal completions; its failures and defects with the throws.
          if (verdict.outcome === "ok" || verdict.outcome === "success") {
            ok += 1
            if (c.index >= drawn) givenOk += 1
            const text = texts.get(c.index)
            if (text !== undefined) answers.add(text)
          } else thrown += 1
          if (verdict.dropped === true) dropped += 1
          break
        case "outside":
          outOfModel += 1
          outside.set(verdict.reason, (outside.get(verdict.reason) ?? 0) + 1)
          break
        case "divergence": {
          divergences += 1
          const seen = divergent.get(verdict.kind)
          if (seen === undefined) divergent.set(verdict.kind, { first: c, firstVerdict: verdict, count: 1 })
          else seen.count += 1
          break
        }
        case "harness":
          pushHarness(harness, fn, c, verdict.detail)
          break
      }
    })
  }
  const shallower = fn.params.flatMap((type, param) => {
    // A parameter with a schema is drawn from it.
    if ((fn.schemaDomains ?? []).some((domain) => domain.param === param && domain.schema !== undefined)) return []
    const depth = shallowerDepth(type, opts.codec)
    return depth === undefined ? [] : [{ param, depth }]
  })
  const shallowerReplies = !isEffectFunction(fn) ? [] : fn.effect.ports.flatMap((port) =>
    [...port.ops.flatMap((op) => [{ name: op.name, type: op.success }, { name: `${op.name} (its failure)`, type: op.failure }]), ...requiredData(port)].flatMap(({ name, type }) => {
      const depth = isNever(type) ? undefined : shallowerDepth(type, opts.codec)
      return depth === undefined ? [] : [{ of: `${port.key}.${name}`, depth }]
    }))
  const notCompared = notComparedOf(fn)
  const report: FunctionReport = {
    key: fn.key,
    seed,
    cases: cases.length,
    ...(cases.length === drawn && given.same === 0 && Object.keys(given.left).length === 0 ? {} : { given: { cases: cases.length - drawn, ok: givenOk, ...(given.same === 0 ? {} : { same: given.same }), ...(given.inexact === 0 ? {} : { inexact: given.inexact }), ...(Object.keys(given.left).length === 0 ? {} : { left: given.left }) } }),
    ...(opts.countAnswers === true && !isEffectFunction(fn) ? { answers: answers.size } : {}),
    distinctInputs: new Set(cases.map((c) => c.request)).size,
    ok,
    throw: thrown,
    ...(dropped === 0 ? {} : { dropped }),
    outOfModel,
    outside: sortedRecord(outside),
    outOfModelRatio: cases.length === 0 ? 0 : Math.round((outOfModel / cases.length) * 10000) / 10000,
    divergences,
    harness: harness.length,
    ...(cutShort === 0 ? {} : { cutShort }),
    ...(shallower.length === 0 ? {} : { shallower }),
    ...(shallowerReplies.length === 0 ? {} : { shallowerReplies }),
    ...(situations.size === 0 ? {} : { situations: sortedRecord(situations) }),
    ...(notCompared.length === 0 ? {} : { notCompared }),
  }
  // It belongs to no case, so the case counts stay as they are; the record itself fails the gate.
  return { report, inputDomains, divergent, harness: harness.concat(fewInputs), faults }
}

/** A request no oracle can answer with a value: an unknown declaration id
 * carrying a nonce, which the oracle names in its `error` answer (§7.2). */
export function syncProbe(key: string, start: number): { readonly request: string; matches(a: LeanAnswer): boolean } {
  const id = `v:tsl-drt-sync#${key}@${start}`
  return {
    request: JSON.stringify({ fn: id, args: [] }),
    matches: (a) => a.k === "error" && a.message.includes(id),
  }
}

/** One case run on processes of its own (a confirmation, a shrink step, a time-sensitive retry): the verdict (`null`
 * when the Lean side did not run), the runner faults that surfaced, and both sides as the report words them. */
export interface CaseRun {
  readonly verdict: Verdict | null
  readonly faults: readonly TsFault[]
  readonly node: string
  readonly lean: string
}

/** The one "run this case on fresh processes" operation of the gate, for a plain declaration (the differential probe,
 * `probe.ts`) and for an Effect function (`openEffectProbe`). Never rejects. */
export interface CaseProbe {
  runCase(fn: DrtFunction, c: DrtCase): Promise<CaseRun>
  close(): void
}

/** A probe of its own processes (`isolation` for the module state): it runs an Effect function's case as an Effect run
 * and any other case through the differential probe. */
export function openCaseProbe(env: ProbeEnv, isolation: "per-call" | "per-module"): CaseProbe {
  let plain: ReturnType<typeof openDifferentialProbe> | null = null
  let effect: CaseProbe | null = null
  return {
    async runCase(fn, c) {
      if (isEffectFunction(fn) && isEffectCase(c)) return (effect ??= openEffectProbe(env, isolation)).runCase(fn, c)
      const r = await (plain ??= openDifferentialProbe(env, isolation)).runCase(fn, c)
      return { verdict: r.verdict, faults: r.faults, node: describeNode(r.node), lean: r.lean.k === "answered" ? describeLean(r.lean.answer) : `(skipped: ${r.lean.reason})` }
    },
    close() {
      plain?.close()
      effect?.close()
    },
  }
}

/** The Effect half of {@link openCaseProbe}: one runner per module and one oracle process, owned by the probe. Node runs
 * first; the oracle is asked with the services script built from Node's port calls (`effectChunk`, one case). */
function openEffectProbe(env: ProbeEnv, isolation: "per-call" | "per-module"): CaseProbe {
  const runners = new Map<string, TsRunner>()
  let oracle: OracleProcess | null = null
  let closed = false
  const unavailable = (reason: string, node: string): CaseRun => ({ verdict: null, faults: [], node, lean: `(skipped: ${reason})` })
  return {
    async runCase(fn, c) {
      if (closed || !isEffectFunction(fn) || !isEffectCase(c)) return unavailable(closed ? "the probe was closed" : "not an Effect case", "(not run)")
      try {
        let runner = runners.get(fn.modulePath)
        if (runner === undefined) {
          runner = openTsRunner(fn.modulePath, { timeoutMs: env.timeoutMs, isolation, ...patienceOf(env) })
          runners.set(fn.modulePath, runner)
        }
        const faultsBefore = runner.faults().length
        const [outcome] = await runner.runEffect([effectCall(fn, c, env.codec)])
        await runner.settle()
        const node = captureEffect(fn, c, outcome!, env.codec)
        const faults = runner.faults().slice(faultsBefore)
        const source = typeof env.oracle === "function" ? await env.oracle() : env.oracle
        if ("unavailable" in source) return { ...unavailable(source.unavailable, describeEffectNode(node)), faults }
        const { script, outside } = argumentCheckedScript(fn.effect, c, node.calls ?? [], env.codec)
        oracle ??= new OracleProcess(source, env.timeoutMs, env.patienceMs)
        const { answer, unproved } = await oracle.askCase(effectRequest(fn, c, script))
        return { verdict: unproved ?? classifyEffect(fn, c, c.outside ?? outside, node, answer, env.codec), faults, node: describeEffectNode(node), lean: describeLean(answer) }
      } catch (failure) {
        return unavailable(`probe failure: ${failure instanceof Error ? failure.message : String(failure)}`, "(probe failure)")
      }
    },
    close() {
      closed = true
      for (const r of runners.values()) r.close()
      runners.clear()
      oracle?.close()
    },
  }
}

/** What the input of a report does not show of the call (T-P6-313). */
function madeText(fn: DrtFunction, c: DrtCase, codec: ValueCodec): { readonly calledWith?: readonly string[] } {
  const { situations } = calledWith(fn, c, codec)
  return situations.length === 0 ? {} : { calledWith: situations.map((s) => CALL_SITUATIONS[s]) }
}

/** Confirm a divergence on fresh processes, then shrink it under a property
 * that fails exactly when the same divergence kind recurs. A `fault` divergence recurs when the module
 * leaves the same runner fault (`faultMessage`) on the re-run. */
async function investigate(fn: DrtFunction, kind: DivergenceKind, first: DrtCase, detail: string, count: number, opts: DrtOptions, faultMessage: string | null): Promise<DivergenceRecord> {
  const seed = functionSeed(opts.seed, fn.key)
  const replay = `pnpm ts-lean drt --profile ${opts.profile} --seed ${opts.seed} --cases ${opts.casesPerFunction} --only ${fn.key}${opts.zone === undefined ? "" : ` --zone ${opts.zone.name}`}`
  const base = { key: fn.key, kind, functionSeed: seed, caseIndex: first.index, occurrences: count, input: inputOf(fn, first), ...madeText(fn, first, opts.codec), detail: reportedText(detail), replay }
  const env = (factor: number): ProbeEnv => ({ codec: opts.codec, timeoutMs: opts.timeoutMs * factor, ...patienceOf(opts), oracle: opts.oracle })
  const sameKind = (r: CaseRun): boolean => (kind === "fault"
    ? r.faults.some((f) => f.message === faultMessage)
    : r.verdict !== null && r.verdict.bucket === "divergence" && r.verdict.kind === kind)
  // That a call has no answer is said of the full limit only, as for a case; the shrink steps in between take the normal one.
  const full = kind.startsWith("timeout/") ? RETRY_FACTOR : 1
  const confirmer = openCaseProbe(env(full), "per-call")
  try {
    let again = await confirmer.runCase(fn, first)
    if (!sameKind(again) && again.verdict !== null && timeSensitive(again.verdict)) {
      // A confirmation that timed out or crashed may be the machine, not the
      // program: re-run once with the RETRY_FACTOR× budget, as a case is
      // (§8.5), so load never turns a real divergence into `flaky`.
      const slow = openCaseProbe(env(RETRY_FACTOR), "per-call")
      try {
        again = await slow.runCase(fn, first)
      } finally {
        slow.close()
      }
    }
    if (!sameKind(again)) return { ...base, status: "flaky", minimal: null }
  } finally {
    confirmer.close()
  }
  // Nothing was drawn, or not this case: there is nothing to shrink.
  if (!hasInputs(fn) || first.index >= casesFor(fn, opts.casesPerFunction)) {
    return { ...base, status: "confirmed", minimal: null }
  }
  // Shrink: fast-check replays run `caseIndex` (`path`) under the function
  // seed and shrinks while the property fails, i.e. while the same kind of
  // divergence recurs, so every accepted step is a re-run divergence.
  const shrinker = openCaseProbe(env(1), fn.mutatesCaptures ? "per-call" : "per-module")
  const last: { v: CaseRun | null } = { v: null }
  let ended: { readonly shrinkEnded?: string } = {}
  const endedBy = (failure: unknown): boolean => {
    const noAnswer = failure instanceof SchemaFailure
    if (!noAnswer && tooDeep(failure) === null) return false
    ended = { shrinkEnded: noAnswer ? `no smaller input was looked for: ${failure.message}` : `the engine had no stack left while a smaller input was looked for (${STACK_LIMIT}), so another run may find a smaller one` }
    return true
  }
  try {
    const arb = fc.limitShrink(sampleArbitrary(fn, opts.codec, opts.literals?.get(fn.module)), opts.maxShrinks ?? 200)
    const details = await fc.check(
      fc.asyncProperty(arb, async (raw) => {
        let c: DrtCase
        try {
          c = caseOf(fn, (await settled(fn, [raw], opts.codec))[0], first.index, opts.codec)
        } catch (failure) {
          if (!endedBy(failure)) throw failure
          return true // No step: the input cannot be made a case.
        }
        const r = await shrinker.runCase(fn, c)
        if (sameKind(r)) {
          last.v = r
          return false
        }
        return true
      }),
      { seed, path: String(first.index), numRuns: first.index + 1 },
    ).catch((failure: unknown) => {
      // The divergence recurred: it stands without a smaller input when a step of the shrinking is too deep to draw.
      if (!endedBy(failure)) throw failure
      return null
    })
    if (details === null || !details.failed || details.counterexample === null) return { ...base, ...ended, status: "confirmed", minimal: null }
    let minimalCase: DrtCase
    try {
      minimalCase = caseOf(fn, (await settled(fn, [details.counterexample[0]], opts.codec))[0], first.index, opts.codec)
    } catch (failure) {
      if (!endedBy(failure)) throw failure
      return { ...base, ...ended, status: "confirmed", minimal: null }
    }
    // The reported minimum is re-run once more on fresh processes.
    const finalRun = openCaseProbe(env(full), "per-call")
    try {
      const r = await finalRun.runCase(fn, minimalCase)
      const confirmed = sameKind(r) ? r : full === 1 ? last.v : null
      if (confirmed === null || !sameKind(confirmed)) return { ...base, ...ended, status: "confirmed", minimal: null }
      return {
        ...base,
        ...ended,
        status: "confirmed",
        minimal: {
          input: inputOf(fn, minimalCase),
          ...madeText(fn, minimalCase, opts.codec),
          detail: kind === "fault" ? detail : confirmed.verdict?.bucket === "divergence" ? confirmed.verdict.detail : "",
          node: kind === "fault" ? `fault: ${faultMessage ?? ""}` : confirmed.node,
          lean: confirmed.lean,
          shrinks: details.numShrinks,
          path: details.counterexamplePath ?? String(first.index),
        },
      }
    } finally {
      finalRun.close()
    }
  } finally {
    shrinker.close()
  }
}

/** Partition whole modules into `n` parts, largest first onto the least
 * loaded part (ties by name): deterministic, and the result of a run does
 * not depend on it (per-declaration seeds). */
export function partitionModules(functions: readonly DrtFunction[], n: number): Map<number, Set<string>> {
  const size = new Map<string, number>()
  for (const f of functions) size.set(f.module, (size.get(f.module) ?? 0) + 1)
  const load = Array.from({ length: Math.max(1, n) }, () => 0)
  const parts = new Map<number, Set<string>>()
  for (const m of [...size.keys()].sort((a, b) => size.get(b)! - size.get(a)! || (a < b ? -1 : 1))) {
    const part = load.indexOf(minOf(load))
    load[part] = load[part]! + size.get(m)!
    parts.set(part, (parts.get(part) ?? new Set<string>()).add(m))
  }
  return parts
}

/** Run the DRT gate over `functions`. The report is deterministic for a
 * given seed, corpus and oracle: it holds no timings. */
export async function runDrt(opts: DrtOptions): Promise<DrtReport> {
  const log = opts.log ?? (() => {})
  if (opts.zone !== undefined) {
    const problem = zoneProblem(opts.zone, hostEnv())
    if (problem !== null) throw new Error(`drt: ${problem}`)
  } else {
    const problem = zonelessProblem(opts.functions, hostEnv(), hostZoneName())
    if (problem !== null) throw new Error(`drt: ${problem}`)
  }
  // A zone-less run of a program that reads local time is a UTC run (`zonelessProblem` admitted it): the report says so.
  const zone = opts.zone?.name ?? (opts.functions.some((f) => f.readsLocalTime === true) ? "UTC" : undefined)
  const sorted = [...opts.functions].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
  const notRun: NotRun[] = []
  const runnable: DrtFunction[] = []
  for (const fn of sorted) {
    if (!fn.exported) notRun.push({ key: fn.key, exported: false, reason: "not exported: Node cannot call it; it is compared only where a compared function calls it" })
    else if (fn.refused !== null) notRun.push({ key: fn.key, exported: true, reason: `no oracle: ${fn.refused}` })
    else {
      try {
        if (hasInputs(fn)) sampleArbitrary(fn, opts.codec, opts.literals?.get(fn.module))
        runnable.push(fn)
      } catch (failure) {
        // A parameter type without a form (T-VAL-06): the codec's refusal text, which the
        // translator's oracle entry carries for the same type; the generator's own
        // refusals (a raw position, no finite value) keep their wording.
        const reason = failure instanceof TslValueError ? `no oracle: ${failure.reason}` : `no generator: ${tooDeep(failure) ?? (failure instanceof Error ? failure.message : String(failure))}`
        notRun.push({ key: fn.key, exported: true, reason })
      }
    }
  }
  if (opts.shard !== undefined) {
    // A process shard (`--jobs`): whole modules, partitioned over the FULL
    // runnable set, so the shards are disjoint and cover it.
    const mine = partitionModules(runnable, opts.shard.count).get(opts.shard.index) ?? new Set<string>()
    const kept = runnable.filter((f) => mine.has(f.module))
    runnable.length = 0
    pushAll(runnable, kept)
  }
  const isolateModules = new Set(runnable.filter((f) => f.mutatesCaptures).map((f) => f.module))
  const jobs = Math.max(1, Math.min(opts.jobs ?? 1, runnable.length))
  const byModule = new Map<string, DrtFunction[]>()
  for (const fn of runnable) byModule.set(fn.module, [...(byModule.get(fn.module) ?? []), fn])
  const modules = [...byModule.keys()].sort()
  const laneOf = new Map<string, number>()
  for (const [lane, ms] of partitionModules(runnable, jobs)) for (const m of ms) laneOf.set(m, lane)
  const runs = new Map<string, FunctionRun>()
  const pendingWarnings: string[] = []
  /** One of each function whose schema gave no answer. */
  const unanswered: HarnessRecord[] = []
  const [ranAsEs, mayHaveRunAsEs] = [new Set<string>(), new Set<string>()]
  const lanes: Lane[] = Array.from({ length: jobs }, () => ({ oracle: new OracleProcess(opts.oracle, opts.timeoutMs, opts.patienceMs), workers: new Map(), ledgers: new Map() }))
  try {
    await Promise.all(lanes.map(async (lane, li) => {
      // A small window of functions in flight keeps both pipes full across
      // function boundaries; each function's cases stay in order.
      const mine = modules.filter((m) => laneOf.get(m) === li).flatMap((m) => byModule.get(m)!)
      const remaining = new Map<string, number>()
      for (const fn of mine) remaining.set(fn.module, (remaining.get(fn.module) ?? 0) + 1)
      let next = 0
      const pump = async (): Promise<void> => {
        while (next < mine.length) {
          const fn = mine[next++]!
          const r = await runFunction(fn, lane, opts, isolateModules)
          if ("reason" in r) {
            notRun.push({ key: fn.key, exported: true, reason: r.reason })
            if (r.failed) unanswered.push({ key: fn.key, caseIndex: -1, input: [], detail: r.reason })
            log(`${fn.key}: not run, ${r.reason}`)
          } else {
            runs.set(fn.key, r)
            log(`${fn.key}: ${r.report.cases} cases, ok ${r.report.ok}, throw ${r.report.throw}, outside ${r.report.outOfModel}, divergences ${r.report.divergences}, harness ${r.report.harness}`)
          }
          const left = remaining.get(fn.module)! - 1
          remaining.set(fn.module, left)
          if (left === 0) {
            // The module's runner is done: read its faults (never a call outcome) before it closes.
            const runner = lane.workers.get(fn.module)
            // A timer or request the module still holds after its last call is waited for (the runner's settle bound,
            // `TsRunner.faults` states the limit); a per-call runner settled before every reply.
            if (runner !== undefined) await runner.settle()
            if (runner !== undefined) {
              if (runner.pendingAtBound() > 0) pendingWarnings.push(pendingWarning(fn.module, runner.pendingAtBound()))
              const ledger = lane.ledgers.get(fn.module)
              const all = placeFaults(ledger, runner.faults()).sort((a, b) => (a.call ?? -1) - (b.call ?? -1))
              for (const placed of all) {
                const run = runs.get(placed.fn.key)
                if (run === undefined || placed.since !== undefined) continue
                // Like a fault it belongs to no case, so the case counts stay as they are; the record itself fails the gate.
                if (placed.undecided === true) pushHarness(run.harness, placed.fn, placed.first, describeUndecided(placed.message, placed.afterCall))
                else run.faults.push(placed)
              }
              // It may be the fault of any function of the module, and one with a fault of its own has that in the report already (T-P6-604).
              const nobodys = all.find((placed) => typeof placed.call !== "number" && placed.since === undefined)
              const lostWith = (key: string) => all.find(({ since, afterCall }) => since !== undefined && ledger!.spans.some(({ fn: of, base, cases }) => of.key === key && base <= afterCall && base + cases.length > since))
              for (const key of new Set(ledger?.spans.map((span) => span.fn.key))) {
                const run = runs.get(key)
                const fault = nobodys ?? all.find((placed) => placed.undecided === true && placed.since === undefined && placed.fn.key === key) ?? lostWith(key)
                if (run !== undefined && run.faults.length === 0 && fault !== undefined) runs.set(key, notJudged(run, fault))
              }
            }
            for (const path of runner?.ranAsEs() ?? []) ranAsEs.add(opts.notEs!.get(path)!)
            for (const path of runner?.mayHaveRunAsEs() ?? []) mayHaveRunAsEs.add(opts.notEs!.get(path)!)
            runner?.close()
            lane.workers.delete(fn.module)
          }
        }
      }
      await Promise.all(Array.from({ length: WINDOW }, pump))
    }))
  } finally {
    for (const lane of lanes) {
      lane.oracle.close()
      for (const w of lane.workers.values()) w.close()
    }
  }
  // A function left out while it drew its cases stands among the not-run ones, in the order of the keys, whichever lane met it.
  notRun.sort(byKey)
  const ran = runnable.filter((f) => runs.has(f.key))
  const functions = ran.map((f) => runs.get(f.key)!.report)
  const unsolicited = lanes.reduce((n, lane) => n + lane.oracle.unsolicited, 0)
  const divergenceRecords: DivergenceRecord[] = []
  const faultWarnings: string[] = [...pendingWarnings]
  for (const fn of ran) {
    const run = runs.get(fn.key)!
    // A runner fault is an observation beside the case verdicts, which it never changes (A1 invariant):
    // the function's faults, first one first, become one `fault` divergence (or a warning, FAULT_SEVERITY).
    const faultKinds = new Map<string, PlacedFault[]>()
    for (const placed of run.faults) faultKinds.set(placed.message, [...(faultKinds.get(placed.message) ?? []), placed])
    const firstFault = run.faults[0]
    if (firstFault !== undefined) {
      if (FAULT_SEVERITY === "warning") {
        for (const [message, placed] of faultKinds) faultWarnings.push(`${FAULT_WARNING}${fn.key}: ${describeFault(placed[0]!)} (${placed.length} time(s))`)
      } else {
        run.divergent.set("fault", { first: firstFault.first, firstVerdict: { bucket: "divergence", kind: "fault", detail: describeFault(firstFault) }, count: run.faults.length })
      }
    }
    for (const [kind, d] of [...run.divergent].sort(([a], [b]) => (a < b ? -1 : 1))) {
      log(`investigating ${fn.key} ${kind} (case ${d.first.index})`)
      divergenceRecords.push(await investigate(fn, kind, d.first, d.firstVerdict.bucket === "divergence" ? d.firstVerdict.detail : "", d.count, opts, kind === "fault" ? firstFault!.message : null))
    }
  }
  // Records with no run of their own follow the runs' (the order `mergeReports` restores).
  const harness = ran.flatMap((f) => runs.get(f.key)!.harness).concat(unanswered.sort(byKey))
  if (unsolicited > 0) harness.push({ key: ORACLE_RECORD, caseIndex: -1, input: [], detail: tooManyLines(unsolicited) })
  // Every domain of a declaration this run read: a run one from its cases, a not-run one with none checked. A shard
  // lists the not-run ones of the whole selection, as it lists `notRun`; a runnable one of another shard is that shard's.
  const notRunKeys = new Set(notRun.map((n) => n.key))
  const inputDomains = [...ran.flatMap((f) => runs.get(f.key)!.inputDomains), ...(await Promise.all(sorted.filter((f) => notRunKeys.has(f.key)).map((f) => inputDomainsOf(f, [], opts.codec)))).flat()]
  return withZone(finalizeReport(opts, functions, notRun, divergenceRecords, harness, faultWarnings, inputDomains, ranAsEs, mayHaveRunAsEs), zone)
}
