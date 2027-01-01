import type { Diagnostic, Origin, TsirExpr } from "@ts-lean/tsir"
import { GLOBAL_OWNER, builtinRefOfOrigin, builtinRow } from "@ts-lean/tsir/builtins"
import type { BuiltinRef } from "@ts-lean/tsir/builtins"
import { schedulingRefusal } from "../../adapters/async.ts"
import { calledName } from "../../adapters/effect-types.ts"
import { lowerEffectCall } from "../../adapters/effect.ts"
import { instanceOfCall } from "../../mono.ts"
import { calleeForm } from "../../form-names.ts"
import { resolveOrigin } from "../../origin.ts"
import { realmOperationRefusal } from "../../ownership/realm.ts"
import { SyntaxKind, certain } from "../../tsapi.ts"
import type { Node } from "../../tsapi.ts"
import { orderedProperties } from "../../types/member-order.ts"
import { memberText } from "../../types/names.ts"
import { unionMembers } from "../../types/substitution.ts"
import { elementNameType, flagEvidence, localOf, lowerExpr, moduleDeclId, refuseExpr, resolveModuleDecl } from "../context.ts"
import type { LowerContext } from "../context.ts"
import { lowerGeneratorFunction } from "../gen.ts"
import { refuseElementName } from "./absentable.ts"
import { lowerRestArguments, numberArgument, restCallOf, userCallType } from "./arguments.ts"
import type { CallSite } from "./arguments.ts"
import { lowerClassConstruction, lowerStaticMethodCall } from "./class-members.ts"
import { callTypeAtItsPlace } from "./demanded-type.ts"
import { lowerExtCall } from "./ext-call.ts"
import { landsIf } from "./landing.ts"
import { lowerLibCall } from "./lib-call.ts"
import { libConstUndefined } from "./lib-const.ts"
import { ctxSpan, isDiagnostic, typeResolverOf } from "./lowered.ts"
import type { Lowered } from "./lowered.ts"
import { refuseAddedIterator, refuseForeignCallee } from "./member-sources.ts"
import { lowerMathKeyedCall } from "./math-call.ts"
import { memberSymbols } from "./member-symbols.ts"
import { errorClassConstructorOrigin, esConstructorOrigin, esGlobalFunctionOrigin, esGlobalName } from "./origins.ts"
import { provenPresent } from "./present.ts"
import { qualifiedText } from "./syntax.ts"
import { unresolvedDetail } from "./var.ts"
import { DEFERRABLE_ARGUMENTS, deferrableProgramCall, noteNarrowedArguments } from "./wider-record.ts"

/* Calls and constructions: what is refused before the arguments, the arguments, then the callee, of a library or of the program. */

/** ADR-EL-006 clause (e) with `exactOptionalPropertyTypes` off (T-P6-27): an optional property `k?: T` may then be
 * present with the value `undefined`, and the model has one absent value (an `Option` field, EL-COMP-005), so an
 * observation of key presence (`Object.keys`/`values`/`entries`, `Object.hasOwn`, `Object.assign`, `hasOwnProperty`, …:
 * the `Object` rows with the `reflects` fact; a static reads its arguments, an instance member its receiver) on a value
 * whose type declares an optional property has no meaning in the model: refused `TSL-E246` at the call.
 * A value read (`o.k === undefined`) keeps its meaning. `undefined` when the call is not such an observation. */
function keyPresenceRefusal(ctx: LowerContext, node: Node, ref: BuiltinRef | undefined, callee: Node, args: readonly Node[]): Diagnostic | undefined {
  if (ref === undefined || ref.owner !== "Object" || builtinRow(ref).facts.reflects === null) return undefined
  const observed =
    ref.placement === "static"
      ? args
      : callee.kind === SyntaxKind.PropertyAccessExpression
        ? [(callee as unknown as { expression: Node }).expression]
        : []
  for (const operand of observed) {
    const optional = optionalPropertyName(ctx, operand)
    if (optional !== undefined) {
      return refuseExpr(
        ctx,
        "TSL-E246",
        node,
        `\`${ref.spelledOwner === "ObjectConstructor" ? "Object." : "."}${ref.member}\` observes key presence on a value whose optional property \`${optional}\` may hold an explicit undefined, with \`exactOptionalPropertyTypes\` off (indistinguishable from an absent key in the model)`,
      )
    }
  }
  return undefined
}

/** The name of the first optional property the checker's type of `node` declares (in any member of a union), or
 * `undefined` when it declares none. */
function optionalPropertyName(ctx: LowerContext, node: Node): string | undefined {
  const type = certain(() => ctx.adapter.typeAt(node))
  if (type === undefined) return undefined
  for (const part of unionMembers(ctx.adapter, type)) {
    for (const property of orderedProperties(ctx.adapter, part)) {
      if (ctx.adapter.symbolFacts(property).has("optional")) return memberText(ctx.adapter, property)
    }
  }
  return undefined
}

export function lowerCall(ctx: LowerContext, node: Node): Lowered {
  const call = node as unknown as { expression: Node; arguments?: readonly Node[] }
  // `new Date` without an argument list is `new Date()` (ECMA-262 §13.3.5.1.1 step 4.a): its node has no `arguments`.
  const view = { expression: call.expression, arguments: call.arguments ?? [] }
  const callee = view.expression
  const isNew = node.kind === SyntaxKind.NewExpression

  const calleeText = (callee as unknown as { text?: string }).text ?? ""
  if (calleeText === "eval") {
    return refuseExpr(ctx, "TSL-E209", callee, "eval")
  }

  // The Effect adapter's calls (T-P5-02, EL-COMP-011 §4/§5): admitted rows,
  // service-tag members, port operations, and the refusal of every other
  // Effect export (Schema excepted: §6 is the type mapper's).
  const adapted = lowerEffectCall(ctx, node)
  if (adapted !== undefined) return adapted

  // A `new` target resolves through the constructor row of its global; every other callee through the checker's declaration.
  const origin = (isNew ? (esConstructorOrigin(ctx, callee) ?? errorClassConstructorOrigin(ctx, callee)) : undefined) ?? resolveOrigin(ctx.adapter, ctx.program, callee) ?? (isNew ? undefined : esGlobalFunctionOrigin(ctx, callee))
  const ref: BuiltinRef | undefined = origin?.k === "lib" ? builtinRefOfOrigin(origin) : undefined

  // The library's function by a signature that is not the library's (T-P6-544): before the arguments, whose places it types.
  if (origin?.k === "lib" && (!isNew || esGlobalName(ctx, callee) !== undefined)) {
    const foreign = refuseForeignCallee(ctx, node, callee, qualifiedText(callee) ?? origin.name)
    if (foreign !== undefined) return foreign
  }

  // Scheduling the sequential model does not run (the async adapter, T-P5-05): `Promise.race`, `then`, `new Promise`,
  // the timers (TSL-E407), and a `Promise.all` that is not awaited (TSL-E406).
  const scheduled = schedulingRefusal(ctx, node, ref, isNew)
  if (scheduled !== undefined) return scheduled

  // The library's own `Object.is`, by resolved origin: a local or an import of that name is an ordinary value (T-P0-54).
  if (ref !== undefined && ref.owner === "Object" && ref.member === "is" && ref.placement === "static") {
    return refuseExpr(ctx, "TSL-E207", node, "Object.is")
  }

  // ADR-EL-006 clause (e) with `exactOptionalPropertyTypes` off (T-P6-27): a key-presence observation of a value with
  // an optional property, by resolved origin.
  const presence = flagEvidence(ctx).optionalPresence ? undefined : keyPresenceRefusal(ctx, node, ref, callee, view.arguments)
  if (presence !== undefined) return presence

  // Realm operations refuse before anything else touches the call (T-BUG-05,
  // T-P3-12, T-BLT-05, spec 007 §10): the catalogue row's `facts.realm`.
  // TSL-E310 wins over whatever later refusal would otherwise fire first
  // (`Reflect.get`: an `any` result or TSL-E101; `Reflect.set`: TSL-E313, a
  // receiver-mutation refusal; `new Proxy`: TSL-E214, from its handler-object
  // argument). The row is selected by resolved origin only (ADR-EL-005),
  // never callee text.
  if (ref !== undefined && builtinRow(ref).facts.realm === "refused") {
    return refuseExpr(ctx, "TSL-E310", node, realmOperationRefusal(ref))
  }

  const model = origin === undefined ? undefined : ctx.registry.lookup(origin)

  // Block-owner entries (e.g. Effect.gen) take a generator function; the
  // generator argument lowers through gen.ts BEFORE the general argument
  // lowering, because a generator node would refuse with E251 there.
  if (model !== undefined) {
    const entry = ctx.registry.get(model)
    if (entry?.status === "block-owner") {
      if (view.arguments.length === 0) {
        return refuseExpr(ctx, "TSL-E214", node, "block owner without a generator argument")
      }
      return lowerGeneratorFunction(ctx, node, view.arguments, model)
    }
  }

  if (ref !== undefined && ref.owner === "Array" && ref.member === "isArray" && ref.placement === "static" && view.arguments.length === 0) {
    return refuseExpr(ctx, "TSL-E214", node, "Array.isArray without an argument")
  }

  // A call of a user function whose signature has a REST parameter packs its trailing arguments into the one list the
  // function takes (`tsir/0.6`, T-CHK-25): as a port operation and a static accessor do (`adapters/effect.ts`). Every other call lowers its arguments one for one.
  const restCall = isNew || (origin !== undefined && origin.k !== "local") || callee.kind !== SyntaxKind.Identifier ? undefined : restCallOf(ctx, node)
  const args: TsirExpr[] = []
  if (restCall !== undefined) {
    const packed = lowerRestArguments(ctx, node, view.arguments, restCall, calleeText)
    if ("code" in packed) return packed
    for (const arg of packed) args.push(arg)
  } else {
    // T-P6-70: a wider record value at an argument of a program function is judged after lowering, by the callee.
    const deferrable = deferrableProgramCall(ctx, node, callee) ? view.arguments : []
    for (const arg of deferrable) DEFERRABLE_ARGUMENTS.add(arg)
    try {
      for (const arg of view.arguments) {
        const lowered = lowerExpr(ctx, arg)
        if (isDiagnostic(lowered)) return lowered
        const added = origin?.k === "lib" ? refuseAddedIterator(ctx, arg) : undefined
        if (added !== undefined) return added
        args.push(lowered)
      }
    } finally {
      for (const arg of deferrable) DEFERRABLE_ARGUMENTS.delete(arg)
    }
  }

  // T-P6-88: `Number(o)` of an option: the absent value converts to NaN before the form is selected.
  if (ref?.owner === GLOBAL_OWNER && ref.member === "Number" && args[0] !== undefined) args[0] = numberArgument(ctx, args[0])

  // T-P6-58: `Math[k](…)`, the library's own `Math` by symbol and a key that is not a constant: a match on the key whose
  // arms call the modelled `Math` rows (`lowerMathKeyedCall`). Such a callee has no origin (the checker gives a computed
  // member no symbol), so it never reaches the library path below.
  if (!isNew && origin === undefined) {
    const keyed = lowerMathKeyedCall(ctx, node, callee, args)
    if (keyed !== undefined) return keyed
  }

  // The callee's name for a relation refusal (T-P3-15): every opaque node is
  // built by `lowerOpaqueCall`, which relates the arguments to the resolved
  // signature (T-FLOW-08).
  const calleeName = origin?.k === "lib" ? origin.name : origin?.k === "package" ? `${origin.pkg}/${origin.module}#${origin.export}` : qualifiedText(callee) ?? "a library constructor"

  // T-P6-09: `new C(…)` of an admitted record class of the program is the call of its constructor function, and
  // `C.m(…)` of a static method of one is the call of the module function `C.m`.
  const classCall = isNew ? lowerClassConstruction(ctx, node, callee, args) : lowerStaticMethodCall(ctx, node, callee, args)
  if (classCall !== undefined) return classCall

  // Only an ES constructor row is a `new` target the lowering models or names; every other `new` refuses.
  if (isNew && ref?.placement !== "constructor") {
    return refuseExpr(ctx, "TSL-E205", node, `new ${qualifiedText(callee) ?? "<unresolved>"}`)
  }

  const site: CallSite = { node, callee, argumentNodes: view.arguments, isNew, calleeText, ref, args, calleeName }
  return (origin === undefined ? undefined : lowerOriginCall(ctx, site, origin)) ?? lowerProgramCall(ctx, site)
}

/** The source text of a callee that is a property or element access reading a FIELD (a property, not a method, an
 * accessor or a namespace member) whose type, without `undefined`/`null`, has a call signature; `undefined` otherwise.
 * A checker panic propagates (`certain`), as on every other query of the lowering. */
function functionFieldCallee(ctx: LowerContext, callee: Node): string | undefined {
  if (callee.kind !== SyntaxKind.PropertyAccessExpression && callee.kind !== SyntaxKind.ElementAccessExpression) return undefined
  // The checker answers the field's symbol at the access (`h.run`), or at the key of an element access (`h["run"]`).
  const symbol = certain(() => ctx.adapter.symbolAt(callee)) ?? (callee.kind === SyntaxKind.ElementAccessExpression ? certain(() => ctx.adapter.symbolAt((callee as unknown as { argumentExpression: Node }).argumentExpression)) : undefined)
  if (symbol === undefined) return undefined
  const facts = ctx.adapter.symbolFacts(symbol)
  // `property` is exclusive of `method`, the accessors, functions, variables and namespace members (one flag per kind).
  if (!facts.has("property")) return undefined
  const type = certain(() => ctx.adapter.typeAt(callee))
  const callable = type === undefined ? undefined : certain(() => ctx.adapter.nonNullable(type))
  if (callable === undefined || certain(() => ctx.adapter.callSignatures(callable)).length === 0) return undefined
  return certain(() => ctx.adapter.nodeText(callee))
}

/** `g?.(x)` (ECMA-262 §13.3.9 OptionalExpression): when `g` is `null` or `undefined` the whole call, the evaluation of
 * its arguments included, is skipped and the value is `undefined`; otherwise it is the plain call. TSIR has no
 * optional-call marker (no schema change, T-FLOW-17), and the call node alone is the plain call typed `R | undefined`,
 * which an emitter cannot tell from a narrowed call whose result is an option. So the front lowers it to the node the
 * model already has for the same program, `g === undefined ? undefined : g(x)` (a `cond`: its arms are evaluated only
 * on their own path, so the arguments are bound inside the present arm). The comparison is with the callee's own absent
 * value (`null` for `F | null`, `undefined` for `F | undefined`: an option's `none` stands for exactly one of them).
 * The call node of the present arm keeps the callee's function result as its type (the optional call's own type is
 * that result or `undefined`, and the plain call returns the first).
 *
 * A callee the checker types as never nullish at this point (a function, a parameter that is not optional, a callee
 * narrowed earlier) makes the `?.` a no-op: the plain call, whose type is the checker's own. A callee whose function
 * type TSIR cannot see (an opaque or library value) is refused: the call node could not be typed. */
function shortCircuitOptionalCall(ctx: LowerContext, node: Node, call: Extract<TsirExpr, { readonly k: "call" }>): Lowered {
  if ((node as unknown as { readonly questionDotToken?: unknown }).questionDotToken === undefined) return call
  const callee = (node as unknown as { readonly expression: Node }).expression
  const value = lowerExpr(ctx, callee)
  if (isDiagnostic(value)) return value
  const types = typeResolverOf(ctx)
  const held = types.resolve(value.type)
  if (held.k !== "option") return call
  const fn = types.resolve(held.some)
  if (fn.k !== "fn") return refuseExpr(ctx, "TSL-E214", node, "an optional call `f?.(…)` of a callee whose function type the model cannot see")
  if (held.none === "both") return refuseExpr(ctx, "TSL-E214", callee, "an optional callee that may be `null` or `undefined` (`T | null | undefined`) has no call emission")
  const span = ctxSpan(ctx, node)
  const absent: TsirExpr = held.none === "null" ? { k: "lit", value: null, type: { k: "null" }, span } : libConstUndefined(span)
  const test: TsirExpr = { k: "eq", strict: true, negate: false, l: value, r: absent, type: { k: "bool" }, span }
  return { k: "cond", test, then: libConstUndefined(span), else: { ...call, type: fn.result }, type: call.type, span }
}

/** A call whose callee has an origin: a member of the library or of a package. `undefined` for one of the program, which
 * {@link lowerProgramCall} lowers. */
function lowerOriginCall(ctx: LowerContext, site: CallSite, origin: Origin): Lowered | undefined {
  const { callee, ref } = site
  // eval is a library symbol; it refuses instead of becoming an external.
  if (origin.k === "lib" && origin.name === "eval") {
    return refuseExpr(ctx, "TSL-E209", callee, "eval")
  }
  // The receiver is lowered once, whichever form the call takes. Only an instance member
  // (`Array.map`) carries the value it is called on; a static member (`Math.max`) is called
  // on the global namespace object, which is a qualifier and not a value: it has no receiver and the
  // callee is NOT lowered as an identifier (that would refuse the library object itself with TSL-E213).
  // A user namespace never reaches here (its origin is `local`). A package member has a receiver unless
  // its object is a qualifier (`extCallReceiverNode`).
  let receiverNode: Node | undefined
  let receiver: TsirExpr | null = null
  if (ref !== undefined && ref.placement === "instance" && callee.kind === SyntaxKind.PropertyAccessExpression) {
    receiverNode = (callee as unknown as { expression: Node }).expression
    const lowered = lowerExpr(ctx, receiverNode)
    if (isDiagnostic(lowered)) return lowered
    receiver = lowered
  }

  if (ref !== undefined && origin.k === "lib") {
    const modelled = lowerLibCall(ctx, site, origin, ref, receiver)
    if (modelled !== undefined) return atItsPlace(ctx, site.node, modelled)
  }
  return origin.k === "package" || origin.k === "lib" ? atItsPlace(ctx, site.node, lowerExtCall(ctx, site, origin, receiverNode, receiver)) : undefined
}

/** The call `lowered`, noted as landed where it has the type of its place and not the checker's (T-P6-334): so is what holds it. */
const atItsPlace = (ctx: LowerContext, node: Node, lowered: Lowered): Lowered => (isDiagnostic(lowered) ? lowered : landsIf(callTypeAtItsPlace(ctx, node) !== undefined, lowered))

/** A call of a function of the program: the callee names a collected declaration or a local. */
function lowerProgramCall(ctx: LowerContext, site: CallSite): Lowered {
  const { node, callee, argumentNodes, calleeText, args } = site
  if (callee.kind === SyntaxKind.Identifier) {
    const text = calleeText
    // Monomorphized instance call (T-P0-19): the plan pre-resolved this
    // call site's type-argument tuple; the callee is the instance id.
    const instance = instanceOfCall(ctx.mono, node, ctx.types.typeBindings)
    if (instance !== undefined) {
      const typed = userCallType(ctx, node)
      if ("refusal" in typed) return typed.refusal
      const type = typed.type
      return { k: "call", callee: instance.id, args, type, span: ctxSpan(ctx, node) }
    }
    const named = moduleDeclId(ctx, callee)
    if (named !== undefined && ctx.mono?.genericDeclIds.has(named) === true) {
      return refuseExpr(ctx, "TSL-E122", callee, `call to ${text} has no resolvable type-argument tuple (higher-rank or polymorphically recursive)`)
    }
    const declId = resolveModuleDecl(ctx, callee)
    if (declId !== undefined) {
      const typed = userCallType(ctx, node)
      if ("refusal" in typed) return typed.refusal
      const type = typed.type
      const call = { k: "call", callee: declId, args, type, span: ctxSpan(ctx, node) } as const
      noteNarrowedArguments(argumentNodes, call)
      return shortCircuitOptionalCall(ctx, node, call)
    }
    const local = localOf(ctx, callee)
    if (local !== undefined) {
      if (elementNameType(ctx, local) !== undefined && !provenPresent(ctx, callee, local)) return refuseElementName(ctx, callee)
      const typed = userCallType(ctx, node)
      if ("refusal" in typed) return typed.refusal
      const type = typed.type
      return shortCircuitOptionalCall(ctx, node, { k: "call", callee: local, args, type, span: ctxSpan(ctx, node) })
    }
    return refuseExpr(ctx, "TSL-E213", callee, unresolvedDetail(ctx, callee, undefined, `callee ${text}`))
  }
  // A callee that reads a function-typed record field (`h.run(n)`, `o.a.run(n)`, `h.run?.(n)`, `BOX.run(n)`,
  // `h["run"](n)`) resolves: it is classified by its type (D-09, T-CHK-42), not reported as unresolved. TSIR has no
  // call of a value (a `call` names a declaration or a local), so it is refused as a form, naming the local form.
  const field = functionFieldCallee(ctx, callee)
  if (field !== undefined) {
    return refuseExpr(ctx, "TSL-E214", callee, `callee ${field} reads a function-typed record field, and a call names a declaration or a local only: read the field into a local first (\`const f = ${field}; f(…)\`)`)
  }
  // `Struct.get(S, "make")("a")` runs what the function of the library handed out, which may be code of the program (T-P6-801).
  const giver = callee.kind === SyntaxKind.CallExpression ? calledName(ctx.adapter, callee) : undefined
  if (giver !== undefined) return refuseExpr(ctx, "TSL-E213", callee, `what \`${giver.name}\` of effect/${giver.module} gives is called, and what that runs is not known`)
  // A method by its name or by a key (`a["m"]()`): kept in a local first, it would lose its `this`.
  const method = memberSymbols(ctx, callee)
    .map((member) => certain(() => ctx.adapter.primaryDeclaration(member)))
    .find((declared) => declared?.kind === SyntaxKind.MethodSignature || declared?.kind === SyntaxKind.MethodDeclaration)
  return refuseExpr(ctx, "TSL-E213", callee, calleeForm(ctx.sf, callee, method) ?? "callee does not resolve to a local or a collected declaration")
}
