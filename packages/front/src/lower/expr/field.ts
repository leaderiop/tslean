import { typeofTagOfMember, unaliased } from "@ts-lean/tsir"
import type { Diagnostic, TsirExpr, TsirType } from "@ts-lean/tsir"
import { isErrorValueType, isRegExpValueType } from "@ts-lean/tsir/builtins"
import { refuseDataClassMember, refuseEffectMember } from "../../adapters/effect.ts"
import type { Node } from "../../tsapi.ts"
import { declarations } from "../../types.ts"
import { flagEvidence, lowerExpr, refuseExpr } from "../context.ts"
import type { LowerContext } from "../context.ts"
import { uncheckedIndexReadType, useTakesAbsent } from "./absentable.ts"
import { lowerAccessorRead } from "./class-members.ts"
import { LIBRARY_KEY, libConst, libConstOf } from "./lib-const.ts"
import { ctxSpan, deferredType, isDiagnostic, typeAt, typeResolverOf } from "./lowered.ts"
import type { Lowered } from "./lowered.ts"
import { declaresField, refuseAddedMember } from "./member-sources.ts"
import { builtinRead, memberRead } from "./member-symbols.ts"
import { absentAtRead, declaredFieldType, placeReadType, unknownReadType } from "./narrowing.ts"
import { atOpenRecord, wholeAtOpenRecord } from "./open-record.ts"
import { qualifiedText } from "./syntax.ts"
import { carrierField, heldMap, optionalTypeofUnion, plainObjectReceiver, typeofUnionDeclOf } from "./type-facts.ts"
import type { TypeofUnionDecl } from "./type-facts.ts"

/* Member reads by a name (`o.f`), and the reads by a key that are the same read. */

export function lowerPropertyAccess(ctx: LowerContext, node: Node): Lowered {
  const qualified = qualifiedText(node)
  if (qualified !== undefined) {
    const model = libConstOf(ctx, qualified, node)
    if (model !== undefined) return libConst(ctx, node, model)
  }
  // Effect module values and service-tag members (Effect adapter, T-P5-02).
  const effectMember = refuseEffectMember(ctx, node)
  if (effectMember !== undefined) return effectMember
  const view = node as unknown as { expression: Node; name: Node; questionDotToken?: unknown }
  const optionalChain = view.questionDotToken !== undefined
  const name = (view.name as unknown as { text: string }).text
  // A property access reaches here only as a VALUE read: a call of a built-in method never lowers its callee as an expression
  // (`lowerCall` reads the row), so a method of the library read here is a detached one (T-FLOW-17).
  const detached = detachedLibraryMethod(ctx, node, name)
  if (detached !== undefined) return refuseExpr(ctx, "TSL-E214", node, detached)
  const obj = lowerExpr(ctx, view.expression)
  if (isDiagnostic(obj)) return obj
  return refuseAbsentRead(ctx, node, obj, `\`.${name}\``) ?? lowerMemberRead(ctx, node, view.expression, obj, name, optionalChain)
}

/** The refusal of a read of `what` through a receiver that TypeScript says may be `null` or `undefined` where no `?.` skips the read: a
 * comment silences its error, and JavaScript throws there, where the model would read `undefined` (T-P6-740). */
export function refuseAbsentRead(ctx: LowerContext, node: Node, obj: TsirExpr, what: string): Diagnostic | undefined {
  const view = node as unknown as { readonly expression: Node; readonly questionDotToken?: unknown }
  if ("code" in obj.type || typeResolverOf(ctx).resolve(obj.type).k !== "option" || view.questionDotToken !== undefined || !absentAtRead(ctx, view.expression, obj)) return undefined
  return refuseExpr(ctx, "TSL-E214", node, `${what} read of a value that may be \`null\` or \`undefined\`: JavaScript throws there — test the value first, or read it with \`?.\``)
}

/** The read `node` of the member `name` of `receiver`, lowered to `obj`: `x.length` and `x?.length`, and of a value of the library
 * `x["length"]`, `x?.["length"]` and `x[K]` too (T-P6-235). */
function lowerMemberRead(ctx: LowerContext, node: Node, receiver: Node, obj: TsirExpr, name: string, optionalChain: boolean): Lowered {
  const errorRead = refuseErrorValueRead(ctx, node, obj, name)
  if (errorRead !== undefined) return errorRead
  const functionProperty = refuseFunctionProperty(ctx, node, obj, name)
  if (functionProperty !== undefined) return functionProperty
  const plainRead = refusePlainObjectRead(ctx, node, obj, name, optionalChain)
  if (plainRead !== undefined) return plainRead
  // A read of a union of primitive members (T-P6-22): only `length`, shared by a string and an array, lowers.
  if (optionalTypeofUnion(ctx, obj.type)) return refuseExpr(ctx, "TSL-E214", node, `\`?.${name}\` read on an optional union of primitive members: test it against \`undefined\` first, then read the member`)
  const union = typeofUnionDeclOf(ctx, obj.type)
  if (union !== undefined) {
    if (name !== "length") return refuseExpr(ctx, "TSL-E214", node, `\`.${name}\` read on a union of primitive members: only \`length\` of a union of a string and an array of strings is read without narrowing; narrow it with \`typeof\` or \`Array.isArray\` first`)
    // `x?.length` on the union itself (never absent) reads as `x.length`.
    return lowerSharedMemberRead(ctx, node, obj, union, deferredType(typeAt(ctx, node)), (member, type) => ({ k: "field", obj: member, name, optionalChain: false, type, span: ctxSpan(ctx, node) }))
  }
  const accessor = lowerAccessorRead(ctx, node, receiver, obj, name, optionalChain)
  if (accessor !== undefined) return accessor
  const dataMember = refuseDataClassMember(ctx, node, obj, name)
  if (dataMember !== undefined) return dataMember
  // A property of a string-keyed plain object (T-P2-158) is read through its index signature: with
  // `noUncheckedIndexedAccess` off the checker types `m.k` as the value, as it types `m[k]`, so the read follows the
  // element read's rule (T-P6-27).
  if (plainObjectReceiver(ctx, obj) && !flagEvidence(ctx).indexReads) {
    const type = deferredType(typeAt(ctx, node))
    const read = uncheckedIndexReadType(ctx, node, obj, type, () => useTakesAbsent(ctx, node))
    if (read !== type && "code" in read) return read
    return { k: "field", obj, name, optionalChain, type: read, span: ctxSpan(ctx, node) }
  }
  return lowerFieldRead(ctx, node, receiver, obj, name, optionalChain)
}

/** The read `node` of the field `name` of a record, `obj` the lowered `receiver`: the one rule of `o.f`, `o?.f`, `o["f"]` and
 * `o?.["f"]` (T-P6-214). A field that is the `unknown` carrier (T-P0-79, `frame.value` of `{ readonly value: unknown; … }`) is
 * read like a local declared `unknown`, at the kind the checker narrowed it to, through a `?.` too (T-P6-210). Any other field is
 * read at the checker's type of it, or at the type it is declared at ({@link placeReadType}). */
export function lowerFieldRead(ctx: LowerContext, node: Node, receiver: Node, obj: TsirExpr, name: string, optionalChain: boolean): Lowered {
  if (carrierField(ctx, obj, name)) {
    const read = unknownReadType(ctx, node, typeAt(ctx, node))
    return "code" in read ? read : { k: "field", obj, name, optionalChain, type: read, span: ctxSpan(ctx, node) }
  }
  const type = placeReadType(ctx, node, typeAt(ctx, node), declaredFieldType(ctx, obj, name, optionalChain))
  return { k: "field", obj: atOpenRecord(ctx, receiver, obj, name, type), name, optionalChain, type: wholeAtOpenRecord(ctx, node, type), span: ctxSpan(ctx, node) }
}

/** A read of a property of a function value (`f.length`, `f.name`, `f["v"]`, `g?.length`) is refused, located
 * (T-P0-68): the model holds a function as a Lean function, which has no properties, so the read has no meaning to emit
 * (the projection `f.v` does not elaborate). The ES properties of a function instance (`length`, `name`, `prototype`)
 * are not modelled, and a TypeScript expando property (`f.v = 5` at module level) is module state the model does not
 * hold: a model of the read would read one value of it, where JavaScript reads the last one written. A call of a
 * method of the function (`f.call`, `f.bind`) never lowers its callee here. */
export function refuseFunctionProperty(ctx: LowerContext, node: Node, obj: TsirExpr, name: string | undefined): Diagnostic | undefined {
  if ("code" in obj.type) return undefined
  const decls = declarations(ctx.types)
  const receiver = unaliased(obj.type, decls)
  const fn = receiver.k === "option" ? unaliased(receiver.some, decls) : receiver
  if (fn.k !== "fn") return undefined
  const what = name === undefined ? "an element" : `\`.${name}\``
  return refuseExpr(ctx, "TSL-E214", node, `${what} read as a property of a function value: the model holds a function as a function, without properties (\`length\`, \`name\` and properties assigned to a function are not modelled)`)
}

/** A property read of a receiver whose TSIR type is a `map` (T-P2-143, T-P2-158). On a string-keyed plain object
 * (`Record<string, V>` or an index signature `{ [k: string]: V }`, the `map` marked `plain`), `m[k]`, `m.k`, `m?.[k]`
 * and `m?.k` are modelled own-property reads (`TsLean.JsMap.ownGetM`): an own key reads its value, and a key the object
 * does not own that `Object.prototype` defines (`toString`, `constructor`, `__proto__`, …) is a model failure, never
 * `undefined`. On an ES `Map` (no marker) the only read kept is a built-in instance member (`Map#size`), selected by
 * resolved origin, never by spelling; any other is refused, located: a `Map` holds its entries apart from its
 * properties. */
export function refusePlainObjectRead(ctx: LowerContext, node: Node, obj: TsirExpr, name: string | undefined, optionalChain: boolean): Diagnostic | undefined {
  const held = heldMap(ctx, obj)
  if (held === undefined || held.plain === true) return refuseAddedMember(ctx, node, obj, name)
  const ref = name === undefined ? undefined : builtinRead(ctx, node, name)
  if (ref !== undefined && ref.placement === "instance") return undefined
  const spelled = name === undefined ? (optionalChain ? "`?.[…]`" : "`[…]`") : `\`${optionalChain ? "?." : "."}${name}\``
  return refuseExpr(
    ctx,
    "TSL-E214",
    node,
    `${spelled} read as a property of an ES \`Map\`: a \`Map\` holds its entries apart from its properties, and of an ES \`Map\` only the built-in members are read (\`get\`, \`has\`, \`size\`, …)`,
  )
}

/** The reason `node` is refused when it names an instance METHOD of the ES library and is read as a value instead of
 * called (`const p = xs.indexOf; p(1)`, `ys.map(xs.indexOf)`), or `undefined` when it is not one. JavaScript binds
 * `this` at the call (`p(1)` throws a `TypeError`: `this` is undefined), the model has no receiver to bind, and the
 * Lean projection `xs.indexOf` does not exist, so the read has no meaning to emit. Selected by the resolved origin
 * and the symbol's kind, never by spelling: a user record's field of function type, a library property
 * (`length`) and a static member are not this (T-FLOW-17). */
function detachedLibraryMethod(ctx: LowerContext, node: Node, name: string): string | undefined {
  const ref = builtinRead(ctx, node, name)
  if (ref === undefined || ref.placement !== "instance") return undefined
  const symbol = memberRead(ctx, node, name)
  if (symbol === undefined || !ctx.adapter.symbolFacts(symbol).has("method")) return undefined
  return `\`.${ref.member}\` read as a value: a built-in method is bound to its receiver only at the call, so a detached method has no meaning in the model`
}

/** A member read of the modelled error value (`new Error(m).message`, `e["name"]`, T-P6-17) is refused, located: the value
 * is the error record's `tsl-value/0` view (an opaque TSIR type, carried as `TsLean.TslValue`), which no field projection
 * reads; the record's `name` and `message` are what a thrown error carries out of the function. */
/** The own properties of a match array (ECMA-262 §22.2.7.2 steps 22–24, §22.2.7.8 `indices`), which the carrier does not
 * hold (T-P6-44). */
const MATCH_ARRAY_PROPERTIES: ReadonlySet<string> = new Set(["index", "input", "groups", "indices"])

export function refuseErrorValueRead(ctx: LowerContext, node: Node, obj: TsirExpr, name: string | undefined): Lowered | undefined {
  if (isRegExpValueType(obj.type)) {
    // A member read of the modelled regular expression (`/a/.source`, `re.lastIndex`, `re["flags"]`, T-P6-07) is refused the
    // same way: the value is opaque to TSIR (`TsLean.RegExp`), no field projection reads it, and its members the model runs
    // are call forms (EL-COMP-012 §6.1).
    return refuseExpr(ctx, "TSL-E214", node, `a member read${name === undefined ? "" : ` (\`.${name}\`)`} of a regular expression: the modelled value is read only by its call forms (\`test\`, and \`replace\`/\`split\` taking it)`)
  }
  if (name !== undefined && MATCH_ARRAY_PROPERTIES.has(name)) {
    // A match array's own properties (`m.index`, `m.input`, `m.groups`, `m.indices`, T-P6-44): the carrier is the array of
    // the match and its captures (`REGEXP_MATCH_ARRAY_TYPE`), without them. An array has no property of these names, so
    // the read is a match array's (or a user type's the mapper made an array, which has none either).
    const decls = declarations(ctx.types)
    const resolved = unaliased(obj.type, decls)
    const payload = resolved.k === "option" ? unaliased(resolved.some, decls) : resolved
    if (payload.k === "array") {
      return refuseExpr(ctx, "TSL-E214", node, `a read of \`.${name}\` of a match array: the model carries the matched substring and the captures, not the array's \`index\`, \`input\`, \`groups\` and \`indices\` properties`)
    }
  }
  if (!isErrorValueType(obj.type)) return undefined
  return refuseExpr(ctx, "TSL-E214", node, `a member read${name === undefined ? "" : ` (\`.${name}\`)`} of an error value \`new Error(...)\` built: the error record is thrown, not read in the program`)
}

/** The member `name` of the value `obj` of the library, which `node` reads by a key: the read with a dot. */
export function lowerKeyedMember(ctx: LowerContext, node: Node, obj: TsirExpr, name: string): Lowered {
  const view = node as unknown as { readonly expression: Node; readonly argumentExpression: Node; readonly questionDotToken?: unknown }
  const detached = detachedLibraryMethod(ctx, node, name)
  if (detached !== undefined) return refuseExpr(ctx, "TSL-E214", node, detached)
  // `xs["NaN"]`: the checker takes it for a number, and it names no member.
  if (memberRead(ctx, node, name) === undefined) return refuseExpr(ctx, "TSL-E214", view.argumentExpression, `${LIBRARY_KEY} that names no member of it: ${JSON.stringify(name)}`)
  return lowerMemberRead(ctx, node, view.expression, obj, name, view.questionDotToken !== undefined)
}

/** A read every member of a union of a string and an array of strings has (`x.length`, `x[i]`; T-P6-22, `tsir/0.16`),
 * lowered to the match over the union the checker's types imply: `typeof x === "string" ? read(x as string) : read(x as
 * the array member)`, each arm reading its member as that member's own read does (`read` builds it at the narrowed
 * receiver). The receiver is a variable, read once per arm with no evaluation in between, so the test and the arm read
 * the same value. Refused `TSL-E214` when the union has a member that is neither a string nor the array (`string |
 * number`: no read is shared), or when the receiver is not a variable (bind it to a local first). */
export function lowerSharedMemberRead(ctx: LowerContext, node: Node, obj: TsirExpr, union: TypeofUnionDecl, type: TsirType, read: (receiver: TsirExpr, type: TsirType) => TsirExpr): Lowered {
  const isEnum = (id: string): boolean => declarations(ctx.types).get(id)?.k === "enum"
  const stringMember = union.members.find((m) => typeofTagOfMember(m, isEnum) === "string")
  const arrayMember = union.members.find((m) => m.k === "array")
  // Unreachable on a checked program (the checker types `.length` and `[i]` of a union only when every member has
  // them), kept so a TSIR read is never built over a member without it.
  if (stringMember === undefined || arrayMember === undefined || union.members.length !== 2) {
    return refuseExpr(ctx, "TSL-E214", node, `a member read on the union \`${union.name}\`: only a union of a string and an array of strings has members its kinds share; narrow it with \`typeof\` first`)
  }
  if (obj.k !== "var") return refuseExpr(ctx, "TSL-E214", node, "a member read on a union of a string and an array whose receiver is not a variable: bind it to a local, whose kind is then tested once per read")
  const span = ctxSpan(ctx, node)
  const test: TsirExpr = { k: "typeTest", op: "typeof", arg: obj, value: "string", type: { k: "bool" }, span: obj.span }
  return { k: "cond", test, then: read({ ...obj, type: stringMember }, type), else: read({ ...obj, type: arrayMember }, type), type, span }
}

/** The read of the property `name` of an object binding pattern, located at the binding's name `at`: exactly the
 * read `obj.name` a hand-written `const local = obj.name` lowers to (T-P6-19), with the checker's type at the name.
 * The receiver is a record or a union ({@link patternReceiver}), so no function property can be read here; a data class member
 * outside the declared fields is refused as in `lowerPropertyAccess`. Any other property the record does not declare is
 * refused, located (T-P6-206): a member of `Object`, the library's or one the program adds, a method, a get accessor. The
 * model's value has its record's fields alone. */
export function lowerPatternPropertyRead(ctx: LowerContext, at: Node, obj: TsirExpr, name: string): Lowered {
  const dataMember = refuseDataClassMember(ctx, at, obj, name)
  if (dataMember !== undefined) return dataMember
  if (!declaresField(ctx, obj.type, name)) return refuseExpr(ctx, "TSL-E214", at, `a destructuring reads \`${name}\`, which is no field of the record: a member of \`Object\`, a method and a get accessor are not fields the model holds`)
  return { k: "field", obj, name, optionalChain: false, type: deferredType(typeAt(ctx, at)), span: ctxSpan(ctx, at) }
}
