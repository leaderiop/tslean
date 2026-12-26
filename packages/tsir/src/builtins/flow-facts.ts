import type { TypeTable } from "../decls.ts"
import type { LibraryFlowFacts } from "../flows.ts"
import type { TsirExpr, TsirType } from "../schema.ts"
import { builtinCallOf } from "./catalogue.ts"
import { memberResultOf } from "./forms.ts"

/** The production `LibraryFlowFacts` (D-02 Decision 4, D-10 §2, T-FLOW-06): the parameter types a built-in call's
 * arguments are called at, read from the call's catalogue row (`callbacks`, `valueArgs`). Exactness
 * (`@ts-lean/front`) and the translator (`@ts-lean/translate`) both read it, so a library argument flow has one typing.
 *
 * This file only MAPS catalogue facts to TSIR types; a fact it lacks is added to the catalogue (D-03), never here.
 * Pure over TSIR types: no checker, no `node:` import. */

type FnType = Extract<TsirType, { readonly k: "fn" }>
type CallExpr = Extract<TsirExpr, { k: "libCall" | "extCall" }>

const typeOf = (expr: TsirExpr): TsirType | undefined => (expr as { readonly type?: TsirType }).type
const typeKey = (t: TsirType): string => JSON.stringify(t, (key, value) => (key === "readonly" ? undefined : value))

/** What a receiver of an owner gives the callback parameters and the stored items: its element (an array's, a
 * tuple's when they all agree, a Set's, a Map's value), its key (a Map's key, a Set's element) and its value (a
 * Map's). An owner whose receiver is not of the matching TSIR kind (a typed array, an iterator) has none: its
 * arguments stay opaque, related at lowering against the resolved signature (`lower/call-flows.ts`). */
function receiverParts(owner: string, self: TsirType): { readonly element: TsirType | undefined; readonly value: TsirType | undefined; readonly key: TsirType | undefined } | undefined {
  if (owner === "Array" && (self.k === "array" || self.k === "tuple")) {
    // A tuple whose elements differ has no single element type: its arguments stay opaque.
    const element = self.k === "array" ? self.elem : self.elems.every((e) => typeKey(e) === typeKey(self.elems[0] as TsirType)) ? self.elems[0] : undefined
    return { element, value: undefined, key: undefined }
  }
  if ((owner === "Map" || owner === "WeakMap") && self.k === "map") return { element: self.value, value: self.value, key: self.key }
  if (owner === "Set" && self.k === "set") return { element: self.elem, value: undefined, key: self.elem }
  return undefined
}

/** The calling type of a `spread: "arrayOrElement"` callback's result (`flatMap`, T-FLOW-21). Its result is `U |
 * readonly U[]`, flattened one level: an array (or tuple) arm contributes its elements, any other arm is one element,
 * and each lands in the call's result element `U` (`resultElement`, the explicit `flatMap<U>` or the inferred one).
 * TSIR has no `U | U[]`, so the calling type keeps the callback's SHAPE with `U` in the landing slot: an array of `U`
 * for an array result, a tuple of `U` for a tuple (same length), `U` itself for a non-array, and an option arm by arm
 * (`T[] | undefined` becomes `U[] | undefined`; `T | undefined` is one element of an option `U`). The widening and
 * non-record verdicts of the ordinary function-type relation then see the arms (the same rules as a `map` result).
 * A result it cannot classify (an alias without a declaration table, an unresolved reference) stays the callback's own. */
function flattenedResult(result: TsirType, element: TsirType, types: TypeTable | undefined): TsirType {
  let shape = result
  if (result.k === "ref") {
    const resolved = types?.resolve(result)
    if (resolved === undefined || resolved.k === "unresolved") return result
    shape = resolved.ty
  }
  switch (shape.k) {
    case "array":
      return { k: "array", elem: element, readonly: shape.readonly }
    case "tuple":
      return { k: "tuple", elems: shape.elems.map(() => element), readonly: shape.readonly }
    case "option": {
      const some = flattenedResult(shape.some, element, types)
      return some === shape.some ? result : some === element ? element : { k: "option", some, none: shape.none }
    }
    default:
      return element
  }
}

/** A type with its alias followed through the declaration table; anything the table does not resolve is itself. */
function resolvedOf(type: TsirType, types: TypeTable): TsirType {
  if (type.k !== "ref") return type
  const resolved = types.resolve(type)
  return resolved.k === "unresolved" ? type : resolved.ty
}

/** What an iteration of a value of `type` gives (a tuple's when its elements agree). A plain object is not iterable. */
function iterationElement(type: TsirType): TsirType | undefined {
  switch (type.k) {
    case "array":
    case "tuple":
      return receiverParts("Array", type)?.element
    case "set":
      return type.elem
    case "map":
      return type.plain === true ? undefined : { k: "tuple", elems: [type.key, type.value], readonly: false }
    case "str":
      return type
    case "lit":
      return typeof type.value === "string" ? { k: "str" } : undefined
    default:
      return undefined
  }
}

/** The calling types of a static member that iterates its first argument and hands each element, with its index, to a
 * callback (`Array.from` §23.1.2.1, `groupBy` §7.3.36; T-P6-293). A constructor, and a member that takes none, has no
 * typed position. */
function staticParameterTypes(call: CallExpr, builtin: NonNullable<ReturnType<typeof builtinCallOf>>, types: TypeTable | undefined): readonly (TsirType | undefined)[] | undefined {
  const flow = builtin.row.facts.callbacks[0]
  const [iterated, callback] = [call.args[0], flow === undefined ? undefined : call.args[flow.arg]].map((arg) => (arg === undefined ? undefined : typeOf(arg)))
  if (builtin.ref.placement !== "static" || flow === undefined || iterated === undefined || callback?.k !== "fn") return undefined
  const element = iterationElement(types === undefined ? iterated : resolvedOf(iterated, types))
  if (element === undefined) return undefined
  const params = flow.params.flatMap((source): TsirType[] => (source === "element" ? [element] : source === "index" ? [{ k: "num" }] : []))
  if (params.length !== flow.params.length) return undefined
  const result = flow.result === "resultElement" && call.type.k === "array" ? call.type.elem : callback.result
  return call.args.map((_, i) => (i === flow.arg ? { k: "fn", params, result, throws: callback.throws } : undefined))
}

function parameterTypes(call: CallExpr, types?: TypeTable): readonly (TsirType | undefined)[] | undefined {
  const builtin = builtinCallOf(call)
  if (builtin === undefined) return undefined
  const receiver = (call as { readonly receiver?: TsirExpr | null }).receiver ?? null
  if (receiver === null) return staticParameterTypes(call, builtin, types)
  const recorded = typeOf(receiver)
  if (recorded === undefined) return undefined
  // A call on the payload of an optional chain (`o?.a.map(f)`, `xs?.map(f)`; T-BLT-31): its receiver is the chain's
  // `T | undefined` and the row is called on `T`, the payload, with the member's own result (never the chain's
  // `U | undefined`: `memberResultOf`). The translator reads an option receiver the same way (`chainPayload`).
  const chain = recorded.k === "option" ? recorded.some : undefined
  const self = chain ?? recorded
  const out: (TsirType | undefined)[] = call.args.map(() => undefined)
  const parts = receiverParts(builtin.ref.owner, self)
  if (parts === undefined) return out
  const argTypes = call.args.map((a) => typeOf(a) ?? ({ k: "void" } as TsirType))
  const result = chain === undefined ? call.type : memberResultOf(builtin, chain, argTypes, call.type, types === undefined ? undefined : { resolve: (t) => resolvedOf(t, types) })
  const resultElement = result.k === "array" ? result.elem : undefined
  const { callbacks, valueArgs } = builtin.row.facts
  for (const flow of callbacks) {
    const arg = call.args[flow.arg]
    const callback = arg === undefined ? undefined : typeOf(arg)
    if (callback?.k !== "fn") continue
    const params: TsirType[] = []
    for (const source of flow.params) {
      const type =
        source === "element" ? parts.element
        : source === "value" ? parts.value
        : source === "key" ? parts.key
        : source === "index" ? ({ k: "num" } as TsirType)
        : source === "receiver" ? self
        : result // "accumulator" and "result": the call's result
      if (type === undefined) break
      params.push(type)
    }
    if (params.length !== flow.params.length) continue
    const calling: FnType = {
      k: "fn",
      params,
      // A `null` result relates to nothing: the callback's own declared result stays. `resultElement` is an element
      // of the result; a `spread` callback (`flatMap`) lands each ARM of its result in it (`flattenedResult`).
      result:
        flow.result === null ? callback.result
        : flow.spread !== undefined ? (resultElement === undefined ? callback.result : flattenedResult(callback.result, resultElement, types))
        : flow.result === "resultElement" ? (resultElement ?? callback.result)
        : result,
      throws: callback.throws,
    }
    out[flow.arg] = calling
  }
  for (const flow of valueArgs) {
    call.args.forEach((arg, i) => {
      if (i < flow.arg || (!flow.rest && i > flow.arg)) return
      const t = typeOf(arg)
      if (t === undefined || out[i] !== undefined) return
      switch (flow.into) {
        case "accumulator":
          out[i] = result
          return
        case "element":
          // A spread (a typed array's `set(arrayLike)`) has no TSIR receiver here: parts is undefined for it.
          if (flow.spread === undefined) out[i] = parts.element
          return
        case "key":
          out[i] = parts.key
          return
        case "value":
          out[i] = parts.value
          return
        case "resultElement":
          // `concat` flattens an array argument one level and appends any other.
          out[i] = flow.spread !== undefined ? (t.k === "array" || t.k === "tuple" ? result : resultElement) : resultElement
          return
        // The constructors' iterables (`resultEntries`, `resultValues`) and `resultSelf` have no receiver: opaque,
        // their forms are T-BLT-08's.
        default:
          return
      }
    })
  }
  return out
}

export const BUILTIN_FLOW_FACTS: LibraryFlowFacts = { parameterTypes }
