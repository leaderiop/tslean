import type { LibraryFlowFacts } from "../flows.ts"
import type { TsirExpr, TsirType } from "../schema.ts"
import { builtinCallOf } from "./catalogue.ts"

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

function parameterTypes(call: CallExpr): readonly (TsirType | undefined)[] | undefined {
  const builtin = builtinCallOf(call)
  if (builtin === undefined) return undefined
  const receiver = (call as { readonly receiver?: TsirExpr | null }).receiver ?? null
  if (receiver === null) return undefined
  const self = typeOf(receiver)
  if (self === undefined) return undefined
  const out: (TsirType | undefined)[] = call.args.map(() => undefined)
  const parts = receiverParts(builtin.ref.owner, self)
  if (parts === undefined) return out
  const result = call.type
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
      // `flatMap` flattens the callback's result into the result, and a `null` result relates to nothing: the
      // callback's own declared result stays. `resultElement` is an element of the result.
      result: flow.spread !== undefined || flow.result === null ? callback.result : flow.result === "resultElement" ? (resultElement ?? callback.result) : result,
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
