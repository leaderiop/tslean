import type { TsirExpr } from "@ts-lean/tsir"
import { builtinRef, declResolver, memberResultOf } from "@ts-lean/tsir/builtins"
import type { FormId } from "@ts-lean/tsir/builtins"
import { emitEffectCall } from "../effect.ts"
import { arg, ascribed, bindMonadic, declsOf, pure, render, tyOf } from "../emission.ts"
import type { Emission } from "../emission.ts"
import { FACADE } from "../facade.ts"
import type { FacadeEmission } from "../facade.ts"
import { mayBeAList } from "../flat-elements.ts"
import { app, ident, raw } from "../leandoc.ts"
import { listItem, listTerm } from "../literal-size.ts"
import { projName } from "../names.ts"
import { holdsOnlyNils } from "../only-nils.ts"
import { opensErrorType } from "../open-functions.ts"
import { TranslatorRefusal, refuse } from "../refusal.ts"
import type { DeclarationScope } from "../scope.ts"
import { structureNames } from "../tuple-forms.ts"
import { isUnitType } from "../types.ts"
import { atDeclaredError, emitArgs, refuseDroppedLocalWrite } from "./arguments.ts"
import { chainPayload, receiverTuple, tupleOf } from "./declared-types.ts"
import { predicateNarrowing } from "./element-narrowing.ts"
import { absentElement, chainOption, elementOptionOf, emitOptionalChainCall, flattenOption, readOption, refuseChainOfBothNils } from "./optional-chain.ts"
import { emitRebinding } from "./rebinding.ts"
import { recordTags } from "./type-relations.ts"

/** The call of a library function, by its facade row. */
export function emitLibCall(expr: Extract<TsirExpr, { readonly k: "libCall" }>, ctx: DeclarationScope): Emission {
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
  const element = FACADE[form].otherElements === "kept" && receiverType !== null && receiverType.k === "array" ? receiverType.elem : undefined
  const kept = element !== undefined && element.k !== "array"
  const list = kept ? mayBeAList(element, declsOf(ctx)) : undefined
  if (list !== undefined) {
    return refuse("TSL-E500", `the library call \`${expr.model}\` has no emission here: an element may be ${list}, JavaScript takes apart each element that is a list, and the type does not say which are`)
  }
  if (FACADE[form].tupleArgument === "refused" && expr.args.some((a) => tupleOf(a.type, ctx) !== undefined)) {
    return refuse("TSL-E500", `the library call \`${expr.model}\` with a tuple argument has no emission (JavaScript spreads a tuple's members; the row appends a list)`)
  }
  const receiver = expr.receiver === null ? null : ctx.emit.expr(expr.receiver, ctx)
  const { bindings, argDocs } = emitArgs(expr.args, ctx, expr)
  // An element-reading row (`find`, `at`, `Map#get`) over `(W | undefined)[]` or `(W | null)[]` returns `Option (Option W)`: joined (T-BLT-15).
  const elementOption = FACADE[form].elementResult === true && expr.receiver !== null ? elementOptionOf(expr.receiver.type, types, `the library call \`${expr.model}\``) : undefined
  const found = elementOption === undefined ? undefined : readOption(elementOption)
  // The row's result type: on a chain the node's type is `U | undefined`, and the member's own result is decided once,
  // by `memberResultOf` (T-BLT-31): the chain wraps a member result that is no option and flattens one that is.
  const resultType = types.resolve(expr.type)
  const ref = builtinRef(expr.model)
  const memberResult = chain === undefined || ref === undefined ? resultType : types.resolve(memberResultOf({ ref }, chain, expr.args.map((a) => a.type), expr.type, types))
  const wraps = chain !== undefined && memberResult.k !== "option"
  const rowResult = wraps && resultType.k === "option" ? memberResult : resultType
  const rowCall = (receiverTerm: string | null): FacadeEmission => {
    if (kept && receiverTerm !== null) return { fn: receiverTerm, monadic: false, args: [] }
    const emitted = FACADE[form].emit({
      form,
      model: expr.model,
      receiver: receiverTerm,
      args: argDocs.map(arg),
      bareArgs: argDocs.map((d) => render(d)),
      ...(ctx.cutsLists ? { pieces: listTerm(expr.args.map((a, i) => listItem(a, render(argDocs[i]!))), true) } : {}),
      // The key of a Set or Map the form builds or reads is the key of the type it names, aliases followed (the form
      // accepted the call by that resolved type).
      receiverType,
      argTypes: expr.args.map((a) => a.type),
      resultType: rowResult,
      argExprs: expr.args,
      inConstant: !("params" in ctx.names.source),
      types: { ...types, tags: (type) => recordTags(type, ctx) },
      lean: { type: (type) => tyOf(type, ctx), field: projName, fresh: (base) => ctx.names.fresh(base), structures: (type) => structureNames(type, declsOf(ctx), (part) => tyOf(part, ctx)) },
    })
    if (emitted instanceof TranslatorRefusal) throw emitted
    return emitted
  }
  // `ε × σ` in a block of a carrying `try`: a thrown value that the row writes is an `ε`, and the block lifts the call (T-P6-394)
  const run = (applied: string): string => (ctx.carrying && FACADE[form].passesThrown === true ? `(${applied} : TsLean.JsResult ${ctx.errName} _)` : atDeclaredError(expr, applied, ctx))
  if (chain !== undefined) {
    if (resultType.k !== "option" && !isUnitType(resultType)) {
      return refuse("TSL-E500", `the library call \`${expr.model}\` on an optional-chain receiver has a \`${resultType.k}\` result: the chain's value is \`T | undefined\`, an option`)
    }
    // An element that may be `null` keeps it apart from the `undefined` of an absent receiver: the read has the carrier of both.
    if (elementOption === undefined) refuseChainOfBothNils(resultType, `the library call \`${expr.model}\``)
    const payload = ctx.names.fresh("v")
    const plain = rowCall(payload)
    const relation = resultType.k !== "option" ? "unit" : wraps ? "wrap" : "flatten"
    // `o?.ys.filter(x => x !== undefined)`: the member's own result is the type predicate's `W[]`, narrowed as below
    const narrowing = predicateNarrowing(form, receiverType, memberResult, found, ctx)
    return emitOptionalChainCall(chainOption(receiver!, expr.receiver!.type, types), bindings, { fn: plain.fn, monadic: plain.monadic, args: plain.args, run }, payload, relation, ctx, elementOption, narrowing, resultType.k === "option" && resultType.none === "both" ? absentElement(elementOption) : "none")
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
  if (!monadic) {
    const made: Emission = { bindings: allBindings, doc: flattenOption(raw(all.length === 0 ? applied : `(${applied})`), elementOption) }
    // `{ a: undefined }`, a call that makes a string-keyed plain object, and a `Map` of only nils: nothing in the text names the type of the
    // values, and a place that only reads the object (`Object.entries(o).length`) does not either (T-P6-788).
    return expr.args.some((a) => holdsOnlyNils(a, a.type, ctx)) ? ascribed(made, expr.type, ctx) : made
  }
  const bound = bindMonadic(fn.split(".").pop() ?? "lib", run(applied), ctx)
  const value = flattenOption(ident(bound.name), elementOption)
  const narrowing = predicateNarrowing(form, receiverType, resultType, found, ctx)
  if (narrowing !== undefined) {
    // `ys.filter(x => x !== undefined)` over `(W | undefined)[]` typed `W[]`: the callback is a type predicate `x is W`
    // and runs once per element, by the row; what it kept is then narrowed. An element kept by a false written claim
    // fails the model, never yields a value that violates its own type (T-BLT-34, T-P6-134).
    const narrowed = bindMonadic("present", narrowing(arg(value)), ctx)
    return { bindings: [...allBindings, bound.binding, narrowed.binding], doc: ident(narrowed.name) }
  }
  return { bindings: [...allBindings, bound.binding], doc: value }
}

/** What a facade row is given for its receiver, so that the places it writes it are known (T-P6-190). No Lean text holds a
 * NUL: `print.ts` escapes it in a string literal, and no name has one. */
const ROW_RECEIVER = "\u0000receiver\u0000"

/** A read of the host clock (T-P6-60, H-18), `read` being the row's `clockRead`: the value at the read's own site of the
 * function's clock. */
function emitClockRead(form: FormId, read: string, ctx: DeclarationScope): Emission {
  if (ctx.clock === null) throw new Error(`ts-lean internal error: a clock read (${form}) in a declaration with no clock`)
  return pure(app(ident(read), ident(ctx.clock.name), raw(String(ctx.clock.site()))))
}
