import { fieldValueType, recordsOf, type Diagnostic, type TsirExpr, type TsirType, type TsirTypeDecl } from "@ts-lean/tsir"
import { certain, type Node } from "../tsapi.ts"
import { declarations, withDetachedMapper, type CheckerType, type DetachedMapper } from "../types.ts"
import { describeType, nonRecordFlow } from "../ownership/exact.ts"
import { spanOf } from "../span.ts"
import { refuseExpr, type LowerContext } from "./context.ts"
import type { Lowered } from "./expr.ts"

/** Non-record values passed to a library or external call (T-P3-15, spec 007
 * §6 *Non-record values*).
 *
 * A library or external callee is not in the program, so R-Exact's structural
 * flows (`exact.ts#structuralFlows`) cannot see what its parameters are: TSIR
 * keeps the call's arguments and result, not the callee's instantiated
 * signature. Yet the translation builds an external's Lean signature FROM THE
 * CALL SITE (its type variables unify with whatever the arguments are), so a
 * non-record value handed to a record-typed parameter type-checks:
 * `Array.from(xss, (l: Len) => ({ ...l }))` with `xss: number[][]` hands each
 * array to a callback that spreads it as a `Len` (Node: `length` is lost), and
 * `Array.of<Len>(xs)`, `[{ length: 1 }].fill(xs)`,
 * `new Map<string, Len>().set("a", xs)` put an array where the result's type
 * says a `Len` (review of T-P3-15).
 *
 * So at the call itself, each argument's type is related to the parameter type
 * of the checker's RESOLVED signature (type arguments inferred or given
 * explicitly; a rest parameter's element), with `nonRecordFlow` (records
 * field-wise, elements, options, function types with their parameters
 * contravariantly). A parameter type the mapper cannot represent is taken
 * apart: a union by the constituents the argument is assignable to (a flow
 * only when every one of them is), an iterable-like library type
 * (`ArrayLike<T>`, `Iterable<T>`, …) by its element against the elements the
 * argument supplies (a string's characters, a Map's entries, an array-like
 * record's index fields included), a function type by its call signature, an
 * index-signature type by its value type (second review). A finding refuses
 * the call with a located `TSL-E305` at the argument. */

/** Library types whose single type argument is the element a collection
 * argument supplies. */
const ELEMENT_CONTAINERS: ReadonlySet<string> = new Set(["ArrayLike", "Iterable", "IterableIterator", "Iterator", "ArrayIterator", "SetIterator", "ConcatArray", "ReadonlyArray", "Array", "AsyncIterable"])

/** The non-record flow of an argument of checker type `arg` (mapped:
 * `argMapped`) into a parameter of checker type `param`, if any. */
function flowInto(ctx: LowerContext, scratch: DetachedMapper, arg: CheckerType, argMapped: TsirType, param: CheckerType, at: Node, depth = 0): { readonly to: TsirType; readonly path: string; readonly kind: string } | undefined {
  if (depth > 8) return undefined
  const mapped = scratch.map(param, at)
  if (mapped !== undefined) {
    const found = nonRecordFlow(argMapped, mapped, declarations(ctx.types))
    // An index signature the mapper takes as a `Map` (`{ [s: string]: T }`)
    // receives a record argument's fields, which a Map-to-Map relation skips.
    return found === undefined ? indexFlow(ctx, scratch, argMapped, param, at) : { to: mapped, ...found }
  }
  if (ctx.adapter.typeFacts(param).has("union")) {
    const parts = certain(() => ctx.adapter.unionParts(param))
    // A panic is loud: a candidate wrongly kept would lose the refusal (any candidate without a flow ends the walk).
    const candidates = parts.filter((part) => certain(() => ctx.adapter.isAssignable(arg, part)) !== false)
    let first: { readonly to: TsirType; readonly path: string; readonly kind: string } | undefined
    for (const part of candidates.length > 0 ? candidates : parts) {
      const found = flowInto(ctx, scratch, arg, argMapped, part, at, depth + 1)
      if (found === undefined) return undefined
      first ??= found
    }
    return first
  }
  const name = certain(() => ctx.adapter.referenceName(param))
  if (name !== undefined && ELEMENT_CONTAINERS.has(name)) {
    const element = certain(() => ctx.adapter.typeArguments(param))?.[0]
    const elements = suppliedElements(argMapped, declarations(ctx.types))
    if (element === undefined || elements === undefined) return undefined
    for (const e of elements) {
      const found = elementFlow(ctx, scratch, e, element, at)
      if (found !== undefined) return { ...found, path: found.path === "" ? "[]" : `[].${found.path}` }
    }
    return undefined
  }
  return signatureFlow(ctx, scratch, argMapped, param, at) ?? indexFlow(ctx, scratch, argMapped, param, at)
}

/** A function type the mapper does not take as a whole (`String#replace`'s
 * `(substring: string, ...args: any[]) => string`): its call signature, each
 * parameter the callee passes related to the function argument's own
 * parameter (contravariantly), and the argument's result to the signature's
 * result. A part the mapper does not take is skipped. */
function signatureFlow(ctx: LowerContext, scratch: DetachedMapper, argMapped: TsirType, param: CheckerType, at: Node): { readonly to: TsirType; readonly path: string; readonly kind: string } | undefined {
  if (argMapped.k !== "fn") return undefined
  for (const signature of certain(() => ctx.adapter.callSignatures(param))) {
    for (let i = 0; i < argMapped.params.length; i++) {
      const passed = certain(() => ctx.adapter.parameterType(signature, i))
      const from = passed === undefined ? undefined : scratch.map(passed, at)
      if (from === undefined) continue
      const found = nonRecordFlow(from, argMapped.params[i] as TsirType, declarations(ctx.types))
      if (found !== undefined) return { to: argMapped.params[i] as TsirType, path: found.path === "" ? `(param ${i + 1})` : `(param ${i + 1}).${found.path}`, kind: found.kind }
    }
    const returned = certain(() => ctx.adapter.signatureShape(signature).returnType)
    const into = returned === undefined ? undefined : scratch.map(returned, at)
    const found = into === undefined ? undefined : nonRecordFlow(argMapped.result, into, declarations(ctx.types))
    if (found !== undefined && into !== undefined) return { to: into, path: found.path === "" ? "(result)" : `(result).${found.path}`, kind: found.kind }
  }
  return undefined
}

/** An index-signature object type (`Object.values<T>`'s `{ [s: string]: T }`):
 * the argument's property values against the index's value type. */
function indexFlow(ctx: LowerContext, scratch: DetachedMapper, argMapped: TsirType, param: CheckerType, at: Node): { readonly to: TsirType; readonly path: string; readonly kind: string } | undefined {
  for (const info of indexInfos(ctx, param)) {
    const values = indexedValues(argMapped, declarations(ctx.types), info.isString)
    if (values.length === 0) continue
    const into = scratch.map(info.value, at)
    if (into === undefined) continue
    for (const [label, value] of values) {
      const found = nonRecordFlow(value, into, declarations(ctx.types))
      if (found !== undefined) return { to: into, path: found.path === "" ? label : `${label}.${found.path}`, kind: found.kind }
    }
  }
  return undefined
}

/** A supplied element (TSIR) against an element type of the callee: mapped
 * and related, or, for a tuple type the mapper does not take (the `Map`
 * constructor's `Iterable<readonly [K, V]>`), element by element. */
function elementFlow(ctx: LowerContext, scratch: DetachedMapper, supplied: TsirType, element: CheckerType, at: Node, depth = 0): { readonly to: TsirType; readonly path: string; readonly kind: string } | undefined {
  if (depth > 8) return undefined
  const into = scratch.map(element, at)
  if (into !== undefined) {
    const found = nonRecordFlow(supplied, into, declarations(ctx.types))
    return found === undefined ? undefined : { to: into, ...found }
  }
  const parts = certain(() => ctx.adapter.typeFacts(element).has("tuple")) ? certain(() => ctx.adapter.typeArguments(element)) : undefined
  const items = supplied.k === "tuple" ? supplied.elems : supplied.k === "array" && parts !== undefined ? parts.map(() => supplied.elem) : undefined
  if (parts === undefined || items === undefined) return undefined
  for (let i = 0; i < Math.min(parts.length, items.length); i++) {
    const found = elementFlow(ctx, scratch, items[i] as TsirType, parts[i] as CheckerType, at, depth + 1)
    if (found !== undefined) return { ...found, path: found.path === "" ? "[]" : `[].${found.path}` }
  }
  return undefined
}

/** A canonical array index (`"0"`, `"12"`): the keys `ArrayLike`'s and a
 * numeric index signature's values are read from. */
const isIndexKey = (name: string): boolean => /^(0|[1-9][0-9]*)$/.test(name)

/** The elements an argument supplies to an iterable-like or array-like
 * parameter: an array's, a Set's or a tuple's elements, a string's characters
 * (strings), a Map's `[key, value]` entries (arrays), an array-like record's
 * index fields; undefined when its elements are unknown. */
function suppliedElements(arg: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>): readonly TsirType[] | undefined {
  switch (arg.k) {
    case "array":
    case "set":
      return [arg.elem]
    case "tuple":
      return arg.elems
    case "str":
      return [{ k: "str" }]
    case "lit":
      return typeof arg.value === "string" ? [{ k: "str" }] : undefined
    case "map":
      return [{ k: "tuple", elems: [arg.key, arg.value], readonly: false }]
    case "ref": {
      const records = recordsOf(arg, decls)
      return records.length === 0 ? undefined : records.flatMap((r) => r.fields.filter((f) => isIndexKey(f.name)).map(fieldValueType))
    }
    default:
      return undefined
  }
}

/** The values an argument holds under an index signature's keys: a record's
 * fields (a numeric index: its index fields only), an array's or a tuple's
 * elements. */
function indexedValues(arg: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>, isString: boolean): readonly (readonly [string, TsirType])[] {
  if (arg.k === "array") return [["[]", arg.elem]]
  if (arg.k === "tuple") return arg.elems.map((e) => ["[]", e] as const)
  return recordsOf(arg, decls).flatMap((r) => r.fields.filter((f) => isString || isIndexKey(f.name)).map((f) => [f.name, fieldValueType(f)] as const))
}

/** The index signatures of a checker type (`{ [s: string]: T }`). */
function indexInfos(ctx: LowerContext, type: CheckerType): readonly { readonly isString: boolean; readonly value: CheckerType }[] {
  return certain(() => ctx.adapter.indexInfos(type)).map((info) => ({ isString: info.key === "string", value: info.value }))
}

/** A located `TSL-E305` when a library, external or adapter call (or a `new`
 * on a library constructor) hands a non-record value to a parameter whose
 * resolved type is a declared record (at any depth), or undefined. */
function libraryCallFlowRefusal(ctx: LowerContext, node: Node, callee: string): Diagnostic | undefined {
  const args = (node as unknown as { readonly arguments?: readonly Node[] }).arguments ?? []
  if (args.length === 0) return undefined
  const signature = certain(() => ctx.adapter.resolvedSignature(node))
  const finding = withDetachedMapper(ctx.types, (scratch) => {
    for (let i = 0; i < args.length; i++) {
      const at = args[i] as Node
      const argType = certain(() => ctx.adapter.typeAt(at))
      const paramType = certain(() => (signature === undefined ? ctx.adapter.contextualType(at) : ctx.adapter.parameterType(signature, i)))
      if (argType === undefined || paramType === undefined) continue
      const argMapped = scratch.map(argType, at)
      if (argMapped === undefined) continue
      const found = flowInto(ctx, scratch, argType, argMapped, paramType, at)
      if (found !== undefined) {
        const where = found.path === "" ? "" : ` at \`${found.path}\``
        return { at, message: `structural flow of argument ${i + 1} of ${callee} (${describeType(argMapped, declarations(ctx.types))}) into its parameter type ${describeType(found.to, declarations(ctx.types))}${where}: the value there is ${found.kind}, not an object record, so the record's declared fields are not its own enumerable data properties (a spread copies none of them) (spec 007 R-Exact, T-P3-15)` }
      }
    }
    return undefined
  })
  return finding === undefined ? undefined : refuseExpr(ctx, "TSL-E305", finding.at, finding.message)
}

/** Where an opaque call comes from: a source call (or `new`, or adapter call)
 * node whose arguments are related to the resolved signature, or a node the
 * lowering synthesizes with no source arguments (`yield* Tag`), whose relation
 * is vacuous and whose reason is recorded here. */
export type OpaqueCallSite =
  | { readonly call: Node }
  | { readonly synthesized: string }

/** The fields of a `libCall` or an `extCall`, without its tag and span (the
 * constructor adds both: no other file writes the node literal). */
export type OpaqueCallNode =
  | { readonly libCall: Omit<Extract<TsirExpr, { k: "libCall" }>, "k" | "span"> }
  | { readonly extCall: Omit<Extract<TsirExpr, { k: "extCall" }>, "k" | "span"> }

/** The only constructor of `libCall` / `extCall` nodes (T-FLOW-08, D-02
 * Decision 7). It always runs the non-record relation between every source
 * argument and the checker-resolved parameter type before it returns the node,
 * so a new lowering path cannot skip it. A located `TSL-E305` is returned (never
 * thrown) when the relation finds a flow; the node otherwise, with the span of
 * `at`. `describe` names the callee in the refusal message. */
export function lowerOpaqueCall(ctx: LowerContext, site: OpaqueCallSite, node: OpaqueCallNode, at: Node, describe: string): Lowered {
  if ("call" in site) {
    const refused = libraryCallFlowRefusal(ctx, site.call, describe)
    if (refused !== undefined) return refused
  }
  const span = spanOf(at, ctx.sf, ctx.repoRoot)
  return "libCall" in node ? { k: "libCall", ...node.libCall, span } : { k: "extCall", ...node.extCall, span }
}
