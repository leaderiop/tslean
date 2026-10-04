import { Worker } from "node:worker_threads"
import { isAbsolute, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { typeTable, valueCodec } from "@ts-lean/tsir"
import type { TslValue, TsirType, ValueCodec } from "@ts-lean/tsir"

/** A differential-testing call request: import the real TypeScript module
 * (Node type stripping), invoke `exportName` with `args`, and capture the
 * outcome plus the post-state of the arguments.
 *
 * `args` are plain JS values (already decoded); they must be structured-clone
 * compatible — the model produces no functions, so captured values are. The
 * worker hands back the argument values it actually passed to the callee, so
 * mutations of owned parameters are visible as post-state. */
export interface TsRunRequest {
  /** Path to the user's `.ts` module (absolute, or relative to the cwd). */
  readonly modulePath: string
  readonly exportName: string
  readonly args: readonly unknown[]
  /** Type guidance used to encode results, post-state and thrown values as
   * tsl-value; `null`/absent encodes structurally. */
  readonly argTypes?: readonly (TsirType | null)[]
  readonly resultType?: TsirType | null
  readonly thrownType?: TsirType | null
  /** The codec that encodes at the types above; absent, only untyped (`null`) positions can be encoded. */
  readonly codec?: ValueCodec
  /** Per-call timeout (default 5000 ms): a call exceeding it terminates the
   * worker and reports `timeout`. */
  readonly timeoutMs?: number
}

/** A post-state argument tsl-value/0 cannot represent (e.g. a bigint):
 * recorded, never thrown (T-BUG-01). */
export interface OutsideModel {
  readonly k: "outside"
  readonly reason: string
}

/** The captured outcome. `postArgs` are the arguments re-encoded after the
 * call — for backward functions the callee's mutation of an owned parameter
 * shows up here. An entry tsl-value/0 cannot represent is `OutsideModel`
 * rather than failing the whole outcome. A `{shared}` envelope captured for
 * T-PS-04 replay decodes through the same `decodeArgs` entry point. */
export type TsRunOutcome =
  | { readonly status: "ok"; readonly result: TslValue; readonly postArgs: readonly (TslValue | OutsideModel)[] }
  | { readonly status: "thrown"; readonly thrown: TslValue; readonly postArgs: readonly (TslValue | OutsideModel)[] }
  | { readonly status: "timeout"; readonly timeoutMs: number }
  | { readonly status: "error"; readonly message: string }

const DEFAULT_TIMEOUT_MS = 5000

/** Eval-worker bootstrap: runs as CommonJS, so `require` is available; the
 * user module is imported by absolute file URL and type stripping applies by
 * extension. A throw of the called function comes back as a `done` message
 * with `ok: false`; a module that fails to load is an `error` message; `args` echoes the possibly-mutated argument values. */
const WORKER_SOURCE = `
// The user module specifier is only known at call time (DRT imports arbitrary
// captured modules), so a dynamic import is required here by design.
const { workerData, parentPort } = require("node:worker_threads")
async function main() {
  // A module that fails to load (missing file, syntax error, a throwing
  // top-level statement) is a runner error, never a "thrown" outcome of the
  // called function: conflating them let a replay "confirm" a counterexample
  // against a module that does not exist (T-PS-11).
  let mod
  try {
    mod = await import(workerData.moduleUrl)
  } catch (failure) {
    parentPort.postMessage({
      kind: "error",
      message: "tsl-value: cannot load module: " + (failure instanceof Error ? failure.message : String(failure)),
    })
    return
  }
  let outcome
  try {
    const fn = mod[workerData.exportName]
    if (typeof fn !== "function") {
      parentPort.postMessage({
        kind: "error",
        message: "tsl-value: export " + JSON.stringify(workerData.exportName) + " is not a function",
      })
      return
    }
    outcome = { ok: true, value: await fn(...workerData.args) }
  } catch (thrown) {
    outcome = { ok: false, value: thrown }
  }
  // Posting is outside the call's try: a result the structured clone cannot
  // copy (a function, an accessor that throws) is a runner error, never
  // a "thrown" outcome of the called function — replay confirms throws.
  try {
    parentPort.postMessage({ kind: "done", ok: outcome.ok, value: outcome.value, args: workerData.args })
  } catch (failure) {
    parentPort.postMessage({
      kind: "error",
      message: "tsl-value: cannot post the outcome: " + (failure instanceof Error ? failure.message : String(failure)),
    })
  }
}
main()
`

interface RawMessage {
  readonly kind: "done" | "error"
  readonly ok?: boolean
  readonly value?: unknown
  readonly args?: readonly unknown[]
  readonly message?: string
}

const NO_TYPES: ValueCodec = valueCodec(typeTable([]))

/** Encode at the declared type through the codec, or structurally (`encodeUntyped`) at a raw position;
 * a value with no encoding at its type throws `TslValueError`. */
function encodeAtOrRaw(codec: ValueCodec | undefined, x: unknown, ty: TsirType | null | undefined): TslValue {
  const c = codec ?? NO_TYPES
  return ty === null || ty === undefined ? c.encodeUntyped(x) : c.encode(x, ty)
}

function encodeThrown(thrown: unknown, thrownType: TsirType | null | undefined, codec?: ValueCodec): TslValue {
  if (thrown instanceof Error) {
    // Error objects carry no enumerable model state; the message is the
    // observable content (EL-COMP-009 §5 strings).
    return { k: "str", value: thrown.message }
  }
  return encodeAtOrRaw(codec, thrown, thrownType)
}

/** Call the real module export in a fresh worker thread and capture the
 * outcome and argument post-state as tsl-value.
 *
 * Every call gets a fresh worker, so module-level state resets between calls:
 * two calls of the same function each observe the module's initial state.
 * The corpus MUST NOT rely on module-level state — flagged as an assumption
 * for DRT reports (ADR-EL-014). */
export async function runTs(request: TsRunRequest): Promise<TsRunOutcome> {
  const timeoutMs = request.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const moduleUrl = pathToFileURL(
    isAbsolute(request.modulePath) ? request.modulePath : resolve(request.modulePath),
  ).href
  const worker = new Worker(WORKER_SOURCE, {
    eval: true,
    workerData: { moduleUrl, exportName: request.exportName, args: [...request.args] },
  })

  return new Promise<TsRunOutcome>((resolveOutcome) => {
    let settled = false
    const finish = (outcome: TsRunOutcome): void => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      void worker.terminate()
      resolveOutcome(outcome)
    }
    const timer = setTimeout(() => {
      finish({ status: "timeout", timeoutMs })
    }, timeoutMs)
    worker.on("message", (payload: unknown) => {
      if (settled) return
      const raw = payload as RawMessage
      if (raw.kind === "error") {
        finish({ status: "error", message: raw.message ?? "unknown runner error" })
        return
      }
      // Each post-arg is encoded on its own: one that tsl-value/0 cannot
      // represent (e.g. a bigint) becomes OutsideModel, it never fails the
      // whole outcome (T-BUG-01).
      const postArgs: (TslValue | OutsideModel)[] = request.args.map((_, i) => {
        try {
          return encodeAtOrRaw(request.codec, raw.args?.[i], request.argTypes?.[i])
        } catch (error) {
          return { k: "outside", reason: error instanceof Error ? error.message : String(error) }
        }
      })
      if (raw.ok) {
        try {
          finish({
            status: "ok",
            result: encodeAtOrRaw(request.codec, raw.value, request.resultType),
            postArgs,
          })
        } catch (error) {
          finish({
            status: "error",
            message: `tsl-value: result outside the model: ${error instanceof Error ? error.message : String(error)}`,
          })
        }
        return
      }
      try {
        finish({
          status: "thrown",
          thrown: encodeThrown(raw.value, request.thrownType, request.codec),
          postArgs,
        })
      } catch (error) {
        finish({
          status: "error",
          message: `tsl-value: thrown value outside the model: ${error instanceof Error ? error.message : String(error)}`,
        })
      }
    })
    worker.on("error", (payload: unknown) => {
      finish({ status: "error", message: (payload as Error).message })
    })
    worker.on("exit", (payload: unknown) => {
      const code = payload as number
      if (!settled && code !== 0) {
        finish({ status: "error", message: `tsl-value: runner worker exited with code ${code}` })
      }
    })
  })
}

/** Decode tsl-value arguments for a call — the entry point T-PS-04 uses to
 * replay a captured counterexample through `runTs`. */
export function decodeArgs(
  args: readonly TslValue[],
  types: readonly (TsirType | null)[],
  codec: ValueCodec,
): unknown[] {
  return args.map((arg, i) => {
    const ty = types[i] ?? null
    if (ty === null) throw new Error(`tsl-value: argument ${i} has no declared type to decode at`)
    return codec.decode(arg, ty)
  })
}
