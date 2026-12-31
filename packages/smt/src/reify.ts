// Counterexample reification and replay on real TypeScript (T-PS-04,
// TSL-S8, ADR-EL-015, EV-13a). The SMT encoder is unverified: a Z3 model
// becomes evidence only after it is reified into real argument values,
// replayed through the `ReplayTarget` port (real TypeScript in production),
// and the violation CONFIRMED on the real TypeScript. Unconfirmed counterexamples are logged as encoder bugs —
// never reported as `confirmed`. A confirmation is a raw fact; which level it earns is `claims`' judgement.
//
// Evidence contract: `ReplayEvidence` records BOTH the SMT model and the
// replay results, so an auditor can re-derive the judgement.

import type { TsirExpr, TsirFunction, TsirModule, TsirParam, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import type { DeclaredValues, DeclTable, Misfit, TypeTable, ValuePlace } from "@ts-lean/tsir"
import { RESULT_LOCAL, fitted, fromCharCodes, isDateMember, misfitOf, programTypeTable, pushAll, recordOf, tagsLeftOut } from "@ts-lean/tsir"
import { resolve } from "node:path"
import { bindInputs, withResult, withoutResult } from "./bindings.ts"
import { askedOf, recordDeclsOf, selectorOf, smtName } from "./encode.ts"
import { canonicalSymbol, recordCtorSymbol, sameSymbol } from "./names.ts"
import type { LeanReplay, MadeInput, ReplayFault, ReplayFinding, ReplayRun, ReplayTarget, TsReplay } from "./replay-target.ts"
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

/** Replay has no input for the model: its values are too many (T-P6-448), or it is written in a form that nothing here reads (T-P6-463). The
 * model is right as far as anyone knows, so this is no fault of the encoder. */
class NotReplayed extends Error {}

export interface ModelEntry {
  readonly name: string
  readonly sort: string
  readonly value: string
}

/** Parse the z3-solver model text (`(define-fun <name> () <Sort>\n
 *   <value>)` per binding) into entries. Structural, no evaluation; sorts
 * and values may be balanced S-expressions ((Seq Int), seq.++ chains). A
 * value is given without the names Z3 has for parts it uses twice
 * ({@link withoutLets}), so whoever reads one meets values only. */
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
    entries.push({ name: m[1]!, sort: sort.text, value: withoutLets(value.text) })
    pattern.lastIndex = value.end
  }
  return entries
}

/** The longest text a value may have once every `let` is resolved. Each `let` can double it, so a short model can stand for a value that fits
 * in no memory. */
const VALUE_TEXT_LIMIT = 10_000_000

/** A list that is being read, and what it is a part of. */
interface OpenList {
  readonly k: "term" | "let" | "bindings" | "binding"
  /** Its parts so far. */
  text: string
  parts: number
  /** Of `let`: what its names stood for outside of it. Of `bindings`: what they stand for inside. */
  readonly names: (readonly [name: string, value: string | undefined])[]
  /** Of `binding`: the name. */
  name: string
}

/** `value` with each name of a `let` replaced by what it stands for. Z3 prints a part it uses more than once under a name, `(let ((a!1 …)) …)`,
 * in a value of any sort and at any place of it. The bindings of one `let` do not see each other, and an inner name hides an outer one.
 * A value over {@link VALUE_TEXT_LIMIT} keeps its text, and whoever reads it says so ({@link misfit}). */
export function withoutLets(value: string): string {
  if (!/\(\s*let[\s(]/.test(value)) return value
  const names = new Map<string, string>()
  const open: OpenList[] = []
  let whole = ""
  // A finished part goes to the list it is in. `+=` shares the text, so a name that is used often costs its length nowhere.
  const add = (text: string): boolean => {
    const into = open.at(-1)
    if (into === undefined) whole = text
    else if (into.k === "let") {
      // `let` itself and its bindings leave nothing: the last part is the value.
      into.text = text
      into.parts += 1
    } else {
      into.text += into.parts === 0 ? text : ` ${text}`
      into.parts += 1
    }
    return (into?.text.length ?? 0) <= VALUE_TEXT_LIMIT
  }
  for (const [token] of value.matchAll(/[()]|"(?:[^"\\]|\\[^])*"|\|[^|]*\||[^\s()"|]+/g)) {
    const into = open.at(-1)
    if (token === "(") {
      const k = into?.k === "let" && into.parts === 0 ? "bindings" : into?.k === "bindings" ? "binding" : "term"
      open.push({ k, text: "", parts: 0, names: [], name: "" })
    } else if (token !== ")") {
      if (into?.k === "term" && token === "let") open[open.length - 1] = { ...into, k: "let" }
      else if (into?.k === "binding" && into.name === "") into.name = canonicalSymbol(token)
      else if (!add(names.get(canonicalSymbol(token)) ?? token)) return value
    } else {
      const done = open.pop()
      const outer = open.at(-1)
      if (done === undefined) return value
      if (done.k === "binding") outer!.names.push([done.name, done.text])
      else if (done.k === "bindings") {
        for (const [name, inside] of done.names) {
          outer!.names.push([name, names.get(name)])
          names.set(name, inside!)
        }
        outer!.parts = 1
      } else {
        for (const [name, outside] of done.names) outside === undefined ? names.delete(name) : names.set(name, outside)
        if (!add(done.k === "let" ? done.text : `(${done.text})`)) return value
      }
    }
  }
  return whole
}

/** The forms a value is written in, by the head of the list. Z3 has more, for values this encoder has no sort for (`(store …)`,
 * `((as const …) …)`, `(_ as-array …)`). */
const VALUE_FORMS = /^\(\s*(?:(?:jsInt|jsFrac|-|\/|seq\.unit|seq\.\+\+|Seq)(?=[\s(])|as\s+seq\.empty\s|_\s+(?:bv\d+|BitVec)\s|\|mk:)/

/** The part of a value that a message quotes; the evidence has the whole model beside it. */
const quoted = (value: string): string => (value.length <= 200 ? value : `${value.slice(0, 200)}… (${value.length} characters)`)

/** Why `value` is not what is looked for. One written in a form that is read, and yet of another sort, left the encoded domain: an encoder
 * bug. One in a form that nothing here reads says nothing about the encoder. */
function misfit(what: string, value: string, says: string): Error {
  for (const { index } of value.matchAll(/\(/g)) {
    const at = value.slice(index, index + 80)
    if (/^\(\s*let[\s(]/.test(at)) return new NotReplayed(`${what}: the solver's value has more than ${VALUE_TEXT_LIMIT} characters when it is written out, and replay makes none that large`)
    if (!VALUE_FORMS.test(at)) return new NotReplayed(`${what}: ts-lean cannot read this form of a value in the solver's model: ${quoted(readSexpr(value, index).text)}`)
  }
  return new EncoderBug(`${what}: ${says}`)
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

/** The representative values replay gives a model fraction when the
 * model's own magnitude does not confirm (spec 010 §7): each distinct
 * fraction value gets a distinct representative of one set, equal values
 * the same one. */
export const FRACTION_SETS: readonly (readonly number[])[] = [
  [0.5, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5, 7.5],
  [-0.5, -1.5, -2.5, -3.5, -4.5, -5.5, -6.5, -7.5],
]

/** How replay turns the model's fractions into JavaScript numbers: `"model"`
 * decodes each `(jsFrac k f)` to the binary64 number nearest to the model's
 * value k + f (T-PS-17), a set maps the distinct values to representatives. */
export type FractionDecoding = "model" | readonly number[]

/** The decodings replay tries, in order: the model's own magnitudes first
 * (they satisfy the model's order constraints, e.g. `0.25 < x < 0.5`), then
 * the representative sets. Replay confirms or rejects each; none of them is
 * trusted without execution. */
export const FRACTION_DECODINGS: readonly FractionDecoding[] = ["model", ...FRACTION_SETS]

interface DecodeState {
  /** Fraction value (a normalized rational `p/q`) → decoded number, in
   * first-seen order. */
  readonly fractions: Map<string, number>
  readonly set: FractionDecoding
  /** The module's type declarations, for record inputs (T-PS-15). */
  readonly types: ModuleDecls
}

/** The type declarations of a module, by id as the lens reads them, and as the table that knows the variants of its unions. */
interface ModuleDecls extends Extract<DeclTable, { readonly resolve: unknown }> {
  readonly table: TypeTable
}

type RecordTypeDecl = Extract<TsirTypeDecl, { readonly k: "record" }>

/** The declarations of the module a model value's type may name, as the lens reads them
 * (`recordOf` follows aliases; an alias cycle or an unknown id has no record). */
function declsOf(tsir: TsirModule | undefined): ModuleDecls {
  const table = programTypeTable(tsir === undefined ? [] : [tsir])
  return { table, resolve: (id) => table.decl(id) }
}

/** The object of the record `record` with the field values `valueOf` gives, in declaration order, and with the tags the declaration
 * leaves out: without its tag it is no value of the variant, and the program was never called with one (T-P6-352). */
function recordValue(record: RecordTypeDecl, types: ModuleDecls, valueOf: (field: RecordTypeDecl["fields"][number], i: number) => unknown): unknown {
  return Object.fromEntries([
    ...record.fields.map((field, i) => [field.name, valueOf(field, i)] as const),
    ...tagsLeftOut(record, types.table).map(({ field, tag }) => [field, tag] as const),
  ])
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
    throw misfit(what, value, `model value ${quoted(value)} is not a ${record.name} record`)
  }
  const head = readSexpr(t, 1)
  if (!isCtor(head.text)) throw misfit(what, value, `model value ${quoted(value)} is not a ${record.name} record`)
  const items: string[] = []
  let i = head.end
  while (true) {
    const part = readSexpr(t, i)
    if (part.text === "") break
    items.push(part.text)
    i = part.end
  }
  if (items.length !== record.fields.length) {
    throw new EncoderBug(`${what}: model record ${quoted(value)} has ${items.length} fields, ${record.name} declares ${record.fields.length}`)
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
  if (t === "jsNegZero") return -0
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
  if (/^\(jsFrac\s/.test(t)) {
    const real = fractionValue(t)
    if (real === undefined) throw misfit(what, rawValue, `model fraction ${quoted(rawValue)} has no rational value`)
    const key = `${real.p}/${real.q}`
    let value = state.fractions.get(key)
    if (value === undefined) {
      if (state.set === "model") {
        value = rationalToNumber(real.p, real.q)
        // The nearest binary64 value must itself be a fraction (a model real
        // within half an ulp of an integer has none; wf keeps the model's
        // reals non-integral, not their rounding).
        if (!Number.isFinite(value) || Number.isInteger(value)) {
          throw new EncoderBug(`${what}: model fraction ${rawValue} has no non-integral binary64 value near it`)
        }
      } else {
        value = state.set[state.fractions.size]
        if (value === undefined) throw new EncoderBug(`${what}: more distinct fractions than representatives`)
      }
      state.fractions.set(key, value)
    }
    return value
  }
  throw misfit(what, rawValue, `model assigned ${quoted(rawValue)}, which is not a JsNum value, to a num input`)
}

/** The exact value of a model fraction `(jsFrac k f)` (T-PS-17: its floor k
 * and its part f) as a normalized rational, or undefined when it is not one. */
export function fractionValue(term: string): { readonly p: bigint; readonly q: bigint } | undefined {
  const t = term.trim()
  if (!t.startsWith("(jsFrac") || !t.endsWith(")")) return undefined
  const inner = t.slice(0, -1)
  const head = readSexpr(inner, 1)
  const k = readSexpr(inner, head.end)
  const f = readSexpr(inner, k.end)
  if (head.text !== "jsFrac" || readSexpr(inner, f.end).text !== "") return undefined
  const floor = parseReal(k.text)
  const part = parseReal(f.text)
  if (floor === undefined || part === undefined || floor.q !== 1n) return undefined
  return normalize(floor.p * part.q + part.p, part.q)
}

/** A model Real as a normalized rational (q > 0, gcd 1): numerals `3`,
 * `0.25`, `3.0`, and `(- x)`, `(/ x y)` of those (Z3's rendering of a
 * linear-arithmetic model). Undefined for anything else. */
export function parseReal(text: string): { readonly p: bigint; readonly q: bigint } | undefined {
  const t = text.trim()
  const numeral = /^(\d+)(?:\.(\d+))?$/.exec(t)
  if (numeral !== null) {
    const decimals = numeral[2] ?? ""
    return normalize(BigInt(numeral[1]! + decimals), 10n ** BigInt(decimals.length))
  }
  if (!t.startsWith("(") || !t.endsWith(")")) return undefined
  const head = readSexpr(t, 1)
  const args: string[] = []
  let i = head.end
  while (true) {
    const part = readSexpr(t.slice(0, -1), i)
    if (part.text === "") break
    args.push(part.text)
    i = part.end
  }
  const values = args.map(parseReal)
  if (values.some((v) => v === undefined)) return undefined
  const [x, y] = values as { p: bigint; q: bigint }[]
  if (head.text === "-" && values.length === 1) return normalize(-x!.p, x!.q)
  if (head.text === "/" && values.length === 2 && y!.p !== 0n) return normalize(x!.p * y!.q, x!.q * y!.p)
  return undefined
}

function normalize(p: bigint, q: bigint): { readonly p: bigint; readonly q: bigint } {
  if (q < 0n) return normalize(-p, -q)
  let a = p < 0n ? -p : p
  let b = q
  while (b !== 0n) [a, b] = [b, a % b]
  return a === 0n ? { p: 0n, q: 1n } : { p: p / a, q: q / a }
}

/** The binary64 number nearest to p / q (q > 0): the quotient's first 21
 * significant decimal digits, read by JavaScript's correctly rounded number
 * parser. The truncation moves the value by less than 10^-20 relative, far
 * below half an ulp (≈ 1.1 · 10^-16), so the result is the nearest double
 * unless p / q lies that close to a rounding tie; a candidate either way,
 * since replay confirms or rejects what it runs. */
export function rationalToNumber(p: bigint, q: bigint): number {
  if (p === 0n) return 0
  const negative = p < 0n
  const a = negative ? -p : p
  const DIGITS = 21n
  let shift = DIGITS - BigInt(a.toString().length - q.toString().length)
  const scaled = (s: bigint): bigint => (s >= 0n ? (a * 10n ** s) / q : a / (q * 10n ** -s))
  let m = scaled(shift)
  while (m >= 10n ** DIGITS) m = scaled(--shift)
  while (m < 10n ** (DIGITS - 1n)) m = scaled(++shift)
  const value = Number(`${m}e${-shift}`)
  return negative ? -value : value
}

function decodeBool(value: string, what: string): boolean {
  if (value === "true") return true
  if (value === "false") return false
  throw misfit(what, value, `model assigned ${quoted(value)} to a bool input`)
}

/** The elements of a model sequence: `(as seq.empty …)`, `(seq.unit x)` or
 * a `seq.++` of those. */
function sequenceItems(value: string, what: string): readonly string[] {
  const t = value.trim()
  if (t.startsWith("(as seq.empty")) return []
  if (t.startsWith("(seq.unit ")) return [t.slice("(seq.unit ".length, -1).trim()]
  if (!t.startsWith("(seq.++ ")) throw misfit(what, value, `model value ${quoted(value)} is not a sequence`)
  const items: string[] = []
  let i = "(seq.++ ".length
  while (i < t.length - 1) {
    const part = readSexpr(t, i)
    if (part.text === "") break
    pushAll(items, sequenceItems(part.text, what))
    i = part.end
  }
  return items
}

function decodeCodeUnit(value: string, what: string): number {
  const hex = /^#x([0-9a-fA-F]{4})$/.exec(value)
  if (hex !== null) return Number.parseInt(hex[1]!, 16)
  const bv = /^\(_ bv(\d+) 16\)$/.exec(value)
  if (bv !== null) return Number(bv[1])
  throw misfit(what, value, `model assigned ${quoted(value)} as a UTF-16 code unit`)
}

function decodeString(value: string, what: string): string {
  // Z3's native String sort (legacy models) renders a quoted literal.
  if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
    return value.slice(1, -1).replaceAll('\\"', '"').replaceAll("\\\\", "\\")
  }
  // The encoder's strings are Seq (_ BitVec 16): one UTF-16 unit each.
  return fromCharCodes(sequenceItems(value, what).map((unit) => decodeCodeUnit(unit, what)))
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
  /** Fraction values chosen, as `param=value` (see FRACTION_DECODINGS). */
  readonly fractions: readonly string[]
}

/** The most values the default of one parameter is made of (T-P6-448). A record that holds the next one twice has a value for each path, and
 * sharing one object is no answer: the function may write to it. */
const DEFAULT_VALUE_LIMIT = 100_000

/** The deterministic default of an unconstrained parameter's type: the simplest value that certainly has it. Throws {@link NotReplayed} where there
 * is none or replay makes none, so the counterexample stays unconfirmed, with this reason: the model leaves out what the query does not read, whatever
 * its type is, so no such type says anything about the encoder (T-P6-639). `within`: the declarations whose value is being made. A value that
 * needs another one of the same declaration is not the simplest, and has no end where every value does. */
function defaultOf(type: TsirType, what: string, types: ModuleDecls, made = { values: 0 }, within: ReadonlySet<string> = new Set()): unknown {
  if (++made.values > DEFAULT_VALUE_LIMIT) throw new NotReplayed(`${what.split(".")[0]!}: a value of its type has more than ${DEFAULT_VALUE_LIMIT} parts, and replay makes none that large`)
  const part = (of: TsirType, name: string | number, inside = within): unknown => defaultOf(of, `${what}.${name}`, types, made, inside)
  switch (type.k) {
    case "num": return 0
    case "bigint": return 0n
    case "bool": return false
    case "str": return ""
    case "lit": return type.value
    case "undef":
    case "void": return undefined
    case "null": return null
    case "option": return type.none === "null" ? null : undefined
    case "array": return []
    case "tuple": return type.elems.map((elem, i) => part(elem, i))
    case "map": return type.plain === true ? {} : new Map()
    case "set": return new Set()
    case "fn": throw new NotReplayed(`${what}: a function, and replay makes none`)
    case "lib": throw new NotReplayed(`${what}: a value of the ${type.model === "lib:ts/__type#type" ? "type \`{}\`" : `library type \`${type.model}\``}, and replay makes none`)
    case "opaque":
      // `undefined` is an `unknown` value.
      if (type.origin.k === "lib" && type.origin.name === "unknown") return undefined
      if (isDateMember(type)) return new Date(0)
      throw new NotReplayed(`${what}: a value of the type \`${type.origin.k === "package" ? type.origin.export : type.origin.name.replace(/^es\//, "")}\`, which ts-lean does not know, and replay makes none`)
    case "ref": {
      const decl = types.table.decl(type.decl)
      if (decl === undefined) throw new NotReplayed(`${what}: a value of a type that the module does not declare, and replay makes none`)
      if (within.has(decl.id)) throw new NotReplayed(`${what}: a value of the type \`${decl.name}\` has another one in it`)
      const inside = new Set(within).add(decl.id)
      switch (decl.k) {
        case "alias": return defaultOf(decl.target, what, types, made, inside)
        case "enum": return decl.members[0]
        case "typeofUnion": return firstOf(decl.members.map((member) => () => defaultOf(member, what, types, made, inside)))
        case "union": return firstOf(decl.variants.map((variant) => () => defaultOf({ k: "ref", decl: variant.record }, what, types, made, inside)))
        case "record": return recordValue({ ...decl, fields: decl.fields.filter((field) => !field.optional) }, types, (field) => part(field.type, field.name, inside))
      }
    }
  }
}

/** The value of the first alternative that has one. The reason of the first stands when none has. */
function firstOf(alternatives: readonly (() => unknown)[]): unknown {
  let first: NotReplayed | undefined
  for (const make of alternatives) {
    try {
      return make()
    } catch (error) {
      if (!(error instanceof NotReplayed)) throw error
      first ??= error
    }
  }
  throw first
}

/** Reify one model into real argument values, in the function's parameter
 * order (T-PS-11). A parameter ABSENT from the model is unconstrained and
 * gets its type's default (recorded in `defaulted`); a parameter PRESENT
 * with a value its type cannot hold is an encoder bug — never defaulted. */
export function reifyInputs(model: string, fn: TsirFunction, fractionSet: FractionDecoding = "model", tsir?: TsirModule): ReifiedInputs {
  const byName = entriesBySymbol(model)
  const state: DecodeState = { fractions: new Map(), set: fractionSet, types: declsOf(tsir) }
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
    const value = decodeModelValue(entry.value, param.type, what, state)
    if (state.fractions.size > before || (typeof value === "number" && !Number.isInteger(value) && Number.isFinite(value))) {
      fractions.push(`${param.name}=${JSON.stringify(value)}`)
    }
    return value
  })
  return { args, defaulted, fractions }
}

/** The decoded argument values, fractions at the model's magnitudes (see
 * `reifyInputs`). */
export function reifyArgs(model: string, fn: TsirFunction, tsir?: TsirModule): readonly unknown[] {
  return reifyInputs(model, fn, "model", tsir).args
}

function decodeModelValue(value: string, type: TsirType, what: string, state: DecodeState): unknown {
  switch (type.k) {
    case "num": return decodeNum(value, what, state)
    case "bigint": {
      const digits = stripInt(/^\(jsInt\s+(.+)\)$/.exec(value.trim())?.[1] ?? value)
      if (digits === undefined) throw misfit(what, value, `model assigned ${quoted(value)} to a bigint input`)
      return BigInt(digits)
    }
    case "bool": return decodeBool(value, what)
    case "str": return decodeString(value, what)
    case "lit": {
      const decoded = typeof type.value === "number"
        ? decodeNum(value, what, state)
        : typeof type.value === "boolean" ? decodeBool(value, what) : decodeString(value, what)
      // -0 has the type `0`.
      if (decoded !== type.value && !Object.is(decoded, type.value)) {
        throw new EncoderBug(`${what}: model assigned ${value}, which the literal type ${JSON.stringify(type.value)} cannot hold`)
      }
      return decoded
    }
    case "array":
      return sequenceItems(value, what).map((item) => decodeModelValue(item, type.elem, what, state))
    default: {
      // A record input (T-PS-15): the datatype value `(<ctor> v1 … vn)`,
      // `<ctor>` the record's `recordCtorSymbol` (names.ts),
      // becomes a plain object with the declared fields, in order.
      const record = recordOf(type, state.types)
      if (record === undefined) throw new EncoderBug(`${what}: model sort for ${type.k} is not decodable`)
      const items = recordItems(value, record, what)
      return recordValue(record, state.types, (field, i) => decodeModelValue(items[i]!, field.type, `${what}.${field.name}`, state))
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
      // Bindings are keyed by TSIR id only (`bindings.ts`): a bare name reads nothing.
      const ref = String(expr.ref)
      if (!bindings.has(ref)) throw new EncoderBug(`evalExpr: unknown binding ${ref}`)
      return bindings.get(ref)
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

/** The TS side of one replay, the machine-readable form a consumer may branch on (spec 010 §7). */
export type ReplayStatus = "ok" | "thrown" | "outside" | "failed" | "timeout"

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
  /** The real TS outcome: result value or thrown message (`ok`, `thrown`);
   * `outside` the model (a call-stack overflow, erased facts: detail is the
   * reason); `failed` (no run, or the runner failed: detail is the reason) or
   * `timeout` (the call did not finish in its budget). `ok`/`thrown` are the only
   * statuses that can confirm. (T-RUN-03 renames the old `error` to `failed`.) */
  readonly replay: { readonly status: ReplayStatus; readonly detail: unknown }
  /** What the Lean oracle said about the reported attempt's input (D-06 Decision 6): it never changes the
   * judgement (Decision 7); `skipped` carries why the Lean side did not answer. */
  readonly lean: LeanReplay
  /** Translation-divergence, harness and fault findings of EVERY attempt (every fraction set, every
   * block-and-re-solve round), in attempt order. */
  readonly findings: readonly ReplayFinding[]
  /** The oracle request line (tsl-value/0) of the reported attempt, when its arguments were encodable. */
  readonly request: string | null
  /** The runner faults of every attempt, in order, one entry per message per attempt (the runner bounds the
   * list; spec 010 §7: a fault the runner observes is reported wherever the replay is; its settle bound is the limit, EL-COMP-009 §8.3). Never part of the confirmation. */
  readonly faults: readonly ReplayFault[]
  /** Whether the replay CONFIRMED the violation: a raw fact, never a level. Only `ok` and `thrown` can
   * confirm. Which level a confirmed replay is worth is `claims.judgeSpec`'s judgement (D-08), not smt's. */
  readonly confirmed: boolean
  /** The program has no function to call (`TsReplay` `absent`): no other input was tried. */
  readonly absent?: true
  /** The input holds a value that the program may not be able to make (`TsReplay` `unmade`): nothing ran, and another input may. */
  readonly unmade?: true
  /** How a caller gets the objects of classes in `args` (`ReplayRun.made`). */
  readonly made?: readonly MadeInput[]
  /** Why a counterexample is unconfirmed, or what confirmed it. */
  readonly reason?: string
  /** Block-and-re-solve rounds run after the first model did not confirm
   * (T-PS-15); a confirmed replay with rounds carries the model that confirmed. */
  readonly refinements?: number
  /** The value the first violated ensures demands (T-PS-20): present only
   * when that clause is an equality `__result === e` (either side) and `e`
   * evaluates over the replayed inputs — with real JavaScript semantics and
   * without reading the result — see expectedOf. */
  readonly expected?: { readonly value: unknown }
}

/** Whether a spec expression is the reserved result binding, `RESULT_LOCAL`. */
function isResultRef(expr: TsirExpr): boolean {
  return expr.k === "var" && expr.ref === RESULT_LOCAL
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
  let value: unknown
  try {
    value = evalExpr(other, withoutResult(inputs))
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
 * the requires under real JavaScript; a confirmation then requires that
 * the real run throws, or (spec) the real result violates an ensures, or
 * (no-fail) the real result is not a safe integer. A model with fractions
 * is replayed with each fraction decoding (FRACTION_DECODINGS: the model's
 * own magnitudes, then the representative sets) until one confirms.
 * Anything else is `unconfirmed` with the reason recorded
 * (TSL-S8): an encoder bug for an exact counterexample, a possible
 * over-approximation artifact for a havoc one. */
export async function replayCounterexample(
  modulePath: string,
  tsir: TsirModule,
  fnName: string,
  cex: ReplayCounterexample,
  options: ReplayOptions,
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
  const { target } = options
  const unable = target.unable?.({ module: tsir, fn, modulePath: resolve(modulePath) })
  if (unable !== undefined) return notReplayed(cex, tsir, fn, unable)
  const first = await replayModel(target, modulePath, tsir, fn, cex, query, options.declared)
  // An exact counterexample must confirm as it is: re-solving would hide an
  // encoder bug behind another model. One that did not run hides nothing.
  if (first.confirmed || first.absent === true || (cex.exact !== false && first.unmade !== true)) return first
  // Findings and faults are those of EVERY attempt (spec 010 §7), in order; the reported attempt
  // (its input, its Lean side, its request line) is the confirming one, else the first model's.
  let findings: readonly ReplayFinding[] = first.findings
  let faults: readonly ReplayFault[] = first.faults
  // Block and re-solve (T-PS-15): a havoc model may be an artifact of the
  // over-approximation while another model of the same query is a real bug.
  // Each round excludes the class of models that decode to inputs already
  // replayed (inputClass) and asks the query again at the counterexample's
  // depth; only a replay that confirms is `confirmed`. Unsat, unknown or an
  // exhausted budget leaves the first answer, unconfirmed.
  const budget = options.refine ?? REFINE_ROUNDS
  const timeoutMs = options.timeoutMs ?? 5000
  //
  // Where no call is known that makes the object of the model, the arguments of its constructor are asked for first (T-P6-782): a field that the
  // constructor computes does not show them. The first model is of the fields, so there is nothing to block then.
  const constructor = first.unmade === true ? makerOf(tsir, fn) : undefined
  const maker = constructor === undefined || target.canMake?.({ module: tsir, fn: constructor, modulePath: resolve(modulePath) }) === false ? undefined : constructor
  let rounds = 0
  for (const by of maker === undefined ? [undefined] : [maker, undefined]) {
    const asked = by === undefined ? fn : { ...fn, params: [...askedOf(by).params, ...fn.params.slice(1)] }
    const depth = by === undefined ? cex.depth : (options.depth ?? cex.depth)
    const blocks: string[] = []
    let model = by === undefined ? cex.model : undefined
    for (let left = budget; left > 0; left -= 1) {
      if (model !== undefined) {
        const cls = inputClass(model, asked, tsir)
        if (cls === undefined) break
        blocks.push(`(assert (not ${cls}))`)
      }
      model = await solveBlocked(tsir, fnName, depth, query, blocks, timeoutMs, options.declared, by)
      if (model === undefined) break
      rounds += 1
      const evidence = await replayModel(target, modulePath, tsir, fn, { ...cex, model, depth }, query, options.declared, by)
      findings = [...findings, ...evidence.findings]
      faults = capFaults([...faults, ...evidence.faults])
      if (evidence.confirmed) return { ...evidence, findings, faults, refinements: rounds }
    }
  }
  if (rounds === 0) return first
  return { ...first, findings, faults, refinements: rounds, reason: `${first.reason ?? "unconfirmed"} (${rounds} further model(s) re-solved with the replayed inputs blocked, none confirmed)` }
}

/** The constructor whose call makes the object that `fn` is called on; undefined for a function that is called on none. */
function makerOf(tsir: TsirModule, fn: TsirFunction): TsirFunction | undefined {
  const [self] = fn.params
  if (self?.id !== "l:self" || self.type.k !== "ref") return undefined
  const { decl } = self.type
  return tsir.functions.find(({ name, result }) => name === `${fn.name.slice(0, fn.name.indexOf("."))}.constructor` && result.k === "ref" && result.decl === decl)
}

/** How many block-and-re-solve rounds an unconfirmed havoc counterexample
 * gets by default (each is one solver call and at most one replay per
 * fraction representative set). */
export const REFINE_ROUNDS = 3

export interface ReplayOptions {
  /** Where the real call runs (required, no default: smt imports no
   * execution code). The cli composes the production adapter; smt's tests
   * use an in-process import or a scripted table. */
  readonly target: ReplayTarget
  /** Block-and-re-solve rounds for an unconfirmed havoc counterexample
   * (default REFINE_ROUNDS; 0 disables). */
  readonly refine?: number
  /** What the declared types have where the TSIR has a wider type (T-P6-678). Only such an input confirms. Default: every value of the TSIR type. */
  readonly declared?: DeclaredValues
  /** Solver timeout of each re-solve, in milliseconds (default 5000). */
  readonly timeoutMs?: number
  /** The unroll depth of the query that asks for the arguments of a constructor. Default: that of the counterexample, which is the smallest that has one. */
  readonly depth?: number
}

/** Replay one model with each fraction decoding (FRACTION_DECODINGS: the
 * model's own magnitudes, then the representative sets) until one
 * confirms. A model without fractions decodes alike under all of them: one
 * attempt. */
async function replayModel(
  target: ReplayTarget,
  modulePath: string,
  tsir: TsirModule,
  fn: TsirFunction,
  cex: ReplayCounterexample,
  query: "spec" | "no-fail",
  declared: DeclaredValues | undefined,
  maker?: TsirFunction,
): Promise<ReplayEvidence> {
  // Whether some input is a fraction: by any decoding that succeeds (the
  // model's value may have no fractional double, a set may be too small);
  // when none does, every attempt reports why.
  const probe = (decoding: FractionDecoding): boolean | undefined => {
    try {
      return [fn, ...(maker === undefined ? [] : [askedOf(maker)])].some((of) => reifyInputs(cex.model, of, decoding, tsir).fractions.length > 0)
    } catch {
      return undefined
    }
  }
  const hasFractions = probe("model") ?? probe(FRACTION_SETS[0]!) ?? /\(jsFrac\s/.test(cex.model)
  let last: ReplayEvidence | undefined
  let findings: readonly ReplayFinding[] = []
  let faults: readonly ReplayFault[] = []
  for (const decoding of hasFractions ? FRACTION_DECODINGS : FRACTION_DECODINGS.slice(0, 1)) {
    const attempt = await replayOnce(target, modulePath, tsir, fn, cex, query, decoding, declared, maker)
    findings = [...findings, ...attempt.evidence.findings]
    faults = capFaults([...faults, ...attempt.evidence.faults])
    if (attempt.kind === "confirmed") return { ...attempt.evidence, findings, faults }
    last = attempt.evidence
    if (last.absent === true) break
  }
  return { ...last!, findings, faults }
}

/** The runner keeps at most this many faults (D-06 A1); replay never reports more. */
export const MAX_REPLAY_FAULTS = 1000
const capFaults = (faults: readonly ReplayFault[]): readonly ReplayFault[] => (faults.length > MAX_REPLAY_FAULTS ? faults.slice(0, MAX_REPLAY_FAULTS) : faults)

/** What one attempt adds to its evidence besides the TS side's confirmation: the Lean side, the request line, the findings
 * of the Decision 7 table (the Lean side never changes `confirmed`, it only adds a finding) and the runner
 * faults, one per message (an attempt that leaks the same rejection twice names it once). What the target could not decide about the faults (`ReplayRun.undecided`) is a harness finding: it says
 * nothing about the module. */
function attemptExtras(args: readonly unknown[], result: ReplayRun): Pick<ReplayEvidence, "lean" | "request" | "findings" | "faults" | "made"> {
  const { lean } = result
  const findings: ReplayFinding[] = []
  // One rule (T-RUN-03 review F3): the Lean side of an attempt is `diverge` exactly when the attempt carries a
  // translation-divergence finding, so the row's `lean`, its `findings` and the summary count never disagree. A target
  // that has no TypeScript value to compare (the call timed out) reports `outside`, not `diverge` (the cli adapter does).
  if (lean.k === "diverge") {
    findings.push({ k: "translation-divergence", args, request: result.request, kind: lean.kind, ts: lean.ts, lean: lean.lean })
  } else if (lean.k === "harness") {
    findings.push({ k: "harness", args, detail: lean.detail })
  }
  for (const detail of new Set(result.undecided ?? [])) findings.push({ k: "harness", args, detail })
  const seen = new Set<string>()
  const faults: ReplayFault[] = []
  for (const fault of result.faults) {
    if (seen.has(fault.message)) continue
    seen.add(fault.message)
    faults.push({ message: fault.message, afterCall: fault.afterCall })
    findings.push({ k: "fault", args, message: fault.message, afterCall: fault.afterCall })
  }
  return { lean, request: result.request, findings, faults, ...(result.made === undefined ? {} : { made: result.made }) }
}

/** The class of models that decode to the same replay inputs as `model`,
 * as an SMT Bool term over the parameter constants (T-PS-15), or undefined
 * when the model binds no parameter (every model then decodes alike).
 *
 * Replay decodes every value exactly, fractions included: the first
 * decoding uses the model's own fraction magnitudes (T-PS-17), and the
 * representative sets depend only on which fractions are equal, which the
 * values fix too. So the class fixes every value the model gives a bound
 * parameter: the models it excludes are exactly those whose every decoding
 * was replayed, and the next model may keep a position fractional with
 * another magnitude (before T-PS-17 the class fixed only "is a fraction",
 * so re-solving never tried a second magnitude). A parameter the model
 * leaves unbound is unread by the query (replay defaults it): it is left
 * free, so the next model differs in what the query reads. */
export function inputClass(model: string, fn: TsirFunction, tsir: TsirModule): string | undefined {
  const entries = entriesBySymbol(model)
  const types = declsOf(tsir)
  const decls = recordDeclsOf(tsir)
  const parts: string[] = []
  const visit = (term: string, value: string, type: TsirType, what: string): void => {
    const record = recordOf(type, types)
    if (type.k === "array") {
      const items = sequenceItems(value, what)
      parts.push(`(= (seq.len ${term}) ${items.length})`)
      items.forEach((item, i) => visit(`(seq.nth ${term} ${i})`, item, type.elem, what))
    } else if (record !== undefined) {
      const decl = decls.get(record.id)
      if (decl === undefined) throw new EncoderBug(`${what}: record ${record.name} is not encoded`)
      const items = recordItems(value, record, what)
      record.fields.forEach((field, i) => visit(`(${selectorOf(decl, field.name)} ${term})`, items[i]!, field.type, `${what}.${field.name}`))
    } else {
      parts.push(`(= ${term} ${value.trim()})`)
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
  if (parts.length === 0) return undefined
  return parts.length === 1 ? parts[0]! : `(and ${parts.join(" ")})`
}

async function replayOnce(
  target: ReplayTarget,
  modulePath: string,
  tsir: TsirModule,
  fn: TsirFunction,
  cex: ReplayCounterexample,
  query: "spec" | "no-fail",
  fractionSet: FractionDecoding,
  declared: DeclaredValues = new Map(),
  maker?: TsirFunction,
): Promise<Attempt> {
  let inputs: ReifiedInputs
  let from: readonly unknown[] | undefined
  try {
    inputs = reifyInputs(cex.model, fn, fractionSet, tsir)
    if (maker !== undefined) {
      const given = ofDeclaredTypes(maker, reifyInputs(cex.model, askedOf(maker), fractionSet, tsir), declared, tsir)
      from = given.misfit === undefined ? given.args : given.misfit.other
    }
  } catch (error) {
    const evidence = unconfirmed(cex, error instanceof Error ? error.message : String(error))
    return { kind: "unconfirmed", evidence: error instanceof NotReplayed ? { ...evidence, reason: `not replayed: ${error.message}` } : evidence }
  }
  const recorded = { defaulted: inputs.defaulted, fractions: inputs.fractions }
  const { args, misfit } = ofDeclaredTypes(fn, inputs, declared, tsir)
  if (misfit === undefined) return attemptOn(target, modulePath, tsir, fn, cex, query, args, recorded, from)
  // Another input than the model's, if there is one. It is a counterexample of its own, or says nothing (T-P6-678).
  const other = misfit.other === undefined ? undefined : await attemptOn(target, modulePath, tsir, fn, cex, query, misfit.other, recorded, from)
  if (other?.kind === "confirmed") return other
  const { findings = [], faults = [] } = other?.evidence ?? {}
  const reason = `not replayed: ${misfit.reason}`
  return { kind: "unconfirmed", evidence: { ...unconfirmed(cex, misfit.reason), args, ...recorded, lean: { k: "skipped", reason }, findings, faults, reason, unmade: true } }
}

/** The input of the model, with a value of its declared type for each parameter that the model leaves out. `misfit`: why no caller can pass it, or nobody can
 * say so, and the nearest input that a caller can pass (`other`). */
function ofDeclaredTypes(fn: TsirFunction, inputs: ReifiedInputs, declared: DeclaredValues, tsir: TsirModule): { readonly args: readonly unknown[]; readonly misfit?: { readonly reason: string; readonly other?: readonly unknown[] } } {
  if (declared.size === 0) return { args: inputs.args }
  const types = programTypeTable([tsir])
  const placeOf = (i: number): ValuePlace => ({ owner: fn.id, path: [i] })
  const firstMisfit = (args: readonly unknown[]): Misfit | undefined => {
    for (const [i, param] of fn.params.entries()) {
      const found = misfitOf(args[i], param.type, placeOf(i), param.name, declared, types)
      if (found !== undefined) return found
    }
    return undefined
  }
  const near = fn.params.map((param, i) => fitted(inputs.args[i], param.type, placeOf(i), declared, types))
  const args = inputs.args.map((arg, i) => (inputs.defaulted.includes(fn.params[i]!.name) ? near[i] : arg))
  const misfit = firstMisfit(args)
  if (misfit === undefined) return { args }
  const value = `\`${misfit.at}\` is ${typeof misfit.value === "string" ? JSON.stringify(misfit.value) : String(misfit.value)}`
  const reason = misfit.unread === undefined ? `${value}, which its declared type does not have` : `${value}, and whether a caller can pass it is not known: ${misfit.unread}`
  return { args, misfit: { reason, ...(firstMisfit(near) === undefined ? { other: near } : {}) } }
}

/** One input, judged. */
async function attemptOn(
  target: ReplayTarget,
  modulePath: string,
  tsir: TsirModule,
  fn: TsirFunction,
  cex: ReplayCounterexample,
  query: "spec" | "no-fail",
  args: readonly unknown[],
  recorded: Pick<ReplayEvidence, "defaulted" | "fractions">,
  from: readonly unknown[] | undefined,
): Promise<Attempt> {
  // A counterexample is evidence only for inputs the requires admit.
  const refused = refusedBy(fn, args)
  if (refused !== undefined) return { kind: "unconfirmed", evidence: { ...unconfirmed(cex, refused), args, ...recorded } }

  // One attempt, one call, both sides (D-06 Decision 6). Whether the module's
  // state carries over between attempts is the target's business (production: it never does).
  const ran = await target.replay({ module: tsir, fn, modulePath: resolve(modulePath), args, ...(from === undefined ? {} : { from }) })
  if (ran.near === undefined) return judged(cex, fn, query, args, recorded, ran)
  // The input that ran is another one than the model's. It is a counterexample of its own, or says nothing (T-P6-648).
  const near = refusedBy(fn, ran.near.args) === undefined ? judged(cex, fn, query, ran.near.args, recorded, ran) : undefined
  if (near?.kind === "confirmed") return near
  const { findings, faults } = attemptExtras(ran.near.args, ran)
  const { reason } = ran.near
  return { kind: "unconfirmed", evidence: { ...unconfirmed(cex, reason), args, ...recorded, lean: ran.lean.k === "skipped" ? ran.lean : { k: "skipped", reason: `not replayed: ${reason}` }, findings, faults, reason: `not replayed: ${reason}`, unmade: true } }
}

/** Why the inputs are none that the requires of `fn` admit, under real JavaScript; undefined when they are. */
export function refusedBy(fn: TsirFunction, args: readonly unknown[]): string | undefined {
  const bindings = bindInputs(fn, args)
  try {
    return (fn.specs?.requires ?? []).every((requires) => evalEnsures(requires, bindings)) ? undefined : "the decoded inputs violate the requires under real JavaScript"
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
}

/** What the run on `args` says about the query. */
function judged(cex: ReplayCounterexample, fn: TsirFunction, query: "spec" | "no-fail", args: readonly unknown[], recorded: Pick<ReplayEvidence, "defaulted" | "fractions">, ran: ReplayRun): Attempt {
  const bindings = bindInputs(fn, args)
  const run: TsReplay = ran.ts
  const extras = attemptExtras(args, ran)
  if (run.k === "unmade") return { kind: "unconfirmed", evidence: { ...base(cex, args), ...recorded, ...extras, replay: { status: "failed", detail: run.reason }, confirmed: false, reason: `not replayed: ${run.reason}`, unmade: true } }
  if (run.k === "absent") return { kind: "unconfirmed", evidence: { ...base(cex, args), ...recorded, ...extras, replay: { status: "failed", detail: run.reason }, confirmed: false, reason: `not replayed: ${run.reason}`, absent: true } }
  // `confirmed` below is the TS side's alone; `extras` only adds what the Lean side and the runner reported.
  if (run.k === "failed" || run.k === "timeout") {
    return { kind: "unconfirmed", evidence: { ...base(cex, args), ...recorded, ...extras, replay: { status: run.k, detail: run.reason }, confirmed: false, reason: `replay failed: ${run.reason}` } }
  }
  if (run.k === "outside") {
    // Out of model (a call-stack overflow, erased facts): neither a throw nor a
    // value the spec evaluator can judge, so it never confirms (C06.5).
    return { kind: "unconfirmed", evidence: { ...base(cex, args), ...recorded, ...extras, replay: { status: "outside", detail: run.reason }, confirmed: false, reason: `outside the model: ${run.reason}` } }
  }
  if (run.k === "threw") {
    // The bounded encoding has no throwing path: a real throw on inputs the
    // requires admit is a divergence the query's violation stands for.
    return { kind: "confirmed", evidence: { ...base(cex, args), ...recorded, ...extras, replay: { status: "thrown", detail: run.message }, confirmed: true } }
  }
  const result = run.value
  if (query === "no-fail") {
    if (typeof result === "number" && Number.isSafeInteger(result)) {
      return { kind: "unconfirmed", evidence: { ...unconfirmed(cex, `the real result ${String(result)} is a safe integer`), args, ...recorded, ...extras, replay: { status: "ok", detail: result } } }
    }
    return { kind: "confirmed", evidence: { ...base(cex, args), ...recorded, ...extras, replay: { status: "ok", detail: result }, confirmed: true, reason: `the real result ${String(result)} is not a safe integer` } }
  }
  const resultBindings = withResult(bindings, result)
  let violated: TsirExpr | undefined
  try {
    for (const clause of fn.specs?.ensures ?? []) {
      if (!evalEnsures(clause, resultBindings) && violated === undefined) violated = clause
    }
  } catch (error) {
    return { kind: "unconfirmed", evidence: { ...unconfirmed(cex, error instanceof Error ? error.message : String(error)), args, ...recorded, ...extras } }
  }
  if (violated === undefined) {
    return { kind: "unconfirmed", evidence: { ...unconfirmed(cex, "the real result satisfies every ensures (the encoding disagrees with real TypeScript)"), args, ...recorded, ...extras, replay: { status: "ok", detail: result } } }
  }
  // What the first violated clause demands, when it is an equality on the
  // result (T-PS-20). Reporting only: it does not affect `confirmed`.
  const expected = expectedOf(violated, bindings)
  return { kind: "confirmed", evidence: { ...base(cex, args), ...recorded, ...extras, replay: { status: "ok", detail: result }, confirmed: true, reason: "an ensures clause is violated by the real result", ...(expected === undefined ? {} : { expected }) } }
}

function base(cex: { readonly model: string; readonly depth: number }, args: readonly unknown[]): { readonly model: string; readonly depth: number; readonly args: readonly unknown[] } {
  return { model: cex.model, depth: cex.depth, args }
}

/** The Lean side of an attempt that never reached the target (the inputs did not decode, or violate the requires). */
const NOT_REPLAYED: LeanReplay = { k: "skipped", reason: "the replay did not run" }

/** A counterexample of a declaration that the target cannot call: the model's input is shown where it decodes, nothing ran, and no other model is
 * asked for, since none could be replayed either. */
function notReplayed(cex: ReplayCounterexample, tsir: TsirModule, fn: TsirFunction, why: string): ReplayEvidence {
  const reason = `not replayed: ${why}`
  const evidence: ReplayEvidence = { ...unconfirmed(cex, why), lean: { k: "skipped", reason }, reason }
  try {
    const { args, defaulted, fractions } = reifyInputs(cex.model, fn, "model", tsir)
    return { ...evidence, args, defaulted, fractions }
  } catch {
    return evidence
  }
}

function unconfirmed(cex: ReplayCounterexample, reason: string): ReplayEvidence {
  return {
    model: cex.model,
    depth: cex.depth,
    args: [],
    replay: { status: "failed", detail: reason },
    lean: NOT_REPLAYED,
    findings: [],
    request: null,
    faults: [],
    confirmed: false,
    // An exact counterexample that execution does not confirm is an encoder
    // bug; a havoc one may be an over-approximation artifact.
    reason: cex.exact === false ? `not confirmed (havoc over-approximation): ${reason}` : `encoder bug: ${reason}`,
  }
}
