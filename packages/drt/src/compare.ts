import { fromJson } from "@ts-lean/tsir"
import type { TslValue, TsirType, TsirTypeDecl, ValueTypeContext } from "@ts-lean/tsir"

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
 * those: `-0` equals `int 0`; a Lean `{frac: ""}` equals any TS fraction; an
 * absent OPTIONAL record field equals one holding `undefined`. Everything
 * else is strict: NaN equals only NaN, the infinities only themselves, an
 * `int` never equals a `frac`; strings are compared by UTF-16 code unit (the
 * plain and `{utf16}` forms of one string are equal, a lone surrogate never
 * equals a replacement character); `undefined` never equals an absent
 * REQUIRED field or an undeclared one; map entries and set members are
 * compared in insertion order (JavaScript iteration order is observable);
 * record fields are compared by name (both encoders emit declaration order,
 * EL-COMP-009 §4). */

/* ---------------- the two sides ---------------- */

/** One Lean oracle answer (EL-COMP-009 §7.2), plus the harness-side
 * outcomes: no answer within the per-call timeout (`div?`), a process that
 * died answering, and a line that is not one of the five protocol shapes. */
export type LeanAnswer =
  | { readonly k: "ok"; readonly value: TslValue }
  | { readonly k: "throw"; readonly value: TslValue }
  | { readonly k: "fail"; readonly reason: string }
  | { readonly k: "none"; readonly reason: "external" | "divergence" }
  | { readonly k: "error"; readonly message: string }
  | { readonly k: "timeout"; readonly ms: number }
  | { readonly k: "crash"; readonly detail: string }
  | { readonly k: "garbled"; readonly line: string; readonly problem: string }

/** A JavaScript `Error` object (or subclass) the Node side threw. The
 * `tsl-value/0` model has no Error value, so it is kept apart from thrown
 * data values and never equals any Lean thrown value. */
export interface JsErrorInfo {
  /** The constructor name on the prototype chain (`TypeError`, a user class). */
  readonly ctor: string
  readonly name: string
  readonly message: string
}

/** The Node side of one case (the real TypeScript function). */
export type NodeCapture =
  | { readonly k: "ok"; readonly value: TslValue; readonly violations: readonly string[] }
  | { readonly k: "throw"; readonly value: TslValue; readonly violations: readonly string[] }
  | { readonly k: "error"; readonly error: JsErrorInfo }
  /** The engine's own call-stack limit (`RangeError: Maximum call stack size
   * exceeded`): not ECMAScript semantics (EL-COMP-009 §7.4). */
  | { readonly k: "stack" }
  | { readonly k: "timeout"; readonly ms: number }
  /** The result/thrown value has no `tsl-value/0` form at its declared type
   * (a `num`-typed result that is a string, a record missing a required
   * field, a function value): the program left its declared type. */
  | { readonly k: "unencodable"; readonly what: "result" | "thrown"; readonly message: string }
  /** The runner could not run the call (module load, missing export, a
   * result the structured clone cannot copy). */
  | { readonly k: "harness"; readonly message: string }

/* ---------------- parsing the oracle's answer ---------------- */

const onlyKey = (o: Record<string, unknown>): string | undefined => {
  const keys = Object.keys(o)
  return keys.length === 1 ? keys[0] : undefined
}

/** Parse one oracle answer line strictly: exactly one of the five §7.2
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
    case "throw": {
      let value: TslValue
      try {
        value = resolveShared(fromJson(payload))
      } catch (failure) {
        return { k: "garbled", line, problem: `malformed tsl-value/0 payload: ${failure instanceof Error ? failure.message : String(failure)}` }
      }
      return key === "ok" ? { k: "ok", value } : { k: "throw", value }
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

/** Substitute every `{ref}` of a `{shared}` envelope (EL-COMP-009 §5) in
 * every container kind; the comparator compares the resolved root. A `{ref}`
 * outside an envelope, or a forward one, throws. */
export function resolveShared(v: TslValue): TslValue {
  const walk = (x: TslValue, slots: readonly TslValue[] | null): TslValue => {
    switch (x.k) {
      case "ref": {
        const hit = slots?.[x.slot]
        if (hit === undefined) throw new Error(`tsl-value: {ref ${x.slot}} is unresolved (outside an envelope or forward)`)
        return hit
      }
      case "shared": {
        const resolved: TslValue[] = []
        for (const slot of x.slots) resolved.push(walk(slot, resolved))
        return walk(x.root, resolved)
      }
      case "arr": return { k: "arr", items: x.items.map((i) => walk(i, slots)) }
      case "set": return { k: "set", values: x.values.map((i) => walk(i, slots)) }
      case "rec": return { k: "rec", fields: x.fields.map(([n, f]) => [n, walk(f, slots)] as const) }
      case "map": return { k: "map", entries: x.entries.map(([a, b]) => [walk(a, slots), walk(b, slots)] as const) }
      case "variant": return { k: "variant", tag: x.tag, value: walk(x.value, slots) }
      default: return x
    }
  }
  return walk(v, null)
}

/* ---------------- the value comparison ---------------- */

/** Where two values first differ, or `null` when they are equal under the
 * EL-COMP-009 equivalences. `path` is a JSON-pointer-like location. */
export type ValueMismatch = string | null

const UNITS_CACHE = new Map<string, readonly number[]>()
function unitsOf(v: TslValue): readonly number[] | undefined {
  if (v.k === "utf16") return v.units
  if (v.k !== "str") return undefined
  const cached = UNITS_CACHE.get(v.value)
  if (cached !== undefined) return cached
  const units = Array.from({ length: v.value.length }, (_, i) => v.value.charCodeAt(i))
  if (UNITS_CACHE.size < 4096) UNITS_CACHE.set(v.value, units)
  return units
}

const isNumber = (v: TslValue): boolean =>
  v.k === "int" || v.k === "negZero" || v.k === "frac" || v.k === "nan" || v.k === "posInf" || v.k === "negInf"

const show = (v: TslValue): string => {
  const text = JSON.stringify(v)
  return text.length > 120 ? `${text.slice(0, 117)}...` : text
}

/** `int` digits as an exact integer (`-0` and `0` are both zero). */
const intOf = (digits: string): bigint => BigInt(digits)

/** Number equality under §2/§7.4: `-0` = `int 0`; a Lean `{frac: ""}` (the
 * model erased the magnitude) equals any TS fraction; a Lean fraction with
 * digits equals only the same double; NaN = NaN (for reporting: the same
 * outcome, not IEEE equality); ±Inf only themselves. */
function sameNumber(node: TslValue, lean: TslValue): boolean {
  const zeroish = (v: TslValue): boolean => v.k === "negZero" || (v.k === "int" && intOf(v.digits) === 0n)
  if (zeroish(node) || zeroish(lean)) return zeroish(node) && zeroish(lean)
  if (node.k === "int" && lean.k === "int") return intOf(node.digits) === intOf(lean.digits)
  if (node.k === "frac" && lean.k === "frac") {
    if (lean.decimal === "") return true
    const a = Number(node.decimal)
    const b = Number(lean.decimal)
    return !Number.isNaN(a) && Object.is(a, b)
  }
  return node.k === lean.k && (node.k === "nan" || node.k === "posInf" || node.k === "negInf")
}

interface Guide {
  readonly ctx: ValueTypeContext
  /** Set to the mismatch text when the first difference found is an
   * ambiguity of the encoding, not a known difference (T-P4-12). */
  ambiguous: string | null
}

/* The tsl-value/0 spellings of the IEEE sentinels ("NaN", "+Inf", "-Inf")
 * are also plain JSON strings (T-P4-12): the JSON alone cannot tell the
 * string "NaN" from the number NaN. The comparator never decides agreement
 * on that spelling: at a string-typed position the Lean side's sentinel is
 * read as the string (the oracle's codecs are type-directed, EL-COMP-009
 * §7.3, so a Lean string is printed as a JSON string there); at a
 * number-typed position it is the number; at a position with no type
 * guidance (an opaque thrown value, a library value) a Lean sentinel that
 * matches the Node value under EITHER reading is ambiguous — never agreement
 * (the case is a harness failure until T-P4-12 gives the encoding distinct
 * spellings). The Node side's value kinds are authoritative: its encoder
 * reads JavaScript `typeof`, not JSON. */

const SENTINEL_TEXT: Readonly<Record<string, string>> = { nan: "NaN", posInf: "+Inf", negInf: "-Inf" }
const sentinelText = (v: TslValue): string | undefined => SENTINEL_TEXT[v.k]

/** Is the (resolved) type string-valued? */
function stringTyped(ty: TsirType | null, decl: TsirTypeDecl | undefined): boolean {
  if (ty === null) return false
  if (ty.k === "str") return true
  if (ty.k === "lit") return typeof ty.value === "string"
  return decl?.k === "enum"
}

/** Read a value decoded from JSON the way the type-directed oracle codecs
 * do (EL-COMP-009 §7.3): a sentinel spelling at a string-typed position is
 * that string. Positions without type guidance are left as they are. Used
 * for Lean answers and for inputs read back from JSON (replays). */
export function retype(v: TslValue, declared: TsirType | null, ctx: ValueTypeContext): TslValue {
  const { ty, decl } = resolveType(declared, { ctx, ambiguous: null })
  if (ty === null || structural(ty)) return v
  const text = sentinelText(v)
  if (text !== undefined) return stringTyped(ty, decl) ? { k: "str", value: text } : v
  switch (v.k) {
    case "arr":
      if (ty.k === "option") return retype(v, ty.some, ctx)
      if (ty.k === "array") return { k: "arr", items: v.items.map((x) => retype(x, ty.elem, ctx)) }
      if (ty.k === "tuple") return { k: "arr", items: v.items.map((x, i) => retype(x, ty.elems[i] ?? null, ctx)) }
      return v
    case "set":
      if (ty.k === "option") return retype(v, ty.some, ctx)
      return ty.k === "set" ? { k: "set", values: v.values.map((x) => retype(x, ty.elem, ctx)) } : v
    case "map":
      if (ty.k === "option") return retype(v, ty.some, ctx)
      return ty.k === "map" ? { k: "map", entries: v.entries.map(([a, b]) => [retype(a, ty.key, ctx), retype(b, ty.value, ctx)] as const) } : v
    case "rec": {
      if (ty.k === "option") return retype(v, ty.some, ctx)
      if (decl?.k !== "record") return v
      return { k: "rec", fields: v.fields.map(([n, x]) => [n, retype(x, decl.fields.find((f) => f.name === n)?.type ?? null, ctx)] as const) }
    }
    case "variant": {
      if (ty.k === "option") return retype(v, ty.some, ctx)
      const variant = decl?.k === "union" ? decl.variants.find((c) => c.tag === v.tag) : undefined
      return variant === undefined ? v : { k: "variant", tag: v.tag, value: retype(v.value, { k: "ref", decl: variant.record }, ctx) }
    }
    default:
      return ty.k === "option" ? retype(v, ty.some, ctx) : v
  }
}

/** Follow aliases (bounded: an alias cycle has no value). */
function resolveType(ty: TsirType | null, g: Guide): { readonly ty: TsirType | null; readonly decl: TsirTypeDecl | undefined } {
  let cur = ty
  for (let hops = 0; hops < 64 && cur !== null && cur.k === "ref"; hops += 1) {
    const decl = g.ctx.resolve(cur.decl)
    if (decl === undefined) return { ty: cur, decl: undefined }
    if (decl.k !== "alias") return { ty: cur, decl }
    cur = decl.target
  }
  return { ty: cur, decl: undefined }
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
export function compareValues(node: TslValue, lean: TslValue, ty: TsirType | null, ctx: ValueTypeContext): ValueMismatch {
  return compareDetailed(node, lean, ty, ctx).detail
}

/** `compareValues`, telling a known difference from an ambiguity of the
 * encoding (the sentinel spellings at an unguided position, T-P4-12). */
export function compareDetailed(node: TslValue, lean: TslValue, ty: TsirType | null, ctx: ValueTypeContext): { readonly detail: ValueMismatch; readonly ambiguous: boolean } {
  const g: Guide = { ctx, ambiguous: null }
  const detail = cmp(resolveShared(node), retype(resolveShared(lean), ty, ctx), ty, g, "$")
  return { detail, ambiguous: detail !== null && detail === g.ambiguous }
}

function cmp(node: TslValue, lean: TslValue, declared: TsirType | null, g: Guide, path: string): ValueMismatch {
  const { ty, decl } = resolveType(declared, g)
  // `T | undefined`: both `undefined`, or both a `T` (one-sided is a kind mismatch below).
  if (ty !== null && ty.k === "option") return cmp(node, lean, node.k === "undef" && lean.k === "undef" ? null : ty.some, g, path)
  const guided = !structural(ty)
  const leanSentinel = sentinelText(lean)
  if (!guided && leanSentinel !== undefined && (sentinelText(node) === leanSentinel || (node.k === "str" && node.value === leanSentinel))) {
    g.ambiguous = `${path}: ambiguous tsl-value/0 encoding: the Lean answer ${JSON.stringify(leanSentinel)} at a position with no type guidance may be the number or the string (T-P4-12); Node has ${show(node)}`
    return g.ambiguous
  }
  if (isNumber(node) || isNumber(lean)) {
    if (!isNumber(node) || !isNumber(lean)) return `${path}: ${show(node)} vs ${show(lean)} (number on one side only)`
    return sameNumber(node, lean) ? null : `${path}: number ${show(node)} vs ${show(lean)}`
  }
  const nodeUnits = unitsOf(node)
  const leanUnits = unitsOf(lean)
  if (nodeUnits !== undefined || leanUnits !== undefined) {
    if (nodeUnits === undefined || leanUnits === undefined) return `${path}: ${show(node)} vs ${show(lean)} (string on one side only)`
    if (nodeUnits.length !== leanUnits.length) return `${path}: string length ${nodeUnits.length} vs ${leanUnits.length} (${show(node)} vs ${show(lean)})`
    for (let i = 0; i < nodeUnits.length; i += 1) {
      if (nodeUnits[i] !== leanUnits[i]) return `${path}: string differs at code unit ${i} (0x${nodeUnits[i]!.toString(16)} vs 0x${leanUnits[i]!.toString(16)})`
    }
    return null
  }
  if (node.k !== lean.k) return `${path}: ${node.k} vs ${lean.k} (${show(node)} vs ${show(lean)})`
  switch (node.k) {
    case "bool":
      return node.value === (lean as typeof node).value ? null : `${path}: ${node.value} vs ${(lean as typeof node).value}`
    case "undef":
      return null
    case "arr": {
      const other = lean as typeof node
      if (node.items.length !== other.items.length) return `${path}: array length ${node.items.length} vs ${other.items.length}`
      for (let i = 0; i < node.items.length; i += 1) {
        const elemTy = guided && ty!.k === "array" ? ty!.elem : guided && ty!.k === "tuple" ? (ty!.elems[i] ?? null) : null
        const m = cmp(node.items[i]!, other.items[i]!, elemTy, g, `${path}[${i}]`)
        if (m !== null) return m
      }
      return null
    }
    case "set": {
      const other = lean as typeof node
      if (node.values.length !== other.values.length) return `${path}: set size ${node.values.length} vs ${other.values.length}`
      const elemTy = guided && ty!.k === "set" ? ty!.elem : null
      for (let i = 0; i < node.values.length; i += 1) {
        const m = cmp(node.values[i]!, other.values[i]!, elemTy, g, `${path}{#${i}}`)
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
        const mk = cmp(nk, lk, keyTy, g, `${path}<key #${i}>`)
        if (mk !== null) return mk
        const mv = cmp(nv, lv, valueTy, g, `${path}<value #${i}>`)
        if (mv !== null) return mv
      }
      return null
    }
    case "variant": {
      const other = lean as typeof node
      if (node.tag !== other.tag) return `${path}: variant tag ${JSON.stringify(node.tag)} vs ${JSON.stringify(other.tag)}`
      const variant = decl?.k === "union" ? decl.variants.find((v) => v.tag === node.tag) : undefined
      if (decl?.k === "union" && variant === undefined) return `${path}: variant tag ${JSON.stringify(node.tag)} is not declared by ${decl.name}`
      return cmp(node.value, other.value, variant === undefined ? null : { k: "ref", decl: variant.record }, g, `${path}<${node.tag}>`)
    }
    case "rec": {
      const other = lean as typeof node
      const a = recordFields(node.fields)
      const b = recordFields(other.fields)
      if (typeof a === "string") return `${path}: duplicate field ${JSON.stringify(a)} on the Node side`
      if (typeof b === "string") return `${path}: duplicate field ${JSON.stringify(b)} on the Lean side`
      if (decl?.k === "record") {
        const declared = new Map(decl.fields.map((f) => [f.name, f] as const))
        for (const name of [...a.keys(), ...b.keys()]) {
          if (!declared.has(name)) return `${path}.${name}: field not declared by ${decl.name} (${a.has(name) ? "Node" : "Lean"} side)`
        }
        for (const field of decl.fields) {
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
            if (field.optional && present.k === "undef") continue
            return `${at}: field present on the ${nv === undefined ? "Lean" : "Node"} side only (${show(present)})`
          }
          const m = cmp(nv, lv, field.type, g, at)
          if (m !== null) return m
        }
        return null
      }
      // Structural: the same field names, `undefined` ≠ absent.
      for (const name of a.keys()) if (!b.has(name)) return `${path}.${name}: field present on the Node side only`
      for (const name of b.keys()) if (!a.has(name)) return `${path}.${name}: field present on the Lean side only`
      for (const [name, nv] of a) {
        const m = cmp(nv, b.get(name)!, null, g, `${path}.${name}`)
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
  /** The input holds a string spelled like a number sentinel ("NaN",
   * "+Inf", "-Inf"), which the oracle's JSON decoder reads as the number
   * and rejects at a string parameter (T-P4-12): the input cannot enter
   * the model faithfully, like `fail: input:<reason>` (EL-COMP-009 §7.2). */
  | "input:sentinel-string"
  | "none:external"
  | "none:divergence"
  | "div?"
  | "crash"
  | "node-stack"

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
  | "shape"

export type Verdict =
  | { readonly bucket: "agree"; readonly outcome: "ok" | "throw" }
  | { readonly bucket: "outside"; readonly reason: OutsideReason }
  | { readonly bucket: "divergence"; readonly kind: DivergenceKind; readonly detail: string }
  | { readonly bucket: "harness"; readonly detail: string }

/** What the comparison needs to know about the function under test. */
export interface CompareSignature {
  readonly result: TsirType
  /** The declared thrown record/union, `"opaque"` (a structural `TslValue`),
   * or `null` (the function cannot throw: run at `ε := Empty`). */
  readonly throws: TsirType | "opaque" | null
}

const errorText = (e: JsErrorInfo): string =>
  `${e.ctor}${e.name !== e.ctor ? ` (name ${JSON.stringify(e.name)})` : ""}: ${JSON.stringify(e.message)}`

/** Put one case in exactly one bucket (EL-COMP-009 §8). */
export function classify(node: NodeCapture, lean: LeanAnswer, sig: CompareSignature, ctx: ValueTypeContext): Verdict {
  // 1. Nothing comparable ran: a harness defect, never a pass.
  if (lean.k === "garbled") return { bucket: "harness", detail: `oracle protocol violation (${lean.problem}): ${lean.line.slice(0, 200)}` }
  if (lean.k === "error") return { bucket: "harness", detail: `oracle request error: ${lean.message}` }
  if (node.k === "harness") return { bucket: "harness", detail: `node runner: ${node.message}` }
  // 2. The Lean side left the verified model (§7.2): outside, whatever Node did.
  if (lean.k === "fail") return { bucket: "outside", reason: `fail:${lean.reason}` }
  if (lean.k === "none") return { bucket: "outside", reason: `none:${lean.reason}` }
  if (lean.k === "timeout") return { bucket: "outside", reason: "div?" }
  if (lean.k === "crash") return { bucket: "outside", reason: "crash" }
  // 3. Lean answered a value or a thrown value.
  if (node.k === "stack") return { bucket: "outside", reason: "node-stack" }
  if (node.k === "timeout") return { bucket: "divergence", kind: lean.k === "ok" ? "timeout/ok" : "timeout/throw", detail: `Node did not finish within ${node.ms} ms; Lean answered ${lean.k} ${show(lean.value)}` }
  if (node.k === "unencodable") return { bucket: "divergence", kind: lean.k === "ok" ? "unencodable/ok" : "unencodable/throw", detail: `the Node ${node.what} leaves its declared type (${node.message}); Lean answered ${lean.k} ${show(lean.value)}` }
  if (node.k === "error") {
    return { bucket: "divergence", kind: lean.k === "ok" ? "error/ok" : "error/throw", detail: `Node threw ${errorText(node.error)} (the model has no Error value); Lean answered ${lean.k} ${show(lean.value)}` }
  }
  if (node.k === "ok" && lean.k === "throw") return { bucket: "divergence", kind: "ok/throw", detail: `Node returned ${show(node.value)}; Lean threw ${show(lean.value)}` }
  if (node.k === "throw" && lean.k === "ok") return { bucket: "divergence", kind: "throw/ok", detail: `Node threw ${show(node.value)}; Lean returned ${show(lean.value)}` }
  const ty = node.k === "ok" ? sig.result : sig.throws === "opaque" || sig.throws === null ? null : sig.throws
  const compared = compareDetailed(node.value, lean.value, ty, ctx)
  if (compared.ambiguous) return { bucket: "harness", detail: compared.detail! }
  if (compared.detail !== null) return { bucket: "divergence", kind: node.k === "ok" ? "ok/ok" : "throw/throw", detail: compared.detail }
  // 4. Equal values, but Node did something the model has no counterpart for
  //    (an undeclared field, a class instance, an unmodelled argument mutation).
  if (node.violations.length > 0) return { bucket: "divergence", kind: "shape", detail: node.violations.join("; ") }
  return { bucket: "agree", outcome: node.k }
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

/** Undeclared own fields of record-typed parts of a (structured-cloned) Node
 * value: the model's records are exact (EL-COMP-015 §4), so a JavaScript
 * object with an extra own property is observably different even when every
 * declared field agrees. The type-guided encoder drops such fields, so this
 * walk runs on the raw value. */
export function undeclaredFields(x: unknown, ty: TsirType | null, ctx: ValueTypeContext, path = "$"): string[] {
  const out: string[] = []
  const walk = (v: unknown, t: TsirType | null, at: string, depth: number): void => {
    if (depth > 64 || v === null || typeof v !== "object") return
    const { ty: r, decl } = resolveType(t, { ctx, ambiguous: null })
    if (r === null || structural(r)) return
    if (r.k === "option") return walk(v, r.some, at, depth + 1)
    if (Array.isArray(v)) {
      if (r.k === "array") v.forEach((e, i) => walk(e, r.elem, `${at}[${i}]`, depth + 1))
      else if (r.k === "tuple") v.forEach((e, i) => walk(e, r.elems[i] ?? null, `${at}[${i}]`, depth + 1))
      return
    }
    if (v instanceof Map) {
      if (r.k === "map") [...v].forEach(([k, e], i) => { walk(k, r.key, `${at}<key #${i}>`, depth + 1); walk(e, r.value, `${at}<value #${i}>`, depth + 1) })
      return
    }
    if (v instanceof Set) {
      if (r.k === "set") [...v].forEach((e, i) => walk(e, r.elem, `${at}{#${i}}`, depth + 1))
      return
    }
    const o = v as Record<string, unknown>
    let fields: readonly { readonly name: string; readonly type: TsirType }[] | undefined
    let allowed: Set<string> | undefined
    if (decl?.k === "record") {
      fields = decl.fields
      allowed = new Set(decl.fields.map((f) => f.name))
    } else if (decl?.k === "union") {
      const tag = o[decl.tagField]
      const variant = typeof tag === "string" ? decl.variants.find((c) => c.tag === tag) : undefined
      const rec = variant === undefined ? undefined : ctx.resolve(variant.record)
      if (rec?.k !== "record") return
      fields = rec.fields
      allowed = new Set([decl.tagField, ...rec.fields.map((f) => f.name)])
    }
    if (fields === undefined || allowed === undefined) return
    for (const key of Object.keys(o)) if (!allowed.has(key)) out.push(`${at}.${key}: undeclared field on the Node value`)
    for (const f of fields) if (f.name in o) walk(o[f.name], f.type, `${at}.${f.name}`, depth + 1)
  }
  walk(x, ty, path, 0)
  return out
}
