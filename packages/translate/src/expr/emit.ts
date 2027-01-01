import { baseTypeOf, isUnknownType, iteratedElementOf, unaliased } from "@ts-lean/tsir"
import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { declResolver } from "@ts-lean/tsir/builtins"
import { thrownErrName } from "../backward-mode.ts"
import { takenReadOf } from "../builders.ts"
import { applyConversion, siteOf } from "../convert.ts"
import { emitYieldStar } from "../effect.ts"
import { arg, ascribed, bindMonadic, declsOf, render, tyOf } from "../emission.ts"
import type { ConversionOverride, Emission } from "../emission.ts"
import { lackedByCall } from "../held-types.ts"
import { ident, raw } from "../leandoc.ts"
import { holdsFunction, onlyThrows, opensErrorType } from "../open-functions.ts"
import { TranslatorRefusal, assertNever } from "../refusal.ts"
import type { DeclarationScope } from "../scope.ts"
import { emitArray } from "./array.ts"
import { emitAssumeCast } from "./assume-cast.ts"
import { emitCall } from "./call.ts"
import { claimedRead, partRead, widening } from "./claims.ts"
import { emitCond } from "./cond.ts"
import { assertNoNestedOption, presentType } from "./declared-types.ts"
import { emitEq } from "./eq.ts"
import { emitExtCall } from "./ext-call.ts"
import { testedCarrier } from "./fallible.ts"
import { emitField } from "./field.ts"
import { heldNilLands, ofHeldKind, refuseField } from "./held.ts"
import { emitIndex } from "./index-read.ts"
import { iteratedList } from "./iteration.ts"
import { emitLambda } from "./lambda.ts"
import { landingClaims } from "./landing.ts"
import { emitLibCall } from "./lib-call.ts"
import { emitLibConst } from "./lib-const.ts"
import { emitLit } from "./lit.ts"
import { emitLogic } from "./logic.ts"
import { narrowedPayload, presentFunction } from "./narrowing.ts"
import { emitNot } from "./not.ts"
import { emitNum } from "./num.ts"
import { emitObject } from "./object.ts"
import { emitRel } from "./rel.ts"
import { emitSpreadMerge } from "./spread-merge.ts"
import { emitSpreadUpdate } from "./spread-update.ts"
import { emitStrConcat } from "./str-concat.ts"
import { emitTypeTest } from "./type-test.ts"
import { emitVar } from "./var.ts"

/** Expression emission: TsirExpr → Lean terms in the `JsResult` carrier via
 * `do` (T-P2-04, ADR-EL-007/008; well-formedness fixes T-P2-09-F3).
 *
 * Fallibility table (pure stays pure — R-6 keeps proofs small); it agrees with `expr/fallible.ts#isMonadic`:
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

/** The value of `expr` at the type of the flow site it lands in (`convert.ts`: the one place a conversion is
 * emitted). A value at no site lands at its own type: it has no conversion, and what a type predicate or a cast claims of it is checked
 * as at any site ({@link checkHeldRecord}), unless the caller says that it lands nowhere ({@link ConversionOverride.lands}). An
 * opaque thrown value (encoded by `thrownValue`) is not converted either. */
export function emitExpr(recorded: TsirExpr, ctx: DeclarationScope, override: ConversionOverride = {}): Emission {
  const link = ctx.link
  if (link?.receiver === recorded) {
    // Before the log of the operations: it keeps the last emission of an expression, and a later read of the receiver is its name only.
    link.held ??= { emission: link.atAssertion(() => emitExpr(recorded, { ...ctx, link: undefined }, override)), name: ctx.names.fresh("link") }
    return { bindings: [], doc: ident(link.held.name) }
  }
  return ctx.operations.emitted(recorded, () => {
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
    const part = expr.k === "var" || expr.k === "field" || expr.k === "index" || expr.k === "libCall" ? partRead(expr, ctx) : undefined
    const partial = part === undefined ? place : { ...place, type: part } as TsirExpr
    const inner = emitExprInner(partial, ctx)
    // What a function of the module is, or gives, is of the type it declares, and is taken to the one it is read or called at first.
    const widened = widening(expr, ctx)?.(part === undefined ? inner : narrowedPayload(partial, inner, false, ctx))
    const read = widened ?? inner
    const { claim, asStored, landing, own, converts, asserted, taken } = landingClaims(expr, site, override, ctx)
    if (asStored) return read
    const held = widened !== undefined ? read : claim === undefined ? narrowedPayload(place, read, override.held === true, ctx) : claim.narrow(read)
    const value = own.rebuild !== undefined ? own.rebuild(held) : asserted === undefined ? held : claimedRead({ ...expr, type: asserted }, held, presentType(own.type, ctx), ctx)
    // A spread item is the list of what its iterable gives; a list is that already.
    const iterable = override.listed === true ? baseTypeOf(expr.type, declsOf(ctx)) : undefined
    const elem = iterable === undefined || iterable.k === "array" ? undefined : iteratedElementOf(iterable, declsOf(ctx))
    const from: TsirType = elem === undefined ? (asserted ?? own.type) : { k: "array", elem, readonly: true }
    const emitted = elem === undefined ? value : { bindings: value.bindings, doc: raw(iteratedList(arg(value.doc), iterable!)) }
    const typed = override.read === true ? typedFunctions(expr, emitted, ctx) : emitted
    if (site === undefined || converts === undefined || (site.rule === "thrown" && thrownErrName(ctx) === "TsLean.TslValue")) return typed
    const to = landing ?? site.to
    if (heldNilLands(expr, to, ctx)) return read
    const asItIs = converts(from)
    const checked = asItIs instanceof TranslatorRefusal ? taken(from) : undefined
    const bound = checked === undefined ? undefined : bindMonadic("claimed", checked.step(arg(typed.doc)), ctx)
    const given = bound === undefined ? typed : { bindings: [...typed.bindings, bound.binding], doc: ident(bound.name) }
    if (checked !== undefined && checked.at === undefined) return ascribed(given, to, ctx)
    const converted = checked?.at === undefined ? asItIs : converts(checked.at)
    if (converted instanceof TranslatorRefusal) throw converted
    // `d!` of a constant that is there by its definition assumes nothing (T-P6-353).
    const present = converted.k === "unwrap" && expr.k === "var" ? presentFunction(String(expr.ref), ctx) : undefined
    const [source, step] = present !== undefined && converted.k === "unwrap" ? [present, converted.then] : [given, converted]
    const landed = applyConversion(source, step, ctx)
    // A callback of a library call that only throws names no result type, and the row's result has it: it is written at its own
    // parameters and the result it lands at (T-P6-190).
    if (override.calling === false && onlyThrows(expr, ctx)) return ascribed(landed, resultOf(expr.type, to, ctx), ctx)
    // The adapter of a function (to the arity of its place) names no type of the place either.
    return typed === emitted || converted.k === "identity" ? landed : ascribed(landed, to, ctx)
  })
}

/** The value `e` of `expr`, before any conversion of it, at its own type when that leaves the error type of its functions
 * open. A value with bindings is held by a name of that type: a reader that is decided statically drops the value and keeps
 * the bindings. */
function typedFunctions(expr: TsirExpr, e: Emission, ctx: DeclarationScope): Emission {
  if (!holdsFunction(expr.type, ctx) || !opensErrorType(expr, ctx)) return e
  if (e.bindings.length === 0) return ascribed(e, expr.type, ctx)
  const held = ctx.names.fresh("held")
  return { bindings: [...e.bindings, `let ${held} : ${tyOf(expr.type, ctx)} := ${render(e.doc)}`], doc: ident(held) }
}

/** The function type `type` with the result of the function type `to`. */
function resultOf(type: TsirType, to: TsirType, ctx: DeclarationScope): TsirType {
  const [own, at] = [unaliased(type, declsOf(ctx)), unaliased(to, declsOf(ctx))]
  return own.k === "fn" && at.k === "fn" ? { ...own, result: at.result } : type
}

/** The literal `expr`, a function of its own where the declaration is too large for Lean without that (`literal-size.ts`, T-P6-741). */
const inPiece = (expr: TsirExpr, e: Emission, ctx: DeclarationScope): Emission =>
  ctx.pieces.has(expr) ? { bindings: e.bindings, doc: raw(`(TsLean.piece fun _ => ${render(e.doc)})`) } : e

/** The value of `expr`, at the type it is held at, before it lands: one function per kind of expression, each in a module of its own. */
export function emitExprInner(expr: TsirExpr, ctx: DeclarationScope): Emission {
  switch (expr.k) {
    case "lit":
      return inPiece(expr, emitLit(expr, ctx), ctx)
    case "libConst":
      return emitLibConst(expr, ctx)
    case "var":
      return emitVar(expr, ctx)
    case "num":
      return emitNum(expr, ctx)
    case "strConcat":
      return emitStrConcat(expr, ctx)
    case "eq":
      return emitEq(expr, ctx)
    case "not":
      return emitNot(expr, ctx)
    case "logic":
      return emitLogic(expr, ctx)
    case "cond":
      return emitCond(expr, ctx)
    case "field":
      return emitField(expr, ctx)
    case "index":
      return emitIndex(expr, ctx, true)
    case "call":
      return emitCall(expr, ctx)
    case "libCall":
      return emitLibCall(expr, ctx)
    case "extCall":
      return emitExtCall(expr, ctx)
    case "object":
      return inPiece(expr, emitObject(expr, ctx), ctx)
    case "spreadUpdate":
      return emitSpreadUpdate(expr, ctx)
    case "spreadMerge":
      return emitSpreadMerge(expr, ctx)
    case "array":
      return inPiece(expr, emitArray(expr, ctx), ctx)
    case "lambda":
      return emitLambda(expr, ctx)
    case "typeTest":
      return emitTypeTest(expr, ctx)
    case "rel":
      return emitRel(expr, ctx)
    case "yieldStar":
      // Generator delegation inside an `Effect.gen` block (EL-COMP-011 §3, `effect.ts`, T-P5-03b); anywhere else it refuses.
      return emitYieldStar(expr, ctx)
    case "assumeCast":
      return emitAssumeCast(expr, ctx)
    default:
      return assertNever(expr, "TSIR expression")
  }
}

/** Emit one expression as a complete `do` block body (bindings + value). */
export function emitExprDo(expr: TsirExpr, ctx: DeclarationScope): string {
  const { bindings, doc } = emitExpr(expr, ctx)
  return [""].concat(bindings).concat([render(doc)]).join("\n").replace(/^\n/, "")
}
