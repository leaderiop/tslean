import { UNKNOWN_TYPE, fieldValueType, isUnknownType, logicLeftFlows, pushAll, recordOf, recordsOf, resolveDecl, typeTable, variantName, walkExpr, walkStmts } from "@ts-lean/tsir"
import type { LeanDoc } from "./leandoc.ts"
import { app, binop, ident, lambda, leanIf, paren, proj, raw } from "./leandoc.ts"
import { jsStringTerm, leanNumLiteral, leanStringLiteral, print } from "./print.ts"
import { externalSignature } from "./externals.ts"
import { checkedOperands, fixedDetails } from "./external-operands.ts"
import { libraryArgTypes } from "./library-args.ts"
import { assignPlace, emitStmts, unreachableEnd } from "./stmt.ts"
import { isNilType, isOptionType, leanType, readsCarrierElement, tupleOfType, tupleReadNarrows } from "./types.ts"
import type { DeclarationScope } from "./scope.ts"
import { mangleIdent, projName } from "./names.ts"
import type { TypeDecls } from "./types.ts"
import { asFnName, ctorName, tagFnName, tagTerm, unionOf, variantOf } from "./unions.ts"
import { shapeOfRecord } from "./shapes.ts"
import { hasDateMember, hasRecordMember, memberOfTag, memberTagOf, memberTags, typeofAsFnName, typeofCtorName, typeofFnName, typeofNarrowing, typeofUnionOf } from "./typeof-unions.ts"
import type { TypeofUnionDecl } from "./typeof-unions.ts"
import { applyConversion, conversion, leanKey, NARROW_FAIL, restMarks, siteOf, spreadPresentAt, spreadReadAt } from "./convert.ts"
import type { ConversionSite } from "./convert.ts"
import { assertNever, refuse, TranslatorRefusal } from "./refusal.ts"
import { assignedOuterLocals } from "./loops.ts"
import { flatLadderFits } from "./funs.ts"
import { backwardCallee, postTerm, thrownErrName, writeBacksOf } from "./backward-mode.ts"
import { FACADE, facadeMonadic, setKey } from "./facade.ts"
import type { FacadeEmission } from "./facade.ts"
import { localWriteOf, rebindingRow, rebindStatements, takenElementFn, takenReadOf } from "./builders.ts"
import { carrierGuard, matchedRead, readsNarrowed, unknownExtractor, withMatched } from "./unknown-match.ts"
import type { CarrierGuard } from "./unknown-match.ts"
import type { Rebinding } from "./builders.ts"
import { builtinConstant, builtinRef, declResolver, externalOperands, isDateValueType, isErrorValueType, isRegExpValueType, memberResultOf } from "@ts-lean/tsir/builtins"
import type { FormId } from "@ts-lean/tsir/builtins"
import type { ObjectSource, Place, TsirConst, TsirExpr, TsirFunction, TsirStmt, TsirTag, TsirType, TsirTypeDecl, TypeId } from "@ts-lean/tsir"
import type { TypeResolver } from "@ts-lean/tsir/builtins"
import { baseTypeOf, indexedElementOf, unaliased } from "@ts-lean/tsir"
import { claimedType, functionType, isUnplaced, keepsFields, lackedByCall, lackedField, namesOf, present, valueBranches } from "./held-types.ts"
import { effectCallLift, emitEffectCall, emitYieldStar, isEffectScope } from "./effect.ts"
import { handsFunctionOn, holdsFunction, onlyThrows, opensErrorType } from "./open-functions.ts"

/** Expression emission: TsirExpr → Lean terms in the `JsResult` carrier via
 * `do` (T-P2-04, ADR-EL-007/008; well-formedness fixes T-P2-09-F3).
 *
 * Fallibility table (pure stays pure — R-6 keeps proofs small); it agrees with `isMonadic` below:
 *   monadic  num (checked JsNum ops), call, libCall (per form row, `facadeMonadic`), extCall
 *   pure unless an operand is monadic or the read is narrowed
 *            index: the read itself is pure (`getIndex` / `JsString.get` return an `Option`, T-BLT-13). It is
 *            monadic only when `arr` or `index` is, or when the read is narrowed: the node's type is neither an
 *            option nor nil (`!(isOptionType(type) || isNilType(type))`), so the option is unwrapped with the failing
 *            `getDM`. An element of `unknown` values is the carrier, its absent value `.undef`: monadic only when read at
 *            a kind the checker narrowed it to (T-P6-100). A tuple read is a projection, monadic through its operands,
 *            `tupleReadNarrows`, or the same kind of a member of type `unknown` (T-P6-149).
 *            A read (a local, a constant, a field, an index) of an option of a union the checker narrowed (its kinds, or its
 *            variant) binds its payload's narrowing too (`narrowedPayload`, T-P6-97, T-P6-140), decided from the declared
 *            type of the place, not here; so does a present tuple member of such a union, or of a tagged union read
 *            at a variant (`presentNarrowed`, T-P6-104, T-P6-113).
 *   rel      pure on two strings (`JsString.lt`), monadic otherwise (`JsStrNum.lt`, ToNumeric), or through its operands
 *   pure     lit, libConst, var, strConcat, eq, logic, not, cond, field,
 *            object, spreadUpdate, spreadMerge, array, typeTest, assumeCast, lambda
 *
 * A libCall or extCall on an optional-chain receiver (`o?.a.f(x)`) is bound when its row or an argument is fallible and an
 * `Option` combinator otherwise (`emitOptionalChainCall`); either way it is evaluated only when the chain is present.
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
      // operands, or through the narrowing of the member (`getDM`): an optional one read at its value type, or one of type
      // `unknown` read at a kind.
      if (tupleOfType(expr.arr.type, decls) !== undefined) {
        return isMonadic(expr.arr, decls) || isMonadic(expr.index, decls) || tupleReadNarrows(expr, decls) || (readsCarrierElement(expr, decls) && unknownExtractor(expr.type) !== undefined)
      }
      // A property read of an `unknown` value is the fallible `getProp` (T-P0-45).
      if (isUnknownType(expr.arr.type)) return true
      // The read itself is pure (`getIndex` / `get`: an `Option`). It binds only through
      // its operands, or through the narrowing of the option to the element type
      // (`getDM`, which can fail) when the node's type is not itself optional. An element of `unknown` values is the
      // carrier: only its narrowing to a kind can fail (at a type that is no kind it is the carrier too, `testedCarrier`).
      if (readsCarrierElement(expr, decls)) return isMonadic(expr.arr, decls) || isMonadic(expr.index, decls) || unknownExtractor(expr.type) !== undefined
      return isMonadic(expr.arr, decls) || isMonadic(expr.index, decls) || !(isOptionType(expr.type) || isNilType(expr.type))
    case "libCall":
      return facadeMonadic(expr, declResolver(decls))
    case "rel":
      // Two strings are the pure code-unit order; any other pair goes through ToNumeric (`emitRel`).
      return isMonadic(expr.l, decls) || isMonadic(expr.r, decls) || !(isStringOperand(expr.l, decls) && isStringOperand(expr.r, decls))
    default:
      return false
  }
}

/** Does `expr` read an `unknown` value in place (an element, a tuple member, a property) at a type that is no kind of the carrier
 * (`{}`, `{} | null` or `{} | undefined`: what an earlier test of the same read leaves)? */
function readsCarrierOffKind(expr: TsirExpr, decls: TypeDecls): boolean {
  return expr.k === "index" && readsCarrierElement(expr, decls) && unknownExtractor(expr.type) === undefined
}

/** Does `const x = xs[0]` name the carrier (T-P6-198)? Its initialiser reads the carrier at a type that is no kind of it. The name
 * then holds the carrier, as one declared `unknown` does: its tests ask the carrier ({@link testedCarrier}), a read at a kind is
 * extracted from it, and a read at any other type has no emission (`narrow`). A `let` may be assigned a value of the recorded type,
 * which is no carrier: it is not one of these. */
export function namesCarrier(stmt: Extract<TsirStmt, { readonly k: "let" }>, decls: TypeDecls): boolean {
  return !stmt.mutable && stmt.init !== null && readsCarrierOffKind(stmt.init, decls)
}

/** The operand of a nil test, of a `typeof` or of `Array.isArray`, and a value that lands at an `unknown` place, when it is a read of
 * the carrier at a type that is no kind of it (T-P6-175, T-P6-198): an element, a tuple member or a property in place, or a name
 * bound to one ({@link namesCarrier}). The consumer takes any value, so the read is typed at the carrier itself, as a local and
 * a field are. Any other operand, and any other use of such a read, is as recorded. */
function testedCarrier(expr: TsirExpr, ctx: DeclarationScope): TsirExpr {
  const named = expr.k === "var" && unknownExtractor(expr.type) === undefined && holdsCarrier(String(expr.ref), ctx)
  return named || readsCarrierOffKind(expr, declsOf(ctx)) ? { ...expr, type: UNKNOWN_TYPE } : expr
}

/** Is the variable `id` declared at the carrier? */
function holdsCarrier(id: string, ctx: DeclarationScope): boolean {
  const declared = localType(id, ctx)
  return declared !== undefined && isUnknownType(declared)
}

/** Whether a `rel` operand is a string (a `string`, a string literal, a string enum, through aliases; a union of primitive
 * members has no `typeof` tag of its own): `emitRel`'s pure case. */
function isStringOperand(side: TsirExpr, decls: TypeDecls): boolean {
  const type = side.k === "lit" && typeof side.value === "string" ? ({ k: "lit", value: side.value } as const) : declResolver(decls).resolve(side.type)
  return memberTagOf(type, decls) === "string"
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
export const declsOf = (ctx: Pick<DeclarationScope, "program">): TypeDecls => ctx.program.facts.types

const pure = (doc: LeanDoc): Emission => ({ bindings: [], doc })
const render = (doc: LeanDoc): string => print(doc)
/** A term as an application argument. */
const arg = (doc: LeanDoc): string => render(paren(doc))

/** What a facade row is given for its receiver, so that the places it writes it are known (T-P6-190). No Lean text holds a
 * NUL: `print.ts` escapes it in a string literal, and no name has one. */
const ROW_RECEIVER = "\u0000receiver\u0000"

/** A record term `({ f := v, … } : T)` (or `({ base with f := v, … } : T)`), from the field assignments in order.
 * Lean reads the fields of a structure instance with `sepByIndent`: every field after the first must start at a
 * column at least the first field's. A multi-line value (a lambda's `do` block) ends on a line indented by its
 * position, so a field written after it parsed only when the literal's prefix happened to be short (T-OUT-14). When
 * a field other than the last is multi-line, the record is the constructor applied to named arguments,
 * `(.mk (f := v) … : T)`, whose arguments are not column-checked inside the parentheses; a structure update applies
 * one field per `with` layer (a field alone in its layer follows no other). Every other record keeps its text. */
function recordTerm(fields: readonly { readonly name: string; readonly value: string }[], type: string, base?: string): string {
  const layout = fields.slice(0, -1).some((f) => f.value.includes("\n"))
  if (base === undefined) {
    if (layout) return `(.mk ${fields.map((f) => `(${f.name} := ${f.value})`).join(" ")} : ${type})`
    return `(${fields.length === 0 ? "{ }" : `{ ${fields.map((f) => `${f.name} := ${f.value}`).join(", ")} }`} : ${type})`
  }
  if (layout) return fields.reduce((acc, f) => `({ ${acc} with ${f.name} := ${f.value} } : ${type})`, base)
  return `({ ${base} with ${fields.map((f) => `${f.name} := ${f.value}`).join(", ")} } : ${type})`
}

/** Indent every line of a (possibly multi-line) string block by `n` spaces. */
export function indentBlock(lines: readonly string[], n: number): readonly string[] {
  const pad = " ".repeat(n)
  return lines.flatMap((l) => l.split("\n")).map((l) => (l === "" ? l : `${pad}${l}`))
}

/** Bind `doc` to a fresh name: the binding text is `let <name> ← <doc>`.
 * `doc` may be empty, when the caller appends a multi-line right-hand side. */
function bindMonadic(base: string, doc: string, ctx: DeclarationScope): { readonly binding: string; readonly name: string } {
  const name = ctx.names.fresh(base)
  return { binding: `let ${name} ← ${doc}`, name }
}

/** The value of an operand that is only read: tested, compared, measured, or taken apart (a tuple). No place gives it a type,
 * so one whose functions leave theirs open carries it (T-P6-190, {@link typedFunctions}); any other is as emitted. */
const emitOperand = (expr: TsirExpr, ctx: DeclarationScope, override: ConversionOverride = {}): Emission => emitExpr(expr, ctx, { ...override, read: true })

/** The value `e` of `expr`, before any conversion of it, at its own type when that leaves the error type of its functions
 * open. A value with bindings is held by a name of that type: a reader that is decided statically drops the value and keeps
 * the bindings. */
function typedFunctions(expr: TsirExpr, e: Emission, ctx: DeclarationScope): Emission {
  if (!holdsFunction(expr.type, ctx) || !opensErrorType(expr, ctx)) return e
  if (e.bindings.length === 0) return ascribed(e, expr.type, ctx)
  const held = ctx.names.fresh("held")
  return { bindings: [...e.bindings, `let ${held} : ${tyOf(expr.type, ctx)} := ${render(e.doc)}`], doc: ident(held) }
}

/** The left operand of a `&&`, a `||` or a `??`. It lands at its flow site. One of a `&&` that has none (`logicLeftFlows`) lands nowhere
 * as a whole: it is tested as it is held, and only what is falsy of it is yielded, at the type of the result ({@link falsyLogic}).
 * Lean reads the one of a `??` before the right one: where only the right one's functions have their type, a use of the value could
 * give the left one's another first (T-P6-190). */
function emitLeft(expr: Extract<TsirExpr, { readonly k: "logic" }>, ctx: DeclarationScope, override: ConversionOverride = {}): Emission {
  return (expr.op === "nullish" && !opensErrorType(expr.r, ctx) ? emitOperand : emitExpr)(expr.l, ctx, { ...override, lands: false })
}

/** The function type `type` with the result of the function type `to`. */
function resultOf(type: TsirType, to: TsirType, ctx: DeclarationScope): TsirType {
  const [own, at] = [unaliased(type, declsOf(ctx)), unaliased(to, declsOf(ctx))]
  return own.k === "fn" && at.k === "fn" ? { ...own, result: at.result } : type
}

/** `e` at the Lean type of `type`. */
const ascribed = (e: Emission, type: TsirType, ctx: DeclarationScope): Emission => ({ bindings: e.bindings, doc: raw(`(${render(e.doc)} : ${tyOf(type, ctx)})`) })

/** The application of `expr`, a call that can fail. In a block of a carrying `try`, whose steps run at the error type
 * `ε × σ`, one that takes a function or gives one back runs at `ε`, the error type every function has, and the block lifts
 * it like any other step (T-P6-190): Lean would otherwise ask for the function at the block's own. An external call has no
 * place in a `try` (TSL-E239). */
function atDeclaredError(expr: Extract<TsirExpr, { readonly k: "call" | "libCall" }>, applied: string, ctx: DeclarationScope): string {
  return ctx.carrying && handsFunctionOn(expr, ctx) ? `(${applied} : TsLean.JsResult ${ctx.errName} _)` : applied
}

/** A numeric literal as a `JsNum` term (lean/TsLean/Num.lean): an integral
 * value is `JsNum.int n` (decimal digits, so `1e21` is not printed as
 * `1e+21`); `NaN` / `±Infinity` are the constants `nan` / `posInf` / `negInf`;
 * any other (finite, non-integral) value is `JsNum.frac`, the model's
 * deliberately value-erased finite non-integer (operations that would need its
 * digits fail `nonIntegral` instead of computing a wrong number). `frac` is a
 * nullary constructor, so it is a complete term; it is parenthesised like the
 * other constructors so it is a valid application argument. */
const numLit = (value: number): LeanDoc => raw(leanNumLiteral(value))

/** A read of the host clock (T-P6-60, H-18), `read` being the row's `clockRead`: the value at the read's own site of the
 * function's clock. */
function emitClockRead(form: FormId, read: string, ctx: DeclarationScope): Emission {
  if (ctx.clock === null) throw new Error(`ts-lean internal error: a clock read (${form}) in a declaration with no clock`)
  return pure(app(ident(read), ident(ctx.clock.name), raw(String(ctx.clock.site()))))
}

/** The clock argument of a call: the reads below the call's own site for a callee that reads the clock (its first
 * parameter), nothing for any other. Taken after the arguments are emitted: they are evaluated first. */
function clockArgument(callee: string, ctx: DeclarationScope): readonly string[] {
  if (!ctx.program.clockReaders.has(callee)) return []
  if (ctx.clock === null) throw new Error(`ts-lean internal error: a call of \`${callee}\`, which reads the clock, in a declaration with no clock`)
  return [`(TsLean.JsDate.Clock.sub ${ctx.clock.name} ${ctx.clock.site()})`]
}

/** The value of `undefined` at a type position. */
function undefinedDoc(type: TsirType): LeanDoc {
  return isOptionType(type) ? ident("none") : raw("()")
}

/** The literal `undefined` / `null` cast to an option type (`undefined as {n: number} | undefined`): the bare `none`
 * names no payload type, so where it is a receiver (`(undefined as R | undefined)?.n` maps a projection over it, and a
 * `const` bound to it is read the same way) Lean cannot elaborate the field or the implicit argument (C03.43). It is
 * ascribed with the CAST's type, the receiver's own (never the chain's result type). Any other value, an `opaque` payload
 * and every typed receiver (a parameter, a call result) are unchanged (T-BLT-34). */
function typedNone(doc: LeanDoc, type: TsirType, ctx: DeclarationScope): LeanDoc {
  if (render(doc) !== "none") return doc
  const resolved = declResolver(declsOf(ctx)).resolve(type)
  if (resolved.k !== "option") return doc
  const payload = declResolver(declsOf(ctx)).resolve(resolved.some)
  // TSIR has no `unknown` / `never` type: a payload the front could not type is `opaque`, and stays unascribed
  if (payload.k === "opaque") return doc
  return raw(`(none : ${tyOf(resolved, ctx)})`)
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

/** The Lean reference to `id` where its `Option` is tested or unwrapped. A module constant whose type holds a function
 * type is emitted `def C : … JsResult ε … := …` with `ε` an auto-bound implicit, which `Option.isNone C` and
 * `C.getDM …` cannot infer on their own (`don't know how to synthesize implicit argument`): the reference carries its
 * declared type under the enclosing function's error type (T-FLOW-17), or under its own where that is fixed: a function that
 * writes its parameter back, and an Effect computation, run at another (T-P6-259). Anything else is the plain reference. */
function optionRef(id: string, ctx: DeclarationScope): string {
  const declared = id.startsWith("v:") ? ctx.program.facts.constants.get(id) : undefined
  if (declared === undefined || !holdsFunction(declared, ctx)) return ctx.lean.ref(id)
  return `(${ctx.lean.ref(id)} : ${tyOf(declared, ctx.program.fixedError(id) ? { ...ctx, errName: "TsLean.TslValue" } : ctx)})`
}

/** Does a call of `id` apply a value of an `Option` type (aliases followed)? Keyed by the DECLARED type of the callee,
 * never by how it was initialised (T-FLOW-17): the type is what Lean elaborates. */
function optionCallee(id: string, ctx: DeclarationScope): boolean {
  const declared = localType(id, ctx)
  return declared !== undefined && declResolver(declsOf(ctx)).resolve(declared).k === "option"
}

/** The invariant of the class (T-FLOW-17): no emitted application has an `Option` head. The head is the callee's
 * declared type, unwrapped one layer when {@link optionCallee} bound the payload; whatever is still an option here
 * (the unwrap was not applied, or the callee is an option of an option) would be `Function expected` in Lean, accepted
 * at translate time and rejected only by `lake env lean`. */
function assertCalleeApplicable(id: string, unwrapped: boolean, ctx: DeclarationScope): void {
  const declared = localType(id, ctx)
  if (declared === undefined) return
  const types = declResolver(declsOf(ctx))
  const resolved = types.resolve(declared)
  const head = unwrapped && resolved.k === "option" ? types.resolve(resolved.some) : resolved
  if (head.k === "option") {
    throw new Error(`ts-lean internal error: the call of ${id} applies a value of an Option type${unwrapped ? " (an option of an option)" : " without unwrapping it"}`)
  }
}

/** Local variables narrowed from an option: `x : Option T` used at `T`. */
function narrow(id: string, useType: TsirType, ctx: DeclarationScope): Emission | null {
  const declared = localType(id, ctx)
  const name = ctx.lean.local(id)
  // A union local read at one of its variants (`p` inside `if (p._tag ===
  // "Rules")`): the checker proved the narrowing, Lean's inductive does not
  // know it, so the variant record is extracted like a narrowed option — a
  // wrong narrowing is a model failure, never a wrong value.
  // The variant may be one of ANOTHER union's records (a member shared by declaration, T-P6-41): the value is still the
  // declared union's, narrowed through its own variant of that tag (`variantNarrowing`).
  // An `unknown` local read where the checker narrowed it (`x` inside `if (typeof x === "string")`, T-P0-45): the
  // carrier's constructor of that kind is extracted (`TsLean.Unknown.asStr` & co.), a wrong narrowing a model failure;
  // inside the arm of a match the guard was emitted as (T-P0-76), it is the arm's payload. A read at the carrier itself
  // (an object narrowing) is the carrier.
  if (declared !== undefined && isUnknownType(declared) && !isUnknownType(useType)) {
    const extractor = unknownExtractor(useType)
    if (extractor === undefined) throw new TranslatorRefusal("TSL-E500", `an \`unknown\` value read at \`${useType.k}\` has no narrowing of the carrier`)
    // Inside the arm of a match on the carrier's constructor (T-P0-76, `unknown-match.ts`): the arm's payload.
    const matched = matchedRead(id, extractor, ctx)
    if (matched !== undefined) return pure(raw(matched))
    const bound = bindMonadic(`${name}_kind`, `(${extractor} ${ctx.lean.ref(id)}).getDM (${NARROW_FAIL})`, ctx)
    return { bindings: [bound.binding], doc: ident(bound.name) }
  }
  const declaredUnion = declared === undefined ? undefined : unionOf(declared, declsOf(ctx))
  const variant = declaredUnion === undefined ? undefined : variantNarrowing(declaredUnion, useType, ctx)
  if (variant !== undefined) return narrowedVariant(name, ctx.lean.ref(id), variant, [], ctx)
  // Narrowed by a type predicate to an intersection with a record the union does not hold, read whole (T-P6-42; a field
  // read of it is `memberFieldReceiver`'s).
  const intersection = declaredUnion === undefined ? undefined : memberNarrowing(declaredUnion, useType, ctx)
  if (intersection !== undefined) refuseMemberWhole(intersection)
  // Read at the union of some of its variants (`u` after `u.k !== "b"`, T-P6-164).
  const some = declared === undefined ? undefined : someVariants(declared, useType, `${name}_some`, ctx)
  if (some !== undefined) return some(ctx.lean.ref(id))
  // A union of primitive members read at one of its kinds (`x` inside `if (typeof x === "string")`, T-P6-08): the member
  // is extracted like a variant, a wrong narrowing a model failure.
  const member = declared === undefined ? undefined : typeofNarrowing(declared, useType, declsOf(ctx), ctx.lean)
  if (member !== undefined) {
    const bound = bindMonadic(`${name}_kind`, `(${member} ${ctx.lean.ref(id)}).getDM (${NARROW_FAIL})`, ctx)
    return { bindings: [bound.binding], doc: ident(bound.name) }
  }
  if (declared === undefined || !isOptionType(declared)) return null
  // A `T | null | undefined` local (the carrier `TsLean.Nilable`, T-P6-56) read where the checker narrowed away one nil
  // (`x !== undefined`: `T | null`; `x !== null`: `T | undefined`): the option of the other nil, a narrowing failure (a
  // model failure, never a value) if the checker were wrong. Narrowed away both, the payload (`val?`) below.
  const both = declared.k === "option" && declared.none === "both"
  if (both && useType.k === "option" && useType.none !== "both") {
    const narrowing = useType.none === "null" ? "notUndef?" : "notNull?"
    const bound = bindMonadic(`${name}_some`, `(TsLean.Nilable.${narrowing} ${optionRef(id, ctx)}).getDM (${NARROW_FAIL})`, ctx)
    return { bindings: [bound.binding], doc: ident(bound.name) }
  }
  if (isOptionType(useType) || isNilType(useType)) return null
  // The payload of the local's option: `Option U` itself, a `TsLean.Nilable U` through `val?` (either nil is none).
  const someOf = both ? `(TsLean.Nilable.val? ${optionRef(id, ctx)})` : optionRef(id, ctx)
  // `Option U` read at a kind of the union of primitive members `U`: unwrapped, then narrowed to the member.
  const optionMember = declared.k === "option" ? typeofNarrowing(declared.some, useType, declsOf(ctx), ctx.lean) : undefined
  if (optionMember !== undefined) {
    const unwrapped = bindMonadic(`${name}_some`, `${someOf}.getDM (${NARROW_FAIL})`, ctx)
    const bound = bindMonadic(`${name}_kind`, `(${optionMember} ${unwrapped.name}).getDM (${NARROW_FAIL})`, ctx)
    return { bindings: [unwrapped.binding, bound.binding], doc: ident(bound.name) }
  }
  // `Option U` read at a variant of `U` (`const s: Shape | undefined = c; … s.kind === "c" ? s.r`): the option is
  // unwrapped, then the union narrowed to the variant, both failing as model failures if the checker's narrowing
  // were wrong. The local holds the union (its `let` was converted to the declared type, T-FLOW-05).
  const optionUnion = declared.k === "option" ? unionOf(declared.some, declsOf(ctx)) : undefined
  const optionVariant = optionUnion === undefined ? undefined : variantNarrowing(optionUnion, useType, ctx)
  if (optionVariant !== undefined) {
    const unwrapped = bindMonadic(`${name}_some`, `${someOf}.getDM (${NARROW_FAIL})`, ctx)
    return narrowedVariant(name, unwrapped.name, optionVariant, [unwrapped.binding], ctx)
  }
  // `Option U` narrowed by a type predicate to an intersection with a record `U` does not hold (T-P6-42): refused.
  const optionIntersection = optionUnion === undefined ? undefined : memberNarrowing(optionUnion, useType, ctx)
  if (optionIntersection !== undefined) refuseMemberWhole(optionIntersection)
  const bound = bindMonadic(`${name}_some`, `${someOf}.getDM (${NARROW_FAIL})`, ctx)
  // `Option U` read at the union of some variants of `U` (T-P6-164): unwrapped, then narrowed to them.
  const optionSome = declared.k === "option" ? someVariants(declared.some, useType, `${name}_some`, ctx)?.(bound.name) : undefined
  return { bindings: [bound.binding, ...(optionSome?.bindings ?? [])], doc: optionSome?.doc ?? ident(bound.name) }
}

type UnionDecl = Extract<TsirTypeDecl, { readonly k: "union" }>

/** The variant of the union `declared` that a value of it narrowed to `useType` (the variant record the checker narrowed
 * it to) is, with the union's `tsAs_<tag>`; `undefined` when `useType` is no variant record of a tag `declared` has.
 *
 * `useType` may be a variant record of ANOTHER union (T-P6-41): a member type literal shared by declaration by two unions
 * (`type M = { _tag: "A"; … }; type S = M | …; type N = M | …`) is mapped to the variant record of one of them (the
 * first claimant, front `variantRecordOf`), so a value declared at `N` and narrowed to `M` arrives typed at `S`'s record.
 * The value is still an `N`, and Lean's `N` has no field of the variant: it is narrowed through `N`'s own variant of the
 * tag the checker proved (the other union's tag when both are discriminated by the same field, else the literal the
 * record holds in `N`'s tag field). That variant's record must be the same Lean type as `useType` (the same record, or
 * the same canonical shape): a narrowing converts nothing (the one conversion point is `emitExpr`, D-02), so a variant
 * record of another Lean type (a member discriminated by `_tag` in one union and by `kind` in the other: each record
 * keeps the other's discriminant) is refused (TSL-E500), never emitted as a projection Lean rejects. */
function variantNarrowing(declared: UnionDecl, useType: TsirType, ctx: DeclarationScope): VariantNarrowing | undefined {
  const decls = declsOf(ctx)
  const own = variantOf(useType, decls)
  if (own === undefined) return classNarrowing(declared, useType, ctx)
  const tag = own.union.tagField === declared.tagField ? own.tag : heldTag(useType, declared.tagField, decls)
  const variant = tag === undefined ? undefined : declared.variants.find((v) => v.tag === tag)
  if (variant === undefined) return undefined
  const narrowed = useType.k === "ref" ? useType.decl : undefined
  if (variant.record !== narrowed && !sameShape(variant.record, narrowed, ctx)) {
    refuse("TSL-E500", `a value of the union \`${declared.name}\` narrowed to its \`${String(variant.tag)}\` member has no emission: the member is typed at a variant record of the union \`${own.union.name}\` (a member shared by both unions), which is not the same Lean type as \`${declared.name}\`'s own variant record`)
  }
  return { tag: variant.tag, asFn: asFnName(ctx.lean, declared, variant.tag) }
}

/** How a union value narrowed to one variant is read: through the union's `tsAs_<tag>`, then, when the checker typed the
 * narrowed value at a record that is not the variant record (`asRecord`, `classNarrowing`), rebuilt as that record. */
interface VariantNarrowing {
  readonly tag: TsirTag
  readonly asFn: string
  readonly asRecord?: { readonly decl: Extract<TsirTypeDecl, { readonly k: "record" }>; readonly tagField: string }
}

/** T-P2-54: a union of Effect data classes (`type Booms = Plain | Other`, `Plain extends Data.TaggedError("Boom")<{ n }>`)
 * narrowed by its tag (`switch (e._tag) { case "Boom": … }`, `e._tag === "Boom" ? … : …`) is typed by the checker at the
 * CLASS record (`Plain`: the tag field `_tag: "Boom"` and the data fields), not at the union's variant record
 * (`BoomsBoom`: the data fields; the constructor carries the tag). The value is still the union's: it is narrowed through
 * the variant of the tag the record holds, and rebuilt as the record the checker typed it at, so a field read, the tag
 * read, a call that takes the class and a conversion back to the union all see the record they expect (a projection on
 * the union, `e.n` on `Union_Booms`, did not elaborate). Only a record that holds `declared`'s tag field as one of its
 * tags and otherwise has exactly that variant's fields (names, optionality and Lean types) is rebuilt: it is the same
 * value with its tag spelled out; anything else is no narrowing of `declared` (`undefined`). */
function classNarrowing(declared: UnionDecl, useType: TsirType, ctx: DeclarationScope): VariantNarrowing | undefined {
  const decls = declsOf(ctx)
  // The tag `useType` holds (none unless it is a record) and the variant of that tag.
  const tag = heldTag(useType, declared.tagField, decls)
  const variant = declared.variants.find((v) => v.tag === tag)
  if (variant === undefined) return undefined
  // Both are records here (`heldTag` reads only a record; a union's variant is one): the test narrows their types.
  const record = useType.k === "ref" ? decls.get(useType.decl) : undefined
  const variantRecord = decls.get(variant.record)
  if (record?.k !== "record" || variantRecord?.k !== "record") return undefined
  const data = record.fields.filter((f) => f.name !== declared.tagField)
  const same = (a: (typeof data)[number], b: (typeof data)[number]): boolean => a.optional === b.optional && sameTypeText(a.type, b.type, ctx)
  if (data.length !== variantRecord.fields.length) return undefined
  if (!data.every((f) => variantRecord.fields.some((g) => g.name === f.name && same(f, g)))) return undefined
  return { tag: variant.tag, asFn: asFnName(ctx.lean, declared, variant.tag), asRecord: { decl: record, tagField: declared.tagField } }
}

/** T-P6-42: a value of the union `declared` narrowed by a user type predicate to an intersection of one of its members
 * with a record the union does not hold (`u is Extract<U, { _tag: "Ok" }> & Extra`). The checker types it at a merged
 * record (front `Merged_*`: the member's fields and the extra ones) that holds one of `declared`'s tags in its tag field
 * and is no variant record and no class narrowing (`variantNarrowing` is `undefined`). The Lean value is still the
 * union's, which holds only that member's fields: the predicate is a claim the checker trusts, so at run time the value
 * may lack every extra field, and the Lean union value has none of them. A read of a field of the member itself is the
 * read on the union's own variant (`tsAs_<tag>`, a wrong predicate a model failure, as for every narrowing; a narrowing
 * converts nothing, D-02); a read of any other field, or of the value whole (the merged record has no Lean value to
 * build), is refused. `undefined` when `useType` is no such record. */
interface MemberNarrowing {
  readonly union: UnionDecl
  readonly narrowing: VariantNarrowing
  readonly record: Extract<TsirTypeDecl, { readonly k: "record" }>
  readonly variantRecord: Extract<TsirTypeDecl, { readonly k: "record" }>
}

function memberNarrowing(declared: UnionDecl, useType: TsirType, ctx: DeclarationScope): MemberNarrowing | undefined {
  const decls = declsOf(ctx)
  // A variant record (of `declared` or of another union) is `variantNarrowing`'s: defined, refused, or no tag of `declared`.
  if (variantNarrowing(declared, useType, ctx) !== undefined) return undefined
  const tag = heldTag(useType, declared.tagField, decls)
  const variant = declared.variants.find((v) => v.tag === tag)
  if (variant === undefined) return undefined
  const record = useType.k === "ref" ? decls.get(useType.decl) : undefined
  const variantRecord = decls.get(variant.record)
  if (record?.k !== "record" || variantRecord?.k !== "record") return undefined
  return { union: declared, narrowing: { tag: variant.tag, asFn: asFnName(ctx.lean, declared, variant.tag) }, record, variantRecord }
}

/** What the refusals of a {@link MemberNarrowing} say the narrowed value is (after "a value of" / "of a value of"). */
function memberNarrowed(m: MemberNarrowing): string {
  const tag = String(m.narrowing.tag)
  return `the union \`${m.union.name}\` narrowed to \`${m.record.name}\` (an intersection of its \`${tag}\` member with a record the union does not hold, as a type predicate narrows it)`
}

/** The read of the narrowed value whole: refused (the merged record has no Lean value to build from the union's). */
function refuseMemberWhole(m: MemberNarrowing): never {
  return refuse("TSL-E500", `a value of ${memberNarrowed(m)} has no emission as a value: only the \`${String(m.narrowing.tag)}\` member's own fields are read from it`)
}

/** The receiver of the field read `expr` when it is a {@link MemberNarrowing}: a local declared at the union, a field
 * stored at the union (`h.inner`), or an array element or tuple member of it (`t[1]`, T-P6-113), typed at the merged record (a field receiver is no flow site: it is read where it
 * is, so emitting it here skips no conversion of `emitExpr`'s). A read of a field the
 * member holds (same optionality, same Lean type) is emitted on the union's own variant (its bindings first); any other
 * field is refused, and the tag is read by {@link storedUnionTag}. `undefined` when the receiver is no such value. */
function memberFieldReceiver(expr: Extract<TsirExpr, { readonly k: "field" }>, ctx: DeclarationScope): Emission | undefined {
  const obj = expr.obj
  if (expr.optionalChain) return undefined
  const declared = obj.k === "var" ? localType(String(obj.ref), ctx) : obj.k === "field" ? fieldTypeOf(storedReceiver(obj, ctx).obj.type, obj.name, ctx) : obj.k === "index" ? presentStored(obj, ctx) : undefined
  const union = declared === undefined ? undefined : unionOf(declared, declsOf(ctx))
  const m = union === undefined ? undefined : memberNarrowing(union, obj.type, ctx)
  if (m === undefined) return undefined
  const own = m.variantRecord.fields.find((f) => f.name === expr.name)
  const typed = m.record.fields.find((f) => f.name === expr.name)
  if (own === undefined || typed === undefined || own.optional !== typed.optional || !sameTypeText(own.type, typed.type, ctx)) {
    return refuse("TSL-E500", `\`.${expr.name}\` of a value of ${memberNarrowed(m)} has no emission: the Lean value is the union's, which holds only the \`${String(m.narrowing.tag)}\` member's fields, and the member holds no field \`${expr.name}\` of the narrowed record's optionality and type`)
  }
  if (obj.k === "var") return narrowedVariant(ctx.lean.local(String(obj.ref)), ctx.lean.ref(String(obj.ref)), m.narrowing, [], ctx)
  // The element, or the member, read at the union's own variant.
  if (obj.k === "index") return emitIndex({ ...obj, type: { k: "ref", decl: m.variantRecord.id } }, ctx, true)
  // A field path (`declared` is defined only for a local, an index or a field receiver).
  if (obj.k !== "field") return undefined
  const holder = emitExpr(storedReceiver(obj, ctx).obj, ctx)
  return narrowedVariant(obj.name, arg(proj(holder.doc, obj.name)), m.narrowing, holder.bindings, ctx)
}

/** The tag read `obj.<name>` (`s._tag`, or the one a test `s._tag === "A"` compares) of a value the checker narrowed from a place stored at a tagged union (a local, a
 * field, a tuple member, an array element; {@link presentStored}): the tag of the stored value itself (`Union_X.tsTag`),
 * an absent value a model failure. A user type predicate may narrow it to a variant it is not (T-P6-145), and nothing
 * in the narrowed type tells that from a checked narrowing: the claimed variant's literal would be a wrong value where
 * Node reads the real tag. `undefined` for any other read. */
function storedUnionTag(obj: TsirExpr, name: string, ctx: DeclarationScope): Emission | undefined {
  const stored = presentStored(obj, ctx)
  const union = stored === undefined ? undefined : unionOf(stored, declsOf(ctx))
  if (stored === undefined || union === undefined || name !== union.tagField) return undefined
  const value = emitExpr({ ...obj, type: stored }, ctx)
  return { bindings: value.bindings, doc: raw(`(${tagFnName(ctx.lean, union)} ${arg(value.doc)})`) }
}

/** The tag literal (string or boolean) the record type `type` holds in its required field `tagField`, if any. */
function heldTag(type: TsirType, tagField: string, decls: TypeDecls): TsirTag | undefined {
  const record = type.k === "ref" ? decls.get(type.decl) : undefined
  const held = record?.k === "record" ? record.fields.find((f) => f.name === tagField && !f.optional)?.type : undefined
  return held?.k === "lit" && (typeof held.value === "string" || typeof held.value === "boolean") ? held.value : undefined
}

/** Whether two record declarations are one Lean type: both have a canonical shape, the same one. */
function sameShape(a: string, b: string | undefined, ctx: DeclarationScope): boolean {
  const decls = declsOf(ctx)
  const shape = (id: string | undefined): string | undefined => {
    const decl = id === undefined ? undefined : decls.get(id)
    return decl?.k === "record" ? shapeOfRecord(decl, decls, ctx.lean)?.qualified : undefined
  }
  const left = shape(a)
  const [x, y] = [{ k: "ref", decl: a as TypeId }, { k: "ref", decl: b as TypeId }] as const
  return left !== undefined && left === shape(b) && sameCalls(x, y, ctx) && !claimsTag(x, y, ctx)
}

/** `read` (a value of a union) narrowed to the variant `narrowing` names, after `before`: bound through the union's
 * `tsAs_<tag>`, a wrong narrowing a model failure, never a wrong value. */
function narrowedVariant(name: string, read: string, narrowing: VariantNarrowing, before: readonly string[], ctx: DeclarationScope): Emission {
  const bound = bindMonadic(`${name}_${variantName(narrowing.tag)}`, `(${narrowing.asFn} ${read}).getDM (${NARROW_FAIL})`, ctx)
  const as = narrowing.asRecord
  if (as === undefined) return { bindings: [...before, bound.binding], doc: ident(bound.name) }
  // The record the checker typed the narrowed value at (`classNarrowing`): the variant's fields, and the tag it holds.
  const fields = as.decl.fields.map((f) => ({
    name: projName(f.name),
    value: f.name === as.tagField ? tagTerm(narrowing.tag) : `${bound.name}.${projName(f.name)}`,
  }))
  return { bindings: [...before, bound.binding], doc: raw(recordTerm(fields, tyOf({ k: "ref", decl: as.decl.id }, ctx))) }
}

/** `test ? a : b` where `test` is the constructor test `guard` of an `unknown` local (T-P0-76): a match on the carrier,
 * `a` in the arm of the constructor (where a read of the local at its kind is the payload), `b` in the wildcard arm. With
 * no bindings in either arm it is the term `(match v with | .str s => a | _ => b)`; otherwise a monadic match bound like
 * {@link conditionalBinding}'s `if`. */
function matchedConditional(expr: Extract<TsirExpr, { readonly k: "cond" }>, guard: CarrierGuard, ctx: DeclarationScope): Emission {
  const { pattern, value: a } = withMatched(guard, ctx, () => emitExpr(expr.then, ctx))
  const b = emitExpr(expr.else, ctx)
  const subject = ctx.lean.ref(guard.id)
  if (a.bindings.length === 0 && b.bindings.length === 0) {
    return pure(raw(`(match ${subject} with | ${pattern} => ${arg(a.doc)} | _ => ${arg(b.doc)})`))
  }
  const bound = bindMonadic("cond", "", ctx)
  const branch = (e: Emission): string[] => [...e.bindings, `pure ${arg(e.doc)}`]
  return {
    bindings: [`${bound.binding}match ${subject} with`, `  | ${pattern} => do`, ...indentBlock(branch(a), 4), "  | _ => do", ...indentBlock(branch(b), 4)],
    doc: ident(bound.name),
  }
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
  /** The operand of an `assumeCast` (the assumption id `a:nonNull.N` of `x!`, `a:cast.N` of `x as T`): the one site where
   * `Option T` becomes `T`. */
  readonly assumed?: string
  /** Whether the target is the Lean type of the place the value lands in (a function value is then adapted to the
   * target's arity). Default: true. A library callee's argument is `false` (see {@link emitArgs}). */
  readonly calling?: boolean
  /** The consumer reads the operand where it is held (its truthiness, its nils, its `typeof` tag): an option of a union
   * the checker narrowed stays the option of the declared union, at {@link heldType} (T-P6-97). A read narrowed to a nil is
   * still checked ({@link narrowedPayload}): the consumer answers for the nil from the type (T-P6-191). */
  readonly held?: boolean
  /** The operand is the spread item of an array literal: a set lands as the array of its values in insertion order, and
   * those are converted to the elements of the literal (`[...s, null]` holds options, T-P6-153). */
  readonly listed?: boolean
  /** `false`: the value lands nowhere, and its consumer answers for what it takes of it. It reads one field, or the fields a spread
   * needs, from the record the value is stored as, and checks each itself ({@link storedReceiver}, {@link checkedTags}); or it is a `&&`,
   * which yields only what is falsy of its left operand, and no record is ({@link falsyLogic}); or it is a statement that drops
   * the value. Each asks itself that the branches of the value are one record, where it is one Lean value ({@link heldRecord}). Any
   * other value lands somewhere, at its own type when no place gives one, so a caller of {@link emitExpr} that says nothing gets the
   * check. */
  readonly lands?: false
  /** The consumer gives the operand no type ({@link emitOperand}). */
  readonly read?: boolean
  /** The value is given a name, which holds what the value is, at the type {@link namedType} says. */
  readonly named?: boolean
  /** The local the value is assigned to: it lands at the type the local holds ({@link assignedType}). */
  readonly local?: string
}

/** The value of `expr` at the type of the flow site it lands in (`convert.ts`: the one place a conversion is
 * emitted). A value at no site lands at its own type: it has no conversion, and what a type predicate or a cast claims of it is checked
 * as at any site ({@link checkHeldRecord}), unless the caller says that it lands nowhere ({@link ConversionOverride.lands}). An
 * opaque thrown value (encoded by `thrownValue`) is not converted either. */
export function emitExpr(recorded: TsirExpr, ctx: DeclarationScope, override: ConversionOverride = {}): Emission {
  // A taken element (`const x: T | null | undefined = xs.pop()`, T-P6-138) is converted where it is read; the update of the
  // builder, emitted from the call itself, is the builder's value and lands nowhere else.
  const site = ctx.rebindings.has(recorded) ? undefined : siteOf(ctx.flows, takenReadOf(recorded)?.call ?? recorded)
  // At an `unknown` place the read of an `unknown` value is the carrier, whatever an earlier test left of its type (T-P6-198). A
  // consumer that takes the operand at a type of its own (`a ?? b`) unwraps the recorded one.
  const expr = override.to === undefined && site !== undefined && isUnknownType(site.to) ? testedCarrier(recorded, ctx) : recorded
  // The class guard (T-BLT-15): no expression has the Lean type `Option (Option _)`.
  // (A node the translator synthesises, such as a `switch` arm's `eq`, carries no recorded type.)
  if ((expr as { readonly type?: TsirType }).type !== undefined) assertNoNestedOption(expr.type, declResolver(declsOf(ctx)), `the \`${expr.k}\` expression`)
  // The parameter of a callback is a place too: what a library hands it lands there, and a library reads the elements it is given (T-P6-225).
  const handed = lackedByCall(expr)
  if (handed !== undefined) refuseField(handed.name, handed.record, ctx)
  // A record claimed of a place that holds a union of kinds is read out of the union first (T-P6-223).
  const place = ofHeldKind(expr, ctx)
  const read = emitExprInner(place, ctx)
  const { claim, asStored, landing, own, converts, asserted } = landingClaims(expr, site, override, ctx)
  if (asStored) return read
  const held = claim === undefined ? narrowedPayload(place, read, override.held === true, ctx) : claim.narrow(read)
  const value = own.rebuild !== undefined ? own.rebuild(held) : asserted === undefined ? held : claimedRead({ ...expr, type: asserted }, held, presentType(own.type, ctx), ctx)
  const elem = override.listed === true && expr.type.k === "set" ? expr.type.elem : undefined
  const from: TsirType = elem === undefined ? (asserted ?? own.type) : { k: "array", elem, readonly: true }
  const emitted = elem === undefined ? value : { bindings: value.bindings, doc: raw(setValues(arg(value.doc), elem)) }
  const typed = override.read === true ? typedFunctions(expr, emitted, ctx) : emitted
  if (site === undefined || converts === undefined || (site.rule === "thrown" && thrownErrName(ctx) === "TsLean.TslValue")) return typed
  const to = landing ?? site.to
  if (heldNilLands(expr, to, ctx)) return read
  const converted = converts(from)
  if (converted instanceof TranslatorRefusal) throw converted
  const landed = applyConversion(typed, converted, ctx)
  // A callback of a library call that only throws names no result type, and the row's result has it: it is written at its own
  // parameters and the result it lands at (T-P6-190).
  if (override.calling === false && onlyThrows(expr, ctx)) return ascribed(landed, resultOf(expr.type, to, ctx), ctx)
  // The adapter of a function (to the arity of its place) names no type of the place either.
  return typed === emitted || converted.k === "identity" ? landed : ascribed(landed, to, ctx)
}

/** How the value `expr` lands at its flow site `site`, and what it is claimed to be there that its Lean value does not say: the one
 * place that is decided. {@link emitExpr} emits the checks, and the reference run of a constant judges the value by the same answer
 * ({@link checkedClaims}). */
interface LandingClaims {
  /** The container a type predicate narrowed inside (T-P6-197). */
  readonly claim: ReturnType<typeof claimedContainer>
  /** The container is passed as it is: it lands at the type its place holds. */
  readonly asStored: boolean
  readonly landing: TsirType | undefined
  readonly own: ReturnType<typeof checkHeldRecord>
  /** The conversion of a value of a type to {@link landing}, at a site. */
  readonly converts: ((type: TsirType) => ReturnType<typeof conversion>) | undefined
  /** The type the value is taken to where only the place says a tag of it. */
  readonly asserted: TsirType | undefined
}

function landingClaims(expr: TsirExpr, site: ReturnType<typeof siteOf>, override: ConversionOverride, ctx: DeclarationScope): LandingClaims {
  const claim = override.held === true ? undefined : claimedContainer(expr, ctx)
  // At no flow site (an argument of a row of the Effect adapter, or of a call the catalogue does not type): its own type.
  const landing = override.to ?? (override.local === undefined ? undefined : assignedType(override.local, site?.to, ctx)) ?? site?.to ?? (override.lands === false ? undefined : expr.type)
  const own = checkHeldRecord(expr, landing, override.named === true || override.held === true ? "named" : site?.rule === "self" ? "operand" : undefined, ctx)
  // A value that is only tested or compared is still one Lean value: its branches are one record.
  if (override.held === true && valueBranches(expr) !== undefined) heldRecord(expr, ctx)
  const asStored = claim !== undefined && landing !== undefined && override.listed !== true && sameTypeText(claim.held, landing, ctx)
  const converts = site === undefined ? undefined : (type: TsirType): ReturnType<typeof conversion> => {
    // `calling`: the target is the Lean type of the place the value lands in, so a function value is adapted to its arity.
    // A library callee's argument is the exception ({@link emitArgs}).
    const at: ConversionSite = { rule: site.rule, path: site.path, calling: override.calling ?? true, ...(override.assumed === undefined ? {} : { assumed: override.assumed }) }
    return conversion(type, landing ?? site.to, at, ctx)
  }
  // A tag that only the place says: a cast asserts it, or the parameter of a function a type predicate or a cast claims takes less.
  // It is checked as one a type predicate claims, where the value has a conversion, which drops the tag.
  const drops = converts !== undefined && landing !== undefined && claimsTag(own.type, landing, ctx) && !(converts(own.type) instanceof TranslatorRefusal)
  return { claim, asStored, landing, own, converts, asserted: drops ? assertedType(own.type, landing, ctx) : undefined }
}

/** Does the conditional `expr` land at its flow site as it is, neither checked nor converted? It reads no place, so nothing is claimed
 * of one ({@link LandingClaims.claim}). */
function landsUnchanged(expr: Conditional, ctx: DeclarationScope): boolean {
  const { own, converts, asserted } = landingClaims(expr, siteOf(ctx.flows, expr), {}, ctx)
  const converted = converts?.(own.type)
  return own.rebuild === undefined && asserted === undefined && (converted === undefined || (!(converted instanceof TranslatorRefusal) && converted.k === "identity"))
}

/** The types the emission checks the value of `expr` to be where it lands ({@link landingClaims}): what a type predicate claims of the
 * place it reads, and what the place it lands at says, a cast's type included. A value that is not of each of them is a model failure.
 * The reference run of a constant (`model-run.ts`) judges the value by this answer (T-P6-232). */
export function checkedClaims(expr: TsirExpr, override: ConversionOverride, ctx: DeclarationScope): readonly TsirType[] {
  const { claim, asStored, own, asserted } = landingClaims(expr, siteOf(ctx.flows, expr), override, ctx)
  if (asStored) return []
  return [...(claim === undefined && own.rebuild === undefined ? [] : [expr.type]), ...(asserted === undefined ? [] : [asserted])]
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
      const constant = builtinConstant(expr.model)
      if (constant?.value === "undefined") return pure(undefinedDoc(expr.type))
      // A numeric constant is the JsNum of its value, exactly as the literal
      // would be (EL-COMP-006 §1: NaN and the infinities are their own rows, a
      // safe integer is `int`, a non-integer is the value-erased `frac`).
      if (constant === undefined) return refuse("TSL-E500", `the library constant \`${expr.model}\` has no facade row`)
      return pure(numLit(constant.value))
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
      if (fn === undefined) throw new Error(`ts-lean internal error: NumOp ${expr.op} has no TsLean.JsNum mapping (every NumOp of the TSIR schema has a NUM_OP_TABLE row)`)
      const { bindings, argDocs } = emitArgs(expr.args, ctx)
      const bound = bindMonadic(expr.op, [fn, ...argDocs.map(arg)].join(" "), ctx)
      const value = expr.op === "ne" ? raw(`(!${bound.name})`) : ident(bound.name)
      return { bindings: [...bindings, bound.binding], doc: value }
    }
    case "strConcat": {
      const bindings: string[] = []
      const parts = concatenated(expr).map((part) => {
        const e = emitExpr(part, ctx)
        pushAll(bindings, e.bindings)
        const s = stringPart(arg(e.doc), part.type, ctx)
        if (s === undefined) return refuse("TSL-E500", `a \`${part.type.k}\` value in a string concatenation has no exact ToString in the model`)
        if (s.monadic === undefined) return arg(raw(s.pure))
        const bound = bindMonadic("str", s.monadic, ctx)
        bindings.push(bound.binding)
        return `(TsLean.JsString.ofUtf16 ${bound.name})`
      })
      return { bindings, doc: raw(appended(parts)) }
    }
    case "eq": {
      // `null` and `undefined` are different values (ECMA-262 §7.2.14), and an
      // `option`'s `none` stands for exactly one of them (`none: "undef" |
      // "null"`; a type that holds both is `TsLean.Nilable`, tested below, T-P6-56). A
      // comparison with a nil constant is therefore `isNone` only when the
      // constant is the option's own absent value; against the other one it is
      // statically false (`null === undefined`). An operand typed `null` or
      // `undefined` is that nil too, whatever its form (T-P0-45, review F9):
      // only its bindings are kept, in source order.
      const lNil = nilOperandKind(expr.l)
      const rNil = nilOperandKind(expr.r)
      // Comparing a (possibly narrowed-typed) local with a nil constant: test
      // the Lean option itself instead of unwrapping it first. A local narrowed to
      // a nil answers from its type below, so its read is checked (T-P6-191).
      const rawSide = (side: TsirExpr): Emission =>
        side.k === "var" && nilOperandKind(side) === undefined && leanIsOption(side, ctx) && (lNil !== undefined || rNil !== undefined)
          ? pure(raw(optionRef(String(side.ref), ctx)))
          : emitOperand(side, ctx, { held: lNil !== undefined || rNil !== undefined })
      // The other operand of a nil test, when it reads an `unknown` element or member, is the carrier (T-P6-175).
      const left = rNil === undefined ? expr.l : testedCarrier(expr.l, ctx)
      const right = lNil === undefined ? expr.r : testedCarrier(expr.r, ctx)
      const l = rawSide(left)
      const r = rawSide(right)
      const bindings = [...l.bindings, ...r.bindings]
      const truth = (same: boolean): Emission => ({ bindings, doc: ident(same !== expr.negate ? "true" : "false") })
      if (lNil !== undefined || rNil !== undefined) {
        if (lNil !== undefined && rNil !== undefined) return truth(lNil === rNil)
        const nil = (rNil ?? lNil) as NilKind
        const other = rNil !== undefined ? l : r
        const otherExpr = rNil !== undefined ? left : right
        // `T | null | undefined` (T-P6-56): the carrier `TsLean.Nilable` has a constructor per nil, tested on the value
        // the local holds (its declared carrier, whatever type the checker narrowed this read to).
        if (nilableCarrier(otherExpr, ctx)) {
          const test = `(TsLean.Nilable.${nil === "null" ? "isNull" : "isUndef"} ${arg(other.doc)})`
          return { bindings, doc: raw(expr.negate ? `(!${test})` : test) }
        }
        const none = optionNone(otherExpr, ctx)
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
        // An `unknown` value against `null` / `undefined` (T-P0-45): the carrier's own constructor test.
        if (isUnknownType(otherExpr.type)) {
          const test = `(TsLean.Unknown.${nil === "null" ? "isNull" : "isUndef"} ${arg(other.doc)})`
          return { bindings, doc: raw(expr.negate ? `(!${test})` : test) }
        }
      }
      // Any other comparison of a `T | null | undefined` value (with a present value, with another option): no emission.
      if (nilableCarrier(expr.l, ctx) || nilableCarrier(expr.r, ctx)) {
        return refuse("TSL-E500", "`===` / `!==` of a `T | null | undefined` value with anything but `null` or `undefined` has no emission (test the nils first)")
      }
      // A union of primitive members on either side (T-P6-08): IsStrictlyEqual (ECMA-262 §7.2.15) compares the kinds
      // first, then the values of one kind, so the comparison is a match on the constructors.
      const kinded = typeofUnionEquality(expr, l, r, ctx)
      if (kinded !== undefined) return kinded
      // Two options whose absent values differ (`number | null` against
      // `number | undefined`): absent is never equal to absent, so only two
      // present payloads can compare equal.
      if (expr.l.type.k === "option" && expr.r.type.k === "option" && expr.l.type.none !== expr.r.type.none) {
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
      // The tag of an option of a union (`s?.success === true`, `true === s?.success`, T-P2-81) is an `Option`: a
      // present (non-option) other side is lifted to it explicitly, so an absent `s` (tag `undefined`) is unequal to
      // every tag value, whichever side the literal is on, without leaning on the elaborator's `Option` coercion.
      if (optionTagOf(expr.l, ctx) !== undefined || optionTagOf(expr.r, ctx) !== undefined) {
        const lifted = (e: Emission, side: TsirExpr): LeanDoc => (side.type.k === "option" ? e.doc : raw(`(some ${arg(e.doc)})`))
        return { bindings, doc: binop(expr.negate ? "!=" : "==", lifted(l, expr.l), lifted(r, expr.r)) }
      }
      return { bindings, doc: binop(expr.negate ? "!=" : "==", l.doc, r.doc) }
    }
    case "not": {
      // `!a` reads `a` only for its truthiness: a condition (T-P6-50).
      const inner = emitTest(expr.arg, ctx)
      return { bindings: inner.bindings, doc: raw(`(!${arg(inner.doc)})`) }
    }
    case "logic": {
      // A `T | null | undefined` left operand (`TsLean.Nilable`, T-P6-56): `a ?? b` and `a || b` yield `a` only when it
      // is present (`??`) or truthy (`||`), and `b` for either nil, so the left operand is read through `val?` (both nils
      // `none`) and the expression is the one over `T | undefined`. `a && b` yields a falsy `a` itself, which may be
      // either nil: refused.
      if (bothOption(expr.l.type, ctx) !== undefined) return nilableLogic(expr, ctx)
      // T-OUT-23: a long chain of one operator is emitted flat (`flatChain`), not one nesting level per operand.
      const chain = flatChain(expr, ctx)
      if (chain !== undefined) return chain
      if (expr.op === "nullish") {
        const optionRight = isOptionType(expr.r.type) || isNilType(expr.r.type)
        // `a ?? b` with a left operand that is never `null`/`undefined` (`(a, x) => x ?? a` over `number` elements, whose
        // type the checker records as the left's, or a local narrowed by `a !== undefined`, whose Lean value is still an
        // `Option` and is read at its payload): `b` is unreachable (ECMA-262 §13.13.2), so the value is `a`, and `b`, an
        // option with no conversion to the left's type, is never emitted (T-BLT-34). The same holds for a right operand
        // at the left's type (`n ?? xs[i]!`, `(a as number) ?? d` for `n: number`, T-FLOW-25): `b` is dead, so it is
        // never emitted and its model failure (an out-of-range index) cannot surface. Neither `match a with | some v`
        // nor `Logic.nullish a (fun () => b)` elaborates over a non-option `a` (no `Nullish` instance for `JsNum`).
        if (neverNullish(expr.l.type, ctx)) return emitExpr(expr.l, ctx)
        // A nil result (`y ?? y`, `y ?? null` with `y` read at its nil, T-P6-133): `a` is a nil too, so the value is `b`
        // and there is no option to match. `a` is still evaluated, for its effects and its check.
        if (isNilType(expr.type)) {
          const nil = emitExpr(expr.l, ctx)
          const right = emitExpr(expr.r, ctx)
          return { bindings: [...nil.bindings, ...right.bindings], doc: right.doc }
        }
        // `a ?? b` with an option right operand and an option result: `a` when present, else `b`, ONE option level
        // (`Logic.nullish` returns the payload, so it has no instance for an option `b`). `b` runs only in the `none` arm.
        // An `a` narrowed to its nil lands as the option that holds it (`heldNilLands`), so it takes the same form (T-P6-133).
        if (optionRight && (expr.l.type.k === "option" || isNilType(expr.l.type)) && expr.type.k === "option") return optionNullish(expr, ctx)
      }
      // `a ?? b` and `a || b` over an optional `a` unwrap it themselves: `a` lands at the `Option` of the result.
      const consumed = consumedAt(expr, declResolver(declsOf(ctx)))
      // Operands of `||` / `&&` over values that are not booleans must be values of the result's type, or the
      // expression has no single Lean carrier (`0 || ""`): that refusal is `TSL-E500`, not a missing conversion.
      const valueOperands = expr.op !== "nullish" && !(isBoolType(expr.l.type) && isBoolType(expr.r.type))
      let l: Emission
      let r: Emission
      try {
        l = emitLeft(expr, ctx, consumed === undefined ? {} : { to: consumed })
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
        // The right operand is fallible: run it only in the `none` arm. The payload's binder is fresh (T-P2-116): a
        // fixed `v` shadowed a source `let mut v`, which Lean rejects.
        const bound = bindMonadic("nullish", "", ctx)
        const payload = ctx.names.fresh("present")
        return {
          bindings: [
            ...l.bindings,
            `${bound.binding}match ${render(l.doc)} with`,
            `  | some ${payload} => pure ${payload}`,
            "  | none => do",
            ...indentBlock([...r.bindings, `pure ${arg(r.doc)}`], 4),
          ],
          doc: ident(bound.name),
        }
      }
      // T-FLOW-32: the type the left operand landed at: its flow site's target (the result's type, `logicLeftFlows`), or
      // its own type (the left operand of a non-boolean `&&` is no flow). An optional left operand of `a || b` with a
      // non-optional result is consumed as the `Option` of the result instead, and tested at its own type below.
      const landed = logicLeftFlows(expr) ? expr.type : expr.l.type
      if (!isBoolType(expr.l.type) || !isBoolType(expr.r.type)) return valueLogic(expr, l, r, landed, ctx)
      return boolLogic(expr.op, l, r, ctx)
    }
    case "cond": {
      const chain = conditionalRungs(expr, ctx)
      // A constructor test of an `unknown` local whose `then` arm reads it at that kind: a match (T-P0-76).
      const guard = chain === undefined ? carrierGuard(expr.test, ctx) : undefined
      if (guard !== undefined && readsNarrowed(expr.then, guard.id, guard.extractor)) return matchedConditional(expr, guard, ctx)
      // Each branch is a value of the conditional's type: its flow site converts it (`emitExpr`).
      const rungs = (chain ?? [expr]).map((rung) => ({ test: emitTest(rung.test, ctx), then: emitExpr(rung.then, ctx) }))
      const otherwise = emitExpr((chain?.at(-1) ?? expr).else, ctx)
      return (chain === undefined ? undefined : flatConditional(expr, rungs, otherwise, ctx)) ?? rungs.reduceRight((rest, rung) => conditional(rung.test, rung.then, rest, expr.type, ctx), otherwise)
    }
    case "field": {
      const receiver = storedReceiver(expr, ctx)
      if (receiver !== expr) return emitExprInner(receiver, ctx)
      // The tag of a union-typed value is its constructor (`Union_X.tsTag`);
      // on a value declared at a variant it is that variant's literal. A `?.` on
      // either changes nothing: the receiver is present.
      // Narrowed from a place stored at the union, to one variant or to some (T-P6-164): the tag of the value stored
      // there (T-P6-145), through a `?.` too when the checker narrowed the nils away.
      const storedTag = expr.obj.type.k === "option" ? undefined : storedUnionTag(expr.obj, expr.name, ctx)
      if (storedTag !== undefined) return storedTag
      const tagged = unionOf(expr.obj.type, declsOf(ctx))
      if (tagged !== undefined && expr.name === tagged.tagField) {
        const objTag = emitExpr(expr.obj, ctx)
        return { bindings: objTag.bindings, doc: raw(`(${tagFnName(ctx.lean, tagged)} ${arg(objTag.doc)})`) }
      }
      const narrowedTag = variantOf(expr.obj.type, declsOf(ctx))
      if (narrowedTag !== undefined && expr.name === narrowedTag.union.tagField) {
        // The receiver is still evaluated: a call may throw, and a cast to the variant may fail.
        return { bindings: emitExpr(expr.obj, ctx).bindings, doc: raw(tagTerm(narrowedTag.tag)) }
      }
      // The tag of an option of a union read through `?.` (`u?._tag`, `s?.success` on `U | undefined`) is the option of
      // the union's tag: absent when `u` is (T-P2-81). A projection on the `Option` itself does not elaborate.
      const optionTagged = optionTagOf(expr, ctx)
      if (optionTagged !== undefined) return emitOptionTag(optionTagged, expr.obj, ctx)
      // A union value (or an option of one) has one field of its own, the discriminant: any other property, a second
      // literal-typed candidate the discriminant rule did not choose included (T-P6-14), is a variant's, read only once
      // the value is narrowed to that variant.
      const receiverUnion = unionOf(expr.obj.type.k === "option" ? expr.obj.type.some : expr.obj.type, declsOf(ctx))
      if (receiverUnion !== undefined && expr.name !== receiverUnion.tagField) {
        return refuse("TSL-E500", `\`.${expr.name}\` of a value of the union \`${receiverUnion.name}\` has no emission: the union is discriminated by \`${receiverUnion.tagField}\`, and \`${expr.name}\` is read only on a value narrowed to one variant (test \`${receiverUnion.tagField}\` first)`)
      }
      // A union value narrowed by a type predicate to an intersection with a record the union does not hold (T-P6-42):
      // a field of the member is read on the union's own variant, any other is refused (its tag is `storedUnionTag`'s).
      const member = memberFieldReceiver(expr, ctx)
      // A property of a string-keyed plain object (`Record<string, V>`, the `map` marked `plain`) is its own-property read
      // (T-P2-158). An ES `Map` (`TsLean.JsMap`, no marker) has one property read, `size` (T-P2-143); any other is refused.
      const plainObject = plainObjectOf(expr.obj.type, ctx)
      if (plainObject !== undefined) return emitPlainObjectRead(expr.obj, plainObject, { name: expr.name }, expr.type, ctx, true)
      if (mapReceiver(expr.obj.type, ctx) && expr.name !== "size") {
        return refuse("TSL-E500", `\`.${expr.name}\` of an ES \`Map\` value has no emission: a \`Map\` holds its entries apart from its properties, and its only property read is \`size\``)
      }
      const obj = member ?? emitOperand(expr.obj, ctx, { lands: false })
      // A receiver that may be absent. The receiver's type decides, not the spelling: a `?.` on a receiver the checker
      // narrowed to present reads a Lean value that is no `Option`, so it is the plain read (T-P6-145).
      const receiverType = declResolver(declsOf(ctx)).resolve(expr.obj.type)
      const chained = receiverType.k === "option" ? receiverType : undefined
      // A tuple is a Lean product, not a list or a record: its `length` is the constant arity (a built-in member row,
      // D-03), and it has no other member the model reads (T-CHK-06 audit rows 3, 7).
      const tupleReceiver = tupleOf(chained?.some ?? expr.obj.type, ctx)
      if (tupleReceiver !== undefined) {
        if (expr.name !== "length") return refuse("TSL-E500", `the member \`.${expr.name}\` of a tuple has no emission (a tuple is a product; only \`length\` and literal-index reads are modelled)`)
        const arity = numLit(tupleReceiver.elems.length)
        if (chained === undefined) return { bindings: obj.bindings, doc: arity }
        // `t?.length`: the arity of a tuple that is there, `undefined` at either nil (T-P6-216).
        const present = chainOption(obj, expr.obj.type, declResolver(declsOf(ctx)))
        return { bindings: present.bindings, doc: raw(`(_root_.Option.map (fun _ => ${render(arity)}) ${arg(present.doc)})`) }
      }
      const held = presentType(expr.obj.type, ctx)
      if (!hasProperty(held, expr.name, ctx)) {
        return refuse("TSL-E500", `the field \`.${expr.name}\` has no emission here: the value is a \`${typeName(held, ctx)}\`, which has no such field in the model (a type predicate or an intersection claims it)`)
      }
      // `o?.f` maps the projection over the option. A link after the `?.` one
      // (`o?.a.f`) is the same walk: the checker accepts a plain `.f` on the
      // chain's `T | undefined` only because the chain short-circuits, and the
      // value it reads from is still the Lean `Option` (T-BLT-10).
      if (chained !== undefined) {
        const inner = chained.some
        // `o?.f` over a `T | null | undefined` (`TsLean.Nilable`, T-P6-56): either nil short-circuits to `undefined`, so
        // the walk is over its payload as an `Option` (`val?`). A read whose own value would keep the two nils apart
        // (a field of `T | null` read through the chain: `T | null | undefined`) has no such walk: refused.
        if (expr.type.k === "option" && expr.type.none === "both") {
          return refuse("TSL-E500", `\`?.${expr.name}\` whose value is \`T | null | undefined\` (a \`null\` field read through an optional chain) has no emission`)
        }
        const objDoc = chainOption(obj, expr.obj.type, declResolver(declsOf(ctx))).doc
        // `length` is a built-in member row (D-03), not a record projection:
        // `List.length` is a `Nat`, the row is the `JsNum` (`Array.length`).
        const lengthRow = expr.name === "length" ? lengthRowOf(held, ctx) : undefined
        if (lengthRow !== undefined) {
          return { bindings: obj.bindings, doc: raw(`(_root_.Option.map ${lengthRow} ${arg(objDoc)})`) }
        }
        const projection = `(fun o => o.${projName(expr.name)})`
        // A field that is the `unknown` carrier: `undefined` is one of its values, so an absent receiver reads as that value,
        // never as an option, as an absent element does (`emitIndex`, T-P6-210).
        const field = fieldTypeOf(inner, expr.name, ctx)
        if (field !== undefined && isUnknownType(field)) {
          return carrierAt({ bindings: obj.bindings, doc: raw(`((_root_.Option.map ${projection} ${arg(objDoc)}).getD TsLean.Unknown.undef)`) }, expr.type, ctx)
        }
        // bind when `f` is itself optional.
        const combinator = isOptionFieldOf(inner, expr.name, ctx) ? "bind" : "map"
        // Lean core: `Option.map f o` but `Option.bind o f` (option first).
        // Every Lean core name written with its namespace (`Option.map`,
        // `List.map`, `List.filterMap`, `Int.repr`) is `_root_`-qualified:
        // Lean resolves `Option.map` inside the enclosing namespaces first,
        // so a module `option.ts` (`<Parent>.Option`) declaring `map` would
        // capture it in every sibling module that imports it (T-P2-55 review).
        const call = combinator === "bind" ? `${arg(objDoc)} ${projection}` : `${projection} ${arg(objDoc)}`
        return { bindings: obj.bindings, doc: raw(`(_root_.Option.${combinator} ${call})`) }
      }
      const plainLength = expr.name === "length" ? lengthRowOf(held, ctx) : undefined
      if (plainLength !== undefined) return { bindings: obj.bindings, doc: raw(`(${plainLength} ${arg(obj.doc)})`) }
      const stored = fieldTypeOf(expr.obj.type, expr.name, ctx)
      // A field declared `T | null | undefined` (the carrier `TsLean.Nilable`, T-P6-56, review F1) read where the checker
      // narrowed it, as a local declared both (`narrow`): narrowed away one nil (`T | null`, `T | undefined`), the option
      // of the other; narrowed away both, its payload is read through `val?` below. A wrong narrowing is a model failure.
      const storedBoth = stored !== undefined && bothOption(stored, ctx) !== undefined
      const narrowedTo = declResolver(declsOf(ctx)).resolve(expr.type)
      if (storedBoth && narrowedTo.k === "option" && narrowedTo.none !== "both") {
        const narrowing = narrowedTo.none === "null" ? "notUndef?" : "notNull?"
        const bound = bindMonadic(`${expr.name}_some`, `(TsLean.Nilable.${narrowing} ${arg(proj(obj.doc, expr.name))}).getDM (${NARROW_FAIL})`, ctx)
        return { bindings: [...obj.bindings, bound.binding], doc: ident(bound.name) }
      }
      // The field's option payload, unwrapped below where the checker narrowed the read to it.
      const fieldSome = storedBoth ? `(TsLean.Nilable.val? ${arg(proj(obj.doc, expr.name))})` : arg(proj(obj.doc, expr.name))
      // A union field read at one of its variants (`o.inner._tag === "Ok" ? o.inner.data : …`, T-P2-80): the checker
      // narrowed the path, as it narrows a union local (`narrow`), and Lean's inductive does not follow it: the variant
      // record is extracted through the union's `tsAs_<tag>` (through the field's option first when it is optional),
      // a wrong narrowing a model failure, never a wrong value.
      // The variant may be one of another union's records (a member shared by declaration, T-P6-41), as for a local.
      if (stored !== undefined) {
        const optional = stored.k === "option"
        const storedUnion = unionOf(optional ? stored.some : stored, declsOf(ctx))
        const pathVariant = storedUnion === undefined ? undefined : variantNarrowing(storedUnion, expr.type, ctx)
        if (pathVariant !== undefined) {
          const some = optional ? bindMonadic(`${expr.name}_some`, `${fieldSome}.getDM (${NARROW_FAIL})`, ctx) : undefined
          const read = some === undefined ? arg(proj(obj.doc, expr.name)) : some.name
          return narrowedVariant(expr.name, read, pathVariant, [...obj.bindings, ...(some === undefined ? [] : [some.binding])], ctx)
        }
        // A path narrowed by a type predicate to an intersection, read whole (T-P6-42), as for a local (`narrow`).
        const pathMember = storedUnion === undefined ? undefined : memberNarrowing(storedUnion, expr.type, ctx)
        if (pathMember !== undefined) refuseMemberWhole(pathMember)
        // A path narrowed to the union of some variants (T-P6-164), as for a local.
        const pathSome = someVariants(optional ? stored.some : stored, expr.type, `${expr.name}_some`, ctx)
        if (pathSome !== undefined) {
          const some = optional ? bindMonadic(`${expr.name}_some`, `${fieldSome}.getDM (${NARROW_FAIL})`, ctx) : undefined
          const read = pathSome(some === undefined ? arg(proj(obj.doc, expr.name)) : some.name)
          return { bindings: [...obj.bindings, ...(some === undefined ? [] : [some.binding]), ...read.bindings], doc: read.doc }
        }
      }
      // The carrier field of a holder record read where the checker narrowed it (`frame.value` inside
      // `if (Array.isArray(frame.value))`, T-P0-79): the carrier's constructor of that kind is extracted, as for a local
      // declared `unknown` (`narrow`), a wrong narrowing a model failure. A read at the carrier itself is the field.
      if (stored !== undefined && isUnknownType(stored) && !isUnknownType(expr.type)) {
        const extractor = unknownExtractor(expr.type)
        if (extractor === undefined) return refuse("TSL-E500", `the \`unknown\` field \`.${expr.name}\` read at \`${expr.type.k}\` has no narrowing of the carrier`)
        const bound = bindMonadic(`${expr.name}_kind`, `(${extractor} ${arg(proj(obj.doc, expr.name))}).getDM (${NARROW_FAIL})`, ctx)
        return { bindings: [...obj.bindings, bound.binding], doc: ident(bound.name) }
      }
      // A field of a union of primitive members read at one of its kinds (`typeof o.f === "string" ? o.f.length : 0`,
      // T-P6-08): narrowed like a local, through the field's option first when it is optional.
      if (stored !== undefined && !isOptionType(expr.type) && !isNilType(expr.type)) {
        const optional = stored.k === "option"
        const member = typeofNarrowing(optional ? stored.some : stored, expr.type, declsOf(ctx), ctx.lean)
        if (member !== undefined) {
          const some = optional ? bindMonadic(`${expr.name}_some`, `${fieldSome}.getDM (${NARROW_FAIL})`, ctx) : undefined
          const read = some === undefined ? arg(proj(obj.doc, expr.name)) : some.name
          const bound = bindMonadic(`${expr.name}_kind`, `(${member} ${read}).getDM (${NARROW_FAIL})`, ctx)
          return { bindings: [...obj.bindings, ...(some === undefined ? [] : [some.binding]), bound.binding], doc: ident(bound.name) }
        }
      }
      if (isOptionFieldOf(expr.obj.type, expr.name, ctx) && !isOptionType(expr.type) && !isNilType(expr.type)) {
        // An optional field read at its value type: the checker narrowed it
        // (`o.k === undefined ? … : o.k`), and Lean's `Option` does not follow
        // narrowing. Unwrap it like a narrowed local: a wrong narrowing is a
        // model failure, never a wrong value.
        const bound = bindMonadic(`${expr.name}_some`, `${fieldSome}.getDM (${NARROW_FAIL})`, ctx)
        return { bindings: [...obj.bindings, bound.binding], doc: ident(bound.name) }
      }
      return { bindings: obj.bindings, doc: proj(obj.doc, expr.name) }
    }
    case "index":
      return emitIndex(expr, ctx, true)
    case "call": {
      const callee = String(expr.callee)
      const name = ctx.lean.local(callee)
      // The callee is no expression of its own: a value of another kind that a type predicate claims is a function is refused here (T-P6-251).
      const stored = localType(callee, ctx)
      const [value, called] = [stored === undefined ? undefined : presentType(stored, ctx), { k: "fn", params: [], result: expr.type, throws: null } as const]
      if (value !== undefined && claimsAnotherKind(value, called, ctx)) return refuseKind(value, called, ctx)
      if (isUnplaced(expr)) return refuse("TSL-E500", `the call of \`${name}\` has no emission: a type predicate or a type claims that it takes its arguments in another way than it is declared, and they have no place in the parameters it declares`)
      // A local callee (`l:f`, a lambda bound in the body) is never a module
      // function, even when one has the same spelling (T-P0-54).
      const { bindings, argDocs } = emitArgs(expr.args, ctx)
      // A callee of an `Option` type (an optional function parameter, a local read from an index, `Map#get`, `find`
      // or a property, a `for…of` binding, a module constant) is applied only once the checker narrowed it to the
      // function (`g === undefined ? -1 : g(n)`), and Lean's `Option` does not follow narrowing: it is unwrapped like
      // a narrowed variable, so a wrong narrowing is a model failure, never a skipped call or a default (T-FLOW-17).
      // The arguments are evaluated first: JavaScript evaluates them before it finds that the callee is not callable.
      // A callee declared `F | null | undefined` (`TsLean.Nilable`, T-P6-56) is unwrapped through `val?` (either nil a
      // narrowing failure, as for an `Option`).
      const calleeDeclared = localType(callee, ctx)
      // No constructor of the carrier holds a function to apply (T-P6-198: a name a type predicate claims is one).
      if (holdsCarrier(callee, ctx)) return refuse("TSL-E500", `a call of \`${name}\`, which holds an \`unknown\` value, has no emission: the carrier holds no function`)
      const calleeRef = calleeDeclared !== undefined && bothOption(calleeDeclared, ctx) !== undefined ? `(TsLean.Nilable.val? ${optionRef(callee, ctx)})` : optionRef(callee, ctx)
      const unwrapped = optionCallee(callee, ctx) ? bindMonadic(`${name}_some`, `${calleeRef}.getDM (${NARROW_FAIL})`, ctx) : undefined
      assertCalleeApplicable(callee, unwrapped !== undefined, ctx)
      const calleeBindings = unwrapped === undefined ? [] : [unwrapped.binding]
      // A callee that a local or a module constant holds is a function VALUE: with no argument it is applied to `()`
      // (a module function of no parameter is a `def` with no binder, called as it is; T-P2-38, T-P6-259).
      // A trailing parameter the call omits is passed as its absent value (T-FLOW-27, `omittedArguments`): the
      // Lean function takes every declared parameter, and a short application is a partial one Lean rejects.
      const omitted = omittedArguments(callee, expr.args.length, ctx)
      // Inside an Effect computation a JavaScript exception is a defect (EL-COMP-011 §2): the call is lifted, or refused
      // when its exception could not be routed there (`effect.ts`, T-P5-03b).
      const effectLift = isEffectScope(ctx) ? effectCallLift(callee, ctx) : null
      if (isEffectScope(ctx) && backwardCallee(callee, ctx.program) !== undefined) {
        return refuse("TSL-E500", `a call of the backward function \`${callee}\` inside an Effect computation has no emission (its written-back parameters cannot ride the effect's channels)`)
      }
      const unit = expr.args.length === 0 && omitted.length === 0 && calleeDeclared !== undefined ? ["()"] : []
      const applied = [unwrapped === undefined ? ctx.lean.ref(callee) : unwrapped.name, ...clockArgument(callee, ctx), ...argDocs.map(arg), ...omitted, ...unit].join(" ")
      // A callee emitted in backward mode returns its mutated parameters: settle the call, write them back (T-OUT-03).
      if (backwardCallee(callee, ctx.program) !== undefined) {
        return emitSettledCall(applied, name, [...bindings, ...calleeBindings], writeBacksOf(expr, ctx.program), ctx)
      }
      // Inside a backward function a forward call at an error type of its own carries the function's post-state on its throw.
      // The refusal of a lambda built before a write asks the same (`backward-mode.ts#throwsWithPost`).
      const lifted = ctx.backward !== null && ctx.program.fixedError(callee)
      // A function held by a local, or whose error type is fixed, runs at an error type of its own already.
      const own = callee.startsWith("l:") || ctx.program.fixedError(callee)
      const bound = bindMonadic(name, lifted ? `TsLean.Backward.lift (${applied}) ${postTerm(ctx.backward!, ctx)}` : effectLift !== null ? effectLift(applied) : own ? applied : atDeclaredError(expr, applied, ctx), ctx)
      const result = claimedResult(expr, ctx)?.(bound.name)
      const checked = result === undefined ? undefined : bindMonadic(`${name}_result`, result, ctx)
      return { bindings: [...bindings, ...calleeBindings, bound.binding, ...(checked === undefined ? [] : [checked.binding])], doc: ident((checked ?? bound).name) }
    }
    case "libCall": {
      // A `Date` setter on an owned local `Date` is that local's rebinding (T-P6-53, `builders.ts#REBINDINGS`).
      const rebinding = ctx.rebindings.get(expr)
      if (rebinding !== undefined) return emitRebinding(expr, rebinding, ctx)
      refuseDroppedLocalWrite(expr, ctx)
      const clockRead = expr.form === null ? undefined : FACADE[expr.form].clockRead
      if (expr.form !== null && clockRead !== undefined) return emitClockRead(expr.form, clockRead, ctx)
      // An Effect row (EL-COMP-011 §4, §10): the adapter's emission (`effect.ts`, T-P5-03b).
      if (expr.model.startsWith("pkg:effect/")) return emitEffectCall(expr, ctx)
      // The form is the front end's recorded decision (`libCall.form`); the translator only looks its row up. `null`
      // is a `pkg:` adapter model, or an ES call no form accepts: no facade row.
      const types = declResolver(declsOf(ctx))
      const form = expr.form
      if (form === null) return refuse("TSL-E500", `the library call \`${expr.model}\` has no facade row`)
      // `o?.a.f(…)`, `a?.f(…)`: the receiver is the chain's `T | undefined` and the row takes the value `T`. The row is
      // applied to the payload inside the `some` branch (T-BLT-12); every check below reads the payload type.
      const chain = expr.receiver === null ? undefined : chainPayload(expr.receiver.type, types)
      const receiverType = chain ?? (expr.receiver === null ? null : types.resolve(expr.receiver.type))
      if (receiverType !== null && receiverTuple(receiverType, ctx) !== undefined) {
        return refuse("TSL-E500", `the library call \`${expr.model}\` on a tuple receiver has no emission (a tuple is a product, not a list: the array rows do not apply)`)
      }
      // A tuple is an array in JavaScript and a product in Lean: a row that takes lists says so (T-CHK-06 audit).
      if (FACADE[form].tupleElements === "refused" && receiverType !== null && receiverType.k === "array" && tupleOf(receiverType.elem, ctx) !== undefined) {
        return refuse("TSL-E500", `the library call \`${expr.model}\` over tuple elements has no emission (JavaScript flattens a tuple's members; the row takes a list of lists)`)
      }
      if (FACADE[form].tupleArgument === "refused" && expr.args.some((a) => tupleOf(a.type, ctx) !== undefined)) {
        return refuse("TSL-E500", `the library call \`${expr.model}\` with a tuple argument has no emission (JavaScript spreads a tuple's members; the row appends a list)`)
      }
      const receiver = expr.receiver === null ? null : emitExpr(expr.receiver, ctx)
      const { bindings, argDocs } = emitArgs(expr.args, ctx, "library")
      // An element-reading row (`find`, `at`, `Map#get`) over `(W | undefined)[]` returns `Option (Option W)`: joined (T-BLT-15).
      const elementOption = FACADE[form].elementResult === true && expr.receiver !== null ? elementOptionOf(expr.receiver.type, types, `the library call \`${expr.model}\``) : undefined
      // The row's result type: on a chain the node's type is `U | undefined`, and the member's own result is decided once,
      // by `memberResultOf` (T-BLT-31): the chain wraps a member result that is no option and flattens one that is.
      const resultType = types.resolve(expr.type)
      const ref = builtinRef(expr.model)
      const memberResult = chain === undefined || ref === undefined ? resultType : types.resolve(memberResultOf({ ref }, chain, expr.args.map((a) => a.type), expr.type, types))
      const wraps = chain !== undefined && memberResult.k !== "option"
      const rowResult = wraps && resultType.k === "option" ? memberResult : resultType
      const rowCall = (receiverTerm: string | null): FacadeEmission => {
        const emitted = FACADE[form].emit({
          form,
          model: expr.model,
          receiver: receiverTerm,
          args: argDocs.map(arg),
          bareArgs: argDocs.map((d) => render(d)),
          // The key of a Set or Map the form builds or reads is the key of the type it names, aliases followed (the form
          // accepted the call by that resolved type).
          receiverType,
          argTypes: expr.args.map((a) => a.type),
          resultType: rowResult,
          argExprs: expr.args,
          types: { ...types, tags: (type) => recordTags(type, ctx) },
          lean: { type: (type) => tyOf(type, ctx), field: projName, fresh: (base) => ctx.names.fresh(base) },
        })
        if (emitted instanceof TranslatorRefusal) throw emitted
        return emitted
      }
      if (chain !== undefined) {
        if (resultType.k !== "option" && !isNilType(resultType)) {
          return refuse("TSL-E500", `the library call \`${expr.model}\` on an optional-chain receiver has a \`${resultType.k}\` result: the chain's value is \`T | undefined\`, an option`)
        }
        refuseChainOfBothNils(resultType, `the library call \`${expr.model}\``)
        const payload = ctx.names.fresh("v")
        const plain = rowCall(payload)
        const relation = resultType.k !== "option" ? "unit" : wraps ? "wrap" : "flatten"
        // `o?.ys.filter(x => x !== undefined)`: the member's own result is the type predicate's `W[]`, narrowed as below
        const narrowing = predicateNarrowing(form, receiverType, memberResult, elementOption, ctx)
        return emitOptionalChainCall(chainOption(receiver!, expr.receiver!.type, types), bindings, { fn: plain.fn, monadic: plain.monadic, args: plain.args, run: (applied) => atDeclaredError(expr, applied, ctx) }, payload, relation, ctx, elementOption !== undefined, narrowing)
      }
      // The row writes `ROW_RECEIVER` where its receiver goes, and the receiver is put there: only what the row wrote counts
      // as a copy, whatever its arguments name. A row that writes it twice (the absent end of `slice` is its length) has two
      // terms, and the type of one is not that of the other: each carries it.
      const { fn: rowFn, monadic, args: all } = rowCall(receiver === null ? null : ROW_RECEIVER)
      const fn = FACADE[form].annotateResult === true ? `(${rowFn} : ${tyOf(rowResult, ctx)})` : rowFn
      const written = [fn, ...all].join(" ").split(ROW_RECEIVER)
      const typed = written.length > 2 && opensErrorType(expr.receiver!, ctx)
      const applied = receiver === null ? written.join("") : written.join(arg((typed ? ascribed(receiver, expr.receiver!.type, ctx) : receiver).doc))
      const allBindings = [...(receiver?.bindings ?? []), ...bindings]
      if (!monadic) return { bindings: allBindings, doc: flattenOption(raw(all.length === 0 ? applied : `(${applied})`), elementOption) }
      const bound = bindMonadic(fn.split(".").pop() ?? "lib", atDeclaredError(expr, applied, ctx), ctx)
      const value = flattenOption(ident(bound.name), elementOption)
      const narrowing = predicateNarrowing(form, receiverType, resultType, elementOption, ctx)
      if (narrowing !== undefined) {
        // `ys.filter(x => x !== undefined)` over `(W | undefined)[]` typed `W[]`: the callback is a type predicate `x is W`
        // and runs once per element, by the row; what it kept is then narrowed. An element kept by a false written claim
        // fails the model, never yields a value that violates its own type (T-BLT-34, T-P6-134).
        const narrowed = bindMonadic("present", narrowing(arg(value)), ctx)
        return { bindings: [...allBindings, bound.binding, narrowed.binding], doc: ident(narrowed.name) }
      }
      return { bindings: [...allBindings, bound.binding], doc: value }
    }
    case "extCall": {
      if (isEffectScope(ctx)) return refuse("TSL-E500", `the external call \`${expr.ext}\` inside an Effect computation has no emission: its exception could not be routed to the defect channel (EL-COMP-011 §2)`)
      const rebinding = ctx.rebindings.get(expr)
      if (rebinding !== undefined) return emitRebinding(expr, rebinding, ctx)
      const taken = takenReadOf(expr)
      if (taken !== undefined) return emitTakenRead(expr, taken.rebinding, ctx)
      refuseDroppedLocalWrite(expr, ctx)
      // The receiver of a member call is the external's first argument and is
      // evaluated first (JS order): `xs.find(f)` is `ext_…find_<hash> xs f`.
      const types = declResolver(declsOf(ctx))
      const chain = expr.receiver === undefined ? undefined : chainPayload(expr.receiver.type, types)
      const receiverType = chain ?? expr.receiver?.type
      if (receiverType !== undefined && receiverTuple(receiverType, ctx) !== undefined) {
        return refuse("TSL-E500", `the external call \`${expr.ext}\` on a tuple receiver has no emission (a tuple is a product, not a list)`)
      }
      const receiver = expr.receiver === undefined ? null : emitExpr(expr.receiver, ctx)
      // `externalSignature` takes the chain's payload as the receiver (`externals.ts`): the external is called only
      // when the chain is present, so it is declared on the value, with the chain's own type as its result.
      // The calling types are read with the program's declaration table, as `externalUses` reads them (T-FLOW-31).
      const table = typeTable(declsOf(ctx))
      const operands = externalOperands(expr, table)
      const sig = externalSignature(expr.ext, libraryArgTypes(expr, table), expr.type, expr.receiver?.type, fixedDetails(operands))
      const { bindings, argDocs } = emitArgs(expr.args, ctx, "library")
      const external = `${ctx.lean.external}.${sig.name}`
      if (chain !== undefined) {
        // The external's Lean result is the type TSIR records for the chain (`T | undefined`, or `undefined`): it is
        // the whole chain's value once the receiver is present, so it is not wrapped again.
        const resultType = types.resolve(expr.type)
        if (resultType.k !== "option" && !isNilType(resultType)) {
          return refuse("TSL-E500", `the external call \`${expr.ext}\` on an optional-chain receiver has a \`${resultType.k}\` result: the chain's value is \`T | undefined\``)
        }
        refuseChainOfBothNils(resultType, `the external call \`${expr.ext}\``)
        const payload = ctx.names.fresh("v")
        const checked = checkedOperands(expr, operands, { receiver: payload, args: argDocs.map(arg) }, ctx)
        return emitOptionalChainCall(chainOption(receiver!, expr.receiver!.type, types), [...bindings, ...checked.bindings], { fn: external, monadic: true, args: [checked.receiver!, ...checked.args] }, payload, resultType.k === "option" ? "flatten" : "unit", ctx)
      }
      const checked = checkedOperands(expr, operands, { receiver: receiver === null ? null : arg(receiver.doc), args: argDocs.map(arg) }, ctx)
      const applied = [external, ...(checked.receiver === null ? [] : [checked.receiver]), ...checked.args].join(" ")
      const bound = bindMonadic(sig.name.replace(/_[0-9a-f]{8}$/, "").replace(/^ext_/, ""), applied, ctx)
      return { bindings: [...(receiver?.bindings ?? []), ...bindings, ...checked.bindings, bound.binding], doc: ident(bound.name) }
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
      const assigns: { name: string; value: string }[] = []
      for (const slot of slots) {
        const f = given.get(slot.name)
        if (f === undefined) {
          if (slot.optional) assigns.push({ name: projName(slot.name), value: "none" })
          continue
        }
        assigns.push({ name: projName(slot.name), value: arg(f.emitted.doc) })
      }
      const made: TsirType = { k: "ref", decl: expr.decl }
      return { bindings: [...bindings, ...givenTags(expr.fields.map((f, i) => ({ ...f, doc: emissions[i]!.emitted.doc })), made, ctx)], doc: raw(recordTerm(assigns, tyOf(made, ctx))) }
    }
    case "spreadUpdate": {
      if (tupleOf(expr.base.type, ctx) !== undefined) return refuse("TSL-E500", "the spread of a tuple into an object literal has no emission (a tuple is a product, not a record)")
      // Each field the literal does not give is read from the base, and so is the tag of a variant, which its Lean record leaves out.
      const kept = [...fieldNames(expr.type, ctx)].filter((name) => !expr.fields.some((given) => given.name === name))
      for (const name of kept) requireField(expr.base, name, ctx)
      const base = checkedTags(emitExpr(expr.base, ctx, { lands: false }), storedRecord(expr.base, ctx), expr.type, kept, ctx)
      const emissions = expr.fields.map((f) => ({ name: f.name, emitted: emitExpr(f.value, ctx) }))
      const checks = givenTags(expr.fields.map((f, i) => ({ ...f, doc: emissions[i]!.emitted.doc })), expr.type, ctx)
      const bindings = [...base.bindings, ...emissions.flatMap((f) => f.emitted.bindings), ...checks]
      // The tag a literal gives a variant is its constructor's, not a field of its Lean record.
      const fields = recordOf(expr.type, declsOf(ctx))?.fields
      const withFields = emissions.filter((f) => fields?.some((own) => own.name === f.name) !== false).map((f) => ({ name: projName(f.name), value: arg(f.emitted.doc) }))
      // Lean structure update `{ base with f := v }`: every unlisted field of the base is kept.
      return { bindings, doc: raw(recordTerm(withFields, tyOf(expr.type, ctx), arg(base.doc))) }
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
        const e = emitExpr(item.value, ctx, { listed: item.k === "spread" })
        pushAll(bindings, e.bindings)
        if (item.k === "spread") {
          if (run.length > 0) flush()
          segments.push(arg(e.doc))
        } else {
          run.push(render(e.doc))
        }
      }
      // C03.44 (T-BLT-35): an empty literal `[]` names no element type, and a typed local (`const xs: T[] = []`) gives
      // Lean none to unify with (its `let` carries no ascription): the empty list carries the Lean type of the literal.
      if (expr.items.length === 0) return { bindings, doc: raw(`(TsLean.List.ofArray [] : ${tyOf(expr.type, ctx)})`) }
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
      // A lambda's `return` is its own; its `throw` still carries the post-state its enclosing backward function has.
      const inner: DeclarationScope = { ...ctx, carrying: false, locals, resultType: result ?? ctx.resultType, backward: ctx.backward === null ? null : { ...ctx.backward, returns: false } }
      const lines: string[] = []
      if (Array.isArray(expr.body)) {
        // A parameter the body reassigns is a mutable local (a Lean
        // parameter is not); the front-end refuses it today (TSL-E230).
        const body = expr.body as readonly TsirStmt[]
        const writeBacks = (call: Extract<TsirExpr, { readonly k: "call" }>): readonly (Place | null)[] => writeBacksOf(call, ctx.program)
        const reassigned = new Set(assignedOuterLocals(body, ctx.lean.local, writeBacks))
        // A call of a backward function inside a lambda would write back to a local of the enclosing scope (a Lean
        // closure cannot assign it), or to a parameter of the lambda (its caller's object is updated in JavaScript; the
        // lambda's copy is all Lean updates): outside the emission.
        const plain = new Set(assignedOuterLocals(body, ctx.lean.local))
        const captured = [...reassigned].filter((n) => !plain.has(n))
        if (captured.length > 0) {
          refuse("TSL-E500", `a call of a backward function inside a lambda writes back to ${captured.map((n) => `\`${n}\``).join(", ")}, a local of the enclosing scope or a parameter of the lambda (a closure cannot assign the first; the update to the second would not reach the lambda's caller)`)
        }
        pushAll(lines, names.filter((n) => reassigned.has(n)).map((n) => `let mut ${mangleIdent(n)} := ${mangleIdent(n)}`))
        // An owned builder the lambda body declares is rebound in that body (T-P2-140, `localBuilderRebindings`).
        pushAll(lines, emitStmts(rebindStatements(body, ctx.rebindings), inner).lines)
        pushAll(lines, unreachableEnd(body, result))
      } else {
        const body = expr.body as TsirExpr
        const e = emitExpr(body, inner)
        pushAll(lines, e.bindings)
        lines.push(`pure ${arg(e.doc)}`)
      }
      if (lines.length === 0) lines.push("pure ()")
      return pure(raw(`(fun ${params.length === 0 ? "()" : params.join(" ")} => do\n${indentBlock(lines, 4).join("\n")})`))
    }
    case "typeTest": {
      if (expr.op === "tagEq") {
        const wanted = String(expr.value ?? "")
        const literal = raw(jsStringTerm(wanted))
        // `_tag` is a plain field of a union another field discriminates (`kind`), or of the record a value claimed to be a
        // variant is stored as (T-P6-223): the field is read and compared (T-P6-158).
        const compared = tagFieldComparison(expr, wanted, ctx)
        if (compared !== undefined) return emitExpr(compared, ctx)
        // Narrowed from a place stored at the union, to one variant or to some (T-P6-164): the tag of the value stored
        // there is compared (T-P6-145).
        const storedTag = expr.arg.type.k === "option" ? undefined : storedUnionTag(expr.arg, "_tag", ctx)
        if (storedTag !== undefined) return { bindings: storedTag.bindings, doc: paren(binop("==", storedTag.doc, literal)) }
        const union = unionOf(expr.arg.type, declsOf(ctx))
        if (union !== undefined) {
          const subject = emitExpr(expr.arg, ctx)
          return { bindings: subject.bindings, doc: paren(binop("==", raw(`(${tagFnName(ctx.lean, union)} ${arg(subject.doc)})`), literal)) }
        }
        // An option of a union (`u?._tag === "Ok"` on `U | undefined`, T-P2-81): an absent `u` has the tag `undefined`,
        // never equal to a tag literal (ECMA-262 §7.2.15), so the test holds only on a present value of that variant.
        const optionTag = optionTagFn(expr.arg.type, undefined, ctx) ?? optionRecordTag(expr.arg.type, ctx)
        if (optionTag !== undefined) {
          const tag = emitOptionTag(optionTag, expr.arg, ctx)
          return { bindings: tag.bindings, doc: paren(binop("==", tag.doc, raw(`(some ${arg(literal)})`))) }
        }
        // Any other value of a variant's type: the answer is static, once the value is evaluated.
        const narrowed = variantOf(expr.arg.type, declsOf(ctx))
        if (narrowed !== undefined) return { bindings: emitExpr(expr.arg, ctx).bindings, doc: ident(narrowed.tag === wanted ? "true" : "false") }
        if (tupleOf(expr.arg.type, ctx) !== undefined) return refuse("TSL-E500", "a `_tag` test of a tuple has no emission (a tuple is a product, not a record)")
        // A plain record with a `_tag` field: an ordinary string comparison. One without it is claimed to have it (T-P6-225).
        const tagged = recordOf(presentType(expr.arg.type, ctx), declsOf(ctx))
        if (tagged !== undefined && !tagged.fields.some((f) => f.name === "_tag")) refuseField("_tag", expr.arg.type, ctx)
        const subject = emitExpr(expr.arg, ctx)
        return { bindings: subject.bindings, doc: paren(binop("==", proj(subject.doc, "_tag"), literal)) }
      }
      // A test of a value whose union the checker narrowed (`typeof x` after an earlier `typeof` test) reads the constructor
      // the value has in the union that holds it: the declared one while it may still be absent (`heldType`, T-P6-97).
      // A present value a type predicate falsely claimed to be a nil is a model failure, not the nil's answer (T-P6-179).
      // `instanceof` is not among the tests of the carrier read at `{}` (T-P6-175, T-P6-198): it keeps its refusal.
      const tested = expr.op === "instanceof" ? expr.arg : testedCarrier(expr.arg, ctx)
      const a = emitOperand(tested, ctx, { held: true })
      const held = heldType(expr.arg, ctx)
      // A test of an `unknown` value (T-P0-45) inspects the carrier `TsLean.Unknown` at run time: `typeof x` is its
      // `typeOf` (ECMA-262 §13.5.3, total over the carrier), the others its constructor predicates.
      if (isUnknownType(tested.type)) {
        if (expr.op === "typeof") {
          const tag = `(TsLean.Unknown.typeOf ${arg(a.doc)})`
          return { bindings: a.bindings, doc: expr.value === null ? raw(tag) : paren(binop("==", raw(tag), raw(jsStringTerm(expr.value)))) }
        }
        if (expr.op === "isArray" || expr.op === "isNull" || expr.op === "isUndef") {
          return { bindings: a.bindings, doc: raw(`(TsLean.Unknown.${expr.op} ${arg(a.doc)})`) }
        }
      }
      // `typeof x` of a union of primitive members is its constructor's tag (`Sum_X.tsTypeof`, T-P6-08): the value of
      // `typeof x` itself, and `typeof x === "…"` a comparison of it with the literal.
      if (expr.op === "typeof") {
        const tag = typeofTerm(held, arg(a.doc), ctx)
        if (tag !== undefined && expr.value === null) return { bindings: a.bindings, doc: raw(tag) }
        // Of the type the operand is held at: narrowed to one kind (`x: string | null`), a type predicate may have claimed it
        // falsely, and the value still has its own constructor (T-P6-179).
        if (tag !== undefined && typeofUnionOperand(held, ctx)) {
          return { bindings: a.bindings, doc: paren(binop("==", raw(tag), raw(jsStringTerm(String(expr.value))))) }
        }
      }
      // `Array.isArray(x)` of a union with an array member (`string | string[]`, T-P6-22): the member of tag `object`.
      if (expr.op === "isArray") {
        const test = unionIsArrayTerm(held, arg(a.doc), ctx)
        if (test !== undefined) return { bindings: a.bindings, doc: raw(test) }
      }
      // `x instanceof Date` (`tsir/0.17`, T-P6-57): decided by the operand's type, or the union's `Date` constructor.
      if (expr.op === "instanceof") {
        const test = instanceofDateTerm(held, arg(a.doc), ctx)
        return test === undefined ? refuse("TSL-E500", `\`instanceof ${String(expr.value)}\` on a \`${held.k}\` value that holds no \`Date\` has no emission`) : { bindings: a.bindings, doc: raw(test) }
      }
      // `typeof x === "…"` on a statically-typed operand is decided by the type the value is held at
      // (ECMA-262 §13.5.3): an option is its absent value's tag (`undefined`
      // for `undef`, `object` for `null`) when `none`, its payload's tag when
      // `some`. `null` and `undefined` therefore answer differently.
      // `isUndef` / `isNull` / `isArray` (`Array.isArray`, ECMA-262 §7.2.2) are decided the same way (T-P2-36): an
      // option's absent value is its own `undefined` or `null` and never an array, its payload answers when present.
      const decided =
        expr.op === "typeof" ? (typeof expr.value === "string" ? typeofDecision(held, expr.value, ctx) : undefined)
        : expr.op === "isUndef" || expr.op === "isNull" || expr.op === "isArray" ? typeTestDecision(expr.op, held, ctx)
        : undefined
      if (decided !== undefined) {
        if (decided === "none" || decided === "some") {
          const test = `(${arg(a.doc)}).isNone`
          return { bindings: a.bindings, doc: raw(decided === "none" ? test : `(!${test})`) }
        }
        return { bindings: a.bindings, doc: ident(decided ? "true" : "false") }
      }
      // A runtime type test the static type does not decide (an operand of an
      // opaque or library type, or an option of one) would need a dynamic
      // value representation the typed carriers do not have.
      return refuse("TSL-E500", `the type test \`${expr.op}${expr.value === null ? "" : ` ${JSON.stringify(expr.value)}`}\` on a \`${held.k}\` value is not decided by its static type`)
    }
    case "rel":
      return emitRel(expr, ctx)
    case "yieldStar":
      // Generator delegation inside an `Effect.gen` block (EL-COMP-011 §3, `effect.ts`, T-P5-03b); anywhere else it refuses.
      return emitYieldStar(expr, ctx)
    case "assumeCast": {
      // The cast is an ASSUMED input-domain fact: emit the value unchanged
      // and carry the assumption id as a comment marker on the binding.
      // The value keeps its meaning at the cast's type: its flow site converts it
      // (a variant record cast to its union takes the union's constructor,
      // T-P2-39), and an assertion of either kind (`x!`, `x as T`: one construct in
      // the model, CCR-EL-225) unwraps the `Option` it asserts away (`a[xs[0]!]`,
      // `a[xs[0] as number]` index with a `JsNum`; `none` is a model failure, the
      // ASSUMED fact violated; T-FLOW-05, T-FLOW-16).
      const a = emitExpr(expr.arg, ctx, { assumed: String(expr.assumption) })
      return { bindings: [...a.bindings, `-- assumeCast ${expr.assumption}`], doc: typedNone(a.doc, expr.type, ctx) }
    }
    default:
      return assertNever(expr, "TSIR expression")
  }
}

type RecordDecl = Extract<TsirTypeDecl, { readonly k: "record" }>

/** One source already emitted: the values of an explicit-property group (pure
 * terms, their bindings hoisted), or a spread value `term`, bound to `name` by a term-level `let`. */
type MergeItem =
  | { readonly k: "props"; readonly fields: ReadonlyMap<string, GivenField> }
  | { readonly k: "spread"; readonly name: string; readonly decl: RecordDecl; readonly value: TsirExpr; readonly term: string }

/** A field a literal gives, with the term of its value. */
interface GivenField {
  readonly name: string
  readonly value: TsirExpr
  readonly doc: LeanDoc
}

/** One source's contribution to one slot of a `spreadMerge`: an explicit property's value, or a spread record's field, whose
 * `read` is refused where the record does not hold it ({@link requireField}). */
type Supplier =
  | { readonly k: "props"; readonly doc: LeanDoc }
  | { readonly k: "spread"; readonly read: () => string; readonly source: RecordDecl["fields"][number] }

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
  if (target === undefined) throw new Error("ts-lean internal error: spreadMerge needs a record type (the front lowers an object literal only at a declared record type)")
  const type = tyOf(expr.type, ctx)

  const mergeTerm = (items: readonly MergeItem[], lets: readonly string[]): LeanDoc => {
    const assigns = target.fields.map((slot) => {
      // The sources that supply this slot, in source order.
      const suppliers = items.flatMap((item): readonly Supplier[] => {
        if (item.k === "props") {
          const f = item.fields.get(slot.name)
          return f === undefined ? [] : [{ k: "props", doc: f.doc }]
        }
        const source = item.decl.fields.find((f) => f.name === slot.name)
        return source === undefined ? [] : [{ k: "spread", read: () => { requireField(item.value, slot.name, ctx); return `${item.name}.${projName(slot.name)}` }, source }]
      })
      // The slot is decided by the LAST source that always supplies it (an explicit property, or a required key of a
      // spread record): everything before it is overwritten and never consulted (`{ ...opt, ...req }` is a
      // well-typed `{ p: number }`). Only the optional sources AFTER it refine the value, in order (T-OUT-08).
      let base = -1
      suppliers.forEach((s, i) => {
        if (s.k === "props" || !s.source.optional) base = i
      })
      let acc: string | undefined
      if (base >= 0) {
        const s = suppliers[base]!
        acc = s.k === "props" ? arg(s.doc) : spreadReadAt(s.read(), s.source, slot, ctx)
      }
      // Only optional spread keys remain after the base: each payload converts at the slot, and its `none` keeps
      // the value decided so far (T-FLOW-26).
      const refining = suppliers.slice(base + 1).filter((s): s is Extract<Supplier, { readonly k: "spread" }> => s.k === "spread")
      if (flatChains.enabled && refining.length >= FLAT_CHAIN_MIN && (acc !== undefined || slot.optional)) {
        // The last one present is the value, in a list and not one inside the other (T-P6-234).
        const items = refining.map((s) => spreadPresentAt(s.read(), s.source, slot, ctx)).reverse()
        if (slot.optional && acc !== undefined) items.push(acc)
        const found = `(_root_.List.findSome? (fun o => o) [${items.join(", ")}])`
        acc = slot.optional ? found : `(${found}.getD ${acc})`
      } else for (const s of refining) acc = spreadReadAt(s.read(), s.source, slot, ctx, acc)
      if (acc === undefined) {
        if (!slot.optional) throw new Error(`ts-lean internal error: spreadMerge required field ${slot.name} has no source (the checker rejects an object literal that misses a required property)`)
        acc = "none"
      }
      return { name: projName(slot.name), value: acc }
    })
    return raw(`(${lets.map((l) => `${l}; `).join("")}${recordTerm(assigns, type)})`)
  }

  const emitFrom = (sources: readonly ObjectSource[], done: readonly MergeItem[], doneLets: readonly string[]): Emission => {
    const bindings: string[] = []
    const items = [...done]
    const lets = [...doneLets]
    for (const [index, source] of sources.entries()) {
      if (source.k === "props") {
        const fields = new Map<string, GivenField>()
        for (const f of source.fields) {
          const e = emitExpr(f.value, ctx)
          pushAll(bindings, e.bindings)
          fields.set(f.name, { ...f, doc: e.doc })
        }
        items.push({ k: "props", fields })
      } else if (source.k === "spread") {
        const decl = recordDecl(source.value.type, ctx)
        if (decl === undefined && tupleOf(source.value.type, ctx) !== undefined) return refuse("TSL-E500", "the spread of a tuple into an object literal has no emission (a tuple is a product, not a record)")
        if (decl === undefined) throw new Error("ts-lean internal error: spreadMerge spread of a non-record (the front refuses a spread of anything but a declared record, TSL-E103/E104/E106/E216; a tuple is refused above)")
        const e = emitExpr(source.value, ctx, { lands: false })
        const term = arg(e.doc)
        pushAll(bindings, e.bindings)
        if (e.doc.k === "ident") {
          items.push({ k: "spread", name: render(e.doc), decl, value: source.value, term })
        } else if (flatChains.enabled && lets.length >= JOIN_RUN) {
          // Each `let` holds the ones after it: past this many, a source is read where it is used (T-P6-234). It is a pure term.
          items.push({ k: "spread", name: term, decl, value: source.value, term })
        } else {
          const name = ctx.names.fresh("spread")
          lets.push(`let ${name} := ${render(e.doc)}`)
          items.push({ k: "spread", name, decl, value: source.value, term })
        }
      } else {
        const test = emitExpr(source.test, ctx)
        pushAll(bindings, test.bindings)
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
    // A later source may replace the tag an earlier one gives, so the tag of the record is checked once every source has given its own.
    const checks = [...recordTags(expr.type, ctx)].flatMap(([name, tag]) => mergedTag(items, name, tag, ctx))
    return { bindings: [...bindings, ...checks], doc: mergeTerm(items, lets) }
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
      // By the value, as its kind is: the type may be a type predicate's claim (`x is ""`), false of the value (T-P6-191).
      return typeof type.value === "boolean" ? term : truthiness(term, { k: typeof type.value === "number" ? "num" : "str" }, ctx, aliases)
    case "num":
      return `(match ${term} with | TsLean.JsNum.int 0 => false | TsLean.JsNum.nan => false | _ => true)`
    case "str":
      // `t.units` needs the type of `t` before Lean elaborates what it postponed in it (`(o?.a ?? "")`, an untyped
      // projection, T-P6-187): a compound term is the argument of the projection function, which gives it the type.
      return term.startsWith("(") ? `(!(TsLean.JsString.units ${term}).isEmpty)` : `(!${term}.units.isEmpty)`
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
    case "opaque":
      // A `Date` is an object, so truthy, an invalid one too (T-P6-57); no other opaque value's truthiness is modelled.
      return isDateValueType(type) ? "true" : undefined
    case "option": {
      // A fresh binder (T-P2-116): a fixed `v` would capture a source `v` the arm's body mentions.
      const payload = ctx.names.fresh("present")
      const some = truthiness(payload, type.some, ctx, aliases)
      if (some === undefined) return undefined
      // `T | null | undefined` (`TsLean.Nilable`, T-P6-56): both nils are falsy, a present value as itself.
      // Either nil is falsy (ECMA-262 §7.1.2): the payload test of `val?`, an `Option.any` like the one-nil option's (T-P2-117).
      if (type.none === "both") return optionTest(`(TsLean.Nilable.val? ${term})`, payload, type.some, some, ctx)
      return optionTest(term, payload, type.some, some, ctx)
    }
    case "ref": {
      const decl = declsOf(ctx).get(type.decl)
      if (decl === undefined) return undefined
      if (decl.k === "record" || decl.k === "union") return "true"
      if (decl.k === "enum") return truthiness(term, { k: "str" }, ctx, aliases)
      if (decl.k === "typeofUnion") {
        // ToBoolean of the member the value holds (ECMA-262 §7.1.2), one arm per constructor.
        const tags = memberTags(decl, declsOf(ctx))
        const arms: string[] = []
        for (const [i, member] of decl.members.entries()) {
          const truth = truthiness("v", member, ctx, aliases)
          if (truth === undefined) return undefined
          arms.push(`| .${tags[i]} ${/(?<![\w'])v(?![\w'])/.test(truth) ? "v" : "_"} => ${truth}`)
        }
        // The `match` is applied, not bare (T-P6-187): the `Bool` comes from the head of the term, as `optionTest`'s does.
        // Lean postpones an untyped projection in `term` (`_root_.Option.map (fun o => o.a) o`, the chain of `i || !o?.a`)
        // and every `match` on a term that holds one: a bare `match` was then elaborated against the `Prop` of its `if`
        // (`Decidable (match …)` fails), also when `term` is the name of such a value. The arms name no source variable,
        // so the fixed binder captures none (a closed term's, `name-capture.test.ts`).
        return `((fun (x : ${tyOf(type, ctx)}) => match x with ${arms.join(" ")}) ${term})`
      }
      if (aliases.has(type.decl)) return undefined
      return truthiness(term, decl.target, ctx, new Set([...aliases, type.decl]))
    }
    default:
      return undefined
  }
}

/** The truthiness of the option `term`: `false` when it is absent, else `some` (the test of its payload, bound to the
 * fresh `payload`, T-P2-116). It is `_root_.Option.any`, an application whose `Bool` type comes from its head, never a
 * `match` (T-P2-117): a payload test that is a `match` itself (a number's) nested in the `some` arm of an outer `match`
 * was rejected by Lean as an `if` condition after a reassignment of the option (`q := some …` in a `do` block): the
 * `match` came back a `Bool` where the `if` expects a `Prop`, with no coercion inserted (`Application type mismatch`).
 *
 * The binder carries its type, `held`, when `some` reads it (T-P6-182). Untyped, Lean postpones a body that needs the
 * type (`payload.units`, a `match payload`) until it has seen `term`, and with it every term around: the `match` that
 * tests a value holding this one (`if ((s || i) || !b)`, `if (i ? j : !b)`, or either read back from a `const`) was then
 * elaborated against the `Prop` of its `if` and failed `Decidable (match …)`. A test that is a constant (an object is
 * always truthy) needs no type, and gets none: it also holds of a value Lean keeps at a wider type than the read's. */
function optionTest(term: string, payload: string, held: TsirType, some: string, ctx: DeclarationScope): string {
  const binder = some.includes(payload) ? `(${payload} : ${tyOf(held, ctx)})` : payload
  return `(_root_.Option.any (fun ${binder} => ${some}) ${term})`
}

/** A tested value (`if`, `? :`, a loop test, `!`) as a Lean `Bool`: itself
 * when it is one, else its `ToBoolean`; refused when the model has none. */
export function testDoc(doc: LeanDoc, type: TsirType, ctx: DeclarationScope): LeanDoc {
  if (isBoolType(type)) return doc
  const t = truthiness(arg(doc), type, ctx)
  return t === undefined ? refuse("TSL-E500", `the truthiness of a \`${type.k}\` value is not decided by its static type`) : raw(t)
}

/** A condition (`if`, a loop test, `? :`, the operand of `!`, an operand of such a condition), read only for its
 * truthiness, as a Lean `Bool` emission (T-P6-50). It is {@link testDoc} of the emitted value, except for a `&&` / `||`
 * over operands that are not both booleans whose VALUE has no emission (the operands have no single Lean carrier,
 * `n && b`, refused TSL-E500): ToBoolean of `a && b` is `ToBoolean(a) && ToBoolean(b)`, and of `a || b`
 * `ToBoolean(a) || ToBoolean(b)` (ECMA-262 §13.13.1), with `b` evaluated only when `a` does not decide (`boolLogic`), so
 * no carrier of the value is needed: each operand is a condition itself, taken at its own type (not converted to the
 * expression's). A value form that emits is kept as it is (the output of every function that emitted before is
 * unchanged); a read of the value itself (a binding, a return, an argument) never comes here and stays refused. */
export function emitTest(expr: TsirExpr, ctx: DeclarationScope, override: ConversionOverride = {}): Emission {
  return conditionOf(expr, ctx, override, true)
}

/** {@link emitTest} of `expr`; `outer` when the test is the condition of the consumer itself (an `if`, `? :`, a loop
 * test, `!`), not an operand of the condition form. */
function conditionOf(expr: TsirExpr, ctx: DeclarationScope, override: ConversionOverride, outer: boolean): Emission {
  const asValue = (): Emission => {
    const e = emitOperand(expr, ctx, { ...override, held: true })
    const test = testDoc(e.doc, heldType(expr, ctx), ctx)
    // An identifier is a name the value's own bindings bind by `←` (a source variable is emitted `raw`): a fallible
    // `&&` / `||` VALUE over a union (`let and_N ← if …`) may get its type from Lean only after the condition is
    // elaborated, and a statement or term `if` then elaborates the bare `match` of its truthiness against `Prop` and
    // fails `Decidable (match and_N …)` (T-P6-61). The ascription keeps it the `Bool` it is, as the condition form's left
    // operand (T-P6-50 F1). An operand of the condition form is a `Bool` argument of `&&` / `||` or of `pure`, or is
    // ascribed there (`boolLogic`), so its text is unchanged; a pure value is a term, and its text is unchanged too.
    const bound = outer && e.doc.k === "ident" && !isBoolType(expr.type)
    return { bindings: e.bindings, doc: bound ? raw(`(${render(test)} : Bool)`) : test }
  }
  if (expr.k !== "logic" || expr.op === "nullish") return asValue()
  // Only the truthiness of a `&&` / `||` over a narrowed option of a union (`x || y`, T-P6-92) is read: the condition form,
  // each operand tested where it is held, needs no narrowing of the payload (`narrowedPayload`, a fallible binding).
  if (!testsHeldUnion(expr, ctx)) {
    try {
      return asValue()
    } catch (error) {
      if (!(error instanceof TranslatorRefusal && error.code === "TSL-E500")) throw error
    }
  }
  const l = conditionOf(expr.l, ctx, { to: expr.l.type }, false)
  const r = conditionOf(expr.r, ctx, { to: expr.r.type }, false)
  // A fallible right operand puts the left test in a term-mode `if` (`boolLogic`'s `conditionalBinding`), where Lean
  // elaborates a bare `match` (a number's or a union's truthiness) against `Prop` and fails `Decidable (match …)`: the
  // ascription keeps it the `Bool` it is (review F1). An `&&` / `||` of two terms needs none (its arguments are `Bool`).
  const left: Emission = r.bindings.length === 0 ? l : { bindings: l.bindings, doc: raw(`(${render(l.doc)} : Bool)`) }
  return boolLogic(expr.op, left, r, ctx)
}

/** The type at which the Lean value of the read `expr` is held (T-P6-92). It is `expr.type`, except for a read of an
 * option of a union of primitive members (or with a `Date`) whose payload the checker narrowed (`x: string | Date | null`
 * after `if (x instanceof Date) return`, read at `string | null`): Lean does not follow the narrowing and the read keeps
 * the option of the DECLARED union (`narrow` extracts a member only from a present value), so the payload is tested as
 * that union, one arm per member. ToBoolean is a function of the value alone (ECMA-262 §7.1.2), so the answer is the
 * narrowed read's. Which nils the option holds is still the read's (`narrow` has already removed a nil the checker did). */
function heldType(expr: TsirExpr, ctx: DeclarationScope): TsirType {
  // No place is read: a node the translator synthesises, which carries no recorded type, included.
  const stored = storedType(expr, ctx)
  if (stored === undefined) return expr.type
  const types = declResolver(declsOf(ctx))
  const place = ofHeldKind(expr, ctx)
  const read = types.resolve(place.type)
  if (read.k !== "option") return place.type
  const at = types.resolve(stored)
  const payload = at.k === "option" ? at.some : at
  return typeofNarrowing(payload, read.some, declsOf(ctx), ctx.lean) === undefined ? place.type : { ...read, some: payload }
}

/** The VALUE of a read held at a wider option than its type (T-P6-97, T-P6-140): `return x` of an
 * `x: string | Date | null` after `if (x instanceof Date) return`, or of a `u: U | undefined` of a tagged union after
 * `if (u?._tag === "B") return`. An absent value stays absent, each nil its own, and a present one is narrowed as a present
 * read is ({@link presentNarrowing}: the kinds, or the variant through the declared union's `tsAs_<tag>`), a wrong
 * narrowing a model failure, never a wrong value. Any other read is as emitted.
 *
 * `held`: the consumer tests the option where it is ({@link ConversionOverride.held}), so its payload is not narrowed. A read
 * narrowed to a nil is checked whatever reads it (T-P6-191): a test of it (`x ? …`, `x === null`, `typeof x`) is decided by
 * the nil's type, and a present value that a written type predicate claims is the nil would get the nil's answer. */
function narrowedPayload(expr: TsirExpr, read: Emission, held: boolean, ctx: DeclarationScope): Emission {
  // No place is read: a node the translator synthesises, which carries no recorded type, included.
  const stored = storedType(expr, ctx)
  if (stored === undefined) return read
  const to = declResolver(declsOf(ctx)).resolve(expr.type)
  const base = expr.k === "var" ? ctx.lean.local(String(expr.ref)) : expr.k === "field" ? expr.name : "elem"
  if (to.k === "null" || to.k === "undef") return narrowedNil(expr, stored, read, to.k, base, ctx)
  if (held || to.k !== "option") return read
  const narrow = presentNarrowing({ ...expr, type: to.some }, "kind", ctx)
  return narrow === undefined ? read : optionOfNarrowed(read, narrow, to.none === "both", base, ctx)
}

/** The VALUE of a read at a nil type (`if (y !== null) …; return y`, T-P6-133), `stored` the declared type of its place: the
 * nil's own `()`. The place still holds the option it is declared at, or the read makes one (an array element, a field
 * behind `?.`: absent is `undefined`), so a present value, or the other nil of a `T | null | undefined`, is a model
 * failure, never a wrong value. A local or a constant is matched at its declared type: one only ever given a nil
 * (`let y: number | null = null`) has no other text that names its payload. */
function narrowedNil(expr: TsirExpr, stored: TsirType, read: Emission, nil: NilKind, base: string, ctx: DeclarationScope): Emission {
  const at = declResolver(declsOf(ctx)).resolve(stored)
  // The carrier's own nil is already extracted (`narrow`, `carrierAt`).
  if (isUnknownType(at)) return read
  // A place declared at the nil: also an element of an `undefined[]`, there or not.
  if (isNilType(at)) return { bindings: read.bindings, doc: raw("()") }
  const bound = bindMonadic(`${base}_nil`, "", ctx)
  const subject = expr.k === "var" ? `(${render(read.doc)} : ${tyOf(at, ctx)})` : render(read.doc)
  const pattern = at.k === "option" && at.none === "both" ? `TsLean.Nilable.${nil}` : "none"
  return {
    bindings: [...read.bindings, `${bound.binding}match ${subject} with`, `  | ${pattern} => pure ()`, `  | _ => ${NARROW_FAIL}`],
    doc: ident(bound.name),
  }
}

/** A container whose type a written type predicate changed inside (T-P6-197): `xs: readonly (string | null)[]` after
 * `xs.every(isNull)` or `allNull(xs)` is read at `null[]`, a record at `{ v: null }`, a tuple, a map or a function the same way.
 * The Lean value keeps the declared contents, and every later read of one (the local of a `for…of`, a destructured member, a
 * callback's parameter) is decided by the type claimed. So the contents are taken to the claimed type once, where the container
 * itself is read, as a `filter` by a predicate takes its elements ({@link elementNarrowing}): a false claim is a model failure.
 * `held` is the type of the Lean value as read. `undefined` when the claim changes no Lean type.
 *
 * A record that only gains fields (`b is Box & { extra: string }`) is as it is: no field it holds is claimed to be another. A use of
 * one it does not hold is refused where it is made ({@link heldRecord}). A container claimed to be of another kind of value has no
 * narrowing: a read of the value is refused ({@link claimsAnotherKind}). */
function claimedContainer(expr: TsirExpr, ctx: DeclarationScope): { readonly held: TsirType; readonly narrow: (read: Emission) => Emission } | undefined {
  const stored = storedValue(expr, ctx) ?? claimedFunction(expr, ctx)
  if (stored === undefined) return undefined
  const types = declResolver(declsOf(ctx))
  const at = types.resolve(stored)
  const to = types.resolve(expr.type)
  const claimed = to.k === "option" ? types.resolve(to.some) : to
  // A library value of one type (`Effect<S>`) claimed with other type arguments; a guard of the library narrows it to another type.
  const library = at.k === "lib" && claimed.k === "lib" && at.model === claimed.model
  const held = to.k === "option" ? { ...to, some: stored } : stored
  if (claimsAnotherKind(at, claimed, ctx)) return { held, narrow: () => refuseKind(at, claimed, ctx) }
  if ((!library && (!isContainer(at, ctx) || !isContainer(claimed, ctx))) || sameHeldType(at, claimed, ctx)) return undefined
  if (keepsFields(at, claimed, declsOf(ctx), (own, read) => sameHeldType(own, read, ctx))) return undefined
  return { held, narrow: (read) => claimedRead(expr, read, at, ctx) }
}

/** `read`, the value of `expr` held at the present type `at`, taken to the type `expr` has ({@link elementNarrowing}). */
function claimedRead(expr: TsirExpr, read: Emission, at: TsirType, ctx: DeclarationScope): Emission {
  const to = declResolver(declsOf(ctx)).resolve(expr.type)
  const base = expr.k === "var" ? ctx.lean.local(String(expr.ref)) : expr.k === "field" ? expr.name : "elem"
  const step = elementNarrowing(at, presentType(to, ctx), ctx)!
  const narrowed = (present: string): Emission => {
    const bound = bindMonadic(`${base}_claimed`, step(present), ctx)
    return { bindings: [bound.binding], doc: ident(bound.name) }
  }
  if (to.k === "option") return optionOfNarrowed(read, narrowed, to.none === "both", base, ctx)
  const whole = narrowed(arg(read.doc))
  return { bindings: [...read.bindings, ...whole.bindings], doc: whole.doc }
}

/** Is `claimed` another kind of value than the one a place holds at the present type `held` (T-P6-251)? A type predicate asks only that the
 * type it claims is assignable to the one of its parameter, and `{ length: number }` takes a text, a list and a function. The Lean value
 * is still the one that is stored, and the model has no narrowing to another kind: a read of the value is refused
 * ({@link claimedContainer}), and a test of its kind (`typeof`, `Array.isArray`, its truthiness) answers for the value that is there
 * ({@link ofHeldKind}). A nil is no kind of its own ({@link narrowedNil}). What is claimed of a record or a variant is another record
 * ({@link heldRecord}), and a union of kinds is narrowed to a kind it has, or claimed to be another union ({@link claimsUnion}). */
function claimsAnotherKind(held: TsirType, claimed: TsirType, ctx: DeclarationScope): boolean {
  if (isNilType(claimed)) return false
  const decls = declsOf(ctx)
  if (typeofUnionOf(held, decls) !== undefined) return typeofUnionOf(claimed, decls) === undefined && typeofNarrowing(held, claimed, decls, ctx.lean) === undefined
  const kind = valueKind(held, ctx)
  return kind !== undefined && kind !== valueKind(claimed, ctx)
}

/** The Lean type of a value the model does not see into: `{}`, and a value of a library that has no carrier of its own. */
const UNINTERPRETED = "TsLean.TslValue"

/** The kind of a value whose type a claim can take to another kind ({@link claimsAnotherKind}): a container of the model; a record, the one
 * of a tagged union included; and a value of a library type or an opaque one, by its carrier. That is the one of its own model (a `Date`,
 * an `Effect`, whatever its type arguments), or the one all others share, `{}` included: a guard that narrows between two of those leaves
 * the value as it is. `undefined` for a type of any other value: a primitive, a union of kinds, and the carrier of `unknown`, which is
 * inspected at run time. */
function valueKind(type: TsirType, ctx: DeclarationScope): string | undefined {
  if (type.k === "array" || type.k === "tuple" || type.k === "set" || type.k === "map" || type.k === "fn") return type.k
  if (type.k === "lib" || (type.k === "opaque" && !isUnknownType(type))) return tyOf(type, ctx) === UNINTERPRETED ? UNINTERPRETED : typeName(type, ctx)
  return recordsOf(type, declsOf(ctx)).length > 0 ? "record" : undefined
}

/** Refuses a read, at `claimed`, of a value stored at `held` ({@link claimsAnotherKind}). */
function refuseKind(held: TsirType, claimed: TsirType, ctx: DeclarationScope): never {
  return refuse("TSL-E500", `a value stored as a \`${typeName(held, ctx)}\` that a type predicate or a test takes to a type the model has no narrowing to (\`${typeName(claimed, ctx)}\`) has no emission: it is still the value that is stored`)
}

/** A type that holds other values: an array, a set, a map, a tuple, a function or a record. */
function isContainer(type: TsirType, ctx: DeclarationScope): boolean {
  return ["array", "set", "map", "tuple", "fn"].includes(type.k) || recordOf(type, declsOf(ctx)) !== undefined
}

/** Is a Lean value of the one type a value of the other, called in the same way ({@link sameCalls})? */
function sameLeanType(a: TsirType, b: TsirType, ctx: DeclarationScope): boolean {
  const key = leanKey(a, ctx)
  return key !== undefined && key === leanKey(b, ctx) && sameCalls(a, b, ctx)
}

/** {@link sameLeanType} by the text of the types. */
function sameTypeText(a: TsirType, b: TsirType, ctx: DeclarationScope): boolean {
  return tyOf(a, ctx) === tyOf(b, ctx) && sameCalls(a, b, ctx)
}

/** Are the functions inside two types of one Lean type called in the same way (T-P6-255)? One that takes a rest list and one that takes a
 * list have the same Lean type, and the callers of the one hand it their arguments one by one, those of the other in one list. */
function sameCalls(a: TsirType, b: TsirType, ctx: DeclarationScope): boolean {
  return restMarks(a, ctx) === restMarks(b, ctx)
}

/** The type the function of the module that `expr` names is declared with, where it is read at one called in another way: a type
 * predicate claims it, or the constant the function initialises has a type of its own (`const f: (...xs: number[]) => number = (x) => …`).
 * `undefined` for any other expression. */
function claimedFunction(expr: TsirExpr, ctx: DeclarationScope): TsirType | undefined {
  const declared = expr.k === "var" ? ctx.program.declaration(String(expr.ref)) : undefined
  if (declared?.kind !== "function") return undefined
  const type = functionType(declared.node)
  return sameCalls(type, expr.type, ctx) ? undefined : type
}

/** Is a Lean value of `held` one of `claimed` as it is: the same Lean type, and no tag that only `claimed` says ({@link claimsTag})? */
function sameHeldType(held: TsirType, claimed: TsirType, ctx: DeclarationScope): boolean {
  return sameLeanType(held, claimed, ctx) && !claimsTag(held, claimed, ctx)
}

/** The tags the type of a record says and a reader takes from it, not from the Lean value: the one of a variant, which its Lean
 * record leaves out, and a literal field some union is told apart by, which decides the constructor the record takes there
 * (`convert.ts#tagOfRecord`). By field name. */
export function recordTags(type: TsirType, ctx: Pick<DeclarationScope, "program">): ReadonlyMap<string, TsirTag> {
  const decls = declsOf(ctx)
  const record = recordOf(type, decls)
  const own = record === undefined ? undefined : variantOf({ k: "ref", decl: record.id }, decls)
  const tags = new Map<string, TsirTag>(own === undefined ? [] : [[own.union.tagField, own.tag]])
  for (const f of record?.fields ?? []) {
    const tag = heldTag({ k: "ref", decl: record!.id }, f.name, decls)
    if (tag !== undefined && [...decls.values()].some((d) => d.k === "union" && d.tagField === f.name && d.variants.some((v) => v.tag === tag))) tags.set(f.name, tag)
  }
  return tags
}

/** The {@link recordTags} of the record `claimed` that the record `held` does not say: a type predicate claims them. */
function claimedTags(held: TsirType, claimed: TsirType, ctx: DeclarationScope): ReadonlyMap<string, TsirTag> {
  const own = recordTags(held, ctx)
  return new Map([...recordTags(claimed, ctx)].filter(([name, tag]) => own.get(name) !== tag))
}

/** Does `claimed` say a tag of a record, at any depth, that `held` does not (T-P6-223)? The Lean value cannot tell the two apart, and a
 * reader of `claimed` answers with the tag: `{ v }[]` claimed to be a list of a variant `{ _tag: "A", v }`. A type stands for the
 * records its value can be ({@link landingRecords}): the variants of a tagged union, the record member of a union of kinds
 * (`boolean | { _tag: "A", v }`). A function is given its arguments at the parameters claimed and reads them at its own, so there it is
 * its own that must say no more. `open` holds the pairs of records being compared: one met again is recursive, and answered where it was
 * first met. */
function claimsTag(held: TsirType, claimed: TsirType, ctx: DeclarationScope, open: readonly string[] = []): boolean {
  if (held === claimed) return false
  const [a, b] = [presentType(held, ctx), presentType(claimed, ctx)]
  const inside = (x: TsirType | undefined, y: TsirType | undefined): boolean => x !== undefined && y !== undefined && claimsTag(x, y, ctx, open)
  if (a.k === "array" && b.k === "array") return inside(a.elem, b.elem)
  if (a.k === "map" && b.k === "map") return inside(a.value, b.value)
  if (a.k === "tuple" && b.k === "tuple") return a.elems.some((elem, i) => inside(elem, b.elems[i]))
  if (a.k === "lib" && b.k === "lib") return a.args.some((arg, i) => inside(arg, b.args[i]))
  if (a.k === "fn" && b.k === "fn") return inside(a.result, b.result) || Array.from({ length: Math.max(a.params.length, b.params.length) }).some((_, i) => inside(parameterAt(b, i, ctx), parameterAt(a, i, ctx)))
  const [from, into] = [landingRecords(a, ctx), landingRecords(b, ctx)]
  // Two variants of another tag are no pair: a value of the one never lands as the other.
  const apart = (x: TsirType, y: TsirType): boolean => {
    const tags = recordTags(y, ctx)
    return [...recordTags(x, ctx)].some(([name, tag]) => tags.has(name) && tags.get(name) !== tag)
  }
  return from.some((x) => into.some((y) => !apart(x, y) && claimsRecordTag(x, y, ctx, open)))
}

/** {@link claimsTag} of two records: a tag of the record itself, or one inside a field both have. */
function claimsRecordTag(held: TsirType, claimed: TsirType, ctx: DeclarationScope, open: readonly string[]): boolean {
  const [from, into] = [recordOf(held, declsOf(ctx))!, recordOf(claimed, declsOf(ctx))!]
  const pair = `${from.id} ${into.id}`
  if (from.id === into.id || open.includes(pair)) return false
  return claimedTags(held, claimed, ctx).size > 0 || into.fields.some((f) => {
    const own = from.fields.find((g) => g.name === f.name)
    return own !== undefined && claimsTag(fieldValueType(own), fieldValueType(f), ctx, [...open, pair])
  })
}

/** The type of the argument `i` of a call of the function type `fn`: an element of its rest list from there on. */
function parameterAt(fn: Extract<TsirType, { readonly k: "fn" }>, i: number, ctx: DeclarationScope): TsirType | undefined {
  if (fn.rest !== true || i < fn.params.length - 1) return fn.params[i]
  const list = presentType(fn.params.at(-1)!, ctx)
  return list.k === "array" ? list.elem : undefined
}

/** The type a value of `own` is taken to, its tags checked ({@link claimedRead}) before it lands at `landing`, a place that says a tag
 * `own` does not: what `landing` is, or its record for a value that is one (`s as boolean | A`). */
function assertedType(own: TsirType, landing: TsirType, ctx: DeclarationScope): TsirType {
  const [present, at] = [presentType(own, ctx), presentType(landing, ctx)]
  return ofPresent(own, recordMember(at, present, ctx) ?? at, ctx)
}

/** The record the value of `expr`, which a spread copies, is stored as, whatever a type predicate or a cast claims it is. */
const storedRecord = (expr: TsirExpr, ctx: DeclarationScope): TsirType => heldRecord(expr, ctx) ?? presentType(expr.type, ctx)

/** `value`, a record stored as `held`, after a check of each tag among `names` that `claimed`, the type of the record it is copied into,
 * says and `held` does not. The field is there ({@link requireField}). */
function checkedTags(value: Emission, held: TsirType, claimed: TsirType, names: readonly string[], ctx: DeclarationScope): Emission {
  const tags = [...claimedTags(held, claimed, ctx)].filter(([name]) => names.includes(name))
  return { bindings: [...value.bindings, ...tags.flatMap(([name, tag]) => tagCheck(arg(value.doc), held, name, tag, ctx))], doc: value.doc }
}

/** The lines that check the tag `tag` a type predicate claims the record `record`, stored as `held`, has in its field `name`: any other
 * value there is a model failure. A tag `held` itself says is another one, or has no field: refused. */
function tagCheck(record: string, held: TsirType, name: string, tag: TsirTag, ctx: DeclarationScope): readonly string[] {
  const own = fieldTypeOf(held, name, ctx)
  if (own === undefined) return refuseField(name, held, ctx)
  return valueCheck(`${record}.${projName(name)}`, elementNarrowing(own, kindOfTag(tag), ctx), tag, ctx)
}

/** The lines that check that the value `value`, a text or a boolean, or what `step` takes from it, is the tag `tag`: any other value is a
 * model failure. */
function valueCheck(value: string, step: NarrowingStep | undefined, tag: TsirTag, ctx: DeclarationScope): readonly string[] {
  if (step === undefined) return [`if ${value} != ${tagTerm(tag)} then ${NARROW_FAIL}`]
  const bound = bindMonadic("tag", step(value), ctx)
  return [bound.binding, `if ${bound.name} != ${tagTerm(tag)} then ${NARROW_FAIL}`]
}

/** The type of the kind of value the tag `tag` is. */
const kindOfTag = (tag: TsirTag): TsirType => (typeof tag === "string" ? { k: "str" } : { k: "bool" })

/** The lines that check each tag of the record type `made` ({@link recordTags}) that `fields`, written in the literal that makes it, give
 * (T-P6-243). A reader of the record answers with the tag, so the value is compared with it where the record is made, and a record of
 * a type has the tags of the type: what {@link claimsTag} goes by. The type of the value is no answer: a cast, or a type predicate,
 * may have claimed it of the value here or where the value comes from. A tag that is written ({@link writesTag}) is not compared. */
function givenTags(fields: readonly GivenField[], made: TsirType, ctx: DeclarationScope): readonly string[] {
  const tags = recordTags(made, ctx)
  return fields.flatMap(({ name, value, doc }) => {
    const tag = tags.get(name)
    return tag === undefined || writesTag(value, tag, ctx) ? [] : valueCheck(arg(doc), undefined, tag, ctx)
  })
}

/** The lines that check the tag `tag` an assignment of `value`, the term `doc`, gives the record that `place` is a field of
 * ({@link givenTags}). */
export function assignedTag(place: Place, value: TsirExpr, doc: LeanDoc, ctx: DeclarationScope): readonly string[] {
  const tag = tagOfPlace(place, ctx)
  return tag === undefined || writesTag(value, tag, ctx) ? [] : valueCheck(arg(doc), undefined, tag, ctx)
}

/** The tag an assignment to `place` gives the record it is a field of; `undefined` for any other place. The reference run of a constant
 * (`model-run.ts`) judges the value assigned by it. */
export function tagOfPlace(place: Place, ctx: DeclarationScope): TsirTag | undefined {
  if (place.k !== "field") return undefined
  const made = placeType(place.base, ctx)
  return made === undefined ? undefined : recordTags(made, ctx).get(place.name)
}

/** Is `place` the tag of a variant, which its Lean record leaves out? */
export function isVariantTag(place: Place, ctx: DeclarationScope): boolean {
  if (place.k !== "field") return false
  const made = placeType(place.base, ctx)
  return made !== undefined && variantOf(made, declsOf(ctx))?.union.tagField === place.name
}

/** The type the present value of `place` is held at; `undefined` below an array element, which no assignment is made through. */
function placeType(place: Place, ctx: DeclarationScope): TsirType | undefined {
  if (place.k === "index") return undefined
  const held = place.k === "local" ? localType(String(place.local), ctx) : fieldTypeOf(placeType(place.base, ctx) ?? { k: "void" }, place.name, ctx)
  return held === undefined ? undefined : presentType(held, ctx)
}

/** Is the value of `expr` the literal `tag`, by what is written and not by its type: the literal itself, a constant or a `const` it
 * initialises, or a conditional, an `&&`, `||`, `??` or a cast of such values? `judged` holds the answer for each name met so far. A name
 * met again inside its own initialiser (two modules that import a constant from each other) writes no literal. */
function writesTag(expr: TsirExpr, tag: TsirTag, ctx: DeclarationScope, judged = new Map<string, boolean>()): boolean {
  if (expr.k === "lit") return expr.value === tag
  if (expr.k !== "var") return valueBranches(expr)?.every((branch) => writesTag(branch, tag, ctx, judged)) === true
  const id = String(expr.ref)
  const known = judged.get(id)
  if (known !== undefined) return known
  judged.set(id, false)
  const init = initialiserOf(id, ctx)
  const writes = init !== undefined && writesTag(init, tag, ctx, judged)
  judged.set(id, writes)
  return writes
}

/** What the module constant or the `const` local `id` is initialised with. */
function initialiserOf(id: string, ctx: DeclarationScope): TsirExpr | undefined {
  if (id.startsWith("l:")) return constLocals(ctx.names.source).get(id)
  const declaration = ctx.program.declaration(id)
  return declaration?.kind === "constant" ? declaration.node.value : undefined
}

const constLocalIndex = new WeakMap<TsirFunction | TsirConst, ReadonlyMap<string, TsirExpr>>()

/** What each `const` local of the declaration `source` is initialised with, by its id. */
function constLocals(source: TsirFunction | TsirConst): ReadonlyMap<string, TsirExpr> {
  const known = constLocalIndex.get(source)
  if (known !== undefined) return known
  const inits = new Map<string, TsirExpr>()
  const visitor = { stmt: (s: TsirStmt): void => { if (s.k === "let" && !s.mutable && s.init !== null) inits.set(String(s.id), s.init) } }
  if ("body" in source) walkStmts(source.body, visitor)
  else walkExpr(source.value, visitor)
  constLocalIndex.set(source, inits)
  return inits
}

/** A tag as a merge gives it to its record: the tag itself, or a term, `monadic` where it takes the value out of a union of kinds or of an
 * option. */
type MergedTag = "tag" | { readonly text: string; readonly monadic: boolean }

/** A source of a merge that has the field of a tag: the value given for it, or the record the spread value is stored as, with its own
 * field, `undefined` where only a type predicate or a cast says that the record has one. */
type TagGiver =
  | { readonly k: "props"; readonly given: GivenField }
  | { readonly k: "spread"; readonly term: string; readonly held: TsirType; readonly own: RecordDecl["fields"][number] | undefined }

/** The lines that check the tag `tag` a merge of `items` gives its record in the field `name`: the last source that has the field gives
 * it, an optional field only where it is present (T-P6-243). A source before one that always gives it is not looked at: its tag is
 * replaced. */
function mergedTag(items: readonly MergeItem[], name: string, tag: TsirTag, ctx: DeclarationScope): readonly string[] {
  const givers = items.flatMap((item): readonly TagGiver[] => {
    if (item.k === "props") {
      const given = item.fields.get(name)
      return given === undefined ? [] : [{ k: "props", given }]
    }
    if (!fieldNames(item.value.type, ctx).has(name)) return []
    const held = storedRecord(item.value, ctx)
    const own = recordOf(held, declsOf(ctx))?.fields.find((f) => f.name === name)
    return [{ k: "spread", term: item.term, held, own }]
  })
  let merged: MergedTag | undefined
  for (const giver of givers.slice(Math.max(0, givers.findLastIndex((g) => g.k === "props" || g.own?.optional !== true)))) {
    if (giver.k === "props") {
      merged = writesTag(giver.given.value, tag, ctx) ? "tag" : { text: arg(giver.given.doc), monadic: false }
      continue
    }
    const { held, own } = giver
    if (recordTags(held, ctx).get(name) === tag) {
      merged = "tag"
      continue
    }
    if (own === undefined) return refuseField(name, held, ctx)
    const read = `${giver.term}.${projName(name)}`
    const step = elementNarrowing(own.optional ? presentType(fieldValueType(own), ctx) : fieldValueType(own), kindOfTag(tag), ctx)
    if (!own.optional) {
      merged = step === undefined ? { text: read, monadic: false } : { text: step(read), monadic: true }
      continue
    }
    const payload = ctx.names.fresh("present")
    const before = merged === undefined ? { text: NARROW_FAIL, monadic: true } : merged === "tag" ? { text: tagTerm(tag), monadic: false } : merged
    const monadic = step !== undefined || before.monadic
    const lifted = (part: { readonly text: string; readonly monadic: boolean }): string => (monadic && !part.monadic ? `pure ${part.text}` : part.text)
    const present = lifted({ text: step === undefined ? payload : step(payload), monadic: step !== undefined })
    merged = { text: `(match ${read} with | some ${payload} => ${present} | none => ${lifted(before)})`, monadic }
  }
  if (merged === undefined) throw new Error(`ts-lean internal error: no source of the merge gives its tag ${name} (the checker rejects an object literal that misses a required property)`)
  if (merged === "tag") return []
  const { text, monadic } = merged
  return valueCheck(text, monadic ? (value) => value : undefined, tag, ctx)
}

/** Does the emission check that the result of `call` is of the type the call has ({@link claimedResult})? The reference run of a constant
 * (`model-run.ts`) judges the result there, and nowhere else (T-P6-232). */
export const checksResult = (call: Extract<TsirExpr, { readonly k: "call" }>, ctx: DeclarationScope): boolean => claimedResult(call, ctx) !== undefined

/** The step from the result of the function value `call` applies to the type the call has: another one only where a type predicate
 * claimed it of the function (`f is () => null`, T-P6-197). `undefined` where the result is taken as it is, whatever it is: a function
 * value of a declared result `void` may give one. */
function claimedResult(call: Extract<TsirExpr, { readonly k: "call" }>, ctx: DeclarationScope): NarrowingStep | undefined {
  const declared = localType(String(call.callee), ctx)
  const fn = declared === undefined ? undefined : presentType(declared, ctx)
  return fn?.k === "fn" ? elementNarrowing(fn.result, call.type, ctx) : undefined
}

/** The present value's type of `type`, aliases followed. */
function presentType(type: TsirType, ctx: DeclarationScope): TsirType {
  return present(type, declsOf(ctx))
}

/** `type` with the present value's type `some`, its nils kept. */
function ofPresent(type: TsirType, some: TsirType, ctx: DeclarationScope): TsirType {
  const at = declResolver(declsOf(ctx)).resolve(type)
  return at.k === "option" ? { ...at, some } : some
}

/** The names a value of `type` answers a field read for ({@link namesOf}). */
function fieldNames(type: TsirType, ctx: DeclarationScope): ReadonlySet<string> {
  return namesOf(type, declsOf(ctx))
}

/** The records a record that lands at the present type `at` can become: itself, a variant of a tagged union, or a member of a union
 * of kinds (`boolean | B`). */
function landingRecords(at: TsirType, ctx: DeclarationScope): readonly TsirType[] {
  const members = typeofUnionOf(at, declsOf(ctx))?.members ?? [at]
  return members.flatMap((m) => recordsOf(presentType(m, ctx), declsOf(ctx)).map((r): TsirType => ({ k: "ref", decl: r.id })))
}

/** The record the Lean value is where a type predicate claims the present value is more (T-P6-223): `B` for `b: B` after
 * `b is B & { z: number }`, or after `b is U` with a tagged union `U` of records. The predicate adds a field to the type and none to
 * the value, and a value that does own it had none at its declared type either. So one rule decides every use: a field the record
 * does not declare is not there ({@link requireField}), a value that lands where one is declared has no emission
 * ({@link checkHeldRecord}), and a name given to the value holds this record ({@link namedType}).
 *
 * A place holds the record its declared type names. A conditional, `&&`, `||`, `??` and a cast hold what their branches hold
 * ({@link valueBranches}), which is then one record: refused otherwise. `undefined` for a value that is the record its type names, and for one whose claim changes a field
 * it does have, which is checked where it is read ({@link claimedContainer}). */
function heldRecord(expr: TsirExpr, ctx: DeclarationScope): TsirType | undefined {
  const claimed = presentType(expr.type, ctx)
  if (recordsOf(claimed, declsOf(ctx)).length === 0) return undefined
  const branches = valueBranches(expr)
  if (branches === undefined) return claimedRecord(storedValue(expr, ctx), claimed, ctx)
  // A branch of another type is converted to this one, so it is the record.
  const claims = branches.filter((b) => !isNilType(b.type)).map((b) => (sameLeanType(presentType(b.type, ctx), claimed, ctx) ? { record: heldRecord(b, ctx), own: presentType(b.type, ctx) } : { record: undefined, own: claimed }))
  const record = claims.find((c) => c.record !== undefined)?.record
  if (record === undefined) return undefined
  // The one that says no tag another branch does not hold.
  const held = claims.map((c) => c.record ?? c.own)
  const common = held.find((h) => held.every((other) => sameHeldType(other, h, ctx)))
  if (common !== undefined) return common
  return refuse("TSL-E500", `a value that is a \`${recordOf(record, declsOf(ctx))!.name}\` in one branch and another record in the other has no emission: a type predicate claims that the first has the fields of the second`)
}

/** `stored`, the declared type of a place, when it is a record and `claimed`, the type the place is read at, is another with every
 * field they share as it is, or a tagged union ({@link heldRecord}). */
function claimedRecord(stored: TsirType | undefined, claimed: TsirType, ctx: DeclarationScope): TsirType | undefined {
  if (stored === undefined || recordOf(stored, declsOf(ctx)) === undefined) return undefined
  if (recordOf(claimed, declsOf(ctx)) !== undefined && !keepsFields(stored, claimed, declsOf(ctx), (own, read) => sameHeldType(own, read, ctx))) return undefined
  return sameHeldType(stored, claimed, ctx) ? undefined : stored
}

/** The declared type of the present value of the place `expr` reads ({@link presentStored}): of a place that holds a union of kinds
 * (`x: boolean | B`) and is read at a record (`typeof x !== "boolean" && isExtra(x)`), the record member,
 * which is what the claim is made of (T-P6-223). */
function storedValue(expr: TsirExpr, ctx: DeclarationScope): TsirType | undefined {
  const stored = presentStored(expr, ctx)
  return stored === undefined ? undefined : recordMember(stored, expr.type, ctx) ?? stored
}

/** The record member of the union of kinds `held` where `claimed` is a record or a tagged union of records: that member itself, or
 * what a type predicate claims of it. `undefined` for any other pair. */
function recordMember(held: TsirType, claimed: TsirType, ctx: DeclarationScope): TsirType | undefined {
  const decls = declsOf(ctx)
  const union = typeofUnionOf(held, decls)
  if (union === undefined || recordsOf(presentType(claimed, ctx), decls).length === 0) return undefined
  return memberOfTag(union, "record", decls)
}

/** The read `expr` of a place that holds a union of kinds, where a type predicate claims its record is another one (T-P6-223): at the
 * record member ({@link recordMember}), which is extracted as after a `typeof` test, and the claim is about it; at the union it holds
 * for a union claimed (`x: string | boolean | B` read at `string | Extra`), and at the type it is stored at for another kind of value
 * claimed ({@link claimsAnotherKind}), each later test of a kind being about the value held.
 * `expr` itself otherwise. */
export function ofHeldKind(expr: TsirExpr, ctx: DeclarationScope): TsirExpr {
  const stored = (expr as { readonly type?: TsirType }).type === undefined ? undefined : presentStored(expr, ctx)
  if (stored === undefined) return expr
  const kind = recordMember(stored, expr.type, ctx) ?? (claimsUnion(stored, expr.type, ctx) || claimsAnotherKind(stored, presentType(expr.type, ctx), ctx) ? stored : undefined)
  if (kind === undefined) return expr
  return { ...expr, type: ofPresent(expr.type, kind, ctx) }
}

/** Is `claimed` another union of kinds than `held`, one `held` has no narrowing to (its record member is another record)? */
function claimsUnion(held: TsirType, claimed: TsirType, ctx: DeclarationScope): boolean {
  const decls = declsOf(ctx)
  const [from, to] = [typeofUnionOf(held, decls), typeofUnionOf(presentType(claimed, ctx), decls)]
  return from !== undefined && to !== undefined && from.id !== to.id && typeofNarrowing(held, { k: "ref", decl: to.id }, decls, ctx.lean) === undefined
}

/** What the present value of `expr`, of a union of kinds, is stored as where a type predicate claims it is another union of kinds
 * ({@link claimsUnion}); `undefined` for any other value. */
function heldKinds(expr: TsirExpr, ctx: DeclarationScope): TsirType | undefined {
  const stored = presentStored(expr, ctx)
  return stored !== undefined && claimsUnion(stored, expr.type, ctx) ? stored : undefined
}

/** The record the place `expr` is stored as where a type predicate claims it is another, whatever its fields are: what a read of one of
 * its fields reads ({@link storedReceiver}). */
function claimedPlace(expr: TsirExpr, ctx: DeclarationScope): TsirType | undefined {
  const stored = storedValue(expr, ctx)
  if (stored === undefined || recordOf(stored, declsOf(ctx)) === undefined || recordsOf(presentType(expr.type, ctx), declsOf(ctx)).length === 0) return undefined
  return sameHeldType(stored, presentType(expr.type, ctx), ctx) ? undefined : stored
}

function refuseField(name: string, held: TsirType, ctx: DeclarationScope): never {
  return refuse("TSL-E500", `the field \`.${name}\` has no emission here: the value is a \`${recordOf(held, declsOf(ctx))!.name}\` where it is stored, and that record declares no \`${name}\` (a type predicate or an intersection claims it)`)
}

/** Refuses the read of the field `name` of `obj` when the record `obj` is stored as does not declare it ({@link heldRecord}). */
function requireField(obj: TsirExpr, name: string, ctx: DeclarationScope): void {
  const held = heldRecord(obj, ctx)
  if (held !== undefined && !fieldNames(held, ctx).has(name)) refuseField(name, held, ctx)
}

/** How the value `expr` lands at `to` where a type predicate claims it is more than what it is stored as: a record
 * ({@link heldRecord}), or a union of kinds with another record member ({@link heldKinds}). It gives the type the value is converted
 * from, after `rebuild`. Refused at a type with a field that the stored record does not declare. Where a tag that only the claim says
 * decides what lands, the value is rebuilt as what is claimed, the tag checked ({@link elementNarrowing}); anywhere else it is what
 * it is stored as. `kept`: at the type it is read at, the value is only named, or a record is a branch of a larger expression, whose own
 * landing decides. */
function checkHeldRecord(expr: TsirExpr, to: TsirType | undefined, kept: "named" | "operand" | undefined, ctx: DeclarationScope): { readonly type: TsirType; readonly rebuild?: (read: Emission) => Emission } {
  const type = expr.type
  // A node the translator synthesises carries no recorded type.
  if (to === undefined || (expr as { readonly type?: TsirType }).type === undefined) return { type }
  // A list, an object or a function that holds a claimed record, typed by what it holds (T-P6-225).
  const whole = claimedType(expr)
  const lacking = whole === undefined ? undefined : lackedField(whole, type, to, declsOf(ctx))
  if (lacking !== undefined) refuseField(lacking.name, lacking.record, ctx)
  const [claimed, at] = [presentType(type, ctx), presentType(to, ctx)]
  const kinds = typeofUnionOf(claimed, declsOf(ctx)) !== undefined
  if ((kept === "named" || (kept === "operand" && !kinds)) && sameLeanType(claimed, at, ctx)) return { type }
  const held = kinds ? heldKinds(expr, ctx) : heldRecord(expr, ctx)
  const [record] = held === undefined ? [] : landingRecords(held, ctx)
  if (held === undefined || record === undefined) return { type: heldAs(expr, type, ctx) }
  const lacked = lackedField(claimed, held, at, declsOf(ctx))
  if (lacked !== undefined) refuseField(lacked.name, lacked.record, ctx)
  if (!claimsTag(held, at, ctx)) return { type: heldAs(expr, type, ctx) }
  const union = unionOf(claimed, declsOf(ctx))
  if (union !== undefined) refuse("TSL-E500", `a value stored as a \`${recordOf(record, declsOf(ctx))!.name}\` that a type predicate claims is of the union \`${union.name}\` has no emission as that union`)
  return { type, rebuild: (value) => claimedRead(expr, value, held, ctx) }
}

/** `type`, the type of the value `expr`, with the record the value is in place of the one a type predicate claims ({@link heldRecord});
 * `type` itself for any other value. */
function heldAs(expr: TsirExpr, type: TsirType, ctx: DeclarationScope): TsirType {
  if (typeofUnionOf(presentType(expr.type, ctx), declsOf(ctx)) !== undefined) return sameLeanType(expr.type, type, ctx) ? ofHeldKind(expr, ctx).type : type
  const held = sameLeanType(presentType(expr.type, ctx), presentType(type, ctx), ctx) ? heldRecord(expr, ctx) : undefined
  if (held === undefined) return type
  return ofPresent(type, held, ctx)
}

/** The type of the name a `let` of type `type` gives to the value `init` ({@link heldAs}). */
export function namedType(init: TsirExpr, type: TsirType, ctx: DeclarationScope): TsirType {
  checkHeldRecord(init, type, "named", ctx)
  return heldAs(init, type, ctx)
}

/** The type a value assigned to the local `id` lands at: the one the local holds, where it names a value stored as a record with fewer
 * fields than its type ({@link namedType}). `undefined` for any other local. */
function assignedType(id: string, declared: TsirType | undefined, ctx: DeclarationScope): TsirType | undefined {
  const holds = localType(id, ctx)
  if (holds === undefined || declared === undefined) return undefined
  const held = presentType(holds, ctx)
  return claimedRecord(held, presentType(declared, ctx), ctx) !== undefined || claimsUnion(held, declared, ctx) ? holds : undefined
}

/** The field read `expr` on the record its receiver is stored as, where a type predicate claims it is another (`b.v` with
 * `b: Box` claimed `{ v: null }`, T-P6-197): the field is then read, and narrowed, from the type it is declared at, and a false
 * claim about it is a model failure as for any place. `expr` itself for any other receiver. An optional chain (`b?.v`) on a record
 * claimed to have another type at a field reads the record as claimed, checked whole ({@link claimedContainer}): the `null` a field is
 * declared to hold would be the `undefined` of the chain. A field the stored record does not declare is refused, however the receiver
 * is claimed to have it (T-P6-223). */
function storedReceiver(expr: Extract<TsirExpr, { readonly k: "field" }>, ctx: DeclarationScope): Extract<TsirExpr, { readonly k: "field" }> {
  const stored = storedValue(expr.obj, ctx)
  const decls = declsOf(ctx)
  const claimed = declResolver(decls).resolve(expr.obj.type)
  const present = presentType(claimed, ctx)
  if (stored === undefined) {
    const held = valueBranches(expr.obj) === undefined ? undefined : heldRecord(expr.obj, ctx)
    // The type of a value may leave out a field that is read of it too: that of an open record a predicate adds one to (T-P6-160).
    const record = held ?? (recordOf(present, decls) === undefined ? undefined : present)
    if (record !== undefined && !fieldNames(record, ctx).has(expr.name)) refuseField(expr.name, record, ctx)
    // The tag a variant, or a union, is claimed to have is no field of its Lean record: the one of the record held is read.
    if (held === undefined || fieldTypeOf(present, expr.name, ctx) !== undefined) return expr
    return { ...expr, obj: { ...expr.obj, type: ofPresent(claimed, held, ctx) } }
  }
  if (recordOf(stored, decls) === undefined || recordsOf(present, decls).length === 0) return expr
  if (!fieldNames(stored, ctx).has(expr.name)) return refuseField(expr.name, stored, ctx)
  if (claimed.k === "option") return claimedRecord(stored, present, ctx) === undefined ? expr : { ...expr, obj: { ...expr.obj, type: { ...claimed, some: stored } } }
  return sameHeldType(stored, claimed, ctx) ? expr : { ...expr, obj: { ...expr.obj, type: stored } }
}

/** Does a read narrowed to a nil land at the very option its place holds (`return y` at `number | null`, an operand of
 * `y ?? y ?? 0`)? The value held is then the value that lands: it is passed as it is, with nothing to check (T-P6-133). */
function heldNilLands(expr: TsirExpr, to: TsirType, ctx: DeclarationScope): boolean {
  const types = declResolver(declsOf(ctx))
  const read = types.resolve(expr.type)
  const stored = read.k === "null" || read.k === "undef" ? storedType(expr, ctx) : undefined
  return stored !== undefined && types.resolve(stored).k === "option" && sameTypeText(stored, to, ctx)
}

/** `read` (a value of a union of primitive members) taken through `member`, its function to the kinds the checker narrowed
 * it to (`typeofNarrowing`): a wrong narrowing is a model failure. */
function narrowedKind(member: string, read: string, base: string, ctx: DeclarationScope): Emission {
  const bound = bindMonadic(base, `(${member} ${read}).getDM (${NARROW_FAIL})`, ctx)
  return { bindings: [bound.binding], doc: ident(bound.name) }
}

/** An option of a union (a `TsLean.Nilable` of one when `both`) with its payload taken through `narrow`: an absent value
 * stays absent, each nil its own, and a present one the narrowing does not hold is a model failure. */
function optionOfNarrowed(read: Emission, narrow: (present: string) => Emission, both: boolean, base: string, ctx: DeclarationScope): Emission {
  const bound = bindMonadic(`${base}_kind`, "", ctx)
  const present = ctx.names.fresh("present")
  const narrowed = narrow(present)
  const [some, nils] = both ? ["TsLean.Nilable.val", ["TsLean.Nilable.undef", "TsLean.Nilable.null"]] : ["some", ["none"]]
  return {
    bindings: [
      ...read.bindings,
      `${bound.binding}match ${render(read.doc)} with`,
      `  | ${some} ${present} => do`,
      ...indentBlock([...narrowed.bindings, `pure (${some} ${arg(narrowed.doc)})`], 4),
      ...nils.map((nil) => `  | ${nil} => pure ${nil}`),
    ],
    doc: ident(bound.name),
  }
}

/** The declared type of the present value of the read `expr`: the type of its place (an element or a tuple member, for an
 * index read), without its nils; `undefined` when no type is declared for it ({@link storedType}). */
function presentStored(expr: TsirExpr, ctx: DeclarationScope): TsirType | undefined {
  const stored = storedType(expr, ctx)
  if (stored === undefined) return undefined
  const at = declResolver(declsOf(ctx)).resolve(stored)
  return at.k === "option" ? at.some : at
}

/** How the present value of the read `expr` (an index, or any place that may still be absent, {@link narrowedPayload}) is
 * taken from the union its place is declared at to what the checker narrowed the read to: the kinds of a union of
 * primitive members (`typeofNarrowing`, T-P6-104), or the variant of a tagged union (`variantNarrowing`, T-P6-113), or
 * some of its variants ({@link someVariants}, T-P6-164).
 * As for a local (`narrow`) or a field, a wrong narrowing is a
 * model failure, never a wrong value, and a value narrowed by a type predicate to an intersection is refused whole
 * (T-P6-42; a field read of it is {@link memberFieldReceiver}'s). `undefined` when the read is not narrowed.
 * `base` names the binding of a kind. */
function presentNarrowing(expr: TsirExpr, base: string, ctx: DeclarationScope): ((present: string) => Emission) | undefined {
  const stored = presentStored(expr, ctx)
  if (stored === undefined) return undefined
  const member = typeofNarrowing(stored, expr.type, declsOf(ctx), ctx.lean)
  if (member !== undefined) return (present) => narrowedKind(member, present, base, ctx)
  const union = unionOf(stored, declsOf(ctx))
  if (union === undefined) return undefined
  const variant = variantNarrowing(union, expr.type, ctx)
  if (variant !== undefined) return (present) => narrowedVariant("elem", present, variant, [], ctx)
  const intersection = memberNarrowing(union, expr.type, ctx)
  if (intersection !== undefined) refuseMemberWhole(intersection)
  return someVariants(stored, expr.type, base, ctx)
}

/** The present value `read` of the index read `expr`, as the checker narrowed it ({@link presentNarrowing}). */
function presentNarrowed(expr: TsirExpr, read: Emission, ctx: DeclarationScope): Emission {
  const narrowed = presentNarrowing(expr, "elem_kind", ctx)?.(arg(read.doc))
  return narrowed === undefined ? read : { bindings: [...read.bindings, ...narrowed.bindings], doc: narrowed.doc }
}

/** The declared type of the place `expr` reads: a local or a module constant, a record field (through an optional chain
 * too), a tuple member at a literal index, an array element, a string's unit; `undefined` for any other expression. */
function storedType(expr: TsirExpr, ctx: DeclarationScope): TsirType | undefined {
  if (expr.k === "var") return localType(String(expr.ref), ctx)
  if (expr.k === "field") {
    const holder = storedReceiver(expr, ctx).obj.type
    return fieldTypeOf(holder.k === "option" ? holder.some : holder, expr.name, ctx)
  }
  if (expr.k !== "index") return undefined
  const tuple = receiverTuple(expr.arr.type, ctx)
  if (tuple !== undefined) return expr.index.k === "lit" && typeof expr.index.value === "number" ? tuple.elems[expr.index.value] : undefined
  return indexedElementOf(expr.arr.type, declsOf(ctx))
}

/** Is an operand of the tested `&&` / `||` `expr` (at any depth) an option held at a wider union than it is read at
 * ({@link heldType})? */
function testsHeldUnion(expr: TsirExpr, ctx: DeclarationScope): boolean {
  if (expr.k === "logic") return testsHeldUnion(expr.l, ctx) || testsHeldUnion(expr.r, ctx)
  return heldType(expr, ctx) !== expr.type
}

/** A step that takes a value (its Lean term, an argument) to a narrower type: a monadic term, a model failure on a value
 * the narrowing does not hold. Its later lines are indented relative to its first. */
type NarrowingStep = (value: string) => string

/** A `filter` or a `find` whose callback is a type predicate, inferred (so proved by the checker) or written (the author's
 * claim): the row keeps the receiver's elements and the call is typed at the narrowed ones. The step from the row's value
 * to the call's: every element of the kept list, in order, or the element found when there is one, after the callback ran.
 * `undefined` when the call keeps the receiver's element type (T-BLT-34, T-P6-134). `found` is the option `find` returns
 * over elements that are options themselves ({@link elementOptionOf}). */
function predicateNarrowing(form: FormId, receiverType: TsirType | null, resultType: TsirType, found: TsirType | undefined, ctx: DeclarationScope): NarrowingStep | undefined {
  if (FACADE[form].predicateNarrows !== true || receiverType?.k !== "array") return undefined
  if (FACADE[form].elementResult === true) {
    // An element `undefined` found and none found are one value (T-P6-155): there is nothing to read out of the row's option.
    const element = declResolver(declsOf(ctx)).resolve(receiverType.elem)
    if (element.k === "undef" || element.k === "void") return () => "pure ()"
    return elementNarrowing(found ?? { k: "option", some: receiverType.elem, none: "undef" }, resultType, ctx)
  }
  // A discarded value (`o?.xs.filter(p)` as a statement) is no list.
  if (resultType.k !== "array") return undefined
  const element = elementNarrowing(receiverType.elem, resultType.elem, ctx)
  if (element === undefined) return undefined
  return (list) => {
    const kept = ctx.names.fresh("kept")
    return `TsLean.Array.mapM (fun ${kept} => ${element(kept)}) ${list}`
  }
}

/** The step from an element of type `from` to `to`, the type a predicate narrows it to, taken as a read of a narrowed
 * local is (`narrow`): a nil removed, a kind of a union of primitive members, a variant of a tagged union; the tagged union of
 * some of its variants; a kind of an `unknown` value; and a container whose contents are narrowed, each in turn
 * ({@link contentsNarrowing}). `undefined` when the two are one Lean type; any other narrowing is refused.
 * `open` holds the pairs of records being narrowed: one met again is recursive, and has no step of finite text. */
function elementNarrowing(from: TsirType, to: TsirType, ctx: DeclarationScope, open: readonly string[] = []): NarrowingStep | undefined {
  if (sameHeldType(from, to, ctx)) return undefined
  const types = declResolver(declsOf(ctx))
  const held = types.resolve(from)
  const kept = types.resolve(to)
  const steps = narrowingSteps
  const taken = (read: string): string => `${read}.getDM (${NARROW_FAIL})`
  if (isUnknownType(held)) {
    const list: TsirType = { k: "array", elem: held, readonly: true }
    const extractor = unknownExtractor(kept) ?? (kept.k === "array" ? unknownExtractor(list) : undefined)
    if (extractor === undefined) return refuseNarrowing()
    const rest = kept.k === "array" ? elementNarrowing(list, kept, ctx, open) : undefined
    if (rest === undefined) return (value) => taken(`(${extractor} ${value})`)
    return (value) => {
      const bound = bindMonadic("kind", taken(`(${extractor} ${value})`), ctx)
      return steps([bound.binding, rest(bound.name)])
    }
  }
  if (held.k === "option") {
    const both = held.none === "both"
    if (isNilType(kept)) return (value) => [`match ${value} with`, `  | ${both ? `TsLean.Nilable.${kept.k}` : "none"} => pure ()`, `  | _ => ${NARROW_FAIL}`].join("\n")
    if (kept.k === "option" && kept.none === held.none) {
      const payload = elementNarrowing(held.some, kept.some, ctx, open)
      if (payload === undefined) return undefined
      const [some, nils] = both ? ["TsLean.Nilable.val", ["TsLean.Nilable.undef", "TsLean.Nilable.null"]] : ["some", ["none"]]
      return (value) => {
        const present = ctx.names.fresh("present")
        const bound = bindMonadic("kind", payload(present), ctx)
        return [`match ${value} with`, `  | ${some} ${present} => do`, ...indentBlock([bound.binding, `pure (${some} ${bound.name})`], 4), ...nils.map((nil) => `  | ${nil} => pure ${nil}`)].join("\n")
      }
    }
    // Every nil removed, or one of `T | null | undefined` (an option of the other).
    const present = kept.k !== "option" ? "val?" : kept.none === "null" ? "notUndef?" : "notNull?"
    const unwrap: NarrowingStep = (value) => taken(both ? `(TsLean.Nilable.${present} ${value})` : value)
    const rest = elementNarrowing(kept.k === "option" ? { ...held, none: kept.none } : held.some, kept, ctx, open)
    if (rest === undefined) return unwrap
    return (value) => {
      const bound = bindMonadic("some", unwrap(value), ctx)
      return steps([bound.binding, rest(bound.name)])
    }
  }
  const member = typeofNarrowing(held, kept, declsOf(ctx), ctx.lean)
  if (member !== undefined) return (value) => taken(`(${member} ${value})`)
  // The record member of a union of kinds, claimed to be another record (T-P6-223): taken out, and then to that record.
  const record = recordMember(held, kept, ctx)
  if (record !== undefined) {
    const out = typeofNarrowing(held, record, declsOf(ctx), ctx.lean)!
    const rest = elementNarrowing(record, kept, ctx, open)
    return (value) => {
      if (rest === undefined) return taken(`(${out} ${value})`)
      const bound = bindMonadic("kind", taken(`(${out} ${value})`), ctx)
      return steps([bound.binding, rest(bound.name)])
    }
  }
  const kinds = kindsNarrowing(held, kept, ctx, open)
  if (kinds !== undefined) return kinds
  const union = unionOf(held, declsOf(ctx))
  if (union !== undefined) {
    const variant = variantNarrowing(union, kept, ctx)
    if (variant !== undefined) {
      if (variant.asRecord === undefined) return (value) => taken(`(${variant.asFn} ${value})`)
      return (value) => {
        const read = narrowedVariant("elem", value, variant, [], ctx)
        return steps([...read.bindings, `pure ${arg(read.doc)}`])
      }
    }
    const intersection = memberNarrowing(union, kept, ctx)
    if (intersection !== undefined) refuseMemberWhole(intersection)
    const variants = variantsNarrowing(union, kept, ctx)
    if (variants !== undefined) return (value) => taken(`(${variants} ${value})`)
  }
  if (held.k === "fn" && kept.k === "fn") return refuse("TSL-E500", "a function that a type predicate or a cast takes to a type the model has no narrowing to has no emission: it reads its parameters, and gives its result, at the types it declares")
  return contentsNarrowing(held, kept, ctx, open) ?? refuseNarrowing()
}

/** {@link elementNarrowing} of a union of kinds into another one, whose record is not the one `held` holds (T-P6-223): each kind `kept`
 * has takes its constructor there, the record after its own step, and any other is a model failure. `undefined` for any other pair. */
function kindsNarrowing(held: TsirType, kept: TsirType, ctx: DeclarationScope, open: readonly string[]): NarrowingStep | undefined {
  const decls = declsOf(ctx)
  const [from, into] = [typeofUnionOf(held, decls), typeofUnionOf(kept, decls)]
  if (from === undefined || into === undefined) return undefined
  const [own, claimed] = [memberTags(from, decls), memberTags(into, decls)]
  const both = own.filter((tag) => claimed.includes(tag))
  const [record, target] = [memberOfTag(from, "record", decls), memberOfTag(into, "record", decls)]
  const step = record === undefined || target === undefined ? undefined : elementNarrowing(record, target, ctx, open)
  return (value) => {
    const kind = ctx.names.fresh("kind")
    const arms = both.flatMap((tag) => {
      const [test, taken] = [`  | ${typeofCtorName(ctx.lean, from, tag)} ${kind} =>`, typeofCtorName(ctx.lean, into, tag)]
      if (tag !== "record" || step === undefined) return [`${test} pure (${taken} ${kind})`]
      const bound = bindMonadic("record", step(kind), ctx)
      return [`${test} do`, ...indentBlock([bound.binding, `pure (${taken} ${bound.name})`], 4)]
    })
    // A wildcard arm only for the kinds `kept` lacks: Lean rejects a redundant alternative.
    return [`match ${value} with`, ...arms, ...(both.length < own.length ? [`  | _ => ${NARROW_FAIL}`] : [])].join("\n")
  }
}

const narrowingSteps = (lines: readonly string[]): string => ["do", ...indentBlock(lines, 4)].join("\n")

function refuseNarrowing(): never {
  return refuse("TSL-E500", "a type predicate that narrows the elements to a type the model has no narrowing to has no emission: a nil, a kind of a union of primitive members, a variant of a tagged union, and an array, a tuple, a map or a record of those are narrowed")
}

/** {@link elementNarrowing} of a container into one of the same shape (T-P6-197): every element of an array, every member of a
 * tuple, every value of a map, every field of a record, each taken to the type the predicate claims of it. `undefined` for any
 * other pair of types: a function, a set, a map of other keys, a tuple of another length, a record with a field the value lacks, a
 * recursive record. A tag claimed of a record is checked where the value holds it, and refused where it does not: the Lean record of a
 * variant leaves its tag out, and its reader answers with the literal claimed (T-P6-223). */
function contentsNarrowing(held: TsirType, kept: TsirType, ctx: DeclarationScope, open: readonly string[]): NarrowingStep | undefined {
  /** The value of each part after its step, the steps' bindings first. */
  const parts = (reads: readonly (readonly [read: string, step: NarrowingStep | undefined])[]): { readonly bindings: readonly string[]; readonly values: readonly string[] } => {
    const bindings: string[] = []
    const values = reads.map(([read, step]) => {
      if (step === undefined) return read
      const bound = bindMonadic("part", step(read), ctx)
      bindings.push(bound.binding)
      return bound.name
    })
    return { bindings, values }
  }
  if (held.k === "array" && kept.k === "array") {
    const element = elementNarrowing(held.elem, kept.elem, ctx, open)
    if (element === undefined) return undefined
    return (list) => {
      const x = ctx.names.fresh("elem")
      return `TsLean.Array.mapM (fun ${x} => ${element(x)}) ${list}`
    }
  }
  if (held.k === "map" && kept.k === "map" && held.plain === kept.plain && sameLeanType(held.key, kept.key, ctx)) {
    const value = elementNarrowing(held.value, kept.value, ctx, open)
    if (value === undefined) return undefined
    return (map) => {
      const entry = ctx.names.fresh("entry")
      const { bindings, values } = parts([[`${entry}.2`, value]])
      const entries = bindMonadic("entries", `TsLean.Array.mapM (fun ${entry} => ${narrowingSteps([...bindings, `pure (${entry}.1, ${values[0]})`])}) (TsLean.JsMap.entriesOf ${map})`, ctx)
      return narrowingSteps([entries.binding, `pure (TsLean.JsMap.mk ${entries.name})`])
    }
  }
  if (held.k === "tuple" && kept.k === "tuple" && held.elems.length === kept.elems.length) {
    const members = held.elems.map((elem, i) => elementNarrowing(elem, kept.elems[i]!, ctx, open))
    return (tuple) => {
      const names = members.map(() => ctx.names.fresh("member"))
      const { bindings, values } = parts(names.map((name, i) => [name, members[i]]))
      return narrowingSteps([`let (${names.join(", ")}) := ${tuple}`, ...bindings, `pure (${values.join(", ")})`])
    }
  }
  const from = recordOf(held, declsOf(ctx))
  const into = recordOf(kept, declsOf(ctx))
  if (from === undefined || into === undefined) return undefined
  const pair = `${from.id} ${into.id}`
  if (open.includes(pair)) return undefined
  const fields = into.fields.map((f) => {
    const own = from.fields.find((g) => g.name === f.name)
    return own === undefined ? undefined : { name: projName(f.name), step: elementNarrowing(fieldValueType(own), fieldValueType(f), ctx, [...open, pair]) }
  })
  if (!fields.every((f) => f !== undefined)) return undefined
  const tags = [...claimedTags(held, kept, ctx)]
  return (value) => {
    const record = ctx.names.fresh("record")
    const checks = tags.flatMap(([name, tag]) => tagCheck(record, held, name, tag, ctx))
    const { bindings, values } = parts(fields.map((f) => [`${record}.${f.name}`, f.step]))
    return narrowingSteps([`let ${record} := ${value}`, ...checks, ...bindings, `pure ${recordTerm(fields.map((f, i) => ({ name: f.name, value: values[i]! })), tyOf(kept, ctx))}`])
  }
}

/** The function from a value of the tagged union `declared` to the option of the union `to` of some of its variants
 * (`u.k !== "b"`): each kept variant rebuilt with `to`'s constructor, `none` for the others. `undefined` when `to` is no
 * tagged union whose variants are all `declared`'s, each of one canonical shape in both (each union has variant records of
 * its own; a record holds every field of the member but the tag, so the two unions then have one tag field). */
function variantsNarrowing(declared: UnionDecl, to: TsirType, ctx: DeclarationScope): string | undefined {
  const target = unionOf(to, declsOf(ctx))
  if (target === undefined) return undefined
  const own = (v: UnionDecl["variants"][number]): boolean => declared.variants.some((d) => d.tag === v.tag && sameShape(d.record, v.record, ctx))
  if (!target.variants.every(own)) return undefined
  const arms = target.variants.map((v) => `| ${ctorName(ctx.lean, declared, v.tag)} v => some (${ctorName(ctx.lean, target, v.tag)} v)`)
  // A wildcard arm only for the variants the target lacks: Lean rejects a redundant alternative.
  const rest = target.variants.length < declared.variants.length ? " | _ => none" : ""
  return `(fun (o : ${tyOf({ k: "ref", decl: declared.id }, ctx)}) => match o with ${arms.join(" ")}${rest})`
}

/** How a value stored at `stored`, a tagged union, is taken to the union `to` of some of its variants the checker narrowed
 * the read to (`u` after `u.k !== "b"`, T-P6-164): through {@link variantsNarrowing}, a wrong narrowing a model failure.
 * `undefined` when the read is not narrowed to another tagged union; a narrowing the model does not have is refused, since
 * the value is a Lean value of `stored` and of no other type. `base` names the binding. */
function someVariants(stored: TsirType, to: TsirType, base: string, ctx: DeclarationScope): ((present: string) => Emission) | undefined {
  const declared = unionOf(stored, declsOf(ctx))
  const target = unionOf(to, declsOf(ctx))
  if (declared === undefined || target === undefined || target.id === declared.id) return undefined
  const variants = variantsNarrowing(declared, to, ctx)
  if (variants === undefined) {
    return refuse("TSL-E500", `a value of the union \`${declared.name}\` narrowed to the union \`${target.name}\` has no emission: a variant of \`${target.name}\` is not one of \`${declared.name}\`'s with the same Lean record`)
  }
  return (present) => narrowedKind(variants, present, base, ctx)
}

/** `a ?? b` with an option `a`, an option (or `undefined`) `b` and an option result (ECMA-262 §13.13.2, T-BLT-34): `a`
 * when it is present, else `b`, which is evaluated only then. Both operands landed at the result's `Option` at their
 * flow sites, so the present arm re-wraps the payload of the same type and the result is ONE option level (a joined
 * element read `xs[i]` over `(W | undefined)[]` is already `Option W`, T-BLT-15): an absent `a` and an absent `b` are
 * one `none`, never `some none`. `b`'s bindings run inside the `none` arm only. */
function optionNullish(expr: Extract<TsirExpr, { readonly k: "logic" }>, ctx: DeclarationScope): Emission {
  return nullishOf(emitLeft(expr, ctx), emitExpr(expr.r, ctx), expr.type, ctx)
}

/** The resolved type when `type` is `T | null | undefined` (the option whose `none` is `both`, T-P6-56). */
function bothOption(type: TsirType, ctx: DeclarationScope): Extract<TsirType, { readonly k: "option" }> | undefined {
  const resolved = declResolver(declsOf(ctx)).resolve(type)
  return resolved.k === "option" && resolved.none === "both" ? resolved : undefined
}

/** The option `a ?? b` and `a || b` take `a` at when they unwrap it themselves ({@link ConversionOverride.to}): of the result's
 * present value, with the nils of `a`. `undefined` when `a` lands at its flow site. The reference run of a constant asks the
 * same question (`model-run.ts`, T-P6-203): a container that lands at the type its place holds is not read there either. */
export function consumedAt(expr: Extract<TsirExpr, { readonly k: "logic" }>, types: TypeResolver): Extract<TsirType, { readonly k: "option" }> | undefined {
  if (expr.op === "and") return undefined
  const left = types.resolve(expr.l.type)
  if (left.k === "option" && left.none === "both") return { k: "option", some: expr.type.k === "option" ? expr.type.some : expr.type, none: "both" }
  return expr.l.type.k === "option" && expr.type.k !== "option" ? { k: "option", some: expr.type, none: expr.l.type.none } : undefined
}

/** `a ?? b` / `a || b` with a `T | null | undefined` left operand (T-P6-56): both nils select `b` (ECMA-262 §13.13.2,
 * §7.1.2), so `a` is read through `TsLean.Nilable.val?` and the expression is emitted as the one over `T | undefined`
 * (`a`'s payload, its absent value `undefined`). `a && b` yields a falsy `a` itself, whichever nil it is: refused. */
function nilableLogic(expr: Extract<TsirExpr, { readonly k: "logic" }>, ctx: DeclarationScope): Emission {
  if (expr.op === "and") return refuse("TSL-E500", "`&&` whose left operand is `T | null | undefined` has no emission: its value is the falsy operand itself, `null` or `undefined`")
  // The present payload is converted to the result's: the result itself, or its payload when it is an option (`q || a`
  // with `a: number | undefined`), which may be a wider union than the operand's own (T-P6-184).
  const resultBoth = bothOption(expr.type, ctx)
  if (resultBoth !== undefined) return refuse("TSL-E500", `\`${expr.op === "or" ? "||" : "??"}\` whose value is \`T | null | undefined\` has no emission`)
  const consumed = consumedAt(expr, declResolver(declsOf(ctx)))!
  const payload = consumed.some
  const l = emitExpr(expr.l, ctx, { to: consumed })
  const lOption: Emission = { bindings: l.bindings, doc: raw(`(TsLean.Nilable.val? ${arg(l.doc)})`) }
  const asUndef: TsirType = { k: "option", some: payload, none: "undef" }
  if (expr.op === "nullish") {
    if (expr.type.k === "option") return nullishOf(lOption, emitExpr(expr.r, ctx), expr.type, ctx)
    const r = emitExpr(expr.r, ctx)
    const bound = bindMonadic("nullish", "", ctx)
    const present = ctx.names.fresh("present")
    return {
      bindings: [
        ...lOption.bindings,
        `${bound.binding}match ${render(lOption.doc)} with`,
        `  | some ${present} => pure ${present}`,
        "  | none => do",
        ...indentBlock([...r.bindings, `pure ${arg(r.doc)}`], 4),
      ],
      doc: ident(bound.name),
    }
  }
  // `a || b`: tested as the option of the result it now is (`valueLogic`'s optional left operand).
  const view = { ...expr, l: { ...expr.l, type: asUndef } } as Extract<TsirExpr, { readonly k: "logic" }>
  return valueLogic(view, lOption, emitExpr(expr.r, ctx), view.l.type, ctx, (term) => {
    const present = ctx.names.fresh("present")
    // The type may say too much: that of `q || 5` with `q: 0 | null | undefined` is `5`, always truthy, and the `0` it holds before
    // the test was yielded (T-P6-184). `truthiness` tests a literal as its kind.
    const some = truthiness(present, payload, ctx)
    return some === undefined ? undefined : optionTest(term, present, payload, some, ctx)
  })
}

/** The truthiness of the value `term` of a union of primitive members: one arm per constructor, the member tested at the
 * type `at` gives for its tag. `undefined` when a member has no test. */
function memberTest(term: string, union: NonNullable<ReturnType<typeof typeofUnionOf>>, at: (tag: string, member: TsirType) => TsirType, ctx: DeclarationScope): string | undefined {
  const tags = memberTags(union, declsOf(ctx))
  const arms: string[] = []
  for (const [i, member] of union.members.entries()) {
    const truth = truthiness("v", at(tags[i]!, member), ctx)
    if (truth === undefined) return undefined
    arms.push(`| .${tags[i]} ${/(?<![\w'])v(?![\w'])/.test(truth) ? "v" : "_"} => ${truth}`)
  }
  return `(match ${term} with ${arms.join(" ")})`
}

/** `a ?? b` over option operands at an option result, from the operands' emissions. At a `T | null | undefined` result
 * the operands are `TsLean.Nilable`s, and either nil of `a` selects `b` (T-P6-133).
 *
 * The `match` carries its type when an operand is a compound term (T-P6-192): a chain (`_root_.Option.map (fun o => o.a) p`)
 * is an untyped projection, and inside another term (`o?.a ?? p?.a ?? ""`, `(o?.a ?? null) === null`) nothing else gave Lean
 * the type to look `a` up in. Two names or constants need none, and keep their text, unless they hold functions, whose type
 * may still be open (T-P6-190). An operand of several lines is in parentheses: what follows its last line stands left of
 * the arm, where Lean ends the arm. */
function nullishOf(l: Emission, r: Emission, type: TsirType, ctx: DeclarationScope): Emission {
  const v = ctx.names.fresh("present")
  const [some, nil] = bothOption(type, ctx) !== undefined ? ["TsLean.Nilable.val", "_"] : ["some", "none"]
  if (r.bindings.length === 0) {
    const [left, right] = [render(l.doc), render(r.doc)]
    const typed = /\s/.test(`${left}${right}`) || holdsFunction(type, ctx) ? ` : ${tyOf(type, ctx)}` : ""
    return { bindings: l.bindings, doc: raw(`(match ${left} with | ${some} ${v} => ${some} ${v} | ${nil} => ${right.includes("\n") ? arg(r.doc) : right}${typed})`) }
  }
  const bound = bindMonadic("nullish", "", ctx)
  return {
    bindings: [
      ...l.bindings,
      `${bound.binding}match ${render(l.doc)} with`,
      `  | ${some} ${v} => pure (${some} ${v})`,
      `  | ${nil} => do`,
      ...indentBlock([...r.bindings, `pure ${arg(r.doc)}`], 4),
    ],
    doc: ident(bound.name),
  }
}

/** `a || b` / `a && b` over boolean operands, from the operands' emissions: `b` runs only on the path that reaches it. */
function boolLogic(op: "and" | "or", l: Emission, r: Emission, ctx: DeclarationScope): Emission {
  if (r.bindings.length === 0) {
    return { bindings: l.bindings, doc: paren(binop(op === "and" ? "&&" : "||", l.doc, r.doc)) }
  }
  const bound = bindMonadic(op, "", ctx)
  const rLines = [...r.bindings, `pure ${arg(r.doc)}`]
  const [thenLines, elseLines] = op === "and" ? [rLines, ["pure false"]] : [["pure true"], rLines]
  return { bindings: [...l.bindings, ...conditionalBinding(bound, render(l.doc), thenLines, elseLines)], doc: ident(bound.name) }
}

/** T-OUT-23 (C10.20, D-05): from how many operands a chain of one logical operator (or rungs an `else if` ladder,
 * `stmt.ts`) is emitted flat. Lean elaborates the nested emission one level per operand: a left-nested `||` / `&&` / `??`
 * term (`((a || b) || c)`, `match (match a with …) with …`) fails with `maximum recursion depth has been reached` at
 * about 200 operands, the bind chain of fallible operands (`let or_N ← if or_M then … else do …`) at about 250, and an
 * `else if` ladder (each `else` holding the next test and `if`) at about 65 rungs; the module fails whole. Real code is
 * far below this bound (qadi's longest `||` chain is 3, its longest ladder 4), so every chain under it keeps the nested
 * emission byte for byte. */
export const FLAT_CHAIN_MIN = 8

/** The flat emission of long chains and ladders: `enabled` off is the nested emission before T-OUT-23 (the tests' control). */
export const flatChains = { enabled: true }

/** Does a binding line write a local (an assignment, a backward call's write-back, `xs := xs.push …`)? Such lines must
 * stay in the enclosing `do` block, where the local is `let mut`: in a thunk ({@link thunkList}) Lean rejects them. The
 * test is on the text and conservative: any line that starts `<place> := ` (a `let` has its name after the keyword, an arm
 * starts with `|`, a named argument with `(`). */
export function writesLocal(lines: readonly string[]): boolean {
  return lines.some((line) => line.split("\n").some((l) => /^\s*[^\s|(]+ := /.test(l)))
}

/** A flat chain's evaluation: `head [thunk, …]`, one `fun (_ : Unit) => do` per item, its bindings, then `pure <value>`.
 * The list is an argument of a core combinator that runs the thunks left to right and stops at the first decisive one
 * (`List.anyM`, `List.allM`, `List.findSomeM?`), so each item runs exactly when the nested emission would have run it.
 * Lean elaborates a list literal of any length as a balanced tree, so the depth no longer grows with the items; the
 * depth estimate (`elaborationDepth`, `funs.ts`) reads the items of a line ending in `[` side by side. */
export function thunkList(head: string, items: readonly { readonly bindings: readonly string[]; readonly value: string }[]): readonly string[] {
  const lines = [`${head} [`]
  items.forEach((item, i) => {
    lines.push("    fun (_ : Unit) => do")
    pushAll(lines, indentBlock([...item.bindings, `pure ${item.value}${i === items.length - 1 ? "]" : ","}`], 6))
  })
  return lines
}

/** T-P6-234: how many operands of an associative operator ({@link joined}) are nested to the left before the term is split. Lean
 * elaborates one level per nested operand and fails at 250 to 300 of them. Few source terms have as many as this, and those with
 * fewer keep the text they had. */
export const JOIN_RUN = 32

/** The terms `items`, at least one, joined in order by the associative operator `join`. More than {@link JOIN_RUN} are split in
 * halves, so the depth of the term grows with the logarithm of their number; `run` writes a part that is not split. */
function joined(items: readonly string[], join: (left: string, right: string) => string, run: (items: readonly string[]) => string): string {
  if (items.length <= JOIN_RUN) return run(items)
  const half = Math.ceil(items.length / 2)
  return join(joined(items.slice(0, half), join, run), joined(items.slice(half), join, run))
}

/** The concatenation of the texts `parts`. */
function appended(parts: readonly string[]): string {
  if (parts.length === 0) return jsStringTerm("")
  const append = (l: string, r: string): string => `(TsLean.JsString.append ${l} ${r})`
  const nested = (items: readonly string[]): string => items.reduce(append)
  return flatChains.enabled ? joined(parts, append, nested) : nested(parts)
}

/** Does one of `tests`, at least one, hold? As halves of more than {@link JOIN_RUN}, whose runs are lists: Lean's compiler makes a
 * branch of each `||`, and does not finish 2000 of them. */
export function someHolds(tests: readonly string[]): string {
  if (!flatChains.enabled || tests.length <= JOIN_RUN) return tests.join(" || ")
  return joined(tests, (l, r) => `(${l} || ${r})`, (items) => `(_root_.List.or [${items.join(", ")}])`)
}

/** The parts of a concatenation. One that starts with a concatenation (`a + b + c`) takes its parts for its own, which gives the
 * same term and one list for {@link joined} to split. */
function concatenated(expr: Extract<TsirExpr, { readonly k: "strConcat" }>): readonly TsirExpr[] {
  // From the last parts to the first. A template has any number of parts: they are never the arguments of one call.
  const groups: (readonly TsirExpr[])[] = []
  let e = expr
  for (;;) {
    const first = e.parts[0]
    if (first?.k !== "strConcat") return [...groups, e.parts].reverse().flat()
    groups.push(e.parts.slice(1))
    e = first
  }
}

/** A conditional from its emissions: `then` and `otherwise` run only on the path that reaches them. */
function conditional(test: Emission, then: Emission, otherwise: Emission, type: TsirType, ctx: DeclarationScope): Emission {
  // A conditional whose arms are both the absent value (`cb?.()` over a callback that returns `void`: the present
  // arm's value converts to `none` too) leaves the payload type of its `Option` to nothing: Lean cannot infer it, so
  // the result type is ascribed (T-FLOW-17). Any other conditional has an arm that fixes the type, and is unchanged.
  const absent = [then, otherwise].every((e) => render(e.doc) === "none") && declResolver(declsOf(ctx)).resolve(type).k === "option"
  const [a, b] = absent ? [then, otherwise].map((e) => ({ bindings: e.bindings, doc: raw(`(none : ${tyOf(type, ctx)})`) })) as [Emission, Emission] : [then, otherwise]
  if (a.bindings.length === 0 && b.bindings.length === 0) return { bindings: test.bindings, doc: paren(leanIf(test.doc, a.doc, b.doc)) }
  const bound = bindMonadic("cond", "", ctx)
  const branch = (e: Emission): string[] => [...e.bindings, `pure ${arg(e.doc)}`]
  return { bindings: [...test.bindings, ...conditionalBinding(bound, render(test.doc), branch(a), branch(b))], doc: ident(bound.name) }
}

type Conditional = Extract<TsirExpr, { readonly k: "cond" }>
interface EmittedConditional {
  readonly test: Emission
  readonly then: Emission
}

/** T-P6-234: `a ? x : b ? y : … : z`, flat. Nested, each `if` sits in the `else` of the one before it, and Lean fails at about 100 of
 * them, at about 40 when a term is fallible.
 *  - Terms that are all pure are one term: the first value present in the list of `if a then some x else none`, else `z`. Evaluating
 *    each of them gives the same value as stopping at the first.
 *  - Otherwise it is the flat form of an `else if` ladder (T-OUT-23, `stmt.ts`): the tests are thunks run in order up to the first true
 *    one, and one `match` on its index runs the value it selects.
 *  - `undefined`, and the conditionals are nested, when a test after the first writes a local ({@link writesLocal}), or when the form is
 *    more than Lean compiles ({@link flatLadderFits}): the nested one is then refused for its depth. */
function flatConditional(expr: Conditional, rungs: readonly EmittedConditional[], otherwise: Emission, ctx: DeclarationScope): Emission | undefined {
  const [first, ...later] = rungs.map((rung) => rung.test)
  const values = [...rungs.map((rung) => rung.then), otherwise]
  const lean = tyOf(heldAs(expr, expr.type, ctx), ctx)
  if ([...later, ...values].every((e) => e.bindings.length === 0)) {
    const items = rungs.map(({ test, then }) => render(leanIf(test.doc, raw(`some ${arg(then.doc)}`), ident("none"))))
    return { bindings: first!.bindings, doc: raw(`((_root_.List.findSome? (fun o => o) [${items.join(", ")}] : _root_.Option ${lean}).getD ${arg(otherwise.doc)})`) }
  }
  const arms = values.map((e) => [...e.bindings, `pure (${render(e.doc)} : ${lean})`])
  if (later.some((test) => writesLocal(test.bindings)) || !flatLadderFits(arms)) return undefined
  const selected = bindMonadic("sel", "", ctx)
  const bound = bindMonadic("cond", "", ctx)
  const tests = rungs.map(({ test }, k) => ({ bindings: k === 0 ? [] : test.bindings, value: `(if ${render(test.doc)} then some ${k} else none)` }))
  return {
    bindings: [
      ...first!.bindings,
      ...thunkList(`${selected.binding}_root_.List.findSomeM? (fun x => x ())`, tests),
      `${bound.binding}match ${selected.name} with`,
      ...arms.flatMap((lines, k) => [`  | ${k < rungs.length ? `some ${k}` : "_"} => do`, ...indentBlock(lines, 4)]),
    ],
    doc: ident(bound.name),
  }
}

/** The conditionals of `a ? x : b ? y : … : z`, when they are at least {@link FLAT_CHAIN_MIN}. A conditional joins the chain when it
 * lands in the one before it as it is. */
function conditionalRungs(expr: Conditional, ctx: DeclarationScope): readonly Conditional[] | undefined {
  if (!flatChains.enabled) return undefined
  const rungs = [expr]
  for (let next = expr.else; next.k === "cond" && landsUnchanged(next, ctx); next = next.else) rungs.push(next)
  return rungs.length >= FLAT_CHAIN_MIN ? rungs : undefined
}

/** The operands of the chain of `expr`'s operator that `expr` heads (both sides: `||`, `&&` and `??` are associative in
 * value and in evaluation order), or `undefined` when the chain is shorter than {@link FLAT_CHAIN_MIN} or `expr` is not a
 * chain of a kind the flat form takes (boolean `||` / `&&`; `??` over options at an option result, the {@link optionNullish}
 * case, but not at `T | null | undefined`: `List.findSome?` reads an `Option`, not a `TsLean.Nilable`). An inner node
 * joins the chain only when its type is its parent's: an operand of `||` / `&&` / `??` is a flow site
 * to its parent's own type (`flows.ts`, `self`), so the conversion `emitExpr` would apply to it is then the identity, and
 * skipping it changes nothing. Any other node is an operand, emitted (and converted) by `emitExpr`. */
function chainOperands(expr: Extract<TsirExpr, { readonly k: "logic" }>, ctx: DeclarationScope): readonly TsirExpr[] | undefined {
  const joins = (e: TsirExpr): e is Extract<TsirExpr, { readonly k: "logic" }> => {
    if (e.k !== "logic" || e.op !== expr.op) return false
    if (e.op !== "nullish") return isBoolType(e.l.type) && isBoolType(e.r.type)
    return !neverNullish(e.l.type, ctx) && (isOptionType(e.r.type) || isNilType(e.r.type)) && e.l.type.k === "option" && e.type.k === "option" && bothOption(e.type, ctx) === undefined
  }
  if (!flatChains.enabled || !joins(expr)) return undefined
  const operands: TsirExpr[] = []
  const collect = (e: TsirExpr, parent: TsirType | null): void => {
    if (joins(e) && (parent === null || JSON.stringify(e.type) === JSON.stringify(parent))) {
      collect(e.l, e.type)
      collect(e.r, e.type)
    } else operands.push(e)
  }
  collect(expr, null)
  return operands.length >= FLAT_CHAIN_MIN ? operands : undefined
}

/** T-OUT-23: a long `||` / `&&` / `??` chain ({@link chainOperands}), flat. Its operands are emitted in source order.
 *  - Every operand after the first is a pure term: the chain is one pure term over a list, `List.or` / `List.and` /
 *    `List.findSome?` (the first's bindings run first, as before; a pure term has no effect, so evaluating every item
 *    gives the same value as stopping at the first decisive one).
 *  - Otherwise one binding runs the operands as thunks, left to right, stopping at the first `true` (`||`), the first
 *    `false` (`&&`) or the first present value (`??`): `JavaScript`'s short circuit, each operand evaluated at most once.
 *  - An operand whose bindings write a local cannot move into a thunk ({@link writesLocal}): the chain keeps the nested
 *    emission. */
function flatChain(expr: Extract<TsirExpr, { readonly k: "logic" }>, ctx: DeclarationScope): Emission | undefined {
  const operands = chainOperands(expr, ctx)
  if (operands === undefined) return undefined
  const emitted = operands.map((o) => emitExpr(o, ctx))
  const rest = emitted.slice(1)
  const op = expr.op
  if (rest.some((e) => writesLocal(e.bindings))) {
    return rest.reduce((acc, r) => (op === "nullish" ? nullishOf(acc, r, expr.type, ctx) : boolLogic(op, acc, r, ctx)), emitted[0]!)
  }
  if (rest.every((e) => e.bindings.length === 0)) {
    const items = emitted.map((e) => render(e.doc)).join(", ")
    const term = op === "nullish" ? `(_root_.List.findSome? (fun o => o) [${items}])` : `(_root_.List.${op} [${items}])`
    return { bindings: emitted[0]!.bindings, doc: raw(term) }
  }
  const combinator = op === "nullish" ? "findSomeM?" : op === "and" ? "allM" : "anyM"
  const bound = bindMonadic(op, "", ctx)
  return { bindings: thunkList(`${bound.binding}_root_.List.${combinator} (fun x => x ())`, emitted.map((e) => ({ bindings: e.bindings, value: arg(e.doc) }))), doc: ident(bound.name) }
}

/** `a || b` / `a && b` over non-boolean operands (ECMA-262 §13.13): the value
 * of an operand, not a boolean. `a || b` is `a` when `a` is truthy, else `b`;
 * `a && b` is `b` when `a` is truthy, else `a`; `b` is evaluated only on the
 * path that reaches it. The left value is bound once (`let or_l_N := a`) and
 * tested in the shape it landed in at its flow site ({@link landedTest}).
 * Both operands have the result's Lean type (converted at their sites), except
 * `a || b` with an optional `a` and a non-optional result: `a` lands at
 * `Option` of the result (`x || 0`, or `Option.map .number x` for `x || s`); a
 * truthy `a` is present, so it is unwrapped (a model failure if not, never a
 * wrong value). A shape with no single carrier (`0 || ""`) or no test over the
 * left operand where it lands is refused. `leftTest` is the test of the left value
 * when the caller converted it itself ({@link nilableLogic}). */
function valueLogic(
  expr: Extract<TsirExpr, { readonly k: "logic" }>,
  l: Emission,
  r: Emission,
  landed: TsirType,
  ctx: DeclarationScope,
  leftTest?: (term: string) => string | undefined,
): Emission {
  // Both operands were converted to the result's type at their flow sites (`emitExpr`): a pair with no single
  // carrier never gets here. An optional `a` of `a || b` lands at `Option` of the result and is unwrapped below.
  const optionL = expr.op === "or" && expr.l.type.k === "option" && expr.type.k !== "option"
  // `a && b` yields `a` itself when it is falsy. Its left operand is a flow site only when that value is `false`
  // (`logicLeftFlows`, T-FLOW-32: `c && p`, converted there to the result); otherwise it must already be a value of
  // the result's Lean type.
  if (expr.op === "and" && tyOf(landed, ctx) !== tyOf(expr.type, ctx)) {
    return refuse("TSL-E500", `\`&&\` over a \`${expr.l.type.k}\` and a \`${expr.r.type.k}\` value with a \`${expr.type.k}\` result has no single Lean carrier`)
  }
  // A left operand with no flow site is held as its place stores it, which a type predicate may claim is more (T-P6-223).
  if (expr.op === "and" && !logicLeftFlows(expr)) {
    const [held, result] = [heldAs(expr.l, expr.l.type, ctx), heldAs(expr, expr.type, ctx)]
    if (!sameLeanType(held, result, ctx)) return falsyLogic(l, held, r, result, ctx)
  }
  // The binding is tested in the shape it landed in, not its TSIR type's (`landedTest`): `c || p` / `c && p` with a
  // `boolean` `c` and an optional result bind `some c` (T-BLT-32, T-FLOW-32), `n || p` binds `some n` (C01.26), `c || n`
  // binds `.boolean c` of a `Sum` (T-FLOW-32 F3), and the optional `a` of `a || b` binds `Option` of the result (F4).
  // Any other landing has no test over the left operand's value, so the shape is refused, never emitted ill-typed.
  const landedTestOf = leftTest ?? landedTest(expr, landed, optionL, ctx)
  if (landedTestOf === undefined) {
    return refuse("TSL-E500", `the left operand of \`${expr.op === "or" ? "||" : "&&"}\` (\`${tyOf(expr.l.type, ctx)}\`) lands at the result's \`${optionL ? `(Option ${tyOf(expr.type, ctx)})` : tyOf(landed, ctx)}\`, neither its own Lean type, an \`Option\` of it, nor a variant of a union: no single Lean carrier`)
  }
  const left = ctx.names.fresh(`${expr.op}_l`)
  const test = landedTestOf(left)
  if (test === undefined) return refuse("TSL-E500", `the truthiness of a \`${expr.l.type.k}\` value is not decided by its static type`)
  const bindings = [...l.bindings, `let ${left} := ${render(l.doc)}`]
  if (!optionL && r.bindings.length === 0) {
    const doc = expr.op === "or" ? `(if ${test} then ${left} else ${arg(r.doc)})` : `(if ${test} then ${arg(r.doc)} else ${left})`
    return { bindings, doc: raw(doc) }
  }
  // The binding carries the result's Lean type (T-P6-64): both arms are values of it (the left one unwrapped when
  // `optionL`). Untyped, Lean may not have inferred it when a later reader elaborates against `Prop` (a source variable
  // bound to it, `const u = x && (s || f(n)); if (u)`, tested by the `match` of its truthiness), and fails `Decidable`.
  const untyped = bindMonadic(expr.op, "", ctx)
  const bound = { binding: `let ${untyped.name} : ${tyOf(heldAs(expr, expr.type, ctx), ctx)} ← `, name: untyped.name }
  const rLines = [...r.bindings, `pure ${arg(r.doc)}`]
  const leftLines = optionL ? [`${left}.getDM (${NARROW_FAIL})`] : [`pure ${left}`]
  const [thenLines, elseLines] = expr.op === "or" ? [leftLines, rLines] : [rLines, leftLines]
  return { bindings: [...bindings, ...conditionalBinding(bound, test, thenLines, elseLines)], doc: ident(bound.name) }
}

/** `a && b` where `a` is held at another Lean type, `held`, than the result, `result` (T-P6-223). It yields `a` only when it is falsy
 * (ECMA-262 §13.13.1): the nil of an option, `false`, `""`, a zero or `NaN`. So `a` is read once as an option of the result, its falsy
 * value or none when it is truthy, and `b` runs in the latter case only. A record is truthy: none is yielded, and what a type predicate
 * claims of one is asked of no value here. A kind that `result` lacks is held by a false claim only: a model failure. */
function falsyLogic(l: Emission, held: TsirType, r: Emission, result: TsirType, ctx: DeclarationScope): Emission {
  const type = tyOf(result, ctx)
  const falsy = ctx.names.fresh("and_l")
  const bindings = [...l.bindings, `let ${falsy} : _root_.Option ${arg(raw(type))} ← ${falsyPart(arg(l.doc), held, result, ctx)}`]
  if (r.bindings.length === 0) return { bindings, doc: raw(`(_root_.Option.getD ${falsy} ${arg(r.doc)})`) }
  const [bound, present] = [ctx.names.fresh("and"), ctx.names.fresh("present")]
  return {
    bindings: [
      ...bindings,
      `let ${bound} : ${type} ← match ${falsy} with`,
      `  | some ${present} => pure ${present}`,
      "  | none => do",
      ...indentBlock([...r.bindings, `pure ${arg(r.doc)}`], 4),
    ],
    doc: ident(bound),
  }
}

/** The step that gives `value`, held at `held`, as an option of `result`: the value when it is falsy, none when it is truthy
 * ({@link falsyLogic}). */
function falsyPart(value: string, held: TsirType, result: TsirType, ctx: DeclarationScope): string {
  const [decls, at] = [declsOf(ctx), declResolver(declsOf(ctx)).resolve(held)]
  const [from, into] = [typeofUnionOf(presentType(held, ctx), decls), typeofUnionOf(presentType(result, ctx), decls)]
  const optional = at.k === "option"
  const v = ctx.names.fresh("falsy")
  const pattern = (inner: string): string => (optional ? `some (${inner})` : inner)
  const claimed = into === undefined ? [] : memberTags(into, decls)
  const own = from === undefined ? [] : memberTags(from, decls)
  const kinds = own.flatMap((tag, i) => {
    if (!claimed.includes(tag)) return []
    const truth = truthiness(v, from!.members[i]!, ctx) ?? refuse("TSL-E500", `the truthiness of a \`${tag}\` value is not decided by its static type`)
    const ctor = pattern(`${typeofCtorName(ctx.lean, from!, tag)} ${truth === "true" ? "_" : v}`)
    return [`  | ${ctor} => pure ${truth === "true" ? "none" : `(if ${truth} then none else some (${pattern(`${typeofCtorName(ctx.lean, into!, tag)} ${v}`)}))`}`]
  })
  return [
    `match ${value} with`,
    ...(optional ? ["  | none => pure (some none)"] : []),
    ...kinds,
    // The payload is a record, or one of the kinds the claim leaves out.
    ...(from === undefined ? ["  | _ => pure none"] : own.some((tag) => !claimed.includes(tag)) ? [`  | _ => ${NARROW_FAIL}`] : []),
  ].join("\n")
}

/** The truthiness test of the left operand of a value-returning `||` / `&&`, read in the shape the left operand LANDED in
 * at its flow site (`landed`, T-FLOW-32), as a function of the binding's name; `undefined` when no test over the left
 * operand's value reads that shape (the caller refuses it TSL-E500). The left value `a` (of TSIR type `L`) is held as:
 *
 * - itself, when it landed at its own Lean type (`0 || 5`, `c && d`);
 * - `some a`, when it landed at an `Option` whose payload has its Lean type (`c || p`, `c && p`, `n || p`);
 * - `.<tag> a`, when it landed at a `typeofUnion` with a member of its `typeof` tag (`c || n`: `.boolean c`), or
 *   `some (.<tag> a)` at an `Option` of one (`c || n` with `n: number | undefined`);
 * - for an optional `a` of `a || b` with a non-optional result (`optionL`), `Option` of the result: its payload either
 *   has the result's Lean type (`x || 0`) or is the `.<tag>` variant of the result's union (`x || s`).
 *
 * The `Option` is a `TsLean.Nilable` when the result is `T | null | undefined` (`n || q`, T-P6-184): it is read through `val?`.
 *
 * The left operand's own value is always tested at its OWN type (`L`, or `L`'s payload), never at the member or the
 * payload of the result: the checker drops the left operand's falsy part from the result's type (`0 || 5` is typed `5`,
 * `s || n` for `s: "" | "a"` is `"a" | number`), so a test at the result's would fold to `true` and take the falsy one. The
 * arms of the other union members are unreachable (the binding is built with the left's own tag) and test each member
 * by its own `ToBoolean` (ECMA-262 §7.1.2). */
function landedTest(expr: Extract<TsirExpr, { readonly k: "logic" }>, landed: TsirType, optionL: boolean, ctx: DeclarationScope): ((term: string) => string | undefined) | undefined {
  const decls = declsOf(ctx)
  const resolve = (t: TsirType): TsirType => declResolver(decls).resolve(t)
  // The left operand's absent value is `none` here: a `T | null | undefined` left operand (`TsLean.Nilable`, T-P6-56) is
  // read through `val?` before (`nilableLogic`), both nils `none`.
  const inOption = (held: TsirType, inner: (term: string) => string | undefined) => (term: string): string | undefined => {
    const payload = ctx.names.fresh("present")
    const some = inner(payload)
    return some === undefined ? undefined : optionTest(term, payload, held, some, ctx)
  }
  // The value `own` (of TSIR type `ownType`) held as `carrier`: itself, or the variant of its `typeof` tag of a union.
  const asHeld = (ownType: TsirType, carrier: TsirType): ((term: string) => string | undefined) | undefined => {
    if (tyOf(carrier, ctx) === tyOf(ownType, ctx)) return (term) => truthiness(term, ownType, ctx)
    const union = typeofUnionOf(carrier, decls)
    const tag = memberTagOf(ownType, decls)
    // A union without a member of the left operand's tag has no conversion into it (`convert.ts#intoTypeofUnion`).
    if (union === undefined || tag === undefined) return undefined
    return (term) => memberTest(term, union, (at, member) => (at === tag ? ownType : member), ctx)
  }
  if (optionL) {
    // `optionL` holds only for an `option` left operand (the `k` test narrows it for the compiler).
    if (expr.l.type.k !== "option") return undefined
    const inner = asHeld(expr.l.type.some, expr.type)
    return inner === undefined ? undefined : inOption(expr.type, inner)
  }
  const direct = asHeld(expr.l.type, landed)
  if (direct !== undefined) {
    // A value of a union is tested through `Option.any` of `some` of it (T-P6-192). The binding is a `let` whose value Lean may
    // not have finished (`.number (n ?? 0)`): it reduced a `match` on the name, bare or applied, into that value to decide the
    // `Prop` of the `if`, and was stuck. `Option.any` is not reduced there.
    if (typeofUnionOf(landed, decls) === undefined) return direct
    const test = inOption(landed, direct)
    return (term) => test(`(some ${term})`)
  }
  const at = resolve(landed)
  if (at.k !== "option") return undefined
  const inner = asHeld(expr.l.type, at.some)
  if (inner === undefined) return undefined
  const test = inOption(at.some, inner)
  return at.none === "both" ? (term) => test(`(TsLean.Nilable.val? ${term})`) : test
}

/** A part of a string concatenation as a `JsString` (ECMA-262 §7.1.17
 * ToString): `pure` a pure `JsString` term, or `monadic` a `JsResult ε
 * String` term to bind first (a number: `JsNum.toJsString`, exact for an
 * integer and the named values, a model failure for the value-erased `frac`
 * and an unsafe integer — never a guessed string). */
export function stringPart(term: string, type: TsirType, ctx: DeclarationScope, entered: ReadonlySet<string> = new Set()): { readonly pure: string; readonly monadic?: undefined } | { readonly pure?: undefined; readonly monadic: string } | undefined {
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
      return typeof type.value === "string" ? { pure: term } : typeof type.value === "number" ? { monadic: `TsLean.JsNum.toJsString ${term}` } : stringPart(term, { k: "bool" }, ctx, entered)
    case "undef":
    case "void":
      return { pure: str("undefined") }
    case "null":
      return { pure: str("null") }
    case "option": {
      if (type.none === "both") return undefined
      const absent = type.none === "null" ? "null" : "undefined"
      // A fresh binder (T-P2-116), never a fixed `v` that could capture a source `v`.
      const payload = ctx.names.fresh("present")
      const some = stringPart(payload, type.some, ctx, entered)
      if (some === undefined) return undefined
      const present = some.monadic !== undefined ? some.monadic : `pure (${some.pure}).toString`
      if (some.monadic === undefined) return { pure: `(match ${term} with | some ${payload} => ${some.pure} | none => ${str(absent)})` }
      return { monadic: `(match ${term} with | some ${payload} => ${present} | none => pure ${leanStringLiteral(absent)})` }
    }
    case "ref": {
      // Through the declaration lens (T-VAL-08). An alias-only cycle, an unknown id, a record or a union has no string
      // part; `entered` (the refs already expanded) stops a type recursive through an alias and an option.
      if (entered.has(type.decl)) return undefined
      const resolved = typeTable(declsOf(ctx)).resolve(type)
      if (resolved.k === "decl") return resolved.decl.k === "enum" ? { pure: term } : undefined
      if (resolved.k === "type") return stringPart(term, resolved.ty, ctx, new Set([...entered, type.decl]))
      return undefined
    }
    default:
      return undefined
  }
}

/** `a[i]` / `s[i]` (T-BLT-13): the bracket read is a property lookup, so it is
 * `TsLean.Array.getIndex` / `TsLean.JsString.get` (pure `Option`: a negative,
 * fractional, `NaN`, infinite or out-of-range index is `undefined`), never the
 * `.at()` models (a negative index counts from the end there; their rows are in `facade.ts`).
 * The read is pure, so it binds nothing itself; the operands keep their own
 * bindings. With `unwrap` the option is narrowed to the element type the
 * front-end assigned; without it the option is kept (`const x = a[i]; if (x ===
 * undefined) …` compares the option itself). */
export function emitIndex(expr: Extract<TsirExpr, { readonly k: "index" }>, ctx: DeclarationScope, unwrap: boolean): Emission {
  const tuple = receiverTuple(expr.arr.type, ctx)
  if (tuple !== undefined) return emitTupleRead(expr, tuple, ctx, unwrap)
  // `o[k]` of a string-keyed plain object (the `map` marked `plain`) is its own-property read (T-P2-158). An ES `Map` (no
  // marker) has no element read (T-P2-143): `getIndex` on a `JsMap` does not elaborate.
  const plainObject = plainObjectOf(expr.arr.type, ctx)
  if (plainObject !== undefined) return emitPlainObjectRead(expr.arr, plainObject, { expr: expr.index }, expr.type, ctx, unwrap)
  if (mapReceiver(expr.arr.type, ctx)) {
    return refuse("TSL-E500", "an element read `[…]` of an ES `Map` value has no emission: a `Map` holds its entries apart from its properties (`get` reads an entry)")
  }
  const types = declResolver(declsOf(ctx))
  const arr = chainOption(emitExpr(expr.arr, ctx), expr.arr.type, types)
  const idx = emitExpr(expr.index, ctx)
  // `v[k]` of an `unknown` value the checker narrowed to an object, at a string key (T-P0-45): its own property
  // (`TsLean.Unknown.getProp`); a key it does not own reads the prototype chain, a model failure.
  if (isUnknownType(expr.arr.type)) {
    const bound = bindMonadic("prop", `TsLean.Unknown.getProp ${arg(arr.doc)} ${arg(idx.doc)}`, ctx)
    return carrierAt({ bindings: [...arr.bindings, ...idx.bindings, bound.binding], doc: ident(bound.name) }, expr.type, ctx)
  }
  // `o?.a[i]`: the receiver is the chain's `T | undefined` (the checker accepts
  // the plain `[i]` only because the chain short-circuits). An absent receiver
  // is an absent element, and the index is not evaluated (T-BLT-10). Either nil of a `T | null | undefined` is that absent
  // receiver (`chainOption`, T-P6-207).
  const payload = chainPayload(expr.arr.type, types)
  const chained = payload !== undefined
  const receiver = baseTypeOf(payload ?? expr.arr.type, declsOf(ctx))
  // Only a string and an array have elements, at a number: a key of anything else, or a string key, names a property, which a
  // type predicate may claim (`x["z"]`, T-P6-244).
  if (!["str", "array"].includes(receiver.k) || !isNumberPayload(presentType(expr.index.type, ctx))) {
    const key = expr.index.k === "lit" ? JSON.stringify(expr.index.value) : "…"
    return refuse("TSL-E500", `the read \`[${key}]\` of a \`${typeName(receiver, ctx)}\` has no emission: a string and an array are read at a number, and nothing else is read by a key`)
  }
  const fn = receiver.k === "str" ? "TsLean.JsString.get" : "TsLean.Array.getIndex"
  // `xs: (W | undefined)[]`: `getIndex` is `Option (Option W)`, and an element `undefined` and an index out of range are
  // one JavaScript value, so the read is joined here, once, for the plain, the chained and the effectful form below.
  const elementOption = elementOptionOf(expr.arr.type, types, "an array index read")
  const element = (a: LeanDoc, i: LeanDoc): LeanDoc => flattenOption(app(ident(fn), a, i), elementOption)
  let bindings: readonly string[]
  let read: LeanDoc
  if (!chained) {
    bindings = [...arr.bindings, ...idx.bindings]
    read = element(arr.doc, idx.doc)
  } else if (idx.bindings.length === 0) {
    const present = ctx.names.fresh("present")
    bindings = arr.bindings
    read = app(ident("_root_.Option.bind"), arr.doc, lambda([present], element(ident(present), idx.doc)))
  } else {
    // The index has bindings (it can fail): they run only on a present receiver.
    const present = ctx.names.fresh("present")
    const at = bindMonadic("idx", "", ctx)
    bindings = [
      ...arr.bindings,
      `${at.binding}match ${render(arr.doc)} with`,
      `  | some ${present} => do`,
      ...indentBlock([...idx.bindings, `pure ${arg(element(ident(present), idx.doc))}`], 4),
      "  | none => pure none",
    ]
    read = ident(at.name)
  }
  return emitAbsentableRead(expr, { bindings, doc: read }, ctx, unwrap)
}

/** The index read `expr` whose Lean value `read` is an `Option`, `none` where the read is `undefined`: an element out of range,
 * or an element or a member of a receiver that is absent. It is taken to the type of the node; `unwrap` as in {@link emitIndex}. */
function emitAbsentableRead(expr: Extract<TsirExpr, { readonly k: "index" }>, { bindings, doc: read }: Emission, ctx: DeclarationScope, unwrap: boolean): Emission {
  // An `unknown` element or member (T-P6-100): `undefined` is a value of the carrier, so one that is not there is
  // that value, never an option.
  if (readsCarrierElement(expr, declsOf(ctx))) return carrierAt({ bindings, doc: raw(`(${arg(read)}.getD TsLean.Unknown.undef)`) }, expr.type, ctx)
  if (isOptionType(expr.type) || isNilType(expr.type)) return { bindings, doc: read }
  if (!unwrap) {
    // The kept option holds the kinds, or the variant, the checker narrowed the element to (T-P6-104, T-P6-113).
    const narrow = presentNarrowing(expr, "kind", ctx)
    if (narrow !== undefined) return optionOfNarrowed({ bindings, doc: read }, narrow, false, "elem", ctx)
    const kept = { ...expr, type: { k: "option", some: expr.type, none: "undef" } } as const
    return claimedContainer(kept, ctx)?.narrow({ bindings, doc: read }) ?? { bindings, doc: read }
  }
  const some = bindMonadic("idx_some", `${arg(read)}.getDM (${NARROW_FAIL})`, ctx)
  return presentNarrowed(expr, { bindings: [...bindings, some.binding], doc: ident(some.name) }, ctx)
}

/** An element, a tuple member, a property or a field that is the `unknown` carrier, at the type it is read: the carrier itself, or the kind the
 * checker narrowed the read to (`typeof xs[0] === "string" ? xs[0].length : 0`), extracted as from a local declared
 * `unknown` (`narrow`), a wrong narrowing a model failure. */
function carrierAt(read: Emission, useType: TsirType, ctx: DeclarationScope): Emission {
  if (isUnknownType(useType)) return read
  const extractor = unknownExtractor(useType)
  if (extractor === undefined) return refuse("TSL-E500", `an \`unknown\` element read at \`${useType.k}\` has no narrowing of the carrier`)
  const bound = bindMonadic("elem_kind", `(${extractor} ${arg(read.doc)}).getDM (${NARROW_FAIL})`, ctx)
  return { bindings: [...read.bindings, bound.binding], doc: ident(bound.name) }
}

/** T-BLT-15, the ONE place a nested option is decided: the element type of an array receiver, the value type of a map
 * receiver (`Map#get`, T-P2-138), aliases followed and an optional-chain receiver looked through, when it is itself an
 * option, as that option; `undefined` for any other receiver.
 * The decision is made from the TSIR type, never from emitted text.
 *
 * JavaScript has one `undefined`: an element `undefined` and an index out of range (or a `find` that misses) are the same
 * value, so the Lean read of an element, `Option (Option W)`, is joined to `Option W`. That is only sound when the element's
 * own absent value IS `undefined`; an element `W | null` would conflate `null` with the absent index, so it is refused
 * (an element of `W | null` read as `W | null | undefined`, the option of both nils since T-P6-56, is that case). A payload that is an option too is refused, loud:
 * no path may emit a nested option. */
function elementOptionOf(receiver: TsirType, types: TypeResolver, construct: string): Extract<TsirType, { readonly k: "option" }> | undefined {
  const resolved = types.resolve(receiver)
  const container = resolved.k === "option" ? types.resolve(resolved.some) : resolved
  if (container.k !== "array" && container.k !== "map") return undefined
  const element = types.resolve(container.k === "array" ? container.elem : container.value)
  if (element.k !== "option") return undefined
  const holds = container.k === "array" ? "an array whose elements" : "a map whose values"
  if (element.none !== "undef") {
    return refuse("TSL-E500", `${construct} over ${holds} are \`T | ${element.none === "null" ? "null" : "null | undefined"}\` has no emission: \`null\` and the absent \`undefined\` would become one value`)
  }
  assertNoNestedOption(element, types, `${construct} over ${holds} are options of options`)
  return element
}

/** The structural guard of the class (T-BLT-15): a TSIR type whose Lean type would be `Option (Option _)` has no
 * emission. `leanType` maps an `option` to `Option`, so an option of an option is the nested option; the front never
 * records one (a union has one `undefined`), the flatten removes the ones a read creates, and this refuses any other path
 * loudly, naming the construct. */
function assertNoNestedOption(type: TsirType, types: TypeResolver, construct: string): void {
  const resolved = types.resolve(type)
  if (resolved.k === "option" && types.resolve(resolved.some).k === "option") {
    refuse("TSL-E500", `${construct} has a nested option type (\`Option (Option _)\`): \`undefined\` is one value in JavaScript, so the model has one absent value per type`)
  }
}

/** Join `Option (Option W)` into `Option W` (`_root_.Option.join`, T-P2-55) when the element read is nested
 * ({@link elementOptionOf}); the read as it is otherwise. The single flatten point: `emitIndex`, the element-reader rows
 * (`FacadeRow.elementResult`) and the optional-chain helper all go through it. */
function flattenOption(read: LeanDoc, elementOption: TsirType | undefined): LeanDoc {
  return elementOption === undefined ? read : app(ident("_root_.Option.join"), read)
}

type TupleType = Extract<TsirType, { readonly k: "tuple" }>

/** The tuple a type is, looking through aliases (`undefined` when it is not one; an option of a tuple is not). */
function tupleOf(type: TsirType, ctx: DeclarationScope): TupleType | undefined {
  return tupleOfType(type, declsOf(ctx))
}

type MapType = Extract<TsirType, { readonly k: "map" }>

/** The string-keyed plain object (`Record<string, V>`, `{ [k: string]: V }`: the `map` marked `plain`, T-P2-158) a
 * receiver holds, aliases followed, or the payload of an option of one through an optional chain; `undefined` otherwise. */
function plainObjectOf(type: TsirType, ctx: DeclarationScope): MapType | undefined {
  const decls = declsOf(ctx)
  const resolved = unaliased(type, decls)
  const held = resolved.k === "option" ? unaliased(resolved.some, decls) : resolved
  return held.k === "map" && held.plain === true ? held : undefined
}

/** `o[k]`, `o.k`, `o?.[k]`, `o?.k` of a string-keyed plain object (T-P2-158): `TsLean.JsMap.ownGetM`, the own value, a key
 * the object does not own `none` (`undefined`), and a key it does not own that `Object.prototype` defines (`toString`,
 * `constructor`, `__proto__`, …) a model failure. The read's type decides the result: an option-typed read (the
 * `noUncheckedIndexedAccess` type, an optional chain, a value type `V | undefined`) keeps the option, joined once when the
 * value is itself an option (one `undefined` in JavaScript); a read typed as the value (the flag off, where the front
 * kept it) narrows it, an absent key a model failure, never a wrong value. With `unwrap` false the option is kept for the
 * caller (`const x = o[k]`). A read at a type narrowed from the value type, and a value `V | null` (whose `null` the absent
 * `undefined` would join), are refused. An optional-chain receiver evaluates the key only when present. */
function emitPlainObjectRead(receiver: TsirExpr, map: MapType, key: { readonly name: string } | { readonly expr: TsirExpr }, readType: TsirType, ctx: DeclarationScope, unwrap: boolean): Emission {
  const decls = declsOf(ctx)
  const value = unaliased(map.value, decls)
  if (value.k === "option" && value.none !== "undef") {
    return refuse("TSL-E500", "a property read of a string-keyed plain object whose values are `V | null` has no emission: `null` and the absent `undefined` would become one value")
  }
  const read = unaliased(readType, decls)
  const readPayload = read.k === "option" ? unaliased(read.some, decls) : read
  const valuePayload = value.k === "option" ? unaliased(value.some, decls) : value
  if (JSON.stringify(readPayload) !== JSON.stringify(valuePayload)) {
    return refuse("TSL-E500", "a property read of a string-keyed plain object at a type narrowed from its value type has no emission: the own-property read yields the value type")
  }
  const types = declResolver(decls)
  const obj = chainOption(emitExpr(receiver, ctx), receiver.type, types)
  const k: Emission = "name" in key ? { bindings: [], doc: raw(jsStringTerm(key.name)) } : emitExpr(key.expr, ctx)
  const lookup = (o: LeanDoc): string => `TsLean.JsMap.ownGetM ${arg(o)} ${arg(k.doc)}`
  let bindings: readonly string[]
  let found: string
  if (chainPayload(receiver.type, types) === undefined) {
    const own = bindMonadic("own", lookup(obj.doc), ctx)
    bindings = [...obj.bindings, ...k.bindings, own.binding]
    found = own.name
  } else {
    // `o?.[k]`: an absent receiver is an absent property, and the key is not evaluated (as `emitIndex` does).
    const present = ctx.names.fresh("present")
    const own = bindMonadic("own", "", ctx)
    bindings = [
      ...obj.bindings,
      `${own.binding}match ${render(obj.doc)} with`,
      `  | some ${present} => do`,
      ...indentBlock([...k.bindings, lookup(ident(present))], 4),
      "  | none => pure none",
    ]
    found = own.name
  }
  const option: LeanDoc = value.k === "option" ? app(ident("_root_.Option.join"), ident(found)) : ident(found)
  if (!unwrap || read.k === "option") return { bindings, doc: option }
  const some = bindMonadic("own_some", `${arg(option)}.getDM (${NARROW_FAIL})`, ctx)
  return { bindings: [...bindings, some.binding], doc: ident(some.name) }
}

/** Is the receiver a `map` (aliases followed), or an option of one through an optional chain (T-P2-143)? */
function mapReceiver(type: TsirType, ctx: DeclarationScope): boolean {
  const decls = declsOf(ctx)
  const resolved = unaliased(type, decls)
  return (resolved.k === "option" ? unaliased(resolved.some, decls) : resolved).k === "map"
}

/** The tuple an optional-chain-aware receiver holds: the tuple itself, or the payload of an option of one. */
function receiverTuple(type: TsirType, ctx: DeclarationScope): TupleType | undefined {
  return tupleOf(chainPayload(type, declResolver(declsOf(ctx))) ?? type, ctx)
}

/** The component `i` of `n` of a right-nested product `A × B × C` (a one-component tuple is its component):
 * `p.1`, `p.2.1`, `p.2.2`. */
export function tupleProjection(term: string, i: number, n: number): string {
  if (n === 1) return term
  return `${term}${".2".repeat(i)}${i === n - 1 ? "" : ".1"}`
}

/** `t[k]` on a tuple (T-CHK-06 audit rows 1, 2): the projection of the product, for a literal in-range `k`. A tuple's
 * members have their own types, so a computed index has no single element type: it is refused. The read is pure and cannot
 * miss, so it binds only through its receiver; one through an optional chain is absent where the tuple is
 * ({@link emitChainedTupleRead}). */
function emitTupleRead(expr: Extract<TsirExpr, { readonly k: "index" }>, tuple: TupleType, ctx: DeclarationScope, unwrap: boolean): Emission {
  const k = expr.index.k === "lit" && typeof expr.index.value === "number" ? expr.index.value : undefined
  if (k === undefined || !Number.isInteger(k)) {
    return refuse("TSL-E500", "a tuple read at a computed index (`t[i]`) has no emission: the members have different types, so the read has no single element type (a literal index reads a member)")
  }
  if (k < 0 || k >= tuple.elems.length) return refuse("TSL-E500", `a tuple read at index ${k} is outside the ${tuple.elems.length} members of the tuple`)
  const arr = emitOperand(expr.arr, ctx)
  if (chainPayload(expr.arr.type, declResolver(declsOf(ctx))) !== undefined) return emitChainedTupleRead(expr, arr, tuple, k, ctx, unwrap)
  const read = raw(tupleProjection(arg(arr.doc), Object.is(k, -0) ? 0 : k, tuple.elems.length))
  if (readsCarrierElement(expr, declsOf(ctx))) return carrierAt({ bindings: arr.bindings, doc: read }, expr.type, ctx)
  if (!tupleReadNarrows(expr, declsOf(ctx))) return presentNarrowed(expr, { bindings: arr.bindings, doc: read }, ctx)
  // A `T | null | undefined` member (`TsLean.Nilable`, T-P6-56, review F1) read where the checker narrowed away one nil:
  // the option of the other, as for a local (`narrow`) or a record field.
  const both = bothOption(tuple.elems[Object.is(k, -0) ? 0 : k]!, ctx) !== undefined
  const narrowedTo = declResolver(declsOf(ctx)).resolve(expr.type)
  if (both && narrowedTo.k === "option") {
    const narrowing = narrowedTo.none === "null" ? "notUndef?" : "notNull?"
    const some = bindMonadic("tup_some", `(TsLean.Nilable.${narrowing} ${arg(read)}).getDM (${NARROW_FAIL})`, ctx)
    return { bindings: [...arr.bindings, some.binding], doc: ident(some.name) }
  }
  // An optional member read at its value type: the checker narrowed it; unwrap like a narrowed local (a wrong
  // narrowing is a model failure, never a wrong value). A `T | null | undefined` member's payload is its `val?`.
  const some = bindMonadic("tup_some", `${both ? `(TsLean.Nilable.val? ${arg(read)})` : arg(read)}.getDM (${NARROW_FAIL})`, ctx)
  return presentNarrowed(expr, { bindings: [...arr.bindings, some.binding], doc: ident(some.name) }, ctx)
}

/** `t?.[k]` (T-P6-216), `arr` the value of a receiver that may be `undefined`, `null` or both: the projection of the payload,
 * as for a field of a record (`o?.f`), and `undefined` at either nil. The `undefined` of an optional member and the one of an
 * absent tuple are one value, so such a member is bound. A member that holds `null` would keep it apart from the chain's
 * `undefined`, which the chain's `Option` cannot: refused, as a field and an element are. */
function emitChainedTupleRead(expr: Extract<TsirExpr, { readonly k: "index" }>, arr: Emission, tuple: TupleType, k: number, ctx: DeclarationScope, unwrap: boolean): Emission {
  const types = declResolver(declsOf(ctx))
  const member = types.resolve(tuple.elems[k]!)
  if (member.k === "null" || (member.k === "option" && member.none !== "undef")) {
    return refuse("TSL-E500", `a read \`t?.[${k}]\` of a member that holds \`null\` has no emission: \`null\` and the \`undefined\` of an absent tuple would become one value`)
  }
  const present = chainOption(arr, expr.arr.type, types)
  const projection = `(fun o => ${tupleProjection("o", k, tuple.elems.length)})`
  const read = member.k === "option" ? `(_root_.Option.bind ${arg(present.doc)} ${projection})` : `(_root_.Option.map ${projection} ${arg(present.doc)})`
  return emitAbsentableRead(expr, { bindings: present.bindings, doc: raw(read) }, ctx, unwrap)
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
  if (expr.k === "libConst" && builtinConstant(expr.model)?.value === "undefined") return "undef"
  if (expr.k === "lit" && expr.value === null) return "null"
  return undefined
}

/** The nil an operand of `===` always is: a nil constant, or an operand whose type is `null` or `undefined` (a parameter
 * typed `null`, `const NIL = null`, a read narrowed to a nil; T-P0-45 review F9). `void` is not one: a `() => void`
 * slot may hold a function that returns a value. */
function nilOperandKind(expr: TsirExpr): NilKind | undefined {
  return nilConstKind(expr) ?? (expr.type.k === "null" ? "null" : expr.type.k === "undef" ? "undef" : undefined)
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

/** Is the Lean value of `expr` a `TsLean.Nilable` (T-P6-56): of a `T | null | undefined` type, or a local declared at one and
 * read where the checker narrowed it (the local still holds the three-case carrier)? A record field or a tuple member
 * declared at one is not: its read is emitted at the narrowed type (`notUndef?` / `notNull?` / `val?`, review F1). */
function nilableCarrier(expr: TsirExpr, ctx: DeclarationScope): boolean {
  const both = (t: TsirType): boolean => {
    const resolved = declResolver(declsOf(ctx)).resolve(t)
    return resolved.k === "option" && resolved.none === "both"
  }
  if (both(expr.type)) return true
  if (expr.k !== "var") return false
  const declared = localType(String(expr.ref), ctx)
  return declared !== undefined && both(declared)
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

/** Does the operand's type hold a union of primitive members (alone, or as an option's payload)? */
function typeofUnionOperand(type: TsirType, ctx: DeclarationScope): boolean {
  const resolved = declResolver(declsOf(ctx)).resolve(type)
  return typeofUnionOf(resolved.k === "option" ? resolved.some : resolved, declsOf(ctx)) !== undefined
}

/** The Lean `JsString` term of `typeof term` for a value of `type` (ECMA-262 §13.5.3), or `undefined` when the type
 * does not fix it: a union of primitive members is its constructor's tag (`Sum_X.tsTypeof`, T-P6-08), any other type
 * with a fixed tag is that tag, and an option is its absent value's tag when `none` (`undefined`, or `object` for
 * `null`), its payload's when `some`. */
function typeofTerm(type: TsirType, term: string, ctx: DeclarationScope): string | undefined {
  const resolved = declResolver(declsOf(ctx)).resolve(type)
  const of = (t: TsirType, x: string): string | undefined => {
    const union = typeofUnionOf(t, declsOf(ctx))
    if (union !== undefined) return `(${typeofFnName(ctx.lean, union)} ${x})`
    const tag = typeofTag(declResolver(declsOf(ctx)).resolve(t), ctx)
    return tag === undefined ? undefined : jsStringTerm(tag)
  }
  if (resolved.k !== "option") return of(resolved, term)
  if (resolved.none === "both") return undefined
  // A fresh binder (T-P2-116), as every other binder of an option's payload.
  const payload = ctx.names.fresh("present")
  const some = of(resolved.some, payload)
  if (some === undefined) return undefined
  return `(match ${term} with | some ${payload} => ${some} | none => ${jsStringTerm(resolved.none === "undef" ? "undefined" : "object")})`
}

/** The Lean `Bool` term of `Array.isArray(term)` (ECMA-262 §23.1.2.2) for a value of a union of primitive members, or
 * of an option of one (T-P6-22): the value is an array exactly when it holds the union's array member, the only member
 * of tag `object` (`tsir/0.16`); an absent value (`undefined` or `null`) is none. A union without an array member
 * answers `false`: from its constructor alone, or because its object members are a `Date` (T-P6-57) and a record (T-P6-108,
 * whose located reliance the front end records: a value typed as the record is no array, EL-COMP-007 §6). `undefined` when the type holds no such union, or is the option of both
 * nils (refused by the caller, as for any type). */
function unionIsArrayTerm(type: TsirType, term: string, ctx: DeclarationScope): string | undefined {
  const resolved = declResolver(declsOf(ctx)).resolve(type)
  if (resolved.k === "option" && resolved.none === "both") return undefined
  const union = typeofUnionOf(resolved.k === "option" ? resolved.some : resolved, declsOf(ctx))
  if (union === undefined) return undefined
  if (hasDateMember(union, declsOf(ctx)) || hasRecordMember(union, declsOf(ctx))) return "false"
  const test = (x: string): string => `(${typeofFnName(ctx.lean, union)} ${x} == ${jsStringTerm("object")})`
  if (resolved.k !== "option") return test(term)
  // A fresh binder (T-P2-116), as in `typeofTerm`.
  const payload = ctx.names.fresh("present")
  return `(match ${term} with | some ${payload} => ${test(payload)} | none => false)`
}

/** The Lean `Bool` term of `term instanceof Date` (ECMA-262 §13.10.2, §7.3.21; T-P6-57) for a value typed `Date`, a value
 * of a union of primitive members and a `Date` (`string | Date`), or an option of one (of either nil, or of both). A
 * value typed `Date` has %Date.prototype% on its prototype chain (realm assumption 7, the test's located reliance); a
 * primitive, `undefined` and `null` are no objects (§7.3.21 step 3). So the test is that of the union's `.object`
 * constructor, its only `Date`; a union that also has a record member (T-P6-108) answers `"object"` to `typeof` for both, so
 * the constructor itself is tested. `undefined` when the type holds no `Date`. */
function instanceofDateTerm(type: TsirType, term: string, ctx: DeclarationScope): string | undefined {
  const decls = declsOf(ctx)
  const resolved = declResolver(decls).resolve(type)
  const held = resolved.k === "option" ? declResolver(decls).resolve(resolved.some) : resolved
  const union = typeofUnionOf(held, decls)
  if (union === undefined ? !isDateValueType(held) : !hasDateMember(union, decls)) return undefined
  const test = (x: string): string =>
    union === undefined ? "true"
    : hasRecordMember(union, decls) ? `(${typeofAsFnName(ctx.lean, union, "object")} ${x}).isSome`
    : `(${typeofFnName(ctx.lean, union)} ${x} == ${jsStringTerm("object")})`
  if (resolved.k !== "option") return test(term)
  const option = resolved.none === "both" ? `(TsLean.Nilable.val? ${term})` : term
  const present = union === undefined ? "_" : ctx.names.fresh("present")
  return optionTest(option, present, resolved.some, test(present), ctx)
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

/** `isUndef` / `isNull` / `isArray` of a value of `type`, decided by the type as {@link typeofDecision} decides `typeof`:
 * a boolean when the answer is constant, `"none"`/`"some"` when it is exactly "absent"/"present", `undefined` when the
 * type does not fix it (an opaque or library type, alone or in an option). */
function typeTestDecision(op: "isUndef" | "isNull" | "isArray", type: TsirType, ctx: DeclarationScope): boolean | "none" | "some" | undefined {
  /** The answer for a value of a non-option type: a list (array, tuple) is an array, `undefined`/`void` is
   * `undefined`, `null` is `null`; a union of kinds is no nil, and every other type whose `typeof` is fixed is none of them. */
  const hit = (t: TsirType): boolean | undefined => {
    if (op === "isArray" && (t.k === "array" || t.k === "tuple")) return true
    if (op === "isUndef" && (t.k === "undef" || t.k === "void")) return true
    if (op === "isNull" && t.k === "null") return true
    if (op !== "isArray" && typeofUnionOf(t, declsOf(ctx)) !== undefined) return false
    return typeofTag(t, ctx) === undefined ? undefined : false
  }
  if (type.k !== "option") return hit(type)
  // `T | null | undefined` (`TsLean.Nilable`, T-P6-56): left undecided, so the runtime test is refused (`TSL-E500`).
  if (type.none === "both") return undefined
  const noneHit = op === "isUndef" ? type.none === "undef" : op === "isNull" ? type.none === "null" : false
  const someHit = hit(type.some)
  if (someHit === undefined) return undefined
  return noneHit && someHit ? true : !noneHit && !someHit ? false : noneHit ? "none" : "some"
}

/** The type a strict-equality operand is compared at: a literal's own kind (a `switch` label is synthesised as a `lit`
 * whose recorded type is not its kind, `stmt.ts`), otherwise its type through aliases. */
function comparedType(side: TsirExpr, ctx: DeclarationScope): TsirType {
  if (side.k === "lit" && (typeof side.value === "string" || typeof side.value === "number" || typeof side.value === "boolean")) return { k: "lit", value: side.value }
  return declResolver(declsOf(ctx)).resolve(side.type)
}

/** `a === b` (or `!==`) when an operand is a union of primitive members, or an `Option` of one against a present or an
 * optional value (T-P6-08): IsStrictlyEqual (ECMA-262 §7.2.15) is `false` across kinds; within one kind a number compares by
 * `JsNum.strictEq` (`NaN` equals nothing, a `frac` is a model failure: the `num` relation's row), any other kind by
 * value. The test is one monadic binding, a `match` on each union operand's constructor. `undefined` when no operand
 * is such a union. */
function typeofUnionEquality(expr: Extract<TsirExpr, { readonly k: "eq" }>, l: Emission, r: Emission, ctx: DeclarationScope): Emission | undefined {
  const decls = declsOf(ctx)
  const lt = comparedType(expr.l, ctx)
  const rt = comparedType(expr.r, ctx)
  const unionIn = (t: TsirType): boolean => typeofUnionOf(t.k === "option" ? t.some : t, decls) !== undefined
  if (!unionIn(lt) && !unionIn(rt)) return undefined
  /** A pattern variable, or `_` where its arm does not read it (Lean's unused-variable linter). */
  const binder = (x: string, body: string): string => (new RegExp(`(?<![\\w'])${x}(?![\\w'])`).test(body) ? x : "_")
  /** The monadic `Bool` term comparing `a : at` with `b : bt`. */
  const compare = (a: string, at: TsirType, b: string, bt: TsirType): string => {
    if (at.k === "option" && bt.k === "option") {
      // Both optional: two present values compare as below; two absent values are equal only when they are the same
      // nil (`undefined === undefined`, never `null === undefined`); one absent and one present are unequal.
      // A `T | null | undefined` operand (`TsLean.Nilable`, T-P6-56) is refused before (`case "eq"`); were one to reach
      // here, its `some` pattern would not elaborate against the `Nilable` carrier (a Lean error, never a wrong answer).
      const x = ctx.names.fresh("eqx")
      const y = ctx.names.fresh("eqy")
      const inner = compare(x, at.some, y, bt.some)
      return `(match ${a}, ${b} with | some ${binder(x, inner)}, some ${binder(y, inner)} => ${inner} | none, none => pure ${at.none === bt.none} | _, _ => pure false)`
    }
    if (at.k === "option" || bt.k === "option") {
      // One side optional, the other present (a nil literal is decided above): absent is unequal.
      const [o, ot, p, pt] = at.k === "option" ? [a, at, b, bt] : [b, bt as Extract<TsirType, { k: "option" }>, a, at]
      const x = ctx.names.fresh("eqx")
      const inner = o === a ? compare(x, ot.some, p, pt) : compare(p, pt, x, ot.some)
      return `(match ${o} with | some ${binder(x, inner)} => ${inner} | none => pure false)`
    }
    for (const [u, ut, isLeft] of [[a, at, true], [b, bt, false]] as const) {
      const union = typeofUnionOf(ut, decls)
      if (union === undefined) continue
      const tags = memberTags(union, decls)
      const x = ctx.names.fresh("eqx")
      const arms = union.members.map((member, i) => {
        const inner = isLeft ? compare(x, member, b, bt) : compare(a, at, x, member)
        return `| ${typeofCtorName(ctx.lean, union, tags[i]!)} ${binder(x, inner)} => ${inner}`
      })
      return `(match ${u} with ${arms.join(" ")})`
    }
    const aTag = memberTagOf(at, decls)
    const bTag = memberTagOf(bt, decls)
    if (aTag === undefined || bTag === undefined) throw new TranslatorRefusal("TSL-E500", "`===` of a union of primitive members with a value of no primitive kind has no emission")
    if (aTag !== bTag) return "pure false"
    // Two arrays (the array member of a union, T-P6-22), two `Date`s (T-P6-57) or two records (T-P6-108) are strictly equal when they are the
    // same object (ECMA-262 §7.2.15 step 6, SameValue): an identity the model's values do not carry, so it is not compared by value.
    if (aTag === "object" || aTag === "record") throw new TranslatorRefusal("TSL-E500", "`===` of two objects (the array, `Date` or record member of a union) compares object identity, which the model does not carry")
    return aTag === "number" ? `(TsLean.JsNum.strictEq ${a} ${b})` : `pure (${a} == ${b})`
  }
  const bound = bindMonadic("eq", compare(arg(l.doc), lt, arg(r.doc), rt), ctx)
  return { bindings: [...l.bindings, ...r.bindings, bound.binding], doc: expr.negate ? raw(`(!${bound.name})`) : ident(bound.name) }
}

/** `<`, `<=`, `>`, `>=` on operands that are not both numbers (T-P6-20, `tsir/0.13`), ECMA-262 IsLessThan (§7.2.13):
 *
 * - two strings (a `string`, a string literal, a string enum: one carrier, `JsString`) are the pure code-unit order
 *   `TsLean.JsString.<op>` (step 3);
 * - otherwise each operand becomes a `TsLean.JsStrNum`, a string or a number: a string or a number by its constructor, a
 *   union of string and number members (T-P6-08) by a `match` on its constructors, so the match on the two kinds is
 *   `TsLean.JsStrNum.<op>`'s own definition (two strings by code units, otherwise ToNumeric of both, StringToNumber for
 *   a string, then the number order, NaN false). It can fail like `Number(s)` and the `num` comparisons (a value the
 *   number model erases), so it is one monadic binding.
 *
 * The operands are emitted left to right; a `rel` holds no other operand (the front refuses it, TSL-E212), so any other
 * kind here is an internal refusal. */
function emitRel(expr: Extract<TsirExpr, { readonly k: "rel" }>, ctx: DeclarationScope): Emission {
  const l = emitExpr(expr.l, ctx)
  const r = emitExpr(expr.r, ctx)
  const bindings = [...l.bindings, ...r.bindings]
  const decls = declsOf(ctx)
  const lt = comparedType(expr.l, ctx)
  const rt = comparedType(expr.r, ctx)
  const lUnion = typeofUnionOf(lt, decls)
  const rUnion = typeofUnionOf(rt, decls)
  const lTag = lUnion === undefined ? memberTagOf(lt, decls) : undefined
  const rTag = rUnion === undefined ? memberTagOf(rt, decls) : undefined
  if (lTag === "string" && rTag === "string") return { bindings, doc: raw(`(TsLean.JsString.${expr.op} ${arg(l.doc)} ${arg(r.doc)})`) }
  /** The `JsStrNum` term of one operand. */
  const operand = (term: string, union: TypeofUnionDecl | undefined, tag: string | undefined, type: TsirType): string => {
    if (union !== undefined) {
      const x = ctx.names.fresh("relx")
      const arms = memberTags(union, decls).map((member) => {
        if (member !== "string" && member !== "number") throw new TranslatorRefusal("TSL-E500", `a relational comparison of a union with a \`${member}\` member has no emission (only string and number members are compared)`)
        return `| ${typeofCtorName(ctx.lean, union, member)} ${x} => TsLean.JsStrNum.${member === "string" ? "str" : "num"} ${x}`
      })
      return `(match ${term} with ${arms.join(" ")})`
    }
    if (tag === "string") return `(TsLean.JsStrNum.str ${term})`
    if (tag === "number") return `(TsLean.JsStrNum.num ${term})`
    throw new TranslatorRefusal("TSL-E500", `a relational comparison of a \`${type.k}\` operand has no emission (only strings, numbers and unions of them are compared)`)
  }
  const call = `TsLean.JsStrNum.${expr.op} ${operand(arg(l.doc), lUnion, lTag, lt)} ${operand(arg(r.doc), rUnion, rTag, rt)}`
  const bound = bindMonadic("rel", call, ctx)
  return { bindings: [...bindings, bound.binding], doc: ident(bound.name) }
}

/** Values of these types are never `undefined` or `null`, so a strict
 * comparison with either is statically false. A `lib` type is an object's; of the `opaque` types only a `Date`, a
 * `RegExp` and an error value are known to be (T-P6-183), and `unknown` is one that may hold a nil. */
function neverNullish(type: TsirType, ctx: DeclarationScope): boolean {
  switch (type.k) {
    case "num": case "bigint": case "str": case "bool": case "lit":
    case "array": case "tuple": case "map": case "set":
    case "fn": case "lib":
      return true
    case "opaque":
      return isDateValueType(type) || isRegExpValueType(type) || isErrorValueType(type)
    case "ref": {
      const decl = declsOf(ctx).get(type.decl)
      return decl !== undefined && (decl.k === "record" || decl.k === "enum" || decl.k === "union" || decl.k === "typeofUnion")
    }
    default:
      return false
  }
}

/** The list a `for…of` iterates (ECMA-262 §14.7.5): an array's elements, a
 * set's values in insertion order, a string's code points (§22.1.5) or a
 * map's entries in insertion order (§24.1.5), each a `[key, value]` pair
 * (T-P2-36). Any other iterable (a tuple, an option) has no emission. `open`: nothing in the loop gives the functions it
 * holds their type, so it carries its own (T-P6-190). */
export function iterableList(expr: TsirExpr, ctx: DeclarationScope, open = false): { readonly bindings: readonly string[]; readonly text: string } {
  const type = baseTypeOf(expr.type, declsOf(ctx))
  if (type.k !== "array" && type.k !== "set" && type.k !== "str" && type.k !== "map") {
    return refuse("TSL-E500", `\`for…of\` over a \`${type.k}\` value has no emission (arrays, sets, strings and maps only)`)
  }
  const read = emitExpr(expr, ctx)
  const e = open ? ascribed(read, expr.type, ctx) : read
  return { bindings: e.bindings, text: type.k === "array" ? render(e.doc) : iteratedList(arg(e.doc), type) }
}

/** What an iteration of the iterable `value` of `type` gives, as a list: see {@link iterableList}. */
export function iteratedList(value: string, type: TsirType): string {
  return type.k === "set" ? setValues(value, type.elem) : type.k === "str" ? codePoints(value) : type.k === "map" ? mapEntries(value, type.key) : value
}

/** The element type of a `for…of` over `type`, a {@link baseTypeOf} (see {@link iterableList}): a string's code point is a string, a map's
 * entry the pair `[key, value]` (a Lean product); `undefined` for an iterable without an emission. */
export function iterableElem(type: TsirType): TsirType | undefined {
  if (type.k === "array" || type.k === "set") return type.elem
  if (type.k === "str") return { k: "str" }
  if (type.k === "map") return { k: "tuple", elems: [type.key, type.value], readonly: false }
  return undefined
}

/** A string's code points (ECMA-262 §22.1.5.1, `%StringIteratorPrototype%.next`, through §11.1.4 CodePointAt) as a
 * `List JsString`: a high surrogate (0xD800–0xDBFF) followed by a low one (0xDC00–0xDFFF) is one element of two code
 * units, every other code unit (a lone surrogate included) an element of its own. The right fold pairs a unit with
 * the single-unit group after it. The closed term binds only `x`, `o`, `k`, `v` (the emitter's closed binders) and
 * spells the bounds in decimal; `s` is outside every binder. */
function codePoints(s: string): string {
  const pairs = "if (55296 : _root_.UInt16) ≤ x ∧ x ≤ 56319 ∧ (56320 : _root_.UInt16) ≤ k ∧ k ≤ 57343 then [x, k] :: v else [x] :: o"
  const step = `(fun (x : _root_.UInt16) (o : _root_.List (_root_.List _root_.UInt16)) => match o with | [k] :: v => ${pairs} | _ => [x] :: o)`
  return `(_root_.List.map (fun x => TsLean.JsString.ofUnits x.toArray) (_root_.List.foldr ${step} [] ${s}.units.toList))`
}

/** A map's entries in insertion order as a `List (K × V)`: `JsMap.entriesOf` yields `JsKey` keys, and a map keyed
 * by `K` only ever holds the key constructor `setKey(K)` builds (as for {@link setValues}). */
function mapEntries(map: string, key: TsirType): string {
  return `(_root_.List.filterMap (fun o => match o with | (${setKey(key)} k, v) => some (k, v) | _ => none) (TsLean.JsMap.entriesOf ${map}))`
}

/** The elements of a `JsSet` as a `List` of the element type: `JsSet.values`
 * yields `JsKey`s, and a set of `T` only ever holds the key constructor
 * `setKey(T)` builds, so the other constructors cannot occur. */
function setValues(set: string, elem: TsirType): string {
  return `(_root_.List.filterMap (fun k => match k with | ${setKey(elem)} x => some x | _ => none) (TsLean.JsSet.values ${set}))`
}

/** The built-in `length` row for a receiver type: the array row, or the string
 * row for a receiver that is a string of any type ({@link baseTypeOf}); `undefined` for any other type. */
function lengthRowOf(receiver: TsirType, ctx: DeclarationScope): string | undefined {
  const type = baseTypeOf(receiver, declsOf(ctx))
  if (type.k === "array") return "TsLean.Array.length"
  if (type.k === "str") return "TsLean.JsString.length"
  return undefined
}

/** Does a Lean value of the present type `type` answer a read of the property `name` (T-P6-223, T-P6-244)? A record does for the
 * fields it declares, and a string, an array, a set and a map for the one property the model gives each. The Lean value of any
 * other type has no property, whatever a type predicate or an intersection claims of it, and Lean's own projection must not be
 * asked: `x.toBool` finds every function of the namespace of the type, `TsLean.JsString.toBool` for one. A tagged union, the
 * tag of a variant, a plain object and a tuple are read before. */
function hasProperty(type: TsirType, name: string, ctx: DeclarationScope): boolean {
  if (fieldTypeOf(type, name, ctx) !== undefined) return true
  if (name === "size") return type.k === "set" || type.k === "map"
  return name === "length" && lengthRowOf(type, ctx) !== undefined
}

/** What a refusal calls the type `type`: the name it is declared by (the id of its model for a library type), or its kind. */
function typeName(type: TsirType, ctx: DeclarationScope): string {
  if (type.k === "ref") return resolveDecl(type, declsOf(ctx))?.name ?? type.k
  if (type.k === "lib") return type.model
  if (type.k !== "opaque") return type.k
  return type.origin.k === "package" ? type.origin.export : type.origin.name
}

/** The value type of field `name` of the record `type` names (through aliases; an optional field is its option), or
 * `undefined` when `type` is no record or has no such field. */
function fieldTypeOf(type: TsirType, name: string, ctx: DeclarationScope): TsirType | undefined {
  const field = recordOf(type, declsOf(ctx))?.fields.find((f) => f.name === name)
  return field === undefined ? undefined : fieldValueType(field)
}

/** Is the record field `name` of `type` itself optional (`Option _`)? */
function isOptionFieldOf(type: TsirType, name: string, ctx: DeclarationScope): boolean {
  const field = recordDecl(type, ctx)?.fields.find((f) => f.name === name)
  return field !== undefined && (field.optional || isOptionType(field.type))
}

/** The payload of an optional-chain receiver: the type `T` of a receiver whose type is `T | undefined`, aliases
 * followed, or `undefined` when the receiver is not an option (a plain member call). The chain starts at the `?.`
 * link, but the value this reads is whatever the chain left: an option of the right depth, `o?.a?.b` included. */
function chainPayload(type: TsirType, types: TypeResolver): TsirType | undefined {
  const resolved = types.resolve(type)
  return resolved.k === "option" ? types.resolve(resolved.some) : undefined
}

/** Whether `type` is `T | null | undefined`, aliases followed: its carrier is `TsLean.Nilable`, not an `Option` (T-P6-56). */
function isBothNils(type: TsirType, types: TypeResolver): boolean {
  const resolved = types.resolve(type)
  return resolved.k === "option" && resolved.none === "both"
}

/** The value of an optional-chain receiver as the `Option` the rest of the chain is placed in: a `T | null | undefined` (the
 * carrier `TsLean.Nilable`, T-P6-105) through `val?`, since either nil skips the rest; any other receiver is that option (or,
 * with no nil, that value) already. The one place a chain reads the carrier: a field, an element, a property of a plain
 * object, a tag and a call all go through it (T-P6-207). */
function chainOption(receiver: Emission, type: TsirType, types: TypeResolver): Emission {
  if (!isBothNils(type, types)) return receiver
  return { bindings: receiver.bindings, doc: raw(`(TsLean.Nilable.val? ${arg(receiver.doc)})`) }
}

/** A member that returns `null` (`o?.xs.reduce<number | null>(…)`) makes the chain's value `T | null | undefined`: its two
 * nils come from different branches and the chain's `Option` has one. Refused, as for a field (`o?.f`, T-P6-56). */
function refuseChainOfBothNils(result: TsirType, construct: string): void {
  if (result.k === "option" && result.none === "both") {
    refuse("TSL-E500", `${construct} on an optional-chain receiver whose value is \`T | null | undefined\` (the member returns \`null\`) has no emission`)
  }
}

/** A call on the value of an optional chain (T-BLT-12, ECMA-262 §13.3.9): `o?.a.f(x)` evaluates `o`; when it is
 * `null` or `undefined` the whole chain, the evaluation of `x` included, is skipped and the value is `undefined`;
 * otherwise it is the plain call `o.a.f(x)`. So the arguments' bindings and the call are placed inside the `some`
 * branch, never before the test.
 *
 * `receiver` is the chain's value, an `Option` ({@link chainOption}; of the right depth, never re-wrapped); `payload` is
 * the name the unwrapped value goes by, which `call` already mentions (the row is applied to it, so an argument layout that reads the
 * receiver, `slice`'s absent end or a set's key kind, reads the value). `result` is the call's relation to the chain's
 * value: `wrap` (the call returns `U`, the chain `some U`), `flatten` (the call already returns the chain's `Option`:
 * `undefined` from the call and from the short-circuit are one value, `none`) or `unit` (the chain's value is
 * `undefined`, `()`). A pure call with pure arguments that wraps is `Option.map`; anything else binds in the effect
 * monad, once, here, for both `libCall` and `extCall`. */
function emitOptionalChainCall(
  receiver: Emission,
  argumentBindings: readonly string[],
  /** `run`: the application as the block binds it, where that is not as written ({@link atDeclaredError}). */
  call: { readonly fn: string; readonly monadic: boolean; readonly args: readonly string[]; readonly run?: (applied: string) => string },
  payload: string,
  result: "wrap" | "flatten" | "unit",
  ctx: DeclarationScope,
  /** The row's own result is `Option (Option W)` (an element reader over `(W | undefined)[]): joined into the chain's value. */
  joined = false,
  /** The (monadic) row is a `filter` or `find` by a type predicate: its value is narrowed (T-BLT-34, {@link predicateNarrowing}). */
  narrowing?: NarrowingStep,
): Emission {
  const applied = [call.fn, ...call.args].join(" ")
  const term = call.args.length === 0 ? call.fn : `(${applied})`
  if (!call.monadic && argumentBindings.length === 0 && result === "wrap") {
    // Lean core name, `_root_`-qualified (T-P2-55). A pure row that already returns an option (no such row today) takes
    // the general form below: `pure` of its application.
    return { bindings: receiver.bindings, doc: raw(`(_root_.Option.map (fun ${payload} => ${term}) ${arg(receiver.doc)})`) }
  }
  const bound = bindMonadic("chain", "", ctx)
  const value = ctx.names.fresh("res")
  const own = call.monadic ? value : term
  const plain = joined ? `(_root_.Option.join ${own})` : own
  const kept = narrowing !== undefined ? ctx.names.fresh("present") : undefined
  const run = call.monadic ? [`let ${result === "unit" && kept === undefined ? "_" : value} ← ${call.run?.(applied) ?? applied}`, ...(kept !== undefined ? [`let ${kept} ← ${narrowing!(plain)}`] : [])] : []
  const last = result === "unit" ? "pure ()" : result === "wrap" ? `pure (some ${kept ?? plain})` : `pure ${kept ?? plain}`
  return {
    bindings: [
      ...receiver.bindings,
      `${bound.binding}match ${render(receiver.doc)} with`,
      `  | none => pure ${result === "unit" ? "()" : "none"}`,
      `  | some ${payload} => do`,
      ...indentBlock([...argumentBindings, ...run, last], 4),
    ],
    doc: ident(bound.name),
  }
}

/** The signature of the module function a `v:` id names — of this module
 * (`fnSigs`, by name) or of another (`program`, by id) — or `undefined` for a
 * local (`l:f`) or a constant. Every reference to it is emitted qualified
 * (`LeanNames.ref`); the module imports its owner (`Linked.imports`). */
function moduleFunctionSig(id: string, ctx: DeclarationScope): { readonly params: readonly TsirType[]; readonly result: TsirType } | undefined {
  if (!id.startsWith("v:")) return undefined
  return ctx.program.facts.functions.get(id)
}

/** The declared parameter types of a program callee: a module function's signature, or the `fn` type of a local or a
 * module constant (unwrapped one layer when it is an `Option`, the callee {@link optionCallee} unwraps). `undefined`
 * when the callee's declared type is not a function type the translator can read. */
function calleeParams(id: string, ctx: DeclarationScope): readonly TsirType[] | undefined {
  const sig = moduleFunctionSig(id, ctx)
  if (sig !== undefined) return sig.params
  const declared = localType(id, ctx)
  if (declared === undefined) return undefined
  const types = declResolver(declsOf(ctx))
  const resolved = types.resolve(declared)
  const fn = resolved.k === "option" ? types.resolve(resolved.some) : resolved
  return fn.k === "fn" ? fn.params : undefined
}

/** The arguments a program call omits (T-FLOW-27, C01.21; D-02 Decision 6: padded from the callee's declared
 * signature, nothing left to Lean's unification). TypeScript lets a call omit trailing optional parameters and trailing
 * required ones of type `void`, whose value is `undefined`: each is the absent value `none` of its `Option` type, or the
 * one value of a type that holds only `undefined` (`x?: undefined`, `x?: void`: no option, T-P6-155, T-P6-165; a required
 * `x: void`, T-P6-199). A rest parameter is never omitted (the front packs the trailing arguments into its list, possibly
 * empty). An omitted parameter of any other type (type-checked TypeScript has none) is refused rather than emitted as a
 * short (partial) application. */
function omittedArguments(callee: string, given: number, ctx: DeclarationScope): readonly string[] {
  const params = calleeParams(callee, ctx)
  if (params === undefined || given >= params.length) return []
  const types = declResolver(declsOf(ctx))
  return params.slice(given).map((type, k) => {
    const resolved = types.resolve(type)
    if (resolved.k === "undef" || resolved.k === "void") return "()"
    if (resolved.k !== "option") {
      return refuse("TSL-E500", `the call of \`${ctx.lean.local(callee)}\` omits its parameter ${given + k + 1} of ${params.length}, which is not optional (a non-optional parameter has no absent value to pass)`)
    }
    // `x?: T | null` (T-P6-56): the omitted argument is the carrier's own `undefined`.
    return resolved.none === "both" ? "TsLean.Nilable.undef" : "none"
  })
}

/** A call of a backward function (T-OUT-03, `backward-mode.ts`): `TsLean.Backward.settle` turns its completion and its
 * JavaScript throw into values carrying the callee's post-state, which is written back into each argument that is a
 * place (a fresh allocation or a literal is not one: nobody can observe its update). Then the call continues with the
 * result, or rethrows the error: in a backward caller with the caller's own post-state (`throwJs (e, post)`). */
function emitSettledCall(applied: string, base: string, argumentBindings: readonly string[], writes: readonly (Place | null)[], ctx: DeclarationScope): Emission {
  const settled = ctx.names.fresh("out")
  const result = ctx.names.fresh(base)
  const value = ctx.names.fresh("res")
  const error = ctx.names.fresh("err")
  const pattern = (): string => {
    const names = writes.map((place) => (place === null ? "_" : ctx.names.fresh("post")))
    return names.length === 1 ? names[0]! : `(${names.join(", ")})`
  }
  const arm = (constructor: string, first: string, post: string, last: string): readonly string[] => {
    const names = post.startsWith("(") ? post.slice(1, -1).split(", ") : [post]
    const written = writes.flatMap((place, i) => (place === null ? [] : [assignPlace(place, names[i]!, ctx)]))
    return [`  | ${constructor} (${first}, ${post}) => do`, ...[...written, last].map((l) => `      ${l}`)]
  }
  const okPost = pattern()
  const errPost = pattern()
  const rethrow = ctx.backward === null ? `throwJs ${error}` : `throwJs (${error}, ${postTerm(ctx.backward, ctx)})`
  const binding = [
    `let ${settled} ← TsLean.Backward.settle (${applied})`,
    `let ${result} ← match ${settled} with`,
    ...arm(".ok", value, okPost, `pure ${value}`),
    ...arm(".error", error, errPost, rethrow),
  ].join("\n")
  return { bindings: [...argumentBindings, binding], doc: ident(result) }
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
    pushAll(bindings, emitted.bindings)
    argDocs.push(emitted.doc)
  })
  return { bindings, argDocs }
}

/** A local builder's update (T-P2-31, `builders.ts`): the local's updated value, which the rebinding statement
 * (`rebindStatements`) assigns to it. The receiver is the local's current value; the arguments are evaluated first, in
 * order, each converted at its flow site (an element, a key, a value of the receiver's type: the catalogue's value
 * flows); a fallible update (a numeric key) is bound with `←`. A local that may be nil (`xs?.push(x)`) is updated
 * through its payload ({@link emitNilableRebinding}). The value is assigned to the local, so its carrier is the one of the
 * local's DECLARED type: a receiver the checker narrowed (`const d: Date | null | undefined = new Date(t); d?.setTime(4)`)
 * is recorded at less than that. */
function emitRebinding(expr: Extract<TsirExpr, { readonly k: "extCall" | "libCall" }>, rebinding: Rebinding, ctx: DeclarationScope): Emission {
  const row = rebindingRow(rebinding.owner, rebinding.member)
  if (row === undefined || expr.receiver === undefined || expr.receiver === null) return refuse("TSL-E500", `the update \`${rebinding.owner}#${rebinding.member}\` of a local builder has no emission`)
  const { bindings, argDocs } = emitArgs(expr.args, ctx, "library")
  const types = declResolver(declsOf(ctx))
  const bothNils = isBothNils(localType(rebinding.local, ctx) ?? expr.receiver.type, types)
  const payload = chainPayload(expr.receiver.type, types)
  const type = payload ?? types.resolve(expr.receiver.type)
  const update = (value: string): FacadeEmission => row({ receiver: value, args: argDocs.map(arg), bareArgs: argDocs.map((d) => render(d)), type, leanType: tyOf(type, ctx) })
  if (payload !== undefined) return emitNilableRebinding(ctx.lean.ref(rebinding.local), bothNils, bindings, update, ctx)
  const receiver = emitExpr(expr.receiver, ctx)
  const emitted = update(arg(receiver.doc))
  const applied = emitted.args.length === 0 ? emitted.fn : `(${[emitted.fn, ...emitted.args].join(" ")})`
  const all = [...receiver.bindings, ...bindings]
  // Lean coerces a value into an `Option` local by itself, not into a `Nilable` one.
  const stored = (value: LeanDoc): LeanDoc => (bothNils ? raw(`(TsLean.Nilable.val ${arg(value)})`) : value)
  if (!emitted.monadic) return { bindings: all, doc: stored(raw(applied)) }
  const bound = bindMonadic(emitted.fn.split(".").pop() ?? "update", applied.slice(1, -1), ctx)
  return { bindings: [...all, bound.binding], doc: stored(ident(bound.name)) }
}

/** The update of a local whose type holds a nil, written through `?.` (`d?.setTime(4)`, T-P6-127, ECMA-262 §13.3.9): a
 * present value is updated in its carrier (`Option`, or `TsLean.Nilable` for `T | null | undefined`), and a nil stays the
 * nil it is, the arguments not evaluated. A pure update with pure arguments is the carrier's `map`; anything else runs in
 * the present branch. `local` is the Lean name of the local, read as declared. */
function emitNilableRebinding(local: string, bothNils: boolean, argumentBindings: readonly string[], update: (value: string) => FacadeEmission, ctx: DeclarationScope): Emission {
  const name = ctx.names.fresh("v")
  const { fn, monadic, args } = update(name)
  // `clear()` does not read the value it empties.
  const payload = args.includes(name) ? name : "_"
  const applied = [fn, ...args].join(" ")
  const term = args.length === 0 ? fn : `(${applied})`
  if (!monadic && argumentBindings.length === 0) {
    return { bindings: [], doc: raw(`(${bothNils ? "TsLean.Nilable.map" : "_root_.Option.map"} (fun ${payload} => ${term}) ${local})`) }
  }
  const present = bothNils ? "TsLean.Nilable.val" : "some"
  const bound = bindMonadic("update", "", ctx)
  const value = ctx.names.fresh("res")
  const nil = ctx.names.fresh("nil")
  return {
    bindings: [
      `${bound.binding}match ${local} with`,
      `  | ${present} ${payload} => do`,
      ...indentBlock([...argumentBindings, ...(monadic ? [`let ${value} ← ${applied}`] : []), `pure (${present} ${monadic ? value : term})`], 4),
      `  | ${nil} => pure ${nil}`,
    ],
    doc: ident(bound.name),
  }
}

/** The element a taking call hands out (T-P0-79, `builders.ts#TAKEN_ELEMENTS`), read from the builder's current value:
 * `List.getLast? stack` for `stack.pop()`, `List.head? stack` for `stack.shift()`. A nil builder (`stack?.pop()`,
 * T-P6-127) hands out `undefined`. An element that may be nil is joined with the absent one ({@link joinTaken}). The
 * rebinding that removes the element follows (`rebindStatements`). */
function emitTakenRead(expr: Extract<TsirExpr, { readonly k: "extCall" }>, rebinding: Rebinding, ctx: DeclarationScope): Emission {
  const fn = takenElementFn(rebinding.owner, rebinding.member)
  if (fn === undefined || expr.receiver === undefined || expr.args.length !== 0) return refuse("TSL-E500", `the element \`${rebinding.owner}#${rebinding.member}\` takes out of a local builder has no emission`)
  const receiver = emitExpr(expr.receiver, ctx)
  const types = declResolver(declsOf(ctx))
  if (chainPayload(expr.receiver.type, types) !== undefined) {
    const option = chainOption(receiver, expr.receiver.type, types)
    return { bindings: option.bindings, doc: joinTaken(raw(`(_root_.Option.bind ${arg(option.doc)} ${fn})`), expr.receiver.type, types) }
  }
  return { bindings: receiver.bindings, doc: joinTaken(raw(`(${fn} ${arg(receiver.doc)})`), expr.receiver.type, types) }
}

/** `taken`, the `Option` of an element a taking call reads from a builder of type `builder`, in the carrier of the call's
 * value (T-P6-138). An empty builder hands out `undefined`, the same value as an element `undefined`: over elements
 * `W | undefined` the `Option` is joined ({@link flattenOption}), over elements that are only `undefined` the value is `()`.
 * An element `null` is another value: over elements `W | null` or `W | null | undefined` the call's value is
 * `W | null | undefined`, a `TsLean.Nilable`. */
function joinTaken(taken: LeanDoc, builder: TsirType, types: TypeResolver): LeanDoc {
  const array = chainPayload(builder, types) ?? types.resolve(builder)
  const element = array.k === "array" ? types.resolve(array.elem) : undefined
  if (element === undefined) return refuse("TSL-E500", `an element taken out of a \`${array.k}\` has no emission`)
  if (element.k === "undef") return raw("()")
  if (element.k !== "option") return taken
  if (element.none === "undef") return flattenOption(taken, element)
  if (element.none === "both") return raw(`(_root_.Option.getD ${arg(taken)} TsLean.Nilable.undef)`)
  return raw(`(_root_.Option.elim ${arg(taken)} TsLean.Nilable.undef TsLean.Nilable.ofNullOption)`)
}

/** A receiver-mutating call on a bare local that is not a rebinding has no emission (T-P2-31): emitted as a library
 * call, its result is the only thing kept and the update of the local vanishes (the silent drop `TSL-E313` exists for).
 * The front end refuses every such call (`TSL-E313`); this is the translator's own line against a program that
 * carries one anyway (a hand-built TSIR, another producer). */
function refuseDroppedLocalWrite(expr: TsirExpr, ctx: DeclarationScope): void {
  const write = localWriteOf(expr)
  if (write === undefined) return
  refuse("TSL-E500", `\`${write.owner}#${write.member}\` updates the local \`${ctx.lean.local(write.local) || write.local}\` in place, and is not the update of a local builder this function owns (T-P2-31): its emission would drop the update`)
}

/** Emit one expression as a complete `do` block body (bindings + value). */
export function emitExprDo(expr: TsirExpr, ctx: DeclarationScope): string {
  const { bindings, doc } = emitExpr(expr, ctx)
  return [""].concat(bindings).concat([render(doc)]).join("\n").replace(/^\n/, "")
}

/** The test `x._tag === "<wanted>"` of a value of a union, or of a variant of one, that a field other than `_tag`
 * discriminates (or of an option of either), as the comparison of the field read `x._tag` it is in the source (T-P6-158):
 * the variant record holds `_tag`, and the read of a value that may be any variant is refused. The union's `tsTag`, or
 * the variant's tag, is the discriminant and not `_tag`. `undefined` for any other value. */
function tagFieldComparison(expr: Extract<TsirExpr, { readonly k: "typeTest" }>, wanted: string, ctx: DeclarationScope): TsirExpr | undefined {
  const decls = declsOf(ctx)
  const option = expr.arg.type.k === "option" ? expr.arg.type : undefined
  const present = option?.some ?? expr.arg.type
  const union = unionOf(present, decls) ?? variantOf(present, decls)?.union
  const stored = heldRecord(expr.arg, ctx) ?? claimedPlace(expr.arg, ctx)
  if (stored === undefined && (union === undefined || union.tagField === "_tag")) return undefined
  const str: TsirType = { k: "str" }
  const held = fieldTypeOf(stored ?? present, "_tag", ctx) ?? str
  // A `?.` read is absent as `undefined`; the field's own type already says so when it is optional.
  const type: TsirType = option === undefined || held.k === "option" ? held : { k: "option", some: held, none: "undef" }
  const read: TsirExpr = { k: "field", obj: expr.arg, name: "_tag", optionalChain: option !== undefined, type, span: expr.span }
  return { k: "eq", strict: true, negate: false, l: read, r: { k: "lit", value: wanted, type: str, span: expr.span }, type: expr.type, span: expr.span }
}

/** How the tag `name` of the present value of `type`, an option of a tagged union (`u?._tag`, `s?.success` on
 * `U | undefined`, T-P2-81) or of one variant of it (T-P6-140: the constructor carries the tag, the variant's record does
 * not), is read: the Lean function from the payload. `undefined` for any other type or name. */
function optionTagFn(type: TsirType, name: string | undefined, ctx: DeclarationScope): string | undefined {
  if (type.k !== "option") return undefined
  const union = unionOf(type.some, declsOf(ctx))
  if (union !== undefined) return name === undefined || name === union.tagField ? tagFnName(ctx.lean, union) : undefined
  const variant = variantOf(type.some, declsOf(ctx))
  if (variant === undefined || (name !== undefined && name !== variant.union.tagField)) return undefined
  return `(fun _ => ${tagTerm(variant.tag)})`
}

/** {@link optionTagFn} of the field read `expr`; `undefined` when it reads no tag of an option. */
function optionTagOf(expr: TsirExpr, ctx: DeclarationScope): string | undefined {
  return expr.k === "field" ? optionTagFn(expr.obj.type, expr.name, ctx) : undefined
}

/** The tag of `value`, an option read by `tagFn` ({@link optionTagFn}), as an `Option`: absent for either nil of a
 * `U | null | undefined`, whose carrier is read through {@link chainOption} (T-P6-128). */
function emitOptionTag(tagFn: string, value: TsirExpr, ctx: DeclarationScope): Emission {
  const option = chainOption(emitExpr(value, ctx), value.type, declResolver(declsOf(ctx)))
  return { bindings: option.bindings, doc: raw(`(_root_.Option.map ${tagFn} ${arg(option.doc)})`) }
}

/** The tag of an option of a record that holds it as a field (a class of a union of Effect data classes the checker
 * narrowed to it, `classNarrowing`, T-P6-140): the field's projection. `undefined` for any other type. */
function optionRecordTag(type: TsirType, ctx: DeclarationScope): string | undefined {
  return type.k === "option" && heldTag(type.some, "_tag", declsOf(ctx)) !== undefined ? `(fun o => o.${projName("_tag")})` : undefined
}
