import { allFields, baseTypeOf, recordOf, resolveDecl, unaliased, type DeclTable, type RecordDecl, type TypeTable } from "../decls.ts"
import { restSplit, type LibraryFlowFacts } from "../flows.ts"
import type { TsirExpr, TsirType } from "../schema.ts"
import { builtinCallOf } from "./catalogue.ts"
import { memberResultOf } from "./forms.ts"
import type { BuiltinRef } from "./ref.ts"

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

/** A function an operand is, aliases followed: `none` is the nil it may be instead (`xs.sort(by)`, `by` optional). */
export interface FunctionOperand {
  readonly fn: FnType
  readonly none?: Extract<TsirType, { readonly k: "option" }>["none"]
}
export function functionOperand(type: TsirType | undefined, decls: DeclTable): FunctionOperand | undefined {
  const own = type === undefined ? undefined : unaliased(type, decls)
  if (own?.k !== "option") return own?.k === "fn" ? { fn: own } : undefined
  const some = unaliased(own.some, decls)
  return some.k === "fn" ? { fn: some, none: own.none } : undefined
}

/** The index a key of an object is, when it is one (`"0"`, not `"01"` nor `"length"`). */
export const indexKey = (name: string): number | undefined => (/^(?:0|[1-9]\d*)$/.test(name) ? Number(name) : undefined)

/** The record an object read by index and `length` is of (`ArrayLike<T>`): nothing iterates it. */
export function arrayLikeOf(type: TsirType | undefined, decls: DeclTable): RecordDecl | undefined {
  const record = recordOf(type, decls)
  return record?.fields.some((field) => field.name === "length") === true ? record : undefined
}

/** The `length` of an object literal that gives each element below it (`{ length: 2, 0: "a", 1: "b" }`), else `undefined`. */
export function givenLength(expr: TsirExpr): number | undefined {
  if (expr.k !== "object") return undefined
  const length = expr.fields.find((field) => field.name === "length")?.value
  return length?.k === "lit" && typeof length.value === "number" && expr.fields.filter(({ name }) => (indexKey(name) ?? Infinity) < Number(length.value)).length === length.value ? length.value : undefined
}

/** Is a value of `type` a scalar of JSON, which holds no value and is given to a replacer as it is? A value the model holds by name may
 * be another one there (a `Date` is its text). */
export function isJsonScalar(type: TsirType, decls: DeclTable): boolean {
  const resolved = resolveDecl(type, decls)
  if (resolved !== undefined) return resolved.k === "enum" || (resolved.k === "typeofUnion" && resolved.members.every((member) => isJsonScalar(member, decls)))
  const own = unaliased(type, decls)
  return own.k === "option" ? isJsonScalar(own.some, decls) : ["str", "num", "bool", "null", "lit"].includes(own.k)
}

/** What the library hands to the function at argument `arg` where the operands decide it, position by position, `null` for a value
 * nothing is known of; `undefined` where a row of the catalogue says it (`callbacks`), or nothing does. The claims of the front end
 * (`claimed-results.ts`), the calling type and the calls an external is judged by (`external-operands.ts`) all read it.
 *  - `Array.from(o, f)` of an object read by index (ECMA-262 §23.1.2.1 step 12): `undefined` for an index it does not have, and the index;
 *  - `s.replace(t, f)` and `replaceAll` (§22.1.3.19 step 11, §22.1.3.20 step 14): the match, and of a text its position and the whole
 *    text. The captures of a regular expression are of no known number, and one that took no part is `undefined`;
 *  - `JSON.stringify(v, f)` (§25.5.2.2 to §25.5.2.6): the key `""` and the whole value, and no other call when the answer is a scalar:
 *    else each value inside the answer. */
export function handedByOperands(ref: Pick<BuiltinRef, "owner" | "member" | "placement">, args: readonly TsirExpr[], arg: number, decls: DeclTable): readonly (TsirType | null)[] | undefined {
  const [first, fn] = [args[0], functionOperand(args[arg]?.type, decls)?.fn]
  if (first === undefined || fn === undefined || arg !== 1) return undefined
  if (ref.owner === "Array" && ref.placement === "static" && ref.member === "from") return arrayLikeOf(first.type, decls) === undefined ? undefined : [UNDEF, NUM]
  if (ref.owner === "String" && ref.placement === "instance" && (ref.member === "replace" || ref.member === "replaceAll")) {
    return isText(first.type, decls) ? [STR, NUM, STR] : [STR, ...Array.from({ length: Math.max(1, fn.params.length) }, () => null)]
  }
  if (ref.owner === "JSON" && ref.member === "stringify") return [STR, isJsonScalar(first.type, decls) && isJsonScalar(fn.result, decls) ? first.type : null]
  return undefined
}

const [UNDEF, NUM, STR] = [{ k: "undef" }, { k: "num" }, { k: "str" }] as const satisfies readonly TsirType[]
export const isText = (type: TsirType, decls: DeclTable): boolean => baseTypeOf(type, decls).k === "str"

/** The type of the elements a callback gets of a value whose elements have no one type (`[number, string]`, `{ length: 2, 0: "a" }`): the
 * one it declares for its first argument, to which each element is converted. */
const declaredElement = (fn: FnType): TsirType | undefined => {
  const { fixed, elem } = restSplit(fn)
  return fixed[0] ?? elem
}

/** The type the callback is called at when it gets the values `handed`. JavaScript gives `undefined` for a parameter past them, and drops
 * a value past the parameters: a value the callback does not take may be unknown. */
function callingType(fn: FnType, handed: readonly (TsirType | null)[], result: TsirType): FnType | undefined {
  const count = fn.rest === true ? Math.max(handed.length, fn.params.length - 1) : fn.params.length
  const known = handed.includes(null) ? handed.slice(0, count) : handed
  if (known.includes(null)) return undefined
  const past = Array.from({ length: Math.max(0, count - known.length) }, () => UNDEF)
  return { k: "fn", params: [...(known as readonly TsirType[]), ...past], result, throws: fn.throws }
}

/** The calling type of a function that the operands decide ({@link handedByOperands}), or that a static member hands each element of
 * its first argument with the index (`Array.from` §23.1.2.1, `groupBy` §7.3.36; T-P6-293). */
function operandCallingType(call: CallExpr, builtin: NonNullable<ReturnType<typeof builtinCallOf>>, arg: number, fn: FnType, decls: DeclTable): FnType | undefined {
  const flow = builtin.row.facts.callbacks.find((row) => row.arg === arg)
  const result = flow?.result === "resultElement" && call.type.k === "array" ? call.type.elem : fn.result
  // A modelled form reads its operands itself (`replaceAll(/a/g, f)`).
  const handed = call.k === "extCall" ? handedByOperands(builtin.ref, call.args, arg, decls) : undefined
  const first = call.args[0]
  if (handed !== undefined) {
    const read = arrayLikeOf(first?.type, decls)
    const indexed = read !== undefined && allFields(read).some((field) => indexKey(field.name) !== undefined)
    return callingType(fn, indexed ? [declaredElement(fn) ?? UNDEF, ...handed.slice(1)] : handed, result)
  }
  if (builtin.ref.placement !== "static" || flow === undefined || first === undefined) return undefined
  const iterated = unaliased(first.type, decls)
  const element = iterationElement(iterated) ?? (call.k === "extCall" && iterated.k === "tuple" ? declaredElement(fn) ?? UNDEF : undefined)
  const params = flow.params.flatMap((source): (TsirType | undefined)[] => (source === "element" ? [element] : source === "index" ? [NUM] : []))
  return params.length !== flow.params.length || params.includes(undefined) ? undefined : callingType(fn, params as readonly TsirType[], result)
}

/** The calling type at the place of a function that may be absent. */
const placed = (calling: FnType, { none }: FunctionOperand): TsirType => (none === undefined ? calling : { k: "option", some: calling, none })

/** The place of what `new Map(…)` takes its entries from (`resultEntries`, T-P6-396): the constructed map where it is a map, and a list
 * of the constructed map's entries where it is a list of pairs. Each value is converted there as an assigned one is. */
function entriesPlace(call: CallExpr, builtin: NonNullable<ReturnType<typeof builtinCallOf>>, given: TsirType | undefined, arg: number, decls: DeclTable): TsirType | undefined {
  const built = unaliased(call.type, decls)
  if (call.k !== "libCall" || given === undefined || built.k !== "map" || !builtin.row.facts.valueArgs.some((flow) => flow.into === "resultEntries" && flow.arg === arg)) return undefined
  const from = unaliased(given, decls)
  if (from.k === "map") return built
  return from.k === "array" ? { k: "array", elem: { k: "tuple", elems: [built.key, built.value], readonly: true }, readonly: true } : undefined
}

function parameterTypes(call: CallExpr, types?: TypeTable): readonly (TsirType | undefined)[] | undefined {
  const builtin = builtinCallOf(call)
  if (builtin === undefined) return undefined
  const receiver = (call as { readonly receiver?: TsirExpr | null }).receiver ?? null
  const decls: DeclTable = { resolve: (id) => types?.decl(id) }
  const decided = call.args.map((arg, i): TsirType | undefined => {
    const operand = functionOperand(typeOf(arg), decls)
    const calling = operand === undefined ? undefined : operandCallingType(call, builtin, i, operand.fn, decls)
    return calling === undefined ? undefined : placed(calling, operand!)
  })
  if (receiver === null) {
    const typed = call.args.map((arg, i) => decided[i] ?? entriesPlace(call, builtin, typeOf(arg), i, decls))
    return typed.every((type) => type === undefined) ? undefined : typed
  }
  const recorded = typeOf(receiver)
  if (recorded === undefined) return undefined
  // A call on the payload of an optional chain (`o?.a.map(f)`, `xs?.map(f)`; T-BLT-31): its receiver is the chain's
  // `T | undefined` and the row is called on `T`, the payload, with the member's own result (never the chain's
  // `U | undefined`: `memberResultOf`). The translator reads an option receiver the same way (`chainPayload`).
  const chain = recorded.k === "option" ? recorded.some : undefined
  const self = chain ?? recorded
  const out: (TsirType | undefined)[] = call.args.map(() => undefined)
  const parts = receiverParts(builtin.ref.owner, self)
  if (parts === undefined) return decided
  const argTypes = call.args.map((a) => typeOf(a) ?? ({ k: "void" } as TsirType))
  const result = chain === undefined ? call.type : memberResultOf(builtin, chain, argTypes, call.type, types === undefined ? undefined : { resolve: (t) => resolvedOf(t, types) })
  const resultElement = result.k === "array" ? result.elem : undefined
  const { callbacks, valueArgs } = builtin.row.facts
  for (const flow of callbacks) {
    const arg = call.args[flow.arg]
    const operand = arg === undefined ? undefined : functionOperand(typeOf(arg), decls)
    if (operand === undefined) continue
    const callback = operand.fn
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
      // An external takes the callback as it is, so one with a parameter past those the member passes gets `undefined` there.
      params: call.k === "extCall" ? callingType(callback, params, callback.result)!.params : params,
      // A `null` result relates to nothing: the callback's own declared result stays. `resultElement` is an element
      // of the result; a `spread` callback (`flatMap`) lands each ARM of its result in it (`flattenedResult`).
      result:
        flow.result === null ? callback.result
        : flow.spread !== undefined ? (resultElement === undefined ? callback.result : flattenedResult(callback.result, resultElement, types))
        : flow.result === "resultElement" ? (resultElement ?? callback.result)
        : result,
      throws: callback.throws,
    }
    out[flow.arg] = placed(calling, operand)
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
        // The constructors' iterables (`resultEntries`: `entriesPlace`; `resultValues`) and `resultSelf` have no receiver.
        default:
          return
      }
    })
  }
  return out
}

export const BUILTIN_FLOW_FACTS: LibraryFlowFacts = { parameterTypes }
