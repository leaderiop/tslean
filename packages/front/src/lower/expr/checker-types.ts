import { libTypeFacts } from "@ts-lean/tsir/builtins"
import { certain } from "../../tsapi.ts"
import type { IndexInfo, Node, SymbolRef } from "../../tsapi.ts"
import type { CheckerType } from "../../types.ts"
import type { LowerContext } from "../context.ts"

/* The checker's type of a part of a value: its elements, its properties, its index signatures. */

/** The checker's type of the receiver `expression` of a member access, its nils left out. */
export function presentReceiver(ctx: LowerContext, expression: Node): CheckerType | undefined {
  const receiver = certain(() => ctx.adapter.typeAt(expression))
  return receiver === undefined ? undefined : certain(() => ctx.adapter.nonNullable(receiver))
}

/** The property `name` of the receiver of a member access, its nils left out; `undefined` where its type declares none, and for a
 * member of a tuple, which the checker lists as a property and which is no field. */
export function receiverProperty(ctx: LowerContext, expression: Node, name: string): SymbolRef | undefined {
  const record = presentReceiver(ctx, expression)
  if (record === undefined || certain(() => ctx.adapter.typeFacts(record).has("tuple"))) return undefined
  return certain(() => ctx.adapter.properties(record)).find((property) => ctx.adapter.symbolName(property) === name)
}

/** The checker's type of a property, no test counted. */
export function propertyType(ctx: LowerContext, property: SymbolRef): CheckerType | undefined {
  return certain(() => ctx.adapter.typeOfSymbol(property))
}

/** The checker's type of the elements of the array `type`; `undefined` for any other type. */
export function arrayElementType(ctx: LowerContext, type: CheckerType): CheckerType | undefined {
  // The `array` fact is lazy (a native round trip): asked inside `certain`.
  const array = certain(() => ctx.adapter.typeFacts(type).has("array"))
  return array === true ? certain(() => ctx.adapter.typeArguments(type))?.[0] : undefined
}

/** The checker's type of the elements that a value of the library type `type` gives (`Iterable<T>`, `ArrayLike<T>`). */
export function suppliedElementType(ctx: LowerContext, type: CheckerType): CheckerType | undefined {
  const name = certain(() => ctx.adapter.libraryTypeName(type))
  const facts = name === undefined ? undefined : libTypeFacts(name)
  return facts === undefined ? undefined : certain(() => ctx.adapter.typeArguments(type))?.[facts.elementArg]
}

export const indexSignaturesOf = (ctx: LowerContext, type: CheckerType): readonly IndexInfo[] => certain(() => ctx.adapter.indexInfos(type))
