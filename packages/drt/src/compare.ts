import { deeper, fromJson, isDate, isDateMember, jsonText, memberKindOf, resolveShared, tagsLeftOut, variantName, walked } from "@ts-lean/tsir"
import type { Walk, TslValue, TsirType, TsirTypeDecl, TypeTable } from "@ts-lean/tsir"
import { NATIVE_ERROR_CONSTRUCTORS, isErrorValueType } from "@ts-lean/tsir/builtins"

/* T-P4-05 — the DRT comparator and classification (ADR-EL-014,
 * EL-COMP-009 §7, §8).
 *
 * One DRT case runs the real TypeScript function (Node) and the generated
 * Lean definition (the `tsl-oracle`) on the same `tsl-value/0` input and
 * puts the pair in exactly one bucket:
 *
 * - `agree`       both completed the same way with equal values;
 * - `outside`     the Lean side left the verified model (`fail`, `none`, a
 *                 timeout `div?`, a crash) or Node hit an engine limit (an
 *                 exhausted call stack): not a pass, not a failure;
 * - `divergence`  a real mismatch — the gate fails;
 * - `harness`     nothing meaningful was compared (a request the oracle
 *                 rejected, a protocol violation, a module that does not
 *                 load) — the gate fails too, it is never a pass.
 *
 * The value comparison applies the EL-COMP-009 §2/§7.4 equivalences and ONLY
 * those: `-0` equals `int 0`; two fractions are equal when they are the same double; an
 * absent OPTIONAL record field equals one holding `undefined`. Everything
 * else is strict: NaN equals only NaN, the infinities only themselves, an
 * `int` never equals a `frac`; strings are compared by UTF-16 code unit (the
 * plain and `{utf16}` forms of one string are equal, a lone surrogate never
 * equals a replacement character); `undefined` never equals an absent
 * REQUIRED field or an undeclared one, and a Lean `undefined` never equals a
 * field absent on the Node side; map entries and set members are
 * compared in insertion order (JavaScript iteration order is observable);
 * record fields are compared by name (both encoders emit declaration order,
 * EL-COMP-009 §4).
 *
 * The canonical encoding separates strings from numbers (EL-COMP-009 §3: a
 * string spelled "NaN", "+Inf" or "-Inf" is written `{utf16}`), so no JSON
 * value has two readings and the comparator reads Lean answers without a
 * type. */

/* ---------------- the two sides ---------------- */

/** One Lean oracle answer (EL-COMP-009 §7.2), plus the harness-side
 * outcomes: no answer within the per-call timeout (`div?`), a process that
 * died answering, and a line that is not one of the protocol shapes.
 *
 * `post` is the post-state of each mutated parameter, in parameter order, and is present exactly on the answers of
 * a backward-mode declaration (`okPost` / `throwPost`, T-RUN-06, ADR-EL-012): `undefined` on `ok` / `throw`.
 *
 * `cut`: a value of the answer has more levels than the {@link LEAN_LEVELS} that Lean writes; what lies below is `unwritten` in it (T-P6-598). */
export type LeanAnswer =
  | { readonly k: "ok"; readonly value: TslValue; readonly post?: readonly TslValue[]; readonly cut?: true }
  | { readonly k: "throw"; readonly value: TslValue; readonly post?: readonly TslValue[]; readonly cut?: true }
  /** An Effect function's run (EL-COMP-009 §7.6, T-P5-14): succeeded at `A`, failed typed at `E`, died with a defect. */
  | { readonly k: "success"; readonly value: TslValue; readonly cut?: true }
  | { readonly k: "failure"; readonly value: TslValue; readonly cut?: true }
  | { readonly k: "defect"; readonly value: TslValue; readonly cut?: true }
  /** An Effect function's run called a port operation with an argument list its services script has no reply for:
   * `call` is `{rec: [["key", k], ["op", o], ["args", {arr: …}]]}` (§7.2, §7.6 Decision 2). */
  | { readonly k: "unscripted"; readonly call: TslValue }
  | { readonly k: "fail"; readonly reason: string }
  | { readonly k: "none"; readonly reason: "external" | "divergence" }
  | { readonly k: "error"; readonly message: string }
  | { readonly k: "timeout"; readonly ms: number }
  /** The process neither ran nor waited for a processor for `idleMs` (stopped, or waiting for the disk or for memory) while
   * the request had used less than its limit: a fault of the machine, which says nothing about the program (T-P6-408). */
  | { readonly k: "stuck"; readonly idleMs: number }
  /** The oracle was started and did not answer its first request, which is no case, in the time it has for its start. */
  | { readonly k: "unstarted"; readonly detail: string }
  | { readonly k: "crash"; readonly detail: string }
  | { readonly k: "garbled"; readonly line: string; readonly problem: string }

/** The report's wording of a `stuck` oracle. */
export const stuckText = (a: { readonly idleMs: number }): string => `the oracle stood still for ${a.idleMs} ms with no answer: neither its process nor one that it started ran or waited for a processor, so nothing is known about the case. Either the machine failed (the process was stopped, or waits for the disk or for memory), or the command given as the oracle has the work done elsewhere (a service, a container, another machine), where its time cannot be seen: give the oracle's own executable, or a script that starts it`

/** The three channels of an Effect run the model keeps distinct (EL-COMP-011 §2): success at `A`, typed failure at `E`,
 * defect (untyped). */
export type EffectChannel = "success" | "failure" | "defect"

/** A JavaScript `Error` object (or subclass) the Node side threw. It is kept apart from thrown data values: the model
 * builds an error only as the record `{ name, message }` of `new Error(m)` or a NativeError (`TsLean.JsError`,
 * T-P6-17), so a Node `Error` agrees with a Lean thrown value only through {@link classify}'s error-record rule
 * (T-P6-43), never through the value comparison. */
export interface JsErrorInfo {
  /** The constructor name on the prototype chain (`TypeError`, a user class). */
  readonly ctor: string
  /** The nearest constructor on the prototype chain that is `Error` or a NativeError, by identity (T-P6-06); `null` when none
   * is. Absent from a capture made before T-P6-06. */
  readonly native?: string | null
  /** The error's own property keys other than `message` and `stack` (T-P6-06: `cause`, a field a subclass sets). */
  readonly ownKeys?: readonly string[]
  readonly name: string
  readonly message: string
}

/** The Node side of one case (the real TypeScript function). `post` is the post-state of each parameter the
 * effect summary declares mutated, encoded at that parameter's type, in parameter order (empty when none is). */
/** `dropped`: the paths of the `void` places that held a value, which the model has none for (T-P6-262); absent: none. */
export type NodeCapture =
  | { readonly k: "ok"; readonly value: TslValue; readonly post: readonly TslValue[]; readonly violations: readonly string[]; readonly dropped?: readonly string[]; readonly got?: readonly string[] }
  | { readonly k: "throw"; readonly value: TslValue; readonly post: readonly TslValue[]; readonly violations: readonly string[]; readonly dropped?: readonly string[]; readonly got?: readonly string[] }
  /** A thrown JavaScript `Error`. `post` and `violations` are captured exactly as on the `throw` path (a throw preserves
   * a partial mutation, ADR-EL-012), so an Error throw that agrees with the model is still held to its post-state and
   * to the Node-side observations the model has no counterpart for (T-P6-43). */
  | { readonly k: "error"; readonly error: JsErrorInfo; readonly post: readonly TslValue[]; readonly violations: readonly string[]; readonly dropped?: readonly string[]; readonly got?: readonly string[] }
  /** The engine's own call-stack limit (`RangeError: Maximum call stack size
   * exceeded`), in the program or where Node passes a deep value between two threads (T-P6-598): not ECMAScript semantics (EL-COMP-009 §7.4). */
  | { readonly k: "stack" }
  /** What Node gave has more parts than are written out (`PART_LIMIT`, T-P6-831): nothing is known of it. `violations`: what is certain all the same, as an
   * argument that the call changed; absent: nothing. */
  | { readonly k: "size"; readonly violations?: readonly string[] }
  /** The run of a declaration whose model reads the clock read the host's (`new Date()`, `Date.now()`; H-18, T-P6-60). */
  | { readonly k: "clock" }
  | { readonly k: "timeout"; readonly ms: number }
  /** The result/thrown value, or the post-state of a mutated parameter, has no `tsl-value/0` form at its declared
   * type (a `num`-typed result that is a string, a record missing a required field, a function value): the program
   * left its declared type. */
  | { readonly k: "unencodable"; readonly what: "result" | "thrown" | "post"; readonly message: string }
  /** The runner could not run the call (module load, missing export, a
   * result the structured clone cannot copy). */
  | { readonly k: "harness"; readonly message: string }

/* ---------------- parsing the oracle's answer ---------------- */

const onlyKey = (o: Record<string, unknown>): string | undefined => {
  const keys = Object.keys(o)
  return keys.length === 1 ? keys[0] : undefined
}

/** How many levels of a value Lean writes (`TslValue.toJson`, lean/TsLean/Value.lean): what lies at the next one is a bare `null`. */
export const LEAN_LEVELS = 10_000

/** Parse one oracle answer line strictly: exactly one of the §7.2
 * shapes, with a well-formed `tsl-value/0` payload. Anything else is
 * `garbled` (a harness defect), never a value. */
export function parseLeanLine(line: string): LeanAnswer {
  let raw: unknown
  try {
    raw = JSON.parse(line)
  } catch {
    return { k: "garbled", line, problem: "not JSON" }
  }
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return { k: "garbled", line, problem: "not a JSON object" }
  const o = raw as Record<string, unknown>
  const key = onlyKey(o)
  if (key === undefined) return { k: "garbled", line, problem: "an answer has exactly one key" }
  const payload = o[key]
  switch (key) {
    case "ok":
    case "throw":
    case "okPost":
    case "throwPost":
    case "success":
    case "failure":
    case "defect":
    case "unscripted": {
      let cut = false
      const read = (part: unknown): TslValue => resolveShared(fromJson(part, { levels: LEAN_LEVELS, met: () => { cut = true } }))
      const whole = (): { readonly cut?: true } => (cut ? { cut } : {})
      try {
        if (key === "okPost" || key === "throwPost") {
          if (!Array.isArray(payload) || payload.length !== 2) return { k: "garbled", line, problem: "a post answer is [value, [post-state…]]" }
          const [first, rest] = payload as [unknown, unknown]
          if (!Array.isArray(rest)) return { k: "garbled", line, problem: "the post-state of a post answer is an array" }
          const [value, post] = [read(first), rest.map(read)]
          return { k: key === "okPost" ? "ok" : "throw", value, post, ...whole() }
        }
        const value = read(payload)
        return key === "unscripted" ? { k: key, call: value } : { k: key, value, ...whole() }
      } catch (failure) {
        return { k: "garbled", line, problem: `malformed tsl-value/0 payload: ${failure instanceof Error ? failure.message : String(failure)}` }
      }
    }
    case "fail":
      return typeof payload === "string" && payload !== "" ? { k: "fail", reason: payload } : { k: "garbled", line, problem: "fail reason must be a non-empty string" }
    case "none":
      return payload === "external" || payload === "divergence" ? { k: "none", reason: payload } : { k: "garbled", line, problem: "none must be external or divergence" }
    case "error":
      return typeof payload === "string" ? { k: "error", message: payload } : { k: "garbled", line, problem: "error message must be a string" }
    default:
      return { k: "garbled", line, problem: `unknown answer key ${JSON.stringify(key)}` }
  }
}

/* ---------------- the value comparison ---------------- */

/** Where two values first differ, or `null` when they are equal under the
 * EL-COMP-009 equivalences. `path` is a JSON-pointer-like location. */
export type ValueMismatch = string | null

const isNumber = (v: TslValue): boolean =>
  v.k === "int" || v.k === "negZero" || v.k === "frac" || v.k === "nan" || v.k === "posInf" || v.k === "negInf"

const show = (v: TslValue): string => {
  const text = jsonText(v)
  return text.length > 120 ? `${text.slice(0, 117)}...` : text
}

/** `int` digits as an exact integer. */
const intOf = (digits: string): bigint => BigInt(digits)

/** Number equality under §2/§7.4: -0 only itself (`Object.is`); two fractions are equal
 * when they are the same double; NaN = NaN (for reporting: the same
 * outcome, not IEEE equality); ±Inf only themselves. */
function sameNumber(node: TslValue, lean: TslValue): boolean {
  if (node.k === "int" && lean.k === "int") return intOf(node.digits) === intOf(lean.digits)
  if (node.k === "frac" && lean.k === "frac") return Number(node.decimal) === Number(lean.decimal)
  return node.k === lean.k && (node.k === "negZero" || node.k === "nan" || node.k === "posInf" || node.k === "negInf")
}

interface Guide {
  readonly types: TypeTable
}

/** The declaration lens, projected for the comparator: a structural type, or the declaration a ref names
 * through any alias chain. An unresolvable ref (unknown id, alias cycle) guides nothing. */
function resolveGuide(ty: TsirType | null, g: Guide): { readonly ty: TsirType | null; readonly decl: TsirTypeDecl | undefined } {
  if (ty === null) return { ty, decl: undefined }
  const r = g.types.resolve(ty)
  if (r.k === "type") return { ty: r.ty, decl: undefined }
  if (r.k === "decl") return { ty: r.ty, decl: r.decl }
  return { ty, decl: undefined }
}

/** The record a record value at `decl` is read at: `decl` itself, or the record member of a union (`string | Options`,
 * `tsir/0.18`, T-P6-135). */
function recordDeclOf(decl: TsirTypeDecl | undefined, types: TypeTable): Extract<TsirTypeDecl, { k: "record" }> | undefined {
  if (decl?.k === "record") return decl
  const member = decl?.k === "typeofUnion" ? decl.members.find((m) => memberKindOf(m, (id) => types.decl(id)?.k) === "record") : undefined
  const record = member?.k === "ref" ? types.decl(member.decl) : undefined
  return record?.k === "record" ? record : undefined
}

/** A type the comparator cannot use for guidance compares structurally. */
const structural = (ty: TsirType | null): boolean =>
  ty === null || ty.k === "lib" || ty.k === "opaque" || ty.k === "fn"

function recordFields(fields: readonly (readonly [string, TslValue])[]): Map<string, TslValue> | string {
  const out = new Map<string, TslValue>()
  for (const [name, value] of fields) {
    if (out.has(name)) return name
    out.set(name, value)
  }
  return out
}

/** Compare the Node value with the Lean value at the declared type `ty`
 * (`null`: structurally, no optional-field equivalence). */
export function compareValues(node: TslValue, lean: TslValue, ty: TsirType | null, types: TypeTable): ValueMismatch {
  return walked(cmp(resolveShared(node), resolveShared(lean), ty, { types }, "$"))
}

function* cmp(node: TslValue, lean: TslValue, declared: TsirType | null, g: Guide, path: string): Walk<ValueMismatch> {
  // Lean says nothing of this part, so nothing differs here. That the values are equal is not known: `classify` makes no agreement of it.
  if (lean.k === "unwritten") return null
  const { ty, decl } = resolveGuide(declared, g)
  // `T | undefined`: both `undefined`, or both a `T` (one-sided is a kind mismatch below). `T | null`, and `T | null | undefined`
  // (T-P6-56): two `null`s are equal below (`case "null"`), and `null` against `undefined` is a kind mismatch.
  if (ty !== null && ty.k === "option") return yield* deeper(cmp(node, lean, node.k === "undef" && lean.k === "undef" ? null : ty.some, g, path))
  const guided = !structural(ty)
  if (isNumber(node) || isNumber(lean)) {
    if (!isNumber(node) || !isNumber(lean)) return `${path}: ${show(node)} vs ${show(lean)} (number on one side only)`
    return sameNumber(node, lean) ? null : `${path}: number ${show(node)} vs ${show(lean)}`
  }
  if (node.k === "str" || lean.k === "str") {
    if (node.k !== "str" || lean.k !== "str") return `${path}: ${show(node)} vs ${show(lean)} (string on one side only)`
    if (node.value === lean.value) return null
    // The message only: the first differing code unit (a length difference is a difference at the shorter length).
    const a = node.value
    const b = lean.value
    if (a.length !== b.length) return `${path}: string length ${a.length} vs ${b.length} (${show(node)} vs ${show(lean)})`
    let i = 0
    while (a[i] === b[i]) i += 1
    return `${path}: string differs at code unit ${i} (0x${a.charCodeAt(i).toString(16)} vs 0x${b.charCodeAt(i).toString(16)})`
  }
  if (node.k !== lean.k) return `${path}: ${node.k} vs ${lean.k} (${show(node)} vs ${show(lean)})`
  switch (node.k) {
    case "bool":
      return node.value === (lean as typeof node).value ? null : `${path}: ${node.value} vs ${(lean as typeof node).value}`
    case "undef":
    case "null":
      return null
    case "date": {
      const other = lean as typeof node
      return node.time === other.time ? null : `${path}: ${show(node)} vs ${show(other)}`
    }
    case "arr": {
      const other = lean as typeof node
      if (node.items.length !== other.items.length) return `${path}: array length ${node.items.length} vs ${other.items.length}`
      for (let i = 0; i < node.items.length; i += 1) {
        const elemTy = guided && ty!.k === "array" ? ty!.elem : guided && ty!.k === "tuple" ? (ty!.elems[i] ?? null) : null
        const m = yield* deeper(cmp(node.items[i]!, other.items[i]!, elemTy, g, `${path}[${i}]`))
        if (m !== null) return m
      }
      return null
    }
    case "set": {
      const other = lean as typeof node
      if (node.values.length !== other.values.length) return `${path}: set size ${node.values.length} vs ${other.values.length}`
      const elemTy = guided && ty!.k === "set" ? ty!.elem : null
      for (let i = 0; i < node.values.length; i += 1) {
        const m = yield* deeper(cmp(node.values[i]!, other.values[i]!, elemTy, g, `${path}{#${i}}`))
        if (m !== null) return m
      }
      return null
    }
    case "map": {
      const other = lean as typeof node
      if (node.entries.length !== other.entries.length) return `${path}: map size ${node.entries.length} vs ${other.entries.length}`
      const keyTy = guided && ty!.k === "map" ? ty!.key : null
      const valueTy = guided && ty!.k === "map" ? ty!.value : null
      for (let i = 0; i < node.entries.length; i += 1) {
        const [nk, nv] = node.entries[i]!
        const [lk, lv] = other.entries[i]!
        const mk = yield* deeper(cmp(nk, lk, keyTy, g, `${path}<key #${i}>`))
        if (mk !== null) return mk
        const mv = yield* deeper(cmp(nv, lv, valueTy, g, `${path}<value #${i}>`))
        if (mv !== null) return mv
      }
      return null
    }
    case "variant": {
      const other = lean as typeof node
      if (node.tag !== other.tag) return `${path}: variant tag ${JSON.stringify(node.tag)} vs ${JSON.stringify(other.tag)}`
      const variant = decl?.k === "union" ? decl.variants.find((v) => variantName(v.tag) === node.tag) : undefined
      if (decl?.k === "union" && variant === undefined) return `${path}: variant tag ${JSON.stringify(node.tag)} is not declared by ${decl.name}`
      return yield* deeper(cmp(node.value, other.value, variant === undefined ? null : { k: "ref", decl: variant.record }, g, `${path}<${node.tag}>`))
    }
    case "rec": {
      const other = lean as typeof node
      const a = recordFields(node.fields)
      const b = recordFields(other.fields)
      if (typeof a === "string") return `${path}: duplicate field ${JSON.stringify(a)} on the Node side`
      if (typeof b === "string") return `${path}: duplicate field ${JSON.stringify(b)} on the Lean side`
      const record = recordDeclOf(decl, g.types)
      if (record !== undefined) {
        const declared = new Map(record.fields.map((f) => [f.name, f] as const))
        for (const name of [...a.keys(), ...b.keys()]) {
          if (!declared.has(name)) return `${path}.${name}: field not declared by ${record.name} (${a.has(name) ? "Node" : "Lean"} side)`
        }
        for (const field of record.fields) {
          const nv = a.get(field.name)
          const lv = b.get(field.name)
          const at = `${path}.${field.name}`
          if (nv === undefined && lv === undefined) {
            if (!field.optional) return `${at}: required field absent on both sides`
            continue
          }
          if (nv === undefined || lv === undefined) {
            const present = (nv ?? lv)!
            // §7.4: an optional field is one `Option` in Lean — absent and
            // `undefined` are the same model value.
            // What Lean left out may be that `undefined`.
            if (field.optional && (present.k === "undef" || present.k === "unwritten")) continue
            return `${at}: field present on the ${nv === undefined ? "Lean" : "Node"} side only (${show(present)})`
          }
          const m = yield* deeper(cmp(nv, lv, field.type, g, at))
          if (m !== null) return m
        }
        return null
      }
      // Structural (no declared record: an opaque throw): the same field names. The Lean encoder omits an optional
      // field that is `none`, so a Node field holding `undefined` that the Lean record lacks is the one model value
      // (§7.4, T-VAL-05); the converse (a Lean `undef` the Node record lacks), and any other one-sided field, is a
      // mismatch.
      for (const [name, nv] of a) if (!b.has(name) && nv.k !== "undef") return `${path}.${name}: field present on the Node side only`
      for (const name of b.keys()) if (!a.has(name)) return `${path}.${name}: field present on the Lean side only`
      for (const [name, nv] of a) {
        const lv = b.get(name)
        if (lv === undefined) continue
        const m = yield* deeper(cmp(nv, lv, null, g, `${path}.${name}`))
        if (m !== null) return m
      }
      return null
    }
    case "ref":
    case "shared":
      return `${path}: unresolved ${node.k}`
    default:
      return `${path}: ${node.k} is not comparable`
  }
}

/* ---------------- classification ---------------- */

/** Why a case is outside the verified model (neither a pass nor a failure). */
export type OutsideReason =
  | `fail:${string}`
  | "none:external"
  | "none:divergence"
  | "div?"
  | "crash"
  | "node-stack"
  | "node-size"
  | "lean-depth"
  | typeof ERROR_MESSAGE
  | typeof CLOCK_READ

/** The outside reason of a case whose run in Node read the host clock (H-18, T-P6-60): the path is PROVEN-only. */
export const CLOCK_READ = "clock-read"

/** The outside reason of a case in which both sides throw the same kind of error, and the model has no message for it (T-P6-644). */
export const ERROR_MESSAGE = "error-message"

/** The kind of a real mismatch: the Node/Lean outcome pair, or a Node-side
 * observation the model has no counterpart for. Shrinking preserves it. */
export type DivergenceKind =
  | "ok/ok"
  | "throw/throw"
  | "ok/throw"
  | "throw/ok"
  | "error/ok"
  | "error/throw"
  | "timeout/ok"
  | "timeout/throw"
  | "unencodable/ok"
  | "unencodable/throw"
  /** Both completed the same way with equal values, but the post-state of a mutated parameter differs (T-RUN-06): on
   * the return path, or on the throw path (a throw preserves the partial mutation, ADR-EL-012). */
  | "post/ok"
  | "post/throw"
  | "shape"
  /** The module left a runner fault (an unhandled rejection or an uncaught timer exception, D-06 A1): an
   * observation the Lean model has no counterpart for, found beside the case verdicts, never by `classify`. */
  | "fault"
  /** An Effect function (T-P5-11, `effect-gate.ts`): the Node outcome (a channel, a throw before the Effect existed, a
   * JavaScript `Error` thrown so, a timeout, a value that leaves its type) against the Lean channel, or the same channel
   * with unequal values (`success/success`, …). */
  | `${EffectChannel | "throw" | "error" | "timeout" | "unencodable"}/${EffectChannel}`
  | `${EffectChannel}/throw`
  /** An Effect function's model called a port operation with an argument list Node did not use (`{"unscripted"}` for an
   * argument-checked operation, EL-COMP-009 §7.6 Decision 2). */
  | "unscripted"
  /** The same answer when Node gave none in time: which port calls it makes is then not known, so the model's call is no
   * fault, and that Node has no end is what differs (T-P6-408). */
  | "timeout/unscripted"

export type Verdict =
  /** `ok` / `throw`: a plain declaration (or an Effect function that threw before its Effect existed); an Effect
   * channel: an Effect function's run (T-P5-11). The report counts `success` with `ok` and the rest with `throw`.
   * `dropped`: a value at a `void` place was left out of the comparison (T-P6-262). */
  | { readonly bucket: "agree"; readonly outcome: "ok" | "throw" | EffectChannel; readonly dropped?: true }
  | { readonly bucket: "outside"; readonly reason: OutsideReason }
  | { readonly bucket: "divergence"; readonly kind: DivergenceKind; readonly detail: string }
  | { readonly bucket: "harness"; readonly detail: string }

/** What the comparison needs to know about the function under test. */
export interface CompareSignature {
  readonly result: TsirType
  /** The declared thrown record/union, `"opaque"` (a structural `TslValue`),
   * or `null` (the function cannot throw: run at `ε := Empty`). */
  readonly throws: TsirType | "opaque" | null
  /** The parameters the effect summary declares mutated, in parameter order, with their declared types: the
   * post-state the oracle must answer and Node must capture (empty for a forward declaration). */
  readonly mutated: readonly { readonly index: number; readonly type: TsirType }[]
}

const errorText = (e: JsErrorInfo): string =>
  `${e.ctor}${e.name !== e.ctor ? ` (name ${JSON.stringify(e.name)})` : ""}: ${JSON.stringify(e.message)}`

/** The post-state comparison of two completions that agree on the value: `null` when the declared-mutated parameters
 * agree, a `harness` verdict when the oracle's post-state does not match what the declaration declares (a missing,
 * an unexpected or a wrongly sized `post` is a protocol defect, never agreement), or a `post/ok` / `post/throw`
 * divergence naming the first argument that differs. */
function comparePost(node: Extract<NodeCapture, { readonly k: "ok" | "throw" | "error" }>, lean: Extract<LeanAnswer, { readonly k: "ok" | "throw" }>, sig: CompareSignature, types: TypeTable): Verdict | null {
  if (lean.post === undefined) {
    return sig.mutated.length === 0
      ? null
      : { bucket: "harness", detail: `the oracle answered no post-state for a declaration with declared-mutated parameters (${sig.mutated.map((m) => `$arg${m.index}`).join(", ")})` }
  }
  if (sig.mutated.length === 0) return { bucket: "harness", detail: `the oracle answered a post-state for a declaration with no declared-mutated parameter (${lean.post.length} value(s))` }
  if (lean.post.length !== sig.mutated.length || node.post.length !== sig.mutated.length) {
    return { bucket: "harness", detail: `post-state of the wrong size: ${sig.mutated.length} declared-mutated parameter(s), the oracle answered ${lean.post.length} value(s), Node captured ${node.post.length}` }
  }
  for (let i = 0; i < sig.mutated.length; i += 1) {
    const { index, type } = sig.mutated[i]!
    const compared = compareValues(node.post[i]!, lean.post[i]!, type, types)
    if (compared !== null) return { bucket: "divergence", kind: node.k === "ok" ? "post/ok" : "post/throw", detail: `post-state ${compared.replace(/^\$/, () => `$arg${index}`)}` }
  }
  return null
}

/** The constructors whose objects the model builds as the error record (`Error.new`, T-P6-17): `Error` and the six
 * NativeErrors. Any other class on the prototype chain (`AggregateError`, a user class that adds to the instance) is an
 * error the model never builds. */
const MODELLED_ERRORS: ReadonlySet<string> = new Set(NATIVE_ERROR_CONSTRUCTORS)

/** Whether the model builds the Node error (T-P6-06): its constructor is a modelled one, or it is an instance of a user
 * class whose nearest native base is (`class E extends TypeError {}`, which the lowering admits only when the class adds
 * nothing to the instance) and that carries no own property beyond `message` and `stack`. The record holds `name` and
 * `message` only: the class's identity is not modelled, and `instanceof` of a program class stays refused (TSL-E213). */
function modelledError(error: JsErrorInfo): boolean {
  if (MODELLED_ERRORS.has(error.ctor)) return true
  return error.native !== undefined && error.native !== null && MODELLED_ERRORS.has(error.native) && (error.ownKeys ?? []).length === 0
}

/** The Lean thrown value read as the error record `TsLean.JsError.toValue`: exactly the two string fields `name` and
 * `message`, in that order. Anything else is not an error the model built (`null`). */
function errorRecordOf(v: TslValue): { readonly name: TslValue; readonly message: TslValue } | null {
  const r = resolveShared(v)
  if (r.k !== "rec" || r.fields.length !== 2) return null
  const [n0, name] = r.fields[0]!
  const [n1, message] = r.fields[1]!
  if (n0 !== "name" || n1 !== "message" || name.k !== "str" || message.k !== "str") return null
  return { name, message }
}

/** The name of an error that the model has without its message: `TsLean.Json.syntaxError`, a form that no program throws. */
function errorWithoutMessage(v: TslValue): string | null {
  if (v.k !== "variant" || v.tag !== "TsLean.JsError.withoutMessage" || v.value.k !== "rec") return null
  const [field, ...more] = v.value.fields
  return field !== undefined && more.length === 0 && field[0] === "name" && field[1].k === "str" ? field[1].value : null
}

/** A Node `Error` against a Lean thrown value (T-P6-43): the case agrees when the error is one the model builds, the
 * declaration throws the error record (its thrown type is `ERROR_VALUE_TYPE`, or opaque) and both `name` and `message`
 * are equal by UTF-16 code unit; everything else is an `error/throw` divergence naming both sides. An agreeing pair is
 * then held to the post-state and to the Node-side observations, exactly like two agreeing throws. Where
 * the model has the error without its message, all else is asked as well, and the case is outside: no agreement (T-P6-644). */
function classifyError(node: Extract<NodeCapture, { readonly k: "error" }>, lean: Extract<LeanAnswer, { readonly k: "throw" }>, sig: CompareSignature, types: TypeTable): Verdict {
  const diverge = (why: string): Verdict => ({ bucket: "divergence", kind: "error/throw", detail: `Node threw ${errorText(node.error)}; Lean threw ${show(lean.value)} (${why})` })
  if (!modelledError(node.error)) return diverge(`the model builds no ${node.error.ctor}: only Error, the six NativeErrors and their subclasses that add nothing to the instance`)
  if (sig.throws === null || (sig.throws !== "opaque" && !isErrorValueType(sig.throws))) return diverge("the declaration does not throw the error record")
  const unsaid = errorWithoutMessage(lean.value)
  if (unsaid !== null && node.error.ctor !== unsaid) return diverge(`the model throws a ${unsaid}`)
  const record = unsaid === null ? errorRecordOf(lean.value) : { name: { k: "str", value: unsaid } as const, message: { k: "str", value: node.error.message } as const }
  if (record === null) return diverge("the Lean value is not the error record { name, message }")
  const name = compareValues({ k: "str", value: node.error.name }, record.name, null, types)
  if (name !== null) return diverge(`name ${name.replace(/^\$: /, "")}`)
  const message = compareValues({ k: "str", value: node.error.message }, record.message, null, types)
  if (message !== null) return diverge(`message ${message.replace(/^\$: /, "")}`)
  const post = comparePost(node, lean, sig, types)
  if (post !== null) return post
  if (node.violations.length > 0) return { bucket: "divergence", kind: "shape", detail: node.violations.join("; ") }
  return unsaid === null ? { bucket: "agree", outcome: "throw", ...leftOut(node) } : { bucket: "outside", reason: ERROR_MESSAGE }
}

const leftOut = (node: { readonly dropped?: readonly string[] }): { readonly dropped?: true } => (node.dropped === undefined ? {} : { dropped: true })

/** What is said of a value of Node that is not written out, where Lean answered. */
export const tooLarge = ({ violations }: Extract<NodeCapture, { readonly k: "size" }>): Verdict =>
  violations === undefined ? { bucket: "outside", reason: "node-size" } : { bucket: "divergence", kind: "shape", detail: violations.join("; ") }

/** Put one case in exactly one bucket (EL-COMP-009 §8). What Lean wrote of a value that is too deep for it is compared like any other; only when
 * nothing differs there is the case outside, since the rest is not known (T-P6-598). */
export function classify(node: NodeCapture, lean: LeanAnswer, sig: CompareSignature, types: TypeTable): Verdict {
  const verdict = classifyWritten(node, lean, sig, types)
  return verdict.bucket === "agree" && "cut" in lean && lean.cut === true ? { bucket: "outside", reason: "lean-depth" } : verdict
}

function classifyWritten(node: NodeCapture, lean: LeanAnswer, sig: CompareSignature, types: TypeTable): Verdict {
  // 1. Nothing comparable ran: a harness defect, never a pass.
  if (lean.k === "garbled") return { bucket: "harness", detail: `oracle protocol violation (${lean.problem}): ${lean.line.slice(0, 200)}` }
  if (lean.k === "stuck") return { bucket: "harness", detail: stuckText(lean) }
  if (lean.k === "unstarted") return { bucket: "harness", detail: lean.detail }
  if (lean.k === "error") return { bucket: "harness", detail: `oracle request error: ${lean.message}` }
  if (node.k === "harness") return { bucket: "harness", detail: `node runner: ${node.message}` }
  // The run read the host clock (T-P6-60, H-18): the two sides had different reads, so nothing they answered is comparable.
  if (node.k === "clock") return { bucket: "outside", reason: CLOCK_READ }
  // An Effect function's answer to a declaration compared as a plain one: the request and the entry disagree.
  if (lean.k === "success" || lean.k === "failure" || lean.k === "defect" || lean.k === "unscripted") return { bucket: "harness", detail: `the oracle answered an Effect run (${lean.k}) to a request compared as a plain call (EL-COMP-009 §7.6)` }
  // 2. The Lean side left the verified model (§7.2): outside, whatever Node did.
  if (lean.k === "fail") return { bucket: "outside", reason: `fail:${lean.reason}` }
  if (lean.k === "none") return { bucket: "outside", reason: `none:${lean.reason}` }
  if (lean.k === "timeout") return { bucket: "outside", reason: "div?" }
  if (lean.k === "crash") return { bucket: "outside", reason: "crash" }
  // 3. Lean answered a value or a thrown value.
  if (node.k === "stack") return { bucket: "outside", reason: "node-stack" }
  if (node.k === "size") return tooLarge(node)
  if (node.k === "timeout") return { bucket: "divergence", kind: lean.k === "ok" ? "timeout/ok" : "timeout/throw", detail: `Node did not finish within ${node.ms} ms; Lean answered ${lean.k} ${show(lean.value)}` }
  if (node.k === "unencodable") return { bucket: "divergence", kind: lean.k === "ok" ? "unencodable/ok" : "unencodable/throw", detail: `the Node ${node.what} leaves its declared type (${node.message}); Lean answered ${lean.k} ${show(lean.value)}` }
  if (node.k === "error") {
    if (lean.k === "throw") return classifyError(node, lean, sig, types)
    return { bucket: "divergence", kind: "error/ok", detail: `Node threw ${errorText(node.error)}; Lean returned ${show(lean.value)}` }
  }
  if (node.k === "ok" && lean.k === "throw") return { bucket: "divergence", kind: "ok/throw", detail: `Node returned ${show(node.value)}; Lean threw ${show(lean.value)}` }
  if (node.k === "throw" && lean.k === "ok") return { bucket: "divergence", kind: "throw/ok", detail: `Node threw ${show(node.value)}; Lean returned ${show(lean.value)}` }
  const ty = node.k === "ok" ? sig.result : sig.throws === "opaque" || sig.throws === null ? null : sig.throws
  const compared = compareValues(node.value, lean.value, ty, types)
  if (compared !== null) return { bucket: "divergence", kind: node.k === "ok" ? "ok/ok" : "throw/throw", detail: compared }
  // 3b. Equal values: the post-state of each declared-mutated parameter (ADR-EL-012, ADR-EL-014), on both paths.
  const post = comparePost(node, lean, sig, types)
  if (post !== null) return post
  // 4. Equal values, but Node did something the model has no counterpart for
  //    (an undeclared field, a class instance, an unmodelled argument mutation).
  if (node.violations.length > 0) return { bucket: "divergence", kind: "shape", detail: node.violations.join("; ") }
  return { bucket: "agree", outcome: node.k, ...leftOut(node) }
}

/** A stable one-word label for tables: `agree:ok`, `outside:fail:nonIntegral`,
 * `divergence:ok/ok`, `harness`. */
export function verdictLabel(v: Verdict): string {
  switch (v.bucket) {
    case "agree": return `agree:${v.outcome}`
    case "outside": return `outside:${v.reason}`
    case "divergence": return `divergence:${v.kind}`
    case "harness": return "harness"
  }
}

/* ---------------- Node-side shape checks ---------------- */

/** One record-typed object part of a Node value: where it is, the record it is read at, and the own keys that record
 * allows (a union variant's also allows the union's tag). */
interface RecordPart {
  readonly at: string
  readonly value: Record<string, unknown>
  readonly record: Extract<TsirTypeDecl, { k: "record" }>
  readonly allowed: ReadonlySet<string>
}

/** Every record-typed object part of a Node value, reached along its declared type `ty`, with the paths the runner's
 * erasure facts use (`$`, `.<field>`, `[i]`, `<key #i>`, `<value #i>`, `{#i}`, `.<key>` of a plain object, `tsrunner.ts`).
 * `onDate` gets the path of every `Date` at a type that says it is one. A part the type does not guide (a `lib`, opaque or function type, a union whose tag names no variant) is not entered. */
function recordParts(x: unknown, ty: TsirType | null, types: TypeTable, path: string, onDate?: (at: string) => void): RecordPart[] {
  const out: RecordPart[] = []
  walkRecords(x, ty, types, { start: path, levels: 64, step: (at, step) => at + step, onPart: (part) => { out.push(part) }, onDate })
  return out
}

/** Whether the own keys of `xs` are its places and nothing else: a result of `match` has `index` too, and a list with a hole has a place less. */
const onlyPlaces = (xs: readonly unknown[]): boolean => {
  const keys = Object.keys(xs)
  return keys.length === xs.length && keys.every((key, i) => key === String(i))
}

/** Whether what is read of `x` at `ty` is less than `x` (T-P6-831): a record-typed part, at any depth, holds an own field that its type does not declare, or a list,
 * typed or not, has a key that is no place, or a hole. `x` has an encoding at `ty`; any other may have no end. */
export function holdsUndeclared(x: unknown, ty: TsirType, types: TypeTable): boolean {
  const met = new Set<unknown>()
  const open = [x]
  while (open.length > 0) {
    const v = open.pop()
    if (typeof v !== "object" || v === null || met.has(v)) continue
    met.add(v)
    if (Array.isArray(v) && !onlyPlaces(v)) return true
    for (const part of v instanceof Map ? [...v.keys(), ...v.values()] : v instanceof Set ? v : Object.values(v)) open.push(part)
  }
  let found = false
  walkRecords(x, ty, types, { start: "", levels: Number.POSITIVE_INFINITY, step: () => "", onPart: ({ value, allowed }) => { found ||= Object.keys(value).some((key) => !allowed.has(key)) } })
  return found
}

/** The walk of {@link recordParts}: `step` makes the path of a part of the one it is in, `levels` is how deep it goes. */
function walkRecords(x: unknown, ty: TsirType | null, types: TypeTable, { start, levels, step, onPart, onDate }: { readonly start: string; readonly levels: number; readonly step: (at: string, step: string) => string; readonly onPart: (part: RecordPart) => void; readonly onDate?: ((at: string) => void) | undefined }): void {
  const open: (readonly [unknown, TsirType | null, string, number])[] = [[x, ty, start, 0]]
  let parts: (readonly [unknown, TsirType | null, string, number])[] = []
  const visit = (v: unknown, t: TsirType | null, at: string, depth: number): void => {
    const walk = (part: unknown, type: TsirType | null, here: string): void => { parts.push([part, type, here, depth + 1]) }
    if (depth > levels || v === null || typeof v !== "object") return
    const { ty: r, decl } = resolveGuide(t, { types })
    if (r === null) return
    if (isDate(v) && r.k !== "option") {
      if (isDateMember(r) || (decl?.k === "typeofUnion" && decl.members.some(isDateMember))) onDate?.(at)
      return
    }
    if (structural(r)) return
    if (r.k === "option") return walk(v, r.some, at)
    if (Array.isArray(v)) {
      if (r.k === "array") v.forEach((e, i) => walk(e, r.elem, step(at, `[${i}]`)))
      else if (r.k === "tuple") v.forEach((e, i) => walk(e, r.elems[i] ?? null, step(at, `[${i}]`)))
      return
    }
    if (v instanceof Map) {
      if (r.k === "map") [...v].forEach(([k, e], i) => { walk(k, r.key, step(at, `<key #${i}>`)); walk(e, r.value, step(at, `<value #${i}>`)) })
      return
    }
    if (v instanceof Set) {
      if (r.k === "set") [...v].forEach((e, i) => walk(e, r.elem, step(at, `{#${i}}`)))
      return
    }
    const o = v as Record<string, unknown>
    // T-P2-163: a string-keyed plain object (`Record<string, V>`, the `map` marked `plain`, T-P2-158) holds its entries as
    // own properties: each own enumerable string key's value at the map's value type, at the runner's path `<at>.<key>`
    // (`tsrunner.ts` `visit`). `Object.keys` and a read of an own key only: a `__proto__` or `constructor` key is the own
    // property, never the prototype's.
    if (r.k === "map" && r.plain === true) {
      for (const key of Object.keys(o)) walk(o[key], r.value, step(at, `.${key}`))
      return
    }
    let held = recordDeclOf(decl, types)
    if (decl?.k === "union") {
      const tag = o[decl.tagField]
      const variant = typeof tag === "string" || typeof tag === "boolean" ? decl.variants.find((c) => c.tag === tag) : undefined
      const rec = variant === undefined ? undefined : types.decl(variant.record)
      if (rec?.k !== "record") return
      held = rec
    }
    if (held === undefined) return
    // A variant's record leaves its tag out, and the value has it, also where it is read at the variant alone (T-P6-352).
    onPart({ at, value: o, record: held, allowed: new Set([...tagsLeftOut(held, types).map((tag) => tag.field), ...held.fields.map((f) => f.name)]) })
    for (const f of held.fields) if (f.name in o) walk(o[f.name], f.type, step(at, `.${f.name}`))
  }
  for (let next = open.pop(); next !== undefined; next = open.pop()) {
    visit(next[0], next[1], next[2], next[3])
    // The parts of one value come before what stands after it.
    for (let i = parts.length - 1; i >= 0; i -= 1) open.push(parts[i]!)
    parts = []
  }
}

/** Undeclared own fields of record-typed parts of a (structured-cloned) Node
 * value: the model's records are exact (EL-COMP-015 §4), so a JavaScript
 * object with an extra own property is observably different even when every
 * declared field agrees. The type-guided encoder drops such fields, so this
 * walk runs on the raw value.
 *
 * T-P6-69: with `instances` (the paths where the runner saw an instance of a class admitted as a record, T-P6-49), only
 * the parts at those paths are held to their record's keys. Any other part is a plain object at a declared plain record
 * type (an interface, an alias, an object type), which structural typing lets hold more own keys: TypeScript does not
 * excess-check a value that is not a fresh literal, the translation converts it to the record (D-02), and no verified code
 * observes the keys it drops (R-Exact refuses every reflective read of a value that is not exact, EL-COMP-007 §6). */
export function undeclaredFields(x: unknown, ty: TsirType | null, types: TypeTable, path = "$", instances?: ReadonlySet<string>): string[] {
  const out: string[] = []
  for (const part of recordParts(x, ty, types, path)) {
    if (instances !== undefined && !instances.has(part.at)) continue
    for (const key of Object.keys(part.value)) if (!part.allowed.has(key)) out.push(`${part.at}.${key}: undeclared field on the Node value`)
  }
  return out
}

/** The paths, in a (structured-cloned) Node value read at its declared type `ty`, where an instance of a class named `name`
 * is the model's record (T-P6-49): the type guides the path to a record declaration of that name. The front end maps a
 * class type to a record exactly when it admits the class as a record (`recordClassShape`, T-P6-05), and a translated
 * function builds an instance only through an admitted class's `Class.constructor` (`new` of any other class is refused,
 * TSL-E205/E217, T-P6-09), so such an instance is compared by its own enumerable data properties, which the clone keeps and
 * the record's encoder reads; an extra own property is still an undeclared field (`undeclaredFields`). An instance at any
 * other path (a position typed by another record, by a non-record type or unguided) stays an `instance` divergence.
 *
 * A `Date` where the type says it is one stands among them under the name `Date` (T-P6-632): its time value is compared. */
export function recordClassPaths(x: unknown, ty: TsirType | null, types: TypeTable, path = "$"): ReadonlyMap<string, string> {
  const dates: string[] = []
  const parts = recordParts(x, ty, types, path, (at) => dates.push(at))
  return new Map([...parts.map((part) => [part.at, part.record.name] as const), ...dates.map((at) => [at, "Date"] as const)])
}
