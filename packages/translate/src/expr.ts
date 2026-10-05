import type { LeanDoc } from "./leandoc.ts"
import { app, binop, ident, lambda, leanIf, paren, proj, raw } from "./leandoc.ts"
import { jsStringTerm, leanNumLiteral, leanStringLiteral, print } from "./print.ts"
import { externalSignature } from "./externals.ts"
import { libraryArgTypes } from "./library-args.ts"
import { emitStmts, unreachableEnd } from "./stmt.ts"
import { isNilType, isOptionType, leanType, tupleOfType, tupleReadNarrows } from "./types.ts"
import type { DeclarationScope } from "./scope.ts"
import { mangleIdent } from "./names.ts"
import type { TypeDecls } from "./types.ts"
import { asFnName, tagFnName, unionOf, variantOf } from "./unions.ts"
import { applyConversion, conversion, NARROW_FAIL, siteOf, spreadReadAt } from "./convert.ts"
import type { ConversionSite } from "./convert.ts"
import { assertNever, refuse, TranslatorRefusal } from "./refusal.ts"
import { assignedOuterLocals } from "./loops.ts"
import type { ObjectSource, TsirExpr, TsirStmt, TsirType, TsirTypeDecl } from "@ts-lean/tsir"

/** Expression emission: TsirExpr → Lean terms in the `JsResult` carrier via
 * `do` (T-P2-04, ADR-EL-007/008; well-formedness fixes T-P2-09-F3).
 *
 * Fallibility table (pure stays pure — R-6 keeps proofs small):
 *   monadic  num (checked JsNum ops), index, call, libCall (per model row),
 *            extCall
 *   pure     lit, libConst, var, strConcat, eq, logic, not, cond, field,
 *            object, spreadUpdate, spreadMerge, array, typeTest, assumeCast, lambda
 *
 * ANF: a fallible sub-term is bound `let x ← e` and the term is the bound
 * name. Bindings are emitted in LEFT-TO-RIGHT JS evaluation order. A
 * binding is a (possibly multi-line) string whose continuation lines are
 * indented RELATIVE to the binding's first line; `emitStmts` re-indents whole
 * blocks uniformly, so Lean's column-sensitive `do` layout stays intact.
 *
 * Short-circuit forms (`&&`, `||`, `? :`, `??`) whose right/branch operands
 * need bindings are emitted as a bound conditional, so the fallible operand
 * is evaluated only on the path that reaches it. */

/** `TsirExpr["num"]["op"]` → `TsLean.JsNum` function (1:1 by design; the
 * coverage test asserts every NumOp has a row). `ne` is `strictEq` negated. */
export const NUM_OP_TABLE: Readonly<Record<string, string>> = {
  add: "TsLean.JsNum.add",
  sub: "TsLean.JsNum.sub",
  mul: "TsLean.JsNum.mul",
  div: "TsLean.JsNum.div",
  mod: "TsLean.JsNum.mod",
  neg: "TsLean.JsNum.neg",
  floorDiv: "TsLean.JsNum.floorDiv",
  truncDiv: "TsLean.JsNum.truncDiv",
  lt: "TsLean.JsNum.lt",
  le: "TsLean.JsNum.le",
  gt: "TsLean.JsNum.gt",
  ge: "TsLean.JsNum.ge",
  eq: "TsLean.JsNum.strictEq",
  ne: "TsLean.JsNum.strictEq",
}

export const NUM_OPS: readonly string[] = Object.keys(NUM_OP_TABLE)

/** Every NumOp in the TSIR schema must have a table row. */
export function allNumOpsCovered(schemaOps: readonly string[]): boolean {
  return schemaOps.every((op) => NUM_OP_TABLE[op] !== undefined)
}

/** Library-call rows: how a `libCall` model lowers onto the TsLean facade.
 * `monadic: false` rows are pure terms (no binding). `receiver` says where
 * the receiver goes among the arguments. */
interface LibCallRow {
  readonly fn: string
  readonly monadic: boolean
  readonly receiver: "first" | "last"
}

/** The `has` models of the two set owners (`Set`, `ReadonlySet`): one row. */
const SET_HAS_MODELS: ReadonlySet<string> = new Set(["lib:es/Set#prototype.has", "lib:es/ReadonlySet#prototype.has"])

const LIB_CALL_TABLE: Readonly<Record<string, LibCallRow>> = {
  // Array methods with a callback: the monadic facade forms (the callback is a
  // `JsResult` function), receiver LAST. They are structural recursions on the
  // list, and `TsLean.Array` proves `partial_fixpoint` monotonicity for each
  // (`monotone_mapM` …), so a recursive function that maps over its own
  // recursive field stays a `partial_fixpoint` (T-P0-29).
  "lib:es/Array#prototype.find": { fn: "TsLean.Array.findM", monadic: true, receiver: "last" },
  "lib:es/ReadonlyArray#prototype.find": { fn: "TsLean.Array.findM", monadic: true, receiver: "last" },
  "lib:es/Array#prototype.map": { fn: "TsLean.Array.mapM", monadic: true, receiver: "last" },
  "lib:es/ReadonlyArray#prototype.map": { fn: "TsLean.Array.mapM", monadic: true, receiver: "last" },
  "lib:es/Array#prototype.filter": { fn: "TsLean.Array.filterM", monadic: true, receiver: "last" },
  "lib:es/ReadonlyArray#prototype.filter": { fn: "TsLean.Array.filterM", monadic: true, receiver: "last" },
  "lib:es/Array#prototype.some": { fn: "TsLean.Array.someM", monadic: true, receiver: "last" },
  "lib:es/ReadonlyArray#prototype.some": { fn: "TsLean.Array.someM", monadic: true, receiver: "last" },
  "lib:es/Array#prototype.every": { fn: "TsLean.Array.everyM", monadic: true, receiver: "last" },
  "lib:es/ReadonlyArray#prototype.every": { fn: "TsLean.Array.everyM", monadic: true, receiver: "last" },
  // `xs.reduce(f, init)`: a left fold in evaluation order, monadic callback
  // `(accumulator, element)`; the empty array yields `init` (the no-initial-value
  // form throws a TypeError and never reaches a row: the front-end keeps it the
  // opaque external). `monotone_reduceM` keeps a recursive function that folds
  // over its own recursive field a `partial_fixpoint` (T-P0-30).
  "lib:es/Array#prototype.reduce": { fn: "TsLean.Array.reduceM", monadic: true, receiver: "last" },
  "lib:es/ReadonlyArray#prototype.reduce": { fn: "TsLean.Array.reduceM", monadic: true, receiver: "last" },
  // `xs.slice(b?, e?)` (clamped relative bounds; an absent start is `0` and an
  // absent end is `xs.length`, filled in by the emission below), fallible on a
  // `frac` bound.
  "lib:es/Array#prototype.slice": { fn: "TsLean.Array.slice", monadic: true, receiver: "first" },
  "lib:es/ReadonlyArray#prototype.slice": { fn: "TsLean.Array.slice", monadic: true, receiver: "first" },
  // `xs.concat(ys)` for an array of the receiver's element type: pure `++`.
  "lib:es/Array#prototype.concat": { fn: "TsLean.Array.concat", monadic: false, receiver: "first" },
  "lib:es/ReadonlyArray#prototype.concat": { fn: "TsLean.Array.concat", monadic: false, receiver: "first" },
  // `includes` (SameValueZero) and `indexOf` (strict equality) over NUMBER
  // elements; the equality function is the row's first argument. Both are
  // FALLIBLE: two erased `frac` operands cannot be compared (`0.5` and `0.7`
  // are both `frac`), so `sameValueZeroNumM`/`strictNumM` fail `nonIntegral`
  // there exactly like `JsNum.strictEq` (T-P1-21).
  "lib:es/Array#prototype.includes": { fn: "TsLean.Array.includesM", monadic: true, receiver: "first" },
  "lib:es/Array#prototype.indexOf": { fn: "TsLean.Array.indexOfM", monadic: true, receiver: "first" },
  "lib:es/ReadonlyArray#prototype.includes": { fn: "TsLean.Array.includesM", monadic: true, receiver: "first" },
  "lib:es/ReadonlyArray#prototype.indexOf": { fn: "TsLean.Array.indexOfM", monadic: true, receiver: "first" },
  // `xs.sort(cmp)` (EL-COMP-014 §7): the comparator is called on every
  // ordered pair and the sort is exact on a consistent comparator; an
  // inconsistent, throwing or frac-valued one fails the model. The
  // comparator-less forms are chosen by the element type (`libRow`).
  "lib:es/Array#prototype.sort": { fn: "TsLean.Array.sort", monadic: true, receiver: "last" },
  // `xs.flat()` (depth 1): pure.
  "lib:es/Array#prototype.flat": { fn: "TsLean.Array.flat", monadic: false, receiver: "first" },
  "lib:es/ReadonlyArray#prototype.flat": { fn: "TsLean.Array.flat", monadic: false, receiver: "first" },
  "lib:es/String#prototype.split": { fn: "TsLean.JsString.split", monadic: true, receiver: "first" },
  // Math (lean/TsLean/Math.lean). `max`/`min` take the argument LIST (variadic in JS).
  "lib:es/Math#max": { fn: "TsLean.Math.max", monadic: true, receiver: "first" },
  "lib:es/Math#min": { fn: "TsLean.Math.min", monadic: true, receiver: "first" },
  "lib:es/Math#floor": { fn: "TsLean.Math.floor", monadic: true, receiver: "first" },
  "lib:es/Math#abs": { fn: "TsLean.Math.abs", monadic: true, receiver: "first" },
  "lib:es/Math#ceil": { fn: "TsLean.Math.ceil", monadic: true, receiver: "first" },
  "lib:es/Math#trunc": { fn: "TsLean.Math.trunc", monadic: true, receiver: "first" },
  "lib:es/Math#round": { fn: "TsLean.Math.round", monadic: true, receiver: "first" },
  "lib:es/Math#sign": { fn: "TsLean.Math.sign", monadic: true, receiver: "first" },
  "lib:es/Math#pow": { fn: "TsLean.Math.pow", monadic: true, receiver: "first" },
  // `s.has(v)` on a set of strings or booleans: pure `JsSet.has` on the key the
  // element type names (SameValueZero, ECMA-262 §24.2.3.7). Number elements use
  // the fallible `hasM` (see `libRow`): two erased `frac` keys cannot be told apart.
  "lib:es/Set#prototype.has": { fn: "TsLean.JsSet.has", monadic: false, receiver: "first" },
  "lib:es/ReadonlySet#prototype.has": { fn: "TsLean.JsSet.has", monadic: false, receiver: "first" },
  "lib:es/Map#constructor": { fn: "TsLean.JsMap.empty", monadic: false, receiver: "first" },
  "lib:es/Set#constructor": { fn: "TsLean.JsSet.ofValues", monadic: false, receiver: "first" },
}

/** The index-passing callback rows (T-P2-30, EL-COMP-014 §6): a callback that
 * declares the index parameter (`(x, i)`; `reduce`: `(acc, x, i)`) receives
 * `JsNum.int k`. The front-end admits only a callback whose type is a function
 * type declaring the value (and accumulator) and, optionally, a `number` index
 * (`typedShapeRejection`), so the arity read here is the callback's own. */
const INDEX_CALLBACK_ROWS: ReadonlyMap<string, { readonly arity: number; readonly row: LibCallRow }> = new Map(
  (
    [
      ["map", 2, "TsLean.Array.mapIdxM"],
      ["filter", 2, "TsLean.Array.filterIdxM"],
      ["find", 2, "TsLean.Array.findIdxM"],
      ["some", 2, "TsLean.Array.someIdxM"],
      ["every", 2, "TsLean.Array.everyIdxM"],
      ["reduce", 3, "TsLean.Array.reduceIdxM"],
    ] as const
  ).flatMap(([method, arity, fn]) =>
    ["Array", "ReadonlyArray"].map((owner) => [`lib:es/${owner}#prototype.${method}`, { arity, row: { fn, monadic: true, receiver: "last" as const } }] as const),
  ),
)

/** The library models the translator can emit; any other `libCall` model would
 * be emitted as a name that does not exist in the facade (T-P0-29: a test
 * checks the corpus against this list). */
export const LIB_CALL_MODELS: readonly string[] = Object.keys(LIB_CALL_TABLE)

/** The facade functions the rows name (and the equality functions
 * `includes`/`indexOf` pass): a test checks each one exists in `TsLean`. */
export const LIB_CALL_FACADE_NAMES: readonly string[] = [
  ...new Set([
    ...Object.values(LIB_CALL_TABLE).map((row) => row.fn),
    ...[...INDEX_CALLBACK_ROWS.values()].map((entry) => entry.row.fn),
    "TsLean.Array.sameValueZeroNumM",
    "TsLean.Array.strictNumM",
    "TsLean.JsSet.hasM",
    "TsLean.JsSet.ofValuesM",
    "TsLean.Array.sortDefaultStr",
    "TsLean.Array.sortDefault",
  ]),
].sort()

/** The comparator-less `sort()` rows, by element type (ECMA-262 §23.1.3.30.2:
 * the keys are `ToString` of the elements, compared by code units). Strings
 * are their own keys and the order is total, so the string sort is pure;
 * numbers are displayed by the fallible `String()` row. Any other element type
 * has no row: the front-end keeps that call the opaque external. */
const DEFAULT_SORT_ROWS: ReadonlyMap<string, LibCallRow> = new Map<string, LibCallRow>([
  ["str", { fn: "TsLean.Array.sortDefaultStr", monadic: false, receiver: "first" }],
  ["num", { fn: "TsLean.Array.sortDefault", monadic: true, receiver: "first" }],
])

/** The row of a `libCall`: the table row, except that a `Set` of numbers is
 * built by the fallible `ofValuesM` (two `frac` elements cannot be told apart,
 * T-P1-21), while string and boolean sets keep the pure `ofValues`, and a
 * comparator-less `sort()` takes the row of its element type. */
function libRow(expr: Extract<TsirExpr, { readonly k: "libCall" }>): LibCallRow | undefined {
  if (expr.model === "lib:es/Array#prototype.sort" && expr.args.length === 0) {
    return expr.receiver !== null && expr.receiver.type.k === "array" ? DEFAULT_SORT_ROWS.get(expr.receiver.type.elem.k) : undefined
  }
  const indexed = INDEX_CALLBACK_ROWS.get(expr.model)
  if (indexed !== undefined) {
    const callback = expr.args[0]?.type
    if (callback !== undefined && callback.k === "fn" && callback.params.length === indexed.arity) return indexed.row
  }
  if (expr.model === "lib:es/Set#constructor" && expr.type.k === "set" && setKey(expr.type.elem) === "TsLean.JsKey.num") {
    return { fn: "TsLean.JsSet.ofValuesM", monadic: true, receiver: "first" }
  }
  if (SET_HAS_MODELS.has(expr.model) && expr.receiver !== null && expr.receiver.type.k === "set" && setKey(expr.receiver.type.elem) === "TsLean.JsKey.num") {
    return { fn: "TsLean.JsSet.hasM", monadic: true, receiver: "first" }
  }
  return LIB_CALL_TABLE[expr.model]
}

const NO_DECLS: TypeDecls = new Map()

/** The operations whose lowering is fallible (bind with `←`). */
export function isMonadic(expr: TsirExpr, decls: TypeDecls = NO_DECLS): boolean {
  switch (expr.k) {
    case "num":
    case "call":
    case "extCall":
      return true
    case "index":
      // A tuple read (through aliases, like `emitIndex`) is the pure projection of a product: it binds only through its
      // operands, or through the unwrapping of an optional member read at its narrowed type (`getDM`).
      if (tupleOfType(expr.arr.type, decls) !== undefined) return isMonadic(expr.arr, decls) || isMonadic(expr.index, decls) || tupleReadNarrows(expr, decls)
      // The read itself is pure (`getIndex` / `get`: an `Option`). It binds only through
      // its operands, or through the narrowing of the option to the element type
      // (`getDM`, which can fail) when the node's type is not itself optional.
      return isMonadic(expr.arr, decls) || isMonadic(expr.index, decls) || !(isOptionType(expr.type) || isNilType(expr.type))
    case "libCall":
      return libRow(expr)?.monadic ?? true
    default:
      return false
  }
}

export interface Emission {
  /** Bindings preceding the value, in evaluation order (`let x ← e`). */
  readonly bindings: readonly string[]
  /** The final term. */
  readonly doc: LeanDoc
}

/** Lean type text under the enclosing function's error type. */
export const tyOf = (type: TsirType, ctx: DeclarationScope): string => leanType(type, { decls: declsOf(ctx), names: ctx.lean, err: ctx.errName })

/** The type declarations of the whole program, by `t:` id. */
export const declsOf = (ctx: DeclarationScope): TypeDecls => ctx.program.facts.types

const pure = (doc: LeanDoc): Emission => ({ bindings: [], doc })
const render = (doc: LeanDoc): string => print(doc)
/** A term as an application argument. */
const arg = (doc: LeanDoc): string => render(paren(doc))

/** Indent every line of a (possibly multi-line) string block by `n` spaces. */
export function indentBlock(lines: readonly string[], n: number): readonly string[] {
  const pad = " ".repeat(n)
  return lines.flatMap((l) => l.split("\n")).map((l) => (l === "" ? l : `${pad}${l}`))
}

/** Bind `doc` to a fresh name: the binding text is `let <name> ← <doc>`.
 * `doc` may be empty, when the caller appends a multi-line right-hand side. */
function bindMonadic(base: string, doc: string, ctx: DeclarationScope): { readonly binding: string; readonly name: string } {
  const name = ctx.names.fresh(base.replaceAll(/[^a-zA-Z0-9_]/g, "_"))
  return { binding: `let ${name} ← ${doc}`, name }
}

/** A numeric literal as a `JsNum` term (lean/TsLean/Num.lean): an integral
 * value is `JsNum.int n` (decimal digits, so `1e21` is not printed as
 * `1e+21`); `NaN` / `±Infinity` are the constants `nan` / `posInf` / `negInf`;
 * any other (finite, non-integral) value is `JsNum.frac`, the model's
 * deliberately value-erased finite non-integer (operations that would need its
 * digits fail `nonIntegral` instead of computing a wrong number). `frac` is a
 * nullary constructor, so it is a complete term; it is parenthesised like the
 * other constructors so it is a valid application argument. */
/** The numeric library constants (`libConst`) and their JavaScript values:
 * every entry of the front-end's `LIB_CONSTS` but `undefined` (checked by
 * `libconst-rows.test.ts`). The global `NaN`/`Infinity` and their `Number.*`
 * spellings are the same values (ECMA-262 §19.1.2, §19.1.3, §21.1.2). */
export const LIB_CONST_VALUES: ReadonlyMap<string, number> = new Map<string, number>([
  ["lib:es/NaN#value", Number.NaN],
  ["lib:es/Infinity#value", Number.POSITIVE_INFINITY],
  ["lib:es/Number#NaN", Number.NaN],
  ["lib:es/Number#POSITIVE_INFINITY", Number.POSITIVE_INFINITY],
  ["lib:es/Number#NEGATIVE_INFINITY", Number.NEGATIVE_INFINITY],
  ["lib:es/Number#MAX_SAFE_INTEGER", Number.MAX_SAFE_INTEGER],
  ["lib:es/Number#MIN_SAFE_INTEGER", Number.MIN_SAFE_INTEGER],
  ["lib:es/Number#EPSILON", Number.EPSILON],
  ["lib:es/Math#PI", Math.PI],
  ["lib:es/Math#E", Math.E],
])

const numLit = (value: number): LeanDoc => raw(leanNumLiteral(value))

/** The value of `undefined` at a type position. */
function undefinedDoc(type: TsirType): LeanDoc {
  return isOptionType(type) ? ident("none") : raw("()")
}

/** Does the Lean value of `expr` have an `Option` type? A local declared
 * optional stays optional at its narrowed uses until it is unwrapped. */
function leanIsOption(expr: TsirExpr, ctx: DeclarationScope): boolean {
  if (isOptionType(expr.type)) return true
  if (expr.k !== "var") return false
  const declared = localType(String(expr.ref), ctx)
  return declared !== undefined && isOptionType(declared)
}

function recordDecl(type: TsirType, ctx: DeclarationScope): Extract<TsirTypeDecl, { readonly k: "record" }> | undefined {
  if (type.k !== "ref") return undefined
  const decl = declsOf(ctx).get(type.decl)
  return decl?.k === "record" ? decl : undefined
}

/** The declared type of what `id` refers to: a local in scope (by its
 * binding id), or a constant of the module. */
function localType(id: string, ctx: DeclarationScope): TsirType | undefined {
  return id.startsWith("l:") ? ctx.locals.get(id) : ctx.program.facts.constants.get(id)
}

/** Local variables narrowed from an option: `x : Option T` used at `T`. */
function narrow(id: string, useType: TsirType, ctx: DeclarationScope): Emission | null {
  const declared = localType(id, ctx)
  const name = ctx.lean.local(id)
  // A union local read at one of its variants (`p` inside `if (p._tag ===
  // "Rules")`): the checker proved the narrowing, Lean's inductive does not
  // know it, so the variant record is extracted like a narrowed option — a
  // wrong narrowing is a model failure, never a wrong value.
  const variant = declared === undefined ? undefined : variantOf(useType, declsOf(ctx))
  const declaredUnion = declared === undefined ? undefined : unionOf(declared, declsOf(ctx))
  if (variant !== undefined && declaredUnion !== undefined && variant.union.id === declaredUnion.id) {
    const bound = bindMonadic(`${name}_${variant.tag}`, `(${asFnName(ctx.lean, declaredUnion, variant.tag)} ${ctx.lean.ref(id)}).getDM (${NARROW_FAIL})`, ctx)
    return { bindings: [bound.binding], doc: ident(bound.name) }
  }
  if (declared === undefined || !isOptionType(declared)) return null
  if (isOptionType(useType) || isNilType(useType)) return null
  // `Option U` read at a variant of `U` (`const s: Shape | undefined = c; … s.kind === "c" ? s.r`): the option is
  // unwrapped, then the union narrowed to the variant, both failing as model failures if the checker's narrowing
  // were wrong. The local holds the union (its `let` was converted to the declared type, T-FLOW-05).
  const optionUnion = declared.k === "option" ? unionOf(declared.some, declsOf(ctx)) : undefined
  if (variant !== undefined && optionUnion !== undefined && variant.union.id === optionUnion.id) {
    const unwrapped = bindMonadic(`${name}_some`, `${ctx.lean.ref(id)}.getDM (${NARROW_FAIL})`, ctx)
    const bound = bindMonadic(`${name}_${variant.tag}`, `(${asFnName(ctx.lean, optionUnion, variant.tag)} ${unwrapped.name}).getDM (${NARROW_FAIL})`, ctx)
    return { bindings: [unwrapped.binding, bound.binding], doc: ident(bound.name) }
  }
  const bound = bindMonadic(`${name}_some`, `${ctx.lean.ref(id)}.getDM (${NARROW_FAIL})`, ctx)
  return { bindings: [bound.binding], doc: ident(bound.name) }
}

/** `let x ← if <test> then do … else do …` as relative-indented lines. */
function conditionalBinding(bound: { readonly binding: string }, test: string, thenLines: readonly string[], elseLines: readonly string[]): readonly string[] {
  return [
    `${bound.binding}if ${test} then do`,
    ...indentBlock(thenLines, 4),
    "  else do",
    ...indentBlock(elseLines, 4),
  ]
}

/** What a consumer that reads a value in a shape of its own says about the conversion of its operand. */
export interface ConversionOverride {
  /** The type the consumer takes the operand at, instead of its site's target: `a ?? b` and `a || b` take their left
   * operand as the `Option` they unwrap themselves, at the payload type of the result. */
  readonly to?: TsirType
  /** The operand of a non-null assertion (the assumption id `a:nonNull.N`): the one site where `Option T` becomes `T`. */
  readonly nonNull?: string
  /** Whether the target is the Lean type of the place the value lands in (a function value is then adapted to the
   * target's arity). Default: true. A library callee's argument is `false` (see {@link emitArgs}). */
  readonly calling?: boolean
}

/** The value of `expr` at the type of the flow site it lands in (`convert.ts`: the one place a conversion is
 * emitted). A value at no site, and an opaque thrown value (encoded by `thrownValue`, not converted), are emitted as
 * they are. */
export function emitExpr(expr: TsirExpr, ctx: DeclarationScope, override: ConversionOverride = {}): Emission {
  const emitted = emitExprInner(expr, ctx)
  const site = siteOf(ctx.flows, expr)
  if (site === undefined || (site.rule === "thrown" && ctx.errName === "TsLean.TslValue")) return emitted
  // `calling`: the target is the Lean type of the place the value lands in, so a function value is adapted to its arity.
  // A library callee's argument is the exception ({@link emitArgs}).
  const at: ConversionSite = { rule: site.rule, path: site.path, calling: override.calling ?? true, ...(override.nonNull === undefined ? {} : { nonNull: override.nonNull }) }
  const converted = conversion(expr.type, override.to ?? site.to, at, ctx)
  if (converted instanceof TranslatorRefusal) throw converted
  return applyConversion(emitted, converted, ctx)
}

function emitExprInner(expr: TsirExpr, ctx: DeclarationScope): Emission {
  switch (expr.k) {
    case "lit": {
      if (expr.value === null) return pure(expr.type.k === "num" ? ident("TsLean.JsNum.nan") : raw("()"))
      if (typeof expr.value === "object" && "bigint" in expr.value) return pure(raw(`(${expr.value.bigint} : Int)`))
      if (typeof expr.value === "number") return pure(numLit(expr.value))
      if (typeof expr.value === "boolean") return pure(ident(expr.value ? "true" : "false"))
      return pure(raw(jsStringTerm(expr.value)))
    }
    case "libConst": {
      if (expr.model === "lib:es/undefined#value") return pure(undefinedDoc(expr.type))
      // A numeric constant is the JsNum of its value, exactly as the literal
      // would be (EL-COMP-006 §1: NaN and the infinities are their own rows, a
      // safe integer is `int`, a non-integer is the value-erased `frac`).
      const value = LIB_CONST_VALUES.get(expr.model)
      if (value === undefined) return refuse("TSL-E500", `the library constant \`${expr.model}\` has no facade row`)
      return pure(numLit(value))
    }
    case "var": {
      const name = ctx.lean.local(String(expr.ref))
      if (name === ctx.lean.specResult) return pure(ident(ctx.lean.specResult))
      // A module function of no parameter is a `def` with no binder (a
      // `JsResult` value); as a function VALUE it is the thunk `Unit → …`
      // every other function of no parameter is (T-P2-38).
      const ref = String(expr.ref)
      if (expr.type.k === "fn" && expr.type.params.length === 0 && moduleFunctionSig(ref, ctx)?.params.length === 0) {
        return pure(raw(`(fun () => ${ctx.lean.ref(ref)})`))
      }
      return narrow(ref, expr.type, ctx) ?? pure(raw(ctx.lean.ref(ref)))
    }
    case "num": {
      const fn = NUM_OP_TABLE[expr.op]
      if (fn === undefined) throw new Error(`emitExpr: NumOp ${expr.op} has no TsLean.JsNum mapping`)
      const { bindings, argDocs } = emitArgs(expr.args, ctx)
      const bound = bindMonadic(expr.op, [fn, ...argDocs.map(arg)].join(" "), ctx)
      const value = expr.op === "ne" ? raw(`(!${bound.name})`) : ident(bound.name)
      return { bindings: [...bindings, bound.binding], doc: value }
    }
    case "strConcat": {
      const bindings: string[] = []
      const parts = expr.parts.map((part) => {
        const e = emitExpr(part, ctx)
        bindings.push(...e.bindings)
        const s = stringPart(arg(e.doc), part.type, ctx)
        if (s === undefined) return refuse("TSL-E500", `a \`${part.type.k}\` value in a string concatenation has no exact ToString in the model`)
        if (s.monadic === undefined) return raw(s.pure)
        const bound = bindMonadic("str", s.monadic, ctx)
        bindings.push(bound.binding)
        return raw(`(TsLean.JsString.ofUtf16 ${bound.name})`)
      })
      const empty = raw(jsStringTerm(""))
      const combined = parts.length === 0 ? empty : parts.reduce((l, r) => raw(`(TsLean.JsString.append ${arg(l)} ${arg(r)})`))
      return { bindings, doc: combined }
    }
    case "eq": {
      // `null` and `undefined` are different values (ECMA-262 §7.2.14), and an
      // `option`'s `none` stands for exactly one of them (`none: "undef" |
      // "null"`; the front-end refuses a type that holds both, TSL-E123). A
      // comparison with a nil constant is therefore `isNone` only when the
      // constant is the option's own absent value; against the other one it is
      // statically false (`null === undefined`).
      const nilOf = (side: TsirExpr): NilKind | undefined => nilConstKind(side)
      const lNil = nilOf(expr.l)
      const rNil = nilOf(expr.r)
      // Comparing a (possibly narrowed-typed) local with a nil constant: test
      // the Lean option itself instead of unwrapping it first.
      const rawSide = (side: TsirExpr): Emission =>
        side.k === "var" && leanIsOption(side, ctx) && (lNil !== undefined || rNil !== undefined)
          ? pure(raw(ctx.lean.ref(String(side.ref))))
          : emitExpr(side, ctx)
      const l = rawSide(expr.l)
      const r = rawSide(expr.r)
      const bindings = [...l.bindings, ...r.bindings]
      const truth = (same: boolean): Emission => ({ bindings, doc: ident(same !== expr.negate ? "true" : "false") })
      if (lNil !== undefined || rNil !== undefined) {
        if (lNil !== undefined && rNil !== undefined) return truth(lNil === rNil)
        const nil = (rNil ?? lNil) as NilKind
        const other = rNil !== undefined ? l : r
        const otherExpr = rNil !== undefined ? expr.l : expr.r
        const none = optionNone(otherExpr, ctx)
        if (none === "both") throw new Error("ts-lean internal error: an option whose none is both null and undefined has no Lean carrier (the front-end refuses it, TSL-E123)")
        if (none !== undefined) {
          if (none !== nil) return truth(false)
          const test = `(${arg(other.doc)}).isNone`
          return { bindings, doc: raw(expr.negate ? `(!${test})` : test) }
        }
        // Not an option: a value that is itself `undefined`/`null`, or a value
        // of a type that can never be nullish, decides statically.
        if (otherExpr.type.k === "undef" || otherExpr.type.k === "null" || otherExpr.type.k === "void") {
          return truth((otherExpr.type.k === "null" ? "null" : "undef") === nil)
        }
        if (neverNullish(otherExpr.type, ctx)) return truth(false)
      }
      // Two options whose absent values differ (`number | null` against
      // `number | undefined`): absent is never equal to absent, so only two
      // present payloads can compare equal.
      if (expr.l.type.k === "option" && expr.r.type.k === "option" && expr.l.type.none !== expr.r.type.none) {
        if (expr.l.type.none === "both" || expr.r.type.none === "both") throw new Error("ts-lean internal error: an option whose none is both null and undefined has no Lean carrier (the front-end refuses it, TSL-E123)")
        const x = ctx.names.fresh("eqx")
        const y = ctx.names.fresh("eqy")
        if (optionalNumberComparison(expr.l.type, expr.r.type)) {
          const bound = bindMonadic("eq", "", ctx)
          const value = expr.negate ? raw(`(!${bound.name})`) : ident(bound.name)
          return {
            bindings: [
              ...bindings,
              `${bound.binding}match ${arg(l.doc)}, ${arg(r.doc)} with`,
              `  | some ${x}, some ${y} => TsLean.JsNum.strictEq ${x} ${y}`,
              "  | _, _ => pure false",
            ],
            doc: value,
          }
        }
        const test = `(match ${arg(l.doc)}, ${arg(r.doc)} with | some ${x}, some ${y} => ${x} == ${y} | _, _ => false)`
        return { bindings, doc: raw(expr.negate ? `(!${test})` : test) }
      }
      // Strict equality with a NUMBER payload on an `option` side. Lean `==` on
      // `Option JsNum` is structural: `some NaN == some NaN` is `true` (and two
      // different erased `frac` payloads are equal), while JS `NaN === NaN` is
      // `false` (ECMA-262 §7.2.14). Present/present therefore goes through
      // `JsNum.strictEq` (the `num` relation, fallible on `frac`), absent/absent is
      // equal, mixed is unequal; a plain-number side is a present value (T-P0-35).
      if (optionalNumberComparison(expr.l.type, expr.r.type)) {
        const bound = bindMonadic("eq", "", ctx)
        const lifted = (e: Emission, type: TsirType): string => (type.k === "option" ? arg(e.doc) : `(some ${arg(e.doc)})`)
        const x = ctx.names.fresh("eqx")
        const y = ctx.names.fresh("eqy")
        const value = expr.negate ? raw(`(!${bound.name})`) : ident(bound.name)
        return {
          bindings: [
            ...bindings,
            `${bound.binding}match ${lifted(l, expr.l.type)}, ${lifted(r, expr.r.type)} with`,
            `  | some ${x}, some ${y} => TsLean.JsNum.strictEq ${x} ${y}`,
            "  | none, none => pure true",
            "  | _, _ => pure false",
          ],
          doc: value,
        }
      }
      if (receiverTuple(expr.l.type, ctx) !== undefined || receiverTuple(expr.r.type, ctx) !== undefined) {
        return refuse("TSL-E500", "`===` / `!==` on a tuple compares identity in JavaScript, and a Lean product has none: no emission")
      }
      return { bindings, doc: binop(expr.negate ? "!=" : "==", l.doc, r.doc) }
    }
    case "not": {
      const inner = emitExpr(expr.arg, ctx)
      return { bindings: inner.bindings, doc: raw(`(!${arg(testDoc(inner.doc, expr.arg.type, ctx))})`) }
    }
    case "logic": {
      // `a ?? b` and `a || b` over an optional `a` unwrap it themselves: `a` lands at the `Option` of the result.
      const consumesOption = (expr.op === "nullish" || expr.op === "or") && expr.l.type.k === "option" && expr.type.k !== "option"
      // Operands of `||` / `&&` over values that are not booleans must be values of the result's type, or the
      // expression has no single Lean carrier (`0 || ""`): that refusal is `TSL-E500`, not a missing conversion.
      const valueOperands = expr.op !== "nullish" && !(isBoolType(expr.l.type) && isBoolType(expr.r.type))
      let l: Emission
      let r: Emission
      try {
        l = emitExpr(expr.l, ctx, consumesOption ? { to: { k: "option", some: expr.type, none: (expr.l.type as Extract<TsirType, { readonly k: "option" }>).none } } : {})
        r = emitExpr(expr.r, ctx)
      } catch (error) {
        if (valueOperands && error instanceof TranslatorRefusal && error.code === "TSL-E512") {
          return refuse("TSL-E500", `\`${expr.op === "and" ? "&&" : "||"}\` over a \`${expr.l.type.k}\` and a \`${expr.r.type.k}\` value with a \`${expr.type.k}\` result has no single Lean carrier`)
        }
        throw error
      }
      if (expr.op === "nullish") {
        if (r.bindings.length === 0) {
          return { bindings: l.bindings, doc: paren(app(ident("TsLean.Logic.nullish"), paren(l.doc), lambda([], r.doc))) }
        }
        // The right operand is fallible: run it only in the `none` arm.
        const bound = bindMonadic("nullish", "", ctx)
        return {
          bindings: [
            ...l.bindings,
            `${bound.binding}match ${render(l.doc)} with`,
            "  | some v => pure v",
            "  | none => do",
            ...indentBlock([...r.bindings, `pure ${arg(r.doc)}`], 4),
          ],
          doc: ident(bound.name),
        }
      }
      if (!isBoolType(expr.l.type) || !isBoolType(expr.r.type)) return valueLogic(expr, l, r, ctx)
      if (r.bindings.length === 0) {
        return { bindings: l.bindings, doc: paren(binop(expr.op === "and" ? "&&" : "||", l.doc, r.doc)) }
      }
      const bound = bindMonadic(expr.op, "", ctx)
      const rLines = [...r.bindings, `pure ${arg(r.doc)}`]
      const [thenLines, elseLines] = expr.op === "and" ? [rLines, ["pure false"]] : [["pure true"], rLines]
      return { bindings: [...l.bindings, ...conditionalBinding(bound, render(l.doc), thenLines, elseLines)], doc: ident(bound.name) }
    }
    case "cond": {
      const tested = emitExpr(expr.test, ctx)
      const t: Emission = { bindings: tested.bindings, doc: testDoc(tested.doc, expr.test.type, ctx) }
      // Each branch is a value of the conditional's type: its flow site converts it (`emitExpr`).
      const a = emitExpr(expr.then, ctx)
      const b = emitExpr(expr.else, ctx)
      if (a.bindings.length === 0 && b.bindings.length === 0) {
        return { bindings: t.bindings, doc: paren(leanIf(t.doc, a.doc, b.doc)) }
      }
      const bound = bindMonadic("cond", "", ctx)
      const branch = (e: Emission): string[] => [...e.bindings, `pure ${arg(e.doc)}`]
      return { bindings: [...t.bindings, ...conditionalBinding(bound, render(t.doc), branch(a), branch(b))], doc: ident(bound.name) }
    }
    case "field": {
      // The tag of a union-typed value is its constructor (`Union_X.tsTag`);
      // on a value already narrowed to a variant it is that variant's literal.
      const tagged = expr.optionalChain ? undefined : unionOf(expr.obj.type, declsOf(ctx))
      if (tagged !== undefined && expr.name === tagged.tagField) {
        const objTag = emitExpr(expr.obj, ctx)
        return { bindings: objTag.bindings, doc: raw(`(${tagFnName(ctx.lean, tagged)} ${arg(objTag.doc)})`) }
      }
      const narrowedTag = expr.optionalChain ? undefined : variantOf(expr.obj.type, declsOf(ctx))
      if (narrowedTag !== undefined && expr.name === narrowedTag.union.tagField) {
        return pure(raw(jsStringTerm(narrowedTag.tag)))
      }
      const obj = emitExpr(expr.obj, ctx)
      // A tuple is a Lean product, not a list or a record: its `length` is the constant arity (a built-in member row,
      // D-03), and it has no other member the model reads (T-CHK-06 audit rows 3, 7).
      const tupleReceiver = receiverTuple(expr.obj.type, ctx)
      if (tupleReceiver !== undefined) {
        if (expr.optionalChain || expr.obj.type.k === "option") {
          return refuse("TSL-E500", `\`.${expr.name}\` of an optional tuple (\`t?.${expr.name}\`) has no emission (a tuple is a product, not a list)`)
        }
        if (expr.name !== "length") return refuse("TSL-E500", `the member \`.${expr.name}\` of a tuple has no emission (a tuple is a product; only \`length\` and literal-index reads are modelled)`)
        return { bindings: obj.bindings, doc: numLit(tupleReceiver.elems.length) }
      }
      // `o?.f` maps the projection over the option. A link after the `?.` one
      // (`o?.a.f`) is the same walk: the checker accepts a plain `.f` on the
      // chain's `T | undefined` only because the chain short-circuits, and the
      // value it reads from is still the Lean `Option` (T-BLT-10).
      if (expr.optionalChain || expr.obj.type.k === "option") {
        const inner = expr.obj.type.k === "option" ? expr.obj.type.some : expr.obj.type
        // `length` is a built-in member row (D-03), not a record projection:
        // `List.length` is a `Nat`, the row is the `JsNum` (`Array.length`).
        const lengthRow = expr.name === "length" ? lengthRowOf(inner) : undefined
        if (lengthRow !== undefined) {
          return { bindings: obj.bindings, doc: raw(`(_root_.Option.map ${lengthRow} ${arg(obj.doc)})`) }
        }
        // bind when `f` is itself optional.
        const combinator = isOptionFieldOf(inner, expr.name, ctx) ? "bind" : "map"
        // Lean core: `Option.map f o` but `Option.bind o f` (option first).
        // Every Lean core name written with its namespace (`Option.map`,
        // `List.map`, `List.filterMap`, `Int.repr`) is `_root_`-qualified:
        // Lean resolves `Option.map` inside the enclosing namespaces first,
        // so a module `option.ts` (`<Parent>.Option`) declaring `map` would
        // capture it in every sibling module that imports it (T-P2-55 review).
        const projection = `(fun o => o.${projName(expr.name)})`
        const call = combinator === "bind" ? `${arg(obj.doc)} ${projection}` : `${projection} ${arg(obj.doc)}`
        return { bindings: obj.bindings, doc: raw(`(_root_.Option.${combinator} ${call})`) }
      }
      const plainLength = expr.name === "length" ? lengthRowOf(expr.obj.type) : undefined
      if (plainLength !== undefined) return { bindings: obj.bindings, doc: raw(`(${plainLength} ${arg(obj.doc)})`) }
      if (isOptionFieldOf(expr.obj.type, expr.name, ctx) && !isOptionType(expr.type) && !isNilType(expr.type)) {
        // An optional field read at its value type: the checker narrowed it
        // (`o.k === undefined ? … : o.k`), and Lean's `Option` does not follow
        // narrowing. Unwrap it like a narrowed local: a wrong narrowing is a
        // model failure, never a wrong value.
        const bound = bindMonadic(`${expr.name}_some`, `${arg(proj(obj.doc, expr.name))}.getDM (${NARROW_FAIL})`, ctx)
        return { bindings: [...obj.bindings, bound.binding], doc: ident(bound.name) }
      }
      return { bindings: obj.bindings, doc: proj(obj.doc, expr.name) }
    }
    case "index":
      return emitIndex(expr, ctx, true)
    case "call": {
      const name = ctx.lean.local(String(expr.callee))
      // A local callee (`l:f`, a lambda bound in the body) is never a module
      // function, even when one has the same spelling (T-P0-54).
      const { bindings, argDocs } = emitArgs(expr.args, ctx)
      // A local callee is a function VALUE (a lambda, a parameter): with no
      // argument it is applied to `()` (a module function of no parameter is
      // a `def` with no binder, called as it is; T-P2-38).
      const unit = expr.args.length === 0 && String(expr.callee).startsWith("l:") ? ["()"] : []
      const bound = bindMonadic(name, [ctx.lean.ref(String(expr.callee)), ...argDocs.map(arg), ...unit].join(" "), ctx)
      return { bindings: [...bindings, bound.binding], doc: ident(bound.name) }
    }
    case "libCall": {
      const row = libRow(expr)
      if (row === undefined) return refuse("TSL-E500", `the library call \`${expr.model}\` has no facade row`)
      const fn = row.fn
      // `o?.a.f(…)`: the receiver is the chain's `T | undefined`, and the row
      // takes the value. Applying it to the `Option` is a Lean type error at
      // best; refuse it here until the rows take an `Option` receiver (T-BLT-10 audit).
      if (expr.receiver !== null && expr.receiver.type.k === "option") {
        return refuse("TSL-E500", `the library call \`${expr.model}\` on an optional-chain receiver (\`o?.a.f(…)\`, \`a?.f(…)\`) has no emission`)
      }
      if (expr.receiver !== null && receiverTuple(expr.receiver.type, ctx) !== undefined) {
        return refuse("TSL-E500", `the library call \`${expr.model}\` on a tuple receiver has no emission (a tuple is a product, not a list: the array rows do not apply)`)
      }
      // `xs.flat()` flattens the members that are arrays, and a tuple is an array in JavaScript: the row takes a
      // `List (List a)`, so over tuple elements it has no emission (T-CHK-06 audit, array methods over tuples).
      if ((expr.model === "lib:es/Array#prototype.flat" || expr.model === "lib:es/ReadonlyArray#prototype.flat") && expr.receiver !== null && expr.receiver.type.k === "array" && tupleOf(expr.receiver.type.elem, ctx) !== undefined) {
        return refuse("TSL-E500", `the library call \`${expr.model}\` over tuple elements has no emission (JavaScript flattens a tuple's members; the row takes a list of lists)`)
      }
      // `xs.concat(t)` spreads an array argument and a tuple is one: the row appends a list, never a product.
      if ((expr.model === "lib:es/Array#prototype.concat" || expr.model === "lib:es/ReadonlyArray#prototype.concat") && expr.args.some((a) => tupleOf(a.type, ctx) !== undefined)) {
        return refuse("TSL-E500", `the library call \`${expr.model}\` with a tuple argument has no emission (JavaScript spreads a tuple's members; the row appends a list)`)
      }
      const receiver = expr.receiver === null ? null : emitExpr(expr.receiver, ctx)
      const { bindings, argDocs } = emitArgs(expr.args, ctx, "library")
      let args = argDocs.map(arg)
      if (expr.model === "lib:es/String#prototype.split") {
        // split (s) (sep : Option JsString) (limit : Option JsNum)
        args = [args[0] === undefined ? "none" : `(some ${args[0]})`, args[1] === undefined ? "none" : `(some ${args[1]})`]
      }
      if (expr.model === "lib:es/Math#max" || expr.model === "lib:es/Math#min") {
        args = [`[${argDocs.map((d) => render(d)).join(", ")}]`]
      }
      if (expr.model === "lib:es/Set#constructor") {
        const key = expr.type.k === "set" ? setKey(expr.type.elem) : "TsLean.JsKey.str"
        args = [args[0] === undefined ? "[]" : `(_root_.List.map ${key} ${args[0]})`]
      }
      if (SET_HAS_MODELS.has(expr.model)) {
        // The set holds `JsKey`s: the argument is wrapped in the key the element type names.
        const key = expr.receiver !== null && expr.receiver.type.k === "set" ? setKey(expr.receiver.type.elem) : "TsLean.JsKey.str"
        args = args.map((a) => `(${key} ${a})`)
      }
      const recv = receiver === null ? [] : [arg(receiver.doc)]
      if (expr.model === "lib:es/Array#prototype.slice" || expr.model === "lib:es/ReadonlyArray#prototype.slice") {
        // slice (xs) (b) (e): both bounds explicit. `slice()` is `slice(0, length)`
        // and `slice(b)` is `slice(b, length)` (ECMA-262 §23.1.3.27 steps 3-9: an
        // absent `end` is the length, an absent `start` is 0).
        args = [args[0] ?? "(TsLean.JsNum.int 0)", args[1] ?? `(TsLean.Array.length ${recv[0]})`]
      }
      // includes/indexOf (eq) (xs) (x): SameValueZero vs strict equality (§7.2.11 vs §7.2.14).
      const leading = expr.model === "lib:es/Array#prototype.includes" || expr.model === "lib:es/ReadonlyArray#prototype.includes"
        ? ["TsLean.Array.sameValueZeroNumM"]
        : expr.model === "lib:es/Array#prototype.indexOf" || expr.model === "lib:es/ReadonlyArray#prototype.indexOf" ? ["TsLean.Array.strictNumM"] : []
      const all = row.receiver === "last" ? [...args, ...recv] : [...leading, ...recv, ...args]
      const applied = [fn, ...all].join(" ")
      const allBindings = [...(receiver?.bindings ?? []), ...bindings]
      if (!row.monadic) return { bindings: allBindings, doc: raw(all.length === 0 ? fn : `(${applied})`) }
      const bound = bindMonadic(fn.split(".").pop() ?? "lib", applied, ctx)
      return { bindings: [...allBindings, bound.binding], doc: ident(bound.name) }
    }
    case "extCall": {
      // The receiver of a member call is the external's first argument and is
      // evaluated first (JS order): `xs.find(f)` is `ext_…find_<hash> xs f`.
      if (expr.receiver !== undefined && expr.receiver.type.k === "option") {
        return refuse("TSL-E500", `the external call \`${expr.ext}\` on an optional-chain receiver (\`o?.a.f(…)\`, \`a?.f(…)\`) has no emission`)
      }
      if (expr.receiver !== undefined && receiverTuple(expr.receiver.type, ctx) !== undefined) {
        return refuse("TSL-E500", `the external call \`${expr.ext}\` on a tuple receiver has no emission (a tuple is a product, not a list)`)
      }
      const receiver = expr.receiver === undefined ? null : emitExpr(expr.receiver, ctx)
      const sig = externalSignature(expr.ext, libraryArgTypes(expr), expr.type, expr.receiver?.type)
      const { bindings, argDocs } = emitArgs(expr.args, ctx, "library")
      const applied = [`${ctx.lean.external}.${sig.name}`, ...(receiver === null ? [] : [arg(receiver.doc)]), ...argDocs.map(arg)].join(" ")
      const bound = bindMonadic(sig.name.replace(/_[0-9a-f]{8}$/, "").replace(/^ext_/, ""), applied, ctx)
      return { bindings: [...(receiver?.bindings ?? []), ...bindings, bound.binding], doc: ident(bound.name) }
    }
    case "object": {
      const declared = recordDecl({ k: "ref", decl: expr.decl }, ctx)?.fields
      const emissions = expr.fields.map((f) => ({
        name: f.name,
        // The slot's flow site converts the value, an optional slot's to `Option T` (`some v`): written as it is.
        emitted: emitExpr(f.value, ctx),
      }))
      const bindings = emissions.flatMap((f) => f.emitted.bindings)
      const given = new Map(emissions.map((f) => [f.name, f]))
      const slots: readonly { readonly name: string; readonly optional: boolean }[] =
        declared ?? emissions.map((f) => ({ name: f.name, optional: false }))
      const assigns: string[] = []
      for (const slot of slots) {
        const f = given.get(slot.name)
        if (f === undefined) {
          if (slot.optional) assigns.push(`${projName(slot.name)} := none`)
          continue
        }
        assigns.push(`${projName(slot.name)} := ${arg(f.emitted.doc)}`)
      }
      const body = assigns.length === 0 ? "{ }" : `{ ${assigns.join(", ")} }`
      return { bindings, doc: raw(`(${body} : ${tyOf({ k: "ref", decl: expr.decl }, ctx)})`) }
    }
    case "spreadUpdate": {
      if (tupleOf(expr.base.type, ctx) !== undefined) return refuse("TSL-E500", "the spread of a tuple into an object literal has no emission (a tuple is a product, not a record)")
      const base = emitExpr(expr.base, ctx)
      const emissions = expr.fields.map((f) => ({ name: f.name, emitted: emitExpr(f.value, ctx) }))
      const bindings = [...base.bindings, ...emissions.flatMap((f) => f.emitted.bindings)]
      const withFields = emissions.map((f) => `${projName(f.name)} := ${arg(f.emitted.doc)}`).join(", ")
      // Lean structure update `{ base with f := v }`: every unlisted field of the base is kept.
      return { bindings, doc: raw(`({ ${arg(base.doc)} with ${withFields} } : ${tyOf(expr.type, ctx)})`) }
    }
    case "spreadMerge":
      return emitSpreadMerge(expr, ctx)
    case "array": {
      if (tupleOf(expr.type, ctx) !== undefined) return emitTupleLiteral(expr, ctx)
      const bindings: string[] = []
      const segments: string[] = []
      let run: string[] = []
      const flush = (): void => {
        segments.push(`(TsLean.List.ofArray [${run.join(", ")}])`)
        run = []
      }
      for (const item of expr.items) {
        // `[...set]` takes the set's values itself (below): the set is not converted to the array type.
        const e = emitExpr(item.value, ctx, item.k === "spread" && item.value.type.k === "set" ? { to: item.value.type } : {})
        bindings.push(...e.bindings)
        if (item.k === "spread") {
          if (run.length > 0) flush()
          // `[...set]` iterates the set's values in insertion order: the
          // spread contributes a `List` of the set's elements, not the set.
          const spread = item.value.type.k === "set" ? setValues(arg(e.doc), item.value.type.elem) : arg(e.doc)
          segments.push(spread)
        } else {
          run.push(render(e.doc))
        }
      }
      if (run.length > 0 || segments.length === 0) flush()
      return { bindings, doc: raw(segments.length === 1 ? segments[0]! : `(${segments.join(" ++ ")})`) }
    }
    case "lambda": {
      // Every lambda is emitted in `JsResult ε`: its Lean shape is
      // `A → … → TsLean.JsResult ε R`, the shape the signature-keyed
      // externals (`externalSignature`) and `TsLean.Array.*M` expect.
      const names = expr.params.map((p) => ctx.lean.local(String(p.id)) || p.name)
      const params = expr.params.map((p, i) => `(${mangleIdent(names[i]!)} : ${tyOf(p.type, ctx)})`)
      const locals = new Map(ctx.locals)
      expr.params.forEach((p) => locals.set(String(p.id), p.type))
      const result = expr.type.k === "fn" ? expr.type.result : undefined
      const inner: DeclarationScope = { ...ctx, locals, resultType: result ?? ctx.resultType }
      const lines: string[] = []
      if (Array.isArray(expr.body)) {
        // A parameter the body reassigns is a mutable local (a Lean
        // parameter is not); the front-end refuses it today (TSL-E230).
        const body = expr.body as readonly TsirStmt[]
        const reassigned = new Set(assignedOuterLocals(body, ctx.lean.local))
        lines.push(...names.filter((n) => reassigned.has(n)).map((n) => `let mut ${mangleIdent(n)} := ${mangleIdent(n)}`))
        lines.push(...emitStmts(body, inner).lines, ...unreachableEnd(body, result))
      } else {
        const body = expr.body as TsirExpr
        const e = emitExpr(body, inner)
        lines.push(...e.bindings, `pure ${arg(e.doc)}`)
      }
      if (lines.length === 0) lines.push("pure ()")
      return pure(raw(`(fun ${params.length === 0 ? "()" : params.join(" ")} => do\n${indentBlock(lines, 4).join("\n")})`))
    }
    case "typeTest": {
      if (expr.op === "tagEq") {
        const wanted = String(expr.value ?? "")
        const literal = raw(jsStringTerm(wanted))
        const union = unionOf(expr.arg.type, declsOf(ctx))
        if (union !== undefined) {
          const subject = emitExpr(expr.arg, ctx)
          return { bindings: subject.bindings, doc: paren(binop("==", raw(`(${tagFnName(ctx.lean, union)} ${arg(subject.doc)})`), literal)) }
        }
        // Already narrowed to a variant: the answer is static.
        const narrowed = variantOf(expr.arg.type, declsOf(ctx))
        if (narrowed !== undefined) return pure(ident(narrowed.tag === wanted ? "true" : "false"))
        if (tupleOf(expr.arg.type, ctx) !== undefined) return refuse("TSL-E500", "a `_tag` test of a tuple has no emission (a tuple is a product, not a record)")
        // A plain record with a `_tag` field: an ordinary string comparison.
        const subject = emitExpr(expr.arg, ctx)
        return { bindings: subject.bindings, doc: paren(binop("==", proj(subject.doc, "_tag"), literal)) }
      }
      const a = emitExpr(expr.arg, ctx)
      // `typeof x === "…"` on a statically-typed operand is decided by the type
      // (ECMA-262 §13.5.3): an option is its absent value's tag (`undefined`
      // for `undef`, `object` for `null`) when `none`, its payload's tag when
      // `some`. `null` and `undefined` therefore answer differently.
      if (expr.op === "typeof" && typeof expr.value === "string") {
        const decided = typeofDecision(expr.arg.type, expr.value, ctx)
        if (decided !== undefined) {
          if (decided === "none" || decided === "some") {
            const test = `(${arg(a.doc)}).isNone`
            return { bindings: a.bindings, doc: raw(decided === "none" ? test : `(!${test})`) }
          }
          return { bindings: a.bindings, doc: ident(decided ? "true" : "false") }
        }
      }
      // A runtime type test the static type does not decide (`isUndef`,
      // `isNull`, `isArray`, an undecided `typeof`) would need a dynamic value
      // representation the typed carriers do not have.
      return refuse("TSL-E500", `the type test \`${expr.op}${expr.value === null ? "" : ` ${JSON.stringify(expr.value)}`}\` on a \`${expr.arg.type.k}\` value is not decided by its static type`)
    }
    case "yieldStar":
      // Generator delegation belongs to a library adapter's block owner (P5).
      return refuse("TSL-E500", "`yield*` has no emission (library adapters, P5)")
    case "assumeCast": {
      // The cast is an ASSUMED input-domain fact: emit the value unchanged
      // and carry the assumption id as a comment marker on the binding.
      // The value keeps its meaning at the cast's type: its flow site converts it
      // (a variant record cast to its union takes the union's constructor,
      // T-P2-39), and a non-null assertion unwraps the `Option` it asserts away
      // (`a[xs[0]!]` indexes with a `JsNum`; `none` is a model failure, the
      // ASSUMED fact violated; T-FLOW-05).
      const a = emitExpr(expr.arg, ctx, String(expr.assumption).startsWith("a:nonNull.") ? { nonNull: String(expr.assumption) } : {})
      return { bindings: [...a.bindings, `-- assumeCast ${expr.assumption}`], doc: a.doc }
    }
    default:
      return assertNever(expr, "TSIR expression")
  }
}

type RecordDecl = Extract<TsirTypeDecl, { readonly k: "record" }>

/** One source already emitted: the values of an explicit-property group (pure
 * terms, their bindings hoisted), or a spread value bound by a term-level `let`. */
type MergeItem =
  | { readonly k: "props"; readonly fields: ReadonlyMap<string, { readonly doc: LeanDoc; readonly type: TsirType }> }
  | { readonly k: "spread"; readonly name: string; readonly decl: RecordDecl }

/** `spreadMerge` (CCR-EL-142): an object literal with several sources, decided
 * key by key, later source wins (ECMA-262 §13.2.5.5 CopyDataProperties order).
 *
 * The record's own value for a key is a fold over the sources in order: an
 * explicit property replaces it (a value that is `undefined` is `none`, the
 * carrier's only absent/undefined state); a required key of a spread record
 * replaces it; an OPTIONAL key of a spread record replaces it only when
 * `some`, and otherwise the earlier value stays. The front-end refuses a
 * source whose optional key can hold an explicit `undefined` (TSL-E216), the
 * one case the option cannot express.
 *
 * Bindings keep JS evaluation order. A `when` (the spread of a conditional)
 * splits the rest of the literal in two: each branch emits the remaining
 * sources itself, so a fallible term of the untaken branch never runs. */
function emitSpreadMerge(expr: Extract<TsirExpr, { readonly k: "spreadMerge" }>, ctx: DeclarationScope): Emission {
  const target = recordDecl(expr.type, ctx)
  if (target === undefined) throw new Error("emitExpr: spreadMerge needs a record type")
  const type = tyOf(expr.type, ctx)

  const mergeTerm = (items: readonly MergeItem[], lets: readonly string[]): LeanDoc => {
    const assigns = target.fields.map((slot) => {
      let acc: string | undefined
      for (const item of items) {
        if (item.k === "props") {
          const f = item.fields.get(slot.name)
          if (f !== undefined) acc = arg(f.doc)
          continue
        }
        const source = item.decl.fields.find((f) => f.name === slot.name)
        if (source === undefined) continue
        const read = `${item.name}.${projName(slot.name)}`
        if (!source.optional) {
          acc = spreadReadAt(read, source, slot, ctx)
        } else if (slot.optional) {
          // Both sides are options of the same type: nothing earlier means the
          // source's option is the value.
          acc = acc === undefined ? read : `(match ${read} with | some v => some v | none => ${acc})`
        } else if (acc === undefined) {
          throw new Error(`emitExpr: spreadMerge required field ${slot.name} has only an optional source`)
        } else {
          acc = `(match ${read} with | some v => v | none => ${acc})`
        }
      }
      if (acc === undefined) {
        if (!slot.optional) throw new Error(`emitExpr: spreadMerge required field ${slot.name} has no source`)
        acc = "none"
      }
      return `${projName(slot.name)} := ${acc}`
    })
    const body = assigns.length === 0 ? "{ }" : `{ ${assigns.join(", ")} }`
    return raw(`(${lets.map((l) => `${l}; `).join("")}(${body} : ${type}))`)
  }

  const emitFrom = (sources: readonly ObjectSource[], done: readonly MergeItem[], doneLets: readonly string[]): Emission => {
    const bindings: string[] = []
    const items = [...done]
    const lets = [...doneLets]
    for (const [index, source] of sources.entries()) {
      if (source.k === "props") {
        const fields = new Map<string, { readonly doc: LeanDoc; readonly type: TsirType }>()
        for (const f of source.fields) {
          const e = emitExpr(f.value, ctx)
          bindings.push(...e.bindings)
          fields.set(f.name, { doc: e.doc, type: f.value.type })
        }
        items.push({ k: "props", fields })
      } else if (source.k === "spread") {
        const decl = recordDecl(source.value.type, ctx)
        if (decl === undefined && tupleOf(source.value.type, ctx) !== undefined) return refuse("TSL-E500", "the spread of a tuple into an object literal has no emission (a tuple is a product, not a record)")
        if (decl === undefined) throw new Error("emitExpr: spreadMerge spread of a non-record")
        const e = emitExpr(source.value, ctx)
        bindings.push(...e.bindings)
        if (e.doc.k === "ident") {
          items.push({ k: "spread", name: render(e.doc), decl })
        } else {
          const name = ctx.names.fresh("spread")
          lets.push(`let ${name} := ${render(e.doc)}`)
          items.push({ k: "spread", name, decl })
        }
      } else {
        const test = emitExpr(source.test, ctx)
        bindings.push(...test.bindings)
        const rest = sources.slice(index + 1)
        const a = emitFrom([...source.then, ...rest], items, lets)
        const b = emitFrom([...source.else, ...rest], items, lets)
        if (a.bindings.length === 0 && b.bindings.length === 0) {
          return { bindings, doc: paren(leanIf(test.doc, a.doc, b.doc)) }
        }
        const bound = bindMonadic("merge", "", ctx)
        const branch = (e: Emission): string[] => [...e.bindings, `pure ${arg(e.doc)}`]
        return { bindings: [...bindings, ...conditionalBinding(bound, render(test.doc), branch(a), branch(b))], doc: ident(bound.name) }
      }
    }
    return { bindings, doc: mergeTerm(items, lets) }
  }

  return emitFrom(expr.sources, [], [])
}

/** Is `type` a boolean (or a boolean literal)? */
function isBoolType(type: TsirType): boolean {
  return type.k === "bool" || (type.k === "lit" && typeof type.value === "boolean")
}

/** JavaScript `ToBoolean` (ECMA-262 §7.1.2) of the value `term` of `type`, as a
 * Lean `Bool` term (T-P2-41), or undefined when the model has no exact one
 * (an opaque value). A number is falsy exactly when it is `0` (`-0` is the
 * model's `int 0`) or `NaN` — the value-erased `frac` is a finite non-integer,
 * never zero, so it is truthy; a string when it is empty; `undefined`/`null`
 * always; an object, array, map, set or function never; an option when it is
 * absent, else as its payload. The term is pure, so dropping it (a constant
 * answer) loses no effect. */
export function truthiness(term: string, type: TsirType, ctx: DeclarationScope, aliases: ReadonlySet<string> = new Set()): string | undefined {
  switch (type.k) {
    case "bool":
      return term
    case "lit":
      return typeof type.value === "boolean" ? term : typeof type.value === "number" ? (type.value !== 0 ? "true" : "false") : type.value !== "" ? "true" : "false"
    case "num":
      return `(match ${term} with | TsLean.JsNum.int 0 => false | TsLean.JsNum.nan => false | _ => true)`
    case "str":
      return `(!${term}.units.isEmpty)`
    case "bigint":
      return `(${term} != 0)`
    case "undef":
    case "null":
    case "void":
      return "false"
    case "array":
    case "tuple":
    case "map":
    case "set":
    case "fn":
      return "true"
    case "option": {
      if (type.none === "both") return undefined
      const some = truthiness("v", type.some, ctx, aliases)
      return some === undefined ? undefined : `(match ${term} with | some v => ${some} | none => false)`
    }
    case "ref": {
      const decl = declsOf(ctx).get(type.decl)
      if (decl === undefined) return undefined
      if (decl.k === "record" || decl.k === "union") return "true"
      if (decl.k === "enum") return truthiness(term, { k: "str" }, ctx, aliases)
      if (aliases.has(type.decl)) return undefined
      return truthiness(term, decl.target, ctx, new Set([...aliases, type.decl]))
    }
    default:
      return undefined
  }
}

/** A tested value (`if`, `? :`, a loop test, `!`) as a Lean `Bool`: itself
 * when it is one, else its `ToBoolean`; refused when the model has none. */
export function testDoc(doc: LeanDoc, type: TsirType, ctx: DeclarationScope): LeanDoc {
  if (isBoolType(type)) return doc
  const t = truthiness(arg(doc), type, ctx)
  return t === undefined ? refuse("TSL-E500", `the truthiness of a \`${type.k}\` value is not decided by its static type`) : raw(t)
}

/** `a || b` / `a && b` over non-boolean operands (ECMA-262 §13.13): the value
 * of an operand, not a boolean. `a || b` is `a` when `a` is truthy, else `b`;
 * `a && b` is `b` when `a` is truthy, else `a`; `b` is evaluated only on the
 * path that reaches it. The left value is bound once (`let or_l_N := a`) and
 * tested with {@link truthiness}. Both operands must have the result's Lean
 * type, except `a || b` with an optional `a` whose payload has it (`x || 0`
 * for `x: number | undefined`): a truthy `a` is present, so it is unwrapped
 * (a model failure if not, never a wrong value). Any other shape (`0 || ""`,
 * a union result) has no single carrier and is refused. */
function valueLogic(expr: Extract<TsirExpr, { readonly k: "logic" }>, l: Emission, r: Emission, ctx: DeclarationScope): Emission {
  // Both operands were converted to the result's type at their flow sites (`emitExpr`): a pair with no single
  // carrier never gets here. An optional `a` of `a || b` lands at `Option` of the result and is unwrapped below.
  const optionL = expr.op === "or" && expr.l.type.k === "option" && expr.type.k !== "option"
  // `a && b` yields `a` itself when it is falsy: the left operand is no flow site, so it must already be a value of
  // the result's Lean type.
  if (expr.op === "and" && tyOf(expr.l.type, ctx) !== tyOf(expr.type, ctx)) {
    return refuse("TSL-E500", `\`&&\` over a \`${expr.l.type.k}\` and a \`${expr.r.type.k}\` value with a \`${expr.type.k}\` result has no single Lean carrier`)
  }
  const left = ctx.names.fresh(`${expr.op}_l`)
  const test = truthiness(left, expr.l.type, ctx)
  if (test === undefined) return refuse("TSL-E500", `the truthiness of a \`${expr.l.type.k}\` value is not decided by its static type`)
  const bindings = [...l.bindings, `let ${left} := ${render(l.doc)}`]
  if (!optionL && r.bindings.length === 0) {
    const doc = expr.op === "or" ? `(if ${test} then ${left} else ${arg(r.doc)})` : `(if ${test} then ${arg(r.doc)} else ${left})`
    return { bindings, doc: raw(doc) }
  }
  const bound = bindMonadic(expr.op, "", ctx)
  const rLines = [...r.bindings, `pure ${arg(r.doc)}`]
  const leftLines = optionL ? [`${left}.getDM (${NARROW_FAIL})`] : [`pure ${left}`]
  const [thenLines, elseLines] = expr.op === "or" ? [leftLines, rLines] : [rLines, leftLines]
  return { bindings: [...bindings, ...conditionalBinding(bound, test, thenLines, elseLines)], doc: ident(bound.name) }
}

/** A part of a string concatenation as a `JsString` (ECMA-262 §7.1.17
 * ToString): `pure` a pure `JsString` term, or `monadic` a `JsResult ε
 * String` term to bind first (a number: `JsNum.toJsString`, exact for an
 * integer and the named values, a model failure for the value-erased `frac`
 * and an unsafe integer — never a guessed string). */
function stringPart(term: string, type: TsirType, ctx: DeclarationScope, aliases: ReadonlySet<string> = new Set()): { readonly pure: string; readonly monadic?: undefined } | { readonly pure?: undefined; readonly monadic: string } | undefined {
  const str = jsStringTerm
  switch (type.k) {
    case "str":
      return { pure: term }
    case "num":
      return { monadic: `TsLean.JsNum.toJsString ${term}` }
    case "bool":
      return { pure: `(if ${term} then ${str("true")} else ${str("false")})` }
    case "bigint":
      return { pure: `(TsLean.JsString.ofUtf16 (_root_.Int.repr ${term}))` }
    case "lit":
      return typeof type.value === "string" ? { pure: term } : typeof type.value === "number" ? { monadic: `TsLean.JsNum.toJsString ${term}` } : stringPart(term, { k: "bool" }, ctx, aliases)
    case "undef":
    case "void":
      return { pure: str("undefined") }
    case "null":
      return { pure: str("null") }
    case "option": {
      if (type.none === "both") return undefined
      const absent = type.none === "null" ? "null" : "undefined"
      const some = stringPart("v", type.some, ctx, aliases)
      if (some === undefined) return undefined
      const present = some.monadic !== undefined ? some.monadic : `pure (${some.pure}).toString`
      if (some.monadic === undefined) return { pure: `(match ${term} with | some v => ${some.pure} | none => ${str(absent)})` }
      return { monadic: `(match ${term} with | some v => ${present} | none => pure ${leanStringLiteral(absent)})` }
    }
    case "ref": {
      const decl = declsOf(ctx).get(type.decl)
      if (decl?.k === "enum") return { pure: term }
      if (decl?.k === "alias" && !aliases.has(type.decl)) return stringPart(term, decl.target, ctx, new Set([...aliases, type.decl]))
      return undefined
    }
    default:
      return undefined
  }
}

/** `a[i]` / `s[i]` (T-BLT-13): the bracket read is a property lookup, so it is
 * `TsLean.Array.getIndex` / `TsLean.JsString.get` (pure `Option`: a negative,
 * fractional, `NaN`, infinite or out-of-range index is `undefined`), never the
 * `.at()` models `atIndex` / `atIdx` (a negative index counts from the end there).
 * The read is pure, so it binds nothing itself; the operands keep their own
 * bindings. With `unwrap` the option is narrowed to the element type the
 * front-end assigned; without it the option is kept (`const x = a[i]; if (x ===
 * undefined) …` compares the option itself). */
export function emitIndex(expr: Extract<TsirExpr, { readonly k: "index" }>, ctx: DeclarationScope, unwrap: boolean): Emission {
  const tuple = receiverTuple(expr.arr.type, ctx)
  if (tuple !== undefined) return emitTupleRead(expr, tuple, ctx)
  const arr = emitExpr(expr.arr, ctx)
  const idx = emitExpr(expr.index, ctx)
  // `o?.a[i]`: the receiver is the chain's `T | undefined` (the checker accepts
  // the plain `[i]` only because the chain short-circuits). An absent receiver
  // is an absent element, and the index is not evaluated (T-BLT-10).
  const chained = expr.arr.type.k === "option"
  const receiver = expr.arr.type.k === "option" ? expr.arr.type.some : expr.arr.type
  const fn = receiver.k === "str" ? "TsLean.JsString.get" : "TsLean.Array.getIndex"
  let bindings: readonly string[]
  let read: LeanDoc
  if (!chained) {
    bindings = [...arr.bindings, ...idx.bindings]
    read = app(ident(fn), arr.doc, idx.doc)
  } else if (idx.bindings.length === 0) {
    const present = ctx.names.fresh("present")
    bindings = arr.bindings
    read = app(ident("Option.bind"), arr.doc, lambda([present], app(ident(fn), ident(present), idx.doc)))
  } else {
    // The index has bindings (it can fail): they run only on a present receiver.
    const present = ctx.names.fresh("present")
    const at = bindMonadic("idx", "", ctx)
    bindings = [
      ...arr.bindings,
      `${at.binding}match ${render(arr.doc)} with`,
      `  | some ${present} => do`,
      ...indentBlock([...idx.bindings, `pure (${fn} ${present} ${arg(idx.doc)})`], 4),
      "  | none => pure none",
    ]
    read = ident(at.name)
  }
  if (!unwrap || isOptionType(expr.type) || isNilType(expr.type)) return { bindings, doc: read }
  const some = bindMonadic("idx_some", `${arg(read)}.getDM (${NARROW_FAIL})`, ctx)
  return { bindings: [...bindings, some.binding], doc: ident(some.name) }
}

type TupleType = Extract<TsirType, { readonly k: "tuple" }>

/** The tuple a type is, looking through aliases (`undefined` when it is not one; an option of a tuple is not). */
function tupleOf(type: TsirType, ctx: DeclarationScope): TupleType | undefined {
  return tupleOfType(type, declsOf(ctx))
}

/** The tuple an optional-chain-aware receiver holds: the tuple itself, or the payload of an option of one. */
function receiverTuple(type: TsirType, ctx: DeclarationScope): TupleType | undefined {
  return tupleOf(type.k === "option" ? type.some : type, ctx)
}

/** The component `i` of `n` of a right-nested product `A × B × C` (a one-component tuple is its component):
 * `p.1`, `p.2.1`, `p.2.2`. */
export function tupleProjection(term: string, i: number, n: number): string {
  if (n === 1) return term
  return `${term}${".2".repeat(i)}${i === n - 1 ? "" : ".1"}`
}

/** `t[k]` on a tuple (T-CHK-06 audit rows 1, 2): the projection of the product, for a literal in-range `k`. A tuple's
 * members have their own types, so a computed index has no single element type, and an optional-chain receiver is an
 * `Option` of a product: both are refused. The read is pure and cannot miss, so it binds only through its receiver. */
function emitTupleRead(expr: Extract<TsirExpr, { readonly k: "index" }>, tuple: TupleType, ctx: DeclarationScope): Emission {
  if (expr.arr.type.k === "option") return refuse("TSL-E500", "a read `t?.[k]` of an optional tuple has no emission (a tuple is a product, not a list)")
  const k = expr.index.k === "lit" && typeof expr.index.value === "number" ? expr.index.value : undefined
  if (k === undefined || !Number.isInteger(k)) {
    return refuse("TSL-E500", "a tuple read at a computed index (`t[i]`) has no emission: the members have different types, so the read has no single element type (a literal index reads a member)")
  }
  if (k < 0 || k >= tuple.elems.length) return refuse("TSL-E500", `a tuple read at index ${k} is outside the ${tuple.elems.length} members of the tuple`)
  const arr = emitExpr(expr.arr, ctx)
  const read = raw(tupleProjection(arg(arr.doc), Object.is(k, -0) ? 0 : k, tuple.elems.length))
  if (!tupleReadNarrows(expr, declsOf(ctx))) return { bindings: arr.bindings, doc: read }
  // An optional member read at its value type: the checker narrowed it; unwrap like a narrowed local (a wrong
  // narrowing is a model failure, never a wrong value).
  const some = bindMonadic("tup_some", `${arg(read)}.getDM (${NARROW_FAIL})`, ctx)
  return { bindings: [...arr.bindings, some.binding], doc: ident(some.name) }
}

/** A tuple literal `[a, b]` whose contextual type is a tuple: the product `(a, b)` (a one-member tuple is the member).
 * Each member is converted at its own flow site by `emitExpr`; a spread member has no fixed arity and is refused. */
function emitTupleLiteral(expr: Extract<TsirExpr, { readonly k: "array" }>, ctx: DeclarationScope): Emission {
  const tuple = tupleOf(expr.type, ctx)!
  if (expr.items.some((item) => item.k === "spread")) return refuse("TSL-E500", "a spread inside a tuple literal (`[...xs, y]`) has no emission: the arity of the product is not fixed")
  if (expr.items.length !== tuple.elems.length || expr.items.length === 0) {
    return refuse("TSL-E500", `a tuple literal of ${expr.items.length} members at a tuple of ${tuple.elems.length} has no emission`)
  }
  const members = expr.items.map((item) => emitExpr(item.value, ctx))
  const bindings = members.flatMap((m) => m.bindings)
  return { bindings, doc: raw(members.length === 1 ? arg(members[0]!.doc) : `(${members.map((m) => render(m.doc)).join(", ")})`) }
}

/** A field name as a structure-field / projection identifier. */
function projName(name: string): string {
  return mangleIdent(name)
}

/** `number` or a number-literal type. */
function isNumberPayload(type: TsirType): boolean {
  return type.k === "num" || (type.k === "lit" && typeof type.value === "number")
}

/** A strict comparison whose operands are numbers, at least one of them optional
 * (the pair of plain numbers is the `num` relation, decided by the front-end). */
function optionalNumberComparison(l: TsirType, r: TsirType): boolean {
  const numeric = (t: TsirType): boolean => isNumberPayload(t) || (t.k === "option" && isNumberPayload(t.some))
  return numeric(l) && numeric(r) && (l.k === "option" || r.k === "option")
}

type NilKind = "undef" | "null"

/** The nil constant an expression is, if it is one: `undefined` or `null`. */
function nilConstKind(expr: TsirExpr): NilKind | undefined {
  if (expr.k === "libConst" && expr.model === "lib:es/undefined#value") return "undef"
  if (expr.k === "lit" && expr.value === null) return "null"
  return undefined
}

/** The absent value of the Lean `Option` an expression has (its own option
 * type, or the declared option type of a local read at a narrowed type);
 * `undefined` when it is not an option. */
function optionNone(expr: TsirExpr, ctx: DeclarationScope): "undef" | "null" | "both" | undefined {
  if (expr.type.k === "option") return expr.type.none
  if (expr.k !== "var") return undefined
  const declared = localType(String(expr.ref), ctx)
  return declared !== undefined && declared.k === "option" ? declared.none : undefined
}

/** The `typeof` tag a value of `type` always has, when the type fixes it. */
function typeofTag(type: TsirType, ctx: DeclarationScope): string | undefined {
  switch (type.k) {
    case "num": return "number"
    case "str": return "string"
    case "bool": return "boolean"
    case "bigint": return "bigint"
    case "undef": case "void": return "undefined"
    case "null": return "object"
    case "lit": return typeof type.value
    case "array": case "tuple": case "map": case "set": return "object"
    case "fn": return "function"
    case "ref": {
      const decl = declsOf(ctx).get(type.decl)
      return decl === undefined ? undefined : decl.k === "enum" ? "string" : decl.k === "record" || decl.k === "union" ? "object" : undefined
    }
    default: return undefined
  }
}

/** `typeof x === wanted` decided by the static type of `x`: a boolean when the
 * answer is constant, `"none"`/`"some"` when it is exactly "x is absent"/"x is
 * present", `undefined` when the type does not fix the tags. */
function typeofDecision(type: TsirType, wanted: string, ctx: DeclarationScope): boolean | "none" | "some" | undefined {
  if (type.k !== "option") {
    const tag = typeofTag(type, ctx)
    return tag === undefined ? undefined : tag === wanted
  }
  if (type.none === "both") return undefined
  const noneTag = type.none === "undef" ? "undefined" : "object"
  const someTag = typeofTag(type.some, ctx)
  if (someTag === undefined) return undefined
  const noneHit = noneTag === wanted
  const someHit = someTag === wanted
  return noneHit && someHit ? true : !noneHit && !someHit ? false : noneHit ? "none" : "some"
}

/** Values of these types are never `undefined` or `null`, so a strict
 * comparison with either is statically false. */
function neverNullish(type: TsirType, ctx: DeclarationScope): boolean {
  switch (type.k) {
    case "num": case "bigint": case "str": case "bool": case "lit":
    case "array": case "tuple": case "map": case "set":
      return true
    case "ref": {
      const decl = declsOf(ctx).get(type.decl)
      return decl !== undefined && (decl.k === "record" || decl.k === "enum" || decl.k === "union")
    }
    default:
      return false
  }
}

/** The list a `for…of` iterates (ECMA-262 §14.7.5): an array's elements, or
 * a set's values in insertion order. Other iterables (strings by code point,
 * maps by entry) have no emission. */
export function iterableList(expr: TsirExpr, ctx: DeclarationScope): { readonly bindings: readonly string[]; readonly text: string } {
  if (expr.type.k !== "array" && expr.type.k !== "set") {
    return refuse("TSL-E500", `\`for…of\` over a \`${expr.type.k}\` value has no emission (arrays and sets only)`)
  }
  const e = emitExpr(expr, ctx)
  return { bindings: e.bindings, text: expr.type.k === "set" ? setValues(arg(e.doc), expr.type.elem) : render(e.doc) }
}

/** The elements of a `JsSet` as a `List` of the element type: `JsSet.values`
 * yields `JsKey`s, and a set of `T` only ever holds the key constructor
 * `setKey(T)` builds, so the other constructors cannot occur. */
function setValues(set: string, elem: TsirType): string {
  return `(_root_.List.filterMap (fun k => match k with | ${setKey(elem)} x => some x | _ => none) (TsLean.JsSet.values ${set}))`
}

function setKey(elem: TsirType): string {
  return elem.k === "num" ? "TsLean.JsKey.num" : elem.k === "bool" ? "TsLean.JsKey.bool" : "TsLean.JsKey.str"
}

/** The built-in `length` row for a receiver type: the array row, or the string
 * row for a string (or string-literal) receiver; `undefined` for any other type. */
function lengthRowOf(type: TsirType): string | undefined {
  if (type.k === "array") return "TsLean.Array.length"
  if (type.k === "str" || type.k === "lit") return "TsLean.JsString.length"
  return undefined
}

/** Is the record field `name` of `type` itself optional (`Option _`)? */
function isOptionFieldOf(type: TsirType, name: string, ctx: DeclarationScope): boolean {
  const field = recordDecl(type, ctx)?.fields.find((f) => f.name === name)
  return field !== undefined && (field.optional || isOptionType(field.type))
}

/** The signature of the module function a `v:` id names — of this module
 * (`fnSigs`, by name) or of another (`program`, by id) — or `undefined` for a
 * local (`l:f`) or a constant. Every reference to it is emitted qualified
 * (`LeanNames.ref`); the module imports its owner (`Linked.imports`). */
function moduleFunctionSig(id: string, ctx: DeclarationScope): { readonly params: readonly TsirType[]; readonly result: TsirType } | undefined {
  if (!id.startsWith("v:")) return undefined
  return ctx.program.facts.functions.get(id)
}

function emitArgs(
  args: readonly TsirExpr[],
  ctx: DeclarationScope,
  callee: "program" | "library" = "program",
): { readonly bindings: readonly string[]; readonly argDocs: readonly LeanDoc[] } {
  // `calling` is a property of the CALLEE (T-FLOW-06): a same-program callee's declared parameter type is its own
  // Lean parameter type, so a function value is adapted to the target's arity; a library callee's parameter type is
  // the calling type the member passes (`element, index, array`), while the facade applies the callback to what the
  // chosen form passes (`mapM` or `mapIdxM`, `libCall.form`): the callback keeps its own arity, only its parameter
  // and result types are converted.
  const override: ConversionOverride = { calling: callee === "program" }
  // Left-to-right binding order is the JS evaluation order (task
  // instruction 1): each argument's bindings land before the next
  // argument's, even when the final term could reorder them.
  const bindings: string[] = []
  const argDocs: LeanDoc[] = []
  args.forEach((a) => {
    const emitted = emitExpr(a, ctx, override)
    bindings.push(...emitted.bindings)
    argDocs.push(emitted.doc)
  })
  return { bindings, argDocs }
}

/** Emit one expression as a complete `do` block body (bindings + value). */
export function emitExprDo(expr: TsirExpr, ctx: DeclarationScope): string {
  const { bindings, doc } = emitExpr(expr, ctx)
  return [""].concat(bindings).concat([render(doc)]).join("\n").replace(/^\n/, "")
}
