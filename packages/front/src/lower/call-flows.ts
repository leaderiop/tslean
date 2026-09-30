import type { Diagnostic, TsirType } from "@ts-lean/tsir"
import type { Node } from "../tsapi.ts"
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
 * (`ArrayLike<T>`, `Iterable<T>`, …) by its element. A finding refuses the
 * call with a located `TSL-E305` at the argument. */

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
    return found === undefined ? undefined : { to: mapped, ...found }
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
    const elements = argMapped.k === "array" || argMapped.k === "set" ? [argMapped.elem] : argMapped.k === "tuple" ? argMapped.elems : argMapped.k === "str" || argMapped.k === "lit" ? [] : undefined
    if (element === undefined || elements === undefined) return undefined
    const into = scratchMap(ctx.types, element, at)
    if (into === undefined) return undefined
    for (const e of elements) {
      const found = nonRecordFlow(e, into, ctx.types.decls)
      if (found !== undefined) return { to: into, path: found.path === "" ? "[]" : `[].${found.path}`, kind: found.kind }
    }
  }
  return undefined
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
