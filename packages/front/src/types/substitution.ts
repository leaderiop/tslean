// Substitution types outside `mapType` (T-P6-65). `NoInfer<X>` over an object, a union of one or a type parameter is a substitution
// type: the checker gives it no symbol, no union parts and no reference name, so code that decides on those reads a value of type
// `X` as a value of no class, no union and no library type. Such code reads its type through these two functions.
import type { CheckerAdapter } from "../tsapi.ts"
import { CheckerPanicError, certain } from "../tsapi.ts"
import type { CheckerType, TypeMapContext } from "./context.ts"

/** What a type stands for: the base of a substitution type, never its constraint; any other type itself. A base that is not read
 * throws, as a contained panic does, and the declaration is refused (TSL-E241): no caller can take it for "no such type". */
export function throughSubstitution(adapter: CheckerAdapter, type: CheckerType): CheckerType {
  if (!adapter.typeFacts(type).has("substitution")) return type
  const base = certain(() => adapter.substitutionBase(type))
  if (base === undefined) throw new CheckerPanicError("substitutionBase")
  return base
}

/** The members of a union given as its parts, with each substitution type among them replaced by the members of what it stands for. */
export function flatMembers(adapter: CheckerAdapter, parts: readonly CheckerType[]): readonly CheckerType[] {
  return parts.flatMap((part) => (adapter.typeFacts(part).has("substitution") ? unionMembers(adapter, part) : [part]))
}

/** The union members of a type (the type itself when it is no union), each as what it stands for: `C` and `undefined` for
 * `NoInfer<C | undefined>` and for `NoInfer<C> | undefined`. */
export function unionMembers(adapter: CheckerAdapter, type: CheckerType): readonly CheckerType[] {
  return flatMembers(adapter, certain(() => adapter.unionParts(throughSubstitution(adapter, type))))
}

/** The type arguments of a reference type: the adapter's panic-contained query. */
export function typeArgumentsOf(ctx: TypeMapContext, type: CheckerType): readonly CheckerType[] | undefined {
  return certain(() => ctx.adapter.typeArguments(type))
}
