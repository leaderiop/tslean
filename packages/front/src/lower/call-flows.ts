import type { Diagnostic, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { TypeFlags, type Node } from "../tsapi.ts"
import { mapType, type CheckerType, type TypeMapContext } from "../types.ts"
import { describeType, nonRecordFlow } from "../ownership/exact.ts"
import { findEmbeddedDiagnostic, refuseExpr, type LowerContext } from "./context.ts"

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

interface TypeView {
  isUnionType(): boolean
  getTypes(): readonly CheckerType[]
  getSymbol?: () => { readonly name: string } | undefined
  getTarget?: () => CheckerType | undefined
}
const view = (type: CheckerType): TypeView => type as unknown as TypeView

/** Map a checker type without leaving anything behind in the shared mapper
 * caches: a parameter type of a library signature may be an inline object
 * type the program never mentions, and its synthesized record must not reach
 * the module's declarations. */
function scratchMap(types: TypeMapContext, type: CheckerType, at: Node): TsirType | undefined {
  const mapped = mapType(types, type, at, 0)
  if ("code" in mapped) return undefined
  return findEmbeddedDiagnostic(mapped) === undefined ? mapped : undefined
}

function withScratch<A>(types: TypeMapContext, use: () => A): A {
  const decls = new Set(types.decls.keys())
  const ids = new Set(types.ids.keys())
  const aliases = new Set(types.aliases.keys())
  const named = types.namedAliases === undefined ? undefined : new Set(types.namedAliases)
  const diagnostics = types.diagnostics.length
  try {
    return use()
  } finally {
    for (const key of [...types.decls.keys()]) if (!decls.has(key)) types.decls.delete(key)
    for (const key of [...types.ids.keys()]) if (!ids.has(key)) types.ids.delete(key)
    for (const key of [...types.aliases.keys()]) if (!aliases.has(key)) types.aliases.delete(key)
    if (named !== undefined && types.namedAliases !== undefined) for (const key of [...types.namedAliases]) if (!named.has(key)) types.namedAliases.delete(key)
    types.diagnostics.length = diagnostics
  }
}

/** The non-record flow of an argument of checker type `arg` (mapped:
 * `argMapped`) into a parameter of checker type `param`, if any. */
function flowInto(ctx: LowerContext, arg: CheckerType, argMapped: TsirType, param: CheckerType, at: Node, depth = 0): { readonly to: TsirType; readonly path: string; readonly kind: string } | undefined {
  if (depth > 8) return undefined
  const mapped = scratchMap(ctx.types, param, at)
  if (mapped !== undefined) {
    const found = nonRecordFlow(argMapped, mapped, ctx.types.decls)
    // An index signature the mapper takes as a `Map` (`{ [s: string]: T }`)
    // receives a record argument's fields, which a Map-to-Map relation skips.
    return found === undefined ? indexFlow(ctx, argMapped, param, at) : { to: mapped, ...found }
  }
  const p = view(param)
  if (p.isUnionType()) {
    const parts = p.getTypes()
    const candidates = parts.filter((part) => {
      try {
        return ctx.checker.isTypeAssignableTo(arg, part)
      } catch {
        return true
      }
    })
    let first: { readonly to: TsirType; readonly path: string; readonly kind: string } | undefined
    for (const part of candidates.length > 0 ? candidates : parts) {
      const found = flowInto(ctx, arg, argMapped, part, at, depth + 1)
      if (found === undefined) return undefined
      first ??= found
    }
    return first
  }
  const target = p.getTarget?.()
  const name = (target === undefined ? p : view(target)).getSymbol?.()?.name
  if (name !== undefined && ELEMENT_CONTAINERS.has(name)) {
    let element: CheckerType | undefined
    try {
      element = ctx.checker.getTypeArguments(param as never)[0]
    } catch {
      element = undefined
    }
    const elements = suppliedElements(argMapped, ctx.types.decls)
    if (element === undefined || elements === undefined) return undefined
    for (const e of elements) {
      const found = elementFlow(ctx, e, element, at)
      if (found !== undefined) return { ...found, path: found.path === "" ? "[]" : `[].${found.path}` }
    }
    return undefined
  }
  return signatureFlow(ctx, argMapped, param, at) ?? indexFlow(ctx, argMapped, param, at)
}

/** A function type the mapper does not take as a whole (`String#replace`'s
 * `(substring: string, ...args: any[]) => string`): its call signature, each
 * parameter the callee passes related to the function argument's own
 * parameter (contravariantly), and the argument's result to the signature's
 * result. A part the mapper does not take is skipped. */
function signatureFlow(ctx: LowerContext, argMapped: TsirType, param: CheckerType, at: Node): { readonly to: TsirType; readonly path: string; readonly kind: string } | undefined {
  if (argMapped.k !== "fn") return undefined
  const checker = ctx.checker as unknown as { readonly getSignaturesOfType?: (t: CheckerType, kind: number) => readonly unknown[] }
  let signatures: readonly unknown[]
  try {
    signatures = checker.getSignaturesOfType?.(param, 0) ?? []
  } catch {
    return undefined
  }
  for (const signature of signatures) {
    for (let i = 0; i < argMapped.params.length; i++) {
      let passed: CheckerType | undefined
      try {
        passed = ctx.checker.getParameterType(signature as never, i)
      } catch {
        passed = undefined
      }
      const from = passed === undefined ? undefined : scratchMap(ctx.types, passed, at)
      if (from === undefined) continue
      const found = nonRecordFlow(from, argMapped.params[i] as TsirType, ctx.types.decls)
      if (found !== undefined) return { to: argMapped.params[i] as TsirType, path: found.path === "" ? `(param ${i + 1})` : `(param ${i + 1}).${found.path}`, kind: found.kind }
    }
    let returned: CheckerType | undefined
    try {
      returned = ctx.checker.getReturnTypeOfSignature(signature as never)
    } catch {
      returned = undefined
    }
    const into = returned === undefined ? undefined : scratchMap(ctx.types, returned, at)
    const found = into === undefined ? undefined : nonRecordFlow(argMapped.result, into, ctx.types.decls)
    if (found !== undefined && into !== undefined) return { to: into, path: found.path === "" ? "(result)" : `(result).${found.path}`, kind: found.kind }
  }
  return undefined
}

/** An index-signature object type (`Object.values<T>`'s `{ [s: string]: T }`):
 * the argument's property values against the index's value type. */
function indexFlow(ctx: LowerContext, argMapped: TsirType, param: CheckerType, at: Node): { readonly to: TsirType; readonly path: string; readonly kind: string } | undefined {
  for (const info of indexInfos(ctx, param)) {
    const values = indexedValues(argMapped, ctx.types.decls, info.isString)
    if (values.length === 0) continue
    const into = scratchMap(ctx.types, info.value, at)
    if (into === undefined) continue
    for (const [label, value] of values) {
      const found = nonRecordFlow(value, into, ctx.types.decls)
      if (found !== undefined) return { to: into, path: found.path === "" ? label : `${label}.${found.path}`, kind: found.kind }
    }
  }
  return undefined
}

/** A supplied element (TSIR) against an element type of the callee: mapped
 * and related, or, for a tuple type the mapper does not take (the `Map`
 * constructor's `Iterable<readonly [K, V]>`), element by element. */
function elementFlow(ctx: LowerContext, supplied: TsirType, element: CheckerType, at: Node, depth = 0): { readonly to: TsirType; readonly path: string; readonly kind: string } | undefined {
  if (depth > 8) return undefined
  const into = scratchMap(ctx.types, element, at)
  if (into !== undefined) {
    const found = nonRecordFlow(supplied, into, ctx.types.decls)
    return found === undefined ? undefined : { to: into, ...found }
  }
  let parts: readonly CheckerType[] | undefined
  try {
    parts = ctx.checker.isTupleType(element) ? ctx.checker.getTypeArguments(element as never) : undefined
  } catch {
    parts = undefined
  }
  const items = supplied.k === "tuple" ? supplied.elems : supplied.k === "array" && parts !== undefined ? parts.map(() => supplied.elem) : undefined
  if (parts === undefined || items === undefined) return undefined
  for (let i = 0; i < Math.min(parts.length, items.length); i++) {
    const found = elementFlow(ctx, items[i] as TsirType, parts[i] as CheckerType, at, depth + 1)
    if (found !== undefined) return { ...found, path: found.path === "" ? "[]" : `[].${found.path}` }
  }
  return undefined
}

const resolveDecl = (type: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>, depth = 0): TsirTypeDecl | undefined => {
  if (type.k !== "ref" || depth > 16) return undefined
  const decl = decls.get(type.decl)
  return decl?.k === "alias" ? resolveDecl(decl.target, decls, depth + 1) : decl
}

/** A record field as the value it holds: an optional field is an option. */
const fieldValue = (f: { readonly type: TsirType; readonly optional: boolean }): TsirType =>
  f.optional && f.type.k !== "option" ? { k: "option", some: f.type, none: "undef" } : f.type

/** A canonical array index (`"0"`, `"12"`): the keys `ArrayLike`'s and a
 * numeric index signature's values are read from. */
const isIndexKey = (name: string): boolean => /^(0|[1-9][0-9]*)$/.test(name)

/** The records a record type or a union of records stands for. */
function recordsOf(type: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>): readonly Extract<TsirTypeDecl, { readonly k: "record" }>[] {
  const decl = resolveDecl(type, decls)
  if (decl?.k === "record") return [decl]
  if (decl?.k === "union") return decl.variants.flatMap((v) => recordsOf({ k: "ref", decl: v.record } as TsirType, decls))
  return []
}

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
      return records.length === 0 ? undefined : records.flatMap((r) => r.fields.filter((f) => isIndexKey(f.name)).map(fieldValue))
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
  return recordsOf(arg, decls).flatMap((r) => r.fields.filter((f) => isString || isIndexKey(f.name)).map((f) => [f.name, fieldValue(f)] as const))
}

/** The index signatures of a checker type (`{ [s: string]: T }`). */
function indexInfos(ctx: LowerContext, type: CheckerType): readonly { readonly isString: boolean; readonly value: CheckerType }[] {
  const checker = ctx.checker as unknown as {
    readonly getIndexInfosOfType?: (t: CheckerType) => readonly { readonly keyType: CheckerType; readonly valueType: CheckerType }[]
  }
  let infos: readonly { readonly keyType: CheckerType; readonly valueType: CheckerType }[]
  try {
    infos = checker.getIndexInfosOfType?.(type) ?? []
  } catch {
    return []
  }
  return infos.map((info) => ({ isString: (info.keyType.flags & TypeFlags.Number) === 0, value: info.valueType }))
}

/** A located `TSL-E305` when a library, external or adapter call (or a `new`
 * on a library constructor) hands a non-record value to a parameter whose
 * resolved type is a declared record (at any depth), or undefined. */
export function libraryCallFlowRefusal(ctx: LowerContext, node: Node, callee: string): Diagnostic | undefined {
  const args = (node as unknown as { readonly arguments?: readonly Node[] }).arguments ?? []
  if (args.length === 0) return undefined
  let signature: ReturnType<LowerContext["checker"]["getResolvedSignature"]>
  try {
    signature = ctx.checker.getResolvedSignature(node)
  } catch {
    signature = undefined
  }
  const finding = withScratch(ctx.types, () => {
    for (let i = 0; i < args.length; i++) {
      const at = args[i] as Node
      let argType: CheckerType | undefined
      let paramType: CheckerType | undefined
      try {
        argType = ctx.checker.getTypeAtLocation([at])[0]
        paramType = signature === undefined ? ctx.checker.getContextualType(at as never) : ctx.checker.getParameterType(signature, i)
      } catch {
        continue
      }
      if (argType === undefined || paramType === undefined) continue
      const argMapped = scratchMap(ctx.types, argType, at)
      if (argMapped === undefined) continue
      const found = flowInto(ctx, argType, argMapped, paramType, at)
      if (found !== undefined) {
        const where = found.path === "" ? "" : ` at \`${found.path}\``
        return { at, message: `structural flow of argument ${i + 1} of ${callee} (${describeType(argMapped, ctx.types.decls)}) into its parameter type ${describeType(found.to, ctx.types.decls)}${where}: the value there is ${found.kind}, not an object record, so the record's declared fields are not its own enumerable data properties (a spread copies none of them) (spec 007 R-Exact, T-P3-15)` }
      }
    }
    return undefined
  })
  return finding === undefined ? undefined : refuseExpr(ctx, "TSL-E305", finding.at, finding.message)
}
