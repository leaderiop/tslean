import * as fc from "fast-check"
import { TOO_MANY_PARTS, TslValueError, jsonText, reportedText, toJson } from "@ts-lean/tsir"
import type { EncodeResult, TslValue, TsirType, ValueCodec } from "@ts-lean/tsir"
import { calledWith } from "./as-called.ts"
import { arbitraryFor } from "./arbitrary.ts"
import type { LiteralPools } from "./arbitrary.ts"
import { classify, recordClassPaths, stuckText } from "./compare.ts"
import type { CompareSignature, DivergenceKind, EffectChannel, LeanAnswer, NodeCapture, Verdict } from "./compare.ts"
import { encodeEffectChannel } from "./effect.ts"
import type { EffectCall, EffectOutcome, PortStub, StubReply } from "./effect.ts"
import { captureNode, erasedText, makeCase } from "./run.ts"
import type { DrtCase, DrtFunction } from "./run.ts"
import type { Erased, Thrown } from "./tsrunner.ts"

/* T-P5-11 — the DRT gate runs an Effect function (ADR-EL-014, ADR-EL-016; EL-COMP-009 §7.2, §7.6; EL-COMP-011 §2, §5).
 *
 * An Effect function is compared by what RUNNING its Effect produces, not by what its call returns (a lazy
 * description, which has no tsl-value/0 form). Node runs it through `TsRunner.runEffect` (T-P5-03c); the oracle answers
 * its run under a services script (T-P5-14). One case is:
 *
 * 1. the arguments, sampled as for any function, and ONE reply per port operation of `R`, sampled from the operation's
 *    declared channels (`succeed` at its success type, `fail` at its failure type, `die` with an untyped defect; a
 *    `never` channel has no reply). Both sides receive the same encoded values (§7.6 Decision 1: a Node stub answers
 *    a one-reply sequence, so it answers every call the same, as a field of the model's pure `R` does);
 * 2. Node runs first, with those replies as its stubs and NO layer of the module (a layer would bind a port to code the
 *    oracle's `R` does not run), and records the port calls it made;
 * 3. the oracle is then asked with a services script in which EVERY operation is argument-checked (§7.6 Decision 2): its
 *    rows are exactly the calls Node made to it in this case, each with the operation's reply, and it has no default.
 *    A call of the model that Node did not make is answered `{"unscripted"}`: a `divergence` of the port-call arguments,
 *    never an agreement and never a skip;
 * 4. the two runs are compared channel by channel: a throw before an Effect exists (Node `threw`, Lean `{"throw"}`), a
 *    success at `A`, a typed failure at `E`, a defect (untyped; a JavaScript `Error` defect agrees with the model's error
 *    record `{name, message}` exactly as a thrown one does, T-P6-43). A pair on two different channels is a divergence
 *    naming both: a failure is never a defect, and neither is ever a success (EL-COMP-011 §2).
 *
 * What the model has no counterpart for: an interruption or an empty cause (never one of the three channels), and a
 * runner cause (the export is not an Effect, the run needs an asynchronous boundary, the `effect` runtime does not load)
 * are harness verdicts; a cause that holds more reasons than the first, a port-call argument that leaves its declared
 * type or that holds an erased fact (a class instance, an accessor, …) are Node-side observations (§8.3). */

/** One port operation of the services record: `(…params) => Effect<success, failure>`. */
export interface DrtPortOp {
  readonly name: string
  readonly params: readonly TsirType[]
  readonly success: TsirType
  readonly failure: TsirType
}

/** A field of a port that is no required operation (T-P5-21, EL-COMP-009 §7.6): an optional field (absent on both
 * sides) or a required data field (a value both sides take from the services script). */
export interface DrtPortData {
  readonly name: string
  readonly type: TsirType
  readonly optional: boolean
}

/** One port of the services record `R`: its key (the runtime identity of the `Context.Service`), its operations and its
 * data fields (absent: none). */
export interface DrtPort {
  readonly key: string
  readonly ops: readonly DrtPortOp[]
  readonly data?: readonly DrtPortData[]
}

/** The required data fields of a port (T-P5-21): each takes a sampled value, scripted and bound on both sides. An
 * optional field is absent on both sides and takes none. */
export const requiredData = (port: DrtPort): readonly DrtPortData[] => (port.data ?? []).filter((d) => !d.optional)

/** What the DRT needs of an Effect function (the oracle entry's `effect`, T-P5-14): its channels and the ports of `R`. */
export interface DrtEffect {
  /** The success channel `A` (`never`: the run cannot succeed). */
  readonly success: TsirType
  /** The typed failure channel `E` (`never`: the run cannot fail typed). */
  readonly failure: TsirType
  /** The ports of `R`, in the services record's field order (empty when `R` is `never`). */
  readonly ports: readonly DrtPort[]
}

/** The uninhabited type of an Effect channel (`never`, Lean `Empty`): no value and no reply at it. */
const NEVER_MODEL = "lib:ts/never#type"
export const isNever = (ty: TsirType): boolean => ty.k === "lib" && (ty as { readonly model?: unknown }).model === NEVER_MODEL

/** The defect payloads a `die` reply carries. A defect is untyped (any value, EL-COMP-011 §2); the gate samples strings,
 * read and decoded at {@link DEFECT_TYPE}, which both sides see as the same value. */
const DEFECTS: readonly string[] = ["defect", "port down"]
const DEFECT_TYPE: TsirType = { k: "str" } as TsirType

/** One sampled reply, its payload encoded (the value both sides receive). */
export interface EncodedReply {
  readonly k: StubReply["k"]
  readonly payload: TslValue
}

/** A sampled Effect case: the arguments (as `DrtCase`), one reply per port operation, in port then operation order, and
 * one value per required data field of a port (T-P5-21). */
export interface EffectCase extends DrtCase {
  /** `replies[p][o]`: the reply of operation `o` of port `p` of `fn.effect.ports`. */
  readonly replies: readonly (readonly EncodedReply[])[]
  /** `data[p][d]`: the encoded value of the `d`-th required data field (`requiredData`) of port `p`. */
  readonly data: readonly (readonly TslValue[])[]
}

export const isEffectCase = (c: DrtCase): c is EffectCase => "replies" in c

/** The raw sample of an Effect case: the argument tuple, the raw reply of every operation and the raw value of every
 * required data field (`data[p][d]`, T-P5-21; absent when no port has one). */
export interface EffectSample {
  readonly args: unknown[]
  readonly replies: readonly (readonly { readonly k: StubReply["k"]; readonly value: unknown }[])[]
  readonly data?: readonly (readonly unknown[])[]
}

/** The reply generator of one operation: `succeed` (weight 4) when its success channel has values, `fail` (weight 2)
 * when its failure channel has, `die` (weight 1) always. Success is the most frequent, so a run goes past the port. */
function replyArbitrary(op: DrtPortOp, codec: ValueCodec, literals: LiteralPools | undefined): fc.Arbitrary<{ readonly k: StubReply["k"]; readonly value: unknown }> {
  const options = literals === undefined ? {} : { literals }
  const arms: { weight: number; arbitrary: fc.Arbitrary<{ readonly k: StubReply["k"]; readonly value: unknown }> }[] = []
  if (!isNever(op.success)) arms.push({ weight: 4, arbitrary: arbitraryFor(op.success, codec, options).map((value) => ({ k: "succeed" as const, value })) })
  if (!isNever(op.failure)) arms.push({ weight: 2, arbitrary: arbitraryFor(op.failure, codec, options).map((value) => ({ k: "fail" as const, value })) })
  arms.push({ weight: 1, arbitrary: fc.constantFrom(...DEFECTS).map((value) => ({ k: "die" as const, value })) })
  return fc.oneof(...arms)
}

/** The generator of an Effect case: the arguments (`args`, the function's own argument generator) and one reply per
 * port operation. Throws, as `arbitraryFor` does, when a channel of an operation has no form. */
export function effectCaseArbitrary(effect: DrtEffect, args: fc.Arbitrary<unknown[]>, codec: ValueCodec, literals: LiteralPools | undefined): fc.Arbitrary<EffectSample> {
  const replies = fc.tuple(...effect.ports.map((port) => fc.tuple(...port.ops.map((op) => replyArbitrary(op, codec, literals)))))
  // T-P5-21: a required data field of a port is sampled at its type, as an argument is. With none, the generator is the
  // one it was before data fields existed (the same seed samples the same cases).
  if (!effect.ports.some((port) => requiredData(port).length > 0)) return fc.tuple(args, replies).map(([a, r]) => ({ args: a, replies: r }))
  const options = literals === undefined ? {} : { literals }
  const data = fc.tuple(...effect.ports.map((port) => fc.tuple(...requiredData(port).map((d) => arbitraryFor(d.type, codec, options)))))
  return fc.tuple(args, replies, data).map(([a, r, d]) => ({ args: a, replies: r, data: d }))
}

/** The type a reply's payload is encoded at: the operation's success or failure channel, or the defect payload's. */
const replyType = (op: DrtPortOp, k: StubReply["k"]): TsirType => (k === "succeed" ? op.success : k === "fail" ? op.failure : DEFECT_TYPE)

/** A reply in the services script's wire form (EL-COMP-009 §7.6): `{rec: [["k", kind], [payload field, v]]}`. */
const wireReply = (r: EncodedReply): unknown => ({ rec: [["k", r.k], [r.k === "succeed" ? "value" : r.k === "fail" ? "error" : "defect", toJson(r.payload)]] })

/** The services script that scripts every operation by its sampled reply as its DEFAULT (no row): the input the case
 * was sampled as. It is what `DrtCase.request` and a reported input carry; the request the gate compares is built
 * from Node's port calls instead ({@link argumentCheckedScript}). */
export function defaultScript(effect: DrtEffect, replies: readonly (readonly EncodedReply[])[], data: readonly (readonly TslValue[])[]): unknown {
  return { rec: effect.ports.map((port, p) => [port.key, { rec: [...port.ops.map((op, o) => [op.name, { rec: [["default", wireReply(replies[p]![o]!)]] }]), ...dataFields(port, data[p])] }]) }
}

/** The required data fields of a port in the services script's wire form (T-P5-21): `[name, value]`, in field order. */
const dataFields = (port: DrtPort, values: readonly TslValue[] | undefined): unknown[] => requiredData(port).map((d, i) => [d.name, toJson(values?.[i] ?? { k: "undef" })])

/** An Effect case from a raw sample: the arguments encoded and checked as for any case (`makeCase`), and every reply
 * encoded at its operation's channel and checked against the oracle's decoders. A reply that does not encode or that
 * the decoders reject makes the case ill-typed (a generator defect: harness). `outside` judges the ARGUMENTS only: a
 * reply reaches the compared request only when Node called its operation, so whether a reply the model cannot tell
 * apart (two fractional keys in one map) is outside is judged where it is scripted ({@link argumentCheckedScript}). */
export function makeEffectCase(fn: DrtFunction & { readonly effect: DrtEffect }, raw: EffectSample, index: number, codec: ValueCodec): EffectCase {
  const base = makeCase(fn, raw.args, index, codec)
  let illTypedReason = base.illTypedReason
  const replies = fn.effect.ports.map((port, p) => port.ops.map((op, o): EncodedReply => {
    const r = raw.replies[p]?.[o]
    const at = `${port.key}.${op.name}`
    if (r === undefined) {
      illTypedReason ??= `no reply was sampled for ${at}`
      return { k: "die", payload: { k: "undef" } }
    }
    const ty = replyType(op, r.k)
    if (isNever(ty)) {
      illTypedReason ??= `a ${r.k} reply of ${at}, whose channel is \`never\` (no value)`
      return { k: r.k, payload: { k: "undef" } }
    }
    const encoded = codec.encodeAt(r.value, ty)
    if (!encoded.ok) {
      illTypedReason ??= `the ${r.k} reply of ${at} does not encode at its type: ${encoded.path}: ${encoded.reason}`
      return { k: r.k, payload: { k: "undef" } }
    }
    const mismatch = codec.inhabits(encoded.value, ty)
    if (mismatch !== null) illTypedReason ??= `the ${r.k} reply of ${at} is not accepted by the oracle's decoders: ${mismatch}`
    return { k: r.k, payload: encoded.value }
  }))
  // T-P5-21: each required data field's value, encoded at its type and checked against the oracle's decoders, as a reply.
  // Unlike a reply it is always in the compared request (the port's record carries it), so it is judged `outside` here.
  let dataOutside: string | null = null
  const data = fn.effect.ports.map((port, p) => requiredData(port).map((d, i): TslValue => {
    const at = `the data field ${port.key}.${d.name}`
    const sampled = sampledData(raw, p, i)
    if (sampled === undefined) {
      illTypedReason ??= `no value was sampled for ${at}`
      return { k: "undef" }
    }
    const encoded = codec.encodeAt(sampled.value, d.type)
    if (!encoded.ok) {
      illTypedReason ??= `${at} does not encode at its type: ${encoded.path}: ${encoded.reason}`
      return { k: "undef" }
    }
    const mismatch = codec.inhabits(encoded.value, d.type)
    if (mismatch !== null) illTypedReason ??= `${at} is not accepted by the oracle's decoders: ${mismatch}`
    dataOutside ??= codec.outside(encoded.value, d.type)
    return encoded.value
  }))
  const illTyped = illTypedReason !== null
  return {
    ...base,
    request: jsonText({ fn: fn.key, args: [...base.args.map(toJson), defaultScript(fn.effect, replies, data)] }),
    illTyped,
    illTypedReason,
    outside: illTyped ? null : (base.outside ?? dataOutside),
    replies,
    data,
  }
}

/** The raw value sampled for the `i`-th required data field of port `p`, or `undefined` when none was. */
const sampledData = (raw: EffectSample, p: number, i: number): { readonly value: unknown } | undefined => {
  const values = raw.data?.[p]
  return values !== undefined && i < values.length ? { value: values[i] } : undefined
}

/** The Node run of an Effect case: the export with the decoded arguments, the replies as one-reply stubs, no layer. */
export function effectCall(fn: DrtFunction & { readonly effect: DrtEffect }, c: EffectCase, codec: ValueCodec): EffectCall {
  const stubs: PortStub[] = fn.effect.ports.map((port, p) => ({
    key: port.key,
    ops: Object.fromEntries(port.ops.map((op, o) => {
      const r = c.replies[p]![o]!
      // An ill-typed case is a harness verdict whatever Node does; its placeholder payloads are not decoded.
      const value = c.illTyped ? undefined : codec.decode(r.payload, replyType(op, r.k))
      const reply: StubReply = r.k === "succeed" ? { k: "succeed", value } : r.k === "fail" ? { k: "fail", error: value } : { k: "die", defect: value }
      return [op.name, [reply] as const]
    })) as PortStub["ops"],
    // T-P5-21: the port's required data fields, each the value the services script carries (an optional one is unbound).
    ...(requiredData(port).length === 0 ? {} : { data: Object.fromEntries(requiredData(port).map((d, i) => [d.name, c.illTyped ? undefined : codec.decode(c.data[p]![i]!, d.type)])) }),
  }))
  return {
    exportName: fn.exportName ?? fn.name,
    kind: fn.kind,
    ...(fn.rest === true ? { rest: true } : {}),
    args: calledWith(fn, c, codec).args,
    services: { layers: [], stubs },
  }
}

/** One port call Node made, its arguments encoded at the operation's parameter types. */
export interface EncodedCall {
  readonly port: number
  readonly op: number
  readonly args: readonly TslValue[]
}

/** The Node side of an Effect case. `ran`: the call completed on one of the model's outcomes: `threw` (before an Effect
 * existed; `node` is `throw` or `error`), or a run on a channel (`success`: `node` is `ok`; `failure`: `throw`; `defect`:
 * `throw` for a value, `error` for a JavaScript `Error`), with the port calls it made. `other`: no such outcome (`stack`,
 * `timeout`, `unencodable`, `harness`). */
export type EffectNode =
  | { readonly k: "ran"; readonly channel: "threw" | EffectChannel; readonly node: Extract<NodeCapture, { readonly k: "ok" | "throw" | "error" }>; readonly calls: readonly EncodedCall[] }
  /** `calls`: the port calls Node made before the capture failed, when it ran the Effect (none for a timeout, a stack
   * overflow or a runner cause, which leave no record of them). */
  | { readonly k: "other"; readonly node: Exclude<NodeCapture, { readonly k: "ok" | "throw" | "error" }>; readonly calls?: readonly EncodedCall[] }

/** An erased fact's root renamed (`$<failure>` / `$<defect>` → `$<thrown>`), so `captureNode` reads it at the thrown
 * position it captures the channel value at. */
const asThrown = (erased: readonly Erased[], from: string): Erased[] => erased.map((e) => (e.path.startsWith(from) ? { ...e, path: `$<thrown>${e.path.slice(from.length)}` } : e))

/** A value of an Effect run's success or failure channel encoded at the channel's declared type, as the oracle answers
 * it (T-P5-18, EL-COMP-009 §7.6): an Effect `Option`/`Result` the runner captured as its tagged record is encoded with
 * its payload at the payload's own type (a tagged error inside a `Result` failure is the declared variant, not the
 * record of its fields plus `_tag`); any other type is `codec.encodeAt`'s. */
export function encodeChannelAt(codec: ValueCodec): (x: unknown, ty: TsirType, dropped?: string[]) => EncodeResult {
  return (x, ty, dropped) => {
    try {
      return { ok: true, value: encodeEffectChannel(codec, x, ty, "$", dropped) }
    } catch (e) {
      if (e instanceof TslValueError) return { ok: false, path: e.path, reason: e.reason }
      return { ok: false, path: "$", reason: e instanceof Error ? e.message : String(e) }
    }
  }
}

/** Encode what Node's run produced into an {@link EffectNode}. The channel value is captured exactly as a result or a
 * thrown value is (`captureNode`: typed at `A` / `E`, untyped for a defect; an `Error` defect kept as the error it is;
 * the arguments after the call held to being unchanged, every erased fact a violation); the port calls are encoded at
 * their operations' parameter types (a call whose arguments do not encode is the program leaving its declared types:
 * `unencodable`). */
export function captureEffect(fn: DrtFunction & { readonly effect: DrtEffect }, c: EffectCase, outcome: EffectOutcome, codec: ValueCodec): EffectNode {
  switch (outcome.k) {
    case "timeout": return { k: "other", node: { k: "timeout", ms: outcome.ms } }
    case "stack": return { k: "other", node: { k: "stack" } }
    case "runner":
      return outcome.cause === "uncloneable"
        ? { k: "other", node: { k: "unencodable", what: "result", message: `the outcome cannot be copied out of the worker: ${outcome.message}` } }
        : { k: "other", node: { k: "harness", message: `${outcome.cause}: ${outcome.message}` } }
    case "threw": {
      const node = captureNode(fn, c, outcome, codec)
      return node.k === "ok" || node.k === "throw" || node.k === "error" ? { k: "ran", channel: "threw", node, calls: [] } : { k: "other", node }
    }
  }
  const x = outcome.exit
  if (x.k === "interrupt") return { k: "other", node: { k: "harness", message: "the run was interrupted: interruption is not modelled (EL-COMP-011 §2), never one of the three channels" } }
  if (x.k === "empty") return { k: "other", node: { k: "harness", message: "the run failed with an empty cause (no reason): not one of the three channels the model keeps (EL-COMP-011 §2)" } }
  // The port calls first: each operation is a stub's (only declared keys and operations are bound), each argument at its
  // parameter type. They script the oracle's request whatever the channel value turns out to be, so a channel value
  // that leaves its type is reported as that (`unencodable`), not as a model call Node did not make.
  const ports = outcome.erased.filter((e) => e.path.startsWith("$port"))
  const rest = outcome.erased.filter((e) => !e.path.startsWith("$port"))
  const calls: EncodedCall[] = []
  const violations: string[] = []
  for (let i = 0; i < outcome.portCalls.length; i += 1) {
    const call = outcome.portCalls[i]!
    const p = fn.effect.ports.findIndex((port) => port.key === call.key)
    const o = p < 0 ? -1 : fn.effect.ports[p]!.ops.findIndex((op) => op.name === call.op)
    if (o < 0) return { k: "other", node: { k: "harness", message: `the runner recorded a call of ${call.key}.${call.op}, which no stub binds` }, calls }
    const op = fn.effect.ports[p]!.ops[o]!
    if (call.args.length !== op.params.length) {
      return { k: "other", node: { k: "unencodable", what: "result", message: `$port${i}: ${call.key}.${call.op} was called with ${call.args.length} argument(s); it declares ${op.params.length}` }, calls }
    }
    const args: TslValue[] = []
    for (let j = 0; j < op.params.length; j += 1) {
      const at = `$port${i}.arg${j}`
      const encoded = codec.encodeAt(call.args[j], op.params[j]!)
      if (!encoded.ok && encoded.reason === TOO_MANY_PARTS) return { k: "other", node: { k: "size" }, calls }
      if (!encoded.ok) return { k: "other", node: { k: "unencodable", what: "result", message: `${at} (${call.key}.${call.op}): ${encoded.path.replace(/^\$/, at)}: ${encoded.reason}` }, calls }
      const mismatch = codec.inhabits(encoded.value, op.params[j]!)
      if (mismatch !== null) return { k: "other", node: { k: "unencodable", what: "result", message: `${at} (${call.key}.${call.op}): ${mismatch}` }, calls }
      args.push(encoded.value)
    }
    calls.push({ port: p, op: o, args })
    // An erased fact under a port-call argument (`$port<i>.arg<j>…`): a violation, unless it is an instance of a class
    // admitted as a record at a path the parameter's type reads as that record (T-P6-49), as for an argument.
    for (const e of ports.filter((x) => x.path === `$port${i}` || x.path.startsWith(`$port${i}.`))) {
      const j = Number(/^\$port\d+\.arg(\d+)/.exec(e.path)?.[1] ?? Number.NaN)
      const admitted = e.what === "instance" && e.detail !== undefined && Number.isInteger(j)
        && recordClassPaths(call.args[j], op.params[j] ?? null, codec.types, `$port${i}.arg${j}`).get(e.path) === e.detail
      if (!admitted) violations.push(erasedText(e))
    }
  }
  // The success and failure values are encoded at their channel's type as the oracle answers them (an Effect
  // `Option`/`Result` with its payload at the payload's type, T-P5-18).
  const channelAt = encodeChannelAt(codec)
  // A channel value is captured where `captureNode` captures a thrown value, typed at `as` (`opaque`: untyped).
  const thrownAt = (as: TsirType | "opaque", thrown: Thrown, from: string): NodeCapture =>
    captureNode({ ...fn, throws: as }, c, { k: "threw", thrown, argsAfter: outcome.argsAfter, erased: asThrown(rest, from) }, codec, channelAt)
  let channel: EffectChannel
  let node: NodeCapture
  if (x.k === "success") {
    channel = "success"
    node = captureNode({ ...fn, result: fn.effect.success }, c, { k: "returned", value: x.value, argsAfter: outcome.argsAfter, erased: rest }, codec, channelAt)
  } else if (x.k === "failure") {
    channel = "failure"
    node = thrownAt(fn.effect.failure, { k: "value", value: x.error }, "$<failure>")
  } else {
    // A defect is untyped: a JavaScript `Error` stays the error it is (compared by the error rule), any other value is
    // encoded structurally.
    channel = "defect"
    node = thrownAt("opaque", x.defect, "$<defect>")
  }
  if (node.k !== "ok" && node.k !== "throw" && node.k !== "error") return { k: "other", node, calls }
  if (outcome.others > 0) violations.push(`the run's cause holds ${outcome.others} further reason(s) after the one that decided its ${channel}: the model's run ends at its first fault`)
  return { k: "ran", channel, node: violations.length === 0 ? node : { ...node, violations: [...node.violations, ...violations] }, calls }
}

/** The services script of the comparison (EL-COMP-009 §7.6 Decision 2): every operation ARGUMENT-CHECKED, its rows
 * exactly the calls Node made to it (each argument list once, with the operation's one reply), no default. An operation
 * Node never called has no row. A port's required data fields carry the case's values (T-P5-21; they are judged
 * `outside` with the case, `makeEffectCase`, since every request carries them). `outside` is the codec's `outside`
 * answer for what the rows carry (an argument list, or the reply of an operation that has a row, that the model cannot tell apart), or `null`: an operation Node never called
 * puts no reply in the request, so its reply is never judged (the oracle never sees it). */
export function argumentCheckedScript(effect: DrtEffect, c: EffectCase, calls: readonly EncodedCall[], codec: ValueCodec): { readonly script: unknown; readonly outside: string | null } {
  let outside: string | null = null
  const script = {
    rec: effect.ports.map((port, p) => [port.key, {
      rec: [...port.ops.map((op, o) => {
        const seen = new Set<string>()
        const rows: unknown[] = []
        for (const call of calls) {
          if (call.port !== p || call.op !== o) continue
          const key = jsonText(call.args)
          if (seen.has(key)) continue
          seen.add(key)
          call.args.forEach((a, j) => (outside ??= codec.outside(a, op.params[j]!)))
          rows.push({ rec: [["args", { arr: call.args.map(toJson) }], ["reply", wireReply(c.replies[p]![o]!)]] })
        }
        // The reply is scripted (in every row, the same reply): judged as the oracle will decode it. (An ill-typed case's
        // placeholder payload is never outside, and such a case is a harness verdict before `outside` is read.)
        const reply = c.replies[p]![o]!
        if (rows.length > 0) outside ??= codec.outside(reply.payload, replyType(op, reply.k))
        return [op.name, { rec: [["replies", { arr: rows }]] }]
      }), ...dataFields(port, c.data[p])],
    }]),
  }
  return { script, outside }
}

/** The oracle request the gate compares: the arguments, then the argument-checked services script. */
export const effectRequest = (fn: DrtFunction, c: DrtCase, script: unknown): string => jsonText({ fn: fn.key, args: [...c.args.map(toJson), script] })

/** What the oracle answers to an input the model cannot tell apart. */
const ORACLE_OUTSIDE_INPUT = "input:nonIntegral"

const show = (v: TslValue): string => {
  const text = jsonText(toJson(v))
  return text.length > 120 ? `${text.slice(0, 117)}...` : text
}

/** The channel of an oracle answer to an Effect request, or `null` for an answer that is not a run's. */
const leanChannel = (a: LeanAnswer): "throw" | EffectChannel | null => (a.k === "throw" || a.k === "success" || a.k === "failure" || a.k === "defect" ? a.k : null)

/** Rename a verdict the plain comparator gave on a channel value (`ok/ok`, `throw/throw`, `error/throw`, `shape`) to the
 * Effect channel it compared, so a report names the channel (`success/success`, `defect/defect`). */
function onChannel(v: Verdict, channel: EffectChannel): Verdict {
  if (v.bucket === "agree") return { ...v, outcome: channel }
  if (v.bucket !== "divergence" || v.kind === "shape") return v
  return { bucket: "divergence", kind: `${channel}/${channel}`, detail: `${channel}: ${v.detail}` }
}

/** Put one Effect case in exactly one bucket (EL-COMP-009 §7.2, §7.6, §8.1). `outside` is the codec's `outside` answer
 * for everything the compared request carries (the arguments, then the scripted rows: their argument lists and
 * replies, {@link argumentCheckedScript}). */
export function classifyEffect(fn: DrtFunction & { readonly effect: DrtEffect }, c: EffectCase, outside: string | null, node: EffectNode, lean: LeanAnswer, codec: ValueCodec): Verdict {
  if (c.illTyped) return { bucket: "harness", detail: `the generated sample does not inhabit its declared types (generator defect${c.illTypedReason === null ? "" : `: ${c.illTypedReason}`})` }
  // 1. Nothing comparable ran.
  if (lean.k === "garbled") return { bucket: "harness", detail: `oracle protocol violation (${lean.problem}): ${lean.line.slice(0, 200)}` }
  if (lean.k === "stuck") return { bucket: "harness", detail: stuckText(lean) }
  if (lean.k === "unstarted") return { bucket: "harness", detail: lean.detail }
  if (lean.k === "error") return { bucket: "harness", detail: `oracle request error: ${lean.message}` }
  if (node.k === "other" && node.node.k === "harness") return { bucket: "harness", detail: `node runner: ${node.node.message}` }
  if (lean.k === "ok" || (lean.k === "throw" && lean.post !== undefined)) return { bucket: "harness", detail: `the oracle answered ${lean.k === "ok" ? (lean.post === undefined ? "ok" : "okPost") : "throwPost"} to an Effect function's request: an Effect entry answers its run (EL-COMP-009 §7.6)` }
  // The oracle and the codec must agree on which inputs are outside the model.
  const declined = lean.k === "fail" && lean.reason === ORACLE_OUTSIDE_INPUT
  if (outside !== null && !declined && lean.k !== "timeout" && lean.k !== "crash") return { bucket: "harness", detail: `the codec says the input is ${outside}, but the oracle answered ${lean.k}${lean.k === "fail" ? ` ${lean.reason}` : ""}` }
  if (outside === null && declined) return { bucket: "harness", detail: "the oracle declined the input as outside the model (input:nonIntegral), but the codec says it is inside" }
  // 2. The Lean side left the verified model.
  if (lean.k === "fail") return { bucket: "outside", reason: `fail:${lean.reason}` }
  if (lean.k === "none") return { bucket: "outside", reason: `none:${lean.reason}` }
  if (lean.k === "timeout") return { bucket: "outside", reason: "div?" }
  if (lean.k === "crash") return { bucket: "outside", reason: "crash" }
  if (node.k === "other" && node.node.k === "stack") return { bucket: "outside", reason: "node-stack" }
  if (node.k === "other" && node.node.k === "size") return { bucket: "outside", reason: "node-size" }
  // 3. The model called a port with an argument list Node did not use: every operation of the script is
  //    argument-checked, so this is a divergence of the port-call arguments (§7.6 Decision 2), whatever Node did.
  //    A Node side that gave no answer in time told no calls: then the difference is that it has no end.
  if (lean.k === "unscripted") {
    const named = unscriptedCall(lean.call)
    const declared = named !== null && fn.effect.ports.some((p) => p.key === named.key && p.ops.some((o) => o.name === named.op))
    if (!declared) return { bucket: "harness", detail: `the oracle answered unscripted for a call that names no operation of the services record: ${show(lean.call)}` }
    const called = `the model called ${named!.key}.${named!.op} with ${named!.args}`
    if (node.k === "other" && node.node.k === "timeout") return { bucket: "divergence", kind: "timeout/unscripted", detail: `Node did not finish within ${node.node.ms} ms, so its port calls are not known; ${called}` }
    const nodeSide = node.k === "ran" ? `Node's run (${node.channel}) made ${node.calls.length} port call(s)` : `Node: ${node.node.k}`
    return { bucket: "divergence", kind: "unscripted", detail: `${called} that Node did not; ${nodeSide}` }
  }
  const lc = leanChannel(lean)!
  const { value: leanValue, cut } = lean as { readonly value: TslValue; readonly cut?: true }
  const written = cut === true ? { cut } : {}
  if (node.k === "other") {
    if (node.node.k === "timeout") return { bucket: "divergence", kind: `timeout/${lc}`, detail: `Node did not finish within ${node.node.ms} ms; Lean answered ${lc} ${show(leanValue)}` }
    if (node.node.k === "unencodable") return { bucket: "divergence", kind: `unencodable/${lc}`, detail: `the Node ${node.node.what} leaves its declared type (${node.node.message}); Lean answered ${lc} ${show(leanValue)}` }
    return { bucket: "harness", detail: `node runner: ${node.node.k}` }
  }
  const nc = node.channel === "threw" ? "throw" : node.channel
  if (nc !== lc) {
    const kind = (node.channel === "threw" && node.node.k === "error" ? "error" : nc) as Exclude<"throw" | "error" | EffectChannel, never>
    return { bucket: "divergence", kind: `${kind}/${lc}` as DivergenceKind, detail: `Node: ${nc} ${describeValue(node.node)}; Lean: ${lc} ${show(leanValue)} (EL-COMP-011 §2: the channels are distinct)` }
  }
  // 4. The same channel: the value at its declared type (the plain comparator, so every equivalence, the error rule and
  //    the Node-side observations are the same as for a returned or thrown value).
  const none: CompareSignature["mutated"] = []
  if (nc === "throw") return classify(node.node, lean, { result: fn.result, throws: fn.throws, mutated: none }, codec.types)
  const asThrow: LeanAnswer = { k: "throw", value: leanValue, ...written }
  if (nc === "success") return onChannel(classify(node.node, { k: "ok", value: leanValue, ...written }, { result: fn.effect.success, throws: null, mutated: none }, codec.types), "success")
  if (nc === "failure") return onChannel(classify(node.node, asThrow, { result: fn.effect.success, throws: fn.effect.failure, mutated: none }, codec.types), "failure")
  return onChannel(classify(node.node, asThrow, { result: fn.effect.success, throws: "opaque", mutated: none }, codec.types), "defect")
}

/** The `{key, op, args}` record of an `{"unscripted"}` answer, or `null` when it is not one. */
function unscriptedCall(call: TslValue): { readonly key: string; readonly op: string; readonly args: string } | null {
  if (call.k !== "rec") return null
  const field = (name: string): TslValue | undefined => call.fields.find(([n]) => n === name)?.[1]
  const key = field("key")
  const op = field("op")
  const args = field("args")
  if (key?.k !== "str" || op?.k !== "str" || args === undefined) return null
  return { key: key.value, op: op.value, args: show(args) }
}

const describeValue = (n: Extract<NodeCapture, { readonly k: "ok" | "throw" | "error" }>): string =>
  n.k === "error" ? `${n.error.ctor}: ${JSON.stringify(reportedText(n.error.message))}` : show(n.value)

/** The report's wording of an Effect case's Node side. */
export function describeEffectNode(node: EffectNode): string {
  if (node.k === "other") {
    switch (node.node.k) {
      case "stack": return "RangeError: call stack exhausted"
      case "size": return "(more parts than are written out: not compared)"
      // Never built for an Effect run: an Effect function that reads the clock has no oracle entry (`EFFECT_CLOCK`, T-P6-60).
      case "clock": return "the run read the host clock"
      case "timeout": return `timeout after ${node.node.ms} ms`
      case "unencodable": return `unencodable ${node.node.what}: ${node.node.message}`
      case "harness": return `runner error: ${node.node.message}`
    }
  }
  const violations = node.node.violations.length > 0 ? ` [${node.node.violations.join("; ")}]` : ""
  const calls = node.calls.length > 0 ? ` (${node.calls.length} port call(s))` : ""
  return `${node.channel === "threw" ? (node.node.k === "error" ? "threw" : "throw") : node.channel} ${describeValue(node.node)}${calls}${violations}`
}
