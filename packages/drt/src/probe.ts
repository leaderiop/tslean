import type { ValueCodec } from "@ts-lean/tsir"
import { calledWith } from "./as-called.ts"
import { openTsRunner } from "./tsrunner.ts"
import type { FoundCall, NoneTried, ObjectAt, ObjectCall, TsFault, TsOutcome, TsRunner } from "./tsrunner.ts"
import type { LeanAnswer, NodeCapture, Verdict } from "./compare.ts"
import { OracleProcess, captureNode, classifyCase, handedIn, makeCase, nodeCall, signatureOf } from "./run.ts"
import type { DrtCase, DrtFunction, OracleCommand } from "./run.ts"

/* T-RUN-03 (D-06 Decision 6, EL-COMP-009 §7): the differential probe, the one
 * "one input on both sides" operation. It runs an input on the real TypeScript
 * (the one runner, `tsrunner.ts`) and on the Lean oracle (`OracleProcess`), and
 * classifies the pair with the DRT comparator. DRT's confirmation, shrinking and
 * time-sensitive retries use it with fresh processes per probe; SMT replay (the
 * cli adapter) uses it once per attempt. It generalises the old single-case runner.
 *
 * The probe never rejects: every failure is data (a `ts` outcome, a `lean` side
 * `skipped`, a `harness` verdict). Isolation governs the TypeScript module state
 * only (`per-call`: a fresh module per call; `per-module`: calls share it); a
 * probe owns one long-lived oracle process, so "a fresh oracle process" is a
 * fresh probe. */

/** Where the oracle comes from: a built executable, a reason there is none (every Lean side is then
 * `skipped` with that reason), or either of those on demand. The thunk is called at most once, and
 * only when some call reaches the Lean side (no refusal, every argument encodable), so a corpus
 * run builds `tsl-oracle` only when a replay can use it. A thunk may be asynchronous (T-RUN-09: `analyze` builds the oracle
 * without blocking the event loop, so a signal is handled while `lake` runs); every call that reaches the Lean side
 * while it is pending waits for the same build. */
export type OracleSource = OracleCommand | { readonly unavailable: string } | (() => OracleCommand | { readonly unavailable: string } | Promise<OracleCommand | { readonly unavailable: string }>)

export interface ProbeEnv {
  readonly codec: ValueCodec
  /** Per-call budget on each side (ms). */
  readonly timeoutMs: number
  /** `TsRunnerOptions.patienceMs`, and how long the oracle may stand still (absent: the default). */
  readonly patienceMs?: number
  readonly oracle: OracleSource
}

/** The patience of an environment as a runner option (none stated: none passed on). */
export const patienceOf = (env: { readonly patienceMs?: number }): { readonly patienceMs?: number } => (env.patienceMs === undefined ? {} : { patienceMs: env.patienceMs })

export type LeanSide =
  | { readonly k: "answered"; readonly answer: LeanAnswer }
  | { readonly k: "skipped"; readonly reason: string }

export interface ProbeRun {
  /** What the real TypeScript did (the runner's own outcome). */
  readonly ts: TsOutcome
  /** The DRT view of `ts` (total). */
  readonly node: NodeCapture
  readonly lean: LeanSide
  /** `classifyCase(node, lean)` when Lean answered, else `null`. */
  readonly verdict: Verdict | null
  /** The oracle request line (tsl-value/0), when the arguments were encodable. */
  readonly request: string | null
  /** The runner faults (D-06 A1) that surfaced while this call ran: unhandled rejections and uncaught
   * exceptions of the module, which belong to no call. A fault never changes `ts`, `node` or `verdict`. */
  readonly faults: readonly TsFault[]
  /** Answer lines the oracle process wrote with no request pending since the previous call of this probe (EL-COMP-009
   * section 7.1: answers cannot then be paired with requests, so the Lean side of this call is suspect). Always 0 when
   * the Lean side was skipped. */
  readonly unsolicited: number
}

export interface DifferentialProbe {
  /** One input given as the JS arguments the real call receives (bigint allowed); the oracle line is
   * encoded from them per `fn.params`. The Lean side is skipped, in this order, when `fn` has no oracle entry (`refused`),
   * when an argument has no tsl-value/0 form, when the caller says so (`skipLean`: the reason, verbatim) and when the oracle
   * is unavailable; the TypeScript side runs in every case. `objects`: the objects of `args` that Node gets from a call (T-P6-648); the oracle gets
   * their fields. Never rejects. */
  run(fn: DrtFunction, args: readonly unknown[], skipLean?: string, objects?: readonly ObjectAt[]): Promise<ProbeRun>
  /** `TsRunner.find`, in a worker with the module of `fn`. */
  find(fn: DrtFunction, calls: readonly ObjectCall[], want: unknown): Promise<FoundCall | NoneTried | undefined>
  /** One generated DRT case: Node receives the arguments decoded from the case's own encoding, the oracle
   * its request line (an ill-typed sample is still sent, so the comparator reports it as a harness defect). Never rejects. */
  runCase(fn: DrtFunction, c: DrtCase): Promise<ProbeRun>
  /** Closes every runner and the oracle process. */
  close(): void
}

const messageOf = (failure: unknown): string => (failure instanceof Error ? failure.message : String(failure))

/** The argument that has no tsl-value/0 form, named as the report names it. */
const argumentReason = (fn: DrtFunction, index: number, what: string): string => `argument ${fn.paramNames?.[index] ?? `#${index}`} (${what})`

export function openDifferentialProbe(env: ProbeEnv, isolation: "per-call" | "per-module"): DifferentialProbe {
  const runners = new Map<string, TsRunner>()
  let oracle: OracleProcess | null = null
  let source: OracleCommand | { readonly unavailable: string } | undefined
  let closed = false
  let attributed = 0 // stray oracle lines already reported on an earlier run

  const runnerOf = (fn: DrtFunction): TsRunner => {
    // A declaration that reads the clock runs on a runner that observes it (T-P6-60); the module's others keep the engine's `Date`.
    const observeClock = fn.readsClock === true
    const key = `${observeClock ? "clock" : "plain"}:${fn.modulePath}`
    let runner = runners.get(key)
    if (runner === undefined) {
      runner = openTsRunner(fn.modulePath, { timeoutMs: env.timeoutMs, isolation, observeClock, ...handedIn([fn], env.codec), ...patienceOf(env) })
      runners.set(key, runner)
    }
    return runner
  }

  let sourcing: Promise<OracleCommand | { readonly unavailable: string }> | undefined

  /** The oracle process, or why there is none. */
  const oracleOf = async (): Promise<OracleProcess | { readonly unavailable: string }> => {
    if (oracle !== null) return oracle
    if (source === undefined) {
      sourcing ??= (async () => {
        try {
          return typeof env.oracle === "function" ? await env.oracle() : env.oracle
        } catch (failure) {
          return { unavailable: messageOf(failure) }
        }
      })()
      source = await sourcing
    }
    if ("unavailable" in source) return source
    if (closed) return { unavailable: "the probe was closed" }
    oracle ??= new OracleProcess(source, env.timeoutMs, env.patienceMs)
    return oracle
  }

  const execute = async (fn: DrtFunction, c: DrtCase, tsArgs: readonly unknown[], skip: string | null, request: string | null, objects?: readonly ObjectAt[]): Promise<ProbeRun> => {
    const runner = runnerOf(fn)
    const faultsBefore = runner.faults().length
    let lean: Promise<LeanSide>
    let unproved: Verdict | null = null
    const skipped = fn.refused === null ? skip : `no oracle entry: ${fn.refused}`
    if (skipped !== null) lean = Promise.resolve({ k: "skipped", reason: skipped })
    else {
      lean = oracleOf().then((o): Promise<LeanSide> | LeanSide =>
        "unavailable" in o ? { k: "skipped", reason: o.unavailable } : o.askCase(c.request).then((asked): LeanSide => {
          unproved = asked.unproved
          return { k: "answered", answer: asked.answer }
        }),
      )
    }
    const call = { ...nodeCall(fn, c, env.codec), args: [...tsArgs], ...(objects === undefined ? {} : { objects }) }
    const [leanSide, outcomes] = await Promise.all([lean, runner.run([call])])
    await runner.settle() // per-module: the faults of what the call left pending (per-call settled before its reply)
    const ts = outcomes[0]!
    const wellTyped = skip === null || !c.illTyped
    const node: NodeCapture = wellTyped ? captureNode(fn, c, ts, env.codec) : { k: "harness", message: skip ?? "the arguments have no tsl-value/0 form" }
    const verdict = leanSide.k === "answered" ? unproved ?? classifyCase(c, node, leanSide.answer, signatureOf(fn), env.codec) : null
    // A stray line is read when it arrives (the answer and a stray line in one chunk arrive together): one that comes
    // later is reported by the next run.
    const strays = oracle === null || leanSide.k !== "answered" ? 0 : oracle.unsolicited - attributed
    attributed += strays
    return { ts, node, lean: leanSide, verdict, request, faults: runner.faults().slice(faultsBefore), unsolicited: strays }
  }

  /** A probe whose own machinery failed is still a result: the call died, the Lean side did not run. */
  const failed = (failure: unknown): ProbeRun => ({
    ts: { k: "runner", cause: "died", message: `probe failure: ${messageOf(failure)}` },
    node: { k: "harness", message: `probe failure: ${messageOf(failure)}` },
    lean: { k: "skipped", reason: `probe failure: ${messageOf(failure)}` },
    verdict: null,
    request: null,
    faults: [],
    unsolicited: 0,
  })

  const closedRun = (): ProbeRun => ({
    ts: { k: "runner", cause: "died", message: "the probe was closed" },
    node: { k: "harness", message: "the probe was closed" },
    lean: { k: "skipped", reason: "the probe was closed" },
    verdict: null,
    request: null,
    faults: [],
    unsolicited: 0,
  })

  return {
    async find(fn, calls, want): Promise<FoundCall | NoneTried | undefined> {
      return closed ? undefined : await runnerOf(fn).find(calls, want)
    },
    async run(fn, args, skipLean, objects): Promise<ProbeRun> {
      if (closed) return closedRun()
      try {
        for (let i = 0; i < fn.params.length; i += 1) {
          const encoded = env.codec.encodeAt(args[i], fn.params[i]!)
          if (!encoded.ok) {
            const c = makeCase(fn, [], 0, env.codec)
            return await execute(fn, { ...c, illTyped: true }, args, `${argumentReason(fn, i, encoded.path)}: ${encoded.reason}`, null, objects)
          }
        }
        const c = makeCase(fn, args, 0, env.codec)
        if (c.illTyped) return await execute(fn, c, args, `argument of ${fn.name}: ${c.illTypedReason ?? "ill-typed"}`, null, objects)
        return await execute(fn, c, args, skipLean ?? null, c.request, objects)
      } catch (failure) {
        return failed(failure)
      }
    },
    async runCase(fn, c): Promise<ProbeRun> {
      if (closed) return closedRun()
      try {
        // The case's own encoding is what both sides receive: Node decodes it, the oracle reads its request line.
        const tsArgs = calledWith(fn, c, env.codec).args
        return await execute(fn, c, tsArgs, null, c.request)
      } catch (failure) {
        return failed(failure)
      }
    },
    close(): void {
      closed = true
      for (const runner of runners.values()) runner.close()
      runners.clear()
      oracle?.close()
    },
  }
}
