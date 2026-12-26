import { spawn } from "node:child_process"
import type { OracleChild } from "node:child_process"
import { resolve } from "node:path"
import { createInterface } from "node:readline"
import type { TsirModule, TslValue, ValueCodec } from "@ts-lean/tsir"
import { programTypeTable, toJson, valueCodec } from "@ts-lean/tsir"
import { helperEnded, helperStarted } from "../../../drt/src/helper-watch.ts"
import type { OracleEntry } from "../../src/oracle.ts"

/** What the native-oracle tests share: `oracle.test.ts` (the corpus) and `oracle-native.test.ts` (the fixture), one file until
 * T-P6-119: the oracle process, Node's side, and the comparison of the two. */

export const REPO = resolve(import.meta.dirname, "../../../..")
/** The differential run's seed (CONVENTIONS §2: fixed and logged). */
export const SEED = 0x5eed4020
/** The first wait for an oracle answer, and the longer one a retry gets (T-TRK-03; same shape as packages/drt/test/run.test.ts). */
export const FIRST_BUDGET_MS = 5000
export const RETRY_BUDGET_MS = 20000
/** T-TRK-03: a request that outlived `FIRST_BUDGET_MS` where Node diverged too. The expected outcome is "no answer",
 * but the old fixed wait gave the oracle `RETRY_BUDGET_MS` to answer (a translation that bounds a loop by fuel answers
 * after seconds, not never), so its process is kept running, off to the side, until that deadline; a value answer
 * (`ok`/`throw`) on it is a disagreement, reported by `settleDivergent`. A `fail` answer is the model's own classified
 * failure (the `outside:fail:*` verdict, never a value), which a CPU-bound model run reaches after a time that depends
 * on the machine, not on correctness (T-TRK-36): it is accepted only when listed in `LATE_FAILS` with that reason. */
interface Watched {
  readonly child: OracleChild
  readonly request: string
  answer: string | null
  readonly deadline: Promise<void>
}
export const watched: Watched[] = []

/** T-TRK-36: the Node-divergent requests whose model run terminates in a classified failure, and that failure's reason.
 * `sumUpTo(+Inf)`: JavaScript's `i++` stops changing at 2^53 (Node diverges), while the model stops with `unsafeNumber`
 * once the sum leaves the safe integers (about 1.34e8 iterations, about 16 s of CPU for the native probe). Whether that
 * answer lands before `RETRY_BUDGET_MS` depends on the machine's load, so both "no answer" and this answer pass. */
const LATE_FAILS: ReadonlyMap<string, string> = new Map([
  [JSON.stringify({ fn: "v:packages/translate/test/fixtures/oracle/input.ts#sumUpTo", args: ["+Inf"] }), "unsafeNumber"],
])

/** Wait out the deadlines of every watched process, kill them, and fail on a late answer that is not a listed
 * classified failure (T-TRK-36): a late `ok`/`throw`, an unlisted request's `fail`, or a listed one's other reason. */
export async function settleDivergent(): Promise<void> {
  await Promise.all(watched.map((w) => w.deadline))
  const all = watched.splice(0)
  const late = all.filter((w) => w.answer !== null)
  const accepted = late.filter((w) => {
    const outcome = leanOutcome(w.answer)
    return outcome.k === "fail" && LATE_FAILS.get(w.request) === outcome.reason
  })
  if (accepted.length > 0) console.log(`T-TRK-36 late classified failures (accepted): ${accepted.map((w) => `${w.request} -> ${w.answer}`).join("; ")}`)
  const rejected = late.filter((w) => !accepted.includes(w))
  if (rejected.length > 0) {
    throw new Error(`the oracle answered a request that Node diverged on, after the first ${FIRST_BUDGET_MS} ms: ${rejected.map((w) => `${w.request} -> ${w.answer}`).join("; ")}`)
  }
}

/** Start an oracle that ends with this process, whatever ends it and whatever the oracle is computing (T-P6-391). Every
 * oracle of these tests starts here. */
export function startOracle(command: string, args: readonly string[], cwd: string): OracleChild {
  const child = spawn(command, args, { cwd, detached: true, stdio: ["pipe", "pipe", "pipe"] })
  helperStarted(child.pid)
  child.on("exit", () => helperEnded(child.pid))
  return child
}

/** A long-lived oracle process: one request line in, one outcome line out. */
export class Oracle {
  private child!: OracleChild
  private lines: string[] = []
  private waiter: ((line: string) => void) | null = null
  exited = false

  private readonly command: string
  private readonly args: readonly string[]
  private readonly cwd: string

  constructor(command: string, args: readonly string[], cwd: string) {
    this.command = command
    this.args = args
    this.cwd = cwd
    this.start()
  }

  private start(): void {
    const child = startOracle(this.command, this.args, this.cwd)
    this.child = child
    this.lines = []
    this.waiter = null
    this.exited = false
    child.on("exit", () => {
      if (this.child === child) this.exited = true
    })
    child.stderr.resume()
    createInterface({ input: child.stdout }).on("line", (line: string) => {
      if (this.child !== child) {
        const w = watched.find((x) => x.child === child)
        if (w !== undefined && w.answer === null) w.answer = line
        return
      }
      if (this.waiter !== null) {
        const w = this.waiter
        this.waiter = null
        w(line)
      } else this.lines.push(line)
    })
  }

  /** Replace the process by a fresh one (a timed-out request leaves it busy, EL-COMP-009 §7). */
  restart(): void {
    this.close()
    this.start()
  }

  /** T-TRK-03: ask within `FIRST_BUDGET_MS`. A request that outlives it is a
   * divergence only when the caller already knows the TypeScript side diverges
   * (`expectTimeout`: the timeout is the expected outcome, no retry; the busy
   * process is kept watched until `RETRY_BUDGET_MS` after the request, see
   * `settleDivergent`, and this oracle continues on a fresh one). Otherwise
   * the first budget may be a loaded machine, not a divergence: the process is
   * restarted (it is still busy) and the request is asked ONCE more, with
   * `RETRY_BUDGET_MS`. A second timeout is returned as `null`, i.e. a timeout
   * verdict that the caller's assertions reject for a case Node answered. */
  async askBudgeted(request: unknown, expectTimeout: boolean): Promise<string | null> {
    const first = await this.ask(request, FIRST_BUDGET_MS)
    if (first !== null) return first
    if (expectTimeout) {
      const child = this.child
      const deadline = new Promise<void>((done) => {
        setTimeout(() => {
          child.kill("SIGKILL")
          done()
        }, RETRY_BUDGET_MS - FIRST_BUDGET_MS)
      })
      watched.push({ child, request: JSON.stringify(request), answer: null, deadline })
      this.start()
      return null
    }
    this.restart()
    return this.ask(request, RETRY_BUDGET_MS)
  }

  /** The answer line, or `null` when none arrives within `ms` (div?). */
  ask(request: unknown, ms: number): Promise<string | null> {
    this.child.stdin.write(`${JSON.stringify(request)}\n`)
    const queued = this.lines.shift()
    if (queued !== undefined) return Promise.resolve(queued)
    return new Promise((done) => {
      const timer = setTimeout(() => {
        this.waiter = null
        done(null)
      }, ms)
      this.waiter = (line) => {
        clearTimeout(timer)
        done(line)
      }
    })
  }

  close(): void {
    this.child.stdin.end()
    this.child.kill("SIGKILL")
  }
}

/* ---------------- Node side and comparison ---------------- */

export type Outcome =
  | { readonly k: "ok"; readonly v: unknown }
  | { readonly k: "throw"; readonly v: unknown }
  | { readonly k: "fail"; readonly reason: string }
  | { readonly k: "none"; readonly reason: string }
  | { readonly k: "error"; readonly message: string }
  | { readonly k: "timeout" }
  | { readonly k: "nodeStack" }
  /** Node returned a value that is not of the declared result type: only an ASSUMED fact Node violated can do that (the
   * cast `JSON.parse(s) as T` of a text that is no `T`, T-P5-09), so it agrees with nothing but a model failure. */
  | { readonly k: "nodeIllTyped"; readonly reason: string }

export function leanOutcome(line: string | null): Outcome {
  if (line === null) return { k: "timeout" }
  const j = JSON.parse(line) as Record<string, unknown>
  if ("ok" in j) return { k: "ok", v: j.ok }
  if ("throw" in j) return { k: "throw", v: j.throw }
  if ("fail" in j) return { k: "fail", reason: String(j.fail) }
  if ("none" in j) return { k: "none", reason: String(j.none) }
  return { k: "error", message: String(j.error) }
}

export function contextOf(modules: readonly TsirModule[]): ValueCodec {
  return valueCodec(programTypeTable(modules))
}

/** Node's outcome. `awaited`: the function is `async` (its TSIR `effects.async`, T-P5-05): it rejects instead of
 * throwing, so its promise is awaited and the rejection is its throw (EL-COMP-011 §11). */
export async function nodeOutcome(exports: Record<string, unknown>, entry: OracleEntry, args: readonly TslValue[], codec: ValueCodec, awaited = false): Promise<Outcome> {
  // A monomorphized instance runs through its generic's export (T-P4-17): the module exports no `f__<key>`.
  const target = exports[entry.exportName]
  let value: unknown
  try {
    const result = entry.kind === "constant"
      ? target
      : (target as (...xs: unknown[]) => unknown)(...args.map((a, i) => codec.decode(a, entry.params[i]!)))
    value = awaited ? await result : result
  } catch (error) {
    if (error instanceof RangeError && /call stack/.test(error.message)) return { k: "nodeStack" }
    const thrownType = entry.throws !== null && entry.throws !== "opaque" ? entry.throws : null
    return { k: "throw", v: toJson(thrownType === null ? codec.encodeUntyped(error) : codec.encode(error, thrownType)) }
  }
  const encoded = codec.encodeAt(value, entry.result)
  return encoded.ok ? { k: "ok", v: toJson(encoded.value) } : { k: "nodeIllTyped", reason: `${encoded.path}: ${encoded.reason}` }
}

/** The comparison's equivalences (EL-COMP-009 §2, §7.4): `-0` is `int 0` in
 * the model, a fraction carries no magnitude on the Lean side, and an
 * optional field that is absent equals one that is `undefined`. */
function norm(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(norm)
  if (v === null || typeof v !== "object") return v
  const o = v as Record<string, unknown>
  if ("negZero" in o) return { int: "0" }
  if ("frac" in o) return { frac: "" }
  if ("rec" in o) {
    return { rec: (o.rec as [string, unknown][]).filter(([, x]) => !(x !== null && typeof x === "object" && "undef" in (x as object))).map(([k, x]) => [k, norm(x)]) }
  }
  return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, norm(x)]))
}

export type Verdict = "agree" | `outside:${string}` | "disagree"

export function classify(node: Outcome, lean: Outcome): Verdict {
  if (lean.k === "fail") return `outside:fail:${lean.reason}`
  if (lean.k === "none") return `outside:none:${lean.reason}`
  if (lean.k === "timeout") return "outside:div?"
  if (node.k === "nodeStack") return "outside:node-stack"
  if (lean.k === "error") return "disagree"
  if ((node.k === "ok" && lean.k === "ok") || (node.k === "throw" && lean.k === "throw")) {
    return JSON.stringify(norm(node.v)) === JSON.stringify(norm(lean.v)) ? "agree" : "disagree"
  }
  return "disagree"
}

/* ---------------- seeded inputs from TSIR types ---------------- */

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
