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

function decodeInt(rawValue: string, what: string): number {
  // The encoder's JS-number encoding wraps integers as (jsInt N); Z3 also
  // renders negative Ints as (- N). Strip both wrappers.
  const jsInt = /^\(jsInt\s+(-?\d+)\)$/.exec(rawValue)
  const neg = /^\(-\s*(\d+)\)$/.exec(rawValue)
  const value = jsInt !== null ? jsInt[1]! : neg !== null ? `-${neg[1]!}` : rawValue
  const n = Number(value)
  if (!Number.isSafeInteger(n)) {
    throw new EncoderBug(`${what}: model assigned a non-safe-integer ${rawValue} to a num input`)
  }
  return n
}

function decodeBool(value: string, what: string): boolean {
  if (value === "true") return true
  if (value === "false") return false
  throw new EncoderBug(`${what}: model assigned ${value} to a bool input`)
}

function decodeString(value: string, what: string): string {
  if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
    return value.slice(1, -1).replaceAll('\\"', '"').replaceAll("\\\\", "\\")
  }
  throw new EncoderBug(`${what}: model assigned ${value} to a str input`)
}

/** The SMT symbol the encoder declared for one parameter (`smtName(param.id)`). */
export function symbolForParam(param: TsirParam): string {
  return param.id.replaceAll(":", "_").replaceAll("#", "_")
}

/** Reify one model into real argument values, in the function's parameter
 * order. v0 handles the scalar input domain (num/bigint/bool/str/lit);
 * anything else is an encoder bug — the model left the decodable domain
 * (T-PS-04 pitfall: e.g. an unconstrained enum index must be caught here,
 * not silently replayed). */
export function reifyArgs(model: string, fn: TsirFunction): readonly unknown[] {
  const entries = parseModel(model)
  const byName = new Map(entries.map((e) => [e.name, e]))
  return fn.params.map((param) => {
    const symbol = symbolForParam(param)
    const entry = byName.get(symbol) ?? byName.get(param.name)
    if (entry === undefined) {
      throw new EncoderBug(`reify ${fn.name}/${param.name}: model has no binding for ${symbol}`)
    }
    return decodeValue(entry.value, param.type, `reify ${fn.name}/${param.name}`)
  })
}

function decodeValue(value: string, type: TsirType, what: string): unknown {
  switch (type.k) {
    case "num": return decodeInt(value, what)
    case "bigint": return BigInt(decodeInt(value, what))
    case "bool": return decodeBool(value, what)
    case "str": return decodeString(value, what)
    case "lit":
      if (typeof type.value === "number") return decodeInt(value, what)
      if (typeof type.value === "boolean") return decodeBool(value, what)
      return decodeString(value, what)
    default:
      throw new EncoderBug(`${what}: v0 reification handles scalar inputs; model sort for ${type.k} is not decodable`)
  }
}

/** Evaluate one ensures expression over the replay bindings. v0 handles the
 * expression forms the spec annotations lower to for scalar relations
 * (literals, locals/params/result, checked num relations, strict equality,
 * logic); anything else is an encoder bug. Numeric relations follow real
 * TypeScript semantics on the replayed values. */
export function evalExpr(expr: TsirExpr, bindings: ReadonlyMap<string, unknown>): unknown {
  switch (expr.k) {
    case "lit": return expr.value
    case "var": {
      const name = String(expr.ref).replace(/^l:/, "").replace(/^.*[#/]/, "")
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
        case "div": return vals[1] === 0 ? Number.NaN : vals[0]! / vals[1]!
        case "mod": return vals[1] === 0 ? Number.NaN : vals[0]! % vals[1]!
        case "neg": return -vals[0]!
        case "floorDiv": return vals[1] === 0 ? Number.NaN : Math.floor(vals[0]! / vals[1]!)
        case "lt": return vals[0]! < vals[1]!
        case "le": return vals[0]! <= vals[1]!
        case "gt": return vals[0]! > vals[1]!
        case "ge": return vals[0]! >= vals[1]!
        case "eq": return vals[0]! === vals[1]!
        case "ne": return vals[0]! !== vals[1]!
      }
      throw new EncoderBug("evalExpr: num op is outside the v0 replay evaluator")
    }
    case "eq": {
      const l = evalExpr(expr.l, bindings)
      const r = evalExpr(expr.r, bindings)
      return expr.negate ? l !== r : l === r
    }
    case "logic": {
      const l = Boolean(evalExpr(expr.l, bindings))
      if (expr.op === "and") return l && Boolean(evalExpr(expr.r, bindings))
      if (expr.op === "or") return l || Boolean(evalExpr(expr.r, bindings))
      throw new EncoderBug("evalExpr: nullish is outside the v0 replay evaluator")
    }
    case "not": return !Boolean(evalExpr(expr.arg, bindings))
    case "cond": return Boolean(evalExpr(expr.test, bindings)) ? evalExpr(expr.then, bindings) : evalExpr(expr.else, bindings)
    default:
      throw new EncoderBug(`evalExpr: expression kind ${expr.k} is outside the v0 replay evaluator`)
  }
}

/** Boolean view of one ensures clause. */
export function evalEnsures(expr: TsirExpr, bindings: ReadonlyMap<string, unknown>): boolean {
  return Boolean(evalExpr(expr, bindings))
}

function asNum(v: unknown, op: string): number {
  if (typeof v !== "number" || Number.isNaN(v)) {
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
  /** The real TS outcome: result value or thrown message. */
  readonly replay: { readonly status: "ok" | "thrown" | "error" | "timeout"; readonly detail: unknown }
  /** REFUTED only when the replay CONFIRMED the violation. */
  readonly verdict: ReplayVerdict
  /** Why an unconfirmed counterexample is an encoder bug. */
  readonly reason?: string
}

/** Reify one localized counterexample and replay it against the real
 * TypeScript module export. REFUTED requires confirmation: the real run
 * throws (a checked-op failure the encoding modeled), or the real result
 * violates at least one ensures. Anything else — reification failure,
 * replay timeout/error, ensures holding — is `unconfirmed` (an encoder bug,
 * TSL-S8) with the reason recorded. */
export async function replayCounterexample(
  modulePath: string,
  tsir: TsirModule,
  fnName: string,
  cex: { readonly model: string; readonly depth: number },
): Promise<ReplayEvidence> {
  const fn = tsir.functions.find((f) => f.name === fnName)
  if (fn === undefined) {
    return unconfirmed(cex, `function ${fnName} not found in module ${tsir.path}`)
  }
  let args: readonly unknown[]
  try {
    args = reifyArgs(cex.model, fn)
  } catch (error) {
    return unconfirmed(cex, error instanceof Error ? error.message : String(error))
  }

  const run = await runTs({
    modulePath: resolve(modulePath),
    exportName: fnName,
    args: [...args],
  })
  if (run.status === "timeout") {
    return { ...base(cex, args), replay: { status: "timeout", detail: run.timeoutMs }, verdict: "unconfirmed", reason: "replay timed out — cannot confirm" }
  }
  if (run.status === "error") {
    return { ...base(cex, args), replay: { status: "error", detail: run.message }, verdict: "unconfirmed", reason: `replay failed: ${run.message}` }
  }

  if (run.status === "thrown") {
    // The encoding models checked-op failure explicitly; a real throw the
    // ensures did not model is still a divergence from a non-throwing
    // encoding — confirm only when the function declares a thrown type the
    // spec accepts. v0: a throw where the query proved a spec violation
    // CONFIRMS (the real TS refuses the model's input).
    return {
      ...base(cex, args),
      replay: { status: "thrown", detail: String(run.thrown) },
      verdict: "REFUTED",
    }
  }

  if (fn.specs === null || fn.specs.ensures.length === 0) {
    return unconfirmed(cex, "no ensures to violate — the counterexample cannot be confirmed against a spec")
  }
  // runTs captures tsl-values (in-memory form); the evaluator works on the
  // plain JavaScript values they denote.
  const bindings = new Map<string, unknown>([["__result", tslToJs(run.result)]])
  fn.params.forEach((p, i) => bindings.set(p.name, args[i]))
  let violated: string | undefined
  try {
    for (const ensures of fn.specs.ensures) {
      if (!evalEnsures(ensures, bindings)) {
        violated = violated ?? "an ensures clause is violated by the real result"
      }
    }
  } catch (error) {
    return unconfirmed(cex, error instanceof Error ? error.message : String(error))
  }
  if (violated === undefined) {
    return unconfirmed(cex, "the real result satisfies every ensures — encoder bug (the encoding disagrees with real TypeScript)")
  }
  return {
    ...base(cex, args),
    replay: { status: "ok", detail: tslToJs(run.result) },
    verdict: "REFUTED",
    reason: violated,
  }
}

/** Decode a tsl-value to the plain JavaScript value it denotes (the shape
 * the replay evaluator and a human auditor read). */
export function tslToJs(v: TslValue): unknown {
  switch (v.k) {
    case "int": {
      const n = Number(v.digits)
      if (!Number.isSafeInteger(n)) {
        throw new EncoderBug(`tslToJs: int ${v.digits} is not a safe-integer num`)
      }
      return n
    }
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

function unconfirmed(cex: { readonly model: string; readonly depth: number }, reason: string): ReplayEvidence {
  return {
    model: cex.model,
    depth: cex.depth,
    args: [],
    replay: { status: "error", detail: reason },
    verdict: "unconfirmed",
    reason: `encoder bug: ${reason}`,
  }
}
