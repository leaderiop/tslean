import { UNKNOWN_TYPE, isUnknownType } from "@ts-lean/tsir"
import type { Diagnostic, Origin, TsirExpr, TsirType } from "@ts-lean/tsir"
import { ERROR_VALUE_TYPE, GLOBAL_OWNER, NATIVE_ERROR_CONSTRUCTORS, REGEXP_MATCH_LIST_TYPE, REGEX_ARGUMENT_FORM_IDS, REGEX_RECEIVER_FORM_IDS, builtinRow, canonicalModelId, constructorModelId, constructorRefusalReason, formById, memberResultOf, selectForm } from "@ts-lean/tsir/builtins"
import type { BuiltinRef, BuiltinRow, CallForm, CallShapeFacts, FormCall, FormId, TypeResolver } from "@ts-lean/tsir/builtins"
import { jsonParseCallType } from "../../adapters/json.ts"
import { modelIdForOrigin } from "../../registry/index.ts"
import { SyntaxKind, certain } from "../../tsapi.ts"
import type { Node } from "../../tsapi.ts"
import { mapType, recordClassOf } from "../../types.ts"
import { lowerOpaqueCall } from "../call-flows.ts"
import { JUDGED_FORMS, claimKey } from "../claimed-results.ts"
import { refuseExpr } from "../context.ts"
import type { LowerContext } from "../context.ts"
import type { CallSite } from "./arguments.ts"
import { brokenClaim } from "./call-claims.ts"
import { callTypeAtItsPlace, checkerContextualType, contextualType } from "./demanded-type.ts"
import { emptyFromEntriesUnknownType } from "./from-entries.ts"
import { landsIf } from "./landing.ts"
import { ctxSpan, isDiagnostic, refuseType, typeAt, typeResolverOf } from "./lowered.ts"
import type { Lowered, TypeAt } from "./lowered.ts"
import { regexSourceOf } from "./regex.ts"
import { isOptionalChainCall } from "./syntax.ts"
import { refuseExplicitConversion } from "./to-string.ts"
import { keptTextsType, keptUnknownsType } from "./unknown-elements.ts"

/* A call of a member of the library: the form its catalogue row selects. */

/** The checker's own shape of every callback argument a form of `row` expects: how many parameters its
 * (single) call signature declares and whether one is a rest parameter. JavaScript calls an array
 * callback with `(value, index, array)`, so a callback declaring more parameters than the form passes,
 * an optional one included, or a rest parameter, reads an argument the form does not supply. It is read
 * from the checker's signature, not from the syntax: a function literal and an identifier bound to a
 * function are the same thing here. `"no-single-signature"` when the value has none or several (a
 * union, an overload set, a non-function, `undefined`). The only checker-dependent input of
 * `selectForm` (D-03 §7). */
export function callShapeFacts(ctx: LowerContext, node: Node, row: BuiltinRow): CallShapeFacts {
  const args = (node as unknown as { arguments?: readonly Node[] }).arguments ?? []
  const callbacks = new Map<number, { readonly params: number; readonly rest: boolean } | "no-single-signature">()
  for (const form of row.forms) {
    const position = formById(form.id as FormId).callback?.arg
    if (position === undefined || callbacks.has(position) || args[position] === undefined) continue
    const type = certain(() => ctx.adapter.typeAt(args[position]!))
    // A contained panic would read as "no rest parameter": the form accepted.
    const signatures = type === undefined ? [] : certain(() => ctx.adapter.callSignatures(type))
    if (signatures.length !== 1) {
      callbacks.set(position, "no-single-signature")
      continue
    }
    const shape = ctx.adapter.signatureShape(signatures[0]!)
    callbacks.set(position, certain(() => ({ params: shape.parameters.length, rest: shape.rest })))
  }
  const callee = (node as unknown as { expression?: Node }).expression
  if (row.forms.some((form) => REGEX_RECEIVER_FORM_IDS.has(form.id)) && callee !== undefined && callee.kind === SyntaxKind.PropertyAccessExpression) {
    const regexReceiver = regexSourceOf(ctx, (callee as unknown as { expression: Node }).expression)
    if (regexReceiver === "fresh" || regexReceiver === "stateless") return { callbacks, regexReceiver }
  }
  if (row.forms.some((form) => REGEX_ARGUMENT_FORM_IDS.has(form.id)) && args[0] !== undefined) {
    const regexArgument = regexSourceOf(ctx, args[0])
    if (regexArgument !== undefined) return { callbacks, regexArgument }
  }
  return { callbacks }
}

/** The call `selectForm` judges (T-BLT-31, C03.38). A member call that is part of an optional chain on an option-typed
 * receiver is judged on the PAYLOAD (the row is applied to the value the chain found, D-03 §3), and against the member's
 * own result (`memberResultOf`, never the chain's `U | undefined`). The recorded node keeps the chain as its receiver and
 * the chain's type as its type (no schema change, D-10 §5). An option receiver outside an optional chain is judged as it
 * is, so no form accepts it. */
export function formCallOf(ctx: LowerContext, node: Node, ref: BuiltinRef, receiver: TsirExpr | null, args: readonly TsirExpr[], type: TsirType): FormCall {
  const argTypes = args.map((a) => a.type)
  if (receiver !== null && isOptionalChainCall(node)) {
    const types = typeResolverOf(ctx)
    const resolved = types.resolve(receiver.type)
    if (resolved.k === "option") {
      const payload = types.resolve(resolved.some)
      return { receiver: payload, args: argTypes, result: memberResultOf({ ref }, payload, argTypes, type, types), argExprs: args }
    }
  }
  // The argument expressions too: `JSON.stringify` of a record reads how the value was built (its key order, T-P5-10).
  return { receiver: receiver === null ? null : receiver.type, args: argTypes, result: type, argExprs: args }
}

/** `s.matchAll(re)` where its iterator is consumed at once (T-P6-73): the list of its match arrays
 * (`REGEXP_MATCH_LIST_TYPE`), which `String.matchAll:regexp` accepts. TSIR has no iterator value, and an iterator is
 * spent by its one pass (a second `for…of` over the same iterator sees nothing), so the list stands for it only where
 * the call itself is that one pass: the iterable of a `for…of` (a `for await` is refused before its iterable is lowered,
 * `forAwaitRefusal`) or the operand of a spread in an array literal, through parentheses. Any other use keeps the checker's iterator type, which no form accepts. `undefined` for
 * every other call. */
function matchAllCallType(node: Node, ref: BuiltinRef): TypeAt | undefined {
  if (ref.owner !== "String" || ref.member !== "matchAll" || ref.placement !== "instance") return undefined
  let at = node
  while (at.parent !== undefined && at.parent.kind === SyntaxKind.ParenthesizedExpression) at = at.parent
  const parent = at.parent
  if (parent === undefined) return undefined
  // A call whose parent is a `for…of` is its iterable: the head's other part is a declaration list or an assignment
  // target, which a call is not (TS2364 refuses the file), and the body is a statement.
  const consumed =
    parent.kind === SyntaxKind.ForOfStatement || (parent.kind === SyntaxKind.SpreadElement && parent.parent !== undefined && parent.parent.kind === SyntaxKind.ArrayLiteralExpression)
  return consumed ? { type: REGEXP_MATCH_LIST_TYPE } : undefined
}

/** The flow site of an opaque call whose operand lands at no declared record, by the form's `site` fact (the catalogue
 * row, `CallForm.site`): the non-record relation has nothing to relate there (spec 007 §6). */
const FORM_SITES: Readonly<Record<NonNullable<CallForm["site"]>, (callee: string) => string>> = {
  "unknown-own-keys": (callee) => `${callee} of an \`unknown\` value (an own-key read: nothing lands at a record)`,
  "record-object": (callee) =>
    `${callee} of a string-keyed plain object or its \`[string, V]\` pairs (the operand lands at the lib's \`{ [s: string]: T }\` or \`Iterable<readonly [PropertyKey, T]>\` with \`T\` the object's own value type, no declared record)`,
  "regexp-protocol": (callee) =>
    `${callee} with a regular expression (the engine value lands at the lib's \`Symbol.replace\`/\`Symbol.split\`/\`Symbol.match\`/\`Symbol.search\` protocol type, no declared record; the other operands are primitives)`,
}

/** `Object.values(v)` of an `unknown` value `v` (T-P0-45): a list of `unknown` values. The checker types it `any[]` (the
 * `values(o: {})` overload), which the mapper refuses (`any`, ADR-EL-006 clause (d)); the values of an object of unknown
 * shape are values of any kind, the carrier's own. `undefined` for every other call. */
function unknownValuesType(ref: BuiltinRef, args: readonly TsirExpr[]): TypeAt | undefined {
  if (ref.owner !== "Object" || ref.member !== "values" || ref.placement !== "static" || args.length !== 1 || !isUnknownType(args[0]!.type)) return undefined
  return { type: { k: "array", elem: UNKNOWN_TYPE, readonly: false } }
}

/** Why a `Date` call that selects no form is refused (T-P6-52), by what the call would read: the host time zone,
 * a string parse, an implementation-defined string, or an operand the form does not take. The local-time members without a
 * form that build no string are Annex B's two-digit-year pair; the others are the forms `Date.getLocal` / `Date.setLocal`
 * over the parametric zone, refused with the form's reason. */
function dateRefusal(ref: BuiltinRef, arity: number, args: readonly TsirExpr[], reason: string): string {
  if (ref.placement === "constructor") {
    if (arity >= 2) return "`new Date(year, month, …)` reads its fields in the host time zone (LocalTime, realm.8)"
    return `\`new Date(v)\`: ${reason}`
  }
  if (ref.placement === "static") return `\`Date.${ref.member}(v)\`: ${reason}`
  const row = builtinRow(ref)
  if (ref.member === "toISOString" || ref.member === "toJSON") return `\`Date#${ref.member}\` writes the date in the format of the standard, and the model has no text of a date: pass on the time (\`getTime()\`)`
  if (ref.member.startsWith("to")) return `\`Date#${ref.member}\` builds a string whose format (and, for the local forms, time-zone name) the model does not have`
  if (row.facts.readsLocalTime && row.forms.length === 0) return `\`Date#${ref.member}\` reads the host time zone and has no model (Annex B §B.2.3; realm.8)`
  return `\`Date#${ref.member}\`: ${reason}`
}

/** Why `JSON.stringify` of a value of `type` may answer `undefined`, `undefined` when it always answers a string (or throws):
 * SerializeJSONProperty (ECMA-262 §25.5.2.2) answers `undefined` for `undefined`, a function and a symbol (which has no
 * TSIR type, `TSL-E102`). An element or a field that may be `undefined` is not this case: the text of the array or the
 * record is a string. A type the model holds only by name (a library's, `unknown`) is taken to be able to be one. */
function unserializedValue(type: TsirType, types: TypeResolver): string | undefined {
  const resolved = types.resolve(type)
  switch (resolved.k) {
    case "undef":
    case "void":
      return "is `undefined`"
    case "option":
      return resolved.none === "null" ? unserializedValue(resolved.some, types) : "may be `undefined`"
    case "fn":
      return "is a function"
    case "lib":
    case "opaque":
      return "has a type the model holds only by name, so it may be `undefined` as far as the model can tell"
    default:
      return undefined
  }
}

/** Refuse a `JSON.stringify` call no form models whose result may be `undefined` (T-P6-94): the ES library declares the
 * result `string`, so the opaque external would type it `TsLean.JsString`, and `JSON.stringify(v) === undefined` would be
 * the constant `false`. TSL-E214, located at the argument that decides it: a value that may be `undefined` or is a
 * function, an instance of a class with a `toJSON` (SerializeJSONProperty step 2 serializes what it returns), or a replacer
 * function whose result may be one of these (step 3: it is called on the whole value too). `undefined` when the result is a
 * string: the call stays the opaque external. A value whose type is refused, or is `unknown`, keeps that refusal. */
function refuseUnserialized(ctx: LowerContext, args: readonly TsirExpr[], nodes: readonly Node[]): Diagnostic | undefined {
  const types = typeResolverOf(ctx)
  const declared = "`JSON.stringify` then answers `undefined`, which its declared type `string` does not say"
  const [value, replacer] = args
  if (value !== undefined && !isUnknownType(value.type)) {
    const why = unserializedValue(value.type, types)
    if (why !== undefined) return refuseExpr(ctx, "TSL-E214", nodes[0]!, `the argument of \`JSON.stringify\` ${why}: ${declared}; test the value first, or serialize it inside an array or a record`)
    // The record of a class does not say which methods an instance has: the checker does. A record that holds a function is
    // not exact (R-Exact, `TSL-E305`), so only an instance can bring a `toJSON` here.
    const record = types.resolve(value.type)
    if (record.k === "ref" && recordClassOf(ctx.types, record.decl) !== undefined) {
      const instance = certain(() => ctx.adapter.typeAt(nodes[0]!))
      if (instance === undefined || certain(() => ctx.adapter.properties(instance)).some((p) => certain(() => ctx.adapter.symbolName(p)) === "toJSON")) {
        return refuseExpr(ctx, "TSL-E214", nodes[0]!, `the argument of \`JSON.stringify\` is an instance of a class with a \`toJSON\`, whose result is serialized in its place and may be \`undefined\`: ${declared}`)
      }
    }
  }
  if (replacer === undefined) return undefined
  const resolved = types.resolve(replacer.type)
  const called = resolved.k === "option" ? types.resolve(resolved.some) : resolved
  const why = called.k === "fn" ? unserializedValue(called.result, types) : undefined
  return why === undefined ? undefined : refuseExpr(ctx, "TSL-E214", nodes[1]!, `the replacer of \`JSON.stringify\` is called on the whole value too, and its result ${why}: ${declared}`)
}

/** The type of `new Map()` with no type arguments and no entries, which the library declares `Map<any, any>` whatever its place is: the map its
 * place takes (T-P6-323). An empty map is a map of any keys and values. A place whose type has no form is refused for that type
 * (`Map<bigint, string>`). `undefined` for any other call, and where the place is no map. */
function emptyMapAtItsPlace(ctx: LowerContext, node: Node, ref: BuiltinRef, args: readonly TsirExpr[]): TypeAt | undefined {
  if (ref.placement !== "constructor" || ref.owner !== "Map" || args.length > 0) return undefined
  if ((node as unknown as { readonly typeArguments?: readonly Node[] }).typeArguments !== undefined) return undefined
  const place = contextualType(ctx, node)
  const type = place?.k === "option" ? place.some : place
  if (type !== undefined) return type.k === "map" && type.plain !== true ? { type } : undefined
  const demanded = checkerContextualType(ctx, node)
  if (demanded === undefined) return undefined
  const refusal = mapType(ctx.types, demanded, node, 0)
  return "code" in refusal ? { refusal } : undefined
}

/** A call of a member of the library, by the form its catalogue row selects; `undefined` where no form models it and the call may
 * stay an opaque external ({@link lowerExtCall}). */
export function lowerLibCall(ctx: LowerContext, site: CallSite, origin: Extract<Origin, { readonly k: "lib" }>, ref: BuiltinRef, receiver: TsirExpr | null): Lowered | undefined {
  const { node, argumentNodes, isNew, args, calleeName } = site
  // The form is selected ONCE, here, from the row and the lowered types (D-03 §3 "Decide once").
  const row = builtinRow(ref)
  // A constructor no row models never needs the result type (the reason is fixed).
  // `JSON.parse(s)` (the JSON adapter, T-P5-09): its `any` result is typed at the call site, `unknown` where the context
  // takes an `unknown` value and `T` under the cast `JSON.parse(s) as T` (`adapters/json.ts`).
  // `new Error(m)` and the NativeErrors build the one modelled error value, whatever TypeScript names its type (T-P6-17:
  // the lib's `Error` interface is not that record, and `TypeError` and `Error` must be one thrown type).
  const errorValue = ref.placement === "constructor" && NATIVE_ERROR_CONSTRUCTORS.includes(ref.owner)
  const emptyMap = emptyMapAtItsPlace(ctx, node, ref, args)
  const typed =
    ref.placement === "constructor" && row.forms.length === 0
      ? undefined
      : errorValue
      ? { type: ERROR_VALUE_TYPE }
      : unknownValuesType(ref, args) ?? keptUnknownsType(ctx, node, ref, receiver) ?? keptTextsType(ctx, node, ref, receiver, args) ?? matchAllCallType(node, ref) ?? jsonParseCallType(ctx, node, ref) ?? emptyFromEntriesUnknownType(ctx, node) ?? callTypeAtItsPlace(ctx, node) ?? emptyMap ?? typeAt(ctx, node)
  // `selectForm` never sees a refused result type (T-BLT-24, C03.22): it decides before any form is tried.
  // A Map or Set constructor with an argument is refused TSL-E205 naming the argument's kind (C03.26:
  // `new Map(null)`, `new Map(setValue)`, `new Map<string | number, number>(m)`); one with nothing to name
  // (`new Map<string | number, number>()`) is refused by the mapper's own kind and code. Any other call
  // is no form's call, so it stays the opaque external below (its type deferred).
  const refused = typed !== undefined && "refusal" in typed ? typed : undefined
  if (refused !== undefined && ref.placement === "constructor") {
    const reason = ref.owner === "Map" || ref.owner === "Set" ? constructorRefusalReason(ref.owner, args.map((a) => a.type), typeResolverOf(ctx)) : undefined
    return reason === undefined ? refuseType(ctx, refused) : refuseExpr(ctx, "TSL-E205", node, `new ${ref.spelledOwner}: ${reason}`)
  }
  const type = typed !== undefined && "type" in typed ? typed.type : undefined
  const selected =
    refused !== undefined
      ? ({ k: "unmodelled", reason: "the call's result type has no TSIR form" } as const)
      : type === undefined
      ? ({ k: "unmodelled", reason: "no facade row models this call" } as const)
      : selectForm(row, formCallOf(ctx, node, ref, receiver, args, type), typeResolverOf(ctx), callShapeFacts(ctx, node, row))
  if (selected.k === "form") {
    if (selected.form.typeTest !== undefined) {
      return { k: "typeTest", op: selected.form.typeTest, arg: args[0]!, value: null, type: type!, span: ctxSpan(ctx, node) }
    }
    if (ref.placement === "constructor") {
      if (ref.owner === "Map" || ref.owner === "Set") {
        const made = lowerOpaqueCall(ctx, { call: node }, { libCall: { model: constructorModelId(ref.owner), form: selected.form.id, receiver: null, args, type: type! } }, node, calleeName)
        return isDiagnostic(made) ? made : landsIf(emptyMap !== undefined, made)
      }
      if (errorValue) {
        return lowerOpaqueCall(ctx, { call: node }, { libCall: { model: canonicalModelId(ref), form: selected.form.id, receiver: null, args, type: type! } }, node, calleeName)
      }
      // `new Date(t)` / `new Date(d)` (T-P6-52, realm.7), `new Date()` (a clock read, T-P6-60): a fresh `Date` cell. `Date(…)` without `new` returns a string
      // (§21.4.2.1 step 1), never the cell: it selects no form (its result is no `Date`).
      if (ref.owner === "Date" && isNew) {
        return lowerOpaqueCall(ctx, { call: node }, { libCall: { model: canonicalModelId(ref), form: selected.form.id, receiver: null, args, type: type! } }, node, calleeName)
      }
      return refuseExpr(ctx, "TSL-E205", node, `new ${ref.spelledOwner}: no lowering for the ${selected.form.id} form`)
    }
    const callSite = selected.form.site === undefined ? { call: node } : { synthesized: FORM_SITES[selected.form.site](calleeName) }
    const modelled = lowerOpaqueCall(ctx, callSite, { libCall: { model: modelIdForOrigin(origin)!, form: selected.form.id, receiver, args, type: type! } }, node, calleeName)
    return isDiagnostic(modelled) || !JUDGED_FORMS.has(claimKey(ref)) ? modelled : (brokenClaim(ctx, ref, node, argumentNodes, receiver, args, type!) ?? modelled)
  }
  // A `Date` no form models (T-P6-52) is refused, located, by what it reads (`TSL-E214`): never an opaque external,
  // which would be one fixed function of its arguments.
  // The statics are those of a `neverExternal` form: `Date.now` and `Date.parse` (T-P6-55: the `ToString` of an argument
  // that is not a string runs a conversion). `Date.UTC` reads no host state and keeps its external.
  if (ref.owner === "Date" && (ref.placement === "instance" || (ref.placement === "constructor" && isNew) || (ref.placement === "static" && row.forms.some((form) => formById(form.id as FormId).neverExternal === true)))) {
    return refuseExpr(ctx, "TSL-E214", node, dateRefusal(ref, argumentNodes.length, args, selected.reason))
  }
  // `JSON.stringify` of a value it may answer `undefined` for (T-P6-94) is refused: never an external typed `string`.
  if (ref.owner === "JSON" && ref.member === "stringify") {
    const refusal = refuseUnserialized(ctx, args, argumentNodes)
    if (refusal !== undefined) return refusal
  }
  // A constructor no form accepts refuses with the form's own reason (T-P2-59: never an ill-typed `libCall`).
  if (ref.placement === "constructor") return refuseExpr(ctx, "TSL-E205", node, `new ${ref.spelledOwner}: ${selected.reason}`)
  // `String(o)` / `Number(o)` of a value that is not primitive run its own `toString` / `valueOf` (ECMA-262 ToPrimitive,
  // §7.1.1), code the model does not run: refused at the argument like the implicit ToString (T-P6-18, T-P0-41).
  if (ref.owner === GLOBAL_OWNER && (ref.member === "String" || ref.member === "Number") && args[0] !== undefined) {
    const refusal = refuseExplicitConversion(ctx, ref.member, args[0], argumentNodes[0]!)
    if (refusal !== undefined) return refusal
  }
  // A global function call no form accepts (`String(n)` with `n: number | undefined`, `parseInt(s, r)` with an optional
  // radix) is refused, located: the global has no external signature to stand for it (T-P6-18).
  if (ref.owner === GLOBAL_OWNER) return refuseExpr(ctx, "TSL-E214", node, `the global \`${ref.member}\` call: ${selected.reason}`)
  return undefined
}
