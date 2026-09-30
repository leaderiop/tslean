// Counterexample reification and replay on real TypeScript (T-PS-04,
// TSL-S8, ADR-EL-015, EV-13a). The SMT encoder is unverified: a Z3 model
// becomes evidence only after it is reified into real argument values,
// replayed through the DRT TS runner, and the violation CONFIRMED on the
// real TypeScript. Unconfirmed counterexamples are logged as encoder bugs —
// never reported as REFUTED.
//
// Evidence contract: `ReplayEvidence` records BOTH the SMT model and the
// replay results, so an auditor can re-derive the verdict.

import type { TsirExpr, TsirFunction, TsirModule, TsirParam, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import type { TslValue } from "@ts-lean/tsir"
import { runTs } from "@ts-lean/drt"
import { resolve } from "node:path"
import { recordDeclsOf, selectorOf, smtName } from "./encode.ts"
import { canonicalSymbol, recordCtorSymbol, sameSymbol } from "./names.ts"
import { solveBlocked } from "./solve.ts"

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
  // A name is a quoted symbol `|…|` (any character but `|` and `\`) or a
  // simple one.
  const pattern = /\(define-fun\s+(\|[^|\\]*\||[^\s()|]+)\s+\(\)\s*/g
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
  /** The module's type declarations, for record inputs (T-PS-15). */
  readonly types: TypeContext
}

type RecordTypeDecl = Extract<TsirTypeDecl, { readonly k: "record" }>

/** The record and alias declarations a model value's type may name. */
interface TypeContext {
  readonly records: ReadonlyMap<string, RecordTypeDecl>
  readonly aliases: ReadonlyMap<string, TsirType>
}

function typeContextOf(tsir: TsirModule | undefined): TypeContext {
  const records = new Map<string, RecordTypeDecl>()
  const aliases = new Map<string, TsirType>()
  for (const decl of tsir?.types ?? []) {
    if (decl.k === "record") records.set(decl.id, decl)
    else if (decl.k === "alias") aliases.set(decl.id, decl.target)
  }
  return { records, aliases }
}

/** The record declaration a `ref` type denotes, through aliases. */
function recordOf(type: TsirType, types: TypeContext, seen: ReadonlySet<string> = new Set()): RecordTypeDecl | undefined {
  if (type.k !== "ref" || seen.has(type.decl)) return undefined
  const record = types.records.get(type.decl)
  if (record !== undefined) return record
  const target = types.aliases.get(type.decl)
  return target === undefined ? undefined : recordOf(target, types, new Set([...seen, type.decl]))
}

/** The field values of a model record value `(<ctor> v1 … vn)` (the bare
 * constructor for a record without fields), in declaration order. The
 * constructor is the record's own (`recordCtorSymbol` of its declaration
 * id, T-PS-16): a value of another record of the same name is refused. */
function recordItems(value: string, record: RecordTypeDecl, what: string): readonly string[] {
  const t = value.trim()
  const ctor = recordCtorSymbol(record.id)
  const isCtor = (atom: string): boolean => sameSymbol(atom, ctor)
  if (!t.startsWith("(")) {
    if (record.fields.length === 0 && isCtor(t)) return []
    throw new EncoderBug(`${what}: model value ${value} is not a ${record.name} record`)
  }
  const head = readSexpr(t, 1)
  if (!isCtor(head.text)) throw new EncoderBug(`${what}: model value ${value} is not a ${record.name} record`)
  const items: string[] = []
  let i = head.end
  while (true) {
    const part = readSexpr(t, i)
    if (part.text === "") break
    items.push(part.text)
    i = part.end
  }
  if (items.length !== record.fields.length) {
    throw new EncoderBug(`${what}: model record ${value} has ${items.length} fields, ${record.name} declares ${record.fields.length}`)
  }
  return items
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

/** The SMT symbol the encoder declared for one parameter (`smtName(param.id)`,
 * the injective map of names.ts). A model binds a parameter only under this
 * symbol: never under its bare source name, which may be one of the
 * encoder's own symbols (`result`, a guard `g_4`), T-PS-16. */
export function symbolForParam(param: TsirParam): string {
  return smtName(param.id)
}

/** The model entries by symbol, as SMT-LIB compares symbols (`|s|` is `s`). */
function entriesBySymbol(model: string): ReadonlyMap<string, ModelEntry> {
  return new Map(parseModel(model).map((e) => [canonicalSymbol(e.name), e]))
}

function entryForParam(entries: ReadonlyMap<string, ModelEntry>, param: TsirParam): ModelEntry | undefined {
  return entries.get(canonicalSymbol(symbolForParam(param)))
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
function defaultOf(type: TsirType, what: string, types: TypeContext): unknown {
  switch (type.k) {
    case "num": return 0
    case "bigint": return 0n
    case "bool": return false
    case "str": return ""
    case "lit": return type.value
    case "array": return []
    default: {
      const record = recordOf(type, types)
      if (record !== undefined) {
        return Object.fromEntries(record.fields.map((field) => [field.name, defaultOf(field.type, `${what}.${field.name}`, types)]))
      }
      throw new EncoderBug(`${what}: no default for an unbound ${type.k} input`)
    }
  }
}

/** Reify one model into real argument values, in the function's parameter
 * order (T-PS-11). A parameter ABSENT from the model is unconstrained and
 * gets its type's default (recorded in `defaulted`); a parameter PRESENT
 * with a value its type cannot hold is an encoder bug — never defaulted. */
export function reifyInputs(model: string, fn: TsirFunction, fractionSet: readonly number[] = FRACTION_SETS[0]!, tsir?: TsirModule): ReifiedInputs {
  const byName = entriesBySymbol(model)
  const state: DecodeState = { fractions: new Map(), set: fractionSet, types: typeContextOf(tsir) }
  const defaulted: string[] = []
  const fractions: string[] = []
  const args = fn.params.map((param) => {
    const what = `reify ${fn.name}/${param.name}`
    const entry = entryForParam(byName, param)
    if (entry === undefined) {
      defaulted.push(param.name)
      return defaultOf(param.type, what, state.types)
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
export function reifyArgs(model: string, fn: TsirFunction, tsir?: TsirModule): readonly unknown[] {
  return reifyInputs(model, fn, FRACTION_SETS[0]!, tsir).args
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
    default: {
      // A record input (T-PS-15): the datatype value `(<ctor> v1 … vn)`,
      // `<ctor>` the record's `recordCtorSymbol` (names.ts),
      // becomes a plain object with the declared fields, in order.
      const record = recordOf(type, state.types)
      if (record === undefined) throw new EncoderBug(`${what}: model sort for ${type.k} is not decodable`)
      const items = recordItems(value, record, what)
      return Object.fromEntries(record.fields.map((field, i) => [field.name, decodeValue(items[i]!, field.type, `${what}.${field.name}`, state)]))
    }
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
  /** Block-and-re-solve rounds run after the first model did not confirm
   * (T-PS-15); a REFUTED with rounds carries the model that confirmed. */
  readonly refinements?: number
  /** The value the first violated ensures demands (T-PS-20): present only
   * when that clause is an equality `__result === e` (either side) and `e`
   * evaluates over the replayed inputs — with real JavaScript semantics and
   * without reading the result — see expectedOf. */
  readonly expected?: { readonly value: unknown }
}

/** Whether a spec expression is the reserved `__result` binding (the
 * front end spells it `__result`, possibly with a local-id prefix). */
function isResultRef(expr: TsirExpr): boolean {
  return expr.k === "var" && String(expr.ref).replace(/^l:/, "").replace(/^.*[#/]/, "") === "__result"
}

/** What an equality ensures `__result === e` or `e === __result` (`num`
 * `eq`, or a strict `eq` that is not negated) demands of the result: `e`
 * evaluated over `inputs`, the parameter bindings WITHOUT `__result`, so an
 * `e` whose value reads the result throws in evalExpr and has no expected
 * value (T-PS-20). Any other clause, an evaluation failure, or an `e` that
 * is NaN (no value is `===` to it): undefined. */
export function expectedOf(clause: TsirExpr, inputs: ReadonlyMap<string, unknown>): { readonly value: unknown } | undefined {
  let sides: readonly [TsirExpr, TsirExpr] | undefined
  if (clause.k === "num" && clause.op === "eq" && clause.args.length === 2) sides = [clause.args[0]!, clause.args[1]!]
  else if (clause.k === "eq" && !clause.negate) sides = [clause.l, clause.r]
  if (sides === undefined) return undefined
  const [l, r] = sides
  const other = isResultRef(l) ? r : isResultRef(r) ? l : undefined
  if (other === undefined) return undefined
  const withoutResult = new Map(inputs)
  withoutResult.delete("__result")
  let value: unknown
  try {
    value = evalExpr(other, withoutResult)
  } catch {
    return undefined
  }
  // `__result === NaN` holds for no result: NaN is not what it demands (a
  // report reading "returned NaN, expected NaN" would be false).
  return typeof value === "number" && Number.isNaN(value) ? undefined : { value }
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
  options: ReplayOptions = {},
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
  const first = await replayModel(modulePath, tsir, fn, cex, query)
  // An exact counterexample must confirm as it is: re-solving would hide an
  // encoder bug behind another model.
  if (first.verdict === "REFUTED" || cex.exact !== false) return first
  // Block and re-solve (T-PS-15): a havoc model may be an artifact of the
  // over-approximation while another model of the same query is a real bug.
  // Each round excludes the class of models that decode to inputs already
  // replayed (inputClass) and asks the query again at the counterexample's
  // depth; only a replay that confirms makes REFUTED. Unsat, unknown or an
  // exhausted budget leaves the first answer, unconfirmed.
  const budget = options.refine ?? REFINE_ROUNDS
  const timeoutMs = options.timeoutMs ?? 5000
  const blocks: string[] = []
  let model = cex.model
  let rounds = 0
  while (rounds < budget) {
    const cls = inputClass(model, fn, tsir)
    if (cls === undefined) break
    blocks.push(`(assert (not ${cls}))`)
    const next = await solveBlocked(tsir, fnName, cex.depth, query, blocks, timeoutMs)
    if (next === undefined) break
    rounds += 1
    model = next
    const evidence = await replayModel(modulePath, tsir, fn, { ...cex, model }, query)
    if (evidence.verdict === "REFUTED") return { ...evidence, refinements: rounds }
  }
  if (rounds === 0) return first
  return { ...first, refinements: rounds, reason: `${first.reason ?? "unconfirmed"} (${rounds} further model(s) re-solved with the replayed inputs blocked, none confirmed)` }
}

/** How many block-and-re-solve rounds an unconfirmed havoc counterexample
 * gets by default (each is one solver call and at most one replay per
 * fraction representative set). */
export const REFINE_ROUNDS = 3

export interface ReplayOptions {
  /** Block-and-re-solve rounds for an unconfirmed havoc counterexample
   * (default REFINE_ROUNDS; 0 disables). */
  readonly refine?: number
  /** Solver timeout of each re-solve, in milliseconds (default 5000). */
  readonly timeoutMs?: number
}

/** Replay one model with each fraction representative set until one
 * confirms. */
async function replayModel(
  modulePath: string,
  tsir: TsirModule,
  fn: TsirFunction,
  cex: ReplayCounterexample,
  query: "spec" | "no-fail",
): Promise<ReplayEvidence> {
  let last: ReplayEvidence | undefined
  for (const set of FRACTION_SETS) {
    const attempt = await replayOnce(modulePath, tsir, fn, cex, query, set)
    if (attempt.kind === "confirmed") return attempt.evidence
    last = attempt.evidence
    // Without fractions every set decodes the same inputs: one attempt.
    if ((attempt.evidence.fractions ?? []).length === 0) break
  }
  return last!
}

/** The class of models that decode to the same replay inputs as `model`,
 * as an SMT Bool term over the parameter constants (T-PS-15), or undefined
 * when the model binds no parameter (every model then decodes alike).
 *
 * Replay decodes a number exactly except a fraction, which only keeps its
 * identity pattern: equal ids get equal representatives, distinct ids
 * distinct ones. So the class fixes every non-fraction value, and for the
 * fraction positions only "is a fraction" plus which positions share an
 * identity. A parameter the model leaves unbound is unread by the query
 * (replay defaults it): it is left free, so the next model differs in what
 * the query reads. */
export function inputClass(model: string, fn: TsirFunction, tsir: TsirModule): string | undefined {
  const entries = entriesBySymbol(model)
  const types = typeContextOf(tsir)
  const decls = recordDeclsOf(tsir)
  const parts: string[] = []
  const fracGroups = new Map<string, string[]>()
  const visit = (term: string, value: string, type: TsirType, what: string): void => {
    const record = recordOf(type, types)
    if (type.k === "num" || (type.k === "lit" && typeof type.value === "number")) {
      const frac = /^\(jsFrac\s+(.+)\)$/.exec(value.trim())
      if (frac === null) {
        parts.push(`(= ${term} ${value})`)
        return
      }
      parts.push(`(is-jsFrac ${term})`)
      const id = frac[1]!.trim()
      fracGroups.set(id, [...(fracGroups.get(id) ?? []), term])
    } else if (type.k === "array") {
      const items = sequenceItems(value, what)
      parts.push(`(= (seq.len ${term}) ${items.length})`)
      items.forEach((item, i) => visit(`(seq.nth ${term} ${i})`, item, type.elem, what))
    } else if (record !== undefined) {
      const decl = decls.get(record.id)
      if (decl === undefined) throw new EncoderBug(`${what}: record ${record.name} is not encoded`)
      const items = recordItems(value, record, what)
      record.fields.forEach((field, i) => visit(`(${selectorOf(decl, field.name)} ${term})`, items[i]!, field.type, `${what}.${field.name}`))
    } else {
      parts.push(`(= ${term} ${value})`)
    }
  }
  try {
    for (const param of fn.params) {
      const entry = entryForParam(entries, param)
      if (entry !== undefined) visit(smtName(param.id), entry.value, param.type, `block ${fn.name}/${param.name}`)
    }
  } catch {
    return undefined
  }
  const groups = [...fracGroups.values()]
  for (const group of groups) {
    for (const other of group.slice(1)) parts.push(`(= (fid ${group[0]!}) (fid ${other}))`)
  }
  if (groups.length > 1) parts.push(`(distinct ${groups.map((g) => `(fid ${g[0]!})`).join(" ")})`)
  if (parts.length === 0) return undefined
  return parts.length === 1 ? parts[0]! : `(and ${parts.join(" ")})`
}

async function replayOnce(
  modulePath: string,
  tsir: TsirModule,
  fn: TsirFunction,
  cex: ReplayCounterexample,
  query: "spec" | "no-fail",
  fractionSet: readonly number[],
): Promise<Attempt> {
  let inputs: ReifiedInputs
  try {
    inputs = reifyInputs(cex.model, fn, fractionSet, tsir)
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
  let violated: TsirExpr | undefined
  try {
    for (const clause of fn.specs?.ensures ?? []) {
      if (!evalEnsures(clause, bindings) && violated === undefined) violated = clause
    }
  } catch (error) {
    return { kind: "unconfirmed", evidence: { ...unconfirmed(cex, error instanceof Error ? error.message : String(error)), args, ...recorded } }
  }
  if (violated === undefined) {
    return { kind: "unconfirmed", evidence: { ...unconfirmed(cex, "the real result satisfies every ensures (the encoding disagrees with real TypeScript)"), args, ...recorded, replay: { status: "ok", detail: result } } }
  }
  // What the first violated clause demands, when it is an equality on the
  // result (T-PS-20). Reporting only: it does not affect the verdict.
  const expected = expectedOf(violated, bindings)
  return { kind: "confirmed", evidence: { ...base(cex, args), ...recorded, replay: { status: "ok", detail: result }, verdict: "REFUTED", reason: "an ensures clause is violated by the real result", ...(expected === undefined ? {} : { expected }) } }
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
