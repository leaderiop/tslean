// Counterexample reification and replay on real TypeScript (T-PS-04,
// TSL-S8, ADR-EL-015, EV-13a). The SMT encoder is unverified: a Z3 model
// becomes evidence only after it is reified into real argument values,
// replayed through the DRT TS runner, and the violation CONFIRMED on the
// real TypeScript. Unconfirmed counterexamples are logged as encoder bugs —
// never reported as REFUTED.
//
// Evidence contract: `ReplayEvidence` records BOTH the SMT model and the
// replay results, so an auditor can re-derive the verdict.

import type { TsirExpr, TsirFunction, TsirModule, TsirParam, TsirType } from "@ts-lean/tsir"
import type { TslValue } from "@ts-lean/tsir"
import { runTs } from "@ts-lean/drt"
import { resolve } from "node:path"

/** A Z3 model could not be turned into real TypeScript inputs. This is an
 * encoder/reifier bug by construction (TSL-S8): the model left the encoded
 * domain, and the answer is evidence of nothing. */
export class EncoderBug extends Error {
  readonly constructorKind = "encoder-bug"

  constructor(message: string) {
    super(message)
    this.name = "EncoderBug"
  }
}

export interface ModelEntry {
  readonly name: string
  readonly sort: string
  readonly value: string
}

/** Parse the z3-solver model text (`(define-fun <name> () <Sort>\n
 *   <value>)` per binding) into entries. Structural, no evaluation; sorts
 * and values may be balanced S-expressions ((Seq Int), seq.++ chains). */
export function parseModel(model: string): readonly ModelEntry[] {
  const entries: ModelEntry[] = []
  const pattern = /\(define-fun\s+([^\s()]+)\s+\(\)\s*/g
  while (true) {
    const m = pattern.exec(model)
    if (m === null) break
    const sort = readSexpr(model, m.index + m[0].length)
    const value = readSexpr(model, sort.end)
    entries.push({ name: m[1]!, sort: sort.text, value: value.text })
    pattern.lastIndex = value.end
  }
  return entries
}

/** Read one balanced S-expression (or atom) starting at `start`. */
function readSexpr(text: string, start: number): { readonly text: string; readonly end: number } {
  let i = start
  while (i < text.length && /\s/.test(text[i]!)) i++
  if (text[i] === "(") {
    let depth = 0
    const begin = i
    while (i < text.length) {
      if (text[i] === "(") depth++
      else if (text[i] === ")") {
        depth--
        if (depth === 0) return { text: text.slice(begin, i + 1), end: i + 1 }
      } else if (text[i] === '"') {
        i++
        while (i < text.length && text[i] !== '"') i += text[i] === "\\" ? 2 : 1
      }
      i++
    }
    throw new EncoderBug(`unbalanced S-expression in model at offset ${begin}`)
  }
  const begin = i
  while (i < text.length && !/[\s)]/.test(text[i]!)) i++
  return { text: text.slice(begin, i), end: i }
}

/** The representative values replay gives a model fraction. The JsNum
 * model erases a fraction's magnitude (spec 006 §1): `(jsFrac id)` only says
 * "some finite non-integer", and equal ids denote equal values. Replay never
 * invents a magnitude the model claims: it maps each distinct id to a
 * distinct representative of one set, tries the sets in order, and a
 * verdict is REFUTED only when real execution confirms it with one of them
 * (spec 010 §7). */
export const FRACTION_SETS: readonly (readonly number[])[] = [
  [0.5, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5, 7.5],
  [-0.5, -1.5, -2.5, -3.5, -4.5, -5.5, -6.5, -7.5],
]

interface DecodeState {
  /** Fraction id → representative, in first-seen order. */
  readonly fractions: Map<string, number>
  readonly set: readonly number[]
}

function stripInt(raw: string): string | undefined {
  const t = raw.trim()
  if (/^\d+$/.test(t)) return t
  const neg = /^\(-\s*(\d+)\)$/.exec(t)
  return neg === null ? undefined : `-${neg[1]!}`
}

/** A JsNum model value as the JavaScript number it denotes. Integers must
 * be exact binary64 values (the model's Int payload is unbounded; an
 * integer no double represents is outside JavaScript). */
function decodeNum(rawValue: string, what: string, state: DecodeState): number {
  const t = rawValue.trim()
  if (t === "jsNaN") return Number.NaN
  if (t === "jsPosInf") return Number.POSITIVE_INFINITY
  if (t === "jsNegInf") return Number.NEGATIVE_INFINITY
  const jsInt = /^\(jsInt\s+(.+)\)$/.exec(t)
  const digits = stripInt(jsInt === null ? t : jsInt[1]!)
  if (digits !== undefined) {
    const big = BigInt(digits)
    const n = Number(big)
    if (BigInt(n) !== big) {
      throw new EncoderBug(`${what}: model assigned ${rawValue}, an integer no binary64 value represents, to a num input`)
    }
    return n === 0 ? 0 : n
  }
  const frac = /^\(jsFrac\s+(.+)\)$/.exec(t)
  if (frac !== null) {
    const id = frac[1]!.trim()
    let value = state.fractions.get(id)
    if (value === undefined) {
      value = state.set[state.fractions.size]
      if (value === undefined) throw new EncoderBug(`${what}: more distinct fractions than representatives`)
      state.fractions.set(id, value)
    }
    return value
  }
  throw new EncoderBug(`${what}: model assigned ${rawValue}, which is not a JsNum value, to a num input`)
}

function decodeBool(value: string, what: string): boolean {
  if (value === "true") return true
  if (value === "false") return false
  throw new EncoderBug(`${what}: model assigned ${value} to a bool input`)
}

/** The elements of a model sequence: `(as seq.empty …)`, `(seq.unit x)` or
 * a `seq.++` of those. */
function sequenceItems(value: string, what: string): readonly string[] {
  const t = value.trim()
  if (t.startsWith("(as seq.empty")) return []
  if (t.startsWith("(seq.unit ")) return [t.slice("(seq.unit ".length, -1).trim()]
  if (!t.startsWith("(seq.++ ")) throw new EncoderBug(`${what}: model value ${value} is not a sequence`)
  const items: string[] = []
  let i = "(seq.++ ".length
  while (i < t.length - 1) {
    const part = readSexpr(t, i)
    if (part.text === "") break
    items.push(...sequenceItems(part.text, what))
    i = part.end
  }
  return items
}

function decodeCodeUnit(value: string, what: string): number {
  const hex = /^#x([0-9a-fA-F]{4})$/.exec(value)
  if (hex !== null) return Number.parseInt(hex[1]!, 16)
  const bv = /^\(_ bv(\d+) 16\)$/.exec(value)
  if (bv !== null) return Number(bv[1])
  throw new EncoderBug(`${what}: model assigned ${value} as a UTF-16 code unit`)
}

function decodeString(value: string, what: string): string {
  // Z3's native String sort (legacy models) renders a quoted literal.
  if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
    return value.slice(1, -1).replaceAll('\\"', '"').replaceAll("\\\\", "\\")
  }
  // The encoder's strings are Seq (_ BitVec 16): one UTF-16 unit each.
  return String.fromCharCode(...sequenceItems(value, what).map((unit) => decodeCodeUnit(unit, what)))
}

/** The SMT symbol the encoder declared for one parameter (`smtName(param.id)`). */
export function symbolForParam(param: TsirParam): string {
  return param.id.replaceAll(":", "_").replaceAll("#", "_")
}

/** The decoded inputs of one model. */
export interface ReifiedInputs {
  readonly args: readonly unknown[]
  /** Parameters the model does not bind: the query never constrains them,
   * so any value works; they get their type's deterministic default. */
  readonly defaulted: readonly string[]
  /** Fraction representatives chosen, as `param=value` (see FRACTION_SETS). */
  readonly fractions: readonly string[]
}

/** The deterministic default of an unconstrained parameter's type. */
function defaultOf(type: TsirType, what: string): unknown {
  switch (type.k) {
    case "num": return 0
    case "bigint": return 0n
    case "bool": return false
    case "str": return ""
    case "lit": return type.value
    case "array": return []
    default:
      throw new EncoderBug(`${what}: no default for an unbound ${type.k} input`)
  }
}

/** Reify one model into real argument values, in the function's parameter
 * order (T-PS-11). A parameter ABSENT from the model is unconstrained and
 * gets its type's default (recorded in `defaulted`); a parameter PRESENT
 * with a value its type cannot hold is an encoder bug — never defaulted. */
export function reifyInputs(model: string, fn: TsirFunction, fractionSet: readonly number[] = FRACTION_SETS[0]!): ReifiedInputs {
  const entries = parseModel(model)
  const byName = new Map(entries.map((e) => [e.name, e]))
  const state: DecodeState = { fractions: new Map(), set: fractionSet }
  const defaulted: string[] = []
  const fractions: string[] = []
  const args = fn.params.map((param) => {
    const what = `reify ${fn.name}/${param.name}`
    const entry = byName.get(symbolForParam(param)) ?? byName.get(param.name)
    if (entry === undefined) {
      defaulted.push(param.name)
      return defaultOf(param.type, what)
    }
    const before = state.fractions.size
    const value = decodeValue(entry.value, param.type, what, state)
    if (state.fractions.size > before || (typeof value === "number" && !Number.isInteger(value) && Number.isFinite(value))) {
      fractions.push(`${param.name}=${JSON.stringify(value)}`)
    }
    return value
  })
  return { args, defaulted, fractions }
}

/** The decoded argument values (see `reifyInputs`). */
export function reifyArgs(model: string, fn: TsirFunction): readonly unknown[] {
  return reifyInputs(model, fn).args
}

function decodeValue(value: string, type: TsirType, what: string, state: DecodeState): unknown {
  switch (type.k) {
    case "num": return decodeNum(value, what, state)
    case "bigint": {
      const digits = stripInt(/^\(jsInt\s+(.+)\)$/.exec(value.trim())?.[1] ?? value)
      if (digits === undefined) throw new EncoderBug(`${what}: model assigned ${value} to a bigint input`)
      return BigInt(digits)
    }
    case "bool": return decodeBool(value, what)
    case "str": return decodeString(value, what)
    case "lit": {
      const decoded = typeof type.value === "number"
        ? decodeNum(value, what, state)
        : typeof type.value === "boolean" ? decodeBool(value, what) : decodeString(value, what)
      if (!Object.is(decoded, type.value)) {
        throw new EncoderBug(`${what}: model assigned ${value}, which the literal type ${JSON.stringify(type.value)} cannot hold`)
      }
      return decoded
    }
    case "array":
      return sequenceItems(value, what).map((item) => decodeValue(item, type.elem, what, state))
    default:
      throw new EncoderBug(`${what}: model sort for ${type.k} is not decodable`)
  }
}

/** Evaluate one spec expression over the replay bindings with real
 * JavaScript semantics (NaN, infinities, fractions and value-returning
 * `&&`/`||` included). Forms outside the spec subset are an encoder bug. */
export function evalExpr(expr: TsirExpr, bindings: ReadonlyMap<string, unknown>): unknown {
  switch (expr.k) {
    case "lit": return expr.value
    case "var": {
      // Bindings are keyed by parameter id and by name.
      const raw = String(expr.ref)
      if (bindings.has(raw)) return bindings.get(raw)
      const name = raw.replace(/^l:/, "").replace(/^.*[#/]/, "")
      if (!bindings.has(name)) {
        throw new EncoderBug(`evalExpr: unknown binding ${name}`)
      }
      return bindings.get(name)
    }
    case "num": {
      const vals = expr.args.map((a) => asNum(evalExpr(a, bindings), expr.op))
      switch (expr.op) {
        case "add": return vals[0]! + vals[1]!
        case "sub": return vals[0]! - vals[1]!
        case "mul": return vals[0]! * vals[1]!
        case "div": return vals[0]! / vals[1]!
        case "mod": return vals[0]! % vals[1]!
        case "neg": return -vals[0]!
        case "floorDiv": return Math.floor(vals[0]! / vals[1]!)
        case "lt": return vals[0]! < vals[1]!
        case "le": return vals[0]! <= vals[1]!
        case "gt": return vals[0]! > vals[1]!
        case "ge": return vals[0]! >= vals[1]!
        case "eq": return vals[0]! === vals[1]!
        case "ne": return vals[0]! !== vals[1]!
      }
      throw new EncoderBug("evalExpr: num op is outside the replay evaluator")
    }
    case "eq": {
      const l = evalExpr(expr.l, bindings)
      const r = evalExpr(expr.r, bindings)
      return expr.negate ? l !== r : l === r
    }
    case "logic": {
      const l = evalExpr(expr.l, bindings)
      if (expr.op === "and") return l ? evalExpr(expr.r, bindings) : l
      if (expr.op === "or") return l ? l : evalExpr(expr.r, bindings)
      return l ?? evalExpr(expr.r, bindings)
    }
    case "not": return !evalExpr(expr.arg, bindings)
    case "cond": return evalExpr(expr.test, bindings) ? evalExpr(expr.then, bindings) : evalExpr(expr.else, bindings)
    case "assumeCast": return evalExpr(expr.arg, bindings)
    case "index": {
      const arr = evalExpr(expr.arr, bindings)
      const index = evalExpr(expr.index, bindings)
      if (!Array.isArray(arr) && typeof arr !== "string") throw new EncoderBug("evalExpr: index read on a non-array")
      return (arr as ArrayLike<unknown>)[index as number]
    }
    case "field": {
      const obj = evalExpr(expr.obj, bindings)
      if (obj === null || obj === undefined) {
        if (expr.optionalChain) return undefined
        throw new EncoderBug(`evalExpr: field read .${expr.name} on ${String(obj)}`)
      }
      return (obj as Record<string, unknown>)[expr.name]
    }
    case "strConcat": return expr.parts.map((part) => String(evalExpr(part, bindings))).join("")
    default:
      throw new EncoderBug(`evalExpr: expression kind ${expr.k} is outside the replay evaluator`)
  }
}

/** Boolean view of one spec clause. */
export function evalEnsures(expr: TsirExpr, bindings: ReadonlyMap<string, unknown>): boolean {
  return Boolean(evalExpr(expr, bindings))
}

function asNum(v: unknown, op: string): number {
  if (typeof v !== "number") {
    throw new EncoderBug(`evalExpr: operand of ${op} is not a replayed number`)
  }
  return v
}

export type ReplayVerdict = "REFUTED" | "unconfirmed"

export interface ReplayEvidence {
  /** The original SMT model text (recorded beside the replay results). */
  readonly model: string
  readonly depth: number
  /** The reified real-TypeScript arguments. */
  readonly args: readonly unknown[]
  /** Parameters the model left unconstrained (given their type's default). */
  readonly defaulted?: readonly string[]
  /** Fraction representatives the confirming (or last) attempt used. */
  readonly fractions?: readonly string[]
  /** The real TS outcome: result value or thrown message. */
  readonly replay: { readonly status: "ok" | "thrown" | "error" | "timeout"; readonly detail: unknown }
  /** REFUTED only when the replay CONFIRMED the violation. */
  readonly verdict: ReplayVerdict
  /** Why a counterexample is unconfirmed, or what confirmed it. */
  readonly reason?: string
}

export interface ReplayCounterexample {
  readonly model: string
  readonly depth: number
  /** The query the model answers: `spec` (an ensures is violated) or
   * `no-fail` (the result is not a safe integer). Default: `spec` when the
   * function has ensures, else `no-fail`. */
  readonly query?: "spec" | "no-fail"
  /** The solver's `exact` flag: false means the model used a havoc value
   * (spec 010 §6) and may be an over-approximation artifact. */
  readonly exact?: boolean
}

type Attempt =
  | { readonly kind: "confirmed"; readonly evidence: ReplayEvidence }
  | { readonly kind: "unconfirmed"; readonly evidence: ReplayEvidence }

/** Reify one localized counterexample and replay it against the real
 * TypeScript module export (spec 010 §7). The decoded inputs must satisfy
 * the requires under real JavaScript; REFUTED then requires confirmation:
 * the real run throws, or (spec) the real result violates an ensures, or
 * (no-fail) the real result is not a safe integer. A model with fractions
 * is replayed with each representative set (FRACTION_SETS) until one
 * confirms. Anything else is `unconfirmed` with the reason recorded
 * (TSL-S8): an encoder bug for an exact counterexample, a possible
 * over-approximation artifact for a havoc one. */
export async function replayCounterexample(
  modulePath: string,
  tsir: TsirModule,
  fnName: string,
  cex: ReplayCounterexample,
): Promise<ReplayEvidence> {
  const fn = tsir.functions.find((f) => f.name === fnName)
  if (fn === undefined) {
    return unconfirmed(cex, `function ${fnName} not found in module ${tsir.path}`)
  }
  const ensures = fn.specs?.ensures ?? []
  const query = cex.query ?? (ensures.length > 0 ? "spec" : undefined)
  if (query === undefined) {
    return unconfirmed(cex, "no ensures to violate — the counterexample cannot be confirmed against a spec")
  }
  let last: ReplayEvidence | undefined
  for (const set of FRACTION_SETS) {
    const attempt = await replayOnce(modulePath, fn, cex, query, set)
    if (attempt.kind === "confirmed") return attempt.evidence
    last = attempt.evidence
    // Without fractions every set decodes the same inputs: one attempt.
    if ((attempt.evidence.fractions ?? []).length === 0) break
  }
  return last!
}

async function replayOnce(
  modulePath: string,
  fn: TsirFunction,
  cex: ReplayCounterexample,
  query: "spec" | "no-fail",
  fractionSet: readonly number[],
): Promise<Attempt> {
  let inputs: ReifiedInputs
  try {
    inputs = reifyInputs(cex.model, fn, fractionSet)
  } catch (error) {
    return { kind: "unconfirmed", evidence: unconfirmed(cex, error instanceof Error ? error.message : String(error)) }
  }
  const { args } = inputs
  const recorded = { defaulted: inputs.defaulted, fractions: inputs.fractions }
  const bindings = new Map<string, unknown>()
  fn.params.forEach((p, i) => {
    bindings.set(p.id, args[i])
    bindings.set(p.name, args[i])
  })
  // A counterexample is evidence only for inputs the requires admit.
  try {
    for (const requires of fn.specs?.requires ?? []) {
      if (!evalEnsures(requires, bindings)) {
        return { kind: "unconfirmed", evidence: { ...unconfirmed(cex, "the decoded inputs violate the requires under real JavaScript"), args, ...recorded } }
      }
    }
  } catch (error) {
    return { kind: "unconfirmed", evidence: { ...unconfirmed(cex, error instanceof Error ? error.message : String(error)), args, ...recorded } }
  }

  const run = await runTs({
    modulePath: resolve(modulePath),
    exportName: fn.name,
    args: [...args],
  })
  if (run.status === "timeout") {
    return { kind: "unconfirmed", evidence: { ...base(cex, args), ...recorded, replay: { status: "timeout", detail: run.timeoutMs }, verdict: "unconfirmed", reason: "replay timed out — cannot confirm" } }
  }
  if (run.status === "error") {
    return { kind: "unconfirmed", evidence: { ...base(cex, args), ...recorded, replay: { status: "error", detail: run.message }, verdict: "unconfirmed", reason: `replay failed: ${run.message}` } }
  }
  if (run.status === "thrown") {
    // The bounded encoding has no throwing path: a real throw on inputs the
    // requires admit is a divergence the query's violation stands for.
    return { kind: "confirmed", evidence: { ...base(cex, args), ...recorded, replay: { status: "thrown", detail: String(run.thrown) }, verdict: "REFUTED" } }
  }
  const result = tslToJs(run.result)
  if (query === "no-fail") {
    if (typeof result === "number" && Number.isSafeInteger(result)) {
      return { kind: "unconfirmed", evidence: { ...unconfirmed(cex, `the real result ${String(result)} is a safe integer`), args, ...recorded, replay: { status: "ok", detail: result } } }
    }
    return { kind: "confirmed", evidence: { ...base(cex, args), ...recorded, replay: { status: "ok", detail: result }, verdict: "REFUTED", reason: `the real result ${String(result)} is not a safe integer` } }
  }
  bindings.set("__result", result)
  let violated = false
  try {
    for (const clause of fn.specs?.ensures ?? []) {
      if (!evalEnsures(clause, bindings)) violated = true
    }
  } catch (error) {
    return { kind: "unconfirmed", evidence: { ...unconfirmed(cex, error instanceof Error ? error.message : String(error)), args, ...recorded } }
  }
  if (!violated) {
    return { kind: "unconfirmed", evidence: { ...unconfirmed(cex, "the real result satisfies every ensures (the encoding disagrees with real TypeScript)"), args, ...recorded, replay: { status: "ok", detail: result } } }
  }
  return { kind: "confirmed", evidence: { ...base(cex, args), ...recorded, replay: { status: "ok", detail: result }, verdict: "REFUTED", reason: "an ensures clause is violated by the real result" } }
}

/** Decode a tsl-value to the plain JavaScript value it denotes (the shape
 * the replay evaluator and a human auditor read). */
export function tslToJs(v: TslValue): unknown {
  switch (v.k) {
    // The runner encodes a real double; an unsafe integer (2^60) is still
    // the JavaScript number the digits spell.
    case "int": return Number(v.digits)
    case "negZero": return -0
    case "frac": return Number(v.decimal)
    case "nan": return Number.NaN
    case "posInf": return Number.POSITIVE_INFINITY
    case "negInf": return Number.NEGATIVE_INFINITY
    case "bool": return v.value
    case "undef": return undefined
    case "str": return v.value
    case "utf16": return String.fromCharCode(...v.units)
    case "arr": return v.items.map(tslToJs)
    case "rec": return Object.fromEntries(v.fields.map(([k, x]) => [k, tslToJs(x)]))
    case "map": return new Map(v.entries.map(([k, x]) => [tslToJs(k), tslToJs(x)]))
    case "set": return new Set(v.values.map(tslToJs))
    case "variant": return { tag: v.tag, value: tslToJs(v.value) }
    case "ref": case "shared":
      throw new EncoderBug("tslToJs: heap references are outside the v0 replay evaluator")
  }
}

function base(cex: { readonly model: string; readonly depth: number }, args: readonly unknown[]): { readonly model: string; readonly depth: number; readonly args: readonly unknown[] } {
  return { model: cex.model, depth: cex.depth, args }
}

function unconfirmed(cex: ReplayCounterexample, reason: string): ReplayEvidence {
  return {
    model: cex.model,
    depth: cex.depth,
    args: [],
    replay: { status: "error", detail: reason },
    verdict: "unconfirmed",
    // An exact counterexample that execution does not confirm is an encoder
    // bug; a havoc one may be an over-approximation artifact.
    reason: cex.exact === false ? `not confirmed (havoc over-approximation): ${reason}` : `encoder bug: ${reason}`,
  }
}
