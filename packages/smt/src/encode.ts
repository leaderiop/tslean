import { eachNodeOnce, pushAll, settleFacts } from "@ts-lean/tsir"
import { NO_LIBRARY_FACTS, RESULT_LOCAL, functionFlows, idModule, programFlowContext, programTypeTable, valuePlaceKey } from "@ts-lean/tsir"
import type { FormId } from "@ts-lean/tsir/builtins"
import type { DeclaredLeaf, DeclaredValues, DeclFlows, FlowSite, TsirExpr, TsirFunction, TsirModule, TsirStmt, TsirType, TsirTypeDecl, TypeTable, ValuePlace } from "@ts-lean/tsir"
import { specEnvironment } from "./bindings.ts"
import { localCopySymbol, localSymbol, recordCtorSymbol, recordSortSymbol, selectorSymbol } from "./names.ts"

/** The SMT-LIB encoding of one TSIR function, bounded to depth `N`
 * (spec 010, ADR-EL-015). The encoder is a guarded symbolic executor:
 *
 * - **Path guards (T-PS-10).** Every statement is lowered under a *live path*
 *   condition. A `return` asserts `(=> live (= result v))` and ends its
 *   path; `if`/`switch`/loops fork the live path and merge only the paths
 *   that complete normally, with `ite` over the branch guards. Statements
 *   after a return, `break` or `continue` are lowered only under the paths
 *   that reach them, and dead code (no live path) is not lowered at all.
 *   Definitional equalities of fresh constants are asserted unguarded: they
 *   cannot constrain the inputs.
 * - **JsNum (spec 006 via spec 010 §2).** A six-way datatype, with `jsNegZero` for −0; `jsFrac`
 *   carries the fraction's exact value, split into its floor (Int) and its
 *   part in (0, 1) (Real) (T-PS-17; equal values are the same JavaScript
 *   number). Every operator follows the spec
 *   006 tables. Where the model *fails* (unsafe integer operand or result,
 *   rounded fraction arithmetic), the operator returns a
 *   **havoc** value: an uninterpreted function of the operand values (sound
 *   because equal JsNum values denote equal JavaScript values), constrained
 *   only by facts that hold for every JavaScript outcome of that case.
 *   Order questions over fractions compare exact values (real order: total
 *   and transitive, and only asked of finite non-NaN operands). Havoc
 *   over-approximates, so an unsat answer stays sound; each failing
 *   occurrence (fraction comparisons and rounding included: the solver's
 *   real need not be a double) is also recorded in the `model-fail` flag so
 *   the driver can first look for counterexamples that never touch a havoc
 *   value (those must replay exactly).
 * - **Model escapes.** An execution state the sorts cannot represent (an
 *   out-of-bounds array read yields `undefined`) is recorded in the
 *   `model-escape` flag instead of being dropped; the driver must not report
 *   BOUNDED while an escape is reachable.
 * - **Bounds.** Loops unroll to `N` iterations; a live path that still
 *   satisfies the loop condition after the last iteration asserts
 *   `bound-exceeded`, which the script forbids. BOUNDED therefore means "no
 *   violation among executions with at most N iterations per loop entry,
 *   array inputs of length at most N and top-level string inputs of at most
 *   max(N, L) code units, L derived from the function's own literals"
 *   (`stringBound`, spec 010 §5–§6).
 * - **Unsupported forms** are collected in `unsupported` (one shared list
 *   for every branch and iteration); any entry makes the whole query
 *   `unknown` in the driver. */
export interface EncodeResult {
  /** The SMT-LIB 2 script: prelude, declarations and body assertions. */
  readonly script: string
  /** The function's parameter names, in order. */
  readonly params: readonly string[]
  /** The statement/expression forms the encoder met but does not support.
   * Non-empty means the script does not encode the function. */
  readonly unsupported: readonly string[]
  /** The lowered `requires` terms (Bool), when specs were given. */
  readonly requires: readonly string[]
  /** The lowered `ensures` terms (Bool), when specs were given. */
  readonly ensures: readonly string[]
  /** Why a `model-escape` may be reachable (empty: the flag is false). */
  readonly escapes: readonly string[]
  /** Whether any operator occurrence may take its havoc (model-fail) case. */
  readonly mayFail: boolean
}

export interface EncodeSpecs {
  readonly requires: readonly TsirExpr[]
  readonly ensures: readonly TsirExpr[]
}

export const JS_NUM = "JsNum"
const STR = "(Seq (_ BitVec 16))"

/** The widest string-length bound the encoder widens to (T-RUN-10, spec 010
 * section 6). Measured with Z3 4.16 at load ~20 (T-RUN-10 handoff): the
 * satisfiable `s === <k units>` and `s.length > k - 1` queries take about
 * 0.85 s at k = 32, 2.5 s at 48 and 5.6 s at 64, growing about
 * quadratically. 32 keeps such a query answering under the 2000 ms
 * default of `ts-lean analyze --timeout` with twofold headroom; at 64 the
 * real counterexample timed out (`unknown`). */
export const STRING_BOUND_CAP = 32

/** The string-length bound of one function and why it could not be reached. */
export interface StringBound {
  /** S: the `(<= (seq.len s) S)` bound of every top-level string input. */
  readonly bound: number
  /** Non-empty when a literal or threshold exceeds both the depth and the
   * cap: the function is encoded at `bound` and its queries are `unknown`. */
  readonly reasons: readonly string[]
}

const LENGTH_RELATIONS: ReadonlySet<string> = new Set(["lt", "le", "gt", "ge", "eq", "ne"])

/** The string-length bound of `fn` at depth N (T-RUN-10, spec 010 section 6):
 * S = max(N, L), L the larger of (i) the longest string literal (in UTF-16
 * code units) of the parameter types, the body and the given specs, switch
 * case values included, and (ii) one more than the integer part of every
 * number literal a string's `.length` is compared with (either operand
 * order). Pure; it walks the function and the specs once. An L above both
 * N and STRING_BOUND_CAP is never clamped silently: S is max(N, cap) and
 * `reasons` names what did not fit. */
export function stringBound(fn: TsirFunction, specs: EncodeSpecs | undefined, depth: number, types: TypeTable, declared: DeclaredValues = new Map()): StringBound {
  let literal = 0
  // A template type of a parameter (T-P6-678): with a smaller bound no input would have it, and every claim would hold of none.
  for (const i of fn.params.keys()) {
    const leaf = declared.get(valuePlaceKey({ owner: fn.id, path: [i] }))
    if (leaf?.k === "text") literal = Math.max(literal, shortestOf(leaf))
  }
  let threshold = 0
  const isString = (type: TsirType): boolean => {
    const resolved = types.resolve(type)
    if (resolved.k !== "type") return false
    return resolved.ty.k === "str" || (resolved.ty.k === "lit" && typeof resolved.ty.value === "string")
  }
  const isStringLength = (node: Record<string, unknown>): boolean =>
    node.k === "field" && node.name === "length" && isString((node.obj as TsirExpr).type)
  const numberLit = (node: Record<string, unknown>): number | undefined =>
    node.k === "lit" && typeof node.value === "number" && Number.isFinite(node.value) && node.value >= 0 ? node.value : undefined
  const compared = (a: unknown, b: unknown): void => {
    if (a === null || typeof a !== "object" || b === null || typeof b !== "object") return
    const value = numberLit(b as Record<string, unknown>)
    if (value !== undefined && isStringLength(a as Record<string, unknown>)) threshold = Math.max(threshold, Math.floor(value) + 1)
  }
  const visit = (o: Record<string, unknown>): void => {
    if (o.k === "lit" && typeof o.value === "string") literal = Math.max(literal, o.value.length)
    // Switch case values (a TSIR `CaseMatch`): raw literals, not `lit` nodes.
    if (o.k === "literal" && Array.isArray(o.values)) {
      for (const value of o.values) if (typeof value === "string") literal = Math.max(literal, value.length)
    }
    if (o.k === "num" && typeof o.op === "string" && LENGTH_RELATIONS.has(o.op) && Array.isArray(o.args) && o.args.length === 2) {
      compared(o.args[0], o.args[1])
      compared(o.args[1], o.args[0])
    }
    if (o.k === "eq") {
      compared(o.l, o.r)
      compared(o.r, o.l)
    }
  }
  // String literal parameter types (`coupon: "FLASH"`, asserted equal to the literal in declareParam), the body and the specs. A type can be
  // held in many places, each of them in many more, so each node is entered once; both answers are maxima, so the order is free.
  eachNodeOnce([fn.params.map((param) => param.type), fn.body, specs?.requires, specs?.ensures], visit)
  const needed = Math.max(literal, threshold)
  if (needed <= depth) return { bound: depth, reasons: [] }
  if (needed <= STRING_BOUND_CAP) return { bound: needed, reasons: [] }
  const reasons: string[] = []
  if (literal > depth && literal > STRING_BOUND_CAP) {
    reasons.push(`string literal of ${literal} code units exceeds the string bound cap ${STRING_BOUND_CAP}`)
  }
  if (threshold > depth && threshold > STRING_BOUND_CAP) {
    reasons.push(`string length threshold of ${threshold} code units exceeds the string bound cap ${STRING_BOUND_CAP}`)
  }
  return { bound: Math.max(depth, STRING_BOUND_CAP), reasons }
}
/** The length of the shortest text of a template type. */
const shortestOf = (leaf: Extract<DeclaredLeaf, { readonly k: "text" }>): number => leaf.texts.join("").length + leaf.holes.filter((hole) => hole !== "string").length

const BOOL = "Bool"
const MAX_SAFE = "9007199254740991"

type NumFunction = "numFloor" | "numCeil" | "numTrunc" | "numRound" | "numAbs"
/** Which function of the prelude a call form of one number is, or `null` when it is none (D-03: a closed table, exhaustive at
 * compile time). A form added to `FORM_IDS` fails `tsc` here until it is decided. */
const NUM_FUNCTIONS: { readonly [F in FormId]: NumFunction | null } = {
  "Array.map": null,
  "Array.map:idx": null,
  "Array.filter": null,
  "Array.filter:idx": null,
  "Array.find": null,
  "Array.find:idx": null,
  "Array.some": null,
  "Array.some:idx": null,
  "Array.every": null,
  "Array.every:idx": null,
  "Array.reduce": null,
  "Array.reduce:idx": null,
  "Array.flat": null,
  "Array.slice": null,
  "Array.at": null,
  "Array.concat": null,
  "Array.includes:num": null,
  "Array.includes:unknown": null,
  "Array.indexOf:num": null,
  "Array.sort:default": null,
  "Array.sort:cmp": null,
  "Array.toSorted:default": null,
  "Array.toSorted:cmp": null,
  "Array.isArray": null,
  "String.split": null,
  "String.at": null,
  "String.includes": null,
  "String.trim": null,
  "String.trimStart": null,
  "String.trimEnd": null,
  "String.replace:regexp": null,
  "String.split:regexp": null,
  "RegExp.literal": null,
  "RegExp.test": null,
  "RegExp.exec": null,
  "String.match:regexp": null,
  "String.search:regexp": null,
  "String.replaceAll:regexp": null,
  "String.matchAll:regexp": null,
  "String.replace:regexp:fn": null,
  "String.replaceAll:regexp:fn": null,
  "Math.max": null,
  "Math.min": null,
  "Math.floor": "numFloor",
  "Math.ceil": "numCeil",
  "Math.trunc": "numTrunc",
  "Math.round": "numRound",
  "Math.abs": "numAbs",
  "Math.sign": null,
  "Math.pow": null,
  "Number.isInteger": null,
  "Number.isSafeInteger": null,
  "Number.isFinite": null,
  "Number.isNaN": null,
  "Set.has": null,
  "Map.has": null,
  "Map.get": null,
  "Map.new": null,
  "Map.new:copy": null,
  "Map.new:entries": null,
  "Set.new": null,
  "Set.new:array": null,
  "Set.new:copy": null,
  "JSON.stringify": null,
  "JSON.parse": null,
  "Object.hasOwn:unknown": null,
  "Object.keys:unknown": null,
  "Object.values:unknown": null,
  "Object.entries:record": null,
  "Object.keys:record": null,
  "Object.values:record": null,
  "Object.hasOwn:record": null,
  "Object.fromEntries:record": null,
  "Reflect.has:unknown": null,
  "globalThis.parseInt": null,
  "globalThis.parseFloat": null,
  "globalThis.isNaN": null,
  "globalThis.isFinite": null,
  "globalThis.String": null,
  "globalThis.Number": null,
  "globalThis.Boolean": null,
  "Error.new": null,
  "Date.UTC": null,
  "Date.new:time": null,
  "Date.new:copy": null,
  "Date.timeValue": null,
  "Date.getUTC": null,
  "Date.setUTC": null,
  "Date.getLocal": null,
  "Date.setLocal": null,
  "Date.new:parse": null,
  "Date.parse": null,
  "Date.now": null,
  "Date.new:now": null,
}

const PA = "(payload a)"
const PB = "(payload b)"
const NAN_EITHER = "(or (is-jsNaN a) (is-jsNaN b))"
const INT_BOTH = "(and (is-jsInt a) (is-jsInt b))"
/** Is the product or the quotient negative, a zero with it? */
const SIGNS_DIFFER = "(xor (isNeg a) (isNeg b))"
const SAME_FRAC = "(and (is-jsFrac a) (is-jsFrac b) (= a b))"
/** 2^52: every binary64 value at least this large in magnitude is an
 * integer, so a fraction lies strictly inside (−2^52, 2^52). */
const FRAC_BOUND = "4503599627370496"

/** The JsNum datatype and the spec 006 operator tables. Each `*Fail`
 * predicate is exactly the "fail e" rows of the operator's table (plus the
 * cases this encoding does not refine); each operator takes the havoc value
 * `h` it returns on those rows. */
export const PRELUDE = [
  `(declare-datatypes ((${JS_NUM} 0)) ((
  (jsInt (payload Int))
  jsNegZero
  (jsFrac (fint Int) (fpart Real))
  jsNaN
  jsPosInf
  jsNegInf
)))`,
  `(define-fun safeInt ((i Int)) Bool (and (<= (- ${MAX_SAFE}) i) (<= i ${MAX_SAFE})))`,
  // A fraction is its exact value split at its floor (T-PS-17): the
  // integer `fint` and the part `fpart` in (0, 1). Integers and reals then
  // never meet in one constraint (Z3 does not decide mixed ones such as
  // k < p < k + 1 over cast integers). Well-formed: every non-integral
  // binary64 value lies strictly inside (−2^52, 2^52).
  `(define-fun wf ((a ${JS_NUM})) Bool (=> (is-jsFrac a) (and (< 0.0 (fpart a)) (< (fpart a) 1.0) (<= (- ${FRAC_BOUND}) (fint a)) (< (fint a) ${FRAC_BOUND}))))`,
  // The real order of two finite, non-NaN numbers (exact values; a
  // fraction never equals an integer): integers by payload, a fraction
  // against an integer by its floor, two fractions lexicographically.
  // −0 is a value of its own. An operator computes with `plain` (0 for −0) and gives the sign of a zero in its result by `signed`.
  `(define-fun plain ((a ${JS_NUM})) ${JS_NUM} (ite (is-jsNegZero a) (jsInt 0) a))`,
  `(define-fun isNeg ((a ${JS_NUM})) Bool (or (is-jsNegZero a) (is-jsNegInf a) (and (is-jsInt a) (< ${PA} 0)) (and (is-jsFrac a) (< (fint a) 0))))`,
  `(define-fun signed ((minus Bool) (r ${JS_NUM})) ${JS_NUM} (ite (and minus (= r (jsInt 0))) jsNegZero r))`,
  `(define-fun ordLt ((a ${JS_NUM}) (b ${JS_NUM})) Bool (ite ${INT_BOTH} (< ${PA} ${PB}) (ite (is-jsInt a) (<= ${PA} (fint b)) (ite (is-jsInt b) (< (fint a) ${PB}) (or (< (fint a) (fint b)) (and (= (fint a) (fint b)) (< (fpart a) (fpart b))))))))`,
  `(define-fun ordLe ((a ${JS_NUM}) (b ${JS_NUM})) Bool (ite ${INT_BOTH} (<= ${PA} ${PB}) (ite (is-jsInt a) (<= ${PA} (fint b)) (ite (is-jsInt b) (< (fint a) ${PB}) (or (< (fint a) (fint b)) (and (= (fint a) (fint b)) (<= (fpart a) (fpart b))))))))`,
  `(define-fun isInf ((a ${JS_NUM})) Bool (or (is-jsPosInf a) (is-jsNegInf a)))`,
  `(define-fun isZero ((a ${JS_NUM})) Bool (or (is-jsNegZero a) (and (is-jsInt a) (= (payload a) 0))))`,
  `(define-fun isPos ((a ${JS_NUM})) Bool (or (is-jsPosInf a) (and (is-jsInt a) (> (payload a) 0))))`,
  `(define-fun numTruthy ((a ${JS_NUM})) Bool (not (or (is-jsNaN a) (isZero a))))`,
  // -a: int negates (the two zeros swap), infinities swap, NaN stays; a
  // fraction's negation is exact (binary64 negation is): −(k + f) is
  // (−k − 1) + (1 − f).
  `(define-fun numNeg ((a ${JS_NUM})) ${JS_NUM} (ite (is-jsInt a) (signed true (jsInt (- ${PA}))) (ite (is-jsNegZero a) (jsInt 0) (ite (is-jsPosInf a) jsNegInf (ite (is-jsNegInf a) jsPosInf (ite (is-jsFrac a) (jsFrac (- (- (fint a)) 1) (- 1.0 (fpart a))) a))))))`,
  // a + b (spec 006 §3): unsafe int operand/result → unsafeNumber; a
  // remaining case with a fraction → nonIntegral.
  `(define-fun addFailPlain ((a ${JS_NUM}) (b ${JS_NUM})) Bool (and (not ${NAN_EITHER}) (ite ${INT_BOTH} (not (and (safeInt ${PA}) (safeInt ${PB}) (safeInt (+ ${PA} ${PB})))) (and (not (isInf a)) (not (isInf b))))))`,
  `(define-fun addFail ((a ${JS_NUM}) (b ${JS_NUM})) Bool (addFailPlain (plain a) (plain b)))`,
  `(define-fun numAddPlain ((a ${JS_NUM}) (b ${JS_NUM}) (h ${JS_NUM})) ${JS_NUM} (ite (addFail a b) h (ite ${NAN_EITHER} jsNaN (ite ${INT_BOTH} (jsInt (+ ${PA} ${PB})) (ite (or (and (is-jsPosInf a) (is-jsNegInf b)) (and (is-jsNegInf a) (is-jsPosInf b))) jsNaN (ite (isInf a) a b))))))`,
  // Only −0 + −0 is −0.
  `(define-fun numAdd ((a ${JS_NUM}) (b ${JS_NUM}) (h ${JS_NUM})) ${JS_NUM} (ite (and (is-jsNegZero a) (is-jsNegZero b)) jsNegZero (numAddPlain (plain a) (plain b) h)))`,
  // a * b.
  `(define-fun mulFailPlain ((a ${JS_NUM}) (b ${JS_NUM})) Bool (and (not ${NAN_EITHER}) (ite ${INT_BOTH} (not (and (safeInt ${PA}) (safeInt ${PB}) (safeInt (* ${PA} ${PB})))) (ite (or (isInf a) (isInf b)) (or (is-jsFrac a) (is-jsFrac b)) (not (or (isZero a) (isZero b)))))))`,
  `(define-fun mulFail ((a ${JS_NUM}) (b ${JS_NUM})) Bool (mulFailPlain (plain a) (plain b)))`,
  `(define-fun numMulPlain ((a ${JS_NUM}) (b ${JS_NUM})) ${JS_NUM} (ite ${NAN_EITHER} jsNaN (ite ${INT_BOTH} (jsInt (* ${PA} ${PB})) (ite (or (isInf a) (isInf b)) (ite (or (isZero a) (isZero b)) jsNaN (ite (= (isPos a) (isPos b)) jsPosInf jsNegInf)) (jsInt 0)))))`,
  `(define-fun numMul ((a ${JS_NUM}) (b ${JS_NUM}) (h ${JS_NUM})) ${JS_NUM} (ite (mulFail a b) h (signed ${SIGNS_DIFFER} (numMulPlain (plain a) (plain b)))))`,
  // Floor of the quotient of two ints (SMT-LIB div is Euclidean).
  `(define-fun idivFloor ((i Int) (j Int)) Int (ite (> j 0) (div i j) (div (- i) (- j))))`,
  // a / b: a non-divisible safe quotient is a fraction: the rounded quotient
  // has the floor of a / b and a part f in (0, 1) (a havoc Real, see
  // Encoder.numArith); a value over a zero is NaN for a zero, else the
  // infinity with the product of the signs.
  `(define-fun divFailPlain ((a ${JS_NUM}) (b ${JS_NUM})) Bool (and (not ${NAN_EITHER}) (ite ${INT_BOTH} (or (not (safeInt ${PA})) (not (safeInt ${PB}))) (not (or (and (isInf a) (isInf b)) (and (isInf a) (is-jsInt b)) (and (is-jsInt a) (isInf b)))))))`,
  `(define-fun divFail ((a ${JS_NUM}) (b ${JS_NUM})) Bool (divFailPlain (plain a) (plain b)))`,
  `(define-fun divFrac ((a ${JS_NUM}) (b ${JS_NUM})) Bool (and ${INT_BOTH} (not (divFail a b)) (not (= ${PB} 0)) (not (= (mod ${PA} ${PB}) 0))))`,
  `(define-fun infinite ((minus Bool)) ${JS_NUM} (ite minus jsNegInf jsPosInf))`,
  `(define-fun numDivPlain ((a ${JS_NUM}) (b ${JS_NUM}) (f Real) (minus Bool)) ${JS_NUM} (ite ${NAN_EITHER} jsNaN (ite ${INT_BOTH} (ite (= ${PB} 0) (ite (= ${PA} 0) jsNaN (infinite minus)) (ite (= (mod ${PA} ${PB}) 0) (jsInt (div ${PA} ${PB})) (jsFrac (idivFloor ${PA} ${PB}) f))) (ite (and (isInf a) (isInf b)) jsNaN (ite (isInf a) (infinite minus) (jsInt 0))))))`,
  `(define-fun numDiv ((a ${JS_NUM}) (b ${JS_NUM}) (h ${JS_NUM}) (f Real)) ${JS_NUM} (ite (divFail a b) h (signed ${SIGNS_DIFFER} (numDivPlain (plain a) (plain b) f ${SIGNS_DIFFER}))))`,
  // a % b: ECMAScript remainder truncates (Int.tmod); x % 0 is NaN for every x;
  // a finite x % ±Infinity is x itself, fractions included (exact).
  `(define-fun tmod ((i Int) (j Int)) Int (ite (>= i 0) (mod i (abs j)) (- (mod (- i) (abs j)))))`,
  `(define-fun modFail ((a ${JS_NUM}) (b ${JS_NUM})) Bool (and (not ${NAN_EITHER}) (not (isZero b)) (not (isInf a)) (not (isInf b)) (or (is-jsFrac a) (is-jsFrac b))))`,
  `(define-fun numMod ((a ${JS_NUM}) (b ${JS_NUM}) (h ${JS_NUM})) ${JS_NUM} (ite (modFail a b) h (ite (or ${NAN_EITHER} (isZero b) (isInf a)) jsNaN (ite (isInf b) a (signed (isNeg a) (jsInt (tmod (payload (plain a)) ${PB})))))))`,
  // Math.floor(a / b) recognized as floor division (spec 006 §3.1): exact
  // for safe ints; every other case is havoc.
  `(define-fun floorDivFail ((a ${JS_NUM}) (b ${JS_NUM})) Bool (not (and (is-jsInt (plain a)) (is-jsInt (plain b)) (safeInt (payload (plain a))) (safeInt (payload (plain b))))))`,
  `(define-fun numFloorDiv ((a ${JS_NUM}) (b ${JS_NUM}) (h ${JS_NUM})) ${JS_NUM} (ite (floorDivFail a b) h (ite (isZero b) (ite (isZero a) jsNaN (infinite ${SIGNS_DIFFER})) (signed ${SIGNS_DIFFER} (jsInt (idivFloor (payload (plain a)) ${PB}))))))`,
  // Math.floor/ceil/trunc/round of one number (spec 006 §3.1): an integer
  // (unsafe ones included: every binary64 value that large is integral),
  // NaN and the infinities are fixpoints; a fraction k + f rounds exactly
  // (T-PS-17): floor k, ceil k + 1, trunc towards zero, round k + 1 when
  // f >= 1/2 (ties up). A zero from a negative fraction is −0
  // (Math.ceil(-0.5)).
  `(define-fun numFloor ((a ${JS_NUM})) ${JS_NUM} (ite (is-jsFrac a) (jsInt (fint a)) a))`,
  `(define-fun numCeil ((a ${JS_NUM})) ${JS_NUM} (ite (is-jsFrac a) (signed (isNeg a) (jsInt (+ (fint a) 1))) a))`,
  `(define-fun numTrunc ((a ${JS_NUM})) ${JS_NUM} (ite (is-jsFrac a) (signed (isNeg a) (jsInt (ite (>= (fint a) 0) (fint a) (+ (fint a) 1)))) a))`,
  `(define-fun numRound ((a ${JS_NUM})) ${JS_NUM} (ite (is-jsFrac a) (signed (isNeg a) (jsInt (ite (>= (fpart a) 0.5) (+ (fint a) 1) (fint a)))) a))`,
  // Math.abs: exact on every value, as the negation is. It takes the sign of a zero away.
  `(define-fun numAbs ((a ${JS_NUM})) ${JS_NUM} (ite (isNeg a) (numNeg a) a))`,
  // Ordering (spec 006 §4): NaN is unordered, infinities are ordered. A
  // fraction against an int or a different fraction (the nonIntegral rows)
  // compares the exact values (ordLt/ordLe): on these rows both operands
  // are finite and not NaN, where JavaScript's order is the real order
  // (T-PS-17).
  `(define-fun cmpFail ((a ${JS_NUM}) (b ${JS_NUM})) Bool (and (not ${NAN_EITHER}) (not (isInf a)) (not (isInf b)) (or (is-jsFrac a) (is-jsFrac b)) (not ${SAME_FRAC})))`,
  `(define-fun numLtPlain ((a ${JS_NUM}) (b ${JS_NUM})) Bool (ite (cmpFail a b) (ordLt a b) (ite ${NAN_EITHER} false (ite ${INT_BOTH} (< ${PA} ${PB}) (ite ${SAME_FRAC} false (ite (is-jsNegInf a) (not (is-jsNegInf b)) (ite (is-jsPosInf a) false (is-jsPosInf b))))))))`,
  `(define-fun numLt ((a ${JS_NUM}) (b ${JS_NUM})) Bool (numLtPlain (plain a) (plain b)))`,
  `(define-fun numLePlain ((a ${JS_NUM}) (b ${JS_NUM})) Bool (ite (cmpFail a b) (ordLe a b) (ite ${NAN_EITHER} false (ite ${INT_BOTH} (<= ${PA} ${PB}) (ite ${SAME_FRAC} true (ite (is-jsNegInf a) true (is-jsPosInf b)))))))`,
  `(define-fun numLe ((a ${JS_NUM}) (b ${JS_NUM})) Bool (numLePlain (plain a) (plain b)))`,
  // Strict equality: NaN equals nothing; a fraction equals exactly the
  // fractions of the same value.
  `(define-fun numEqPlain ((a ${JS_NUM}) (b ${JS_NUM})) Bool (ite ${NAN_EITHER} false (ite ${INT_BOTH} (= ${PA} ${PB}) (= a b))))`,
  `(define-fun numEq ((a ${JS_NUM}) (b ${JS_NUM})) Bool (numEqPlain (plain a) (plain b)))`,
].join("\n")

export interface RecordDecl {
  readonly id: string
  readonly name: string
  /** The datatype sort symbol. */
  readonly sort: string
  /** The field names, in declaration order, with their sorts. */
  readonly fields: readonly { readonly name: string; readonly sort: string }[]
  /** The properties every value of the record has with one value: the datatype has no selector for them (EL-COMP-018). */
  readonly constants: ReadonlyMap<string, string | boolean>
}

/** SMT sort text of a TSIR type, or undefined when the type is outside the
 * encoded subset (options, unions, maps, functions, bigint, …). */
export function sortFor(
  type: TsirType,
  records: Pick<ReadonlyMap<string, RecordDecl>, "get">,
  types: TypeTable,
): string | undefined {
  const resolved = types.resolve(type)
  // An unknown id or an alias cycle is unsupported, not an error.
  if (resolved.k === "unresolved") return undefined
  if (resolved.k === "decl") return records.get(resolved.ty.decl)?.sort
  const ty = resolved.ty
  switch (ty.k) {
    case "num":
      return JS_NUM
    case "str":
      return STR
    case "bool":
      return BOOL
    case "lit":
      if (typeof ty.value === "number") return JS_NUM
      if (typeof ty.value === "string") return STR
      return BOOL
    case "array": {
      const elem = sortFor(ty.elem, records, types)
      return elem === undefined ? undefined : `(Seq ${elem})`
    }
    default:
      return undefined
  }
}

/** The most records one value of a declared record may be made of (T-P6-448). The solver writes a datatype out for each path to it, in the
 * 2 GiB of its instance. Measured with declarations alone, down to a field of `Int`: 64.6 million records (17 levels of three) take 2.2 GB, and
 * 67.1 million (26 levels of two) end in "Cannot enlarge memory arrays". The limit is what failed, less one. With fields that are numbers it
 * ends so from 16.8 million on; that query is `unknown` with the solver's error, as before. */
export const RECORD_TREE_LIMIT = 2 ** 26 - 2

/** The encodable record declarations of a module, in dependency order. A
 * record with an optional field, a field of an unencodable type, a
 * recursive shape or more than {@link RECORD_TREE_LIMIT} records in a value
 * is left out; values of that type are unsupported. */
export function recordDeclsOf(tsir: TsirModule): ReadonlyMap<string, RecordDecl> {
  const map = new Map<string, RecordDecl>()
  const types = programTypeTable([tsir])
  /** By the sort: the records in a value of it. The solver's smallest list is empty. */
  const sizes = new Map<string, number>()
  // Each is tried again when a record it asks for has its declaration (T-P6-536).
  settleFacts<TsirTypeDecl, string>(tsir.types, (decl, reads) => {
    if (decl.k !== "record" || map.has(decl.id) || decl.fields.some((field) => field.optional)) return []
    const known = { get: (id: string) => (reads(id), map.get(id)) }
    const fields: { name: string; sort: string }[] = []
    for (const field of decl.fields) {
      const sort = sortFor(field.type, known, types)
      if (sort === undefined) return []
      fields.push({ name: field.name, sort })
    }
    const sort = recordSortSymbol(decl.id)
    const size = fields.reduce((sum, field) => sum + (sizes.get(field.sort) ?? 0), 1)
    if (size > RECORD_TREE_LIMIT) return []
    sizes.set(sort, size)
    map.set(decl.id, { id: decl.id, name: decl.name, sort, fields, constants: new Map(decl.constants?.map(({ name, value }) => [name, value])) })
    return [decl.id]
  })
  return map
}

/** The datatype selector of one record field (names.ts: injective in the
 * record's declaration id and the field name). */
export function selectorOf(record: RecordDecl, field: string): string {
  return selectorSymbol(record.id, field)
}

/** The datatypes of the records that `text`, the rest of a query, has a value of, and those their fields need. A
 * value is a declared constant, a field of one or a new value of the same sort: a clause has no object literal. The others stay out: the solver
 * builds each one before it asks anything, so one large record took the answer from every function of its module (T-P6-448). */
function recordDeclsText(records: ReadonlyMap<string, RecordDecl>, text: string): string {
  const named = new Set(text.match(/\|[^|]*\|/g))
  const lines: string[] = []
  // From the last one on: a record stands behind those that its fields are of.
  for (const decl of [...records.values()].reverse()) {
    if (!named.has(decl.sort)) continue
    for (const field of decl.fields) for (const symbol of field.sort.match(/\|[^|]*\|/g) ?? []) named.add(symbol)
    const fields = decl.fields.map((field) => `(${selectorOf(decl, field.name)} ${field.sort})`).join(" ")
    lines.push(`(declare-datatypes ((${decl.sort} 0)) (((${recordCtorSymbol(decl.id)} ${fields}))))`)
  }
  return lines.reverse().join("\n")
}

/** The SMT symbol of the parameter or local with TSIR id `id`: a quoted
 * symbol, injective in `id` and disjoint from every symbol the encoder
 * chooses itself (names.ts, T-PS-16). */
export function smtName(id: string): string {
  return localSymbol(id)
}

/** What a fresh constant is named after: one of the encoder's own bases
 * (a simple symbol `<base>_<n>`), or a program local (`localCopySymbol`). */
type FreshBase = "g" | "iter" | { readonly local: string }

/** An SMT integer numeral (SMT-LIB has no negative literals). */
function intLit(value: bigint): string {
  return value < 0n ? `(- ${String(-value)})` : String(value)
}

/** A finite binary64 number as an exact dyadic rational m / 2^k (k ≥ 0):
 * every such number is one. `0.1` is 3602879701896397 / 2^55, not 1/10. */
function dyadic(value: number): { readonly m: bigint; readonly k: number } {
  if (!Number.isFinite(value)) throw new Error(`dyadic: ${value} is not finite`)
  let scaled = value
  let k = 0
  // Doubling is exact: no overflow (a non-integral double is below 2^52 in
  // magnitude, and an integral one needs no doubling).
  while (!Number.isInteger(scaled)) {
    scaled *= 2
    k += 1
  }
  return { m: BigInt(scaled), k }
}

function realTerm(m: bigint, k: number): string {
  const magnitude = k === 0 ? `${m < 0n ? -m : m}.0` : `(/ ${m < 0n ? -m : m}.0 ${2n ** BigInt(k)}.0)`
  return m < 0n ? `(- ${magnitude})` : magnitude
}

/** The exact value of a finite binary64 number as an SMT Real term. */
export function exactReal(value: number): string {
  const { m, k } = dyadic(value)
  return realTerm(m, k)
}

/** A fraction literal as the model's `(jsFrac k f)`: its floor k and its
 * part f = value − k in (0, 1), both exact (T-PS-17). The part is computed
 * over the rationals: in binary64, `-0.1 - Math.floor(-0.1)` rounds (0.9 has
 * a coarser ulp than 0.1). */
export function fractionTerm(value: number): string {
  if (!Number.isFinite(value) || Number.isInteger(value)) throw new Error(`fractionTerm: ${value} is not a fraction`)
  const { m, k } = dyadic(value)
  const scale = 2n ** BigInt(k)
  // Floor division of m by 2^k (BigInt division truncates towards zero).
  const floor = m >= 0n ? m / scale : -((-m + scale - 1n) / scale)
  return `(jsFrac ${intLit(floor)} ${realTerm(m - floor * scale, k)})`
}

interface Val {
  readonly t: string
  /** The sort; "" marks a binding outside the encoded subset. */
  readonly s: string
}
type Env = ReadonlyMap<string, Val>
interface Path {
  readonly g: string
  readonly env: Env
}
interface Jump {
  readonly label: string | null
  readonly path: Path
}
interface Flow {
  readonly normal: Path | null
  readonly breaks: readonly Jump[]
  readonly continues: readonly Jump[]
}

const OPAQUE: Val = { t: "jsNaN", s: "" }

function and(...terms: readonly string[]): string {
  return andAll(terms)
}

/** `and` of a list (an input-sized list is never spread into a call: T-CHK-16). */
function andAll(terms: readonly string[]): string {
  const parts = terms.filter((term) => term !== "true")
  if (parts.includes("false")) return "false"
  if (parts.length === 0) return "true"
  if (parts.length === 1) return parts[0]!
  return `(and ${parts.join(" ")})`
}

function or(...terms: readonly string[]): string {
  return orAll(terms)
}

/** `or` of a list (an input-sized list is never spread into a call: T-CHK-16). */
function orAll(terms: readonly string[]): string {
  const parts = terms.filter((term) => term !== "false")
  if (parts.includes("true")) return "true"
  if (parts.length === 0) return "false"
  if (parts.length === 1) return parts[0]!
  return `(or ${parts.join(" ")})`
}

function not(term: string): string {
  if (term === "true") return "false"
  if (term === "false") return "true"
  return `(not ${term})`
}

/** Encode one TSIR function bounded to depth N as an SMT-LIB 2 script. The
 * optional specs are lowered in the same context (so a spec's operator
 * havoc and fraction identities share the body's memo). */
export function encodeFunction(
  tsir: TsirModule,
  fnName: string,
  depth: number,
  specs?: EncodeSpecs,
  declared: DeclaredValues = new Map(),
  maker?: TsirFunction,
): EncodeResult {
  const fn = tsir.functions.find((f) => f.name === fnName)
  if (fn === undefined) throw new Error(`encode: function ${fnName} not found`)
  return new Encoder(tsir, depth, declared).run(fn, specs, maker)
}

/** `maker` with the inputs of a query that starts with its call (T-P6-782): a parameter of it can have the name of one of the member that is called next. */
export const askedOf = (maker: TsirFunction): TsirFunction => ({ ...maker, params: maker.params.map((param) => ({ ...param, id: `l:new ${param.id}` as typeof param.id })) })

class Encoder {
  private readonly declarations: string[] = []
  private readonly assertions: string[] = []
  private readonly unsupported: string[] = []
  private readonly escapes: string[] = []
  private readonly escapeTerms: string[] = []
  private readonly failTerms: string[] = []
  private readonly memo = new Map<string, string>()
  private readonly havocFns = new Set<string>()
  private readonly records: ReadonlyMap<string, RecordDecl>
  private readonly types: TypeTable
  private readonly tsir: TsirModule
  private readonly depth: number
  /** S: the length bound of a top-level string input (stringBound; arrays keep `depth`). */
  private stringBound: number
  /** Every flow site of the function body by its value node (T-FLOW-09), for the encoded-sort check in `expr`. */
  private readonly sitesOf = new Map<TsirExpr, readonly FlowSite[]>()
  /** `rule@path` of the sites already reported: one entry per site, whichever check finds it first. */
  private readonly reportedSites = new Set<string>()
  private resultSort = ""
  /** While the constructor is encoded that makes the object (T-P6-782): the constant of the object, and the guards of the paths that return one. */
  private making: { readonly object: string; readonly sort: string; readonly returned: string[] } | undefined
  private counter = 0
  /** Number inputs, and those already read (see `expr`, case "var"). */
  private readonly numInputs = new Set<string>()
  private readonly readInputs = new Set<string>()
  /** Well-formedness facts of each input, asserted at its first read. */
  private readonly inputFacts = new Map<string, readonly string[]>()

  /** What the declared types have where the TSIR has a wider type (T-P6-678). */
  private readonly declared: DeclaredValues

  constructor(tsir: TsirModule, depth: number, declared: DeclaredValues) {
    this.declared = declared
    this.records = recordDeclsOf(tsir)
    this.types = programTypeTable([tsir])
    this.tsir = tsir
    this.depth = depth
    this.stringBound = depth
  }

  run(fn: TsirFunction, specs: EncodeSpecs | undefined, maker?: TsirFunction): EncodeResult {
    const strings = [stringBound(fn, specs, this.depth, this.types, this.declared), ...(maker === undefined ? [] : [stringBound(maker, maker.specs ?? undefined, this.depth, this.types, this.declared)])]
    this.stringBound = strings.reduce((most, { bound }) => Math.max(most, bound), 0)
    for (const reason of strings.flatMap(({ reasons }) => reasons)) this.reportUnsupported(reason)
    const env = new Map<string, Val>()
    for (const [i, param] of fn.params.entries()) env.set(param.id, this.declareParam(param.id, param.type, { owner: fn.id, path: [i] }))
    this.resultSort = this.sortOf(fn.result) ?? ""
    this.declarations.push(`(declare-const result ${this.resultSort === "" ? JS_NUM : this.resultSort})`)
    this.declarations.push("(declare-const bound-exceeded Bool)")
    this.assertions.push("(assert (not bound-exceeded))")
    const requires: string[] = maker === undefined ? [] : [...this.make(maker, env.get(fn.params[0]!.id)!)]
    this.checkFlowSorts(fn)
    this.execBlock(fn.body, { g: "true", env })

    const ensures: string[] = []
    if (specs !== undefined) {
      // Specs read the parameters' entry values and the reserved result.
      // The ids a spec may read are `bindings.ts`'s (parameters by id, `RESULT_LOCAL`).
      const resultVal: Val = { t: "result", s: this.resultSort }
      const specEnv = new Map<string, Val>()
      for (const id of specEnvironment(fn)) specEnv.set(id, id === RESULT_LOCAL ? resultVal : env.get(id)!)
      const path: Path = { g: "true", env: specEnv }
      for (const req of specs.requires) requires.push(this.truthy(this.expr(req, path), "requires"))
      for (const ens of specs.ensures) ensures.push(this.truthy(this.expr(ens, path), "ensures"))
    }

    this.declarations.push("(declare-const model-fail Bool)")
    this.assertions.push(`(assert (= model-fail ${orAll(this.failTerms)}))`)
    this.declarations.push("(declare-const model-escape Bool)")
    this.assertions.push(`(assert (= model-escape ${orAll(this.escapeTerms)}))`)
    if (this.unsupported.length > 0) this.assertions.push("(assert bound-exceeded)")
    const body = [...this.declarations, ...this.assertions]
    const script = [PRELUDE, recordDeclsText(this.records, body.join("\n")), ...body]
      .filter((part) => part !== "")
      .join("\n")
    return {
      script,
      params: fn.params.map((p) => p.name),
      unsupported: [...this.unsupported],
      requires,
      ensures,
      escapes: [...new Set(this.escapes)],
      mayFail: this.failTerms.length > 0,
    }
  }

  /** The call of `maker` that makes `object`, with new inputs for its arguments; its `requires` over them. Arguments for which it throws make no object. Where it only can fail in the model, a comparison with a fraction for one, Node says what it makes. */
  private make(maker: TsirFunction, object: Val): readonly string[] {
    if (object.s === "") this.reportUnsupported(`an object of ${maker.name}, whose type is outside the encoded subset`)
    const env = new Map<string, Val>()
    for (const [i, param] of askedOf(maker).params.entries()) env.set(maker.params[i]!.id, this.declareParam(param.id, param.type, { owner: maker.id, path: [i] }))
    const start: Path = { g: "true", env }
    this.checkFlowSorts(maker)
    const returned: string[] = []
    this.making = { object: object.t, sort: object.s, returned }
    this.execBlock(maker.body, start)
    this.making = undefined
    this.assertions.push(`(assert ${orAll(returned)})`)
    return (maker.specs?.requires ?? []).map((requires) => this.truthy(this.expr(requires, start), "requires"))
  }

  // --- declarations ---------------------------------------------------------

  private sortOf(type: TsirType): string | undefined {
    return sortFor(type, this.records, this.types)
  }

  /** Sort agreement at EVERY flow site of the body (T-FLOW-09, D-02): a value whose sort differs from the sort it
   * lands at is unsupported, whatever the position (`let`, `assign`, `return`, a record slot, an array item, a
   * logic or conditional operand, a call argument, a lambda result, a thrown value, a cast). A site with no sort
   * on either side is outside the encoded subset and is reported where its value is used, not here. Library
   * calls stay opaque (`NO_LIBRARY_FACTS`): their arguments are opaque sites, not `parameter` sites. The encoder has one
   * module: the arguments of a call into another land at no site it knows, and the call itself is unsupported (T-P6-700). */
  private checkFlowSorts(fn: TsirFunction): void {
    let flows: DeclFlows
    try {
      const own = programFlowContext([this.tsir], this.types)
      const signature = (callee: string): readonly TsirType[] | undefined => own.signature(callee) ?? (idModule(callee) === this.tsir.path ? undefined : [])
      flows = functionFlows(fn, { ...own, signature }, NO_LIBRARY_FACTS)
    } catch (error) {
      // An enumeration that cannot type the body: nothing is known about its flows, so no verdict (bound-exceeded).
      this.reportUnsupported(`flow enumeration failed: ${error instanceof Error ? error.message : String(error)}`)
      return
    }
    const byValue = new Map<TsirExpr, FlowSite[]>()
    for (const site of flows.sites) {
      byValue.set(site.value, [...(byValue.get(site.value) ?? []), site])
      this.checkSiteSort(site, this.sortOf(site.value.type))
    }
    for (const [value, sites] of byValue) this.sitesOf.set(value, sites)
  }

  /** Report a site whose value sort (`from`: the type's sort, or the term's actual sort) differs from its target's. */
  private checkSiteSort(site: FlowSite, from: string | undefined): void {
    const to = this.sortOf(site.to)
    if (from === undefined || from === "" || to === undefined || from === to) return
    const key = `${site.rule}@${site.path}`
    if (this.reportedSites.has(key)) return
    this.reportedSites.add(key)
    this.reportUnsupported(`flow ${site.rule} at ${site.path}: value sort ${from} differs from ${to}`)
  }

  private declareParam(id: string, type: TsirType, place: ValuePlace): Val {
    const sort = this.sortOf(type)
    const name = smtName(id)
    // An unencodable parameter is left undeclared; any read is unsupported.
    if (sort === undefined) return { t: name, s: "" }
    this.declarations.push(`(declare-const ${name} ${sort})`)
    // A top-level string input is bounded by S, an array input by N (spec 010 section 6, T-RUN-10).
    if (sort.startsWith("(Seq ")) this.assertions.push(`(assert (<= (seq.len ${name}) ${sort === STR ? this.stringBound : this.depth}))`)
    if (sort === JS_NUM) this.numInputs.add(name)
    // Every JavaScript input is well-formed (a fraction's part lies in
    // (0, 1), its floor inside [−2^52, 2^52)): true of every input, so
    // unguarded, and asserted at the first read like the model failure of
    // an unsafe input (an unread parameter stays unbound and is defaulted).
    const facts = [...this.wellFormed(name, sort, 0), ...this.ofDeclaredType(name, type, place, 0)]
    if (facts.length > 0) this.inputFacts.set(name, facts)
    if (type.k === "lit") {
      const lit = this.literal(type.value)
      if (lit !== undefined) this.assertions.push(`(assert ${ofValue(name, type.value, lit.t)})`)
    }
    return { t: name, s: sort }
  }

  /** The well-formedness facts of an input value of sort `sort`: its
   * numbers, the first N elements of its arrays, its records' fields. */
  private wellFormed(term: string, sort: string, nesting: number): readonly string[] {
    if (sort === JS_NUM) return [`(wf ${term})`]
    // Record declarations are acyclic (recordDeclsOf); the nesting cap only
    // bounds arrays of arrays.
    if (nesting > 4) return []
    const seq = /^\(Seq (.+)\)$/.exec(sort)
    if (seq !== null && sort !== STR) {
      const facts: string[] = []
      for (let i = 0; i < this.depth; i += 1) {
        const inner = this.wellFormed(`(seq.nth ${term} ${i})`, seq[1]!, nesting + 1)
        if (inner.length > 0) facts.push(`(=> (< ${i} (seq.len ${term})) ${andAll(inner)})`)
      }
      return facts
    }
    const record = [...this.records.values()].find((decl) => decl.sort === sort)
    if (record === undefined) return []
    return record.fields.flatMap((field) => this.wellFormed(`(${selectorOf(record, field.name)} ${term})`, field.sort, nesting + 1))
  }

  /** That the input `term` has values of its declared type only, where the TSIR has a wider one (T-P6-678). What the solver cannot be told is left out
   * (the text of a hole, a type that nobody can read): replay asks again. No false BOUNDED comes from it, since every value of the type is allowed. */
  private ofDeclaredType(term: string, type: TsirType, place: ValuePlace, nesting: number): readonly string[] {
    if (this.declared.size === 0 || nesting > 4) return []
    const sort = this.sortOf(type)
    const leaf = this.declared.get(valuePlaceKey(place))
    if (leaf?.k === "values") {
      const values = leaf.values.map((value) => ({ value, own: this.literal(value) }))
      return values.every(({ own }) => own?.s === sort) ? [orAll(values.map(({ value, own }) => ofValue(term, value, own!.t)))] : []
    }
    if (leaf?.k === "text" && sort === STR) {
      const [first, last] = [leaf.texts[0]!, leaf.texts.at(-1)!]
      const between = leaf.texts.slice(1, -1).filter((text) => text !== "")
      return [
        ...(first === "" ? [] : [`(seq.prefixof ${stringLiteral(first)} ${term})`]), ...(last === "" ? [] : [`(seq.suffixof ${stringLiteral(last)} ${term})`]),
        ...between.map((text) => `(seq.contains ${term} ${stringLiteral(text)})`), `(>= (seq.len ${term}) ${shortestOf(leaf)})`,
      ]
    }
    if (leaf !== undefined) return []
    if (type.k === "array") {
      return Array.from({ length: this.depth }, (_, i) => [i, this.ofDeclaredType(`(seq.nth ${term} ${i})`, type.elem, { ...place, path: [...place.path, "[]"] }, nesting + 1)] as const)
        .flatMap(([i, inner]) => (inner.length === 0 ? [] : [`(=> (< ${i} (seq.len ${term})) ${andAll(inner)})`]))
    }
    const decl = type.k === "ref" ? this.types.decl(type.decl) : undefined
    if (decl?.k === "alias") return this.ofDeclaredType(term, decl.target, { owner: decl.id, path: [] }, nesting + 1)
    const record = decl?.k === "record" ? this.records.get(decl.id) : undefined
    if (decl?.k !== "record" || record === undefined) return []
    return decl.fields.flatMap((field) => this.ofDeclaredType(`(${selectorOf(record, field.name)} ${term})`, field.type, { owner: decl.id, path: [field.name] }, nesting + 1))
  }

  private fresh(base: FreshBase, sort: string): string {
    this.counter += 1
    const name = typeof base === "string" ? `${base}_${this.counter}` : localCopySymbol(base.local, this.counter)
    this.declarations.push(`(declare-const ${name} ${sort})`)
    return name
  }

  /** A fresh constant defined as `term` (definitional: it cannot constrain
   * the inputs, so it is asserted unguarded). Atomic terms are reused. */
  private define(base: FreshBase, term: string, sort: string): string {
    if (/^[^\s()]+$/.test(term)) return term
    const name = this.fresh(base, sort)
    this.assertions.push(`(assert (= ${name} ${term}))`)
    return name
  }

  /** A guard term, named when composite so path conditions stay small. */
  private guard(term: string): string {
    if (term === "true" || term === "false") return term
    return this.define("g", term, BOOL)
  }

  /** The havoc value of a failing operator: an uninterpreted function of
   * the operands, declared once per operator. Congruence is sound because
   * the operands are JsNum *values* — a fraction carries its exact value, so
   * equal SMT values denote equal JavaScript values — and it keeps
   * `x + x === x + x` (and a result bound to `x` versus `x` itself) exact.
   * `facts` are asserted for this application only; a JsNum result is also
   * well-formed (every JavaScript result is). */
  private havoc(fn: string, args: readonly string[], sort: string, facts: (h: string) => readonly string[] = () => []): string {
    if (!this.havocFns.has(fn)) {
      this.havocFns.add(fn)
      this.declarations.push(`(declare-fun ${fn} (${args.map(() => JS_NUM).join(" ")}) ${sort})`)
    }
    const term = `(${fn} ${args.join(" ")})`
    // Structured key: terms contain quoted symbols (`|…|`), so a joined
    // string could spell two argument lists alike.
    const key = JSON.stringify(["havoc", fn, ...args])
    if (!this.memo.has(key)) {
      this.memo.set(key, term)
      for (const fact of facts(term)) this.assertions.push(`(assert ${fact})`)
      if (sort === JS_NUM) this.assertions.push(`(assert (wf ${term}))`)
    }
    return term
  }

  private reportUnsupported(detail: string): void {
    this.unsupported.push(detail)
  }

  private escape(guard: string, condition: string, reason: string): void {
    const term = and(guard, condition)
    if (term === "false") return
    this.escapes.push(reason)
    this.escapeTerms.push(term)
  }

  private fail(guard: string, condition: string): void {
    const term = and(guard, condition)
    if (term !== "false") this.failTerms.push(term)
  }

  // --- statements -----------------------------------------------------------

  /** Lower a block. A `let` is block-scoped: TSIR local ids are the source
   * names, so a declaration that shadows an outer local reuses its id, and
   * every path leaving the block (normally or by a jump) gets the outer
   * binding back — otherwise `let x = 5; if (c) { let x = 1 } return x`
   * would return 1 (a false BOUNDED; reviewer finding on T-PS-10).
   * `scoped: false` is for a loop's `init`, whose declarations live until
   * the loop ends (`execLoop` restores them). */
  private execBlock(statements: readonly TsirStmt[], start: Path, scoped = true): Flow {
    let current: Path | null = start
    const breaks: Jump[] = []
    const continues: Jump[] = []
    for (const statement of statements) {
      // Dead code: no path reaches the statement, so it constrains nothing.
      if (current === null || current.g === "false") {
        current = null
        break
      }
      const flow = this.exec(statement, current)
      pushAll(breaks, flow.breaks)
      pushAll(continues, flow.continues)
      current = flow.normal
    }
    const flow: Flow = { normal: current, breaks, continues }
    if (!scoped) return flow
    return this.leaveScope(flow, statements.flatMap((s) => (s.k === "let" ? [s.id] : [])), start.env)
  }

  /** Restore the outer bindings of `declared` (or drop them) on every path
   * of `flow`: the paths are leaving the scope that declared them. */
  private leaveScope(flow: Flow, declared: readonly string[], outer: Env): Flow {
    if (declared.length === 0) return flow
    const restore = (path: Path): Path => {
      const env = new Map(path.env)
      for (const id of declared) {
        const before = outer.get(id)
        if (before === undefined) env.delete(id)
        else env.set(id, before)
      }
      return { g: path.g, env }
    }
    return {
      normal: flow.normal === null ? null : restore(flow.normal),
      breaks: flow.breaks.map((jump) => ({ label: jump.label, path: restore(jump.path) })),
      continues: flow.continues.map((jump) => ({ label: jump.label, path: restore(jump.path) })),
    }
  }

  private exec(statement: TsirStmt, path: Path): Flow {
    const none: Flow = { normal: path, breaks: [], continues: [] }
    const ended: Flow = { normal: null, breaks: [], continues: [] }
    switch (statement.k) {
      case "let": {
        const declared = this.sortOf(statement.type)
        let value: Val
        if (statement.init === null) {
          value = declared === undefined ? OPAQUE : { t: this.fresh({ local: statement.id }, declared), s: declared }
        } else {
          value = this.expr(statement.init, path)
          if (value.s !== "") value = { t: this.define({ local: statement.id }, value.t, value.s), s: value.s }
        }
        const env = new Map(path.env)
        env.set(statement.id, value)
        return { ...none, normal: { g: path.g, env } }
      }
      case "assign": {
        if (statement.target.k !== "local") {
          // A write through a field or index place mutates a heap object that
          // other bindings may alias; the value-sorted model cannot follow it.
          this.reportUnsupported("write through a field/index place (heap mutation is outside the bounded model)")
          return none
        }
        const value = this.expr(statement.value, path)
        const env = new Map(path.env)
        env.set(statement.target.local, value.s === "" ? OPAQUE : { t: this.define({ local: statement.target.local }, value.t, value.s), s: value.s })
        return { ...none, normal: { g: path.g, env } }
      }
      case "expr":
        this.expr(statement.expr, path)
        return none
      case "return": {
        if (statement.value !== null) {
          const value = this.expr(statement.value, path)
          const [into, sort] = this.making === undefined ? ["result", this.resultSort] : [this.making.object, this.making.sort]
          if (value.s === "" || sort === "") {
            this.reportUnsupported("return of a value outside the encoded subset")
          } else if (value.s === sort) {
            this.assertions.push(`(assert (=> ${path.g} (= ${into} ${value.t})))`)
            this.making?.returned.push(path.g)
          }
          // A different sort is a flow entry (the `result` site, checked on the encoded term in `expr`): no equation is built.
        }
        return ended
      }
      case "if": {
        const cond = this.guard(this.truthy(this.expr(statement.cond, path), "if condition"))
        const thenFlow = this.execBlock(statement.then, { g: this.guard(and(path.g, cond)), env: path.env })
        const elseFlow = this.execBlock(statement.else, { g: this.guard(and(path.g, not(cond))), env: path.env })
        return {
          normal: this.merge([thenFlow.normal, elseFlow.normal]),
          breaks: [...thenFlow.breaks, ...elseFlow.breaks],
          continues: [...thenFlow.continues, ...elseFlow.continues],
        }
      }
      case "switch":
        return this.execSwitch(statement, path)
      case "loop":
        return this.execLoop(statement, path)
      case "forOf":
        return this.execForOf(statement, path)
      case "break":
        return { normal: null, breaks: [{ label: statement.label, path }], continues: [] }
      case "continue":
        return { normal: null, breaks: [], continues: [{ label: statement.label, path }] }
      case "throw":
        if (this.making === undefined) this.reportUnsupported("throw statement")
        return ended
      case "try":
        this.reportUnsupported("try statement")
        return none
      case "genBlock":
        this.reportUnsupported("genBlock statement")
        return none
      default:
        this.reportUnsupported("unknown statement form")
        return none
    }
  }

  /** Merge the paths that reach a join point. The guards of distinct
   * branches are mutually exclusive, so a binding's merged value is an
   * `ite` chain over the guards; bindings missing from a path were
   * block-scoped to the other branches and do not survive the join. */
  private merge(candidates: readonly (Path | null)[]): Path | null {
    const paths = candidates.filter((p): p is Path => p !== null && p.g !== "false")
    if (paths.length === 0) return null
    if (paths.length === 1) return paths[0]!
    const g = this.guard(orAll(paths.map((p) => p.g)))
    const env = new Map<string, Val>()
    for (const [name, first] of paths[0]!.env) {
      const values = paths.map((p) => p.env.get(name))
      if (values.some((v) => v === undefined)) continue
      const vals = values as Val[]
      if (vals.every((v) => v.t === first.t && v.s === first.s)) {
        env.set(name, first)
        continue
      }
      if (vals.some((v) => v.s === "" || v.s !== first.s)) {
        env.set(name, OPAQUE)
        continue
      }
      let term = vals[vals.length - 1]!.t
      for (let i = vals.length - 2; i >= 0; i -= 1) term = `(ite ${paths[i]!.g} ${vals[i]!.t} ${term})`
      env.set(name, { t: this.define({ local: name }, term, first.s), s: first.s })
    }
    return { g, env }
  }

  private targets(jump: Jump, label: string | null): boolean {
    return jump.label === null || jump.label === label
  }

  /** `for`/`while`/`do…while` unrolled to depth iterations. Each iteration
   * forks the live path on the condition; `break` paths join the exits,
   * `continue` paths join the update; a live path that still satisfies the
   * condition after the last iteration asserts bound-exceeded. */
  private execLoop(statement: Extract<TsirStmt, { k: "loop" }>, path: Path): Flow {
    // The init's declarations (`for (let i = …)`) are in scope for the whole
    // loop and leave scope with it.
    const declared = statement.init.flatMap((s) => (s.k === "let" ? [s.id] : []))
    return this.leaveScope(this.execLoopScoped(statement, path), declared, path.env)
  }

  private execLoopScoped(statement: Extract<TsirStmt, { k: "loop" }>, path: Path): Flow {
    const init = this.execBlock(statement.init, path, false)
    const outerBreaks: Jump[] = [...init.breaks]
    const outerContinues: Jump[] = [...init.continues]
    const exits: (Path | null)[] = []
    let current = init.normal
    const condition = (at: Path): string =>
      statement.cond === null ? "true" : this.guard(this.truthy(this.expr(statement.cond, at), "loop condition"))
    for (let index = 0; index < this.depth && current !== null; index += 1) {
      if (!(statement.kind === "doWhile" && index === 0)) {
        const c = condition(current)
        exits.push({ g: this.guard(and(current.g, not(c))), env: current.env })
        const entered: Path = { g: this.guard(and(current.g, c)), env: current.env }
        if (entered.g === "false") {
          current = null
          break
        }
        current = entered
      }
      const body = this.execBlock(statement.body, current)
      const continued: (Path | null)[] = [body.normal]
      for (const jump of body.breaks) {
        if (this.targets(jump, statement.label)) exits.push(jump.path)
        else outerBreaks.push(jump)
      }
      for (const jump of body.continues) {
        if (this.targets(jump, statement.label)) continued.push(jump.path)
        else outerContinues.push(jump)
      }
      const next = this.merge(continued)
      if (next === null) {
        current = null
        break
      }
      const update = this.execBlock(statement.update, next)
      pushAll(outerBreaks, update.breaks)
      pushAll(outerContinues, update.continues)
      current = update.normal
    }
    if (current !== null && current.g !== "false") {
      const c = condition(current)
      const still = and(current.g, c)
      if (still !== "false") this.assertions.push(`(assert (=> ${still} bound-exceeded))`)
      exits.push({ g: this.guard(and(current.g, not(c))), env: current.env })
    }
    return { normal: this.merge(exits), breaks: outerBreaks, continues: outerContinues }
  }

  /** `for…of` over an array unrolled to depth iterations: iteration k runs
   * only on paths where the array has more than k elements. */
  private execForOf(statement: Extract<TsirStmt, { k: "forOf" }>, path: Path): Flow {
    const iterable = this.expr(statement.iterable, path)
    const match = /^\(Seq (.+)\)$/.exec(iterable.s)
    if (iterable.s === "" || iterable.s === STR || match === null) {
      // Strings iterate by code point, not by UTF-16 unit.
      this.reportUnsupported("for…of over a value that is not an encoded array")
      return { normal: path, breaks: [], continues: [] }
    }
    const elementSort = match[1]!
    const seq = this.define("iter", iterable.t, iterable.s)
    const outerBreaks: Jump[] = []
    const outerContinues: Jump[] = []
    const exits: (Path | null)[] = []
    let current: Path | null = path
    for (let index = 0; index < this.depth && current !== null; index += 1) {
      const has = `(< ${index} (seq.len ${seq}))`
      exits.push({ g: this.guard(and(current.g, not(has))), env: current.env })
      const env = new Map(current.env)
      const element = this.define({ local: statement.binding }, `(seq.nth ${seq} ${index})`, elementSort)
      env.set(statement.binding, { t: element, s: elementSort })
      const entered = this.guard(and(current.g, has))
      if (elementSort === JS_NUM) this.fail(entered, unrepresentable(element))
      const body = this.execBlock(statement.body, { g: entered, env })
      const continued: (Path | null)[] = [body.normal]
      for (const jump of body.breaks) {
        if (this.targets(jump, statement.label)) exits.push(jump.path)
        else outerBreaks.push(jump)
      }
      for (const jump of body.continues) {
        if (this.targets(jump, statement.label)) continued.push(jump.path)
        else outerContinues.push(jump)
      }
      current = this.merge(continued)
    }
    if (current !== null && current.g !== "false") {
      const more = `(< ${this.depth} (seq.len ${seq}))`
      this.assertions.push(`(assert (=> ${and(current.g, more)} bound-exceeded))`)
      exits.push({ g: this.guard(and(current.g, not(more))), env: current.env })
    }
    // The loop binding is scoped to the loop: it may shadow an outer local.
    return this.leaveScope({ normal: this.merge(exits), breaks: outerBreaks, continues: outerContinues }, [statement.binding], path.env)
  }

  /** `switch` with literal cases (no fall-through: a TSIR invariant): cases
   * match in order by strict equality; an unlabeled `break` inside a case
   * leaves the switch, as in JavaScript. */
  private execSwitch(statement: Extract<TsirStmt, { k: "switch" }>, path: Path): Flow {
    const scrutinee = this.expr(statement.scrutinee, path)
    const exits: (Path | null)[] = []
    const outerBreaks: Jump[] = []
    const outerContinues: Jump[] = []
    let remaining = path.g
    const runCase = (body: readonly TsirStmt[], g: string): void => {
      const flow = this.execBlock(body, { g, env: path.env })
      exits.push(flow.normal)
      for (const jump of flow.breaks) {
        if (jump.label === null) exits.push(jump.path)
        else outerBreaks.push(jump)
      }
      pushAll(outerContinues, flow.continues)
    }
    for (const kase of statement.cases) {
      const matches = kase.match.values.map((value) => {
        const lit = this.literal(value)
        if (lit === undefined) {
          this.reportUnsupported("switch case on null")
          return "false"
        }
        return this.strictEq(scrutinee, lit, remaining)
      })
      const m = this.guard(orAll(matches))
      runCase(kase.body, this.guard(and(remaining, m)))
      remaining = this.guard(and(remaining, not(m)))
    }
    if (statement.default === null) exits.push({ g: remaining, env: path.env })
    else runCase(statement.default, remaining)
    return { normal: this.merge(exits), breaks: outerBreaks, continues: outerContinues }
  }

  // --- expressions ----------------------------------------------------------

  private literal(value: string | number | boolean | null | { readonly bigint: string }): Val | undefined {
    if (value === null || typeof value === "object") return undefined
    if (typeof value === "boolean") return { t: value ? "true" : "false", s: BOOL }
    if (typeof value === "string") return { t: stringLiteral(value), s: STR }
    if (Number.isNaN(value)) return { t: "jsNaN", s: JS_NUM }
    if (value === Number.POSITIVE_INFINITY) return { t: "jsPosInf", s: JS_NUM }
    if (value === Number.NEGATIVE_INFINITY) return { t: "jsNegInf", s: JS_NUM }
    if (Object.is(value, -0)) return { t: "jsNegZero", s: JS_NUM }
    if (Number.isInteger(value)) return { t: `(jsInt ${intLit(BigInt(value))})`, s: JS_NUM }
    // A fractional literal is its exact binary64 value (T-PS-17): distinct
    // literals are distinct values, and a literal is ordered against every
    // integer (`-1 < -0.5 < 0`).
    return { t: fractionTerm(value), s: JS_NUM }
  }

  /** JavaScript truthiness of a value as a Bool term. */
  private truthy(value: Val, what: string): string {
    switch (value.s) {
      case BOOL:
        return value.t
      case JS_NUM:
        return `(numTruthy ${value.t})`
      case STR:
        return `(not (= (seq.len ${value.t}) 0))`
      case "":
        this.reportUnsupported(`${what} over a value outside the encoded subset`)
        return "false"
      default:
        // Arrays and records are objects: always truthy.
        return "true"
    }
  }

  private strictEq(l: Val, r: Val, guard: string): string {
    if (l.s === "" || r.s === "") {
      this.reportUnsupported("strict equality over a value outside the encoded subset")
      return "false"
    }
    if (l.s !== r.s) return "false" // values of different JavaScript types are never ===
    if (l.s === JS_NUM) return this.numCompare("eq", l.t, r.t, guard)
    if (l.s === BOOL || l.s === STR) return `(= ${l.t} ${r.t})`
    // Arrays and records compare by reference identity, which the
    // value-sorted model does not track.
    this.reportUnsupported("strict equality on objects (reference identity)")
    return "false"
  }

  /** `a < b`, `a <= b`, `a === b` (spec 006 §4). The rows with a fraction
   * (cmpFail) compare the exact values in the reals (T-PS-17): there both
   * operands are finite and not NaN, and JavaScript compares finite numbers
   * by their exact values, so the real order is the JavaScript order — total
   * and transitive, which the model now knows (`a < b && b < c && c <= a`
   * is unsat). NaN and the infinities never reach it: their rows are
   * decided exactly by the tables, and NaN stays unordered (`!(a < b)` is
   * not `b <= a`). */
  private numCompare(op: "lt" | "le" | "eq", a: string, b: string, guard: string): string {
    if (op === "eq" && a === b) return `(not (is-jsNaN ${a}))`
    // A comparison with a fraction is exact over the model's reals, but the
    // solver's real need not be a binary64 value, and which fractions it
    // makes equal (a quotient's value and a literal's) replay cannot
    // reproduce: `x === 1.5` became an "exact" counterexample decoded as
    // x = 0.5 (reviewer finding on T-PS-10). Such a comparison is a model
    // failure: the answer stays sound, only the exact tier stops trusting it.
    this.fail(guard, or(op === "eq" ? "false" : `(cmpFail ${a} ${b})`, `(and (is-jsFrac ${a}) (is-jsFrac ${b}))`))
    const fn = op === "lt" ? "numLt" : op === "le" ? "numLe" : "numEq"
    return `(${fn} ${a} ${b})`
  }

  /** `Math.floor/ceil/trunc/round(a)` (T-PS-15). Exact on integers, NaN and
   * the infinities; on a fraction the prelude rounds its exact value
   * (T-PS-17: `Math.floor(0.3) === 0`, `Math.round(-0.25)` is −0). A fraction operand is still a model failure: the
   * solver's real need not be a binary64 value replay can pass. */
  private numFunction(fn: NumFunction, a: string, guard: string): string {
    if (fn !== "numAbs") this.fail(guard, `(is-jsFrac ${a})`)
    return `(${fn} ${a})`
  }

  /** Arithmetic with the spec 006 failure rows as havoc. Every failing row
   * of +, −, ×, / and % has a non-NaN JavaScript outcome (the NaN rows are
   * decided exactly), so their havoc values exclude NaN. */
  private numArith(op: string, a: string, b: string, guard: string): string {
    const notNaN = (h: string): readonly string[] => [`(not (is-jsNaN ${h}))`]
    switch (op) {
      case "add":
      case "sub": {
        const rhs = op === "sub" ? `(numNeg ${b})` : b
        const h = this.havoc("hv_add", [a, rhs], JS_NUM, notNaN)
        this.fail(guard, `(addFail ${a} ${rhs})`)
        return `(numAdd ${a} ${rhs} ${h})`
      }
      case "mul": {
        const h = this.havoc("hv_mul", [a, b], JS_NUM, notNaN)
        this.fail(guard, `(mulFail ${a} ${b})`)
        return `(numMul ${a} ${b} ${h})`
      }
      case "div": {
        const h = this.havoc("hv_div", [a, b], JS_NUM, notNaN)
        this.fail(guard, `(divFail ${a} ${b})`)
        // A non-divisible quotient of safe ints is the rounded quotient, a
        // fraction strictly between the neighbouring integers of a / b: its
        // distance to them is at least 1/|b|, more than half an ulp of
        // |a / b| < 2^53 / |b|, and rounding is monotone. The prelude gives
        // it the floor of a / b; its part is this havoc Real in (0, 1).
        const f = this.havoc("hv_fdiv", [a, b], "Real", (f) => [`(=> (divFrac ${a} ${b}) (and (< 0.0 ${f}) (< ${f} 1.0)))`])
        return `(numDiv ${a} ${b} ${h} ${f})`
      }
      case "mod": {
        const h = this.havoc("hv_mod", [a, b], JS_NUM, notNaN)
        this.fail(guard, `(modFail ${a} ${b})`)
        return `(numMod ${a} ${b} ${h})`
      }
      case "floorDiv": {
        const h = this.havoc("hv_floorDiv", [a, b], JS_NUM)
        this.fail(guard, `(floorDivFail ${a} ${b})`)
        return `(numFloorDiv ${a} ${b} ${h})`
      }
      default:
        this.reportUnsupported(`numeric operator ${op}`)
        return "jsNaN"
    }
  }

  /** Lower one expression under the evaluation guard `path.g`. The guard of
   * a short-circuit or conditional operand narrows accordingly, so escapes
   * and model failures are recorded only where the operand is evaluated. */
  private expr(expr: TsirExpr, path: Path): Val {
    const val = this.exprValue(expr, path)
    // The encoded term's own sort at every site its value lands at (the type's sort was checked up front).
    for (const site of this.sitesOf.get(expr) ?? []) this.checkSiteSort(site, val.s)
    return val
  }

  private exprValue(expr: TsirExpr, path: Path): Val {
    switch (expr.k) {
      case "lit": {
        const lit = this.literal(expr.value)
        if (lit === undefined) {
          this.reportUnsupported(expr.value === null ? "null literal" : "bigint literal")
          return OPAQUE
        }
        return lit
      }
      case "var": {
        const ref = String(expr.ref)
        const bound = path.env.get(ref)
        if (bound === undefined) {
          this.reportUnsupported(`reference to ${ref} (not a parameter or local of the function)`)
          return OPAQUE
        }
        if (bound.s === "") {
          this.reportUnsupported(`read of ${ref}, whose type is outside the encoded subset`)
          return OPAQUE
        }
        // The Int payload is unbounded, so a num input may be an integer no
        // binary64 value represents (2^53 + 1): not a JavaScript input, so a
        // model that uses one is not exact (replay refuses to decode it).
        // Recorded at the first read, so an unused parameter stays out of
        // the script and replay defaults it (T-PS-11).
        if (!this.readInputs.has(bound.t)) {
          this.readInputs.add(bound.t)
          if (this.numInputs.has(bound.t)) this.fail("true", unrepresentable(bound.t))
          for (const fact of this.inputFacts.get(bound.t) ?? []) this.assertions.push(`(assert ${fact})`)
        }
        return bound
      }
      case "field": {
        const obj = this.expr(expr.obj, path)
        if (expr.optionalChain) {
          this.reportUnsupported("optional chaining")
          return OPAQUE
        }
        if (expr.name === "length" && (obj.s === STR || obj.s.startsWith("(Seq "))) {
          return { t: `(jsInt (seq.len ${obj.t}))`, s: JS_NUM }
        }
        const record = [...this.records.values()].find((decl) => decl.sort === obj.s)
        // Every value of the record has a constant of its type (EL-COMP-018), and the datatype leaves it out.
        const constant = record?.constants.get(expr.name)
        if (constant !== undefined) return this.literal(constant)!
        const field = record?.fields.find((f) => f.name === expr.name)
        if (record === undefined || field === undefined) {
          if (obj.s !== "") this.reportUnsupported(`field read .${expr.name} on a value that is not an encoded record`)
          return OPAQUE
        }
        const read = `(${selectorOf(record, expr.name)} ${obj.t})`
        // Record values come from the inputs (literals are unsupported): a
        // number field may hold an integer no binary64 value represents, as
        // an input number may (see case "var"); replay decodes records
        // (T-PS-15), so such a model is not exact.
        if (field.sort === JS_NUM) this.fail(path.g, unrepresentable(read))
        return { t: read, s: field.sort }
      }
      case "index": {
        const arr = this.expr(expr.arr, path)
        const index = this.expr(expr.index, path)
        const match = /^\(Seq (.+)\)$/.exec(arr.s)
        if (match === null || arr.s === STR || index.s !== JS_NUM) {
          this.reportUnsupported("index read on a value that is not an encoded array")
          return OPAQUE
        }
        const at = `(plain ${index.t})`
        const inBounds = `(and (is-jsInt ${at}) (<= 0 (payload ${at})) (< (payload ${at}) (seq.len ${arr.t})))`
        // Out of bounds, JavaScript yields `undefined`, which the element
        // sort cannot hold: a model escape, never a silently dropped path.
        this.escape(path.g, not(inBounds), "array read out of bounds (undefined)")
        const element = `(seq.nth ${arr.t} (payload ${at}))`
        if (match[1] === JS_NUM) this.fail(path.g, unrepresentable(element))
        return { t: element, s: match[1]! }
      }
      case "num": {
        const args = expr.args.map((arg) => this.expr(arg, path))
        const relation = expr.op === "lt" || expr.op === "le" || expr.op === "gt" || expr.op === "ge" || expr.op === "eq" || expr.op === "ne"
        if (args.some((arg) => arg.s !== JS_NUM)) {
          if (args.every((arg) => arg.s !== "")) this.reportUnsupported(`numeric operator ${expr.op} on non-number operands`)
          return relation ? { t: "false", s: BOOL } : OPAQUE
        }
        const a = args[0]?.t ?? "jsNaN"
        const b = args[1]?.t ?? "jsNaN"
        switch (expr.op) {
          case "neg":
            return { t: `(numNeg ${a})`, s: JS_NUM }
          case "lt":
            return { t: this.numCompare("lt", a, b, path.g), s: BOOL }
          case "le":
            return { t: this.numCompare("le", a, b, path.g), s: BOOL }
          case "gt":
            return { t: this.numCompare("lt", b, a, path.g), s: BOOL }
          case "ge":
            return { t: this.numCompare("le", b, a, path.g), s: BOOL }
          case "eq":
            return { t: this.numCompare("eq", a, b, path.g), s: BOOL }
          case "ne":
            return { t: not(this.numCompare("eq", a, b, path.g)), s: BOOL }
          default:
            return { t: this.numArith(expr.op, a, b, path.g), s: JS_NUM }
        }
      }
      case "strConcat": {
        const parts = expr.parts.map((part) => this.expr(part, path))
        if (parts.some((part) => part.s !== STR)) {
          this.reportUnsupported("string concatenation with a non-string part (number/boolean to string conversion)")
          return OPAQUE
        }
        if (parts.length === 0) return { t: stringLiteral(""), s: STR }
        if (parts.length === 1) return parts[0]!
        return { t: `(seq.++ ${parts.map((p) => p.t).join(" ")})`, s: STR }
      }
      case "rel":
        // T-P6-20 (`tsir/0.13`): `<`, `<=`, `>`, `>=` on two strings (UTF-16 code-unit order) or on a string and a number
        // (ECMA-262 IsLessThan: StringToNumber, then the number order). Neither is encoded: SMT-LIB `str.<` orders the
        // solver's characters, not JavaScript's code units, and StringToNumber has no term here. An explicit refusal.
        this.reportUnsupported("relational comparison on strings or on a string and a number (code-unit order and StringToNumber are not encoded)")
        return OPAQUE
      case "eq": {
        const l = this.expr(expr.l, path)
        const r = this.expr(expr.r, path)
        const eq = this.strictEq(l, r, path.g)
        return { t: expr.negate ? not(eq) : eq, s: BOOL }
      }
      case "logic": {
        if (expr.op === "nullish") {
          this.reportUnsupported("nullish coalescing")
          return OPAQUE
        }
        const l = this.expr(expr.l, path)
        const lt = this.guard(this.truthy(l, `${expr.op} operand`))
        // The right operand is evaluated only when the left does not decide.
        const rightGuard = this.guard(and(path.g, expr.op === "and" ? lt : not(lt)))
        const r = this.expr(expr.r, { g: rightGuard, env: path.env })
        if (l.s === BOOL && r.s === BOOL) {
          return { t: expr.op === "and" ? and(l.t, r.t) : or(l.t, r.t), s: BOOL }
        }
        if (l.s === "" || r.s === "" || l.s !== r.s) {
          this.reportUnsupported(`${expr.op} over operands of different or unencoded types`)
          return OPAQUE
        }
        // Value-returning && / ||: the operand that decides is the result.
        return { t: expr.op === "and" ? `(ite ${lt} ${r.t} ${l.t})` : `(ite ${lt} ${l.t} ${r.t})`, s: l.s }
      }
      case "not":
        return { t: not(this.truthy(this.expr(expr.arg, path), "negation")), s: BOOL }
      case "cond": {
        const test = this.guard(this.truthy(this.expr(expr.test, path), "conditional test"))
        const then = this.expr(expr.then, { g: this.guard(and(path.g, test)), env: path.env })
        const otherwise = this.expr(expr.else, { g: this.guard(and(path.g, not(test))), env: path.env })
        if (then.s === "" || otherwise.s === "") {
          this.reportUnsupported("conditional expression with an unencoded branch")
          return OPAQUE
        }
        if (then.s !== otherwise.s) {
          // The arms are `self` sites against the conditional's type: arms of one sort each, against a type with a sort,
          // are flow entries. Only when that type has no sort is there no site to say it, and no single `ite` term.
          if (this.sortOf(expr.type) === undefined) this.reportUnsupported("conditional expression with branches of different sorts and a type outside the encoded subset")
          return OPAQUE
        }
        return { t: `(ite ${test} ${then.t} ${otherwise.t})`, s: then.s }
      }
      case "assumeCast": {
        const arg = this.expr(expr.arg, path)
        const to = this.sortOf(expr.to)
        if (arg.s === "" || to === undefined) {
          this.reportUnsupported("type assertion outside the encoded subset")
          return OPAQUE
        }
        // The operand against the cast's type and against its asserted type are `self` / `castTo` sites (flow entries).
        if (arg.s !== to) return OPAQUE
        return arg
      }
      case "call":
        for (const arg of expr.args) this.expr(arg, path)
        this.reportUnsupported(`call to ${String(expr.callee)}`)
        return OPAQUE
      case "libCall": {
        const form = expr.form
        // `?? null`: a module that skipped the schema may hold an id outside `FormId`, which is none of them.
        const known = form === null ? null : NUM_FUNCTIONS[form] ?? null
        if (known !== null && expr.receiver === null && expr.args.length === 1) {
          const arg = this.expr(expr.args[0]!, path)
          if (arg.s === JS_NUM) return { t: this.numFunction(known, arg.t, path.g), s: JS_NUM }
          if (arg.s !== "") this.reportUnsupported(`library call ${String(expr.model)} on a non-number operand`)
          return OPAQUE
        }
        this.reportUnsupported(`library call ${String(expr.model)}`)
        return OPAQUE
      }
      case "extCall":
        this.reportUnsupported(`external call ${String(expr.ext)}`)
        return OPAQUE
      case "libConst":
        this.reportUnsupported(`library constant ${String(expr.model)}`)
        return OPAQUE
      case "typeTest":
        this.reportUnsupported(`type test ${expr.op}`)
        return OPAQUE
      case "object": {
        // Only in the constructor of a query that asks for its arguments: nothing is BOUNDED by that query, so no other answer changes.
        const record = this.making === undefined ? undefined : this.records.get(String(expr.decl))
        const values = record?.fields.map((field) => {
          const given = expr.fields.find(({ name }) => name === field.name)
          return given === undefined ? undefined : this.expr(given.value, path)
        })
        if (record === undefined || values === undefined || values.some((value, i) => value?.s !== record.fields[i]!.sort)) {
          this.reportUnsupported("object literal expression")
          return OPAQUE
        }
        const maker = recordCtorSymbol(record.id)
        return { t: values.length === 0 ? maker : `(${maker} ${values.map((value) => value!.t).join(" ")})`, s: record.sort }
      }
      case "spreadUpdate":
        this.reportUnsupported("spread update expression")
        return OPAQUE
      case "spreadMerge":
        this.reportUnsupported("multi-source spread expression")
        return OPAQUE
      case "array":
        this.reportUnsupported("array literal expression")
        return OPAQUE
      case "lambda":
        this.reportUnsupported("lambda expression")
        return OPAQUE
      case "yieldStar":
        this.reportUnsupported("yield* expression")
        return OPAQUE
      default:
        this.reportUnsupported("unknown expression form")
        return OPAQUE
    }
  }
}

/** Is `term` a value of the literal type of `value`, whose term is `own`? −0 has the type `0`. */
const ofValue = (term: string, value: unknown, own: string): string => (value === 0 ? `(isZero ${term})` : `(= ${term} ${own})`)

/** A JsNum term that is an unsafe integer (conservatively: every unsafe
 * integer, representable or not, since Int cannot express "a binary64
 * value" cheaply). */
function unrepresentable(term: string): string {
  return `(and (is-jsInt ${term}) (not (safeInt (payload ${term}))))`
}

function stringLiteral(text: string): string {
  const units: string[] = []
  for (let index = 0; index < text.length; index += 1) {
    units.push(`(seq.unit ((_ int2bv 16) ${text.charCodeAt(index)}))`)
  }
  if (units.length === 0) return `(as seq.empty ${STR})`
  if (units.length === 1) return units[0]!
  return `(seq.++ ${units.join(" ")})`
}
