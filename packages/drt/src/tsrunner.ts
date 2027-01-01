import type { HiddenKeys } from "./own-keys.ts"
import type { DisguisedAs } from "./other-kind.ts"
import { Worker } from "node:worker_threads"
import { isAbsolute, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { isStackLimit } from "@ts-lean/tsir"
import type { TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { NATIVE_ERROR_CONSTRUCTORS } from "@ts-lean/tsir/builtins"
import type { JsErrorInfo } from "./compare.ts"
import { holdCompileCache, releaseCompileCache } from "./compile-cache.ts"
import { DEFAULT_SETTLE_MS, judgeCase } from "./given-time.ts"
import { EFFECT_WORKER_SOURCE } from "./effect.ts"
import { atWork, stopBusy, whenEnded } from "./left-threads.ts"
import type { EffectCall, EffectExit, EffectOutcome, PortCall } from "./effect.ts"

export type { EffectCall, EffectExit, EffectOutcome, EffectRunnerCause, EffectServices, LayerRef, PortCall, PortStub, StubReply } from "./effect.ts"

/* T-RUN-01 — the one runner of the user's TypeScript (D-06, ADR-EL-014).
 *
 * `openTsRunner(modulePath, options)` imports the real module (Node type
 * stripping) in a worker thread and serves calls in arrival order. It is
 * TOTAL: `run(calls)` resolves every call to a `TsOutcome` and never rejects,
 * and no event handler throws into the event loop. It does NOT encode: a value
 * comes back as the structured clone of what the function produced (bigint
 * survives the clone), together with the facts only the worker can see before
 * the clone erases them (class-instance prototypes, accessors, symbol keys,
 * array holes), a thrown `Error`'s constructor/name/message, and the engine's
 * call-stack `RangeError`.
 *
 * A fault that belongs to no call (D-06 Amendment A1): the worker installs
 * `unhandledRejection` and `uncaughtException` handlers and posts each as a
 * `{ fault }` message on the SAME channel as the replies. Replies and faults
 * are therefore totally ordered, a fault never settles a call and never kills
 * the worker, and it is surfaced out of band by `TsRunner.faults()`. Only a
 * death the handlers cannot see (`process.exit`, out of memory, a native
 * crash) is still `runner: died`, for the call that was running.
 *
 * Timer discipline: the call timer measures the head of the queue only (a
 * pipelined call waits for the calls before it, so its clock starts when it
 * becomes the head), the load timer measures the import, and a generation
 * counter makes a late message from a terminated worker unable to settle a
 * newer call.
 *
 * A call is made once (T-P6-405). The worker gets the call at the head of the queue and no other, and the next one when that has its
 * outcome: a worker that is stopped (a recycle, a timeout) may already have come to every call it was sent. A second run of a case
 * is the gate's own decision (EL-COMP-009 §8.5) and a call of its own. The one exception is an async call with no answer in a worker
 * where something was left pending before it (`TsRunner.faults`).
 *
 * A deadline is a question, not a verdict (T-P6-281). The system may leave the worker without a processor for as long as
 * it likes, and by the clock on the wall that worker looks like one whose module loops. When a budget has passed, the runner
 * asks how much of it the worker was GIVEN: the processor time it used since the call (or the settle) started, and, for
 * an async call, the time its event loop waited while it could run (`credit` in the worker). A module that was given
 * its budget is at fault, as ever; one that was not gets the rest of it. `patienceMs` ends every wait: a worker that
 * was not seen to use its budget by then is `runner: starved` (a call) or an `undecided` entry of `faults()` (a
 * settle), which is a failure of the run, not an observation of the module. The reading is `Worker.cpuUsage`
 * (Node 24.6): a Node without it keeps the clock on the wall as the only measure, as before.
 *
 * A worker that is stopped while it works is replaced only when it has ended (T-P6-292): there are loops V8 does not stop. After
 * `patienceMs` more, nothing of the module is run any longer in this process, and each call says so (`runner: unstoppable`).
 *
 * Effect exports (T-P5-03c, `effect.ts`): `runEffect(calls)` runs an Effect-returning export with
 * `Effect.runSyncExit` in the same worker and queue, with the same timers, isolation and faults as `run`, and
 * answers each with an `EffectOutcome` (the Exit on the model's channels). */

const FRAME = "--experimental-async-context-frame"
const self = process as unknown as { readonly execArgv: readonly string[]; readonly allowedNodeEnvironmentFlags: ReadonlySet<string> }

/** What a worker of this Node needs so that the call a fault comes from is known without a cost to the program (T-P6-604): Node 22 and 23 take the option that
 * later ones have on. */
export const originFlags = (known: ReadonlySet<string> = self.allowedNodeEnvironmentFlags): readonly string[] => (known.has(FRAME) ? [FRAME] : [])

/** The object that a member of a class is called on (T-P6-610): `new C(…)` with the first `args` arguments of the call; `rest`: the last of
 * them is the list of a rest parameter of the constructor. With `filled` no code of the class runs: the first argument is a record, and the
 * object has the prototype of the class and these keys of the record, in this order (T-P6-657). */
export interface MadeObject {
  readonly args: number
  readonly rest?: true
  readonly filled?: readonly string[]
}

/** A call that makes an object (T-P6-648): `C.constructor` (`new C`) or a static method `C.of`, of the module at `moduleUrl`. */
export interface ObjectCall {
  readonly moduleUrl: string
  readonly exportName: string
  readonly args: readonly unknown[]
  /** As in `TsCall`. */
  readonly rest?: boolean
  /** The arguments that are such objects themselves, or hold some. */
  readonly objects?: readonly ObjectAt[]
}

/** What `TsRunner.find` found: the number of the call, the fields of its object, and whether they are the ones that were asked for. */
export interface FoundCall {
  readonly at: number
  readonly value: unknown
  readonly exact: boolean
}

/** Why Node tried none of the calls of `TsRunner.find` to their end: the module does not load, or the time was up. */
export interface NoneTried {
  readonly notRun: string
}

/** The object in the place `path` of a list of arguments (first the number of the argument) is the one that `call` makes. The record that stands
 * there says which fields it must have; with others nothing is called (`unmade`). */
export interface ObjectAt {
  readonly path: readonly (string | number)[]
  readonly call: ObjectCall
}

/** A parameter that is a function (T-P6-610): the argument is the answers that the oracle reads too (`OracleCallback` of `@ts-lean/translate`), and
 * the worker calls the export with a function that gives them. The reply has the answers. */
export interface TsCallback {
  readonly param: number
  readonly arity: number | null
  readonly takes: readonly (TsirType | null)[] | null
  readonly drops: boolean
  readonly optional: boolean
  readonly objects: boolean
  readonly writes: readonly { readonly arg: number; readonly field?: string }[]
}

/** One call: `kind: "constant"` reads the export instead of calling it. `C.constructor` is `new C`, and `C.m` of an exported class (by its
 * name, or as the default export) is a static method, or, with `made`, a method or a get accessor of that object. */
export interface TsCall {
  readonly exportName: string
  readonly kind: "function" | "constant"
  readonly async: boolean
  readonly args: readonly unknown[]
  /** Hidden keys of objects in `args`, which the worker adds before the call: no copy keeps one (T-P6-839). */
  readonly hidden?: readonly HiddenKeys[]
  /** The objects in `args` that the worker hands in as another kind of value with the same fields; the reply has the objects themselves (T-P6-843). */
  readonly disguised?: readonly DisguisedAs[]
  /** The LAST argument is the list of a REST parameter (`tsir/0.6`, T-CHK-25): the runner calls the export with the list SPREAD
   * (`target(...fixed, ...list)`), as the source's own callers do, not with the list as one value. The reply keeps `args`
   * as given (the list), so the post-state of the arguments is read from the same shape the oracle answers in. */
  readonly rest?: boolean
  readonly made?: MadeObject
  /** The export is a method or a get accessor, and the first argument the object that it is called on: one of `objects` (T-P6-637). */
  readonly onObject?: true
  readonly objects?: readonly ObjectAt[]
  readonly callbacks?: readonly TsCallback[]
  /** What a function that is handed in does besides its answer: it writes an object that it is given, or its answer depends on arguments that
   * its type does not show. */
  readonly callbacksAlso?: "write" | "read-more"
  /** The result is a `void` (T-P6-262): a value there, which may be one that cannot be copied out of the worker (a function,
   * a promise), stays in the worker, and the outcome says that there was one (`dropped`). */
  readonly drops?: boolean
  /** This call's budget in place of `TsRunnerOptions.timeoutMs` (measured the same way). A function is asked when the call
   * comes to the head of the queue, so it can depend on how the calls before it ended (T-P6-408). */
  readonly timeoutMs?: number | (() => number)
}

/** A fact the structured clone erased. `path` is `$` (the returned value),
 * `$<thrown>` (the thrown value) or `$arg<i>` (an argument after the call),
 * followed by the position inside it. `detail` names the class of an
 * `instance`. */
export interface Erased {
  readonly path: string
  /** `written`: a member of a class changed the object that it was called on (T-P6-610), at `detail`; the front end found no such write. `misfit`: a
   * function that was handed in got an argument that is not of its type, and `detail` says which. */
  readonly what: "instance" | "accessor" | "symbol-keys" | "hole" | "written" | "misfit"
  readonly detail?: string
}

export type Thrown =
  | { readonly k: "error"; readonly error: JsErrorInfo }
  | { readonly k: "value"; readonly value: unknown }

/** Present when the runner observes the clock (`TsRunnerOptions.observeClock`) and the call read it before it completed. */
interface ClockFact {
  readonly clockRead?: true
}

export type TsOutcome =
  /** `got`: the first calls of a function that was handed in, with the arguments (T-P6-610).
   * `dropped`: the call gave a value where its type says `void` (`TsCall.drops`); `value` is `undefined`. */
  | ({ readonly k: "returned"; readonly got?: readonly string[]; readonly dropped?: true; readonly value: unknown; readonly argsAfter: readonly unknown[]; readonly erased: readonly Erased[] } & ClockFact)
  | ({ readonly k: "threw"; readonly got?: readonly string[]; readonly thrown: Thrown; readonly argsAfter: readonly unknown[]; readonly erased: readonly Erased[] } & ClockFact)
  /** The engine's own call-stack limit: not ECMAScript semantics. */
  | ({ readonly k: "stack" } & ClockFact)
  | { readonly k: "timeout"; readonly ms: number }
  | { readonly k: "runner"; readonly cause: "load" | "load-timeout" | "not-callable" | "uncloneable" | "unmade" | "died" | "starved" | "unstoppable"; readonly message: string }

export interface TsRunnerOptions {
  /** Per-call budget: the time the call is given once it is at the head of the queue (time the machine withholds from the worker is not counted). */
  readonly timeoutMs: number
  /** How long (ms, default `DEFAULT_PATIENCE_MS`) the runner waits BEYOND a budget, by the clock on the wall, for a worker that was
   * not seen to use it: one the machine does not run, or whose module blocks without the processor (`Atomics.wait`). */
  readonly patienceMs?: number
  /** `per-call` recycles the worker after every call (module state never survives a call). */
  readonly isolation: "per-call" | "per-module"
  /** Budget for importing the module (default 60000 ms). */
  readonly loadTimeoutMs?: number
  /** The settle bound (ms, default `DEFAULT_SETTLE_MS`): how long a module's pending timers and I/O requests are
   * waited for after a call returned, so that a fault they raise is observed. See `TsRunner.faults` for the exact limit. */
  readonly settleMs?: number
  /** Observe the module's reads of the host clock (T-P6-60, H-18): the worker's `Date` reports `new Date()`, `Date()` and
   * `Date.now()`, and a call's outcome says whether it made one (`clockRead`). `Date` keeps its behaviour and its
   * identity for the module (`instanceof`, `d.constructor === Date`, subclasses). Absent: `Date` is the engine's own. */
  readonly observeClock?: boolean
  /** Files, by their real paths, of which the caller asks whether Node runs them as ES modules (`TsRunner.ranAsEs`, T-P6-626). Absent or empty: nobody asks,
   * and Node loads the module as it always does. */
  readonly watched?: readonly string[]
  /** The declarations that the arguments of the functions that are handed in mention ({@link declsOf}, T-P6-610). Absent: no call hands one in. */
  readonly handed?: readonly TsirTypeDecl[]
}

/** A fault the user's module raised that belongs to no call: an unhandled rejection or an uncaught exception
 * (for example a timer that throws after the call that armed it returned). `afterCall` is the id (0-based, in
 * the order calls were issued to this runner) of the last call whose reply preceded the fault, -1 if none did;
 * the fault was raised between that reply and the next one, which says when it came and not where from: a timer of one call
 * can fire while a later one runs. `call` says that (T-P6-604): the id of the call that raised it, or that left behind what did. */
export interface TsFault {
  readonly message: string
  readonly afterCall: number
  /** `null`: no call's. The module raised it while it loaded, or left behind then what did, or Node cannot tell (`originFlags`). Absent for a worker that died or was blocked between two calls: only `afterCall` is known of it. */
  readonly call?: number | null
  /** Present when nothing came: the worker was stopped in a later call, and what it held then went with it, a fault that was still to come too (T-P6-604).
   * What it held is of the calls from this one to `afterCall`. `call` is `null` and `undecided` is set. */
  readonly since?: number
  /** Present when nothing is known about the module: the runner gave up a settle at `patienceMs`, and the worker was not seen to
   * use its budget. A consumer reports it as a failure of the run (a harness error), never as something the module did. */
  readonly undecided?: true
}

export interface TsRunner {
  /** One outcome per call, in order. Never rejects, never throws; resolves within loadTimeoutMs + n·(timeoutMs + patienceMs), settles aside. */
  run(calls: readonly TsCall[]): Promise<TsOutcome[]>
  /** The first of `calls` that makes an object with the fields of the record `want`, else the first of those that give the most of these fields. Undefined
   * when none makes an object, or when they take longer than the budget of a call. They run one after the other in one worker. Never rejects. */
  find(calls: readonly ObjectCall[], want: unknown): Promise<FoundCall | NoneTried | undefined>
  /** Workers replaced after a fault (a timeout, a death). */
  readonly restarts: number
  /** Run Effect exports (`effect.ts`): one outcome per call, in order, in the same queue as `run`. Total like `run`. */
  runEffect(calls: readonly EffectCall[]): Promise<EffectOutcome[]>
  /** Faults that belong to no call, in arrival order (bounded: the first of each call, and 1000 in all). A call's outcome never depends on them.
   *
   * What is observable (the settle, T-RUN-03 review F1, F6, F7). A fault is observed when it is raised before its call's
   * reply, or by a timer, immediate or I/O request that the module still held when the call returned and that completes
   * within `settleMs` of that moment (time in which the machine did not run the worker is not counted): the deadline runs from the START of the settle, so a chain of timers whose total
   * exceeds `settleMs` is cut where the bound falls. A `per-call` worker settles after posting its reply; a `per-module`
   * worker settles when `settle()` is called, once, after the last call, and a fault raised after a call replied and
   * before the next one is placed after the first. NOT observable: a timer or request that completes later than
   * `settleMs`, something other than a timer that the module `unref()`s (a socket, a child process), and anything raised after `settle()`/`close()`.
   *
   * A call's outcome NEVER depends on its settle (F6): the worker posts the finished reply first and the runner holds it
   * until the settle ends. If the module's own timer exits the worker or blocks it during the settle, the call still
   * resolves to the held outcome (what it returned or threw) and the death or block is a fault here, placed after the
   * previous call like every fault raised while this call's worker settles. A `per-module` worker's single final settle
   * (`settle()`) is the runner's own call and has no outcome to keep: the same death or block there is the same fault
   * (F9), so a module that exits or spins from a timer after its last case fails the DRT gate in both isolations. A `per-module`
   * worker that dies or blocks while it is idle (after a reply, before the next call begins or `settle()`) is the same fault, placed after the
   * last reply (T-P6-196, T-P6-405): the caller may wait for something else, the oracle, before it settles. The call that was sent
   * meanwhile was not begun, and a fresh worker makes it. A block while an ASYNC call waits, in a worker where something was
   * pending before that call, can be the work of either: the call is made once more in a fresh worker with the same budget, and an answer
   * there makes the block a fault and is the call's outcome; no answer is the call's own timeout. A death there is always the call's `died`. */
  faults(): readonly TsFault[]
  /** Resolves when the module holds no pending timer or request, or `settleMs` after it was called: the faults it raised
   * by then are in `faults()`. A no-op for `per-call` (every call settled before its reply) and after `close`. Never rejects. */
  settle(): Promise<void>
  /** The largest number of timers or requests the module still held when a settle reached its bound (0: every settle ended
   * because nothing was pending; what Node does not list counts as one, T-P6-616). Those are the resources whose later fault is NOT observable. */
  pendingAtBound(): number
  /** Which of `TsRunnerOptions.watched` a worker has loaded as an ES module so far. */
  ranAsEs(): readonly string[]
  /** Those of which this Node does not say in which form it loads them, or whether it does. */
  mayHaveRunAsEs(): readonly string[]
  /** Pending calls resolve to `runner: died`; a `run` after `close` does the same without starting a worker. */
  close(): void
}

export const DEFAULT_LOAD_TIMEOUT_MS = 60000
/** The default patience (ms): what a healthy worker may lose to a busy machine, as `DEFAULT_LOAD_TIMEOUT_MS` is for an import. */
export const DEFAULT_PATIENCE_MS = 60000
/** Slack (ms) on top of the settle bound before the runner stops waiting for a worker that is blocked
 * (a spinning timer): the call's outcome is delivered, the worker is replaced and the block is a fault. */
export const SETTLE_SLACK_MS = 1000
const MAX_FAULT_LOG = 1000
/** The shortest wait (ms) before the runner asks again how much of its budget the worker was given. */
const RECHECK_MS = 10
/** The ledger the worker shares with the runner: what it was given in the running phase, which phase that is, how many timers and requests
 * the module held when the last call ended (`left`) and when the running async call began (`before`), since which call it has held something
 * (`since`), how many faults it has sent (`faults`), and, once a call is over, one more than the time (microseconds) it was given in all
 * (`total`; 0: it runs). */
const LEDGER = { offset: 0, phase: 1, left: 2, before: 3, total: 4, thread: 5, since: 6, faults: 7, length: 8 } as const
/** No phase has started on this worker. */
const NO_PHASE = -1
/** The two phases of a call: its run, and the settle a per-call worker adds after it. A `settle()` request (id < 0) has only the first. */
const runPhase = (id: number): number => 2 * id
const settlePhase = (id: number): number => 2 * id + 1

/** The worker: imports the module once, then runs calls in arrival order. It
 * classifies what only it can see before the structured clone erases it. */
const WORKER_SOURCE = `
const { workerData, parentPort } = require("node:worker_threads")
// Everything the worker needs after user code has run is captured here, before the module is imported: a call that patches a global (setImmediate, Promise, process.on, postMessage) must not change its own outcome.
const NativePromise = Promise
const defer = setImmediate
const post = parentPort.postMessage.bind(parentPort)
const onProcess = process.on.bind(process)
const resourcesOf = process.getActiveResourcesInfo.bind(process)
const { apply: callOf } = Reflect
const { then: thenOf } = Promise.prototype
const pause = setTimeout
const clock = performance.now.bind(performance)
const listenersOf = process.listeners.bind(process)
const { max, min, round } = Math
const store = Atomics.store
const toBig = BigInt
// In which form Node runs a file (T-P6-626). \`registerHooks\` came with Node 22.15: an older one says it of no file, and then each one asked about may be one.
if (workerData.watched.length > 0) {
  const { registerHooks, stripTypeScriptTypes } = require("node:module")
  const { fileURLToPath } = require("node:url")
  const { compileFunction } = require("node:vm")
  const watched = new Set(workerData.watched)
  // \`require\` of a file without a stated form: Node compiles it as a CommonJS module, and runs it as an ES module where that fails. So does this.
  const formOf = (path, { format, source }) => {
    if (format === "module" || format === "module-typescript") return "asEs"
    if (format === "commonjs" || format === "commonjs-typescript") return undefined
    if (source == null) return "maybeEs"
    let text
    try {
      text = typeof source === "string" ? source : new TextDecoder().decode(source)
      if (/\\.[cm]?tsx?$/.test(path)) text = stripTypeScriptTypes(text)
    } catch {
      return "maybeEs"
    }
    try {
      compileFunction(text, ["exports", "require", "module", "__filename", "__dirname"])
      return undefined
    } catch {
      return "asEs"
    }
  }
  if (registerHooks === undefined) post({ maybeEs: workerData.watched })
  else registerHooks({
    load(url, context, next) {
      const loaded = next(url, context)
      const path = url.startsWith("file:") ? fileURLToPath(url) : url
      const form = watched.has(path) ? formOf(path, loaded) : undefined
      if (form !== undefined) post({ [form]: [path] })
      return loaded
    },
  })
}
// Which call a fault comes from (T-P6-604): Node hands the store on to every timer, promise and request that a call leaves behind. Without the flag of
// \`originFlags\` it is not asked: Node 22 then runs code of its own at every promise, and an async recursion without end stops there and ends the worker.
const { AsyncLocalStorage } = require("node:async_hooks")
const origins = workerData.origins ? new AsyncLocalStorage() : null
const originOf = () => origins?.getStore()
const during = origins === null ? (_, act) => act() : origins.run.bind(origins)
const beatEvery = setInterval
const calm = clearInterval
const holdPort = parentPort.ref.bind(parentPort)
const leavePort = parentPort.unref.bind(parentPort)
// What the module started and does not hold the event loop with (T-P6-616): nothing in Node names it, and its throw would be gone with the worker. It is counted
// where it starts: \`unref()\` and \`refresh()\` of a timer, \`unref()\` of an immediate (Node itself calls it for \`AbortSignal.timeout\`), and \`Atomics.waitAsync\`.
const loose = new Map()
const [addLoose, dropLoose, eachLoose] = [loose.set, loose.delete, loose.forEach].map((method) => method.bind(loose))
const looseLeft = () => {
  let open = 0
  eachLoose((isOpen, made) => { if (isOpen()) open++; else dropLoose(made) })
  return open
}
// Puts a method in the place of \`holder[name]\`, and returns the one that was there: the worker's own timers take that one.
const replaced = (holder, name, by) => {
  const own = holder[name]
  const { [name]: value } = { [name](...args) { return by(own, this, args) } }
  Object.defineProperty(holder, name, { ...Object.getOwnPropertyDescriptor(holder, name), value })
  return own
}
const counted = (holder, name) => {
  const { hasRef } = holder
  return replaced(holder, name, (own, self, args) => {
    const made = callOf(own, self, args)
    addLoose(made, () => !made._destroyed && !callOf(hasRef, made, []))
    return made
  })
}
const [timer, immediate] = [pause(() => {}, 0), defer(() => {})]
const [letTimerGo, letImmediateGo] = [timer, immediate].map((made) => counted(Object.getPrototypeOf(made), "unref"))
counted(Object.getPrototypeOf(timer), "refresh")
calm(timer)
clearImmediate(immediate)
if (Atomics.waitAsync !== undefined) replaced(Atomics, "waitAsync", (own, self, args) => {
  const wait = callOf(own, self, args)
  if (wait.async) {
    addLoose(wait.value, () => true)
    callOf(thenOf, wait.value, [() => dropLoose(wait.value)])
  }
  return wait
})
// A timer of node:timers/promises that is made with \`ref: false\` never passes \`unref()\`. It is made with \`ref: true\`: then Node lists it, and since the
// port of the worker always holds the loop, the program sees no difference.
const promised = require("node:timers/promises")
const listed = (holder, name, at) => replaced(holder, name, (own, self, args) => {
  if (args[at]?.ref === false) args[at] = { __proto__: args[at], ref: true }
  return callOf(own, self, args)
})
listed(promised, "setTimeout", 2)
listed(promised, "setInterval", 2)
listed(Object.getPrototypeOf(promised.scheduler), "wait", 1)
require("node:module").syncBuiltinESMExports()
// The system's number of this thread, by which the runner can read its processor time when it does not answer (left-threads.ts). Linux has one.
try { store(workerData.ledger, ${LEDGER.thread}, toBig(require("node:fs").readlinkSync("/proc/thread-self").split("/").pop())) } catch {}
// The cache for what Node makes of the program's text (compile-cache.ts). The runner's first worker writes it when it has loaded: Node writes when a stopped
// worker is taken down, which can be while the last runner removes the directory, and that would leave it behind.
let keepCompiled = () => {}
try {
  const { enableCompileCache, flushCompileCache } = require("node:module")
  if (workerData.cache !== null) enableCompileCache(workerData.cache)
  if (workerData.cache !== null && workerData.first) keepCompiled = flushCompileCache
} catch {} // an older Node: every worker compiles for itself
const PLAIN = new Set([Object.prototype, Array.prototype, Map.prototype, Set.prototype, null])
// The Error constructor and the NativeErrors, by identity, read before user code runs (T-P6-06): a user class of the same name is not one.
const NATIVE_ERRORS = new Map(${JSON.stringify(NATIVE_ERROR_CONSTRUCTORS)}.map((name) => [globalThis[name], name]))
const dateProto = Date.prototype
const MAX_FACTS = 8
const MAX_NODES = 50000
const isView = ArrayBuffer.isView
function describe(failure) {
  try { return failure instanceof Error ? String(failure.message) : String(failure) } catch { return "an unprintable value" }
}
// Walks a value the clone is about to copy. Total on any value the program can
// build: a cycle is cut at the ancestor, a shared sub-structure is bounded by a
// node budget (a diamond of depth n has 2^n paths), and a sparse array stops
// after MAX_FACTS holes. A hostile value (a throwing trap or getter) makes it
// throw: the caller turns that into \`runner: uncloneable\`.
// \`state.isData\` (an Effect run only, T-P5-03c): an instance of a tagged data class is read as the record of its fields, not as an instance fact.
// Any other instance is reported, then entered like a plain object (T-P6-63): the comparison may drop the instance fact
// (an admitted record class, T-P6-49), and the facts inside it (an accessor, symbol keys, a hole, a nested instance) must
// still be seen. A typed array or DataView is not entered: the clone keeps it whole, and its indices hold numbers only.
function erasedIn(v, path, out, state) {
  if (state.depth > 64 || out.length > MAX_FACTS || state.nodes > MAX_NODES) return
  if (v === null || typeof v !== "object") return
  if (state.ancestors.has(v)) return
  state.nodes += 1
  state.ancestors.add(v)
  state.depth += 1
  try { visit(v, path, out, state) } finally { state.depth -= 1; state.ancestors.delete(v) }
}
function visit(v, path, out, state) {
  const proto = Object.getPrototypeOf(v)
  const data = !PLAIN.has(proto) && state.isData !== null && state.isData(v)
  if (!PLAIN.has(proto) && !data) {
    const ctor = proto && proto.constructor && proto.constructor.name
    // A \`Date\` too: the host knows where the type says it is one (T-P6-632). The clone keeps its time value and nothing that the program put on it.
    const name = proto === dateProto ? (Object.getOwnPropertyNames(v).length === 0 ? "Date" : "Date with own properties") : ctor === "Date" ? "a class named Date" : ctor || "an anonymous class"
    out.push({ path, what: "instance", detail: name })
    if (isView(v) || proto === dateProto) return
  }
  // A data instance's symbol keys are the runtime's own annotations (a failure's span), not data: its record is its string keys.
  if (!data && Object.getOwnPropertySymbols(v).length > 0) out.push({ path, what: "symbol-keys" })
  if (v instanceof Map) { let i = 0; for (const [k, x] of v) { erasedIn(k, path + "<key #" + i + ">", out, state); erasedIn(x, path + "<value #" + i + ">", out, state); i += 1 } return }
  if (v instanceof Set) { let i = 0; for (const x of v) { erasedIn(x, path + "{#" + i + "}", out, state); i += 1 } return }
  if (Array.isArray(v)) { for (let i = 0; i < v.length && out.length <= MAX_FACTS && state.nodes <= MAX_NODES; i += 1) { if (!(i in v)) out.push({ path: path + "[" + i + "]", what: "hole" }); else erasedIn(v[i], path + "[" + i + "]", out, state) } return }
  for (const key of Object.keys(v)) {
    const d = Object.getOwnPropertyDescriptor(v, key)
    if (d && (d.get || d.set)) { out.push({ path: path + "." + key, what: "accessor" }); continue }
    erasedIn(v[key], path + "." + key, out, state)
  }
}
const walk = (v, path, out, isData) => erasedIn(v, path, out, { depth: 0, nodes: 0, ancestors: new Set(), isData: isData || null })
// The nearest native constructor on the prototype chain and the instance's own keys beyond \`message\` and \`stack\` (T-P6-06): a
// subclass that adds nothing to the instance (\`class E extends TypeError {}\`) builds what its native base builds.
function errorInfo(e) {
  let ctor = "Error"
  let native = null
  let ownKeys = []
  try {
    let p = Object.getPrototypeOf(e)
    ctor = (p && p.constructor && p.constructor.name) || "Error"
    for (; p !== null && native === null; p = Object.getPrototypeOf(p)) {
      const own = Object.getOwnPropertyDescriptor(p, "constructor")
      if (own !== undefined && NATIVE_ERRORS.has(own.value)) native = NATIVE_ERRORS.get(own.value)
    }
    ownKeys = Reflect.ownKeys(e).filter((k) => k !== "message" && k !== "stack").map(String)
  } catch {}
  return { ctor, native, ownKeys, name: String(e.name), message: String(e.message) }
}
// A fault that belongs to no call is reported in band (D-06 A1): it travels on the same channel as the replies, so its position among them is fixed.
// At most so many of one call, and of those that belong to none, as a module may throw without end. It is no limit of the module: the faults of one
// function would hide those of every other (T-P6-604).
const MAX_FAULTS = 64
// No Map: the module can change its methods, and a fault would be gone without a word.
const faultsSent = { __proto__: null }
let allSent = 0
function reportFault(failure) {
  let call
  try { call = originOf() } catch {}
  const sent = (faultsSent[call] ?? 0) + 1
  if (sent > MAX_FAULTS) return
  faultsSent[call] = sent
  let fault = "a fault that cannot be described"
  try { fault = describe(failure).slice(0, 500) } catch {}
  // Before it is sent: a fault that is on its way when the runner stops this worker is one that nobody reads (T-P6-777).
  store(workerData.ledger, ${LEDGER.faults}, toBig(++allSent))
  try { post({ fault, call }) } catch {}
}
// A Node 22 without its start-up snapshot (Fedora builds it so; \`--no-node-snapshot\`) reports every uncaught throw of a worker twice, one report directly after the
// other (T-P6-604). A throw of our own, before the module is loaded, shows whether this one does. Then every second report is the same throw again: it is
// told by its place, since two throws may have the same value.
const TRIAL = {}
let trialReports = 0
let again = null // the throw whose second report is still to come
function reportThrow(failure) {
  if (failure === TRIAL) { trialReports += 1; return }
  const second = again !== null && Object.is(again.failure, failure)
  again = second || trialReports < 2 ? null : { failure }
  if (!second) reportFault(failure)
}
// User code can remove the handlers (process.removeAllListeners): they are put back after every call, before the yield that precedes its reply.
function ensureHandlers() {
  try {
    if (!listenersOf("unhandledRejection").includes(reportFault)) onProcess("unhandledRejection", reportFault)
    if (!listenersOf("uncaughtException").includes(reportThrow)) onProcess("uncaughtException", reportThrow)
  } catch {}
}
ensureHandlers()
process.nextTick(() => { throw TRIAL })
// The clock observer (T-P6-60): installed before the module is imported, so a \`const D = Date\` of the module is observed too.
let clockRead = false
if (workerData.observeClock === true) {
  const HostDate = Date
  const { construct, apply } = Reflect
  const hostNow = HostDate.now
  const observed = new Proxy(HostDate, {
    construct(target, args, newTarget) {
      if (args.length === 0) clockRead = true
      return construct(target, args, newTarget)
    },
    // \`Date(…)\` without \`new\` is the current time as a string, whatever its arguments (ECMA-262 §21.4.2.1 step 1).
    apply(target, self, args) { clockRead = true; return apply(target, self, args) },
  })
  const hidden = { writable: true, enumerable: false, configurable: true }
  Object.defineProperty(HostDate, "now", { ...hidden, value: { now() { clockRead = true; return hostNow() } }.now })
  Object.defineProperty(HostDate.prototype, "constructor", { ...hidden, value: observed })
  Object.defineProperty(globalThis, "Date", { ...hidden, value: observed })
}
// What the worker was given since the phase began (T-P6-281), in microseconds: the processor time it used, and the time it waited while it could run. The
// worker looks at its clocks at least every BEAT_MS while it waits, so a longer gap in which it used no processor is time the machine withheld:
// of such a gap only MAX_GAP counts. The host reads its part from the ledger: \`offset\` plus the thread's processor time now is what the worker was
// given up to now, also while the worker loops and can answer nothing. One number, so that a reading is never half of an update.
const BEAT_MS = 10
const MAX_GAP = 2 * BEAT_MS * 1000
const cpuClock = (() => { try { process.threadCpuUsage(); return process.threadCpuUsage.bind(process) } catch { return null } })()
const cpuNow = () => { const used = cpuClock(); return used.user + used.system }
let given = 0
let seenAt = 0
let seenCpu = 0
const publish = () => { store(workerData.ledger, ${LEDGER.offset}, toBig(round(given - seenCpu))) }
function beginPhase(phase) {
  given = 0
  seenAt = clock()
  if (cpuClock !== null) {
    seenCpu = cpuNow()
    publish()
  }
  store(workerData.ledger, ${LEDGER.total}, 0n)
  store(workerData.ledger, ${LEDGER.phase}, toBig(phase))
}
function credit() {
  const now = clock()
  const gap = (now - seenAt) * 1000
  seenAt = now
  if (cpuClock === null) { given += gap; return } // an older Node: the clock on the wall is the only measure
  const cpu = cpuNow()
  given += max(cpu - seenCpu, min(gap, MAX_GAP))
  seenCpu = cpu
  publish()
}
// The call is over: what it was given, once and for all (T-P6-408). The host judges it by this number, whether it asks before the reply has arrived or reads
// the reply late, so that it makes no difference how long the host itself was kept waiting.
function endPhase() {
  if (cpuClock === null) return undefined
  credit()
  const total = round(given)
  store(workerData.ledger, ${LEDGER.total}, toBig(total + 1))
  return total
}
// While a call waits the thread uses no processor: the beat counts that time. Unref'd: it holds nothing open, and no settle sees it.
callOf(letTimerGo, beatEvery(credit, BEAT_MS), [])
// The settle (T-RUN-03 review F1): after the user's code returned, wait until the worker holds no pending timer, immediate or I/O request, or until it was given \`ms\` (the beat counts, so to within BEAT_MS). A fault raised by anything armed in time is then reported before the reply, not lost with the worker. It looks at what is armed, not at the clock: only a timer within the poll granularity of the bound is scheduling-dependent.
// The worker's own port (the one the calls arrive on) is always held and is not the module's.
const pending = () => resourcesOf().filter((kind) => kind !== "MessagePort").length + looseLeft()
// Whether nothing at all keeps the event loop going (T-P6-616). The list above does not name each thing that does: \`crypto.pbkdf2\`, \`crypto.subtle\`, \`zlib.gzip\`, an
// open MessageChannel. So the worker lets go of its own port, and Node says \`beforeExit\` when nothing else is left; the port is taken back there, and the worker
// goes on. When something is left, the loop makes another round: an immediate that is queued by another one runs one round later. None of them holds
// the loop, and no clock decides; the interval (and before it the beat) only wakes a loop that waits.
let word = null
const emitOf = process.emit
// The listeners of the module for \`beforeExit\` do not run for this question.
process.emit = function emit(...args) {
  if (args[0] !== "beforeExit" || word === null) return callOf(emitOf, this, args)
  const say = word
  word = null
  holdPort()
  // Counted here and not a turn later (T-P6-777): the loop is empty now, so when no loose timer is left either, no code of the module can run any more. A
  // callback that ran while the loop was asked may have left one, and that one may start something new before the answer arrives.
  // The answer is not given from here: a second question in this very moment would end the worker.
  defer(say, pending())
  return true
}
const idle = () => new NativePromise((resolve) => {
  let wake
  word = (left) => { calm(wake); resolve(left) }
  const round = (more) => callOf(letImmediateGo, defer(() => {
    if (word === null) return
    wake ??= callOf(letTimerGo, beatEvery(() => {}, 1), [])
    if (more > 0) return round(more - 1)
    const say = word
    word = null
    holdPort()
    say(1)
  }), [])
  round(2)
  leavePort()
})
// How much is open: 0 only when nothing is.
const openNow = async () => pending() || await idle()
async function settle(ms) {
  for (;;) {
    ensureHandlers() // user timers may remove them (process.removeAllListeners) while the worker settles
    await new NativePromise((resolve) => defer(resolve))
    const held = await openNow()
    if (held === 0) return 0
    if (given >= ms * 1000) return held
    await new NativePromise((resolve) => pause(resolve, 1))
  }
}
const protoOf = Object.getPrototypeOf
const hasOwn = Object.hasOwn
const describeOwn = Object.getOwnPropertyDescriptor
const noObject = Object.prototype
// The number of the answer of a function that is handed in, by its arguments (handed.ts). It is loaded before the module.
let handedOver
let ANSWERS
const SHOWN_CALLS = 4
const other = { number: (x) => x + 1, string: (x) => x + "!", boolean: (x) => !x }
// The function that gives these answers. What it writes, it writes after it has read its arguments.
const functionOf = ({ param, arity, takes, optional, writes }, answers, also, got, misfits) => optional && answers === undefined ? undefined : (...given) => {
  let answer = answers
  if (takes !== null) {
    const call = handedOver(takes, arity === null, answers[ANSWERS], given)
    const turn = also === "read-more" && arity !== null && given.length > arity ? 1 : 0
    answer = answers[(call.answer + turn) % ANSWERS]
    if (got.length < SHOWN_CALLS) got.push("$arg" + param + "(" + call.shown + ")")
    for (const detail of call.misfits) if (misfits.length < MAX_FACTS) misfits.push({ path: "$arg" + param, what: "misfit", detail })
  }
  if (also === "write") for (const { arg, field } of writes) {
    if (field === undefined) given[arg].length = 0
    else if (given[arg][field] !== undefined) given[arg][field] = other[typeof given[arg][field]](given[arg][field])
  }
  return answer
}
// What an object holds, to its end: how much, its own keys and their values, and the entries of a map or a set, then the same of each object among
// them. Nothing of the object is called. Undefined for one that is too large.
const { ownKeys } = Reflect
const entriesOf = Map.prototype.forEach
const membersOf = Set.prototype.forEach
const timeOf = Date.prototype.getTime
const pictureOf = (root) => {
  const met = new Set([root])
  const picture = []
  const say = (path, value) => {
    if (value !== null && typeof value === "object" && !met.has(value)) { met.add(value); left.push([path, value]) }
    picture.push([path, value])
  }
  const left = [["", root]]
  for (let next = left.pop(); next !== undefined; next = left.pop()) {
    const [path, object] = next
    if (picture.length > MAX_NODES) return undefined
    const size = [path + "<size>", 0]
    const first = picture.push(size)
    for (const key of ownKeys(object)) {
      const own = describeOwn(object, key)
      say(path + "." + String(key), "value" in own ? own.value : own.get)
    }
    if (object instanceof Map) entriesOf.call(object, (value, key) => { say(path + "<key>", key); say(path + "<value>", value) })
    if (object instanceof Set) membersOf.call(object, (value) => say(path + "<member>", value))
    if (object instanceof Date) say(path + "<time>", timeOf.call(object))
    size[1] = picture.length - first
  }
  return picture
}
// Where two pictures of one object first differ. They have the same rows up to there: a size stands before what it counts. One that is too large only
// after the call has grown.
const changedAt = (before, after) => {
  if (after === undefined) return "<size>"
  const at = before.findIndex(([path, value], i) => after[i][0] !== path || !Object.is(after[i][1], value))
  return at < 0 ? undefined : before[at][0]
}
const argumentsOf = (call, got, misfits) => {
  if (call.callbacks === undefined) return call.args
  const args = [...call.args]
  for (const plan of call.callbacks) args[plan.param] = functionOf(plan, args[plan.param], call.callbacksAlso, got, misfits)
  return args
}
const spreadLast = (args) => { const last = args[args.length - 1]; return Array.isArray(last) ? [...args.slice(0, -1), ...last] : args }
// An object of the class with the fields of the record. A key that the record does not have is left out.
const filledOf = (C, keys, record) => {
  const object = Object.create(C.prototype)
  for (const key of keys) if (hasOwn(record, key)) Object.defineProperty(object, key, { value: record[key], writable: true, enumerable: true, configurable: true })
  return object
}
// Whether \`value\` has the content of \`want\`, a value that was copied into this worker: the same keys with the same values, to the end of \`want\`. A key
// with \`undefined\` counts as one that is not there. The prototype is not looked at: a class made one of them.
const isLike = (value, want) => {
  if (Object.is(value, want)) return true
  if (value === null || want === null || typeof value !== "object" || typeof want !== "object") return false
  if (Array.isArray(value) !== Array.isArray(want) || (Array.isArray(want) && value.length !== want.length)) return false
  for (const Kind of [Map, Set]) {
    if (value instanceof Kind !== want instanceof Kind) return false
    if (want instanceof Kind) return isLike([...value], [...want])
  }
  return [...new Set([...Object.keys(value), ...Object.keys(want)])].every((key) => isLike(value[key], want[key]))
}
class Unmade extends Error {}
// The instances of classes in an object that a call made: what the clone drops of them is known.
const noteInstances = (value, ours) => {
  if (value === null || typeof value !== "object" || ours.has(value)) return
  ours.add(value)
  for (const part of value instanceof Map ? [...value].flat() : value instanceof Set ? value : Object.values(value)) noteInstances(part, ours)
}
const objectOf = async (call, ours) => {
  const args = [...call.args]
  await makeObjects(args, call.objects ?? [], ours)
  const target = exportOf(exportsOf(await import(call.moduleUrl), call.moduleUrl), { exportName: call.exportName })
  if (typeof target !== "function") throw new Unmade(call.exportName + " is not a function")
  const object = target(...(call.rest === true ? spreadLast(args) : args))
  noteInstances(object, ours)
  return object
}
const makeObjects = async (args, objects, ours) => {
  for (const { path, call } of objects) {
    const holder = path.slice(0, -1).reduce((at, key) => at[key], args)
    const key = path[path.length - 1]
    const object = await objectOf(call, ours)
    if (!isLike(object, holder[key])) throw new Unmade(call.exportName + " gave another object")
    holder[key] = object
  }
}
const findCall = async ({ calls, want }) => {
  let best
  for (const [at, call] of calls.entries()) {
    try {
      const value = structuredClone(await objectOf(call, new Set()))
      if (value === null || typeof value !== "object") continue
      if (isLike(value, want)) return { at, value, exact: true }
      const same = Object.keys(want).filter((key) => isLike(value[key], want[key])).length
      if (best === undefined || same > best.same) best = { at, value, exact: false, same }
    } catch {}
  }
  return best
}
// The exports as the program has them. Of what TypeScript writes as CommonJS, Node gives the object of the exports as \`default\`, and the names beside it are
// copies from the load, so a later write of an export would not show (T-P6-627). An ES module that hands such an object on looks the same, so Node is asked.
const exportsOf = (m, url) => {
  if (m.__esModule !== true || m.default?.__esModule !== true) return m
  const file = require("node:fs").realpathSync(require("node:url").fileURLToPath(url))
  return require.cache[file]?.exports === m.default ? m.default : m
}
// What a call calls: an export, or a member of an exported class (T-P6-610). Undefined for a member that is not there, or that needs an object and has none.
// \`watch\` is given the object of a member before the member runs.
function exportOf(mod, call, watch) {
  const dot = call.exportName.indexOf(".")
  if (dot < 0) return mod[call.exportName]
  const name = call.exportName.slice(0, dot)
  const key = call.exportName.slice(dot + 1)
  const C = typeof mod[name] === "function" ? mod[name] : typeof mod.default === "function" && mod.default.name === name ? mod.default : undefined
  if (C === undefined) return undefined
  if (key === "constructor") return (...args) => new C(...args)
  let home = C.prototype
  while (home !== null && !hasOwn(home, key)) home = protoOf(home)
  const ofObject = home !== null && home !== noObject
  if (call.onObject === true) return !ofObject ? undefined : describeOwn(home, key).get !== undefined ? (object) => object[key] : (object, ...args) => object[key](...args)
  const { made } = call
  if (made === undefined) return typeof C[key] !== "function" ? undefined : (...args) => C[key](...args)
  const make = (args) => watch(made.filled !== undefined ? filledOf(C, made.filled, args[0]) : new C(...(made.rest === true ? spreadLast(args) : args)))
  // A static method whose first parameter is an object of its class.
  if (!ofObject) return typeof C[key] !== "function" ? undefined : (...args) => C[key](make(args.slice(0, made.args)), ...args.slice(made.args))
  const reads = describeOwn(home, key).get !== undefined
  return (...args) => {
    const object = make(args.slice(0, made.args))
    return reads ? object[key] : object[key](...args.slice(made.args))
  }
}
${EFFECT_WORKER_SOURCE}
let mod
let loadError = null
// The first call after which the worker has held something without a break: what it holds is of that call or of a later one. \`null\`: it holds nothing.
let heldSince = null
const noteHeld = (since, count) => {
  heldSince = since
  if (since !== null) store(workerData.ledger, ${LEDGER.since}, toBig(since))
  store(workerData.ledger, ${LEDGER.left}, toBig(count))
}
/** After the reply to \`call\` is made: what is open then is of this call or of an earlier one, until nothing is. */
async function look(call) {
  const count = await openNow()
  if (count === 0) noteHeld(null, 0)
  else noteHeld(heldSince ?? call.id, count)
}
const queue = []
let busy = false
// The arguments with each object of \`disguised\` as a function, a list or a text that has its fields, and the way back (T-P6-843). What holds such an object
// is made anew around it, so the arguments of the reply stay as they came. \`plain\` gives for a value of the call the one with the objects themselves.
function disguise(args, disguised) {
  const kinds = new Map(disguised.map(({ of, as }) => [of, as]))
  const real = new Map()
  const isPlainObject = (v) => Object.getPrototypeOf(v) === Object.prototype
  const holds = (v) => v !== null && typeof v === "object" && (Array.isArray(v) || v instanceof Map || v instanceof Set || isPlainObject(v))
  // An object that a constructor of the module has made holds what it was given. One with a slot of its own (a Date, a Promise) is no such object.
  const isInstance = (v) => v !== null && typeof v === "object" && !holds(v) && Object.prototype.toString.call(v) === "[object Object]"
  const partsOf = (v) => (v instanceof Map ? [...v].flat() : v instanceof Set ? [...v] : Object.values(Object.getOwnPropertyDescriptors(v)).flatMap((d) => ("value" in d ? [d.value] : [])))
  // Each holder is made before its parts, so one that holds itself does so again.
  const copier = (known, standing, enters) => {
    const copy = (v) => {
      if (known.has(v)) return known.get(v)
      if (!enters(v)) return v
      const made = standing(v)
      known.set(v, made)
      if (made instanceof Map) for (const [k, x] of v) made.set(copy(k), copy(x))
      else if (made instanceof Set) for (const x of v) made.add(copy(x))
      else if (isInstance(v)) for (const [k, d] of Object.entries(Object.getOwnPropertyDescriptors(v))) Object.defineProperty(made, k, "value" in d ? { ...d, value: copy(d.value) } : d)
      else if (typeof made !== "string") {
        // The \`length\` of a list stands already: the list is filled up to it, since no list of a caller has an empty place.
        for (const [k, x] of Object.entries(v)) if (k === "length" && Array.isArray(made)) while (made.length < x) made.push(undefined)
        else Object.defineProperty(made, k, { value: copy(x), writable: true, enumerable: true, configurable: true })
        if (Array.isArray(v)) made.length = v.length
      }
      return made
    }
    return copy
  }
  const like = (v) => (Array.isArray(v) ? [] : v instanceof Map ? new Map() : v instanceof Set ? new Set() : Object.create(Object.getPrototypeOf(v)))
  const given = copier(new Map(), (v) => {
    const as = kinds.get(v)
    const stands = as === undefined ? like(v) : as === "text" ? "x".repeat(v.length) : as === "function" ? () => undefined : []
    if (as !== undefined && as !== "text") real.set(stands, v)
    return stands
  }, holds)
  // A value that holds none of them stays the very value that the call gave.
  const reaches = (v) => {
    const met = new Set([v])
    for (const x of met) {
      if (real.has(x)) return true
      if (holds(x) || isInstance(x)) for (const part of partsOf(x)) met.add(part)
    }
    return false
  }
  const plain = (v) => (reaches(v) ? copier(new Map(real), like, (x) => holds(x) || isInstance(x))(v) : v)
  return { args: args.map(given), plain }
}
async function drain() {
  if (busy) return
  busy = true
  while (queue.length > 0) {
    const call = queue.shift()
    // Before the phase: the host reads it for a call that has begun. Only an async call can be interrupted by a timer that was left behind.
    if (call.async || call.services !== undefined || call.objects !== undefined || call.kind === "find") store(workerData.ledger, ${LEDGER.before}, toBig(max(pending(), heldSince === null ? 0 : 1)))
    // Nothing is held now: a fault that is sent from here on is of this call or of a later one, and when nobody reads it, no call before this one is meant (T-P6-777).
    if (heldSince === null && call.id >= 0) store(workerData.ledger, ${LEDGER.since}, toBig(call.id))
    beginPhase(call.phase)
    let reply
    if (loadError !== null) {
      reply = { id: call.id, runner: "load", message: loadError }
    } else if (call.kind === "settle") {
      reply = { id: call.id, ok: true, value: undefined, args: [], erased: [] }
    } else if (call.kind === "find") {
      reply = { id: call.id, ok: true, value: await during(call.id, () => findCall(call)), args: [], erased: [] }
    } else if (call.services !== undefined) {
      try {
        reply = { id: call.id, ...(await during(call.id, () => effectCall(mod, call))) }
      } catch (hostile) {
        reply = isStackOverflow(hostile) ? { id: call.id, stack: true } : { id: call.id, runner: "uncloneable", message: "the value cannot be inspected: " + describe(hostile) }
      }
    } else {
      let outcome
      clockRead = false
      const got = []
      const erased = []
      let object, before
      const ours = new Set()
      let isMade = call.objects === undefined
      const disguised = call.disguised === undefined ? undefined : disguise(call.args, call.disguised)
      try {
        if (!isMade) await during(call.id, () => makeObjects(call.args, call.objects, ours))
        for (const { of, names, value } of call.hidden ?? []) for (const name of names) Object.defineProperty(of, name, { value, writable: true, enumerable: false, configurable: true })
        isMade = true
        try {
          const target = exportOf(mod, call, (made) => { before = pictureOf(made); return object = made })
          if (call.kind === "constant") outcome = { ok: true, value: target }
          else if (typeof target !== "function") outcome = { runner: "not-callable", message: "export " + JSON.stringify(call.exportName) + " is not a function" }
          else {
            // A rest call spreads its list (T-CHK-25); an ill-typed case's placeholder (not a list) is passed as it is.
            const args = argumentsOf(disguised === undefined ? call : { ...call, args: disguised.args }, got, erased)
            const r = during(call.id, () => target(...(call.rest === true ? spreadLast(args) : args)))
            outcome = { ok: true, value: call.async ? await r : r }
          }
        } catch (thrown) {
          if (isStackOverflow(thrown)) outcome = { stack: true }
          else if (thrown instanceof Error) outcome = { ok: false, error: errorInfo(thrown) }
          else outcome = { ok: false, value: thrown }
        }
        if (disguised !== undefined && "value" in outcome) outcome.value = disguised.plain(outcome.value)
        if (clockRead) outcome.clockRead = true
        if (call.drops === true && outcome.ok === true && outcome.value !== undefined) outcome = { ...outcome, value: undefined, dropped: true }
        const written = before === undefined ? undefined : changedAt(before, pictureOf(object))
        if (written !== undefined) erased.push({ path: "$self", what: "written", detail: written })
        if (outcome.ok === true || (outcome.ok === false && outcome.error === undefined)) walk(outcome.value, outcome.ok ? "$" : "$<thrown>", erased, (v) => ours.has(v))
        call.args.forEach((a, i) => walk(a, "$arg" + i, erased, (v) => ours.has(v)))
        reply = { id: call.id, ...outcome, args: call.args, erased, ...(got.length === 0 ? {} : { got }) }
      } catch (hostile) {
        // A value whose traps or getters throw (a Proxy, an Error with a throwing name): it cannot be described, so it cannot be carried. The worker, and its module state, survive.
        reply = !isMade ? { id: call.id, runner: "unmade", message: describe(hostile) } : isStackOverflow(hostile) ? { id: call.id, stack: true } : { id: call.id, runner: "uncloneable", message: "the value cannot be inspected: " + describe(hostile) }
      }
    }
    // One macrotask before the end of the call: a rejection raised by this call's synchronous or microtask part is reported (as a fault) before it, so the position of the fault among the replies does not depend on thread scheduling.
    // A per-call worker ends with its reply, so it settles first (workerData.settleMs); a per-module worker settles on request, once, after its last call (a \`settle\` call).
    // The outcome of a call never depends on its own settle (T-RUN-03 review F6): a per-call worker posts the finished reply FIRST, marked \`held\`, then settles, then posts \`settled\`; whatever the module's timers do while it settles (exit, spin, throw) cannot destroy the reply, which the runner already holds.
    // The macrotask is part of that: what the module queued with setImmediate runs before it. So a per-module worker does the same when the module holds something (T-P6-405), and settles for that one macrotask only.
    const kept = pending()
    // The list of Node says at once what a call left, but not all of it: \`look\` asks when the reply is safe.
    if (kept > 0) noteHeld(heldSince ?? call.id, kept)
    const holds = call.kind !== "settle" && (workerData.settleMs > 0 || heldSince !== null)
    ensureHandlers()
    const send = (message) => {
      try {
        post(message)
      } catch (failure) {
        // A value that is too deep to be copied is a limit of the engine, as a stack that the program itself exhausts (T-P6-598).
        const why = isStackOverflow(failure) ? { stack: true } : { runner: "uncloneable", message: describe(failure) }
        post({ id: call.id, ...why, held: message.held, given: message.given })
      }
    }
    if (call.kind !== "settle") reply = { ...reply, given: endPhase() }
    if (holds) {
      send({ ...reply, held: true })
      beginPhase(call.settlePhase)
      await new NativePromise((resolve) => defer(resolve))
      const left = workerData.settleMs > 0 ? await settle(workerData.settleMs) : await look(call)
      ensureHandlers()
      post({ id: call.id, settled: true, pending: left })
      continue
    }
    if (call.kind === "settle") await new NativePromise((resolve) => defer(resolve))
    else await look(call) // the first that leaves something unlisted: only that itself can end the worker before the reply is sent, and then this call says that it died
    if (call.kind === "settle") {
      const left = await settle(call.settleMs)
      if (left === 0) noteHeld(null, 0)
      ensureHandlers() // the module's own timers may have removed them again while it settled
      await new NativePromise((resolve) => defer(resolve))
      send({ ...reply, pending: left })
    } else send(reply)
  }
  busy = false
}
parentPort.on("message", (call) => { queue.push(call); void drain() })
// Arguments that Node copied and cannot read here, which happens when the runner's own thread has more stack: it has sent one call and waits for this one.
parentPort.on("messageerror", () => { post({ unread: true }) })
// The import begins with a message, as a call does. The trial above makes Node finish what was queued from a setImmediate, and a module loaded from
// there would have its own immediates run after the first call and not before it.
const begins = new MessageChannel()
begins.port1.once("message", () => {
  begins.port1.close()
  import(workerData.moduleUrl).then(
    (m) => { mod = exportsOf(m, workerData.moduleUrl); ensureHandlers(); post({ ready: true }); try { keepCompiled() } catch {} },
    (failure) => { loadError = "cannot load module: " + describe(failure); ensureHandlers(); post({ ready: true }) },
  )
})
const begin = () => begins.port2.postMessage(null)
const { handed } = workerData
if (handed === undefined) begin()
else import(handed.url).then((m) => { handedOver = m.handedOver(handed.decls); ANSWERS = m.ANSWERS; begin() }, (failure) => { loadError = "cannot load " + handed.url + ": " + describe(failure); ensureHandlers(); post({ ready: true }) })
`

interface WorkerReply {
  readonly id?: number
  readonly fault?: string
  /** The call that a `fault` comes from. */
  readonly call?: number
  readonly ready?: boolean
  /** Files that this worker runs as ES modules (`TsRunnerOptions.watched`). */
  readonly asEs?: readonly string[]
  /** Files that it may run as such. */
  readonly maybeEs?: readonly string[]
  /** The call that was sent could not be read: its arguments are too deep. */
  readonly unread?: boolean
  readonly runner?: "load" | "not-callable" | "uncloneable" | "unmade" | "not-effect" | "async-effect" | "effect-runtime"
  readonly message?: string
  readonly stack?: boolean
  readonly error?: JsErrorInfo
  readonly ok?: boolean
  readonly value?: unknown
  readonly args?: readonly unknown[]
  readonly erased?: readonly Erased[]
  readonly clockRead?: boolean
  readonly got?: readonly string[]
  readonly dropped?: boolean
  /** An Effect run's Exit (T-P5-03c), its further reasons and its recorded port calls. */
  readonly exit?: EffectExit
  readonly others?: number
  readonly portCalls?: readonly PortCall[]
  /** A per-call worker's finished reply, posted before its settle: the runner holds it until \`settled\`. */
  readonly held?: boolean
  readonly settled?: boolean
  /** Resources (timers, requests) the module still held at the settle bound. */
  readonly pending?: number
  /** The time (microseconds) the call was given, from its start to its end. */
  readonly given?: number
}

/** The runner's own request to a per-module worker: settle, then reply (it consumes no call id and settles no call). */
interface SettleCall {
  readonly kind: "settle"
  readonly settleMs: number
  readonly timeoutMs: number
}

/** `TsRunner.find`. */
interface FindCall {
  readonly kind: "find"
  readonly calls: readonly ObjectCall[]
  readonly want: unknown
  readonly timeoutMs?: undefined
}

/** What a queued call settles to: a `run` call never yields an `EffectOutcome`'s `exit` or Effect causes, and a `runEffect` call never a `returned`. */
type AnyOutcome = TsOutcome | EffectOutcome

interface QueuedCall {
  readonly id: number
  readonly call: TsCall | EffectCall | FindCall | SettleCall
  readonly done: (r: AnyOutcome) => void
}

/** The deadline of the head call or of its settle: what the worker is given, and when the runner stops waiting for it. */
interface Watch {
  readonly phase: number
  readonly budget: number
  /** What the worker was doing, for the text of the second limit. */
  readonly what: "the call" | "the settle after a call returned"
  /** The worker's processor time when the runner first looked, for a phase the worker has not started by then. */
  base: number | null
}

/** The part of the worker's interface that a Node before 24.6 does not have. */
interface CpuReading {
  cpuUsage?(): Promise<{ readonly user: number; readonly system: number }>
}

const budgetOf = (budget: number | (() => number)): number => (typeof budget === "function" ? budget() : budget)

/** Whether other code of the module can run between the start of the call and its end. */
const canBeInterrupted = (call: QueuedCall["call"]): boolean => "services" in call || ("async" in call && call.async) || "objects" in call || ("kind" in call && call.kind === "find")

const messageOf = (failure: unknown): string => (failure instanceof Error ? failure.message : String(failure))

/** Map one worker reply to an outcome; a malformed reply is a `died`, never a throw. */
function outcomeOf(reply: WorkerReply): AnyOutcome {
  if (reply.runner !== undefined) return { k: "runner", cause: reply.runner, message: reply.message ?? "unknown runner error" }
  const clock: ClockFact = reply.clockRead === true ? { clockRead: true } : {}
  if (reply.stack === true) return { k: "stack", ...clock }
  const argsAfter = reply.args ?? []
  const erased = reply.erased ?? []
  if (reply.exit !== undefined) return { k: "exit", exit: reply.exit, others: reply.others ?? 0, portCalls: reply.portCalls ?? [], argsAfter, erased }
  const got = reply.got === undefined ? {} : { got: reply.got }
  if (reply.ok === true) return { k: "returned", value: reply.value, argsAfter, erased, ...got, ...clock, ...(reply.dropped === true ? { dropped: true } : {}) }
  if (reply.error !== undefined) return { k: "threw", thrown: { k: "error", error: reply.error }, argsAfter, erased, ...got, ...clock }
  if (reply.ok === false) return { k: "threw", thrown: { k: "value", value: reply.value }, argsAfter, erased, ...got, ...clock }
  return { k: "runner", cause: "died", message: "the worker sent a reply the runner does not know" }
}

class Runner implements TsRunner {
  restarts = 0
  private readonly faultLog: TsFault[] = []
  /** The calls of which a fault is kept; `null` and `undefined` stand for those of no call. */
  private readonly faulty = new Set<number | null | undefined>()
  private lastReplied = -1
  private worker: Worker | null = null
  private ready = false
  /** Whether this worker has answered a call. */
  private served = false
  /** How many faults of the running worker were read. */
  private faultsRead = 0
  private generation = 0
  private nextId = 0
  private closed = false
  private readonly queue: QueuedCall[] = []
  /** The load limit while the module loads, then the end of the patience for the running phase. */
  private timer: ReturnType<typeof setTimeout> | null = null
  /** When the runner next asks what the worker was given. */
  private check: ReturnType<typeof setTimeout> | null = null

  private readonly moduleUrl: string
  private readonly timeoutMs: number
  private readonly loadTimeoutMs: number
  private readonly perCall: boolean
  private readonly settleMs: number
  private readonly patienceMs: number
  private readonly observeClock: boolean
  private readonly handed: { readonly handed?: { readonly url: string; readonly decls: readonly TsirTypeDecl[] } }
  private readonly watched: readonly string[]
  private readonly asEs = new Set<string>()
  private readonly maybeEs = new Set<string>()
  private nextSettleId = -1
  /** The finished outcome of the head call of a per-call worker, waiting for the end of its settle (F6). */
  private held: AnyOutcome | null = null
  /** The head call is made once more, because this outcome may be the work of a timer that was there before it (`fault`). */
  private suspect: AnyOutcome | null = null
  /** Whether the log has a fault of no known call that this worker left: it already says that nobody's agreement counts. */
  private told = false
  /** Whether the last answer was that of a settle: what the module still holds has been waited for, up to the bound. */
  private waited = false
  private maxPending = 0
  private watch: Watch | null = null
  private ledger: BigInt64Array = new BigInt64Array(LEDGER.length)

  constructor(modulePath: string, options: TsRunnerOptions) {
    this.moduleUrl = pathToFileURL(isAbsolute(modulePath) ? modulePath : resolve(modulePath)).href
    this.timeoutMs = options.timeoutMs
    this.loadTimeoutMs = options.loadTimeoutMs ?? DEFAULT_LOAD_TIMEOUT_MS
    this.perCall = options.isolation === "per-call"
    this.settleMs = options.settleMs ?? DEFAULT_SETTLE_MS
    this.patienceMs = options.patienceMs ?? DEFAULT_PATIENCE_MS
    this.observeClock = options.observeClock === true
    this.watched = options.watched ?? []
    this.handed = options.handed === undefined ? {} : { handed: { url: new URL("./handed.ts", import.meta.url).href, decls: options.handed } }
  }

  ranAsEs(): readonly string[] {
    return [...this.asEs]
  }

  mayHaveRunAsEs(): readonly string[] {
    return [...this.maybeEs]
  }

  faults(): readonly TsFault[] {
    return [...this.faultLog]
  }

  /** Run `f` for the worker of generation `gen`; anything it throws is a death of that worker, never an uncaught exception. */
  private guarded(gen: number, f: () => void): void {
    try {
      f()
    } catch (failure) {
      try {
        if (gen === this.generation) this.fault({ k: "runner", cause: "died", message: `runner failure: ${messageOf(failure)}` })
      } catch {
        // Nothing further can be done: the next run() starts a fresh worker.
      }
    }
  }

  /** Starts a worker, when none of this module is left that was stopped at its work and goes on. */
  private start(): void {
    const gen = ++this.generation
    this.ready = false
    const ended = whenEnded(this.moduleUrl, this.patienceMs)
    if (ended === null) this.begin(gen)
    else void ended.then((what) => this.guarded(gen, () => {
      if (gen !== this.generation) return
      if (what === null) this.begin(gen)
      else this.failAll({ k: "runner", cause: "unstoppable", message: `not run: ${what} goes on in a thread that did not end within ${this.patienceMs} ms after it was stopped, and nothing more of the module is started beside it` })
    }))
  }

  private begin(gen: number): void {
    this.served = false
    this.faultsRead = 0
    this.ledger = new BigInt64Array(new SharedArrayBuffer(LEDGER.length * BigInt64Array.BYTES_PER_ELEMENT))
    this.ledger[LEDGER.phase] = BigInt(NO_PHASE)
    let worker: Worker
    const start = (flags: readonly string[] | null): Worker => new Worker(WORKER_SOURCE, { eval: true, ...(flags === null || flags.length === 0 ? {} : { execArgv: [...self.execArgv, ...flags] }), workerData: { origins: flags !== null, moduleUrl: this.moduleUrl, cache: holdCompileCache(this), first: gen === 1, settleMs: this.perCall ? this.settleMs : 0, observeClock: this.observeClock, watched: this.watched, ledger: this.ledger, ...this.handed } })
    try {
      try {
        worker = start(originFlags())
      } catch (failure) {
        // An option of this process that only a process may have (`--max-old-space-size`): a worker then has either all of ours or the flag.
        if ((failure as { readonly code?: unknown } | null)?.code !== "ERR_WORKER_INVALID_EXEC_ARGV") throw failure
        worker = start(null)
      }
    } catch (failure) {
      this.worker = null
      this.failAll({ k: "runner", cause: "died", message: `cannot start the worker: ${messageOf(failure)}` })
      return
    }
    this.worker = worker
    // A module that never finishes loading is a runner defect, not a timeout of the call.
    this.clearTimer()
    this.timer = setTimeout(() => {
      this.guarded(gen, () => {
        if (gen === this.generation && !this.ready) {
          this.restarts += 1
          this.failAll({ k: "runner", cause: "load-timeout", message: `module did not load within ${this.loadTimeoutMs} ms` }, "the import of the module")
        }
      })
    }, this.loadTimeoutMs)
    const take = (payload: unknown): void =>
      this.guarded(gen, () => {
        if (gen !== this.generation) return
        const said = (payload ?? {}) as WorkerReply
        const reply: WorkerReply = said.unread === true ? { ...(this.queue[0] === undefined ? {} : { id: this.queue[0].id }), stack: true, ...(said.held === true ? { held: true } : {}) } : said
        if (reply.asEs !== undefined || reply.maybeEs !== undefined) {
          for (const path of reply.asEs ?? []) this.asEs.add(path)
          for (const path of reply.maybeEs ?? []) this.maybeEs.add(path)
          return
        }
        if (reply.ready === true) {
          this.ready = true
          this.sendHead()
          this.armTimer()
          return
        }
        if (reply.fault !== undefined) {
          // In band, so ordered with the replies: it belongs to no call and settles none.
          this.faultsRead += 1
          this.logFault({ message: reply.fault, afterCall: this.lastReplied, call: reply.call ?? null })
          return
        }
        const head = this.queue[0]
        if (head === undefined || head.id !== reply.id) return
        if (typeof reply.given === "number" && this.watch !== null && judgeCase({ before: 0, now: reply.given / 1000, limit: this.watch.budget, seen: "answer", stopped: false }) === "timeout") {
          // The answer took more than the budget. It is here only because this thread did not look in time, which must not decide.
          this.fault({ k: "timeout", ms: this.watch.budget })
          return
        }
        if (typeof reply.pending === "number") this.maxPending = Math.max(this.maxPending, reply.pending)
        if (reply.held === true) {
          // The call is over; its worker now settles. The outcome is kept, and only the settle is timed.
          this.held = outcomeOf(reply)
          this.clearSuspect()
          this.armTimer()
          return
        }
        const outcome = reply.settled === true ? this.held : outcomeOf(reply)
        this.held = null
        if (outcome === null) return
        // A module that does not load again has answered nothing.
        if (outcome.k === "runner" && outcome.cause === "load") this.suspect = null
        else this.clearSuspect()
        this.served = true
        this.waited = head.id < 0
        if (head.id >= 0) this.lastReplied = head.id
        this.queue.shift()
        head.done(outcome)
        if (this.perCall) this.recycle(this.beside())
        else {
          this.sendHead()
          this.armTimer()
        }
      })
    worker.on("message", take)
    // The reply of the call that runs is here and cannot be read: Node copies a deep value in one thread and has too little stack for it in the
    // other (T-P6-598). Only a reply holds values. When the module holds something, the worker settles after it, as after any reply.
    worker.on("messageerror", () => take({ unread: true, ...(Atomics.load(this.ledger, LEDGER.left) > 0n ? { held: true } : {}) }))
    worker.on("error", (payload: unknown) => {
      this.guarded(gen, () => {
        if (gen === this.generation) this.died(`worker error: ${messageOf(payload)}`)
      })
    })
    worker.on("exit", (payload: unknown) => {
      this.guarded(gen, () => {
        if (gen === this.generation) this.died(`worker exited with code ${String(payload)}`)
      })
    })
  }

  /** A worker death: during the load nothing can run, so every queued call gets it; later, the head call gets it and the rest re-run on a fresh worker. */
  private died(message: string): void {
    const outcome: AnyOutcome = { k: "runner", cause: "died", message }
    if (this.queue.length === 0) {
      // No call was running, so the module's own timer or request ended the worker after the last reply (T-P6-196). A worker the runner stops
      // itself (`close`, a recycle, a timeout) is of an older generation when its exit arrives, and never comes here.
      this.recordSettleFault(outcome)
      this.stop() // the next run() starts a fresh worker
      return
    }
    if (!this.ready) {
      this.restarts += 1
      this.failAll(outcome)
    } else this.fault(outcome)
  }

  private send(q: QueuedCall): void {
    try {
      this.worker!.postMessage({ id: q.id, phase: runPhase(q.id), settlePhase: settlePhase(q.id), ...q.call, timeoutMs: undefined })
    } catch (failure) {
      // The arguments cannot be copied to the worker: this call alone is lost.
      const at = this.queue.indexOf(q)
      if (at >= 0) this.queue.splice(at, 1)
      if (isStackLimit(failure)) q.done({ k: "stack" })
      else q.done({ k: "runner", cause: "uncloneable", message: `the arguments cannot be copied to the worker: ${messageOf(failure)}` })
    }
  }

  /** Sends the call that is next, and no other: a worker that is stopped may have come to every call it was sent, and a call is made exactly as often
   * as it was asked for (T-P6-405). A call that cannot be sent has its outcome, and the one after it is next. */
  private sendHead(): void {
    for (let head = this.queue[0]; head !== undefined; head = this.queue[0]) {
      this.send(head)
      if (this.queue[0] === head) return
    }
  }

  private clearTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer)
    if (this.check !== null) clearTimeout(this.check)
    this.timer = null
    this.check = null
    this.watch = null
  }

  private armTimer(): void {
    if (!this.ready) return // the load timer is running
    this.clearTimer()
    const head = this.queue[0]
    if (head === undefined) return
    // Once the call's reply is held, only the settle is running: its budget is the settle bound plus slack, not the call's.
    const settling = this.held !== null
    const budget = settling ? this.settleMs + SETTLE_SLACK_MS : budgetOf(head.call.timeoutMs ?? this.timeoutMs)
    const watch: Watch = {
      phase: settling ? settlePhase(head.id) : runPhase(head.id),
      budget,
      what: settling || head.id < 0 ? "the settle after a call returned" : "the call",
      base: null,
    }
    this.watch = watch
    // Two timers: a worker inside one long native call answers no question until that call ends, and the patience ends that wait too.
    this.timer = this.after(budget + this.patienceMs, () => this.giveUp(watch))
    this.check = this.after(budget, () => this.judge(watch))
  }

  /** Run `f` in `ms` for the running phase: `clearTimer` ends its timers with it. */
  private after(ms: number, f: () => void): ReturnType<typeof setTimeout> {
    const gen = this.generation
    return setTimeout(() => this.guarded(gen, f), ms)
  }

  /** The budget has passed on the wall: the worker is at fault if it was given that much, and gets the rest if it was not. */
  private judge(watch: Watch): void {
    const gen = this.generation
    void this.givenMs(watch).then((given) => {
      if (watch !== this.watch) return // it ended while the question was on its way
      this.guarded(gen, () => {
        if (judgeCase({ before: 0, now: given, limit: watch.budget, seen: "nothing", stopped: false }) === "timeout") this.fault({ k: "timeout", ms: watch.budget })
        else this.check = this.after(Math.max(RECHECK_MS, watch.budget - given), () => this.judge(watch))
      })
    })
  }

  /** The patience has ended. What the worker posted before is read first: the host's own thread may have been stalled as well. */
  private giveUp(watch: Watch): void {
    this.timer = this.after(0, () => {
      const message = `${watch.what} was given up ${watch.budget + this.patienceMs} ms after it started, and the worker was not seen to use its budget of ${watch.budget} ms: the machine did not run it, or the module blocks without using the processor, or is in calls of the engine that let nobody look`
      this.fault({ k: "runner", cause: "starved", message })
    })
  }

  /** What the phase of `watch` was given in all (ms), when the worker has ended it. */
  private totalOf(watch: Watch | null): number | null {
    if (watch === null || Number(Atomics.load(this.ledger, LEDGER.phase)) !== watch.phase) return null
    const total = Number(Atomics.load(this.ledger, LEDGER.total))
    return total === 0 ? null : (total - 1) / 1000
  }

  /** How much time (ms) the worker was given since the phase of `watch` began. Never rejects. */
  private async givenMs(watch: Watch): Promise<number> {
    const worker = this.worker as CpuReading | null
    let given = watch.budget // a Node that cannot tell: the clock on the wall is the measure
    if (typeof worker?.cpuUsage === "function") {
      try {
        const usage = await worker.cpuUsage()
        const used = usage.user + usage.system
        // The phase is read first: if the worker moves on in between, the sum is too small, and the runner asks again.
        if (Number(Atomics.load(this.ledger, LEDGER.phase)) === watch.phase) given = (Number(Atomics.load(this.ledger, LEDGER.offset)) + used) / 1000
        else {
          // The worker has not come to it yet. Whatever holds it up is judged by what it uses from here on.
          watch.base ??= used
          given = (used - watch.base) / 1000
        }
      } catch {
        given = 0 // the worker is gone, and its exit is on its way
      }
    }
    if (this.measured()) given = this.totalOf(watch) ?? given
    // One turn of the host's loop: a reply the worker posted before this answer is read before the call is judged.
    await new Promise<void>((resolve) => setTimeout(resolve, 0))
    return given
  }

  /** What a worker without a call is at (`undefined` when it waits): something of the module's own that began after the last reply. */
  private beside(): string | undefined {
    return this.worker !== null && atWork(this.worker) ? "a timer or request of the module" : undefined
  }

  /** `busy`: what the worker is stopped at, when it did not end that itself. */
  private stop(busy?: string): void {
    // Every way in which a worker is dropped comes here, so none of them can forget what was still open in it (T-P6-604).
    const lost = this.stillOpen()
    if (lost !== null) this.faultLog.push(lost)
    this.waited = false
    this.told = false
    this.generation += 1
    this.clearTimer()
    const w = this.worker
    this.worker = null
    this.ready = false
    this.held = null
    if (w !== null) {
      try {
        if (busy === undefined) w.terminate().catch(() => {})
        else stopBusy(this.moduleUrl, w, busy, Number(Atomics.load(this.ledger, LEDGER.thread)))
      } catch {
        // already gone
      }
    }
  }

  private recycle(busy?: string): void {
    this.stop(busy)
    if (this.queue.length > 0) this.start()
  }

  /** Keep a fault. Past the limit only the first of a call is kept: it is enough to tell the function that it belongs to. */
  private logFault(fault: TsFault): void {
    if (typeof fault.call !== "number") this.told = true
    if (this.faultLog.length >= MAX_FAULT_LOG && this.faulty.has(fault.call)) return
    this.faulty.add(fault.call)
    this.faultLog.push(fault)
  }

  /** Record that the module's own timer or request killed or blocked the worker after the last reply. The text is the same for an idle worker
   * and for one that settles: which of the two it was depends on when the oracle answered, and a DRT report must not. So a block is given with the
   * settle bound, not with the limit that found it, which is that of the settle or that of the call that waited. */
  private recordSettleFault(outcome: AnyOutcome, call?: number): void {
    const of = { afterCall: this.lastReplied, ...(call === undefined ? {} : { call }) }
    if (outcome.k === "runner" && outcome.cause === "starved") {
      this.logFault({ message: outcome.message, ...of, undecided: true })
      return
    }
    const what = outcome.k === "timeout" ? `blocked the worker for more than ${Math.min(outcome.ms, this.settleMs)} ms` : outcome.k === "runner" ? `killed the worker (${outcome.message})` : "stopped the worker"
    this.logFault({ message: `the module's own pending timer or request ${what} while the runner waited for it after a call returned`, ...of })
  }

  /** Whether a budget is processor time, so that a machine that is busy uses none of it. */
  private measured(): boolean {
    return typeof (this.worker as CpuReading | null)?.cpuUsage === "function"
  }

  /** What a timeout says about the module's own timers: a block, or nothing for certain where it may as well be the machine. */
  private blockOf(outcome: AnyOutcome): AnyOutcome {
    if (outcome.k !== "timeout" || this.measured()) return outcome
    return { k: "runner", cause: "starved", message: `the worker stood still for ${Math.min(outcome.ms, this.settleMs)} ms while the module held a pending timer or request: this Node does not say whether the module or the machine did it` }
  }

  /** The head call has an answer. If it had none beside what earlier calls left behind, that was the block, and it is a fault. */
  private clearSuspect(): void {
    if (this.suspect !== null) this.recordSettleFault(this.suspect)
    this.suspect = null
  }

  /** What the calls that this worker answered left open in it, and what was not waited for: once it is stopped, a fault of that can no longer come. */
  private stillOpen(): TsFault | null {
    // A per-call worker is waited for before its answer is given.
    if (this.worker === null || this.perCall || !this.served || this.waited || this.told) return null
    // What ended since the last answer counts as open too: whether its fault was read before the worker went is not known. The worker may also have found
    // nothing open after it sent a fault that is still on its way: `since` is then of the hold that ended with it.
    if (Atomics.load(this.ledger, LEDGER.left) === 0n && Number(Atomics.load(this.ledger, LEDGER.faults)) === this.faultsRead) return null
    const since = Number(Atomics.load(this.ledger, LEDGER.since))
    // The call that has no answer left it: that call agrees with nothing, and no other one ran in this worker since.
    if (since > this.lastReplied) return null
    return { message: "the worker was stopped while it held a timer or request of an earlier call, and a fault of that would not have been seen", afterCall: this.lastReplied, call: null, since, undecided: true }
  }

  /** The head call gets `outcome`; the worker is replaced and the rest re-sent. */
  private fault(outcome: AnyOutcome): void {
    if (this.queue.length === 0) {
      this.clearTimer() // nothing is running: a healthy idle worker is never killed
      return
    }
    const next = this.queue[0]!
    const phase = Number(Atomics.load(this.ledger, LEDGER.phase))
    const begun = phase === runPhase(next.id) || phase === settlePhase(next.id)
    const left = Atomics.load(this.ledger, LEDGER.left) > 0n
    const died = outcome.k === "runner" && outcome.cause === "died"
    const own = !begun || this.held !== null || next.id < 0
    const busy = died ? undefined : own ? "a timer or request of the module" : `the call of ${"exportName" in next.call ? next.call.exportName : "the module"}`
    if (this.served && this.held === null && next.id >= 0 && !begun) {
      // The module's own timer ended or blocked the worker between the last reply and the call that was sent since: that call was not begun, so a
      // fresh worker makes it. Only a worker that answered before may do so: a module that ends every worker before its first call would be started
      // for ever. Where the clock on the wall is the only measure, a block is no more than a delay, and says nothing when the module held nothing.
      if (this.measured() || outcome.k !== "timeout" || left) this.recordSettleFault(this.blockOf(outcome))
      this.recycle(busy)
      return
    }
    if (outcome.k === "timeout" && this.suspect === null && this.held === null && begun && canBeInterrupted(next.call) && Atomics.load(this.ledger, LEDGER.before) > 0n) {
      // The call was waiting, and a timer or request that was there before it may be what blocks the worker. A call that is given a timeout is made again by
      // the gate, and an answer there would hide the block. So it is made again here: in a worker where nothing was left behind, with the same budget.
      this.suspect = this.blockOf(outcome)
      this.restarts += 1
      this.recycle(busy)
      return
    }
    this.suspect = null // it had no answer the second time either: the outcome is the call's own
    const head: QueuedCall | undefined = next
    // A death or a timeout while the head call's worker settles (its reply is held): the call keeps its outcome, the fault is recorded.
    const kept = this.held
    // The same holds for a per-module worker's own settle call (id < 0): it is the runner's, it settles no call, and its death or block is the module's own timer.
    if (kept !== null || (head !== undefined && head.id < 0)) this.recordSettleFault(outcome, this.perCall && kept !== null ? next.id : undefined)
    this.restarts += 1
    this.stop(busy)
    this.queue.shift()
    if (head !== undefined && head.id >= 0) this.lastReplied = head.id
    head?.done(kept ?? outcome)
    if (this.queue.length > 0) this.start()
  }

  /** Every queued call gets `outcome`; the worker is dropped. */
  private failAll(outcome: AnyOutcome, busy?: string): void {
    this.suspect = null
    this.stop(busy)
    const all = this.queue.splice(0)
    for (const q of all) q.done(outcome)
  }

  run(calls: readonly TsCall[]): Promise<TsOutcome[]> {
    // A `TsCall` has no `services`: the worker answers it as an ordinary call, never with an Effect outcome.
    return this.enqueue(calls) as Promise<TsOutcome[]>
  }

  runEffect(calls: readonly EffectCall[]): Promise<EffectOutcome[]> {
    // The worker runs a call with `services` as an Effect: never a `returned` outcome.
    return this.enqueue(calls) as Promise<EffectOutcome[]>
  }

  async find(calls: readonly ObjectCall[], want: unknown): Promise<FoundCall | NoneTried | undefined> {
    const [found] = await this.enqueue([{ kind: "find", calls, want }])
    if (found?.k === "returned") return found.value as FoundCall | undefined
    return { notRun: found?.k === "runner" ? found.message : found?.k === "timeout" ? `timed out after ${found.ms} ms` : "the calls did not end" }
  }

  private enqueue(calls: readonly (TsCall | EffectCall | FindCall)[]): Promise<AnyOutcome[]> {
    try {
      if (calls.length === 0) return Promise.resolve([])
      if (this.closed) return Promise.resolve(calls.map((): AnyOutcome => ({ k: "runner", cause: "died", message: "the runner was closed" })))
      const wasIdle = this.queue.length === 0
      const results = calls.map((call) => new Promise<AnyOutcome>((done) => {
        const q: QueuedCall = { id: this.nextId++, call, done }
        this.queue.push(q)
      }))
      if (this.worker === null) this.start()
      else if (this.ready && wasIdle) this.sendHead()
      if (wasIdle) this.armTimer()
      return Promise.all(results)
    } catch (failure) {
      return Promise.resolve(calls.map((): AnyOutcome => ({ k: "runner", cause: "died", message: `runner failure: ${messageOf(failure)}` })))
    }
  }

  pendingAtBound(): number {
    return this.maxPending
  }

  settle(): Promise<void> {
    try {
      if (this.closed || this.perCall || this.worker === null) return Promise.resolve()
      const call: SettleCall = { kind: "settle", settleMs: this.settleMs, timeoutMs: this.settleMs + this.timeoutMs }
      const done = new Promise<void>((resolve) => {
        const q: QueuedCall = { id: this.nextSettleId--, call, done: () => resolve() }
        this.queue.push(q)
        if (this.queue.length === 1) {
          if (this.ready) this.send(q)
          this.armTimer()
        }
      })
      return done
    } catch {
      return Promise.resolve()
    }
  }

  close(): void {
    this.closed = true
    try {
      this.failAll({ k: "runner", cause: "died", message: "the runner was closed" }, this.queue.length > 0 ? "a call of the module" : this.beside())
      releaseCompileCache(this)
    } catch {
      // closing never throws
    }
  }
}

/** Open the one runner of a module. Nothing is imported until the first `run`. */
export function openTsRunner(modulePath: string, options: TsRunnerOptions): TsRunner {
  return new Runner(modulePath, options)
}
