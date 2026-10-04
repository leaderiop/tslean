import { spawn } from "node:child_process"
import type { DrtChild, DrtSpawn } from "node:child_process"
import { Worker } from "node:worker_threads"
import { pathToFileURL } from "node:url"
import * as fc from "fast-check"
import { fromJson, toJson } from "@ts-lean/tsir"
import type { TslValue, TsirModule, TsirType, ValueCodec } from "@ts-lean/tsir"
import { argumentsArbitrary } from "./arbitrary.ts"
import type { LeafPool, LiteralPools } from "./arbitrary.ts"
import { classify, parseLeanLine, undeclaredFields, verdictLabel } from "./compare.ts"
import type { CompareSignature, DivergenceKind, JsErrorInfo, LeanAnswer, NodeCapture, Verdict } from "./compare.ts"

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
  readonly kind: "function" | "constant"
  readonly exported: boolean
  readonly params: readonly TsirType[]
  readonly result: TsirType
  readonly throws: TsirType | "opaque" | null
  /** Why the oracle has no entry for it (it is not run; the report says why). */
  readonly refused: string | null
  /** The TypeScript file Node imports (absolute). */
  readonly modulePath: string
  /** Parameter indices the effect summary says the function mutates. The
   * oracle protocol answers no post-state, so a declaration with any is not
   * run and is a harness failure; every argument of a run declaration must
   * be unchanged by the call. */
  readonly mutatesParams: readonly number[]
  /** The function writes module-level state: its module runs every call in
   * a fresh worker. */
  readonly mutatesCaptures: boolean
  readonly async: boolean
}

export interface OracleCommand {
  readonly command: string
  readonly args: readonly string[]
  readonly cwd: string
}

export interface DrtOptions {
  readonly functions: readonly DrtFunction[]
  /** The one encoder, decoder and inhabitation judge of the run, built from the program's type table. */
  readonly codec: ValueCodec
  readonly oracle: OracleCommand
  readonly seed: number
  /** Cases per function with parameters (a constant or a nullary function
   * is one case: it has one input). */
  readonly casesPerFunction: number
  /** Per-call timeout on each side (ms). */
  readonly timeoutMs: number
  /** Literal pools per module path (`literalPools`). */
  readonly literals?: ReadonlyMap<string, LiteralPools>
  /** Parallel lanes (an oracle process and module workers each). Results do
   * not depend on it. */
  readonly jobs?: number
  /** Run only this shard of the modules (a `--jobs` child process). */
  readonly shard?: { readonly index: number; readonly count: number }
  /** Upper bound on fast-check shrink steps per divergence. */
  readonly maxShrinks?: number
  readonly profile: string
  /** Progress lines (stderr in the CLI); never part of the report. */
  readonly log?: (line: string) => void
}

const numberKey = (x: number): string => (Object.is(x, -0) ? "-0" : String(x))
const sortNumbers = (xs: Iterable<number>): number[] => [...xs].sort((a, b) => (numberKey(a) < numberKey(b) ? -1 : numberKey(a) > numberKey(b) ? 1 : 0))

interface PoolSets {
  readonly strings: Set<string>
  readonly numbers: Set<number>
}

const newPool = (): PoolSets => ({ strings: new Set(), numbers: new Set() })
/** A string that equals none of `pool`'s: the directed pool's "no literal
 * matched" entry, so the fall-through branch after a chain of literal tests
 * (`op` not "Eq", "Neq" or "Gte") is drawn as often as each literal. */
const missing = (pool: ReadonlySet<string>): string => {
  let miss = ""
  while (pool.has(miss)) miss += "_"
  return miss
}

const freeze = (p: PoolSets): LeafPool => ({
  ...(p.strings.size > 0 ? { strings: [...p.strings, missing(p.strings)].sort() } : {}),
  ...(p.numbers.size > 0 ? { numbers: sortNumbers(p.numbers) } : {}),
})

/** The literal a comparison holds on one side, and the other side. */
const COMPARISONS: ReadonlySet<string> = new Set(["lt", "le", "gt", "ge", "eq", "ne", "neq"])

/** The directed pools of a module (T-P4-07): for every comparison of a
 * record field or a parameter with a literal (`self.tag === "compare"`,
 * `op === "Eq"`, `t.level >= 3`), the literal is added to that field's
 * (by field name) or that parameter's pool, a number with its neighbours
 * ±1 (the boundary of `<`/`<=`). */
function directedPools(mod: TsirModule): { fields: Map<string, PoolSets>; params: Map<string, Map<number, PoolSets>>; compared: Set<string> } {
  const fields = new Map<string, PoolSets>()
  const compared = new Set<string>()
  const params = new Map<string, Map<number, PoolSets>>()
  const addTo = (pool: PoolSets, lit: unknown): void => {
    if (typeof lit === "string") pool.strings.add(lit)
    else if (typeof lit === "number") {
      pool.numbers.add(lit)
      pool.numbers.add(lit + 1)
      pool.numbers.add(lit - 1)
    }
  }
  for (const fn of mod.functions) {
    const index = new Map<string, number>(fn.params.map((p, i) => [p.id as string, i] as const))
    const pair = (a: unknown, b: unknown): void => {
      for (const [lit, other] of [[a, b], [b, a]] as const) {
        const l = lit as { k?: unknown; value?: unknown }
        const o = other as { k?: unknown; name?: unknown; ref?: unknown }
        if (l?.k !== "lit" || o === null || typeof o !== "object") continue
        if (typeof l.value === "string") compared.add(l.value)
        if (o.k === "field" && typeof o.name === "string") {
          if (!fields.has(o.name)) fields.set(o.name, newPool())
          addTo(fields.get(o.name)!, l.value)
        } else if (o.k === "var" && typeof o.ref === "string" && index.has(o.ref)) {
          const byIndex = params.get(fn.id) ?? new Map<number, PoolSets>()
          params.set(fn.id, byIndex)
          const i = index.get(o.ref)!
          if (!byIndex.has(i)) byIndex.set(i, newPool())
          addTo(byIndex.get(i)!, l.value)
        }
      }
    }
    const walk = (v: unknown): void => {
      if (Array.isArray(v)) {
        v.forEach(walk)
        return
      }
      if (v === null || typeof v !== "object") return
      const o = v as { k?: unknown; op?: unknown; l?: unknown; r?: unknown; args?: unknown }
      if (o.k === "eq") pair(o.l, o.r)
      if (o.k === "num" && typeof o.op === "string" && COMPARISONS.has(o.op) && Array.isArray(o.args) && o.args.length === 2) pair(o.args[0], o.args[1])
      for (const x of Object.values(v)) walk(x)
    }
    walk(fn.body)
  }
  return { fields, params, compared }
}

/** The string and number literals of a module's code and types, plus
 * boundary values: mixed into `str`/`num` leaves so literal-guarded branches
 * (`tag === "compare"`) are reached; and the directed pools of its fields
 * and parameters (`directedPools`). Sorted, so pools are deterministic. */
export function literalPools(mod: TsirModule): LiteralPools {
  // "NaN", "+Inf", "-Inf" and "Infinity": strings spelled like the number
  // sentinels of tsl-value/0 (T-P4-12) are exercised in every run; "～"
  // against "😀" orders differently by code unit and by code point (EV-11).
  const strings = new Set<string>(["", "a", "b", "x.y", "a.b.c", "é", "😀", "～", "\uD800", "NaN", "+Inf", "-Inf", "Infinity"])
  const numbers = new Set<number>([0, -0, 1, -1, 2, 3, 5, 7, 42, -5, 9007199254740991, 9007199254740992, 0.5, -2.5, NaN, Infinity, -Infinity])
  JSON.stringify([mod.functions, mod.constants, mod.types], (_k, v: unknown) => {
    if (v !== null && typeof v === "object") {
      const o = v as { k?: unknown; value?: unknown; members?: unknown }
      if (o.k === "lit" && typeof o.value === "string") strings.add(o.value)
      if (o.k === "lit" && typeof o.value === "number") {
        numbers.add(o.value)
        numbers.add(o.value + 1)
        numbers.add(o.value - 1)
      }
      if (o.k === "enum" && Array.isArray(o.members)) for (const m of o.members) strings.add(String(m))
    }
    return v
  })
  const directed = directedPools(mod)
  const byName = <T>(m: ReadonlyMap<string, T>): [string, T][] => [...m].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  return {
    strings: [...strings].sort(),
    numbers: sortNumbers(numbers),
    compared: [...directed.compared].sort(),
    fields: Object.fromEntries(byName(directed.fields).map(([name, pool]) => [name, freeze(pool)] as const)),
    params: Object.fromEntries(byName(directed.params).map(([fn, byIndex]) => {
      const n = Math.max(...byIndex.keys()) + 1
      return [fn, Array.from({ length: n }, (_, i) => (byIndex.has(i) ? freeze(byIndex.get(i)!) : null))] as const
    })),
  }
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
 * T-P4-07). */
export function caseArbitrary(fn: DrtFunction, codec: ValueCodec, literals: LiteralPools | undefined): fc.Arbitrary<unknown[]> {
  if (literals === undefined) return argumentsArbitrary(fn.params, codec.types)
  const paramPools = literals.params?.[fn.key]
  return argumentsArbitrary(fn.params, codec.types, paramPools === undefined ? { literals } : { literals, paramPools })
}

/* ---------------- the Lean side: a pipelined oracle process ---------------- */

interface Pending {
  readonly line: string
  readonly done: (answer: LeanAnswer) => void
}

/** A long-lived `tsl-oracle` process answering pipelined requests in order.
 * A request with no answer within `timeoutMs` of becoming the head of the
 * queue is `div?`; a process that exits with requests pending answers the
 * head `crash`. Either way the process is replaced and the requests behind
 * the head are re-sent (answers carry no request id, so a late answer must
 * never be paired with a later request). */
export class OracleProcess {
  private child: DrtChild | null = null
  private generation = 0
  private readonly queue: Pending[] = []
  private buffer = ""
  private stderrTail = ""
  private timer: ReturnType<typeof setTimeout> | null = null
  /** Restarts after a timeout or a crash (reported with the run). */
  restarts = 0
  /** Answer lines that arrived with no request pending (§7.1 violation). */
  unsolicited = 0

  private readonly spec: OracleCommand
  private readonly timeoutMs: number

  constructor(spec: OracleCommand, timeoutMs: number) {
    this.spec = spec
    this.timeoutMs = timeoutMs
  }

  private start(): void {
    const gen = ++this.generation
    const child = (spawn as unknown as DrtSpawn)(this.spec.command, this.spec.args, { cwd: this.spec.cwd, stdio: ["pipe", "pipe", "pipe"] })
    this.child = child
    this.buffer = ""
    this.stderrTail = ""
    child.stdout.setEncoding("utf8")
    child.stdout.on("data", (chunk: string) => {
      if (gen !== this.generation) return
      this.buffer += chunk
      let nl = this.buffer.indexOf("\n")
      while (nl >= 0) {
        const line = this.buffer.slice(0, nl)
        this.buffer = this.buffer.slice(nl + 1)
        this.answer(parseLeanLine(line))
        nl = this.buffer.indexOf("\n")
      }
    })
    child.stderr.setEncoding("utf8")
    child.stderr.on("data", (chunk: string) => {
      if (gen === this.generation) this.stderrTail = (this.stderrTail + chunk).slice(-400)
    })
    child.on("exit", (code: number | null, signal: string | null) => {
      if (gen !== this.generation) return
      this.child = null
      if (this.queue.length > 0) this.fault({ k: "crash", detail: `oracle exited (code ${code}, signal ${signal})${this.stderrTail === "" ? "" : `: ${this.stderrTail.trim()}`}` })
    })
    child.stdin.on("error", () => {
      // EPIPE after a crash: the exit handler classifies the head request.
    })
  }

  private armTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer)
    this.timer = null
    if (this.queue.length === 0) return
    const gen = this.generation
    this.timer = setTimeout(() => {
      if (gen === this.generation) this.fault({ k: "timeout", ms: this.timeoutMs })
    }, this.timeoutMs)
  }

  private answer(a: LeanAnswer): void {
    const head = this.queue.shift()
    if (head === undefined) {
      // More answer lines than requests: the one-line-per-request protocol
      // is broken, so every pairing is suspect (reported as harness).
      this.unsolicited += 1
      return
    }
    head.done(a)
    this.armTimer()
  }

  /** The head request gets `a`; the process is replaced and the rest re-sent. */
  private fault(a: LeanAnswer): void {
    const head = this.queue.shift()
    this.kill()
    this.restarts += 1
    head?.done(a)
    if (this.queue.length > 0) {
      this.start()
      for (const p of this.queue) this.child!.stdin.write(`${p.line}\n`)
    }
    this.armTimer()
  }

  private kill(): void {
    this.generation += 1
    if (this.timer !== null) clearTimeout(this.timer)
    this.timer = null
    const child = this.child
    this.child = null
    if (child !== null) {
      child.stdin.end()
      child.kill("SIGKILL")
    }
  }

  /** Send every request (one JSON line each) and resolve with the answers in
   * request order. */
  ask(lines: readonly string[]): Promise<LeanAnswer[]> {
    if (lines.length === 0) return Promise.resolve([])
    if (this.child === null) this.start()
    const wasIdle = this.queue.length === 0
    const answers = lines.map((line) => new Promise<LeanAnswer>((done) => this.queue.push({ line, done })))
    this.child!.stdin.write(lines.map((l) => `${l}\n`).join(""))
    if (wasIdle) this.armTimer()
    return Promise.all(answers)
  }

  close(): void {
    this.kill()
  }
}

/* ---------------- the Node side: a pipelined worker per module ---------------- */

/** The worker: imports the module once, then runs calls in arrival order.
 * It classifies what only it can see before the structured clone erases
 * it: a thrown `Error` (constructor, name, message), the engine's call-stack
 * `RangeError`, and exotic objects (class instances, functions, symbol keys)
 * in the result, the thrown value and the arguments after the call. */
const WORKER_SOURCE = `
const { workerData, parentPort } = require("node:worker_threads")
const PLAIN = new Set([Object.prototype, Array.prototype, Map.prototype, Set.prototype, null])
function exotics(v, path, out, depth) {
  if (depth > 64 || out.length > 8) return
  if (typeof v === "function") { out.push(path + ": a function value"); return }
  if (typeof v === "symbol") { out.push(path + ": a symbol value"); return }
  if (typeof v === "bigint") { out.push(path + ": a bigint value"); return }
  if (v === null || typeof v !== "object") return
  const proto = Object.getPrototypeOf(v)
  if (!PLAIN.has(proto)) {
    const ctor = proto && proto.constructor && proto.constructor.name
    out.push(path + ": an instance of " + (ctor || "an anonymous class") + " (the model has plain values only)")
    return
  }
  if (Object.getOwnPropertySymbols(v).length > 0) out.push(path + ": symbol-keyed properties")
  if (v instanceof Map) { let i = 0; for (const [k, x] of v) { exotics(k, path + "<key #" + i + ">", out, depth + 1); exotics(x, path + "<value #" + i + ">", out, depth + 1); i += 1 } return }
  if (v instanceof Set) { let i = 0; for (const x of v) { exotics(x, path + "{#" + i + "}", out, depth + 1); i += 1 } return }
  if (Array.isArray(v)) { for (let i = 0; i < v.length; i += 1) { if (!(i in v)) out.push(path + "[" + i + "]: an array hole"); else exotics(v[i], path + "[" + i + "]", out, depth + 1) } return }
  for (const key of Object.keys(v)) {
    const d = Object.getOwnPropertyDescriptor(v, key)
    if (d && (d.get || d.set)) { out.push(path + "." + key + ": an accessor property"); continue }
    exotics(v[key], path + "." + key, out, depth + 1)
  }
}
function errorInfo(e) {
  let ctor = "Error"
  try { const p = Object.getPrototypeOf(e); ctor = (p && p.constructor && p.constructor.name) || "Error" } catch {}
  return { ctor, name: String(e.name), message: String(e.message) }
}
let mod
let loadError = null
const queue = []
let busy = false
async function drain() {
  if (busy) return
  busy = true
  while (queue.length > 0) {
    const call = queue.shift()
    let reply
    if (loadError !== null) {
      reply = { id: call.id, harness: loadError }
    } else {
      let outcome
      try {
        const target = mod[call.exportName]
        if (call.constant) outcome = { ok: true, value: target }
        else if (typeof target !== "function") outcome = { harness: "export " + JSON.stringify(call.exportName) + " is not a function" }
        else {
          const r = target(...call.args)
          outcome = { ok: true, value: call.async ? await r : r }
        }
      } catch (thrown) {
        if (thrown instanceof RangeError && /Maximum call stack size exceeded/.test(String(thrown.message))) outcome = { stack: true }
        else if (thrown instanceof Error) outcome = { error: errorInfo(thrown) }
        else outcome = { ok: false, value: thrown }
      }
      const exotic = []
      if (outcome.value !== undefined) exotics(outcome.value, "$" + (outcome.ok ? "" : "<thrown>"), exotic, 0)
      call.args.forEach((a, i) => exotics(a, "$arg" + i, exotic, 0))
      reply = { id: call.id, ...outcome, args: call.args, exotic }
    }
    try {
      parentPort.postMessage(reply)
    } catch (failure) {
      parentPort.postMessage({ id: call.id, uncloneable: failure instanceof Error ? failure.message : String(failure) })
    }
  }
  busy = false
}
parentPort.on("message", (call) => { queue.push(call); void drain() })
import(workerData.moduleUrl).then(
  (m) => { mod = m; parentPort.postMessage({ ready: true }) },
  (failure) => { loadError = "cannot load module: " + (failure instanceof Error ? failure.message : String(failure)); parentPort.postMessage({ ready: true }) },
)
`

const LOAD_TIMEOUT_MS = 60000

interface WorkerReply {
  readonly id?: number
  readonly ready?: boolean
  readonly harness?: string
  readonly uncloneable?: string
  readonly stack?: boolean
  readonly error?: JsErrorInfo
  readonly ok?: boolean
  readonly value?: unknown
  readonly args?: readonly unknown[]
  readonly exotic?: readonly string[]
}

/** The raw result of one Node call, before encoding. */
export type RawNodeResult =
  | { readonly k: "reply"; readonly reply: WorkerReply }
  | { readonly k: "timeout"; readonly ms: number }
  | { readonly k: "died"; readonly message: string }

interface NodeCall {
  readonly exportName: string
  readonly constant: boolean
  readonly async: boolean
  readonly args: readonly unknown[]
}

interface QueuedCall {
  readonly id: number
  readonly call: NodeCall
  readonly done: (r: RawNodeResult) => void
}

/** A worker thread serving one module's calls in order, with the same
 * head-of-queue timeout discipline as `OracleProcess`. `isolate` recycles
 * the worker after every call (module state never survives a call). */
export class ModuleWorker {
  private worker: Worker | null = null
  private ready = false
  private generation = 0
  private nextId = 0
  private readonly queue: QueuedCall[] = []
  private timer: ReturnType<typeof setTimeout> | null = null
  restarts = 0

  private readonly modulePath: string
  private readonly timeoutMs: number
  private readonly isolate: boolean

  constructor(modulePath: string, timeoutMs: number, isolate: boolean) {
    this.modulePath = modulePath
    this.timeoutMs = timeoutMs
    this.isolate = isolate
  }

  private start(): void {
    const gen = ++this.generation
    this.ready = false
    const worker = new Worker(WORKER_SOURCE, { eval: true, workerData: { moduleUrl: pathToFileURL(this.modulePath).href } })
    this.worker = worker
    // A module that never finishes loading is a runner defect, not a timeout of the call.
    if (this.timer !== null) clearTimeout(this.timer)
    this.timer = setTimeout(() => {
      if (gen === this.generation && !this.ready) this.fault({ k: "died", message: `module did not load within ${LOAD_TIMEOUT_MS} ms` })
    }, LOAD_TIMEOUT_MS)
    worker.on("message", (payload: unknown) => {
      if (gen !== this.generation) return
      const reply = payload as WorkerReply
      if (reply.ready === true) {
        this.ready = true
        for (const q of this.queue) worker.postMessage({ id: q.id, ...q.call })
        this.armTimer()
        return
      }
      const head = this.queue[0]
      if (head === undefined || head.id !== reply.id) return
      this.queue.shift()
      head.done({ k: "reply", reply })
      if (this.isolate) this.recycle()
      else this.armTimer()
    })
    worker.on("error", (payload: unknown) => {
      if (gen === this.generation) this.fault({ k: "died", message: `worker error: ${(payload as Error)?.message ?? String(payload)}` })
    })
    worker.on("exit", (payload: unknown) => {
      if (gen === this.generation && this.queue.length > 0) this.fault({ k: "died", message: `worker exited with code ${String(payload)}` })
    })
  }

  private armTimer(): void {
    if (!this.ready) return // the load timer is running
    if (this.timer !== null) clearTimeout(this.timer)
    this.timer = null
    if (this.queue.length === 0) return
    const gen = this.generation
    this.timer = setTimeout(() => {
      if (gen === this.generation) this.fault({ k: "timeout", ms: this.timeoutMs })
    }, this.timeoutMs)
  }

  private stop(): void {
    this.generation += 1
    if (this.timer !== null) clearTimeout(this.timer)
    this.timer = null
    const w = this.worker
    this.worker = null
    this.ready = false
    if (w !== null) void w.terminate()
  }

  private recycle(): void {
    this.stop()
    if (this.queue.length > 0) this.start()
  }

  private fault(r: RawNodeResult): void {
    const head = this.queue.shift()
    this.restarts += 1
    this.stop()
    head?.done(r)
    if (this.queue.length > 0) this.start()
  }

  run(calls: readonly NodeCall[]): Promise<RawNodeResult[]> {
    if (calls.length === 0) return Promise.resolve([])
    if (this.worker === null) this.start()
    const wasIdle = this.queue.length === 0
    const results = calls.map((call) => new Promise<RawNodeResult>((done) => {
      const q: QueuedCall = { id: this.nextId++, call, done }
      this.queue.push(q)
      if (this.ready) this.worker!.postMessage({ id: q.id, ...call })
    }))
    if (wasIdle) this.armTimer()
    return Promise.all(results)
  }

  close(): void {
    this.stop()
  }
}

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
    const encoded = codec.encodeAt(raw[i], fn.params[i]!)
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
  return { index, args, request: JSON.stringify({ fn: fn.key, args: args.map(toJson) }), illTyped: illTypedReason !== null, illTypedReason, outside: illTypedReason === null ? outside : null }
}

/** The Node call of a case: the arguments decoded from the same tsl-value
 * the oracle's request line serializes. The typed values are decoded
 * directly; the request line and the typed values agree without a type,
 * because the canonical encoding gives the string "NaN" and the number NaN
 * distinct spellings (EL-COMP-009 §3). */
function nodeCall(fn: DrtFunction, c: DrtCase, codec: ValueCodec): NodeCall {
  return {
    exportName: fn.name,
    constant: fn.kind === "constant",
    async: fn.async,
    // An ill-typed case is a harness verdict whatever Node does; its placeholder arguments are not decoded.
    args: c.illTyped ? c.args.map(() => undefined) : c.args.map((a, i) => codec.decode(a, fn.params[i]!)),
  }
}

/** Arguments read back from their JSON form (a reported input, a replay). */
export function argsFromJson(json: readonly unknown[]): TslValue[] {
  return json.map((j) => fromJson(j))
}

/** A kind-exact serialization (the internal form: the string "NaN" and the
 * number NaN differ, unlike their JSON spellings). */
const canonical = (v: TslValue): string => JSON.stringify(v)

/** Encode what the worker saw into a `NodeCapture` (type-guided), with the
 * Node-side observations the model has no counterpart for as violations. */
export function captureNode(fn: DrtFunction, c: DrtCase, raw: RawNodeResult, codec: ValueCodec): NodeCapture {
  if (raw.k === "timeout") return { k: "timeout", ms: raw.ms }
  if (raw.k === "died") return { k: "harness", message: raw.message }
  const r = raw.reply
  if (r.harness !== undefined) return { k: "harness", message: r.harness }
  if (r.uncloneable !== undefined) return { k: "unencodable", what: "result", message: `the outcome cannot be copied out of the worker: ${r.uncloneable}` }
  if (r.stack === true) return { k: "stack" }
  if (r.error !== undefined) return { k: "error", error: r.error }
  const violations = [...(r.exotic ?? [])]
  const thrown = r.ok !== true
  const ty = thrown ? (fn.throws === "opaque" || fn.throws === null ? null : fn.throws) : fn.result
  // Typed where the declaration guides; structural exactly where it does not (an opaque or non-throwing
  // `throws`, `ty === null`): forcing a type there would reject a correct translation.
  let value: TslValue
  if (ty === null) {
    try {
      value = codec.encodeUntyped(r.value)
    } catch (failure) {
      return { k: "unencodable", what: thrown ? "thrown" : "result", message: failure instanceof Error ? failure.message : String(failure) }
    }
  } else {
    const encoded = codec.encodeAt(r.value, ty)
    if (!encoded.ok) return { k: "unencodable", what: thrown ? "thrown" : "result", message: `${encoded.path}: ${encoded.reason}` }
    value = encoded.value
  }
  violations.push(...undeclaredFields(r.value, ty, codec.types, thrown ? "$<thrown>" : "$"))
  // Post-state (ADR-EL-014): every argument must be unchanged (a declaration
  // that declares a mutated parameter is never run: the oracle protocol
  // answers no post-state to compare it with).
  fn.params.forEach((p, i) => {
    const after = r.args?.[i]
    let changed: string | null = null
    const encoded = codec.encodeAt(after, p)
    if (!encoded.ok) changed = `it no longer encodes (${encoded.path}: ${encoded.reason})`
    else if (canonical(encoded.value) !== canonical(c.args[i]!)) changed = "its encoding changed"
    const extra = undeclaredFields(after, p, codec.types, `$arg${i}`)
    if (changed !== null) violations.push(`$arg${i}: argument mutated by the call (${changed}); the model has no post-state for it`)
    violations.push(...extra)
  })
  return thrown ? { k: "throw", value, violations } : { k: "ok", value, violations }
}

export const signatureOf = (fn: DrtFunction): CompareSignature => ({ result: fn.result, throws: fn.throws })

/* ---------------- the report ---------------- */

export interface FunctionReport {
  readonly key: string
  readonly seed: number
  readonly cases: number
  readonly distinctInputs: number
  /** Agreeing normal completions and agreeing throws. */
  readonly ok: number
  readonly throw: number
  readonly outOfModel: number
  readonly outside: Readonly<Record<string, number>>
  readonly outOfModelRatio: number
  readonly divergences: number
  readonly harness: number
}

export interface DivergenceRecord {
  readonly key: string
  readonly kind: DivergenceKind
  readonly functionSeed: number
  readonly caseIndex: number
  /** How many of the function's cases diverged with this kind. */
  readonly occurrences: number
  readonly input: readonly unknown[]
  readonly detail: string
  /** `confirmed`: the re-run on a fresh worker and oracle reproduced it;
   * `flaky`: it did not (a harness defect: the gate fails either way). */
  readonly status: "confirmed" | "flaky"
  readonly minimal: {
    readonly input: readonly unknown[]
    readonly detail: string
    readonly node: string
    readonly lean: string
    readonly shrinks: number
    readonly path: string
  } | null
  readonly replay: string
}

export interface HarnessRecord {
  readonly key: string
  readonly caseIndex: number
  readonly input: readonly unknown[]
  readonly detail: string
}

export interface DrtReport {
  readonly format: "tsl-drt-report/0"
  readonly profile: string
  readonly seed: number
  readonly casesPerFunction: number
  readonly timeoutMs: number
  readonly verdict: "pass" | "fail"
  readonly totals: {
    readonly functions: number
    readonly cases: number
    readonly agree: number
    readonly ok: number
    readonly throw: number
    readonly outOfModel: number
    readonly outside: Readonly<Record<string, number>>
    readonly divergences: number
    readonly flaky: number
    readonly harness: number
  }
  readonly functions: readonly FunctionReport[]
  readonly notRun: readonly { readonly key: string; readonly reason: string }[]
  readonly warnings: readonly string[]
  readonly blindSpots: readonly string[]
  readonly divergences: readonly DivergenceRecord[]
  readonly harness: readonly HarnessRecord[]
}

const sortedRecord = (m: ReadonlyMap<string, number>): Record<string, number> => Object.fromEntries([...m].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))

/** The blind spots every report states (ADR-EL-014: "reports state … known
 * blind spots"). */
export const BLIND_SPOTS: readonly string[] = [
  "record field order: both encoders emit declaration order (EL-COMP-009 §4), so a JavaScript object whose own-key order differs from the declaration is not detected",
  "post-state of a parameter the effect summary declares mutated: the oracle protocol answers no post-state (EL-COMP-009 §7), so such a declaration is not run and is a harness failure (the translator refuses it today, TSL-E501); a mutation of any argument of a declaration that is run IS detected",
  "fraction magnitudes: the Lean model erases them ({\"frac\": \"\"} agrees with every TS fraction, EL-COMP-009 §7.4)",
  "the sign of zero: -0 and 0 compare equal (EL-COMP-009 §2); sign-observing operations are refused by the translator",
  "an optional record field that is absent and one holding undefined compare equal (EL-COMP-009 §7.4)",
  "outcomes outside the model (Lean fail/none/timeout/crash, Node call-stack RangeError) are counted, not compared",
  "module-level state: a module's calls share one worker unless its effect summary says a function mutates captured state",
  "only exported declarations run: the rest are reached only through the exported ones",
]

/* ---------------- the run ---------------- */

interface FunctionRun {
  readonly report: FunctionReport
  readonly divergent: Map<DivergenceKind, { first: DrtCase; firstVerdict: Verdict; count: number }>
  readonly harness: HarnessRecord[]
}

interface Lane {
  readonly oracle: OracleProcess
  readonly workers: Map<string, ModuleWorker>
}

const laneWorker = (lane: Lane, fn: DrtFunction, timeoutMs: number, isolateModules: ReadonlySet<string>): ModuleWorker => {
  let w = lane.workers.get(fn.module)
  if (w === undefined) {
    w = new ModuleWorker(fn.modulePath, timeoutMs, isolateModules.has(fn.module))
    lane.workers.set(fn.module, w)
  }
  return w
}

/** The number of cases a function gets (one for a nullary function or a
 * constant: it has exactly one input). */
export const casesFor = (fn: DrtFunction, perFunction: number): number => (fn.kind === "constant" || fn.params.length === 0 ? 1 : perFunction)

/** Generate a function's cases: sample `i` is fast-check's run `i` under the
 * function seed, so `path: String(i)` replays it (shrinking). */
export function generateCases(fn: DrtFunction, seed: number, n: number, codec: ValueCodec, literals: LiteralPools | undefined): DrtCase[] {
  if (fn.params.length === 0) return Array.from({ length: n }, (_, i) => makeCase(fn, [], i, codec))
  const samples = fc.sample(caseArbitrary(fn, codec, literals), { seed, numRuns: n })
  return samples.map((raw, i) => makeCase(fn, raw, i, codec))
}

const CHUNK = 2000
/** A timed-out or crashed case is re-run once with this many times the budget. */
export const RETRY_FACTOR = 6

const timeSensitive = (v: Verdict): boolean =>
  (v.bucket === "outside" && (v.reason === "div?" || v.reason === "crash")) || (v.bucket === "divergence" && (v.kind === "timeout/ok" || v.kind === "timeout/throw"))
/** Functions in flight per lane. */
const WINDOW = 4

async function runFunction(fn: DrtFunction, lane: Lane, opts: DrtOptions, isolateModules: ReadonlySet<string>): Promise<FunctionRun> {
  const seed = functionSeed(opts.seed, fn.key)
  const n = casesFor(fn, opts.casesPerFunction)
  const cases = generateCases(fn, seed, n, opts.codec, opts.literals?.get(fn.module))
  const worker = laneWorker(lane, fn, opts.timeoutMs, isolateModules)
  const sig = signatureOf(fn)
  const outside = new Map<string, number>()
  const divergent = new Map<DivergenceKind, { first: DrtCase; firstVerdict: Verdict; count: number }>()
  const harness: HarnessRecord[] = []
  let ok = 0
  let thrown = 0
  let divergences = 0
  let outOfModel = 0
  for (let start = 0; start < cases.length; start += CHUNK) {
    const chunk = cases.slice(start, start + CHUNK)
    const probe = syncProbe(fn.key, start)
    const [answers, nodes] = await Promise.all([
      lane.oracle.ask([...chunk.map((c) => c.request), probe.request]),
      worker.run(chunk.map((c) => nodeCall(fn, c, opts.codec))),
    ])
    const leans = answers.slice(0, chunk.length)
    // Answers carry no request id: the self-identifying probe after the
    // chunk proves every answer before it was paired with its own request.
    const inStep = probe.matches(answers[chunk.length]!)
    const verdicts: Verdict[] = chunk.map((c, i) => inStep
      ? classifyCase(c, captureNode(fn, c, nodes[i]!, opts.codec), leans[i]!, sig, opts.codec)
      : { bucket: "harness", detail: "the oracle's answers are out of step with its requests (the synchronization probe after the chunk got another answer, EL-COMP-009 §7.1)" })
    // A timeout or a crash on either side may be the machine, not the
    // program: such a case is re-run once on fresh processes with a
    // RETRY_FACTOR× longer budget, and that verdict is the case's verdict (a
    // program that really does not terminate times out again). This keeps
    // the report independent of machine load.
    for (let i = 0; i < chunk.length; i += 1) {
      if (!timeSensitive(verdicts[i]!)) continue
      const fresh = { oracle: new OracleProcess(opts.oracle, opts.timeoutMs * RETRY_FACTOR), worker: new ModuleWorker(fn.modulePath, opts.timeoutMs * RETRY_FACTOR, true) }
      try {
        verdicts[i] = (await runSingle(fn, chunk[i]!, { ...opts, timeoutMs: opts.timeoutMs * RETRY_FACTOR }, fresh)).verdict
      } finally {
        fresh.oracle.close()
        fresh.worker.close()
      }
    }
    chunk.forEach((c, i) => {
      const verdict = verdicts[i]!
      switch (verdict.bucket) {
        case "agree":
          if (verdict.outcome === "ok") ok += 1
          else thrown += 1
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
          if (harness.length < 20) harness.push({ key: fn.key, caseIndex: c.index, input: c.args.map(toJson), detail: verdict.detail })
          else harness.push({ key: fn.key, caseIndex: c.index, input: [], detail: "(further harness errors elided)" })
          break
      }
    })
  }
  const report: FunctionReport = {
    key: fn.key,
    seed,
    cases: cases.length,
    distinctInputs: new Set(cases.map((c) => c.request)).size,
    ok,
    throw: thrown,
    outOfModel,
    outside: sortedRecord(outside),
    outOfModelRatio: cases.length === 0 ? 0 : Math.round((outOfModel / cases.length) * 10000) / 10000,
    divergences,
    harness: harness.length,
  }
  return { report, divergent, harness }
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

/** Run one case on fresh processes (confirmation / shrinking). */
export async function runSingle(fn: DrtFunction, c: DrtCase, opts: Pick<DrtOptions, "oracle" | "timeoutMs" | "codec">, fresh: { oracle: OracleProcess; worker: ModuleWorker }): Promise<{ verdict: Verdict; node: NodeCapture; lean: LeanAnswer }> {
  const [leans, nodes] = await Promise.all([fresh.oracle.ask([c.request]), fresh.worker.run([nodeCall(fn, c, opts.codec)])])
  const node = captureNode(fn, c, nodes[0]!, opts.codec)
  const lean = leans[0]!
  const verdict = classifyCase(c, node, lean, signatureOf(fn), opts.codec)
  return { verdict, node, lean }
}

const describeNode = (n: NodeCapture): string => {
  switch (n.k) {
    case "ok": return `ok ${JSON.stringify(toJson(n.value))}${n.violations.length > 0 ? ` [${n.violations.join("; ")}]` : ""}`
    case "throw": return `throw ${JSON.stringify(toJson(n.value))}${n.violations.length > 0 ? ` [${n.violations.join("; ")}]` : ""}`
    case "error": return `threw ${n.error.ctor}: ${JSON.stringify(n.error.message)}`
    case "stack": return "RangeError: call stack exhausted"
    case "timeout": return `timeout after ${n.ms} ms`
    case "unencodable": return `unencodable ${n.what}: ${n.message}`
    case "harness": return `runner error: ${n.message}`
  }
}

const describeLean = (a: LeanAnswer): string => {
  switch (a.k) {
    case "ok": return `{"ok":${JSON.stringify(toJson(a.value))}}`
    case "throw": return `{"throw":${JSON.stringify(toJson(a.value))}}`
    case "fail": return `{"fail":${JSON.stringify(a.reason)}}`
    case "none": return `{"none":${JSON.stringify(a.reason)}}`
    case "error": return `{"error":${JSON.stringify(a.message)}}`
    case "timeout": return `(no answer within ${a.ms} ms)`
    case "crash": return `(crash: ${a.detail})`
    case "garbled": return `(garbled: ${a.problem})`
  }
}

/** Confirm a divergence on fresh processes, then shrink it under a property
 * that fails exactly when the same divergence kind recurs. */
async function investigate(fn: DrtFunction, kind: DivergenceKind, first: DrtCase, detail: string, count: number, opts: DrtOptions): Promise<DivergenceRecord> {
  const seed = functionSeed(opts.seed, fn.key)
  const replay = `pnpm ts-lean drt --profile ${opts.profile} --seed ${opts.seed} --cases ${opts.casesPerFunction} --only ${fn.key}`
  const base = { key: fn.key, kind, functionSeed: seed, caseIndex: first.index, occurrences: count, input: first.args.map(toJson), detail, replay }
  const fresh = () => ({ oracle: new OracleProcess(opts.oracle, opts.timeoutMs), worker: new ModuleWorker(fn.modulePath, opts.timeoutMs, true) })
  const sameKind = (v: Verdict): boolean => v.bucket === "divergence" && v.kind === kind
  const confirmer = fresh()
  try {
    let again = await runSingle(fn, first, opts, confirmer)
    if (!sameKind(again.verdict) && timeSensitive(again.verdict)) {
      // A confirmation that timed out or crashed may be the machine, not the
      // program: re-run once with the RETRY_FACTOR× budget, as a case is
      // (§8.5), so load never turns a real divergence into `flaky`.
      const slow = { oracle: new OracleProcess(opts.oracle, opts.timeoutMs * RETRY_FACTOR), worker: new ModuleWorker(fn.modulePath, opts.timeoutMs * RETRY_FACTOR, true) }
      try {
        again = await runSingle(fn, first, { ...opts, timeoutMs: opts.timeoutMs * RETRY_FACTOR }, slow)
      } finally {
        slow.oracle.close()
        slow.worker.close()
      }
    }
    if (!sameKind(again.verdict)) return { ...base, status: "flaky", minimal: null }
  } finally {
    confirmer.oracle.close()
    confirmer.worker.close()
  }
  if (fn.params.length === 0) {
    return { ...base, status: "confirmed", minimal: null }
  }
  // Shrink: fast-check replays run `caseIndex` (`path`) under the function
  // seed and shrinks while the property fails, i.e. while the same kind of
  // divergence recurs, so every accepted step is a re-run divergence.
  const shrinker = { oracle: new OracleProcess(opts.oracle, opts.timeoutMs), worker: new ModuleWorker(fn.modulePath, opts.timeoutMs, fn.mutatesCaptures) }
  const last: { v: { verdict: Verdict; node: NodeCapture; lean: LeanAnswer } | null } = { v: null }
  try {
    const arb = fc.limitShrink(caseArbitrary(fn, opts.codec, opts.literals?.get(fn.module)), opts.maxShrinks ?? 200)
    const details = await fc.check(
      fc.asyncProperty(arb, async (raw) => {
        const c = makeCase(fn, raw, first.index, opts.codec)
        const r = await runSingle(fn, c, opts, shrinker)
        if (sameKind(r.verdict)) {
          last.v = r
          return false
        }
        return true
      }),
      { seed, path: String(first.index), numRuns: first.index + 1 },
    )
    if (!details.failed || details.counterexample === null) return { ...base, status: "confirmed", minimal: null }
    const minimalCase = makeCase(fn, details.counterexample[0] as unknown[], first.index, opts.codec)
    // The reported minimum is re-run once more on fresh processes.
    const finalRun = fresh()
    try {
      const r = await runSingle(fn, minimalCase, opts, finalRun)
      const confirmed = sameKind(r.verdict) ? r : last.v
      if (confirmed === null || !sameKind(confirmed.verdict)) return { ...base, status: "confirmed", minimal: null }
      return {
        ...base,
        status: "confirmed",
        minimal: {
          input: minimalCase.args.map(toJson),
          detail: confirmed.verdict.bucket === "divergence" ? confirmed.verdict.detail : "",
          node: describeNode(confirmed.node),
          lean: describeLean(confirmed.lean),
          shrinks: details.numShrinks,
          path: details.counterexamplePath ?? String(first.index),
        },
      }
    } finally {
      finalRun.oracle.close()
      finalRun.worker.close()
    }
  } finally {
    shrinker.oracle.close()
    shrinker.worker.close()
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
    const part = load.indexOf(Math.min(...load))
    load[part] = load[part]! + size.get(m)!
    parts.set(part, (parts.get(part) ?? new Set<string>()).add(m))
  }
  return parts
}

/** Run the DRT gate over `functions`. The report is deterministic for a
 * given seed, corpus and oracle: it holds no timings. */
export async function runDrt(opts: DrtOptions): Promise<DrtReport> {
  const log = opts.log ?? (() => {})
  const sorted = [...opts.functions].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
  const notRun: { key: string; reason: string }[] = []
  const runnable: DrtFunction[] = []
  // A declaration that writes one of its parameters: the caller observes the
  // update (ADR-EL-014: post-state is compared), but the oracle protocol
  // answers no post-state (EL-COMP-009 §7.2), so comparing the result alone
  // would pass it silently. It is a harness failure until the protocol
  // carries the post-state; reported once (by shard 0 of a `--jobs` run).
  const postState: HarnessRecord[] = []
  for (const fn of sorted) {
    if (!fn.exported) notRun.push({ key: fn.key, reason: "not exported: Node cannot call it (reached through the exported functions)" })
    else if (fn.refused !== null) notRun.push({ key: fn.key, reason: `no oracle: ${fn.refused}` })
    else if (fn.mutatesParams.length > 0) {
      const reason = `declares mutated parameter(s) ${fn.mutatesParams.map((i) => `#${i}`).join(", ")}: the oracle protocol answers no post-state, so the update the caller observes cannot be compared (EL-COMP-009 §8.3, ADR-EL-014)`
      notRun.push({ key: fn.key, reason })
      if (opts.shard === undefined || opts.shard.index === 0) postState.push({ key: fn.key, caseIndex: -1, input: [], detail: `not run: ${reason}` })
    } else {
      try {
        if (fn.params.length > 0) caseArbitrary(fn, opts.codec, opts.literals?.get(fn.module))
        runnable.push(fn)
      } catch (failure) {
        notRun.push({ key: fn.key, reason: `no generator: ${failure instanceof Error ? failure.message : String(failure)}` })
      }
    }
  }
  if (opts.shard !== undefined) {
    // A process shard (`--jobs`): whole modules, partitioned over the FULL
    // runnable set, so the shards are disjoint and cover it.
    const mine = partitionModules(runnable, opts.shard.count).get(opts.shard.index) ?? new Set<string>()
    runnable.splice(0, runnable.length, ...runnable.filter((f) => mine.has(f.module)))
  }
  const isolateModules = new Set(runnable.filter((f) => f.mutatesCaptures).map((f) => f.module))
  const jobs = Math.max(1, Math.min(opts.jobs ?? 1, runnable.length))
  const byModule = new Map<string, DrtFunction[]>()
  for (const fn of runnable) byModule.set(fn.module, [...(byModule.get(fn.module) ?? []), fn])
  const modules = [...byModule.keys()].sort()
  const laneOf = new Map<string, number>()
  for (const [lane, ms] of partitionModules(runnable, jobs)) for (const m of ms) laneOf.set(m, lane)
  const runs = new Map<string, FunctionRun>()
  const lanes: Lane[] = Array.from({ length: jobs }, () => ({ oracle: new OracleProcess(opts.oracle, opts.timeoutMs), workers: new Map() }))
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
          runs.set(fn.key, r)
          log(`${fn.key}: ${r.report.cases} cases, ok ${r.report.ok}, throw ${r.report.throw}, outside ${r.report.outOfModel}, divergences ${r.report.divergences}, harness ${r.report.harness}`)
          const left = remaining.get(fn.module)! - 1
          remaining.set(fn.module, left)
          if (left === 0) {
            lane.workers.get(fn.module)?.close()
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
  const functions = runnable.map((f) => runs.get(f.key)!.report)
  const unsolicited = lanes.reduce((n, lane) => n + lane.oracle.unsolicited, 0)
  const divergenceRecords: DivergenceRecord[] = []
  for (const fn of runnable) {
    const run = runs.get(fn.key)!
    for (const [kind, d] of [...run.divergent].sort(([a], [b]) => (a < b ? -1 : 1))) {
      log(`investigating ${fn.key} ${kind} (case ${d.first.index})`)
      divergenceRecords.push(await investigate(fn, kind, d.first, d.firstVerdict.bucket === "divergence" ? d.firstVerdict.detail : "", d.count, opts))
    }
  }
  // Records with no run of their own follow the runs' (the order `mergeReports` restores).
  const harness = [...runnable.flatMap((f) => runs.get(f.key)!.harness), ...postState]
  if (unsolicited > 0) harness.push({ key: "(oracle)", caseIndex: -1, input: [], detail: `the oracle wrote ${unsolicited} answer line(s) with no request pending: answers cannot be paired with requests (EL-COMP-009 §7.1)` })
  return finalizeReport(opts, functions, notRun, divergenceRecords, harness)
}

const byKey = <T extends { readonly key: string }>(a: T, b: T): number => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)

/** The report from its parts: totals, warnings and the verdict are derived,
 * never carried, so a merged report equals the single-process one. */
function finalizeReport(
  opts: Pick<DrtOptions, "profile" | "seed" | "casesPerFunction" | "timeoutMs">,
  functions: readonly FunctionReport[],
  notRun: readonly { readonly key: string; readonly reason: string }[],
  divergences: readonly DivergenceRecord[],
  harness: readonly HarnessRecord[],
): DrtReport {
  const outside = new Map<string, number>()
  for (const f of functions) for (const [r, c] of Object.entries(f.outside)) outside.set(r, (outside.get(r) ?? 0) + c)
  const sum = (pick: (f: FunctionReport) => number): number => functions.reduce((a, f) => a + pick(f), 0)
  const warnings: string[] = []
  for (const f of functions) {
    if (f.outOfModelRatio > 0.5) warnings.push(`${f.key}: ${Math.round(f.outOfModelRatio * 100)} % of the cases are outside the model (${Object.entries(f.outside).map(([r, c]) => `${r} ${c}`).join(", ")}): add preconditions or SMT inputs (T-PS-05)`)
    if (f.ok + f.throw === 0) warnings.push(`${f.key}: no case agreed on a value (nothing was compared)`)
  }
  const flaky = divergences.filter((d) => d.status === "flaky").length
  const totals = {
    functions: functions.length,
    cases: sum((f) => f.cases),
    agree: sum((f) => f.ok + f.throw),
    ok: sum((f) => f.ok),
    throw: sum((f) => f.throw),
    outOfModel: sum((f) => f.outOfModel),
    outside: sortedRecord(outside),
    divergences: sum((f) => f.divergences),
    flaky,
    harness: harness.length,
  }
  const pass = totals.divergences === 0 && totals.harness === 0 && flaky === 0 && totals.cases === totals.agree + totals.outOfModel + totals.divergences + sum((f) => f.harness)
  return {
    format: "tsl-drt-report/0",
    profile: opts.profile,
    seed: opts.seed,
    casesPerFunction: opts.casesPerFunction,
    timeoutMs: opts.timeoutMs,
    verdict: pass ? "pass" : "fail",
    totals,
    functions,
    notRun,
    warnings,
    blindSpots: BLIND_SPOTS,
    divergences,
    harness,
  }
}

/** Merge the reports of disjoint shards of one run (`--jobs` processes)
 * into the report one process would have written. */
export function mergeReports(parts: readonly DrtReport[]): DrtReport {
  const first = parts[0]
  if (first === undefined) throw new Error("drt: no shard reports to merge")
  for (const p of parts) {
    if (p.profile !== first.profile || p.seed !== first.seed || p.casesPerFunction !== first.casesPerFunction || p.timeoutMs !== first.timeoutMs) throw new Error("drt: shard reports of different runs")
  }
  const functions = parts.flatMap((p) => p.functions).sort(byKey)
  if (new Set(functions.map((f) => f.key)).size !== functions.length) throw new Error("drt: shards overlap")
  const notRun = [...new Map(parts.flatMap((p) => p.notRun).map((n) => [n.key, n] as const)).values()].sort(byKey)
  const divergences = parts.flatMap((p) => p.divergences).sort((a, b) => byKey(a, b) || (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0))
  const order = new Map(functions.map((f, i) => [f.key, i] as const))
  const harness = parts.flatMap((p) => p.harness).map((h, i) => [h, i] as const)
    .sort(([a, i], [b, j]) => (order.get(a.key) ?? Infinity) - (order.get(b.key) ?? Infinity) || i - j).map(([h]) => h)
  return finalizeReport(first, functions, notRun, divergences, harness)
}

/** The one-line label of a verdict (re-exported for the CLI table). */
export { verdictLabel }
