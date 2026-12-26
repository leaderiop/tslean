import { UNKNOWN_TYPE, constantFlows, exprParts, fieldValueType, functionFlows, idName, indexedElementOf, isDateMember, isUnknownType, logicLeftFlows, programFlowContext, recordOf, walkExpr } from "@ts-lean/tsir"
import { BUILTIN_FLOW_FACTS, builtinConstant, declResolver } from "@ts-lean/tsir/builtins"
import type { FormId, TypeResolver } from "@ts-lean/tsir/builtins"
import type { DeclFlows, Place, ProgramFlowContext, TsirConst, TsirExpr, TsirFunction, TsirParam, TsirStmt, TsirType } from "@ts-lean/tsir"
import type { ProgramIndex } from "./program.ts"
import { conversion, declaredIndexKeepsOption, siteOf } from "./convert.ts"
import { checkedClaims, checksResult, consumedAt, namedType, namesCarrier, ofHeldKind, recordTags, tagOfPlace } from "./expr.ts"
import type { ConversionOverride } from "./expr.ts"
import { DEFAULT_LEAN_ROOT, leanNames } from "./lean-names.ts"
import type { LeanNames } from "./lean-names.ts"
import { utf8Length } from "./print.ts"
import { TranslatorRefusal } from "./refusal.ts"
import type { DeclarationScope } from "./scope.ts"
import { isNilType, isOptionType, leanType, readsCarrierElement, tupleOfType } from "./types.ts"
import { memberTagOf, typeofUnionOf } from "./typeof-unions.ts"
import { unionOf, variantOf } from "./unions.ts"
import { unknownExtractor } from "./unknown-match.ts"

/** The reference run of a module constant (T-OUT-17, C10.14).
 *
 * A constant whose initialiser needs bindings is emitted as `(Option.get (run) (by decide +kernel))` (T-OUT-15, T-P6-222):
 * Lean's kernel evaluates the `JsResult Empty` computation and the proof exists only when it completes with a value. A
 * computation that leaves the verified model (`1 - 0.2`: a non-integral operand; `2 ** 60` through a product: an unsafe
 * integer; `x / 0`), or that the kernel cannot finish (400 numbers put in a `Set`), makes the WHOLE module fail to elaborate, where
 * every other uncoverable constant is a located refusal. This module is the translator's own reference evaluation of the
 * initialiser, over the TSIR, with the numeric rows of `lean/TsLean/Num.lean` (EL-COMP-006) and the library rows of
 * `TsLean.Array` / `JsString` / `JsSet` / `JsMap` that the facade forms emit (`facade.ts`); it answers with a {@link Verdict}:
 *
 *  - `completes`: every operation it ran is inside the model and the kernel has the steps and the depth to finish it;
 *  - `fails`: the run reaches a model failure (a `failModel` row: `nonIntegral`, `unsafeNumber`, `signOfZero`,
 *    `unsupported`), a narrowing that cannot hold (`getDM` of an absent value), an uncaught `throw`, or it nests deeper than
 *    {@link DEPTH_BUDGET}, takes more steps than {@link WORK_BUDGET}, or more over texts than {@link TEXT_BUDGET}, or reads a text past {@link TEXT_LIMIT};
 *  - `undecided`: the run meets a form this evaluation has no row for. The caller refuses it as well: a constant is emitted
 *    only when it is PROVEN to complete;
 *  - `blocked`: the run reads a constant whose own run fails or is undecided (T-P6-209). When that constant is refused, so is
 *    this one (`TSL-E507`). When it is not, its initialiser is a pure term, emitted unchecked, whose value this evaluation
 *    cannot tell and Lean may not compute: the caller refuses the reader (`translation.ts#withUnprovenReads`).
 *
 * It decides whether to emit and never what is emitted: the value Lean holds is still the one Lean computes. A divergence
 * between this evaluation and Lean's therefore stays loud, never a different value: when this run says `completes` and Lean
 * disagrees, Lean's proof still fails (the pre-T-OUT-17 behaviour); when it says `fails` and Lean would have completed, the
 * constant is refused without need (`constant-initialiser-17.test.ts` holds the Node-vs-real-Lean rows of both sides).
 * The JavaScript semantics it follows for everything but the numeric and library rows are ECMA-262's, as the translation
 * claims (`expr.ts`, `stmt.ts`). */

export type Verdict =
  /** `work`: the steps the kernel takes ({@link WORK_BUDGET}); `text`: those of them over texts ({@link TEXT_BUDGET}); `depth`: how
   * deep it nests ({@link DEPTH_BUDGET}). */
  | { readonly k: "completes"; readonly depth: number; readonly work: number; readonly text: number }
  | { readonly k: "fails"; readonly why: string }
  | { readonly k: "undecided"; readonly why: string }
  /** `reads`: the constants on the path to the one that has no value, by id, the one read first; `why`: that one's reason. */
  | { readonly k: "blocked"; readonly reads: readonly string[]; readonly why: string }

/* ------------------------------------------------------------------ *
 * What Lean's kernel spends
 * ------------------------------------------------------------------ */

/* Lean rejects a proof for two resources, and neither is time: a slow or a loaded machine accepts what a fast one does.
 *
 * WORK. A declaration may take 200000 thousand heartbeats (`maxHeartbeats`), which count allocations. A step here is 0.26 thousand
 * of them. The kernel keeps what it evaluates, so time and memory follow them too, by about the same measure whatever the form: a
 * thousand steps are 0.1 to 0.15 s of processor and 10 MB (Lean 4.34.0, T-P6-227). Each cost below is an upper bound of what the
 * form takes, measured over DISTINCT elements: the kernel evaluates equal terms once, so a list with a period hides its cost.
 *
 * DEPTH. The kernel evaluates a value when something needs it, and only as far as that takes. It nests for each element of a list that
 * a callback builds (`map`: 4000 elements pass, 4500 are `(kernel) deep recursion detected`), and for each operation put off on a value
 * (`t = t.trim()` in a loop: 440 pass, 460 fail). It does not nest along a `for…of`, a `reduce`, a search or a chain of statements:
 * 16000 elements pass. Nor does it along a length: 250000 pass.
 *
 * An operation is PUT OFF on its operands unless it has to know them whole to answer ({@link SETTLED}): that it is monadic says nothing.
 * `t + 1` checks that `t`, `1` and their sum are safe integers, so the sum it answers is a number the kernel has. `Math.max(t, 1)`,
 * `Math.abs(t)`, `-t`, `t % 7` and `t < 1` look at the kind of number `t` is and answer a term that holds it. So each operation and each
 * form says how deep it nests on what it is given; none is settled but by the check in its definition. The depths are measured, each
 * in a loop that does the operation alone (`t = op(t)`) and in one that does it on another one put off (Lean 4.34.0, T-P6-227): the
 * number of iterations the kernel reaches, against the elements of a `map`.
 *
 * A module constant is a name, not its value: the kernel evaluates it where something needs it, so its own run nests at the bottom of
 * what its reader has put off on it, and the two depths add up ({@link Held.unread}), also through a constant that reads another. An
 * operation that LOOKS at the constant to go on (the kind of a number: `Math.abs(C)`, `C % 7`, `C < x`; a list it goes through: a
 * `for…of`, `C.map(f)`) has it evaluated there, and only what is put off on its value stays; `-C` does not look. Measured over
 * constants with a deep run read by each such form and by the others, and over chains of three constants (Lean 4.34.0, T-P6-227). */

/** The most steps one run may take: 130000 thousand heartbeats, 65 % of what Lean gives a declaration. The rest is for the
 * elaboration of the term, which its size bounds (`funs.ts#emitConstant`), and for the error of the costs. */
export const WORK_BUDGET = 500_000
/** One expression, statement, call or iteration of a loop. */
export const NODE_COST = 2
/** One monadic operation: a `JsNum` operation with its checks, a call, a library form. */
export const BIND_COST = 10
/** One element gone through: a length, an index, a copy of a list. */
export const ELEMENT_COST = 2
/** Two keys compared, beside the units they share ({@link KEY_COST}): two numbers (`JsKey.sameValueZeroM`), two texts or booleans. */
export const NUMBER_KEY_COST = 9
export const TEXT_KEY_COST = 7
/** An entry of a plain object: its key told from an array index. */
export const ENTRY_COST = 20
/** A digit of a number that is written as a text, and one of a text that is read as a number, beside {@link BYTE_COST}. */
export const DIGIT_COST = 5
export const PARSE_COST = 10
/** An argument of `Math.max` or `Math.min`. */
export const ARGUMENT_COST = 14
/** One comparison of a `sort()`: of two numbers, beside their digits, which are written each time; of two texts, and for each unit
 * they share. */
export const SORT_NUMBER_COST = 36
export const SORT_TEXT_COST = 16
export const SORT_UNIT_COST = 4
/** One pair of a `sort(compare)`, beside its call: the comparator is called on every ordered pair and the signs are checked to be an
 * order. An element of the list more makes each pair one step longer. */
export const SORT_PAIR_COST = 45
/** The elaboration of the term: one node of the initialiser, and, for its `n` monadic operations, each of which Lean elaborates
 * inside those before it, the square of `n`. */
export const TERM_COST = 60
export const TERM_BIND_COST = 2

/** The deepest a run may nest, in half elements of a `map`: 0.7 of the 8000 the kernel reaches. */
export const DEPTH_BUDGET = 5600
/** A call: Lean nests less, and the evaluation in this module is recursive as well. */
export const FRAME_DEPTH = 10
/** A nested block, or the branch of a short-circuit form. */
export const BLOCK_DEPTH = 5
/** An element of a list that is built behind the elements after it: `map`, `filter`, `sort()`, `JSON.stringify`. */
export const BUILD_DEPTH = 2
/** The depth of an operation that has to know its operands whole to answer, and answers a value the kernel has: nothing is put off on it. */
export const SETTLED = null
type Nesting = number | typeof SETTLED
/** An operation that answers the very value it is given, whole: `Math.floor(t)`, `String(s)`, a copy. */
export const KEEP_DEPTH = 1
/** The field of a record. */
export const FIELD_DEPTH = 2
/** An operation put off that joins, picks or passes on what it is given, unless a constant below says otherwise. */
export const DEFER_DEPTH = 5
/** A choice between two values, put off. */
export const BRANCH_DEPTH = 5
/** A test put off that goes through no text: for a nil, of two booleans, of the kind of a value. */
export const TEST_DEPTH = 4
/** An operation put off that goes through a text to answer: its length, its truth, a unit of it, its comparison with another, what
 * is cut from it, its JSON; or that compares the elements of a list, `sort()`. */
export const READ_DEPTH = 18
/** The size of a list, a map or a set; an element at an index, and the entries of an object
 * put in the order of its keys. */
export const LENGTH_DEPTH = 10
export const INDEX_DEPTH = 14
/** `slice`: the length of the list, its two bounds, and the elements between. */
export const SLICE_DEPTH = 30
/** An argument of `Math.max` or `Math.min` past the first. */
export const ARGUMENT_DEPTH = 8
/** An element of the list a `Map`, a `Set` or a plain object is built from, when its keys are texts or booleans: each is put after those
 * before it, a key that is there already included. A number key is compared by the call itself. */
export const SEED_DEPTH = 12

/** The depth of each `num` operation: `+`, `-`, `*`, `/` and `Math.floor(a / b)` check that their operands are safe integers; the others
 * look at the kind of each. */
const NUM_DEPTH: Readonly<Record<Extract<TsirExpr, { readonly k: "num" }>["op"], Nesting>> = {
  add: SETTLED, sub: SETTLED, mul: SETTLED, div: SETTLED, floorDiv: SETTLED,
  mod: 2, neg: 2, lt: 3, le: 3, gt: 3, ge: 3, eq: 3, ne: 5,
}
/** `Math.abs`, `Math.sign`, `Number.isInteger` and the other tests of the kind of a number. */
export const KIND_DEPTH = 7
/** The longest text a run may read, in bytes of its UTF-8 encoding. The kernel goes further, and no form that reads a text nests with
 * its length (8000 units pass in each, T-P6-227): what is left of the limit is the translator's (T-P6-236). No `maxRecDepth` is raised
 * in the emission: the kernel replay of the audit (`packages/cli/src/lean/kernel-audit.ts`) has the default one. */
export const TEXT_LIMIT = 1200
/** What the kernel's work on the texts of a run is counted in: steps along a list of code units, 0.26 thousand heartbeats each
 * (Lean 4.34.0, texts of varied characters: a repeated one is cheaper, since the kernel evaluates equal terms once, T-P6-222). A copy
 * of a unit, or its comparison in a search, is one step; a byte of a text read, decoded from a literal of up to `TEXT_PIECE` bytes
 * (`print.ts`) and gone through by the form that reads it, is {@link BYTE_COST}; a unit two keys share is {@link KEY_COST}. */
export const BYTE_COST = 40
export const KEY_COST = 2
/** The most steps one run may take over texts: those of 10000 bytes read. It is about 105 thousand heartbeats, half of the
 * `maxHeartbeats` (200000) Lean gives a declaration, past which it rejects it. */
export const TEXT_BUDGET = 10_000 * BYTE_COST

/** Test-only: the control of `constant-initialiser-17.test.ts`. With `enabled` false {@link checkConstant} answers
 * `completes` for everything, which is the emission before T-OUT-17: the test elaborates it in real Lean to prove every
 * refusal of the run is a computation Lean does fail, and every emission one it completes. Never set outside tests. */
export const reference = { enabled: true, depthBudget: DEPTH_BUDGET, workBudget: WORK_BUDGET, textLimit: TEXT_LIMIT, textBudget: TEXT_BUDGET }

/* ------------------------------------------------------------------ *
 * The numeric model (lean/TsLean/Num.lean, EL-COMP-006)
 * ------------------------------------------------------------------ */

/** A modelled `number`: `int` is an integral value (not restricted to safe integers), `frac` any finite non-integral value
 * with its value erased, `nan`, `pinf`, `ninf`. Both zeros are `int 0`. */
export type Num =
  | { readonly k: "int"; readonly v: bigint }
  | { readonly k: "frac" }
  | { readonly k: "nan" }
  | { readonly k: "pinf" }
  | { readonly k: "ninf" }

const FRAC: Num = { k: "frac" }
const NAN: Num = { k: "nan" }
const PINF: Num = { k: "pinf" }
const NINF: Num = { k: "ninf" }
const int = (v: bigint): Num => ({ k: "int", v })
const MAX_SAFE = 9007199254740991n
const safeInt = (i: bigint): boolean => i >= -MAX_SAFE && i <= MAX_SAFE

/** The number a JavaScript number literal is in the model (`print.ts#leanNumLiteral`). */
export function numberOf(value: number): Num {
  if (Number.isNaN(value)) return NAN
  if (value === Infinity) return PINF
  if (value === -Infinity) return NINF
  if (!Number.isInteger(value)) return FRAC
  return int(BigInt(value))
}

type ModelError = "unsafeNumber" | "nonIntegral" | "signOfZero" | "unsupported"

const REASON: Readonly<Record<ModelError, string>> = {
  unsafeNumber: "an integer beyond the safe range ±(2^53 - 1), where JavaScript would round",
  nonIntegral: "a non-integral number, whose value the model erases",
  signOfZero: "a division by zero, whose result depends on the sign of a zero the model folds",
  unsupported: "an operation the model does not support",
}

/** The reference evaluation leaves the model, or the run cannot finish (a verdict `fails`). */
class Fail extends Error {
  readonly why: string
  constructor(why: string) {
    super(why)
    this.why = why
  }
}

/** The reference evaluation has no row for a form (a verdict `undecided`). */
class Undecided extends Error {
  readonly why: string
  constructor(why: string) {
    super(why)
    this.why = why
  }
}

/** The run reads a constant that itself fails or is undecided (a verdict `blocked`): the constants on the path to it, and its reason. */
class Blocked extends Error {
  readonly reads: readonly string[]
  readonly why: string
  constructor(reads: readonly string[], why: string) {
    super(why)
    this.reads = reads
    this.why = why
  }
}

/** A JavaScript `throw` inside the run (caught by a `try` of the run, or a load failure). */
class Thrown extends Error {
  readonly value: Value
  constructor(value: Value) {
    super("throw")
    this.value = value
  }
}

const fail = (error: ModelError, what: string): never => {
  throw new Fail(`${what} leaves the verified model: ${REASON[error]}`)
}

const showNum = (n: Num): string => {
  switch (n.k) {
    case "int": return n.v.toString()
    case "frac": return "<a non-integral number>"
    case "nan": return "NaN"
    case "pinf": return "Infinity"
    case "ninf": return "-Infinity"
  }
}

const flip = (a: Num): Num => (a.k === "int" ? int(-a.v) : a.k === "frac" ? FRAC : a.k === "nan" ? NAN : a.k === "pinf" ? NINF : PINF)

function add(a: Num, b: Num): Num {
  if (a.k === "nan" || b.k === "nan") return NAN
  if ((a.k === "pinf" && b.k === "ninf") || (a.k === "ninf" && b.k === "pinf")) return NAN
  if (a.k === "pinf" || b.k === "pinf") return PINF
  if (a.k === "ninf" || b.k === "ninf") return NINF
  if (a.k === "int" && b.k === "int") {
    if (safeInt(a.v) && safeInt(b.v) && safeInt(a.v + b.v)) return int(a.v + b.v)
    return fail("unsafeNumber", `\`${a.v} + ${b.v}\``)
  }
  return fail("nonIntegral", `\`${showNum(a)} + ${showNum(b)}\``)
}

function sub(a: Num, b: Num): Num {
  try {
    return add(a, flip(b))
  } catch (error) {
    if (error instanceof Fail) throw new Fail(error.why.replace(/`[^`]*`/, `\`${showNum(a)} - ${showNum(b)}\``))
    throw error
  }
}

function mul(a: Num, b: Num): Num {
  if (a.k === "nan" || b.k === "nan") return NAN
  if (a.k === "int" && b.k === "int") {
    if (safeInt(a.v) && safeInt(b.v) && safeInt(a.v * b.v)) return int(a.v * b.v)
    return fail("unsafeNumber", `\`${a.v} * ${b.v}\``)
  }
  const infinity = (x: Num): boolean => x.k === "pinf" || x.k === "ninf"
  if (a.k === "int" && infinity(b)) return a.v === 0n ? NAN : (a.v > 0n) === (b.k === "pinf") ? PINF : NINF
  if (b.k === "int" && infinity(a)) return b.v === 0n ? NAN : (b.v > 0n) === (a.k === "pinf") ? PINF : NINF
  if (infinity(a) && infinity(b)) return a.k === b.k ? PINF : NINF
  if ((a.k === "frac" && b.k === "int" && b.v === 0n) || (b.k === "frac" && a.k === "int" && a.v === 0n)) return int(0n)
  return fail("nonIntegral", `\`${showNum(a)} * ${showNum(b)}\``)
}

/** The shared row of `div`, `floorDiv` and `truncDiv` for the non-integer operands; `null`: both are ints. */
function divInfinite(a: Num, b: Num, what: string): Num | null {
  if (a.k === "nan" || b.k === "nan") return NAN
  if (a.k === "int" && b.k === "int") return null
  const infinity = (x: Num): boolean => x.k === "pinf" || x.k === "ninf"
  if (infinity(a) && infinity(b)) return NAN
  if (infinity(a) && b.k === "int") {
    if (b.v === 0n) return fail("signOfZero", what)
    return (b.v > 0n) === (a.k === "pinf") ? PINF : NINF
  }
  if (a.k === "int" && infinity(b)) return int(0n)
  return fail("nonIntegral", what)
}

function div(a: Num, b: Num): Num {
  const what = `\`${showNum(a)} / ${showNum(b)}\``
  const other = divInfinite(a, b, what)
  if (other !== null) return other
  const i = (a as { v: bigint }).v
  const j = (b as { v: bigint }).v
  if (!safeInt(i) || !safeInt(j)) return fail("unsafeNumber", what)
  if (j === 0n) return i === 0n ? NAN : fail("signOfZero", what)
  return i % j === 0n ? int(i / j) : FRAC
}

function floorDiv(a: Num, b: Num): Num {
  const what = `\`Math.floor(${showNum(a)} / ${showNum(b)})\``
  const other = divInfinite(a, b, what)
  if (other !== null) return other
  const i = (a as { v: bigint }).v
  const j = (b as { v: bigint }).v
  if (!safeInt(i) || !safeInt(j)) return fail("unsafeNumber", what)
  if (j === 0n) return i === 0n ? NAN : fail("signOfZero", what)
  const q = i / j
  return int((i % j !== 0n) && ((i < 0n) !== (j < 0n)) ? q - 1n : q)
}

function truncDiv(a: Num, b: Num): Num {
  const what = `\`Math.trunc(${showNum(a)} / ${showNum(b)})\``
  const other = divInfinite(a, b, what)
  if (other !== null) return other
  const i = (a as { v: bigint }).v
  const j = (b as { v: bigint }).v
  if (!safeInt(i) || !safeInt(j)) return fail("unsafeNumber", what)
  if (j === 0n) return i === 0n ? NAN : fail("signOfZero", what)
  return int(i / j)
}

function mod(a: Num, b: Num): Num {
  if (a.k === "nan" || b.k === "nan") return NAN
  if (a.k === "int" && b.k === "int") return b.v === 0n ? NAN : int(a.v % b.v)
  if (a.k === "pinf" || a.k === "ninf") return NAN
  if (a.k === "int" && (b.k === "pinf" || b.k === "ninf")) return a
  return fail("nonIntegral", `\`${showNum(a)} % ${showNum(b)}\``)
}

/** `a ** b`: `JsNum.pow` (Num.lean, T-P0-62), the exact special-value steps of Number::exponentiate and the exact safe
 * powers; a fraction or an erased value fails `nonIntegral`, a folded zero's sign `signOfZero`, an unsafe power `unsupported`. */
function pow(a: Num, b: Num): Num {
  const what = `\`${showNum(a)} ** ${showNum(b)}\``
  if (b.k === "nan") return NAN
  if (b.k === "int") {
    const j = b.v
    if (j === 0n) return int(1n)
    const even = j % 2n === 0n
    switch (a.k) {
      case "nan": return NAN
      case "frac": return fail("nonIntegral", what)
      case "pinf": return j > 0n ? PINF : int(0n)
      case "ninf": return j > 0n ? (even ? PINF : NINF) : int(0n)
      case "int": {
        const i = a.v
        if (i === 1n) return int(1n)
        if (i === -1n) return int(even ? 1n : -1n)
        if (i === 0n) return j > 0n ? int(0n) : even ? PINF : fail("signOfZero", what)
        if (j < 0n) return fail("nonIntegral", what)
        if (safeInt(i) && j < 53n) {
          const exact = i ** j
          return safeInt(exact) ? int(exact) : fail("unsupported", what)
        }
        return fail("unsupported", what)
      }
    }
  }
  if (a.k === "nan") return NAN
  if (a.k === "frac") return fail("nonIntegral", what)
  if (a.k === "int") {
    const i = a.v
    if (b.k === "frac") return i === 1n ? int(1n) : i < 0n ? NAN : fail("nonIntegral", what)
    if (b.k === "pinf") return i === 0n ? int(0n) : i === 1n || i === -1n ? NAN : PINF
    return i === 0n ? PINF : i === 1n || i === -1n ? NAN : int(0n)
  }
  if (b.k === "frac") return fail("nonIntegral", what)
  return b.k === "pinf" ? PINF : int(0n)
}

/** `lt` and `le` share their table; `strict` is `<`. */
function order(a: Num, b: Num, strict: boolean, what: string): boolean {
  if (a.k === "nan" || b.k === "nan") return false
  if (a.k === "frac" && b.k === "pinf") return true
  if (a.k === "frac" && b.k === "ninf") return false
  if (a.k === "pinf" && b.k === "frac") return false
  if (a.k === "ninf" && b.k === "frac") return true
  if (a.k === "frac" || b.k === "frac") return fail("nonIntegral", what)
  if (a.k === "int" && b.k === "int") return strict ? a.v < b.v : a.v <= b.v
  if (a.k === "ninf") return strict ? b.k !== "ninf" : true
  if (a.k === "pinf") return strict ? false : b.k === "pinf"
  return b.k === "pinf" ? true : false
}

function strictEq(a: Num, b: Num): boolean {
  if (a.k === "nan" || b.k === "nan") return false
  if (a.k === "frac" && b.k === "frac") return fail("nonIntegral", `\`${showNum(a)} === ${showNum(b)}\``)
  if (a.k === "frac" || b.k === "frac") return false
  if (a.k === "int" && b.k === "int") return a.v === b.v
  return a.k === b.k
}

/** SameValueZero on numbers (`Array.sameValueZeroNumM`). */
const sameValueZero = (a: Num, b: Num): boolean => (a.k === "nan" && b.k === "nan" ? true : strictEq(a, b))

function toJsString(a: Num, what: string): string {
  switch (a.k) {
    case "int": return safeInt(a.v) ? a.v.toString() : fail("unsafeNumber", what)
    case "frac": return fail("nonIntegral", what)
    case "nan": return "NaN"
    case "pinf": return "Infinity"
    case "ninf": return "-Infinity"
  }
}

/** `roundingLike`: `floor`, `ceil`, `trunc`, `round`. */
function rounding(a: Num, name: string): Num {
  if (a.k === "frac") return fail("nonIntegral", `\`Math.${name}(${showNum(a)})\``)
  return a
}

function sign(a: Num): Num {
  switch (a.k) {
    case "int": return int(a.v === 0n ? 0n : a.v > 0n ? 1n : -1n)
    case "frac": return fail("nonIntegral", "`Math.sign(<a non-integral number>)`")
    case "nan": return NAN
    case "pinf": return int(1n)
    case "ninf": return int(-1n)
  }
}

function abs(a: Num): Num {
  switch (a.k) {
    case "int": return a.v >= 0n ? a : int(-a.v)
    case "frac": return FRAC
    case "nan": return NAN
    default: return PINF
  }
}

/** `Math.max` / `Math.min`: NaN wins, then a non-integral number fails, then the fold over ints and infinities. */
function extremum(numbers: readonly Num[], max: boolean): Num {
  if (numbers.some((n) => n.k === "nan")) return NAN
  if (numbers.some((n) => n.k === "frac")) return fail("nonIntegral", `\`Math.${max ? "max" : "min"}(…)\` over a non-integral number`)
  let acc: Num = max ? NINF : PINF
  for (const n of numbers) {
    if (max) {
      if (n.k === "pinf") acc = PINF
      else if (acc.k === "pinf") continue
      else if (n.k === "ninf") continue
      else if (acc.k === "ninf") acc = n
      else if (acc.k === "int" && n.k === "int") acc = acc.v <= n.v ? n : acc
    } else {
      if (n.k === "ninf") acc = NINF
      else if (acc.k === "ninf") continue
      else if (n.k === "pinf") continue
      else if (acc.k === "pinf") acc = n
      else if (acc.k === "int" && n.k === "int") acc = acc.v <= n.v ? acc : n
    }
  }
  return acc
}

/** `ToUint32` of a number (`JsNum.toUint32`), used by `split`'s limit. */
function toUint32(a: Num): bigint {
  switch (a.k) {
    case "int": return ((a.v % 4294967296n) + 4294967296n) % 4294967296n
    case "frac": return fail("nonIntegral", "`ToUint32(<a non-integral number>)`")
    default: return 0n
  }
}

/* ------------------------------------------------------------------ *
 * Values
 * ------------------------------------------------------------------ */

interface Arr { readonly k: "arr"; readonly a: readonly Value[] }
interface Rec { readonly k: "rec"; readonly f: ReadonlyMap<string, Value> }
interface SetV { readonly k: "set"; readonly a: readonly Value[]; readonly seeded?: Seeding }
interface MapV { readonly k: "map"; readonly e: readonly (readonly [Value, Value])[]; readonly seeded?: Seeding }
/** What building a map or a set from a list takes: the keys that are texts, one for each element of the list, and the steps of the
 * comparisons of each with those before it (`shared`: along the units they share). */
interface Seeding { readonly texts: readonly string[]; readonly compares: number; readonly shared: number }
interface Big { readonly k: "big"; readonly v: bigint }
interface Fn {
  readonly k: "fn"
  readonly params: readonly TsirParam[]
  readonly body: readonly TsirStmt[] | TsirExpr
  readonly scope: Scope
  readonly result: TsirType | undefined
}
/* `lean/TsLean/Global.lean` (T-P6-18): `parseInt`, `parseFloat` and `Number(s)` (`StringToNumber`) over the exact
 * decimal, mirrored definition by definition so the verdict is the one Lean's kernel reaches. The kernel computes a power of two
 * numerals natively up to an exponent of 2^24, and a power here has at most the exponent of a text of `TEXT_LIMIT` digits: none is
 * out of its reach. The digit and white-space scans read the whole argument, once (`Run.read`). */

const OVERFLOW_BOUND = 2n ** 1024n
const POW2_1025 = 2n ** 1025n
const POW2_1074 = 2n ** 1074n
const POW2_1076 = 2n ** 1076n
const POW2_52 = 2n ** 52n

/** `JsNum.ofIntegral`. */
function ofIntegralM(neg: boolean, n: bigint, bound: bigint, what: string): Num {
  if (bound <= n) return neg ? NINF : PINF
  if (n <= MAX_SAFE) return int(neg ? -n : n)
  return fail("unsafeNumber", what)
}

/** `JsNum.ofDecimal`: `(−1)^neg · mant · 10^exp`. */
function ofDecimalM(neg: boolean, mant: bigint, exp: bigint, what: string): Num {
  if (mant === 0n) return int(0n)
  const magnitude = BigInt(mant.toString().length) + exp
  if (magnitude <= -330n) return int(0n)
  if (400n < magnitude) return neg ? NINF : PINF
  if (exp >= 0n) return ofIntegralM(neg, mant * 10n ** exp, OVERFLOW_BOUND, what)
  const d = 10n ** -exp
  const rem = mant % d
  if (rem === 0n) return ofIntegralM(neg, mant / d, OVERFLOW_BOUND, what)
  if (OVERFLOW_BOUND * d <= mant) return neg ? NINF : PINF
  if (mant * POW2_1076 <= d) return int(0n)
  if (mant * POW2_1074 < d) return fail("unsupported", what)
  if (mant < (rem < d - rem ? rem : d - rem) * POW2_52) return FRAC
  if (MAX_SAFE * d < mant) return fail("unsafeNumber", what)
  return fail("unsupported", what)
}

/** `JsNum.digitIn`. */
function digitIn(radix: number, u: number): number | undefined {
  const v = u >= 48 && u <= 57 ? u - 48 : u >= 97 && u <= 122 ? u - 87 : u >= 65 && u <= 90 ? u - 55 : undefined
  return v !== undefined && v < radix ? v : undefined
}

/** `JsNum.digitsPrefix` from `from`: the value accumulated onto `acc`, the digit count, and where the rest starts. */
function digitsPrefix(radix: number, units: readonly number[], from: number, acc: bigint): { readonly value: bigint; readonly count: number; readonly rest: number } {
  let value = acc
  let i = from
  for (; i < units.length; i++) {
    const d = digitIn(radix, units[i]!)
    if (d === undefined) break
    value = value * BigInt(radix) + BigInt(d)
  }
  return { value, count: i - from, rest: i }
}

/** `JsNum.splitSign`: whether a leading `-` negates, and where the rest starts. */
const splitSign = (units: readonly number[], from: number): { readonly neg: boolean; readonly rest: number } =>
  units[from] === 45 ? { neg: true, rest: from + 1 } : units[from] === 43 ? { neg: false, rest: from + 1 } : { neg: false, rest: from }

const INFINITY_UNITS = [73, 110, 102, 105, 110, 105, 116, 121]
const infinityAt = (units: readonly number[], from: number): boolean => INFINITY_UNITS.every((u, i) => units[from + i] === u)
const unitsOf = (s: string): number[] => Array.from({ length: s.length }, (_, i) => s.charCodeAt(i))

/** `JsNum.decimalPrefix` from `from`: the mantissa, the decimal exponent and where the rest starts; `undefined` with no digit. */
function decimalPrefix(units: readonly number[], from: number): { readonly mant: bigint; readonly exp: bigint; readonly rest: number } | undefined {
  const ip = digitsPrefix(10, units, from, 0n)
  const fp = units[ip.rest] === 46 ? digitsPrefix(10, units, ip.rest + 1, ip.value) : { value: ip.value, count: 0, rest: ip.rest }
  if (ip.count + fp.count === 0) return undefined
  const exp0 = -BigInt(fp.count)
  const e = units[fp.rest]
  if (e !== 101 && e !== 69) return { mant: fp.value, exp: exp0, rest: fp.rest }
  const sign = splitSign(units, fp.rest + 1)
  const ev = digitsPrefix(10, units, sign.rest, 0n)
  if (ev.count === 0) return { mant: fp.value, exp: exp0, rest: fp.rest }
  return { mant: fp.value, exp: exp0 + (sign.neg ? -ev.value : ev.value), rest: ev.rest }
}

/** `JsNum.parseFloat`. */
function parseFloatM(s: string, what: string): Num {
  const units = unitsOf(s.trimStart())
  const { neg, rest } = splitSign(units, 0)
  if (infinityAt(units, rest)) return neg ? NINF : PINF
  const dec = decimalPrefix(units, rest)
  return dec === undefined ? NAN : ofDecimalM(neg, dec.mant, dec.exp, what)
}

/** `JsNum.parseInt`, the radix read by `toInt32`. */
function parseIntM(s: string, radix: Num | undefined, what: string): Num {
  const units = unitsOf(s.trimStart())
  const { neg, rest } = splitSign(units, 0)
  let r = 0n
  if (radix !== undefined) {
    if (radix.k === "frac") return fail("nonIntegral", what)
    if (radix.k === "int") {
      const unsigned = ((radix.v % 4294967296n) + 4294967296n) % 4294967296n
      r = unsigned < 2147483648n ? unsigned : unsigned - 4294967296n
    }
  }
  if (r !== 0n && (r < 2n || r > 36n)) return NAN
  let base = r === 0n ? 10 : Number(r)
  let from = rest
  if ((r === 0n || r === 16n) && units[rest] === 48 && (units[rest + 1] === 120 || units[rest + 1] === 88)) {
    base = 16
    from = rest + 2
  }
  const { value, count } = digitsPrefix(base, units, from, 0n)
  return count === 0 ? NAN : ofIntegralM(neg, value, POW2_1025, what)
}

/** `JsNum.nonDecimalAll`. */
function nonDecimalAll(radix: number, units: readonly number[], from: number, what: string): Num {
  const { value, count, rest } = digitsPrefix(radix, units, from, 0n)
  return count === 0 || rest !== units.length ? NAN : ofIntegralM(false, value, OVERFLOW_BOUND, what)
}

/** `JsNum.ofJsString` (`Number(s)`, ECMA-262 `StringToNumber`). */
function stringToNumberM(s: string, what: string): Num {
  const units = unitsOf(s.trim())
  if (units.length === 0) return int(0n)
  const [z, x] = units
  if (units.length >= 2 && z === 48) {
    if (x === 120 || x === 88) return nonDecimalAll(16, units, 2, what)
    if (x === 111 || x === 79) return nonDecimalAll(8, units, 2, what)
    if (x === 98 || x === 66) return nonDecimalAll(2, units, 2, what)
  }
  const { neg, rest } = splitSign(units, 0)
  if (units.length - rest === INFINITY_UNITS.length && infinityAt(units, rest)) return neg ? NINF : PINF
  const dec = decimalPrefix(units, rest)
  return dec !== undefined && dec.rest === units.length ? ofDecimalM(neg, dec.mant, dec.exp, what) : NAN
}

export type Value = Num | string | boolean | undefined | null | Big | Arr | Rec | SetV | MapV | Fn

const isNum = (v: Value): v is Num => typeof v === "object" && v !== null && (v.k === "int" || v.k === "frac" || v.k === "nan" || v.k === "pinf" || v.k === "ninf")
const isNil = (v: Value): v is undefined | null => v === undefined || v === null
const isArr = (v: Value): v is Arr => typeof v === "object" && v !== null && v.k === "arr"
const isRec = (v: Value): v is Rec => typeof v === "object" && v !== null && v.k === "rec"
const isSet = (v: Value): v is SetV => typeof v === "object" && v !== null && v.k === "set"
const isMap = (v: Value): v is MapV => typeof v === "object" && v !== null && v.k === "map"
const isFn = (v: Value): v is Fn => typeof v === "object" && v !== null && v.k === "fn"
const arr = (a: readonly Value[]): Arr => ({ k: "arr", a })

/** The values each extractor of the `unknown` carrier answers (`lean/TsLean/Value.lean`, `TsLean.Unknown.as…`); it fails on any other. */
const EXTRACTS: Readonly<Record<string, (v: Value) => boolean>> = {
  "TsLean.Unknown.asStr": (v) => typeof v === "string",
  "TsLean.Unknown.asNum": isNum,
  "TsLean.Unknown.asBool": (v) => typeof v === "boolean",
  "TsLean.Unknown.asArr": isArr,
  "TsLean.Unknown.asObj": isRec,
  "TsLean.Unknown.asNull": (v) => v === null,
  "TsLean.Unknown.asUndef": (v) => v === undefined,
}

/** How many code units `a`, from the position `from`, and `b` share from their start: what a comparison of the two goes through
 * before it answers. */
function sharedPrefix(a: string, b: string, from = 0): number {
  let i = 0
  while (from + i < a.length && i < b.length && a[from + i] === b[i]) i++
  return i
}

/** The texts a value holds, at any depth. */
function textsOf(v: Value): readonly string[] {
  if (typeof v === "string") return [v]
  if (isArr(v) || isSet(v)) return v.a.flatMap(textsOf)
  if (isRec(v)) return [...v.f.values()].flatMap(textsOf)
  if (isMap(v)) return v.e.flat().flatMap(textsOf)
  return []
}

/** ECMA-262 ToBoolean (`expr.ts#truthiness`): a non-integral number is truthy, `0` and `NaN` are falsy. */
function truthy(v: Value): boolean {
  if (typeof v === "boolean") return v
  if (typeof v === "string") return v.length > 0
  if (v === undefined || v === null) return false
  if (isNum(v)) return !(v.k === "nan" || (v.k === "int" && v.v === 0n))
  if (v.k === "big") return v.v !== 0n
  return true
}

/** Lean's structural `==` below the top level (derived `BEq`/`DecidableEq`): a `frac` equals a `frac`, a `nan` a `nan`. */
function structuralEq(a: Value, b: Value): boolean {
  if (isNum(a) && isNum(b)) return a.k === b.k && (a.k !== "int" || a.v === (b as { v: bigint }).v)
  if (typeof a !== "object" || a === null || typeof b !== "object" || b === null) return a === b
  if (a.k === "big" && b.k === "big") return a.v === b.v
  if (isArr(a) && isArr(b)) return a.a.length === b.a.length && a.a.every((x, i) => structuralEq(x, b.a[i]))
  if (isSet(a) && isSet(b)) return a.a.length === b.a.length && a.a.every((x, i) => structuralEq(x, b.a[i]))
  if (isRec(a) && isRec(b)) {
    const keys = new Set([...a.f.keys(), ...b.f.keys()])
    return [...keys].every((k) => structuralEq(a.f.get(k), b.f.get(k)))
  }
  if (isMap(a) && isMap(b)) return a.e.length === b.e.length && a.e.every(([k, v], i) => structuralEq(k, b.e[i]![0]) && structuralEq(v, b.e[i]![1]))
  return false
}

/** `a === b` as the `eq` node emits it: numbers go through `JsNum.strictEq` (a `frac` on both sides fails), anything else
 * is Lean's `==`. */
function strictEquals(a: Value, b: Value): boolean {
  if (isNum(a) && isNum(b)) return strictEq(a, b)
  if (isNum(a) || isNum(b)) return false
  return structuralEq(a, b)
}

/* ------------------------------------------------------------------ *
 * Scopes and frames
 * ------------------------------------------------------------------ */

const flowContexts = new WeakMap<ProgramIndex, ProgramFlowContext>()
const declarationFlows = new WeakMap<TsirFunction | TsirConst, DeclFlows>()

/** The flow sites of the declaration `home`. */
function flowsOf(home: TsirFunction | TsirConst, program: ProgramIndex): DeclFlows {
  let flows = declarationFlows.get(home)
  if (flows === undefined) {
    let context = flowContexts.get(program)
    if (context === undefined) {
      const { signature, ...rest } = programFlowContext(program.modules)
      // A call of a missing function is `TSL-E507`'s (`translation.ts#withMissingCallees`).
      context = { ...rest, signature: (callee) => signature(callee) ?? [] }
      flowContexts.set(program, context)
    }
    flows = "params" in home ? functionFlows(home, context, BUILTIN_FLOW_FACTS) : constantFlows(home, context, BUILTIN_FLOW_FACTS)
    declarationFlows.set(home, flows)
  }
  return flows
}

/** The type the value of `e`, a part of the declaration `home`, is converted to (`expr.ts#emitExpr`): the target of its flow
 * site; `undefined` at no site. */
function landingOf(e: TsirExpr, home: TsirFunction | TsirConst, program: ProgramIndex): TsirType | undefined {
  return siteOf(flowsOf(home, program), e)?.to
}

/** The scope the run asks the emission a question in (`convert.ts#conversion`, `expr.ts#checkedClaims`, `expr.ts#checksResult`): no term is made of the answer,
 * so the names it hands out are never read. `locals`: the type each local is held at. */
function questionScope(home: TsirFunction | TsirConst, program: ProgramIndex, lean: LeanNames, locals: Map<string, TsirType>): DeclarationScope {
  return {
    program,
    lean,
    names: { source: home, local: (id) => id, fresh: (base) => base, invented: new Set() },
    flows: flowsOf(home, program),
    errName: "ε",
    backward: null,
    writtenBack: new Set(),
    rebindings: new Map(),
    thrownType: null,
    resultType: { k: "void" },
    locals,
    matched: new Map(),
    clock: null,
  }
}

/** Has a value of type `from`, in the declaration `home`, a conversion to `to` (`convert.ts#conversion`)? */
function converts(from: TsirType, to: TsirType, home: TsirFunction | TsirConst, program: ProgramIndex, lean: LeanNames): boolean {
  return !(conversion(from, to, { rule: "self", path: "", calling: true }, questionScope(home, program, lean, new Map())) instanceof TranslatorRefusal)
}

/** How deep the kernel nests on a value (`DEPTH` above). */
interface Held {
  /** The operations put off on it. */
  readonly deferred: number
  /** The run of the constant the value is, or 0: it is still to be evaluated, where something needs it. */
  readonly unread: number
}
const NOTHING: Held = { deferred: 0, unread: 0 }

interface Cell {
  v: Value
  /** The declared type, for the narrowing of an optional local read at its value type. */
  readonly t: TsirType | undefined
  /** How deep the kernel nests on the value. */
  held: Held
}

class Scope {
  readonly up: Scope | null
  readonly cells = new Map<string, Cell>()
  /** The declaration whose text runs in the scope: its flow sites say where a read lands ({@link landingOf}). */
  readonly home: TsirFunction | TsirConst
  constructor(up: Scope | null, home: TsirFunction | TsirConst) {
    this.up = up
    this.home = home
  }
  /** A scope inside this one, of the same declaration. */
  inner(): Scope {
    return new Scope(this, this.home)
  }
  find(id: string): Cell | undefined {
    for (let s: Scope | null = this; s !== null; s = s.up) {
      const cell = s.cells.get(id)
      if (cell !== undefined) return cell
    }
    return undefined
  }
}

/** The type each local in `scope` is held at, by its id, as a {@link DeclarationScope} gives it: looked up, never copied. */
class HeldTypes extends Map<string, TsirType> {
  readonly scope: Scope
  constructor(scope: Scope) {
    super()
    this.scope = scope
  }
  override get(id: string): TsirType | undefined {
    return this.scope.find(id)?.t
  }
}

/** Where a block of the emission runs: how deep the kernel nests there. */
interface Frame {
  readonly depth: number
}

type Completion =
  | { readonly k: "normal" }
  | { readonly k: "return"; readonly v: Value }
  | { readonly k: "break"; readonly label: string | null }
  | { readonly k: "continue"; readonly label: string | null }

const NORMAL: Completion = { k: "normal" }

/* ------------------------------------------------------------------ *
 * The run
 * ------------------------------------------------------------------ */

const at = (e: { readonly span: { readonly line: number; readonly column: number } }): string => `${e.span.line}:${e.span.column}`

/** Mirrors `stmt.ts#labelledJumpFromNestedLoop`: a labelled `break`/`continue` naming `label` that sits inside a nested loop
 * of `body` makes the `for…of` a `TsLean.Loop.run`, which Lean does not reduce. */
function labelledJumpFromNestedLoop(body: readonly TsirStmt[], label: string, nested: boolean): boolean {
  return body.some((s) => {
    switch (s.k) {
      case "break":
      case "continue":
        return nested && s.label === label
      case "if":
        return labelledJumpFromNestedLoop(s.then, label, nested) || labelledJumpFromNestedLoop(s.else, label, nested)
      case "switch":
        return s.cases.some((c) => labelledJumpFromNestedLoop(c.body, label, nested)) || (s.default !== null && labelledJumpFromNestedLoop(s.default, label, nested))
      case "try":
        return labelledJumpFromNestedLoop(s.body, label, nested) || (s.handler !== null && labelledJumpFromNestedLoop(s.handler, label, nested)) || (s.finalizer !== null && labelledJumpFromNestedLoop(s.finalizer, label, nested))
      case "forOf":
        return labelledJumpFromNestedLoop(s.body, label, true)
      case "loop":
        return labelledJumpFromNestedLoop([...s.init, ...s.update, ...s.body], label, true)
      case "genBlock":
        return labelledJumpFromNestedLoop(s.body, label, nested)
      default:
        return false
    }
  })
}

/** Does the emission of `e` surely do a monadic operation where it is evaluated? Arithmetic does; a call may be of a pure function, and
 * a lambda is only stored. */
function operates(e: TsirExpr): boolean {
  if (e.k === "num") return true
  return e.k !== "lambda" && exprParts(e).some((part) => !Array.isArray(part) && operates(part as TsirExpr))
}

const THROWS = "its evaluation throws, which fails the load of the module"

/** What a reader of a constant whose run ended with `error` is told: the constants below it on the path, and the reason. */
function blockedBy(error: unknown): { readonly reads: readonly string[]; readonly why: string } {
  if (error instanceof Blocked) return { reads: error.reads, why: error.why }
  if (error instanceof Fail || error instanceof Undecided) return { reads: [], why: error.why }
  if (error instanceof Thrown) return { reads: [], why: THROWS }
  throw error
}

type Constants = Map<string, { readonly state: "running" } | { readonly state: "done"; readonly value: Value; readonly work: number; readonly text: number; readonly depth: number; readonly deferred: number; readonly joined: ReadonlyMap<string, number> } | { readonly state: "blocked"; readonly reads: readonly string[]; readonly why: string }>

class Run {
  readonly program: ProgramIndex
  readonly types: TypeResolver
  readonly constants: Constants
  /** Made on first use: few constants need the Lean type of a value. */
  names: LeanNames | undefined
  peak = 0
  work = 0
  text = 0
  /** How deep the operations put off on the value evaluated last nest. */
  deferred = 0
  /** How deep the constant the value evaluated last is nests in its own run, or 0 ({@link Held.unread}). */
  unread = 0
  /** What reading a text the run has concatenated takes beside its bytes, by the text: the units each concatenation copies. */
  joined = new Map<string, number>()
  /** The constants, the maps and sets by their keys, and the lists by their length, that the run has counted: the kernel evaluates
   * each once. */
  counted = new Set<unknown>()
  /** What the emission checks of the value of an expression ({@link claimsOn}). */
  readonly claimed = new WeakMap<TsirExpr, readonly TsirType[]>()

  constructor(program: ProgramIndex, constants: Constants) {
    this.program = program
    this.types = declResolver(program.facts.types)
    this.constants = constants
  }

  /* -- accounting -------------------------------------------------- */

  /** The kernel takes `steps`. */
  spend(steps: number): void {
    this.work += steps
    if (this.work > reference.workBudget) throw new Fail(`its evaluation takes more than ${reference.workBudget} steps, the most the translator leaves to Lean's kernel in one constant`)
  }

  note(depth: number): void {
    if (depth > this.peak) this.peak = depth
    if (depth > reference.depthBudget) throw new Fail(`its evaluation nests more than ${reference.depthBudget} steps deep, the most the translator leaves to Lean's kernel`)
  }

  /** One more operation, of depth `depth`, is put off on the value in hand. */
  defer(depth: Nesting): void {
    this.within()
    this.deferred = depth === SETTLED ? 0 : this.deferred + depth
  }

  /** The value in hand holds the constant it was, which is evaluated at the bottom of it. */
  within(): void {
    this.deferred = Math.max(this.deferred, this.unread)
    this.unread = 0
  }

  /** The value in hand is `held`. */
  hold(held: Held): void {
    this.deferred = held.deferred
    this.unread = held.unread
  }

  /** What `run` answers, and how deep the kernel nests on it; the value in hand stays the one before. */
  apart<T>(run: () => T): readonly [T, Held] {
    const before = this.held()
    this.hold(NOTHING)
    const v = run()
    const own = this.held()
    this.hold(before)
    return [v, own]
  }

  held(): Held {
    return { deferred: this.deferred, unread: this.unread }
  }

  /* An operation that depends on what a text is says so here; one that only passes a text on (a field, an element, an argument, a
   * part of a concatenation) does not, and Lean leaves it unevaluated. */

  /** The run reads the text `v`, if it is one. */
  read(v: Value): void {
    if (typeof v !== "string") return
    const bytes = utf8Length(v)
    if (bytes > reference.textLimit) throw new Fail(`it reads a text of ${bytes} bytes, where the translator leaves a text of at most ${reference.textLimit} bytes to Lean's kernel`)
    this.reads(bytes * BYTE_COST + (this.joined.get(v) ?? 0))
  }

  /** The kernel takes `steps` over texts. */
  reads(steps: number): void {
    this.text += steps
    if (this.text > reference.textBudget) throw new Fail(`its evaluation goes through more text than the translator leaves to Lean's kernel in one constant (the work of reading ${reference.textBudget / BYTE_COST} bytes)`)
    this.spend(steps)
  }

  /** `left + right`: `JsString.append` copies the units of `left`, once each time the result is read. */
  join(left: string, right: string): string {
    const text = left + right
    this.copies(text, (this.joined.get(left) ?? 0) + (this.joined.get(right) ?? 0) + left.length)
    return text
  }

  /** Reading `text` takes `steps` more than its bytes. One text built in two ways takes the longer. */
  copies(text: string, steps: number): void {
    this.joined.set(text, Math.max(steps, this.joined.get(text) ?? 0))
  }

  /** `JsString.splitGo`: the search of `sep`, which is not empty, for at most `limit` pieces of `text`. It is compared at each
   * position up to the last match wanted, and goes on after a match. */
  searches(text: string, sep: string, limit: number): void {
    let left = limit
    for (let at = 0; at < text.length && left > 0;) {
      const shared = sharedPrefix(text, sep, at)
      this.reads(shared + 1)
      if (shared === sep.length) {
        at += shared
        left--
      } else at++
    }
  }

  /** The run tests the truth of `v`: of a text, its length; of a number, its kind. */
  test(v: Value): boolean {
    this.read(v)
    this.defer(typeof v === "string" ? READ_DEPTH : isNum(v) ? KIND_DEPTH : typeof v === "boolean" ? 0 : TEST_DEPTH)
    return truthy(v)
  }

  /** The run compares `a` and `b`: with a nil on either side, no text is read. */
  compares(a: Value, b: Value): void {
    if (isNil(a) || isNil(b)) return
    for (const text of [...textsOf(a), ...textsOf(b)]) this.read(text)
  }

  /** The run reads the map or the set `held`, for its entry of the key `sought` when there is one. Lean builds the carrier whole
   * first, whichever entry answers, comparing each key with those before it: a lone key is read only to be compared with `sought`,
   * or where the names of a plain object are listed (`plain`), each told from an array index. */
  keyed(held: MapV | SetV, sought?: Value, plain = false): void {
    const { texts, compares, shared } = held.seeded ?? UNSEEDED
    const keys = isMap(held) ? held.e.map(([k]) => k) : held.a
    if (sought !== undefined) this.spend(keys.length * keyCost(sought))
    if (texts.length === 0 || (texts.length === 1 && sought === undefined && !plain)) return
    if (!this.counted.has(held)) {
      this.counted.add(held)
      for (const text of texts) this.read(text)
      this.reads(shared)
      this.spend(compares)
    }
    if (typeof sought !== "string") return
    this.read(sought)
    for (const key of keys) if (typeof key === "string") this.reads(KEY_COST * sharedPrefix(key, sought))
  }

  /** The text `s` is read as a number. */
  parsed(s: string): void {
    this.read(s)
    this.spend(PARSE_COST * s.length)
  }

  /** The number `n` is written as a text (`JsNum.toJsString`). */
  written(n: Num, what: string): string {
    const digits = toJsString(n, what)
    this.spend(DIGIT_COST * digits.length)
    return digits
  }

  /** `n` elements of a list are gone through. */
  walk(n: number): void {
    this.spend(ELEMENT_COST * n)
  }

  /** The run reads how long the list `xs` is: Lean counts it once. */
  sized(xs: Arr): void {
    if (!this.counted.has(xs)) this.walk(xs.a.length)
    this.counted.add(xs)
  }

  /** One monadic operation. */
  bind(): void {
    this.spend(BIND_COST)
  }

  /* -- constants and functions ------------------------------------- */

  constantValue(id: string): Value {
    const known = this.constants.get(id)
    if (known !== undefined) {
      if (known.state === "done") {
        if (!this.counted.has(id)) {
          this.reads(known.text)
          this.spend(known.work - known.text)
        }
        this.counted.add(id)
        this.hold({ deferred: known.deferred, unread: known.depth })
        for (const [text, steps] of known.joined) this.copies(text, steps)
        return known.value
      }
      throw known.state === "running" ? new Undecided(`\`${idName(id)}\` is read while it is being evaluated`) : new Blocked([id, ...known.reads], known.why)
    }
    const decl = this.program.declaration(id)
    if (decl === undefined || decl.kind !== "constant") throw new Undecided(`\`${id}\` is not a constant of the program`)
    this.constants.set(id, { state: "running" })
    // A constant is its own run, counted from none, so that whether it completes does not depend on its reader. The reader's proof
    // evaluates it again.
    const [peak, work, text, counted, joined] = [this.peak, this.work, this.text, this.counted, this.joined]
    this.peak = 0
    this.work = 0
    this.text = 0
    this.joined = new Map()
    this.counted = new Set()
    try {
      const [value, { deferred }] = this.apart(() => this.ev(decl.node.value, new Scope(null, decl.node), { depth: 0 }))
      this.constants.set(id, { state: "done", value, work: this.work, text: this.text, depth: this.peak, deferred, joined: this.joined })
    } catch (error) {
      const blocked = blockedBy(error)
      this.constants.set(id, { state: "blocked", ...blocked })
      throw new Blocked([id, ...blocked.reads], blocked.why)
    } finally {
      this.peak = peak
      this.work = work
      this.text = text
      this.counted = counted
      this.joined = joined
    }
    return this.constantValue(id)
  }

  functionValue(fn: TsirFunction): Fn {
    return { k: "fn", params: fn.params, body: fn.body, scope: new Scope(null, fn), result: fn.result }
  }

  /** The call of `f`, `held` saying how deep the kernel nests on each argument. */
  call(f: Fn, args: readonly Value[], fr: Frame, held: readonly Held[]): Value {
    this.spend(NODE_COST)
    const inner: Frame = { depth: fr.depth + FRAME_DEPTH }
    this.note(inner.depth)
    const scope = f.scope.inner()
    f.params.forEach((p, i) => scope.cells.set(String(p.id), { v: args[i], t: p.type, held: held[i] ?? NOTHING }))
    let result: Value
    if (Array.isArray(f.body)) {
      const body = f.body as readonly TsirStmt[]
      const done = this.block(body, scope, inner)
      if (done.k === "return") result = done.v
      else if (f.result === undefined || isNilType(f.result) || isOptionType(f.result)) result = undefined
      else return fail("unsupported", "a function that ends without returning a value")
    } else {
      result = this.ev(f.body as TsirExpr, scope, inner)
    }
    this.bind()
    this.within()
    return result
  }

  /* -- statements -------------------------------------------------- */

  block(stmts: readonly TsirStmt[], scope: Scope, fr: Frame): Completion {
    const inner = scope.inner()
    for (const s of stmts) {
      const done = this.stmt(s, inner, fr)
      if (done.k !== "normal") return done
    }
    return NORMAL
  }

  /** A nested block (a branch, a loop body). */
  nested(stmts: readonly TsirStmt[], scope: Scope, fr: Frame): Completion {
    const inner: Frame = { depth: fr.depth + BLOCK_DEPTH }
    this.note(inner.depth)
    return this.block(stmts, scope, inner)
  }

  stmt(s: TsirStmt, scope: Scope, fr: Frame): Completion {
    this.spend(NODE_COST)
    this.hold(NOTHING)
    switch (s.k) {
      case "let": {
        // `const x = a[i]` keeps the option the read returns; the uses narrow it. The rule is the emission's own
        // (`declaredIndexKeepsOption`): an element of `unknown` values (T-P6-100) and a member of a tuple (T-P6-111) keep none.
        // Nor at a declared type that is itself an option: the present element converts to it (T-P6-129, `stmt.ts`).
        const keeps = s.init !== null && declaredIndexKeepsOption(s.init, this.program.facts.types) && !isOptionType(s.type)
        const v = s.init === null ? undefined : keeps ? this.indexRead(s.init as Extract<TsirExpr, { readonly k: "index" }>, scope, fr, false) : this.ev(s.init, scope, fr, { named: true })
        // A name of an `unknown` element a nil test left at `{}` holds the carrier (`expr.ts#namesCarrier`): a read at a kind is checked.
        // A name of a record a type predicate claims is another holds the record as it is stored (`expr.ts#namedType`).
        const init = s.init
        const named = init === null ? s.type : this.asked(scope, (ctx) => namedType(init, s.type, ctx), s.type)
        scope.cells.set(String(s.id), { v, t: namesCarrier(s, this.program.facts.types) ? UNKNOWN_TYPE : keeps ? { k: "option", some: named, none: "undef" } : named, held: this.held() })
        return NORMAL
      }
      case "assign": {
        const v = this.ev(s.value, scope, fr, s.target.k === "local" ? { local: String(s.target.local) } : {})
        const tag = s.target.k === "field" ? this.asked(scope, (ctx) => tagOfPlace(s.target, ctx), undefined) : undefined
        if (tag !== undefined && v !== tag) return fail("unsupported", `the assignment at ${at(s.value)} (a tag that is not the one its type says)`)
        this.assign(s.target, v, scope)
        return NORMAL
      }
      case "expr":
        this.ev(s.expr, scope, fr, { lands: false })
        return NORMAL
      case "if": {
        const test = this.test(this.ev(s.cond, scope, fr, { held: true }))
        const done = this.nested(test ? s.then : s.else, scope, fr)
        this.bind()
        return done
      }
      case "switch": {
        const subject = this.ev(s.scrutinee, scope, fr)
        let chosen: readonly TsirStmt[] | null = null
        for (const c of s.cases) {
          if (c.match.values.some((label) => {
            const value = label === null ? null : typeof label === "number" ? numberOf(label) : label
            this.compares(subject, value)
            return strictEquals(subject, value)
          })) {
            chosen = c.body
            break
          }
        }
        chosen ??= s.default
        let done: Completion = NORMAL
        if (chosen !== null) {
          done = this.nested(chosen, scope, fr)
          // An unlabeled `break` leaves the `switch` (`stripSwitchBreaks`).
          if (done.k === "break" && done.label === null) done = NORMAL
        }
        this.bind()
        return done
      }
      case "forOf": {
        const iterable = this.ev(s.iterable, scope, fr)
        const items = isArr(iterable) ? iterable.a : isSet(iterable) ? iterable.a : undefined
        if (isSet(iterable)) this.keyed(iterable)
        if (items === undefined) throw new Undecided("`for…of` over a value that is neither an array nor a set")
        if (s.label !== null && labelledJumpFromNestedLoop(s.body, s.label, false)) {
          throw new Fail("a `for…of` left by a labelled `break`/`continue` of a nested loop is a `TsLean.Loop.run`, which Lean's evaluator does not reduce")
        }
        // The elements of a set (strings, numbers, booleans) are of one type: nothing narrows them.
        const elem = s.iterable.type.k === "array" ? s.iterable.type.elem : undefined
        // The loop goes through the list, so a constant is evaluated here.
        const held: Held = { deferred: this.deferred, unread: 0 }
        let result: Completion = NORMAL
        for (let i = 0; i < items.length; i++) {
          this.spend(NODE_COST)
          const inner = scope.inner()
          inner.cells.set(String(s.binding), { v: items[i], t: elem, held })
          const done = this.nested(s.body, inner, fr)
          if (done.k === "break") {
            if (done.label === null || done.label === s.label) break
            result = done
            break
          }
          if (done.k === "continue") {
            if (done.label === null || done.label === s.label) continue
            result = done
            break
          }
          if (done.k === "return") {
            result = done
            break
          }
        }
        this.bind()
        return result
      }
      case "loop":
        throw new Fail("a `while`/`for(;;)`/`do…while` loop is a `TsLean.Loop.run`, which Lean's evaluator does not reduce")
      case "break":
        return { k: "break", label: s.label }
      case "continue":
        return { k: "continue", label: s.label }
      case "return":
        return { k: "return", v: s.value === null ? undefined : this.ev(s.value, scope, fr) }
      case "throw":
        throw new Thrown(this.ev(s.value, scope, fr))
      case "try": {
        let done: Completion
        try {
          done = this.nested(s.body, scope, fr)
        } catch (error) {
          if (!(error instanceof Thrown) || s.handler === null) {
            if (s.finalizer !== null) this.nested(s.finalizer, scope, fr)
            throw error
          }
          const inner = scope.inner()
          if (s.catchBinding !== null) inner.cells.set(String(s.catchBinding), { v: error.value, t: undefined, held: this.held() })
          done = this.nested(s.handler, inner, fr)
        }
        if (s.finalizer !== null) {
          const fin = this.nested(s.finalizer, scope, fr)
          if (fin.k !== "normal") return fin
        }
        this.bind()
        return done
      }
      case "genBlock":
        throw new Undecided("a generator block")
    }
  }

  assign(target: Place, v: Value, scope: Scope): void {
    // The flow sites of the declaration, read for the value assigned, hold no assignment to a local it does not declare.
    const cellOf = (id: string): Cell => scope.find(id)!
    if (target.k === "local") {
      const cell = cellOf(String(target.local))
      cell.v = v
      cell.held = this.held()
      return
    }
    if (target.k === "index") throw new Undecided("an assignment to an array element")
    // `a.b.c = v` is the whole-value update of the root local (`stmt.ts#assignPlace`).
    const update = (place: Place, value: Value): void => {
      if (place.k === "local") {
        const cell = cellOf(String(place.local))
        cell.v = value
        // The other fields are the old record's: what is put off on them stays.
        this.deferred = Math.max(this.deferred, cell.held.deferred, cell.held.unread)
        this.defer(1)
        cell.held = this.held()
        return
      }
      if (place.k === "index") throw new Undecided("an assignment through an array element")
      const base = read(place.base)
      if (!isRec(base)) throw new Undecided("a field assignment on a value that is not a record")
      update(place.base, { k: "rec", f: new Map([...base.f, [place.name, value]]) })
    }
    const read = (place: Place): Value => {
      if (place.k === "local") return cellOf(String(place.local)).v
      if (place.k === "index") throw new Undecided("an assignment through an array element")
      const base = read(place.base)
      return isRec(base) ? base.f.get(place.name) : undefined
    }
    update(target, v)
  }

  /* -- expressions ------------------------------------------------- */

  /** The value `v` of a place declared at `declared`, read at the type `at_` the checker narrowed it to. An option read at a type
   * without `undefined` is unwrapped with `getDM`, which fails on `none`; a value declared `unknown` is extracted from its carrier;
   * a nil or a value of a union is taken to what the read claims ({@link claims}); what it claims of a container or of a record is
   * {@link judged} where the value lands. `use`: see {@link ev}. */
  narrowed(v: Value, e: TsirExpr, declared: TsirType | undefined, what: string, scope: Scope, use: ConversionOverride): Value {
    const held = use.held === true
    const at_ = e.type
    if (declared !== undefined && isUnknownType(declared)) return this.extracted(v, at_, what)
    if (isNil(v) && declared !== undefined && this.types.resolve(declared).k === "option" && !isOptionType(this.types.resolve(at_)) && !isNilType(this.types.resolve(at_))) {
      return fail("unsupported", `${what} (an absent value narrowed to its value type)`)
    }
    const kind = (): TsirType => this.asked(scope, (ctx) => ofHeldKind(e, ctx).type, at_)
    const claimed = declared === undefined || (isNilType(this.types.resolve(at_)) ? this.claimsNil(v, e, declared, scope, held) : this.claims(v, kind(), declared, held))
    if (!claimed) return fail("unsupported", `${what} (a value narrowed to a type it does not have)`)
    return v
  }

  /** Whether `v`, the value of a place declared at `declared`, is one the emission takes to `at_`, the type the checker narrowed the
   * read to: always, unless it narrows a union (T-P6-172). A written type predicate may be false of the value, and the emission
   * then fails: one nil of a `T | null | undefined` read as the other's option, a kind of a union of primitive members, the variant
   * or some of the variants of a tagged union (`expr.ts#narrow`, `#presentNarrowing`). A cast asserts a member the same way
   * (`convert.ts#conversion`, T-P6-180). A read narrowed to a nil is {@link claimsNil}'s. */
  claims(v: Value, at_: TsirType, declared: TsirType, held: boolean): boolean {
    const [from, to] = [this.types.resolve(declared), this.types.resolve(at_)]
    if (isNil(v)) return to.k !== "option" || this.holds(v, to)
    // The option of the whole union is read where it is, its payload as it is held.
    if (held && to.k === "option") return true
    const [stored, read] = [this.present(from), this.present(to)]
    const decls = this.program.facts.types
    if (typeofUnionOf(stored, decls) !== undefined) return this.holds(v, read)
    const union = unionOf(stored, decls)
    if (union === undefined) return true
    if (unionOf(read, decls) !== undefined) return this.holds(v, read)
    // One variant: its own record, or a record that holds the tag as a field (a class, an intersection with one).
    const tag = this.tagOf(read, union)
    return tag === undefined || (isRec(v) && v.f.get(union.tagField) === tag)
  }

  /** Whether `v`, the value of a place declared at `declared`, passes the check of the read `e` narrowed to a nil (T-P6-180). There
   * is none where the value lands at the very option the place holds: it is passed on as it is (`expr.ts#heldNilLands`). Where
   * it is `held` it lands nowhere, whatever its flow site says (an operand of a tested `||`): there (`x ? …`, `x === null`,
   * `typeof x`, T-P6-191) and anywhere else it must be the nil claimed (`expr.ts#narrowedNil`). */
  claimsNil(v: Value, e: TsirExpr, declared: TsirType, scope: Scope, held: boolean): boolean {
    if (this.holds(v, e.type)) return true
    if (held) return false
    const to = landingOf(e, scope.home, this.program)
    return to !== undefined && this.leanTypeOf(declared) === this.leanTypeOf(to)
  }

  /** The answer of the emission to `question`, asked at `scope`; `otherwise` where it refuses: the declaration has no emission then. */
  asked<T>(scope: Scope, question: (ctx: DeclarationScope) => T, otherwise: T): T {
    try {
      return question(questionScope(scope.home, this.program, this.leanNames(), new HeldTypes(scope)))
    } catch (error) {
      if (error instanceof TranslatorRefusal) return otherwise
      throw error
    }
  }

  /** The types the emission checks the value of `e` to be of (`expr.ts#checkedClaims`, T-P6-232): what a type predicate or a cast
   * claims of it, where it lands. An expression has one consumer, and a local is held at one type wherever it runs, so the
   * answer is that of the expression. */
  claimsOn(e: TsirExpr, scope: Scope, use: ConversionOverride): readonly TsirType[] {
    let claims = this.claimed.get(e)
    if (claims === undefined) {
      claims = this.asked(scope, (ctx) => checkedClaims(e, use, ctx), [])
      this.claimed.set(e, claims)
    }
    return claims
  }

  /** `v`, the value of `e`, after the checks of the emission; `what` names it. */
  judged(v: Value, e: TsirExpr, scope: Scope, use: ConversionOverride, what: () => string): Value {
    return this.claimsOn(e, scope, use).every((type) => this.holds(v, type)) ? v : fail("unsupported", what())
  }

  /** The record `v` that the literal `e` makes of the record type `type`, after the check of the tags the type says (`expr.ts#givenTags`,
   * `#mergedTag`, `#checkedTags`): the value given for one may be another, and a spread record may lack one. */
  made(v: Rec, type: TsirType, e: TsirExpr): Value {
    const what = e.k === "object" ? "object literal" : "spread"
    return [...recordTags(type, this)].every(([name, tag]) => v.f.get(name) === tag) ? v : fail("unsupported", `the ${what} at ${at(e)} (a record without the tag its type says)`)
  }

  /** `obj`, the receiver of a read of its field `name`, read at the record its place is stored as when a type predicate claims it is
   * another (`expr.ts#storedReceiver`, T-P6-197): a claim about another field is not checked. */
  receiver(obj: TsirExpr, name: string, scope: Scope): TsirExpr {
    const stored = this.stored(obj, scope)
    const from = stored === undefined ? undefined : this.present(stored)
    const decls = this.program.facts.types
    if (from === undefined || recordOf(obj.type, decls) === undefined || recordOf(from, decls)?.fields.some((f) => f.name === name) !== true) return obj
    return { ...obj, type: from }
  }

  /** The tag of `union` the record `type` stands for (`expr.ts#variantNarrowing`, `convert.ts#tagOfRecord`): its own as a variant,
   * of a union told apart by the same field, else the one it holds in that field. */
  tagOf(type: TsirType, union: NonNullable<ReturnType<typeof unionOf>>): string | boolean | undefined {
    const own = variantOf(type, this.program.facts.types)
    return own?.union.tagField === union.tagField ? own.tag : this.tagHeld(type, union.tagField)
  }

  /** The tag the record `type` holds in its field `name` (`expr.ts#heldTag`). */
  tagHeld(type: TsirType, name: string): string | boolean | undefined {
    const held = recordOf(type, this.program.facts.types)?.fields.find((f) => f.name === name)?.type
    return held?.k === "lit" && (typeof held.value === "string" || typeof held.value === "boolean") ? held.value : undefined
  }

  /** Is a nil a value of `type`? Of an option, of a nil and of the `unknown` carrier, which holds both, and of no other type. */
  takesNil(type: TsirType): boolean {
    const resolved = this.types.resolve(type)
    return isOptionType(resolved) || isNilType(resolved) || isUnknownType(resolved)
  }

  /** `type` without its nils, aliases followed. */
  present(type: TsirType): TsirType {
    const resolved = this.types.resolve(type)
    return resolved.k === "option" ? this.types.resolve(resolved.some) : resolved
  }

  /** The declared type of the place `e` reads (`expr.ts#storedType`): a local, a constant, a record field, a tuple member or an
   * array element; `undefined` for any other expression. */
  stored(e: TsirExpr, scope: Scope): TsirType | undefined {
    const decls = this.program.facts.types
    if (e.k === "var") return String(e.ref).startsWith("l:") ? scope.find(String(e.ref))?.t : this.program.facts.constants.get(String(e.ref))
    if (e.k === "field") {
      const field = recordOf(this.present(this.receiver(e.obj, e.name, scope).type), decls)?.fields.find((f) => f.name === e.name)
      return field === undefined ? undefined : fieldValueType(field)
    }
    if (e.k !== "index") return undefined
    const list = this.present(e.arr.type)
    if (list.k === "tuple") return e.index.k === "lit" && typeof e.index.value === "number" ? list.elems[e.index.value] : undefined
    return indexedElementOf(e.arr.type, decls)
  }

  /** The value of `obj`, whose field `name` is read ({@link receiver}): read at the union its place is declared at where `name` is that
   * union's tag (`expr.ts#storedUnionTag`), so a false claim does not fail it: the tag is the stored value's. */
  tagged(obj: TsirExpr, name: string, scope: Scope, fr: Frame): Value {
    const e = this.receiver(obj, name, scope)
    const stored = e.type.k === "option" ? undefined : this.stored(e, scope)
    const union = stored === undefined ? undefined : unionOf(this.present(stored), this.program.facts.types)
    return this.ev(union?.tagField === name ? { ...e, type: this.present(stored!) } : e, scope, fr, { lands: false })
  }

  /** An operand of `===`. Against a nil (`nil`) it is read where it is held, and a local or a constant declared at an option is the
   * option itself, whatever the checker narrowed it to but a nil (`expr.ts`, the `eq` form). */
  compared(e: TsirExpr, nil: boolean, scope: Scope, fr: Frame): Value {
    const stored = nil && e.k === "var" && !isNilType(this.types.resolve(e.type)) ? this.stored(e, scope) : undefined
    return this.ev(stored !== undefined && isOptionType(this.types.resolve(stored)) ? { ...e, type: stored } : e, scope, fr, { held: nil })
  }

  /** Is each operand of the tested `&&` / `||` `e` tested where it is held (`expr.ts#conditionOf`)? So it is when one is an option
   * of a union of primitive members the checker narrowed (`expr.ts#testsHeldUnion`), and when the value of `e` has no emission. */
  testsHeld(e: TsirExpr, scope: Scope): boolean {
    return this.readsHeldUnion(e, scope) || !this.hasValue(e, scope)
  }

  /** Is an operand of `e`, at any depth, an option of a union of primitive members? */
  readsHeldUnion(e: TsirExpr, scope: Scope): boolean {
    if (e.k === "logic") return this.readsHeldUnion(e.l, scope) || this.readsHeldUnion(e.r, scope)
    const stored = this.stored(e, scope)
    return stored !== undefined && this.types.resolve(e.type).k === "option" && typeofUnionOf(this.present(stored), this.program.facts.types) !== undefined
  }

  /** Has the VALUE of the operand `e` an emission? An `&&` / `||` has none where its left operand does not land
   * ({@link logicLands}) or its right one does not convert to the result ({@link converts}): the checker types `a || b` with an `a`
   * that is never falsy as `a` alone, whatever `b` is. A read has none where it is narrowed to a {@link mergedMember}. */
  hasValue(e: TsirExpr, scope: Scope): boolean {
    if (e.k !== "logic") {
      const stored = this.stored(e, scope)
      return stored === undefined || !this.mergedMember(this.present(stored), this.present(e.type))
    }
    // A `??` with no value has no emission in a test either (`expr.ts#conditionOf`): the function is refused before it is run.
    return e.op === "nullish" || (this.logicLands(e) && converts(e.r.type, e.type, scope.home, this.program, this.leanNames()) && this.hasValue(e.l, scope) && this.hasValue(e.r, scope))
  }

  /** Is `read` an intersection of a variant of the tagged union `from` with a record the union does not hold? Its value whole has
   * no emission (`expr.ts#memberNarrowing`). A record that only spells the variant's tag out has one (`expr.ts#classNarrowing`). */
  mergedMember(from: TsirType, read: TsirType): boolean {
    const decls = this.program.facts.types
    const union = unionOf(from, decls)
    if (union === undefined) return false
    const tag = this.tagHeld(read, union.tagField)
    const variant = union.variants.find((v) => v.tag === tag)
    if (variant === undefined) return false
    const fields = (type: TsirType): string[] =>
      recordOf(type, decls)!.fields.filter((f) => f.name !== union.tagField).map((f) => `${f.name} ${f.optional} ${this.leanTypeOf(f.type)}`).sort()
    return fields(read).join() !== fields({ k: "ref", decl: variant.record }).join()
  }

  /** Has the VALUE of the `&&` / `||` `e` an emission? The left operand must be held in the result's Lean type: the rules are
   * those of `expr.ts#valueLogic`, `#landedTest` and `#nilableLogic`, read on the types alone. */
  logicLands(e: Extract<TsirExpr, { readonly k: "logic" }>): boolean {
    const decls = this.program.facts.types
    const [from, to] = [e.l.type, e.type]
    const both = (t: TsirType): boolean => {
      const resolved = this.types.resolve(t)
      return resolved.k === "option" && resolved.none === "both"
    }
    // Either nil of a `T | null | undefined` selects the right of an `||`; an `&&` yields it, so its result holds both.
    if (both(from)) return !both(to)
    const same = (a: TsirType, b: TsirType): boolean => this.leanTypeOf(a) === this.leanTypeOf(b)
    // The left of an `&&` is converted to the result only where it is a boolean and the result is not.
    if (!logicLeftFlows(e)) return same(from, to)
    // Held as itself, or as the member of its kind of a union of primitive members.
    const heldAt = (own: TsirType, carrier: TsirType): boolean => {
      if (same(own, carrier)) return true
      const [union, tag] = [typeofUnionOf(carrier, decls), memberTagOf(own, decls)]
      return union !== undefined && tag !== undefined
    }
    // An option on the left of an `||` whose result is none: its present value is the result.
    if (from.k === "option" && to.k !== "option") return heldAt(from.some, to)
    const at = this.types.resolve(to)
    return heldAt(from, to) || (at.k === "option" && heldAt(from, at.some))
  }

  /** The Lean type of `type`, as `expr.ts#tyOf` compares it. */
  leanTypeOf(type: TsirType): string {
    return leanType(type, { decls: this.program.facts.types, names: this.leanNames() })
  }

  leanNames(): LeanNames {
    return (this.names ??= leanNames(this.program, DEFAULT_LEAN_ROOT))
  }

  /** A value of the `unknown` carrier read at the type `at_`: every value at the carrier itself, at a kind only a value the kind's
   * extractor answers. A type with no extractor has no emission (`TSL-E500`), so the read is not judged here. */
  extracted(v: Value, at_: TsirType, what: string): Value {
    const extractor = unknownExtractor(at_)
    if (extractor !== undefined && !EXTRACTS[extractor]!(v)) return fail("unsupported", `${what} (an \`unknown\` value narrowed to a kind it does not hold)`)
    return v
  }

  /** Whether `v` is a value of the Lean type of `type`: its nil, its kind, and the tags `type` says of a record (`expr.ts#recordTags`). A
   * type that says no more than another of the same Lean type (`"a"` of `"a" | "b"`) is not told apart from it: Lean holds the same
   * value at both. */
  holds(v: Value, type: TsirType): boolean {
    const t = this.types.resolve(type)
    switch (t.k) {
      case "option":
        if (v === undefined) return t.none !== "null"
        if (v === null) return t.none !== "undef"
        return this.holds(v, t.some)
      case "undef":
      case "void": return v === undefined
      case "null": return v === null
      // The `unknown` carrier holds every value; no value of this run is a `Date`; no other opaque type has an emission.
      case "opaque": return !isDateMember(t)
      case "str": return typeof v === "string"
      case "num": return isNum(v)
      case "bigint": return typeof v === "object" && v !== null && v.k === "big"
      case "bool": return typeof v === "boolean"
      // The kind only: a literal type has the Lean type of its kind.
      case "lit": return typeof t.value === "number" ? isNum(v) : typeof v === typeof t.value
      // A container by what it holds: a type predicate may claim another type of its contents only (T-P6-197).
      case "array": return isArr(v) && v.a.every((x) => this.holds(x, t.elem))
      case "map": return isMap(v) ? v.e.every(([, x]) => this.holds(x, t.value)) : isRec(v) && [...v.f.values()].every((x) => this.holds(x, t.value))
      case "tuple": return isArr(v) && v.a.length === t.elems.length && t.elems.every((elem, i) => this.holds(v.a[i], elem))
      case "ref": {
        const decl = this.program.facts.types.get(t.decl)
        if (decl?.k === "typeofUnion") return decl.members.some((m) => this.holds(v, m))
        if (decl?.k === "union") return isRec(v) && decl.variants.some((variant) => variant.tag === v.f.get(decl.tagField))
        if (decl?.k === "enum") return typeof v === "string"
        if (decl?.k !== "record") return !isNil(v)
        return isRec(v) && [...recordTags(t, this)].every(([name, tag]) => v.f.get(name) === tag) && decl.fields.every((f) => !v.f.has(f.name) || this.holds(v.f.get(f.name), fieldValueType(f)))
      }
      default: return !isNil(v)
    }
  }

  /** The value of `e`. `use`: what the consumer says of it, as in the emission (`expr.ts#ConversionOverride`). `held`: it reads the
   * value where it is held (its truthiness, its nils, its `typeof` tag), so an option of a union the checker narrowed stays the
   * option of the declared union. `to`: it takes the value at a type of its own. `listed`: the value is the item of a spread. */
  ev(e: TsirExpr, scope: Scope, fr: Frame, use: ConversionOverride = {}): Value {
    const place = e.k === "var" ? `reading \`${idName(String(e.ref))}\`` : e.k === "field" ? `reading \`.${e.name}\`` : e.k === "index" ? "the index read" : "the value"
    return this.judged(this.value(e, scope, fr, use), e, scope, use, () => `${place} at ${at(e)} (a value narrowed to a type it does not have)`)
  }

  /** The value of `e` before what is claimed of it is {@link judged}. */
  value(e: TsirExpr, scope: Scope, fr: Frame, use: ConversionOverride): Value {
    this.spend(NODE_COST)
    // The operands add to what is put off on this value; its own operands' siblings do not.
    const [v, own] = this.apart(() => {
      const answer = this.evaluated(e, scope, fr, use)
      if (e.k !== "var") this.within()
      return answer
    })
    this.note(fr.depth + Math.max(own.deferred, own.unread))
    this.deferred = Math.max(this.deferred, own.deferred)
    this.unread = Math.max(this.unread, own.unread)
    return v
  }

  evaluated(e: TsirExpr, scope: Scope, fr: Frame, use: ConversionOverride): Value {
    switch (e.k) {
      case "lit": {
        if (e.value === null) return e.type.k === "num" ? NAN : null
        if (typeof e.value === "object") return { k: "big", v: BigInt(e.value.bigint) }
        if (typeof e.value === "number") return numberOf(e.value)
        return e.value
      }
      case "libConst": {
        const constant = builtinConstant(e.model)
        if (constant === undefined) throw new Undecided(`the library constant \`${e.model}\``)
        return constant.value === "undefined" ? undefined : numberOf(constant.value)
      }
      case "var": {
        const ref = String(e.ref)
        if (ref.startsWith("l:")) {
          const cell = scope.find(ref)
          if (cell === undefined) throw new Undecided(`the unknown local \`${ref}\``)
          this.hold(cell.held)
          return this.narrowed(cell.v, e, cell.t, `reading \`${idName(ref)}\` at ${at(e)}`, scope, use)
        }
        const decl = this.program.declaration(ref)
        if (decl === undefined) throw new Undecided(`the unknown declaration \`${ref}\``)
        if (decl.kind === "function") return this.functionValue(decl.node)
        if (decl.kind !== "constant") throw new Undecided(`the type \`${ref}\` read as a value`)
        return this.narrowed(this.constantValue(ref), e, this.program.facts.constants.get(ref), `reading \`${idName(ref)}\` at ${at(e)}`, scope, use)
      }
      case "num": {
        const args = e.args.map((a) => this.ev(a, scope, fr))
        const nums = args.map((a) => (isNum(a) ? a : undefined))
        if (nums.some((n) => n === undefined)) throw new Undecided(`the \`${e.op}\` operation on a value that is not a number`)
        const [a, b] = nums as [Num, Num]
        this.bind()
        // Each but `-` looks at the kind of its operands, so a constant is evaluated here.
        if (e.op !== "neg") this.unread = 0
        this.defer(NUM_DEPTH[e.op])
        const at_ = `${at(e)}`
        try {
          switch (e.op) {
            case "add": return add(a, b)
            case "sub": return sub(a, b)
            case "mul": return mul(a, b)
            case "div": return div(a, b)
            case "mod": return mod(a, b)
            case "neg": return flip(a)
            case "floorDiv": return floorDiv(a, b)
            case "lt": return order(a, b, true, `\`${showNum(a)} < ${showNum(b)}\``)
            case "le": return order(a, b, false, `\`${showNum(a)} <= ${showNum(b)}\``)
            case "gt": return order(b, a, true, `\`${showNum(a)} > ${showNum(b)}\``)
            case "ge": return order(b, a, false, `\`${showNum(a)} >= ${showNum(b)}\``)
            case "eq": return strictEq(a, b)
            case "ne": return !strictEq(a, b)
          }
        } catch (error) {
          if (error instanceof Fail) throw new Fail(`${error.why} (at ${at_})`)
          throw error
        }
        return undefined
      }
      case "strConcat": {
        // The emission's own order (`expr.ts`): the parts are appended from the left, each to all of those before it.
        let out = ""
        for (const part of e.parts) {
          const v = this.ev(part, scope, fr)
          // Another value is a choice of texts, each read from its Lean literal.
          if (typeof v !== "string" && !isNum(v)) this.defer(READ_DEPTH)
          let text: string
          if (typeof v === "string") text = v
          else if (isNum(v)) {
            this.bind()
            text = this.written(v, `converting ${showNum(v)} to a string at ${at(part)}`)
          } else if (typeof v === "boolean") text = v ? "true" : "false"
          else if (v === undefined) text = "undefined"
          else if (v === null) text = "null"
          else if (typeof v === "object" && v.k === "big") text = v.v.toString()
          else throw new Undecided("a string concatenation of an object")
          out = this.join(out, text)
        }
        this.defer(DEFER_DEPTH)
        return out
      }
      case "eq": {
        const nil = [e.l, e.r].some((side) => side.type.k === "null" || side.type.k === "undef")
        const l = this.compared(e.l, nil, scope, fr)
        const r = this.compared(e.r, nil, scope, fr)
        this.compares(l, r)
        this.defer([l, r].some((side) => typeof side === "string") ? READ_DEPTH : TEST_DEPTH)
        try {
          if (isNum(l) && isNum(r)) this.bind()
          const same = strictEquals(l, r)
          return e.negate ? !same : same
        } catch (error) {
          if (error instanceof Fail) throw new Fail(`${error.why} (at ${at(e)})`)
          throw error
        }
      }
      case "rel": {
        // T-P6-20, `emitRel`: two strings by UTF-16 code units (JavaScript's own string `<`), otherwise both through
        // `JsNum.ofJsString` (StringToNumber) and the number order of `JsNum.lt` / `le`.
        const l = this.ev(e.l, scope, fr)
        const r = this.ev(e.r, scope, fr)
        const [a, b] = e.op === "gt" || e.op === "ge" ? [r, l] : [l, r]
        const strict = e.op === "lt" || e.op === "gt"
        this.compares(a, b)
        this.defer(READ_DEPTH)
        if (typeof a === "string" && typeof b === "string") return strict ? a < b : a <= b
        this.bind()
        const toNum = (v: Value): Num => {
          if (typeof v === "string") {
            this.spend(PARSE_COST * v.length)
            return stringToNumberM(v, `ToNumeric of a string at ${at(e)}`)
          }
          if (isNum(v)) return v
          throw new Undecided("a relational comparison of a value that is neither a string nor a number")
        }
        const x = toNum(a)
        const y = toNum(b)
        const shown = e.op === "lt" ? `${showNum(x)} < ${showNum(y)}` : e.op === "le" ? `${showNum(x)} <= ${showNum(y)}` : e.op === "gt" ? `${showNum(y)} > ${showNum(x)}` : `${showNum(y)} >= ${showNum(x)}`
        try {
          return order(x, y, strict, `\`${shown}\``)
        } catch (error) {
          if (error instanceof Fail) throw new Fail(`${error.why} (at ${at(e)})`)
          throw error
        }
      }
      case "not":
        {
          const negated = !this.test(this.ev(e.arg, scope, fr, { held: true }))
          this.defer(2)
          return negated
        }
      case "logic": {
        const tested = use.held === true && e.op !== "nullish" && this.testsHeld(e, scope)
        const to = consumedAt(e, this.types)
        const [l, own] = this.apart(() => this.ev(e.l, scope, fr, { held: tested, lands: false, ...(to === undefined ? {} : { to }) }))
        this.hold(own)
        const evaluateRight = e.op === "and" ? this.test(l) : e.op === "or" ? !this.test(l) : isNil(l)
        if (evaluateRight) return this.branch(e.r, scope, fr, operates(e.r), { held: tested })
        this.choose(own, operates(e.r))
        return l
      }
      case "cond": {
        const test = this.test(this.ev(e.test, scope, fr, { held: true }))
        return this.branch(test ? e.then : e.else, scope, fr, operates(e.then) || operates(e.else))
      }
      case "field": {
        const obj = this.tagged(e.obj, e.name, scope, fr)
        if (isNil(obj)) {
          if (e.optionalChain || this.types.resolve(e.obj.type).k === "option") return undefined
          return fail("unsupported", `reading \`.${e.name}\` of an absent value at ${at(e)}`)
        }
        this.read(obj)
        this.defer(e.name !== "length" ? FIELD_DEPTH : typeof obj === "string" ? READ_DEPTH : LENGTH_DEPTH)
        if (isArr(obj) && e.name === "length") this.sized(obj)
        if (e.name === "length" && (isArr(obj) || typeof obj === "string")) return int(BigInt(isArr(obj) ? obj.a.length : obj.length))
        const plain = this.plainObject(obj, e.obj.type)
        if (plain !== undefined) return this.ownRead(plain, e.name, e, true)
        // The one property of an ES `Map` or `Set` (`TsLean.JsMap.size`, `TsLean.JsSet.size`): a `Map` holds its entries apart from it.
        if (e.name === "size" && (isMap(obj) || isSet(obj))) return this.sizeRead(obj)
        if (!isRec(obj)) throw new Undecided(`the member \`.${e.name}\` of a value that is not a record`)
        // Whether the field is there, not what it holds: a field may hold `undefined`, which its declared type judges (T-P6-220). One
        // that is not there is the `none` of an optional field, which a read at a type with no option unwraps, `unknown` included.
        if (!obj.f.has(e.name) && !isOptionType(this.types.resolve(e.type)) && !isNilType(this.types.resolve(e.type))) {
          return fail("unsupported", `reading the absent field \`.${e.name}\` at ${at(e)}`)
        }
        return this.narrowed(obj.f.get(e.name), e, this.stored(e, scope), `reading \`.${e.name}\` at ${at(e)}`, scope, use)
      }
      case "index":
        return this.indexRead(e, scope, fr, true, use)
      case "call": return this.callExpr(e, scope, fr)
      case "libCall": return this.libCall(e, scope, fr)
      case "extCall":
        throw new Undecided("an external library operation")
      case "object": {
        const f = new Map<string, Value>()
        for (const field of e.fields) f.set(field.name, this.ev(field.value, scope, fr))
        this.defer(1)
        return this.made({ k: "rec", f }, { k: "ref", decl: e.decl }, e)
      }
      case "spreadUpdate": {
        const base = this.ev(e.base, scope, fr, { lands: false })
        if (!isRec(base)) throw new Undecided("a spread of a value that is not a record")
        const f = new Map(base.f)
        for (const field of e.fields) f.set(field.name, this.ev(field.value, scope, fr))
        this.defer(1)
        return this.made({ k: "rec", f }, e.type, e)
      }
      case "spreadMerge": {
        const f = new Map<string, Value>()
        const apply = (sources: readonly (typeof e.sources)[number][]): void => {
          for (const source of sources) {
            if (source.k === "props") for (const field of source.fields) f.set(field.name, this.ev(field.value, scope, fr))
            else if (source.k === "spread") {
              const v = this.ev(source.value, scope, fr, { lands: false })
              if (isNil(v)) continue
              if (!isRec(v)) throw new Undecided("a spread of a value that is not a record")
              for (const [k, x] of v.f) f.set(k, x)
            } else apply(this.test(this.ev(source.test, scope, fr)) ? source.then : source.else)
          }
        }
        apply(e.sources)
        this.defer(DEFER_DEPTH)
        return this.made({ k: "rec", f }, e.type, e)
      }
      case "array": {
        const items: Value[] = []
        for (const [i, item] of e.items.entries()) {
          const v = this.ev(item.value, scope, fr, { listed: item.k === "spread" })
          // The segments are appended from the left (`expr.ts`): each is put after a copy of those before it.
          if (i > 0 && (item.k === "spread" || e.items[i - 1]!.k === "spread")) this.walk(items.length)
          if (item.k === "item") items.push(v)
          else if (isArr(v) || isSet(v)) {
            if (isSet(v)) this.keyed(v)
            for (const member of v.a) items.push(member)
          } else throw new Undecided("a spread of a value that is neither an array nor a set")
        }
        if (e.items.some((item) => item.k === "spread")) this.defer(DEFER_DEPTH)
        return arr(items)
      }
      case "lambda":
        return { k: "fn", params: e.params, body: e.body, scope, result: e.type.k === "fn" ? e.type.result : undefined }
      case "typeTest": {
        const v = e.op === "tagEq" ? this.tagged(e.arg, "_tag", scope, fr) : this.ev(e.arg, scope, fr, { held: true })
        // A tag, the one `typeof` answers included, is a text, compared with the literal.
        this.defer(e.op === "tagEq" || e.op === "typeof" ? READ_DEPTH : TEST_DEPTH)
        switch (e.op) {
          case "isUndef": return v === undefined
          case "isNull": return v === null
          case "isArray": return isArr(v)
          // No value of this run is a `Date` (every `Date` form is `Undecidable`, so it stops the run).
          case "instanceof": return false
          // The test is `x._tag === "…"`, whatever field discriminates the union of `x` (T-P6-158).
          case "tagEq": return isRec(v) && v.f.get("_tag") === e.value
          case "typeof": {
            const tag = v === undefined ? "undefined" : v === null ? "object" : typeof v === "string" ? "string" : typeof v === "boolean" ? "boolean" : isNum(v) ? "number" : v.k === "big" ? "bigint" : v.k === "fn" ? "function" : "object"
            // `typeof x` read as a value (no literal to compare it with) is the tag itself (T-P6-111).
            return e.value === null ? tag : tag === e.value
          }
        }
        return undefined
      }
      case "assumeCast": {
        const assumed: ConversionOverride = { assumed: String(e.assumption) }
        const v = this.value(e.arg, scope, fr, assumed)
        const to = this.types.resolve(e.to)
        if (isNil(v) && !this.takesNil(to)) {
          this.bind()
          return fail("unsupported", `the assumed cast at ${at(e)} (\`${e.assumption}\`) is violated: the value is absent`)
        }
        const violated = (): string => `the assumed cast at ${at(e)} (\`${e.assumption}\`) is violated: the value is not of the type asserted`
        // A nil at a type with one is converted as an option, or into the carrier (`convert.ts#conversion`): only a present value is a member.
        if (!isNil(v) && !this.claims(v, to, e.arg.type, false)) return fail("unsupported", violated())
        return this.judged(v, e.arg, scope, assumed, violated)
      }
      case "yieldStar":
        throw new Undecided("`yield*`")
    }
  }

  /** `a[i]` / `s[i]` (`expr.ts#emitIndex`): a property lookup, `undefined` out of range; read at a type without `undefined` it
   * is narrowed with `getDM` (`unwrap`), which fails on the absent value. A `const x = a[i]` keeps the option instead. An element
   * of `unknown` values is the carrier, absent or not (T-P6-100). A member of a tuple always exists (`emitTupleRead`): it is read
   * as a place declared at the member's type, so only a member that is an option, or `unknown`, is narrowed (T-P6-111). */
  indexRead(e: Extract<TsirExpr, { readonly k: "index" }>, scope: Scope, fr: Frame, unwrap: boolean, use: ConversionOverride = {}): Value {
    const obj = this.ev(e.arr, scope, fr)
    if (isNil(obj) && this.types.resolve(e.arr.type).k === "option") return undefined
    const index = this.ev(e.index, scope, fr)
    const what = `the index read at ${at(e)}`
    this.defer(typeof obj === "string" ? READ_DEPTH : isArr(obj) ? INDEX_DEPTH : DEFER_DEPTH)
    // `v[k]` of an `unknown` value (`TsLean.Unknown.getProp`): no initialiser the translator emits builds a plain object as the carrier.
    if (isUnknownType(e.arr.type)) throw new Undecided("a property read of an `unknown` value")
    const plain = this.plainObject(obj, e.arr.type)
    if (plain !== undefined) {
      if (typeof index !== "string") throw new Undecided("a property read of a plain object by a key that is not a string")
      return this.ownRead(plain, index, e, unwrap)
    }
    let v: Value
    if (isArr(obj)) {
      this.sized(obj)
      if (isNum(index) && index.k === "int" && index.v >= 0n && index.v < BigInt(obj.a.length)) this.walk(Number(index.v) + 1)
      v = isNum(index) && index.k === "int" && index.v >= 0n && index.v < BigInt(obj.a.length) ? obj.a[Number(index.v)] : undefined
    } else if (typeof obj === "string") {
      this.read(obj)
      v = isNum(index) && index.k === "int" && index.v >= 0n && index.v < BigInt(obj.length) ? obj[Number(index.v)] : undefined
    } else if (isRec(obj) && typeof index === "string") {
      v = obj.f.get(index)
    } else {
      throw new Undecided("an index read of a value that is neither an array, a string nor a record")
    }
    if (readsCarrierElement(e, this.program.facts.types)) return this.extracted(v, e.type, what)
    const tuple = tupleOfType(e.arr.type, this.program.facts.types)
    if (tuple !== undefined && isNum(index) && index.k === "int") {
      const member = tuple.elems[Number(index.v)]
      if (member !== undefined) return this.narrowed(v, e, member, what, scope, use)
    }
    const resolved = this.types.resolve(e.type)
    if (unwrap && v === undefined && !isOptionType(resolved) && !isNilType(resolved)) {
      this.bind()
      return fail("unsupported", `${what} is out of range, where its type has no \`undefined\``)
    }
    // An absent element is judged above; a `const x = a[i]` keeps it.
    return v === undefined ? v : this.narrowed(v, e, this.stored(e, scope), what, scope, use)
  }

  /** The string-keyed plain object `v` is, read at the type `type` (`expr.ts#plainObjectOf`). An ES `Map` has the same carrier, and
   * only the type tells them apart: the `map` marked `plain`. */
  plainObject(v: Value, type: TsirType): MapV | undefined {
    const held = this.present(type)
    return isMap(v) && held.k === "map" && held.plain === true ? v : undefined
  }

  /** `m.size` / `s.size`: the number of entries. Lean builds the whole carrier to count them, and compares its keys to build it. */
  sizeRead(held: MapV | SetV): Value {
    const entries = isMap(held) ? held.e.length : held.a.length
    this.walk(entries)
    this.keyed(held)
    this.defer(LENGTH_DEPTH)
    return int(BigInt(entries))
  }

  /** `o[k]` / `o.k` of a string-keyed plain object (`expr.ts#emitPlainObjectRead`, `TsLean.JsMap.ownGetM`): the own value, else
   * `undefined`, a model failure for a key the object inherits from `Object.prototype`. Read at a type that is no option (`unwrap`)
   * a key it does not own fails, and so does an own nil at a type without one. */
  ownRead(o: MapV, key: string, e: TsirExpr, unwrap: boolean): Value {
    this.keyed(o, key)
    this.bind()
    const own = o.e.find(([k]) => k === key)
    if (own === undefined && OBJECT_PROTOTYPE_KEYS.has(key)) {
      return fail("unsupported", `reading \`${key}\`, which the object does not own and \`Object.prototype\` defines, at ${at(e)}`)
    }
    const v = own?.[1]
    if (!unwrap || isOptionType(this.types.resolve(e.type))) return v
    this.bind()
    return own === undefined || (isNil(v) && !this.takesNil(e.type)) ? fail("unsupported", `reading the absent property \`${key}\` at ${at(e)}, where its type has no \`undefined\``) : v
  }

  /** The branch `e` of a short-circuit form, whose test is the value in hand; `bound`: see {@link choose}. */
  branch(e: TsirExpr, scope: Scope, fr: Frame, bound: boolean, use: ConversionOverride = {}): Value {
    const inner: Frame = { depth: fr.depth + BLOCK_DEPTH }
    this.note(inner.depth)
    const [v, own] = this.apart(() => this.ev(e, scope, inner, use))
    this.choose(own, bound)
    return v
  }

  /** The value of a short-circuit form is one of depth `own`, and what its test put off is in hand. Where a branch does an operation,
   * taken or not, the emission binds the form (`bound`, `expr.ts#conditionalBinding`) and the kernel tests to go on; else the choice is
   * put off with the test, also when the test itself is an operation. */
  choose(own: Held, bound: boolean): void {
    const tested = this.held()
    this.hold(own)
    if (bound) return
    this.deferred = Math.max(this.deferred, tested.deferred, tested.unread)
    this.defer(BRANCH_DEPTH)
  }

  callExpr(e: Extract<TsirExpr, { readonly k: "call" }>, scope: Scope, fr: Frame): Value {
    const args = e.args.map((a) => this.apart(() => this.ev(a, scope, fr)))
    const callee = String(e.callee)
    let f: Value
    if (callee.startsWith("l:")) {
      const cell = scope.find(callee)
      if (cell === undefined) throw new Undecided(`the unknown local function \`${callee}\``)
      f = cell.v
      if (isNil(f)) return fail("unsupported", `calling an absent function at ${at(e)}`)
    } else {
      const decl = this.program.declaration(callee)
      if (decl === undefined) throw new Undecided(`the unknown function \`${callee}\``)
      f = decl.kind === "function" ? this.functionValue(decl.node) : decl.kind === "constant" ? this.constantValue(callee) : undefined
    }
    if (!isFn(f)) throw new Undecided(`a call of \`${callee}\`, which is not a function`)
    const result = this.call(f, args.map(([v]) => v), fr, args.map(([, held]) => held))
    // Judged only where the emission checks it, a type predicate having claimed another result: one given at `() => void` is dropped.
    if (this.asked(scope, (ctx) => checksResult(e, ctx), false) && !this.holds(result, e.type)) return fail("unsupported", `calling \`${idName(callee)}\` at ${at(e)} (a result of a type it does not have)`)
    return result
  }

  libCall(e: Extract<TsirExpr, { readonly k: "libCall" }>, scope: Scope, fr: Frame): Value {
    const form: FormId | null = e.form
    if (form === null) throw new Undecided(`the library call \`${e.model}\` (no facade form)`)
    const receiver = e.receiver === null ? undefined : this.ev(e.receiver, scope, fr)
    // `o?.f(x)`: an absent receiver skips the call and its arguments.
    if (e.receiver !== null && isNil(receiver) && this.types.resolve(e.receiver.type).k === "option") return undefined
    const listed = this.unread
    this.unread = 0
    const args = e.args.map((a) => this.ev(a, scope, fr))
    this.bind()
    // `form` is a `FormId` by its type; a module that skipped the schema may still hold another id, which has no row either.
    const row: ReferenceRow | Undecidable = REFERENCE[form] ?? noReference(form)
    if ("undecidable" in row) throw new Undecided(row.undecidable)
    // A constant the form looks at is evaluated here; another one stays put off.
    if (row.looks === "arguments") this.unread = 0
    if (row.looks !== "receiver") this.deferred = Math.max(this.deferred, listed)
    this.within()
    const v = row.answer(new ReferenceCall(this, form, receiver, args, fr, at(e), e.type))
    this.defer(row.nests)
    return v
  }
}

/** The own names of `Object.prototype` (`TsLean.JsMap.objectPrototypeKeys`), compared with the running Node in
 * `constant-from-plain-object.test.ts`. */
export const OBJECT_PROTOTYPE_KEYS: ReadonlySet<string> = new Set([
  "constructor", "hasOwnProperty", "isPrototypeOf", "propertyIsEnumerable", "toLocaleString", "toString", "valueOf",
  "__proto__", "__defineGetter__", "__defineSetter__", "__lookupGetter__", "__lookupSetter__",
])

/** `JsKey.sameValueZeroM`: numbers by SameValueZero (two `frac` fail), strings and booleans exactly. */
function keyEq(a: Value, b: Value): boolean {
  if (isNum(a) && isNum(b)) return sameValueZero(a, b)
  if (typeof a === "string" || typeof b === "string" || typeof a === "boolean" || typeof b === "boolean") return a === b
  return false
}

/* ------------------------------------------------------------------ *
 * The library calls: one row per call form
 * ------------------------------------------------------------------ */

/** One library call of the run, its receiver and arguments evaluated and its own bind charged: what a row works from. */
class ReferenceCall {
  readonly run: Run
  readonly form: FormId
  readonly receiver: Value
  readonly args: readonly Value[]
  readonly fr: Frame
  /** The source position, for the message of a failure. */
  readonly where: string
  /** The type of the call: on an optional chain, with the chain's `undefined`. */
  readonly type: TsirType

  constructor(run: Run, form: FormId, receiver: Value, args: readonly Value[], fr: Frame, where: string, type: TsirType) {
    this.run = run
    this.form = form
    this.receiver = receiver
    this.args = args
    this.fr = fr
    this.where = where
    this.type = type
  }

  /** `v`, an element a callback kept, at the `type` the call gives it: when the callback is a type predicate the emission
   * narrows it (`expr.ts#predicateNarrowing`), and a claim that is false of it fails (T-P6-161). */
  claimed(v: Value, type: TsirType): Value {
    return this.run.holds(v, type) ? v : fail("unsupported", `an element kept by the type predicate of \`${this.form}\` at ${this.where} (narrowed to a type it does not have)`)
  }

  /** The elements of the receiver, an array. */
  list(): readonly Value[] {
    if (isArr(this.receiver)) return this.receiver.a
    throw new Undecided(`the library call \`${this.form}\` on a value that is not an array`)
  }

  callback(): Fn {
    const f = this.args[0]
    if (!isFn(f)) throw new Undecided(`the library call \`${this.form}\` with a callback that is not a function value`)
    return f
  }

  /** Run the callback over the list. `build`: how deep an element nests behind those after it. `extra` gives the arguments before
   * the index, the element last; the first of two is what the callback answered before. */
  each(f: Fn, xs: readonly Value[], build: number, withIndex: boolean, extra: (x: Value) => readonly Value[], visit: (result: Value, x: Value) => boolean): void {
    const listed = this.run.deferred
    let answered = listed
    let all = listed
    for (let i = 0; i < xs.length; i++) {
      this.run.spend(NODE_COST)
      const args = extra(xs[i])
      const held = [...(args.length > 1 ? [answered] : []), listed].map((deferred) => ({ deferred, unread: 0 }))
      const result = this.run.call(f, [...args, ...(withIndex ? [int(BigInt(i))] : [])], { depth: this.fr.depth + build * (i + 1) }, held)
      answered = this.run.deferred
      all = Math.max(all, answered)
      this.run.deferred = all
      if (visit(result, xs[i])) return
    }
  }

  /** The list of the call, or `n` elements, is gone through, each nested behind those after it by `build`. */
  walk(n: number, build = 0): void {
    this.run.walk(n)
    this.run.note(this.fr.depth + build * n)
  }

  /** The arguments, all numbers. */
  nums(): readonly Num[] {
    return this.args.map((a) => {
      if (!isNum(a)) throw new Undecided(`\`${this.form}\` over a value that is not a number`)
      return a
    })
  }

  /** The first argument, a number. */
  num1(): Num {
    const [a] = this.nums()
    if (a === undefined) throw new Undecided(`\`${this.form}\` without an argument`)
    return a
  }
}

type Answer = (call: ReferenceCall) => Value

/** The reference evaluation of one call form: what it answers, and how deep the form nests on what it is given, beside what `answer`
 * itself puts off where that depends on the arguments. */
export interface ReferenceRow {
  readonly answer: Answer
  readonly nests: Nesting
  /** What the form looks at to answer: the list it goes through, or the kind of each number. */
  readonly looks?: "receiver" | "arguments"
}
const row = (answer: Answer, nests: Nesting, looks?: ReferenceRow["looks"]): ReferenceRow => ({ answer, nests, ...(looks === undefined ? {} : { looks }) })

/** A call form with no reference evaluation: the run that calls it stops undecided, with this reason. */
export interface Undecidable {
  readonly undecidable: string
}

function noReference(form: string): Undecidable {
  return { undecidable: `the library call \`${form}\` (no reference row)` }
}

// A `:idx` form is its plain form with the index passed to the callback: one builder, two rows.

const mapRow = (withIndex: boolean): Answer => (call) => {
  const out: Value[] = []
  call.each(call.callback(), call.list(), BUILD_DEPTH, withIndex, (x) => [x], (r) => { out.push(r); return false })
  return arr(out)
}

const filterRow = (withIndex: boolean): Answer => (call) => {
  const out: Value[] = []
  call.each(call.callback(), call.list(), BUILD_DEPTH, withIndex, (x) => [x], (r, x) => { if (call.run.test(r)) out.push(x); return false })
  const type = call.run.types.resolve(call.type)
  const list = type.k === "option" ? call.run.types.resolve(type.some) : type
  // A discarded `o?.xs.filter(p)` is no list.
  if (list.k === "array") for (const x of out) call.claimed(x, list.elem)
  return arr(out)
}

const findRow = (withIndex: boolean): Answer => (call) => {
  let found: Value = undefined
  call.each(call.callback(), call.list(), 0, withIndex, (x) => [x], (r, x) => { if (call.run.test(r)) { found = call.claimed(x, call.type); return true } return false })
  return found
}

const someRow = (withIndex: boolean): Answer => (call) => {
  let hit = false
  call.each(call.callback(), call.list(), 0, withIndex, (x) => [x], (r) => { if (call.run.test(r)) { hit = true; return true } return false })
  return hit
}

const everyRow = (withIndex: boolean): Answer => (call) => {
  let all = true
  call.each(call.callback(), call.list(), 0, withIndex, (x) => [x], (r) => { if (!call.run.test(r)) { all = false; return true } return false })
  return all
}

const reduceRow = (withIndex: boolean): Answer => (call) => {
  let acc: Value = call.args[1]
  call.each(call.callback(), call.list(), 0, withIndex, (x) => [acc, x], (r) => { acc = r; return false })
  return acc
}

/** `flat` (one level) and `concat`: an array contributes its members, any other value itself. */
function spliced(run: Run, into: Value[], xs: readonly Value[]): Arr {
  for (const x of xs) {
    run.walk(into.length)
    if (isArr(x)) for (const member of x.a) into.push(member)
    else into.push(x)
  }
  return arr(into)
}

function sliceRow(call: ReferenceCall): Value {
  const xs = call.list()
  call.run.sized(call.receiver as Arr)
  const bound = (v: Value | undefined, dflt: Num): bigint => {
    const n = v === undefined ? dflt : v
    if (!isNum(n)) throw new Undecided("a slice bound that is not a number")
    const len = BigInt(xs.length)
    switch (n.k) {
      case "int": return n.v < 0n ? (len + n.v > 0n ? len + n.v : 0n) : (n.v < len ? n.v : len)
      case "nan": return 0n
      case "frac": return fail("nonIntegral", `\`slice(<a non-integral number>)\` at ${call.where}`)
      case "pinf": return len
      case "ninf": return 0n
    }
  }
  const s = bound(call.args[0], int(0n))
  const t = bound(call.args[1], int(BigInt(xs.length)))
  call.run.walk(Number(t > s ? t : s))
  return arr(xs.slice(Number(s), Number(t > s ? t : s)))
}

function arrayAtRow(call: ReferenceCall): Value {
  const xs = call.list()
  call.run.sized(call.receiver as Arr)
  call.run.walk(xs.length)
  const i = call.args[0]
  if (!isNum(i)) throw new Undecided("an `at` index that is not a number")
  switch (i.k) {
    case "int": {
      const j = i.v < 0n ? BigInt(xs.length) + i.v : i.v
      return j >= 0n && j < BigInt(xs.length) ? xs[Number(j)] : undefined
    }
    case "nan": return xs[0]
    case "frac": return fail("nonIntegral", `\`at(<a non-integral number>)\` at ${call.where}`)
    default: return undefined
  }
}

/** `includes` / `indexOf` of a number: the first index whose element is the `same` number, or `-1`. */
function searchNumber(call: ReferenceCall, same: (y: Num, x: Num) => boolean): number {
  const x = call.args[0]
  if (!isNum(x)) throw new Undecided("a search for a value that is not a number")
  const xs = call.list()
  for (let i = 0; i < xs.length; i++) {
    const y = xs[i]
    if (!isNum(y)) throw new Undecided("a search over a list that is not of numbers")
    call.run.spend(NUMBER_KEY_COST)
    if (same(y, x)) return i
  }
  return -1
}

/** The order `keys` are read in when they are sorted, stably, and how often each pair of positions is compared: the merge sort of
 * `Array.lean` (`mergeSortWith`, which compares the other way round as well before it takes from the right; `stableSort`). */
function merged<K>(keys: readonly K[], le: (a: K, b: K) => boolean, compare: (a: K, b: K) => void, both: boolean): readonly number[] {
  const sort = (xs: readonly number[]): readonly number[] => {
    if (xs.length < 2) return xs
    const half = both ? Math.floor(xs.length / 2) : Math.ceil(xs.length / 2)
    const [left, right] = [sort(xs.slice(0, half)), sort(xs.slice(half))]
    const out: number[] = []
    let [i, j] = [0, 0]
    while (i < left.length && j < right.length) {
      const [a, b] = [keys[left[i]!]!, keys[right[j]!]!]
      compare(a, b)
      if (le(a, b)) out.push(left[i++]!)
      else {
        if (both) compare(b, a)
        out.push(right[j++]!)
      }
    }
    return [...out, ...left.slice(i), ...right.slice(j)]
  }
  return sort(keys.map((_, i) => i))
}

/** `sort()` / `toSorted()` (`sortDefault`, `sortDefaultStr`): by the text of each element, in code units. A list of one is never
 * compared; of two or more, each number is written, and one outside the model fails. */
const sortDefaultRow: Answer = (call) => {
  const xs = call.list()
  call.walk(xs.length, BUILD_DEPTH)
  if (xs.length < 2) return arr(xs)
  const written = xs.map((x) => {
    if (typeof x === "string") {
      call.run.read(x)
      return x
    }
    if (isNum(x)) return toJsString(x, `\`${call.form.replace(/^Array\.|:.*$/g, "")}()\` at ${call.where}`)
    throw new Undecided(`\`${call.form}\` over a value that is neither a number nor a string`)
  })
  const texts = typeof xs[0] === "string"
  const compare = (a: string, b: string): void => {
    if (texts) call.run.reads(SORT_UNIT_COST * sharedPrefix(a, b))
    call.run.spend(texts ? SORT_TEXT_COST : SORT_NUMBER_COST + DIGIT_COST * (a.length + b.length))
  }
  return arr(merged(written, (a, b) => a <= b, compare, !texts).map((i) => xs[i]!))
}

/** `sort(compare)` / `toSorted(compare)` (`TsLean.Array.toSorted`): the comparator is called on every ordered pair, an element with
 * itself included, and its signs must be those of an order. */
const sortCompareRow: Answer = (call) => {
  const xs = call.list()
  if (xs.length < 2) return arr(xs)
  const f = call.callback()
  const what = `\`${call.form.replace(/^Array\.|:.*$/g, "")}(compare)\` at ${call.where}`
  const listed = call.run.held()
  const signs = xs.map((a) => xs.map((b) => {
    call.run.spend(SORT_PAIR_COST + xs.length)
    let sign: Value
    try {
      sign = call.run.call(f, [a, b], call.fr, [listed, listed])
    } catch (error) {
      if (error instanceof Thrown) return fail("unsupported", `${what}, whose comparator throws`)
      throw error
    }
    if (!isNum(sign)) throw new Undecided(`\`${call.form}\` with a comparator that answers no number`)
    if (sign.k === "frac") return fail("nonIntegral", `${what}, whose comparator answers <a non-integral number>`)
    return sign.k === "pinf" ? 1 : sign.k === "ninf" ? -1 : sign.k === "nan" || sign.v === 0n ? 0 : sign.v > 0n ? 1 : -1
  }))
  call.run.hold(listed)
  const order = merged(xs.map((_, i) => i), (i, j) => signs[i]![j]! <= 0, () => {}, false)
  // The rank of each element grows where the comparator puts one strictly before the next (`denseRanks`).
  const ranks: number[] = []
  order.forEach((i, at) => { ranks[i] = at === 0 ? 0 : ranks[order[at - 1]!]! + (signs[order[at - 1]!]![i]! < 0 ? 1 : 0) })
  if (!signs.every((row, i) => row.every((sign, j) => sign === Math.sign(ranks[i]! - ranks[j]!)))) {
    return fail("unsupported", `${what}, whose comparator is no consistent order of the elements`)
  }
  return arr(order.map((i) => xs[i]!))
}

function splitRow(call: ReferenceCall): Value {
  const s = call.receiver
  if (typeof s !== "string") throw new Undecided("`split` on a value that is not a string")
  const [sep, max] = call.args
  const limit = max === undefined ? 4294967295n : isNum(max) ? toUint32(max) : undefined
  if (limit === undefined) throw new Undecided("a `split` limit that is not a number")
  if (limit === 0n) return arr([])
  if (sep === undefined) return arr([s])
  call.run.read(s)
  call.run.read(sep)
  if (typeof sep !== "string") throw new Undecided("a `split` separator that is not a string")
  if (sep !== "") call.run.searches(s, sep, Number(limit))
  return arr(s.split(sep, Number(limit)))
}

function stringAtRow(call: ReferenceCall): Value {
  const s = call.receiver
  if (typeof s !== "string") throw new Undecided("`at` on a value that is not a string")
  const i = call.args[0]
  if (!isNum(i)) throw new Undecided("an `at` index that is not a number")
  if (i.k === "frac") return fail("nonIntegral", `\`at(<a non-integral number>)\` at ${call.where}`)
  if (i.k === "pinf" || i.k === "ninf") return undefined
  const n = i.k === "nan" ? 0n : i.v
  call.run.read(s)
  const k = n < 0n ? BigInt(s.length) + n : n
  return k >= 0n && k < BigInt(s.length) ? s[Number(k)] : undefined
}

const extremumRow = (max: boolean): Answer => (call) => {
  call.run.spend(ARGUMENT_COST * call.args.length)
  call.run.defer(ARGUMENT_DEPTH * (call.args.length - 1))
  return extremum(call.nums(), max)
}

function powRow(call: ReferenceCall): Value {
  const [a, b] = call.nums()
  return pow(a!, b!)
}

const isFiniteRow: Answer = (call) => {
  const a = call.num1()
  return a.k === "int" || a.k === "frac"
}

const isNaNRow: Answer = (call) => call.num1().k === "nan"

function setHasRow(call: ReferenceCall): Value {
  const set = call.receiver
  if (!isSet(set)) throw new Undecided("`has` on a value that is not a set")
  const key = call.args[0]
  call.run.keyed(set, key)
  call.run.defer(isNum(key) ? SETTLED : keyDepth(key))
  return set.a.some((held) => keyEq(held, key))
}

const UNSEEDED: Seeding = { texts: [], compares: 0, shared: 0 }

/** The steps of comparing the key `k` with another, beside the units the two share. */
const keyCost = (k: Value): number => (isNum(k) ? NUMBER_KEY_COST : TEXT_KEY_COST)

/** The depth of comparing the key `k`, a text or a boolean, with those of a map or a set. */
const keyDepth = (k: Value): number => (typeof k === "string" ? READ_DEPTH : TEST_DEPTH)

/** The building of a map or a set, key after key. Keys that are numbers are compared by the call; other ones when the map or the set
 * is read ({@link Run.keyed}). */
class Seeds implements Seeding {
  readonly texts: string[] = []
  compares = 0
  shared = 0
  readonly run: Run
  constructor(run: Run) {
    this.run = run
  }
  /** `key` is the key of the next element of the list. */
  seeds(key: Value): void {
    if (!isNum(key)) this.run.defer(SEED_DEPTH)
  }
  /** `key` is compared with `times` keys. */
  compared(key: Value, times: number): void {
    if (isNum(key)) this.run.spend(times * keyCost(key))
    else this.compares += times * keyCost(key)
  }
  /** Where `key` is among the keys `held`, or -1. */
  find(held: readonly Value[], key: Value): number {
    if (typeof key === "string") this.texts.push(key)
    return held.findIndex((k) => {
      this.compared(key, 1)
      if (typeof k === "string" && typeof key === "string") this.shared += KEY_COST * sharedPrefix(k, key)
      return keyEq(k, key)
    })
  }
}

/** `JsSet.ofValues(M)`: seed by `add`, a number key compared with `sameValueZeroM` (two `frac` keys fail). */
function setOfArrayRow(call: ReferenceCall): Value {
  const src = call.args[0]
  if (!isArr(src)) throw new Undecided("`new Set` of a value that is not an array")
  const out: Value[] = []
  const seeding = new Seeds(call.run)
  for (const key of src.a) {
    seeding.seeds(key)
    if (seeding.find(out, key) < 0) out.push(key)
  }
  return { k: "set", a: out, seeded: seeding }
}

function setCopyRow(call: ReferenceCall): Value {
  const src = call.args[0]
  if (!isSet(src)) throw new Undecided("`new Set` of a value that is not a set")
  return src
}

function mapGetRow(call: ReferenceCall): Value {
  const map = call.receiver
  if (!isMap(map)) throw new Undecided("`get` on a value that is not a map")
  call.run.keyed(map, call.args[0])
  if (!isNum(call.args[0])) call.run.defer(keyDepth(call.args[0]))
  return map.e.find(([key]) => keyEq(key, call.args[0]))?.[1]
}

function mapCopyRow(call: ReferenceCall): Value {
  const src = call.args[0]
  if (!isMap(src)) throw new Undecided("`new Map` of a value that is not a map")
  return src
}

/** `JsMap.ownEntries`: the pairs in the carrier's order, which is [[OwnPropertyKeys]] order. */
function ownEntriesRow(call: ReferenceCall): Value {
  const o = call.args[0]
  if (!isMap(o)) throw new Undecided("`Object.entries` of a value that is not a plain object")
  call.walk(o.e.length)
  call.run.keyed(o, undefined, true)
  return arr(o.e.map(([k, v]) => arr([k, v])))
}

/** The number an array-index name stands for (ECMA-262 §6.1.7, `JsMap.arrayIndex?`), or `undefined`. */
function arrayIndex(key: Value): number | undefined {
  return typeof key === "string" && /^(?:0|[1-9]\d{0,9})$/.test(key) && Number(key) <= 4294967294 ? Number(key) : undefined
}

/** `JsMap.fromEntries`: the map of the pairs, its array-index names first, ascending. */
function fromEntriesRow(call: ReferenceCall): Value {
  const built = mapOfPairs(call, "`Object.fromEntries`")
  if (built.e.some(([k]) => typeof k !== "string")) throw new Undecided("`Object.fromEntries` of an entry whose key is not a string")
  const indices = built.e.filter(([k]) => arrayIndex(k) !== undefined).sort(([a], [b]) => arrayIndex(a)! - arrayIndex(b)!)
  // Each index is inserted before the first that is not below it, from the last on (`sortByIndex`).
  const names = built.e.flatMap(([k]) => arrayIndex(k) ?? [])
  const passed = names.reduce((n, x, i) => n + 1 + names.slice(i + 1).filter((y) => y < x).length, 0)
  call.run.spend(ENTRY_COST * (built.e.length + 2 * passed))
  return { k: "map", e: [...indices, ...built.e.filter(([k]) => arrayIndex(k) === undefined)], ...(built.seeded === undefined ? {} : { seeded: built.seeded }) }
}

/** `JsString.trim`, `trimStart`, `trimEnd`: the white space of ECMA-262 §22.1.3.32, as `String.prototype.trim` strips it. */
const trimRow = (member: "trim" | "trimStart" | "trimEnd"): Answer => (call) => {
  const s = call.receiver
  if (typeof s !== "string") throw new Undecided(`\`${member}\` on a value that is not a string`)
  call.run.read(s)
  return s[member]()
}

const mapOfEntriesRow: Answer = (call) => mapOfPairs(call, "`new Map`")

/** `JsMap.ofEntries(M)`: the pairs of the argument `set` in order into the empty map. `form`: the call, for a message. */
function mapOfPairs(call: ReferenceCall, form: string): MapV {
  const src = call.args[0]
  if (!isArr(src)) throw new Undecided(`${form} of a value that is not an array`)
  const entries: [Value, Value][] = []
  const seeding = new Seeds(call.run)
  for (const pair of src.a) {
    if (!isArr(pair) || pair.a.length !== 2) throw new Undecided(`${form} of an entry that is not a pair`)
    seeding.seeds(pair.a[0])
    const keys = entries.map(([k]) => k)
    const known = seeding.find(keys, pair.a[0])
    if (known >= 0) {
      // `set` of a key that is there compares it with every key once more.
      seeding.compared(pair.a[0], keys.length)
      entries[known] = [entries[known]![0], pair.a[1]]
    }
    else entries.push([pair.a[0], pair.a[1]])
  }
  return { k: "map", e: entries, seeded: seeding }
}

/** `TsLean.Json.stringify` (T-P5-06): a number is `toJsString`'s digits (NaN and the infinities `null`), a string
 * `QuoteJSONString` (the host's well-formed `JSON.stringify` of a string, ES2019), an absent value `null`, an array
 * or tuple its elements in order. The form admits no other value (`jsonStringifyRejection`). */
function stringifyRow(call: ReferenceCall): Value {
  const encode = (v: Value, depth: number): string => {
    call.run.spend(BIND_COST)
    if (v === null || v === undefined) return "null"
    if (typeof v === "string") {
      call.run.read(v)
      return JSON.stringify(v)
    }
    if (typeof v === "boolean") return v ? "true" : "false"
    if (isNum(v)) return v.k === "nan" || v.k === "pinf" || v.k === "ninf" ? "null" : call.run.written(v, `\`JSON.stringify\` at ${call.where}`)
    if (isArr(v)) {
      const parts = v.a.map((x, i) => {
        call.run.note(depth + BUILD_DEPTH * (i + 1))
        return encode(x, depth + BUILD_DEPTH * (i + 1))
      })
      return `[${parts.join(",")}]`
    }
    throw new Undecided("`JSON.stringify` of a value that is not a number, string, boolean, null, array or tuple")
  }
  return encode(call.args[0], call.fr.depth)
}

// `lean/TsLean/Global.lean` (T-P6-18), row by row, including where it fails the model.

function parseIntRow(call: ReferenceCall): Value {
  const [s, radix] = call.args
  if (typeof s !== "string") throw new Undecided("`parseInt` of a value that is not a string")
  if (radix !== undefined && !isNum(radix)) throw new Undecided("a `parseInt` radix that is not a number")
  call.run.parsed(s)
  return parseIntM(s, radix, `\`parseInt\` at ${call.where}`)
}

function parseFloatRow(call: ReferenceCall): Value {
  const s = call.args[0]
  if (typeof s !== "string") throw new Undecided("`parseFloat` of a value that is not a string")
  call.run.parsed(s)
  return parseFloatM(s, `\`parseFloat\` at ${call.where}`)
}

function toStringRow(call: ReferenceCall): Value {
  const a = call.args[0]
  call.run.defer(isNum(a) ? SETTLED : typeof a === "boolean" ? READ_DEPTH : KEEP_DEPTH)
  if (typeof a === "string") return a
  if (typeof a === "boolean") return a ? "true" : "false"
  if (isNum(a)) return call.run.written(a, `\`String\` at ${call.where}`)
  throw new Undecided("`String` of a value that is not a number, a string or a boolean")
}

function toNumberRow(call: ReferenceCall): Value {
  const a = call.args[0]
  call.run.defer(typeof a === "string" ? SETTLED : typeof a === "boolean" ? BRANCH_DEPTH : KEEP_DEPTH)
  if (typeof a === "string") {
    call.run.parsed(a)
    return stringToNumberM(a, `\`Number\` at ${call.where}`)
  }
  if (typeof a === "boolean") return int(a ? 1n : 0n)
  if (isNum(a)) return a
  throw new Undecided("`Number` of a value that is not a number, a string or a boolean")
}

function toBooleanRow(call: ReferenceCall): Value {
  const a = call.args[0]
  if (typeof a === "string" || typeof a === "boolean" || isNum(a)) return call.run.test(a)
  throw new Undecided("`Boolean` of a value that is not a number, a string or a boolean")
}

/** The reference evaluation of every call form (D-03: a closed table, exhaustive at compile time). A form added to
 * `FORM_IDS` fails `tsc` here until it is decided: a row, or `noReference` (never a row that answers `undefined` for a
 * form nobody modelled, which would be a `completes` verdict for a constant whose proof Lean cannot finish). */
export const REFERENCE: { readonly [F in FormId]: ReferenceRow | Undecidable } = {
  "Array.map": row(mapRow(false), DEFER_DEPTH, "receiver"),
  "Array.map:idx": row(mapRow(true), DEFER_DEPTH, "receiver"),
  "Array.filter": row(filterRow(false), DEFER_DEPTH, "receiver"),
  "Array.filter:idx": row(filterRow(true), DEFER_DEPTH, "receiver"),
  "Array.find": row(findRow(false), DEFER_DEPTH, "receiver"),
  "Array.find:idx": row(findRow(true), DEFER_DEPTH, "receiver"),
  "Array.some": row(someRow(false), SETTLED, "receiver"),
  "Array.some:idx": row(someRow(true), SETTLED, "receiver"),
  "Array.every": row(everyRow(false), SETTLED, "receiver"),
  "Array.every:idx": row(everyRow(true), SETTLED, "receiver"),
  "Array.reduce": row(reduceRow(false), DEFER_DEPTH, "receiver"),
  "Array.reduce:idx": row(reduceRow(true), DEFER_DEPTH, "receiver"),
  "Array.flat": row((call) => spliced(call.run, [], call.list()), DEFER_DEPTH),
  "Array.slice": row(sliceRow, SLICE_DEPTH),
  "Array.at": row(arrayAtRow, INDEX_DEPTH),
  "Array.concat": row((call) => spliced(call.run, [...call.list()], call.args), DEFER_DEPTH),
  "Array.includes:num": row((call) => searchNumber(call, sameValueZero) >= 0, SETTLED),
  "Array.includes:unknown": noReference("Array.includes:unknown"),
  "Array.indexOf:num": row((call) => int(BigInt(searchNumber(call, strictEq))), SETTLED),
  "Array.sort:default": row(sortDefaultRow, READ_DEPTH),
  "Array.sort:cmp": row(sortCompareRow, DEFER_DEPTH),
  "Array.toSorted:default": row(sortDefaultRow, READ_DEPTH),
  "Array.toSorted:cmp": row(sortCompareRow, DEFER_DEPTH),
  // Decided to stop the run, with a reason of its own: not a form without a row.
  "Array.isArray": row(() => { throw new Undecided("`Array.isArray`") }, 0),
  "String.split": row(splitRow, READ_DEPTH),
  "String.at": row(stringAtRow, READ_DEPTH),
  "String.includes": noReference("String.includes"),
  "String.trim": row(trimRow("trim"), READ_DEPTH),
  "String.trimStart": row(trimRow("trimStart"), READ_DEPTH),
  "String.trimEnd": row(trimRow("trimEnd"), READ_DEPTH),
  "String.replace:regexp": noReference("String.replace:regexp"),
  "String.split:regexp": noReference("String.split:regexp"),
  "RegExp.literal": noReference("RegExp.literal"),
  "RegExp.test": noReference("RegExp.test"),
  "RegExp.exec": noReference("RegExp.exec"),
  "String.match:regexp": noReference("String.match:regexp"),
  "String.search:regexp": noReference("String.search:regexp"),
  "String.replaceAll:regexp": noReference("String.replaceAll:regexp"),
  "String.matchAll:regexp": noReference("String.matchAll:regexp"),
  "String.replace:regexp:fn": noReference("String.replace:regexp:fn"),
  "String.replaceAll:regexp:fn": noReference("String.replaceAll:regexp:fn"),
  "Math.max": row(extremumRow(true), 0, "arguments"),
  "Math.min": row(extremumRow(false), 0, "arguments"),
  "Math.floor": row((call) => rounding(call.num1(), "floor"), KEEP_DEPTH, "arguments"),
  "Math.ceil": row((call) => rounding(call.num1(), "ceil"), KEEP_DEPTH, "arguments"),
  "Math.trunc": row((call) => rounding(call.num1(), "trunc"), KEEP_DEPTH, "arguments"),
  "Math.round": row((call) => rounding(call.num1(), "round"), KEEP_DEPTH, "arguments"),
  "Math.abs": row((call) => abs(call.num1()), KIND_DEPTH, "arguments"),
  "Math.sign": row((call) => sign(call.num1()), KIND_DEPTH, "arguments"),
  "Math.pow": row(powRow, SETTLED),
  // `Number.isInteger` / `isFinite` / `isNaN` (T-P2-26): the total `JsNum` predicates of `Num.lean`.
  "Number.isInteger": row((call) => call.num1().k === "int", KIND_DEPTH),
  "Number.isFinite": row(isFiniteRow, KIND_DEPTH),
  "Number.isNaN": row(isNaNRow, KIND_DEPTH),
  "Set.has": row(setHasRow, 0),
  "Map.get": row(mapGetRow, DEFER_DEPTH),
  "Map.new": row(() => ({ k: "map", e: [] }), 0),
  "Map.new:copy": row(mapCopyRow, KEEP_DEPTH),
  "Map.new:entries": row(mapOfEntriesRow, DEFER_DEPTH),
  "Set.new": row(() => ({ k: "set", a: [] }), 0),
  "Set.new:array": row(setOfArrayRow, DEFER_DEPTH),
  "Set.new:copy": row(setCopyRow, KEEP_DEPTH),
  "JSON.stringify": row(stringifyRow, READ_DEPTH),
  "JSON.parse": noReference("JSON.parse"),
  "Object.hasOwn:unknown": noReference("Object.hasOwn:unknown"),
  "Object.keys:unknown": noReference("Object.keys:unknown"),
  "Object.values:unknown": noReference("Object.values:unknown"),
  "Object.entries:record": row(ownEntriesRow, DEFER_DEPTH),
  "Object.fromEntries:record": row(fromEntriesRow, INDEX_DEPTH),
  "Reflect.has:unknown": noReference("Reflect.has:unknown"),
  "globalThis.parseInt": row(parseIntRow, SETTLED),
  "globalThis.parseFloat": row(parseFloatRow, SETTLED),
  // The global `isNaN` / `isFinite` (T-P6-18): the form accepts a number only, whose ToNumber is itself.
  "globalThis.isNaN": row(isNaNRow, KIND_DEPTH),
  "globalThis.isFinite": row(isFiniteRow, KIND_DEPTH),
  "globalThis.String": row(toStringRow, 0),
  "globalThis.Number": row(toNumberRow, 0),
  "globalThis.Boolean": row(toBooleanRow, 0),
  "Error.new": noReference("Error.new"),
  // No value of the run is a `Date`: the `instanceof` type test of `Run.ev` relies on it.
  "Date.UTC": noReference("Date.UTC"),
  "Date.new:time": noReference("Date.new:time"),
  "Date.new:copy": noReference("Date.new:copy"),
  "Date.timeValue": noReference("Date.timeValue"),
  "Date.getUTC": noReference("Date.getUTC"),
  "Date.setUTC": noReference("Date.setUTC"),
  "Date.getLocal": noReference("Date.getLocal"),
  "Date.setLocal": noReference("Date.setLocal"),
  "Date.new:parse": noReference("Date.new:parse"),
  "Date.parse": noReference("Date.parse"),
  "Date.now": noReference("Date.now"),
  "Date.new:now": noReference("Date.new:now"),
}

const RUNS = new WeakMap<ProgramIndex, Constants>()


/** What {@link runConstant} answers: the verdict and, when the run completed, the value of the initialiser. */
export interface Evaluation {
  readonly verdict: Verdict
  readonly value?: Value
}

/** The reference evaluation of the initialiser of `constant` (see the header). */
export function runConstant(constant: TsirConst, program: ProgramIndex): Evaluation {
  if (!reference.enabled) return { verdict: { k: "completes", depth: 0, work: 0, text: 0 } }
  let constants = RUNS.get(program)
  if (constants === undefined) {
    constants = new Map()
    RUNS.set(program, constants)
  }
  const id = constant.id as string
  const run = new Run(program, constants)
  constants.set(id, { state: "running" })
  try {
    const value = run.ev(constant.value, new Scope(null, constant), { depth: 0 })
    constants.set(id, { state: "done", value, work: run.work, text: run.text, depth: run.peak, deferred: run.deferred, joined: run.joined })
    let [nodes, operations] = [0, 0]
    walkExpr(constant.value, {
      expr: (e) => {
        nodes++
        if (e.k === "num" || e.k === "call" || e.k === "libCall") operations++
      },
    })
    run.spend(TERM_COST * nodes + TERM_BIND_COST * operations * operations)
    return { verdict: { k: "completes", depth: run.peak, work: run.work, text: run.text }, value }
  } catch (error) {
    constants.set(id, { state: "blocked", ...blockedBy(error) })
    if (error instanceof Fail) return { verdict: { k: "fails", why: error.why } }
    if (error instanceof Undecided) return { verdict: { k: "undecided", why: error.why } }
    if (error instanceof Blocked) return { verdict: { k: "blocked", reads: error.reads, why: error.why } }
    return { verdict: { k: "fails", why: THROWS } }
  }
}

export function checkConstant(constant: TsirConst, program: ProgramIndex): Verdict {
  return runConstant(constant, program).verdict
}

/** A value as the tests write it: numbers as digits (`frac` for a non-integral one), strings quoted, arrays and sets in
 * brackets, records in braces. */
export function show(v: Value): string {
  if (typeof v === "string") return JSON.stringify(v)
  if (v === undefined) return "undefined"
  if (v === null) return "null"
  if (typeof v === "boolean") return String(v)
  switch (v.k) {
    case "int": return v.v.toString()
    case "frac": return "frac"
    case "nan": return "NaN"
    case "pinf": return "Infinity"
    case "ninf": return "-Infinity"
    case "big": return `${v.v}n`
    case "arr": return `[${v.a.map(show).join(", ")}]`
    case "set": return `Set[${v.a.map(show).join(", ")}]`
    case "map": return `Map[${v.e.map(([k, x]) => `${show(k)} => ${show(x)}`).join(", ")}]`
    case "rec": return `{${[...v.f].map(([k, x]) => `${k}: ${show(x)}`).join(", ")}}`
    case "fn": return "<function>"
  }
}
