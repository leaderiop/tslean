import { TslValueError } from "@ts-lean/tsir"
import type { TslValue, TsirType, ValueCodec } from "@ts-lean/tsir"
import type { Erased, Thrown } from "./tsrunner.ts"

/* T-P5-03c — the DRT runner's Effect support (ADR-EL-014, ADR-EL-016, EL-COMP-011 §2, §5, §10).
 *
 * An Effect-returning export is not compared by what its call returns (a lazy description) but by what RUNNING it
 * produces. `TsRunner.runEffect(calls)` calls the export (or reads the constant) in the module's own worker, binds
 * the ports the computation requires, runs it with `Effect.runSyncExit` of the `effect` runtime the module itself
 * imports (resolved from the module's path, so `Effect.isEffect` and the runtime are the module's own instance),
 * and encodes the `Exit` on the three channels the model keeps distinct (EL-COMP-011 §2):
 *
 * - `success`: the success value `A`;
 * - `failure`: the typed failure `e : E` (`EffFault.fail e`);
 * - `defect`: an exception raised while the effect ran, or an `Effect.die` (`EffFault.die d`), as a `Thrown`
 *   (an `Error`'s constructor/name/message, or the value).
 *
 * Interruption is not modelled and unreachable in the admitted surface (§2); it is encoded as `interrupt`, never as
 * one of the three channels, so it can never agree with a model outcome. A failure whose cause holds no reason at
 * all (`Effect.failCause(Cause.empty)`) is `empty`, for the same reason. When the cause holds more than one reason
 * the FIRST decides the channel (the sequential runtime's own order) and `others` counts the rest.
 *
 * Ports (§5). The services record `R` is bound from two sources, both by port KEY (the runtime identity of a
 * `Context.Service`, the field name of the TSIR services record, §10):
 *
 * - the module's own `Layer` exports (`layers`, a constant or a builder called with its arguments): the
 *   fixture's real wiring;
 * - generated stubs (`stubs`): one operations record per key, each operation answering a scripted sequence of
 *   replies (the last one repeats), the shape the DRT samples from the operation's declared result type, and each
 *   required data field of the port bound to a plain value (T-P5-21; an optional field is left unbound).
 *
 * A port a layer binds wins over a stub of the same key (the layer is provided inside the stubs). Every stub
 * operation call is recorded in `portCalls`, in call order, with the argument values it received (read when the run
 * ends): the oracle quantifies over `R`, so a comparison needs the same stub AND the same calls on both sides.
 *
 * What the runner keeps out of the three channels (runner causes): an export that does not produce an Effect,
 * a layer reference that is not a `Layer` (or whose builder throws), an effect that needs an asynchronous boundary
 * (`runSyncExit` cannot finish it: the admitted surface is synchronous, EL-COMP-011 §7; its fiber is interrupted so
 * no timer of it outlives the call), and a module whose `effect` runtime cannot be loaded. A synchronous throw
 * of the call itself, BEFORE an Effect exists, is `threw`, exactly as for an ordinary call, and the engine's
 * call-stack limit, before or while the effect runs, is `stack`.
 *
 * Tagged data (§6, §10). A `Data.TaggedError`/`Data.Error`/`Schema.TaggedError` instance is an `Error`, so the
 * structured clone would keep only its message; a `Data.Class`/`Data.TaggedClass` instance would be flagged as a
 * class instance. Both are the RECORD of their own enumerable fields (plus `_tag`) in the model, so inside an
 * Effect outcome the runner reads them as records: they are not erased facts, and an `Error`-based one is copied
 * to a plain record before it leaves the worker. Every other class instance is still an `instance` fact.
 *
 * An Effect `Option`/`Result` (T-P5-18, EL-COMP-009 §7.6) keeps its `_tag` on the prototype, so the structured clone
 * would keep only `value` / `success` / `failure` (and `Option.some(undefined)` would capture as `Option.none()` with
 * one key more). Inside an Effect outcome the runner reads it as its tagged record, built in the worker:
 * `{_tag: "None"}`, `{_tag: "Some", value}`, `{_tag: "Success", success}`, `{_tag: "Failure", failure}`, the tag
 * first; it is no erased fact. `encodeEffectChannel` encodes such a record at the channel's declared type, the wire
 * form the Lean oracle answers (`TsLean.Lib.EffectOracle.encOption` / `encResult`). */

/** The library models of an Effect `Option` and `Result` (EL-COMP-011 §4, §10): `Option<A>` has one argument,
 * `Result<A, E>` two, the success first. */
export const EFFECT_OPTION_MODEL = "pkg:effect/Option#Option"
export const EFFECT_RESULT_MODEL = "pkg:effect/Result#Result"

const isPlainRecord = (x: unknown): x is Record<string, unknown> =>
  typeof x === "object" && x !== null && !Array.isArray(x) && [Object.prototype, null].includes(Object.getPrototypeOf(x))

/** The tagged record `x` must be: exactly `_tag` (one of `tags`) and the tag's payload key, or throw at `path`. */
function taggedRecord(x: unknown, tags: Readonly<Record<string, string | null>>, what: string, path: string): { readonly tag: string; readonly payload: string | null } {
  if (!isPlainRecord(x) || typeof x._tag !== "string" || !Object.hasOwn(tags, x._tag)) throw new TslValueError(`not the tagged record of an Effect ${what}`, path)
  const payload = tags[x._tag]!
  const expected = payload === null ? ["_tag"] : ["_tag", payload]
  const keys = Object.keys(x)
  if (keys.length !== expected.length || !expected.every((k) => keys.includes(k))) throw new TslValueError(`an Effect ${what} ${x._tag} has exactly the keys ${expected.join(", ")}`, path)
  return { tag: x._tag, payload }
}

/** Encode a value of an Effect run's success or failure channel at the channel's declared type (T-P5-18, EL-COMP-009
 * §7.6): an Effect `Option`/`Result` (through aliases, and nested directly in one another), as the runner captured it,
 * is `{rec: [["_tag", tag], [payload, v]]}` with the payload at its own type; any other type is `codec.encode`'s.
 * Throws `TslValueError` when `x` is not the tagged record the type needs. */
export function encodeEffectChannel(codec: ValueCodec, x: unknown, ty: TsirType, path = "$", dropped?: string[]): TslValue {
  const resolved = codec.types.resolve(ty)
  const t = resolved.k === "type" ? resolved.ty : ty
  const at = (tag: string, payload: string | null, payloadType: TsirType | undefined): TslValue => ({
    k: "rec",
    fields: [["_tag", { k: "str", value: tag }], ...(payload === null ? [] : [[payload, encodeEffectChannel(codec, (x as Record<string, unknown>)[payload], payloadType!, `${path}.${payload}`, dropped)] as const])],
  })
  if (t.k === "lib" && t.model === EFFECT_OPTION_MODEL && t.args.length === 1) {
    const { tag, payload } = taggedRecord(x, { None: null, Some: "value" }, "Option", path)
    return at(tag, payload, t.args[0])
  }
  if (t.k === "lib" && t.model === EFFECT_RESULT_MODEL && t.args.length === 2) {
    const { tag, payload } = taggedRecord(x, { Success: "success", Failure: "failure" }, "Result", path)
    return at(tag, payload, tag === "Success" ? t.args[0] : t.args[1])
  }
  if (dropped === undefined) return codec.encode(x, ty)
  const paths: string[] = []
  const encoded = codec.encodeAt(x, ty, paths)
  if (!encoded.ok) throw new TslValueError(encoded.reason, encoded.path)
  for (const p of paths) dropped.push(p.replace(/^\$/, () => path))
  return encoded.value
}

/** A `Layer` the module exports: a constant (`args` absent) or a builder function called with `args`. */
export interface LayerRef {
  readonly exportName: string
  readonly args?: readonly unknown[]
}

/** What a stub operation answers, one call at a time. */
export type StubReply =
  | { readonly k: "succeed"; readonly value: unknown }
  | { readonly k: "fail"; readonly error: unknown }
  | { readonly k: "die"; readonly defect: unknown }

/** A generated port: the operations record bound to `key`. Each operation answers its replies in order; the last repeats.
 * `data` (T-P5-21, EL-COMP-009 §7.6): the port's required data fields, bound in the same record as plain values (an
 * optional field of the port is never bound: it is absent, as the oracle's `none`). */
export interface PortStub {
  readonly key: string
  readonly ops: Readonly<Record<string, readonly [StubReply, ...StubReply[]]>>
  readonly data?: Readonly<Record<string, unknown>>
}

export interface EffectServices {
  /** Applied in order; the first is innermost, so it wins over a later one for a key both bind. */
  readonly layers: readonly LayerRef[]
  readonly stubs: readonly PortStub[]
}

/** One run of an Effect export. `kind: "constant"` reads an exported Effect value instead of calling the export. */
export interface EffectCall {
  readonly exportName: string
  readonly kind: "function" | "constant"
  readonly args: readonly unknown[]
  /** As `TsCall.rest`: the last argument is a rest list, spread at the call. */
  readonly rest?: boolean
  /** As `TsCall.timeoutMs`: one budget for the call AND the run of the effect. */
  readonly timeoutMs?: number | (() => number)
  readonly services: EffectServices
}

/** The `Exit` of a run, on the model's channels. */
export type EffectExit =
  | { readonly k: "success"; readonly value: unknown }
  | { readonly k: "failure"; readonly error: unknown }
  | { readonly k: "defect"; readonly defect: Thrown }
  /** Not modelled (EL-COMP-011 §2): never one of the three channels. */
  | { readonly k: "interrupt" }
  /** A failure whose cause holds no reason. */
  | { readonly k: "empty" }

/** One call of a stub operation: the port key, the operation, the argument values it received. */
export interface PortCall {
  readonly key: string
  readonly op: string
  readonly args: readonly unknown[]
}

/** Why the runner could not run an Effect export (beyond the causes of `TsOutcome`). */
export type EffectRunnerCause = "load" | "load-timeout" | "not-callable" | "uncloneable" | "died" | "starved" | "unstoppable" | "not-effect" | "async-effect" | "effect-runtime"

export type EffectOutcome =
  | {
      readonly k: "exit"
      readonly exit: EffectExit
      /** Further reasons of the cause after the one that decided `exit` (0 for a success or a one-reason failure). */
      readonly others: number
      readonly portCalls: readonly PortCall[]
      readonly argsAfter: readonly unknown[]
      /** Paths: `$` (success), `$<failure>`, `$<defect>`, `$arg<i>`, `$port<i>.arg<j>` (the i-th recorded port call). */
      readonly erased: readonly Erased[]
    }
  /** The call threw before it produced an Effect (an ordinary JavaScript throw, not a defect). */
  | { readonly k: "threw"; readonly thrown: Thrown; readonly argsAfter: readonly unknown[]; readonly erased: readonly Erased[] }
  | { readonly k: "stack" }
  | { readonly k: "timeout"; readonly ms: number }
  | { readonly k: "runner"; readonly cause: EffectRunnerCause; readonly message: string }

/** The worker half (spliced into the runner's worker source, after its helpers). It relies on the worker's
 * `walk`, `errorInfo`, `describe`, `NativePromise` and `workerData`, and captures what it needs from Node before
 * the user's module is imported. */
export const EFFECT_WORKER_SOURCE = String.raw`
const effectRequire = require("node:module").createRequire
const { fileURLToPath: effectPathOf, pathToFileURL: effectUrlOf } = require("node:url")
let effectLib = null
function effectRuntime() {
  if (effectLib === null) {
    effectLib = new NativePromise((resolve) => resolve(effectRequire(effectPathOf(workerData.moduleUrl)).resolve("effect")))
      .then((path) => import(effectUrlOf(path).href))
      .then((lib) => {
        // The bases of the tagged data classes (EL-COMP-011 §6): Data.Class/TaggedClass, and the yieldable error every
        // Data.Error/TaggedError/Schema.TaggedError extends.
        const bases = [lib.Data.Class.prototype, Object.getPrototypeOf(lib.Data.Error.prototype)]
        // An Effect Option/Result (T-P5-18) keeps its _tag on the prototype: it is read as its tagged record (taggedOf).
        const taggedOf = (v) => {
          if (lib.Option.isOption(v)) return lib.Option.isSome(v) ? { _tag: "Some", value: v.value } : { _tag: "None" }
          if (lib.Result.isResult(v)) return lib.Result.isSuccess(v) ? { _tag: "Success", success: v.success } : { _tag: "Failure", failure: v.failure }
          return null
        }
        return { lib, bases, taggedOf }
      })
  }
  return effectLib
}
function isDataOf(bases, taggedOf) {
  return (v) => {
    if (taggedOf(v) !== null) return true
    for (let p = Object.getPrototypeOf(v); p !== null; p = Object.getPrototypeOf(p)) if (bases.includes(p)) return true
    return false
  }
}
// A copy of v in which every Error-based data instance is the record of its own enumerable fields (the clone would keep only its message), and every Effect Option/Result the tagged record taggedOf reads (T-P5-18: the clone would drop its prototype's _tag, so Some(undefined) and None would capture alike). A container is rebuilt only when it holds one; anything else is v itself, so the clone (and the erased facts already read from v) are unchanged.
function asRecords(v, isData, taggedOf, depth, seen) {
  if (v === null || typeof v !== "object" || depth > 64 || seen.has(v)) return v
  seen.add(v)
  try {
    const tagged = taggedOf(v)
    if (tagged !== null) {
      for (const key of Object.keys(tagged)) if (key !== "_tag") tagged[key] = asRecords(tagged[key], isData, taggedOf, depth + 1, seen)
      return tagged
    }
    if (v instanceof Error && isData(v)) {
      const out = {}
      for (const key of Object.keys(v)) out[key] = asRecords(v[key], isData, taggedOf, depth + 1, seen)
      return out
    }
    if (Array.isArray(v)) {
      let changed = false
      const out = new Array(v.length)
      for (let i = 0; i < v.length; i += 1) if (i in v) { out[i] = asRecords(v[i], isData, taggedOf, depth + 1, seen); changed = changed || out[i] !== v[i] }
      return changed ? out : v
    }
    if (v instanceof Map) {
      let changed = false
      const out = new Map()
      for (const [k, x] of v) { const k2 = asRecords(k, isData, taggedOf, depth + 1, seen), x2 = asRecords(x, isData, taggedOf, depth + 1, seen); changed = changed || k2 !== k || x2 !== x; out.set(k2, x2) }
      return changed ? out : v
    }
    if (v instanceof Set) {
      let changed = false
      const out = new Set()
      for (const x of v) { const x2 = asRecords(x, isData, taggedOf, depth + 1, seen); changed = changed || x2 !== x; out.add(x2) }
      return changed ? out : v
    }
    const proto = Object.getPrototypeOf(v)
    if (proto !== Object.prototype && proto !== null && !isData(v)) return v
    let changed = false
    const out = {}
    for (const key of Object.keys(v)) {
      const d = Object.getOwnPropertyDescriptor(v, key)
      if (d && (d.get || d.set)) return v
      out[key] = asRecords(v[key], isData, taggedOf, depth + 1, seen)
      changed = changed || out[key] !== v[key]
    }
    return changed ? out : v
  } finally {
    seen.delete(v)
  }
}
const isStackOverflow = (e) => {
  // A thrown value may be a Proxy whose traps throw.
  try { return e instanceof RangeError && /Maximum call stack size exceeded/.test(String(e.message)) } catch { return false }
}
function stubOf(lib, port, calls) {
  const ops = {}
  for (const op of Object.keys(port.ops)) {
    const replies = port.ops[op]
    let next = 0
    ops[op] = (...args) => {
      calls.push({ key: port.key, op, args })
      const reply = replies[Math.min(next, replies.length - 1)]
      next += 1
      if (reply.k === "succeed") return lib.Effect.succeed(reply.value)
      if (reply.k === "fail") return lib.Effect.fail(reply.error)
      return lib.Effect.die(reply.defect)
    }
  }
  // T-P5-21: a required data field of the port is a plain value of the same record (never a call, never recorded).
  if (port.data !== undefined) for (const name of Object.keys(port.data)) ops[name] = port.data[name]
  return ops
}
async function effectCall(mod, call) {
  let runtime
  try {
    runtime = await effectRuntime()
  } catch (failure) {
    effectLib = null
    return { runner: "effect-runtime", message: "cannot load the effect runtime the module imports: " + describe(failure) }
  }
  const { lib, bases, taggedOf } = runtime
  const isData = isDataOf(bases, taggedOf)
  const target = mod[call.exportName]
  let eff
  try {
    if (call.kind === "constant") eff = target
    else if (typeof target !== "function") return { runner: "not-callable", message: "export " + JSON.stringify(call.exportName) + " is not a function" }
    else {
      const last = call.args[call.args.length - 1]
      eff = call.rest === true && Array.isArray(last) ? target(...call.args.slice(0, -1), ...last) : target(...call.args)
    }
  } catch (thrown) {
    if (isStackOverflow(thrown)) return { stack: true }
    const erased = []
    if (!(thrown instanceof Error)) walk(thrown, "$<thrown>", erased)
    call.args.forEach((a, i) => walk(a, "$arg" + i, erased))
    return thrown instanceof Error ? { ok: false, error: errorInfo(thrown), args: call.args, erased } : { ok: false, value: thrown, args: call.args, erased }
  }
  if (!lib.Effect.isEffect(eff)) return { runner: "not-effect", message: "export " + JSON.stringify(call.exportName) + (call.kind === "constant" ? " is" : " returned") + " not an Effect" }
  let program = eff
  for (const ref of call.services.layers) {
    let layer
    try {
      const v = mod[ref.exportName]
      layer = ref.args === undefined ? v : v(...ref.args)
    } catch (failure) {
      return { runner: "not-effect", message: "the layer builder " + JSON.stringify(ref.exportName) + " threw: " + describe(failure) }
    }
    if (!lib.Layer.isLayer(layer)) return { runner: "not-effect", message: "export " + JSON.stringify(ref.exportName) + " is not a Layer" + (ref.args === undefined ? "" : " builder") }
    program = lib.Effect.provide(program, layer)
  }
  const portCalls = []
  const stubs = new Map()
  for (const port of call.services.stubs) stubs.set(port.key, stubOf(lib, port, portCalls))
  program = lib.Effect.provideContext(program, lib.Context.makeUnsafe(stubs))
  const exit = lib.Effect.runSyncExit(program)
  let encoded
  let others = 0
  const erased = []
  if (lib.Exit.isSuccess(exit)) {
    walk(exit.value, "$", erased, isData)
    encoded = { k: "success", value: exit.value }
  } else {
    const reasons = exit.cause.reasons
    const first = reasons[0]
    others = Math.max(0, reasons.length - 1)
    if (first === undefined) encoded = { k: "empty" }
    else if (lib.Cause.isFailReason(first)) {
      walk(first.error, "$<failure>", erased, isData)
      encoded = { k: "failure", error: first.error }
    } else if (lib.Cause.isDieReason(first)) {
      const d = first.defect
      if (lib.Cause.isAsyncFiberError(d)) {
        try { d.fiber.interruptUnsafe() } catch {}
        return { runner: "async-effect", message: "export " + JSON.stringify(call.exportName) + " needs an asynchronous boundary: Effect.runSyncExit cannot finish it (the admitted Effect surface is synchronous)" }
      }
      if (isStackOverflow(d)) return { stack: true }
      if (!(d instanceof Error)) walk(d, "$<defect>", erased, isData)
      encoded = { k: "defect", defect: d instanceof Error ? { k: "error", error: errorInfo(d) } : { k: "value", value: d } }
    } else encoded = { k: "interrupt" }
  }
  call.args.forEach((a, i) => walk(a, "$arg" + i, erased, isData))
  portCalls.forEach((c, i) => c.args.forEach((a, j) => walk(a, "$port" + i + ".arg" + j, erased, isData)))
  const seen = new Set()
  const out = (v) => asRecords(v, isData, taggedOf, 0, seen)
  if (encoded.k === "success") encoded = { k: "success", value: out(encoded.value) }
  else if (encoded.k === "failure") encoded = { k: "failure", error: out(encoded.error) }
  else if (encoded.k === "defect" && encoded.defect.k === "value") encoded = { k: "defect", defect: { k: "value", value: out(encoded.defect.value) } }
  return {
    exit: encoded,
    others,
    portCalls: portCalls.map((c) => ({ key: c.key, op: c.op, args: c.args.map(out) })),
    args: call.args.map(out),
    erased,
  }
}
`
