import { allFields, baseTypeOf, isUnknownType, typeofTagOfMember, unaliased } from "@ts-lean/tsir"
import type { Diagnostic, TsirExpr, TsirType } from "@ts-lean/tsir"
import { refuseDataClassMember } from "../../adapters/effect.ts"
import { SyntaxKind } from "../../tsapi.ts"
import type { Node } from "../../tsapi.ts"
import { declarations } from "../../types.ts"
import { flagEvidence, lowerExpr, refuseExpr } from "../context.ts"
import type { LowerContext } from "../context.ts"
import { uncheckedIndexReadType, useTakesAbsent } from "./absentable.ts"
import { constantKeyValue, literalKeyOf, numberOfKey } from "./constant-value.ts"
import type { NotConstant } from "./constant-value.ts"
import { lowerFieldRead, lowerKeyedMember, lowerSharedMemberRead, refuseAbsentRead, refuseErrorValueRead, refuseFunctionProperty, refusePlainObjectRead } from "./field.ts"
import { LIBRARY_KEY, libConstByKey } from "./lib-const.ts"
import { ctxSpan, deferredType, isDiagnostic, typeAt } from "./lowered.ts"
import type { Lowered } from "./lowered.ts"
import { refuseAddedElementAt } from "./member-sources.ts"
import { declaredElementType, placeReadType, unknownReadType } from "./narrowing.ts"
import { declaredHolder, isTypeDiagnostic, optionalTypeofUnion, plainObjectReceiver, presentType, typeofUnionDeclOf } from "./type-facts.ts"
import type { TypeofUnionDecl } from "./type-facts.ts"
import { literalUnionKeyedRead } from "./union-key.ts"

/* Member reads by a key (`xs[i]`, `o[k]`). */

/** The key of an element read `m[k]` of a string-keyed plain object (T-P2-158) is a property name: a string. A key of
 * another type (`m[0]`, which JavaScript converts with ToPropertyKey) is refused, located at the key. */
function refusePlainObjectKey(ctx: LowerContext, obj: TsirExpr, keyNode: Node, key: TsirExpr): Diagnostic | undefined {
  if (!plainObjectReceiver(ctx, obj) || "code" in key.type) return undefined
  const decls = declarations(ctx.types)
  const resolved = unaliased(key.type, decls)
  if (resolved.k === "str" || (resolved.k === "lit" && typeof resolved.value === "string")) return undefined
  return refuseExpr(ctx, "TSL-E214", keyNode, "an element read of a string-keyed plain object (`Record<string, V>`) at a key that is not a string: JavaScript converts the key to a property name (ToPropertyKey), which the model does not")
}

/** Is `obj` a value whose members its own type declares, and are not those of a type of the library: a record, a union of records, a
 * plain object, or an `unknown` value (whose keys are read as properties, T-P0-45)? */
function hasOwnKeys(ctx: LowerContext, obj: TsirExpr): boolean {
  if (isTypeDiagnostic(obj.type)) return true
  const holder = declaredHolder(ctx, presentType(ctx, obj.type))
  return (holder !== undefined && holder.k !== "enum" && holder.k !== "typeofUnion") || plainObjectReceiver(ctx, obj) || isUnknownType(presentType(ctx, obj.type))
}

/** Can a value of `type` be a string: a key of that type names a property. */
function holdsText(ctx: LowerContext, type: TsirType): boolean {
  if (isTypeDiagnostic(type)) return false
  const members = typeofUnionDeclOf(ctx, type)?.members ?? [unaliased(type, declarations(ctx.types))]
  return members.some((member) => typeofTagOfMember(member, (id) => declarations(ctx.types).get(id)?.k === "enum") === "string")
}

/** An element read of a number, a bigint or a boolean, refused, located: only an index signature that the program or a package adds to
 * `Number`, `BigInt` or `Boolean` types one, and the value has no elements (T-P6-561). */
function refusePrimitiveElement(ctx: LowerContext, node: Node, obj: TsirExpr): Diagnostic | undefined {
  if (isTypeDiagnostic(obj.type) || !["num", "bigint", "bool"].includes(baseTypeOf(presentType(ctx, obj.type), declarations(ctx.types)).k)) return undefined
  return refuseExpr(ctx, "TSL-E214", node, "an element read of a number, a bigint or a boolean: only a declaration from outside the library types it, and the value has no elements")
}

/** The index of an element read of a value of the library: the number a string `key` is the text of, else the lowered key, which is
 * refused where it may be a string. */
function lowerLibraryIndex(ctx: LowerContext, keyNode: Node, key: string | number | NotConstant): Lowered {
  const position = typeof key === "string" ? numberOfKey(key) : undefined
  if (position !== undefined) return { k: "lit", value: position, type: { k: "lit", value: position }, span: ctxSpan(ctx, keyNode) }
  const index = lowerExpr(ctx, keyNode)
  if (isDiagnostic(index) || typeof key !== "object" || !holdsText(ctx, index.type)) return index
  return refuseExpr(ctx, "TSL-E214", keyNode, `${LIBRARY_KEY} that may be a string the program's constants do not fix: ${key.why} — a string names a member, and which one is not known`)
}

/** `x[e]`. Where the program fixes `e` as a string, a value of the library has one rule for both spellings (T-P6-235): the text of a
 * number reads the element at that number ({@link lowerLibraryIndex}), and any other text names the member that the same read with a
 * dot names ({@link lowerKeyedMember}). A string the program does not fix may name any member, and is refused at the key, as on a record. */
export function lowerElementAccess(ctx: LowerContext, node: Node): Lowered {
  const view = node as unknown as { expression: Node; argumentExpression: Node; questionDotToken?: unknown }
  const key = constantKeyValue(ctx, view.argumentExpression, 0)
  if (typeof key === "string") {
    const constant = libConstByKey(ctx, node, view.expression, key, view.argumentExpression)
    if (constant !== undefined) return constant
  }
  const arr = lowerExpr(ctx, view.expression)
  if (isDiagnostic(arr)) return arr
  const absent = refuseAbsentRead(ctx, node, arr, "an element")
  if (absent !== undefined) return absent
  // An opaque value is refused whatever the key, before any query of its type.
  const errorRead = refuseErrorValueRead(ctx, node, arr, typeof key === "string" ? key : undefined)
  if (errorRead !== undefined) return errorRead
  const isLibraryValue = !hasOwnKeys(ctx, arr)
  if (isLibraryValue && typeof key === "string") {
    const name = literalKeyOf(ctx, view.argumentExpression, LIBRARY_KEY)
    if (typeof name !== "string") return name
    if (numberOfKey(name) === undefined) return lowerKeyedMember(ctx, node, arr, name)
  }
  const addedElement = isLibraryValue ? refuseAddedElementAt(ctx, node, view.expression, view.argumentExpression) : undefined
  if (addedElement !== undefined) return addedElement
  const signature = refusePrimitiveElement(ctx, node, arr)
  if (signature !== undefined) return signature
  const functionProperty = refuseFunctionProperty(ctx, node, arr, undefined)
  if (functionProperty !== undefined) return functionProperty
  const plainRead = refusePlainObjectRead(ctx, node, arr, undefined, view.questionDotToken !== undefined)
  if (plainRead !== undefined) return plainRead
  // An element read of a union of a string and an array of strings (T-P6-22): a code unit or an element, per member.
  if (optionalTypeofUnion(ctx, arr.type)) return refuseExpr(ctx, "TSL-E214", node, "`?.[…]` read on an optional union of primitive members: test it against `undefined` first, then read the element")
  const union = typeofUnionDeclOf(ctx, arr.type)
  if (union !== undefined) {
    const index = lowerLibraryIndex(ctx, view.argumentExpression, key)
    return isDiagnostic(index) ? index : lowerSharedElementRead(ctx, node, arr, union, index)
  }
  const keyed = literalUnionKeyedRead(ctx, node, arr, view.expression, view.argumentExpression, view.questionDotToken !== undefined)
  if (keyed !== undefined) return keyed
  const name = recordElementKey(ctx, node, arr, view.argumentExpression, READ_KEY_ALSO)
  if (name !== undefined) {
    if (typeof name !== "string") return name
    return lowerFieldRead(ctx, node, view.expression, arr, name, view.questionDotToken !== undefined)
  }
  const index = isLibraryValue ? lowerLibraryIndex(ctx, view.argumentExpression, key) : lowerExpr(ctx, view.argumentExpression)
  if (isDiagnostic(index)) return index
  const plainKey = refusePlainObjectKey(ctx, arr, view.argumentExpression, index)
  if (plainKey !== undefined) return plainKey
  const checked = elementReadType(ctx, node, arr, index, view.questionDotToken !== undefined)
  if (checked.refused !== undefined) return checked.refused
  const read: TsirExpr = { k: "index", arr, index, type: checked.type, span: ctxSpan(ctx, node) }
  if (flagEvidence(ctx).indexReads) return read
  const type = uncheckedIndexReadType(ctx, node, arr, checked.type, () => useTakesAbsent(ctx, node))
  return type !== checked.type && "code" in type ? type : { ...read, type }
}

/** The type of the read `arr[index]` at `node` (an element access, or a name of an array pattern). A place that holds an
 * `unknown` value by the type of the receiver ({@link readsUnknownPlace}: an element of the list that `Array.isArray` leaves of
 * one included, T-P6-215) is read like a local declared `unknown`: at the kind the checker narrowed it to, else as the carrier.
 * What the checker types such a read is its image of the narrowing (`any`, `any[]`, `{}`), no type of the model. `refused`: the
 * read is refused, and recorded. Any other read has the checker's type of it, or the type the place is declared at ({@link placeReadType}). */
function elementReadType(ctx: LowerContext, node: Node, arr: TsirExpr, index: TsirExpr, optionalChain: boolean): { readonly type: TsirType; readonly refused?: undefined } | { readonly refused: Diagnostic } {
  const typed = typeAt(ctx, node)
  if (!readsUnknownPlace(ctx, arr, index)) return { type: placeReadType(ctx, node, typed, declaredElementType(ctx, arr, index, optionalChain)) }
  const read = unknownReadType(ctx, node, typed)
  return "code" in read ? { refused: read } : { type: read }
}

/** `x[i]` on a union of a string and an array of strings (T-P6-22): the key is lowered once, then the read is the
 * member's own read ({@link lowerSharedMemberRead}): a string's UTF-16 code unit (ADR-EL-009), an array's element. The
 * read's type is decided as for any index read (with `noUncheckedIndexedAccess` off, the option where the use takes
 * `undefined`, refused `TSL-E246` where it needs the element: an out-of-range read is `undefined` for both members, so
 * each member's existing rule is the union's, and no third is made). `x?.[i]` on the union itself (never absent) is
 * `x[i]`. */
function lowerSharedElementRead(ctx: LowerContext, node: Node, arr: TsirExpr, union: TypeofUnionDecl, index: TsirExpr): Lowered {
  const checked = deferredType(typeAt(ctx, node))
  const type = flagEvidence(ctx).indexReads ? checked : uncheckedIndexReadType(ctx, node, arr, checked, () => useTakesAbsent(ctx, node))
  if (type !== checked && "code" in type) return type
  return lowerSharedMemberRead(ctx, node, arr, union, type, (receiver, t) => ({ k: "index", arr: receiver, index, type: t, span: ctxSpan(ctx, node) }))
}

/** What a binding pattern of a local declaration destructures, by the TSIR type of the value (through aliases): an
 * array or a tuple for an array pattern, a record or a union for an object pattern; `undefined` for anything else (a
 * string, a map, a set, an option, a library or opaque value, a function), which the caller refuses. A string is not
 * read by index: its iterator yields code points where `s[i]` reads code units (ADR-EL-009); a map, a set or any
 * other iterable runs the iterator protocol, which the model does not have. */
export function patternReceiver(ctx: LowerContext, type: TsirType): "array" | "tuple" | "record" | undefined {
  const resolved = unaliased(type, declarations(ctx.types))
  if (resolved.k === "array" || resolved.k === "tuple") return resolved.k
  const holder = declaredHolder(ctx, resolved)
  return holder !== undefined && holder.k !== "enum" ? "record" : undefined
}

/** The read of the element at `index` of an array binding pattern, located at the element's name `at`: exactly the
 * read `arr[index]` a hand-written `const name = arr[index]` lowers to (T-P6-19). Its type is the checker's at the
 * name; with `noUncheckedIndexedAccess` off, an ARRAY element read whose type does not admit `undefined` is refused
 * `TSL-E246` under a nested pattern, and read as `T | undefined` under a name, whose uses are then judged one by one
 * (T-P6-90, `patterns.ts` `bindName`) as those of the hand-written declaration; a tuple member is read as it is. */
export function lowerPatternElementRead(ctx: LowerContext, at: Node, arr: TsirExpr, index: number): Lowered {
  const span = ctxSpan(ctx, at)
  const key: TsirExpr = { k: "lit", value: index, type: { k: "lit", value: index }, span }
  const checked = elementReadType(ctx, at, arr, key, false)
  if (checked.refused !== undefined) return checked.refused
  const type = flagEvidence(ctx).indexReads ? checked.type : uncheckedIndexReadType(ctx, at, arr, checked.type, () => at.kind === SyntaxKind.Identifier)
  if (type !== checked.type && "code" in type) return type
  return { k: "index", arr, index: key, type, span }
}

/** An element access `o[e]` on a record (or a tagged union) reads the field
 * whose KEY `e` denotes, never a position: `o["q"]`, `o[k]` with `const k =
 * "q"` is the field `q` (T-P2-50; the array/string reads would not elaborate
 * on a record). The field name, a located refusal (a key its type does not
 * fix, a key the record does not declare, an enum value), or `undefined` when
 * `obj` is not a record, union or enum value. Shared by reads and by
 * assignment targets (`o["q"] = v`, `stmt.ts`). */
export function recordElementKey(ctx: LowerContext, node: Node, obj: TsirExpr, keyNode: Node, alsoAdmitted = ""): string | Diagnostic | undefined {
  const holder = declaredHolder(ctx, obj.type.k === "option" ? obj.type.some : obj.type)
  if (holder === undefined) return undefined
  if (holder.k === "enum") return refuseExpr(ctx, "TSL-E214", node, "element access on a string-enum value")
  const name = literalKeyOf(ctx, keyNode, "element access key on a record", alsoAdmitted)
  if (typeof name !== "string") return name
  if (holder.k === "record" && !allFields(holder).some((field) => field.name === name)) {
    return refuseExpr(ctx, "TSL-E214", keyNode, `element access reads the key ${JSON.stringify(name)}, which the record ${holder.name} does not declare`)
  }
  return refuseDataClassMember(ctx, node, obj, name) ?? name
}

/** What a READ admits beyond a constant key (T-P6-23), named in its `TSL-E214` detail; a write admits only a constant. */
const READ_KEY_ALSO = "; a read of a `const` binding whose initializer is an object literal also admits a key whose type is a union of the literal's own keys"

/** Does `arr[index]` read an element of a list, a member of a tuple or a property that is `unknown` by the type of the
 * receiver, whatever the checker types the read? */
function readsUnknownPlace(ctx: LowerContext, arr: TsirExpr, index: TsirExpr): boolean {
  if (isTypeDiagnostic(arr.type)) return false
  const receiver = presentType(ctx, arr.type)
  if (receiver.k !== "tuple") return isUnknownType(receiver) || (receiver.k === "array" && isUnknownType(receiver.elem))
  const member = index.k === "lit" && typeof index.value === "number" ? receiver.elems[index.value] : undefined
  return member !== undefined && isUnknownType(member)
}
