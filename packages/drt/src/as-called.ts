import { deeper, encodeDate, isDate, walked } from "@ts-lean/tsir"
import type { TslValue, ValueCodec, Walk } from "@ts-lean/tsir"
import { giveListKeys, hiddenKeys } from "./own-keys.ts"
import type { HiddenKeys } from "./own-keys.ts"
import { dictionariesIn, disguises, underThen } from "./other-kind.ts"
import type { DisguisedAs } from "./other-kind.ts"
import type { DrtCase, DrtFunction } from "./run.ts"

/* T-P6-313: what a caller of TypeScript may do and a request cannot say. A request is a tree of values, and the model has
 * neither the identity of an object nor anything to say of it, so it answers a request the same way however the caller made
 * the values. The arguments of the Node call are made in several ways here, one by the number of the case, which a
 * confirmation, a replay and the shrinker keep. If Node's answer then differs, the model lost something that matters. */

/** A way to make the arguments of a request, under the name it has in a report. */
export type CallSituation = "aliases" | "callback" | "callback-reads-more" | "callback-value-for-void" | "callback-writes" | "class-member" | "fields-filled" | "hidden-key" | "key-order" | "list-with-keys" | "other-kind" | "untagged-union"

/** What a report says of a case whose arguments were made so: its input does not show it. */
export const CALL_SITUATIONS: Readonly<Record<CallSituation, string>> = {
  aliases: "equal objects of the input were one object in Node",
  callback: "a function was handed in, which gives one of the answers in the input, by its arguments",
  "callback-reads-more": "the function that was handed in gave another answer when it got more arguments than its type shows",
  "callback-value-for-void": "the function that was handed in gave a number where its type says void",
  "callback-writes": "the function that was handed in wrote the objects that it was given",
  "class-member": "a member of a class was called on its own, a method and a get accessor on an object that the constructor had just made",
  "fields-filled": "a method or a get accessor was called on an object whose fields were filled with the record in the input: `new` gives them no value, and it did not make the object",
  "hidden-key": "the objects of the input that take any key had hidden ones too (not enumerable): each text that the module writes or the call was given",
  "key-order": "every second object of a record type had its own keys in the opposite order in Node",
  "list-with-keys": "every list of the input had the further own keys index, input and groups, as a match has",
  "other-kind": "each record and dictionary of the input was a function, a list or a text with the same fields in Node, where TypeScript takes one",
  "untagged-union": "a record of a union of records with no tag was drawn field by field, so it may belong to no member of the union",
}

/** What an input holds where a model is most often wrong. A report counts these cases too: when most of them are outside the model, the generator
 * has drawn them and nothing was compared. */
export const INPUT_SITUATIONS = ["fraction", "negative-zero", "subnormal", "undefined-key", "unsafe-integer"] as const
export type InputSituation = (typeof INPUT_SITUATIONS)[number]

/** Which of {@link INPUT_SITUATIONS} are in `args`. */
export function inputSituations(args: readonly TslValue[]): ReadonlySet<InputSituation> {
  const found = new Set<InputSituation>()
  const left = [...args]
  const all = (values: Iterable<TslValue>): void => { for (const value of values) left.push(value) }
  const member = (value: TslValue): void => {
    if (value.k === "undef") found.add("undefined-key")
    left.push(value)
  }
  for (let v = left.pop(); v !== undefined; v = left.pop()) {
    switch (v.k) {
      case "frac":
        found.add(Math.abs(Number(v.decimal)) < 2 ** -1022 ? "subnormal" : "fraction")
        break
      case "negZero":
        found.add("negative-zero")
        break
      case "int":
        if (!Number.isSafeInteger(Number(v.digits))) found.add("unsafe-integer")
        break
      case "arr":
        all(v.items)
        break
      case "set":
        all(v.values)
        break
      case "rec":
        for (const [, value] of v.fields) member(value)
        break
      case "map":
        for (const [key, value] of v.entries) {
          left.push(key)
          member(value)
        }
        break
      case "variant":
        left.push(v.value)
        break
      default:
    }
  }
  return found
}

/** The arguments Node is called with, and how they were made. */
export interface CalledWith {
  readonly args: unknown[]
  readonly situations: readonly CallSituation[]
  /** What the worker adds to the objects in `args` (T-P6-839). */
  readonly hidden?: readonly HiddenKeys[]
  /** The objects in `args` that the worker hands in as another kind of value (T-P6-843). */
  readonly disguised?: readonly DisguisedAs[]
}

/** A key that no field has while it stands: with it an object is equal to no other. */
const ALONE = "\0alone"

/** The arguments of `c`, read back from its request. In every second case the equal objects among them are one object. In two of every four
 * cases every second record has its keys in the opposite order: the first, third and so on in one of them, the others in the other. So a record
 * alone is in both orders, and two that are equal but for the order stand side by side. */
export function calledWith(fn: Pick<DrtFunction, "params" | "mutatesParams" | "name" | "callbacks" | "assumes" | "made" | "listKeysAssumed" | "hiddenNames" | "onObject" | "schemaDomains" | "kindsKept" | "result" | "async">, c: DrtCase, codec: ValueCodec): CalledWith {
  // An ill-typed case is a harness verdict whatever Node does; its placeholder arguments are not decoded.
  if (c.illTyped) return { args: c.args.map(() => undefined), situations: [] }
  const records = new Map<object, { readonly open: boolean }>()
  const args = c.args.map((a, i) => codec.decode(a, fn.params[i]!, records))
  // The object that a member is called on is made anew with the keys in their order (T-P6-659): only its parts are turned or shared.
  const self = fn.made?.filled === undefined ? undefined : (args[0] as Record<string, unknown>)
  const turned = c.index % 4 < 2 ? [] : [...records.keys()].filter((record) => record !== self).filter((_, i) => i % 2 === (c.index >> 2) % 2).filter(turnKeys)
  if (self !== undefined) self[ALONE] = Symbol("no other object has it")
  const shared = c.index % 2 === 1 && shareEqual(args, fn.mutatesParams)
  if (self !== undefined) delete self[ALONE]
  // An object that a call makes is compared with its picture, and a schema says itself which keys it takes.
  const asRequested = fn.onObject === true || (fn.schemaDomains ?? []).length > 0
  const listed = !asRequested && fn.listKeysAssumed !== true && c.index % 5 === 3 && giveListKeys(args, fn.params, codec.types)
  const hidden = !asRequested && fn.hiddenNames !== undefined && c.index % 5 === 4 ? hiddenKeys(args, fn.params, codec.types, fn.hiddenNames) : []
  // What a function that is handed in gets and keeps is not read back, nor is what a call writes or an object of the program holds.
  const asOther = !asRequested && fn.kindsKept !== true && c.index % 5 === 2 && fn.made === undefined && (fn.callbacks ?? []).length === 0 && fn.mutatesParams.length === 0
  // A function or a list that stands for a dictionary has hidden keys of its own.
  const called = asOther && fn.async ? underThen(args) : undefined
  const disguised = asOther ? disguises([...records.keys()].filter((record) => called?.has(record) !== true), fn.hiddenNames === undefined ? [] : dictionariesIn(args, fn.params, codec.types), fn.result, Math.floor(c.index / 5)) : []
  return { args, ...(hidden.length > 0 ? { hidden } : {}), ...(disguised.length > 0 ? { disguised } : {}), situations: [...(disguised.length > 0 ? ["other-kind" as const] : []), ...(hidden.length > 0 ? ["hidden-key" as const] : []), ...(listed ? ["list-with-keys" as const] : []), ...(shared ? ["aliases" as const] : []), ...callbackSituations(fn, args, c.index), ...(self !== undefined ? ["fields-filled" as const] : fn.name.includes(".") ? ["class-member" as const] : []), ...(turned.length > 0 ? ["key-order" as const] : []), ...([...records.values()].some(({ open }) => open) ? ["untagged-union" as const] : [])] }
}

/** What the functions that are handed in do in case `index`: in one of three cases they write, in one they read further arguments. */
function callbackSituations({ callbacks = [], assumes }: Pick<DrtFunction, "callbacks" | "assumes">, args: readonly unknown[], index: number): CallSituation[] {
  const handed = callbacks.filter((f) => !f.optional || args[f.param] !== undefined)
  const turn = index % 3
  return [
    ...(handed.length > 0 ? ["callback" as const] : []),
    ...(turn === 1 && assumes?.reads !== true && handed.some((f) => f.takes !== null && f.arity !== null) ? ["callback-reads-more" as const] : []),
    ...(handed.some((f) => f.drops) ? ["callback-value-for-void" as const] : []),
    ...(turn === 2 && assumes?.writes !== true && handed.some((f) => f.writes.length > 0) ? ["callback-writes" as const] : []),
  ]
}

/** What no case shows of `fn`, for the reader of its row in the report: the function that is handed in keeps no record that the model has too, so only what comes back from a call is seen. */
export function notComparedOf({ callbacks = [], assumes, made }: Pick<DrtFunction, "callbacks" | "assumes" | "made">): string[] {
  const objects = callbacks.some((f) => f.objects)
  return [
    ...(made === undefined ? [] : ["a second call on the same object"]),
    ...(callbacks.length === 0 ? [] : ["how often and in which order it calls a function that it is given", "what it does when a function that it is given throws"]),
    ...(callbacks.some((f) => f.drops) ? ["what it gives to a function that gives nothing back"] : []),
    ...(callbacks.some((f) => f.takes?.includes(null)) ? ["an argument that has no codec, of a function that it is given"] : []),
    ...(!objects ? [] : [assumes?.writes === true ? "a function that it is given and that writes an object that it gets, then or later (a:function-input assumes none)" : "a function that it is given and that writes an object that it gets later, or inside another object, a map or a set"]),
    ...(assumes?.reads === true ? ["a function that it is given and that reads arguments past those of its type (a:function-input assumes none)"] : []),
  ]
}

/** Puts the own keys of `record` in the opposite order, and says whether that is another one: a type says nothing of the order, and Node shows it
 * (`Object.keys`, `JSON.stringify`, `for`-`in`). Numbers stand first in any object, in their own order. */
function turnKeys(record: object): boolean {
  const before = Object.keys(record)
  const entries = Object.entries(record).reverse()
  for (const [key] of entries) delete (record as Record<string, unknown>)[key]
  for (const [key, value] of entries) Object.defineProperty(record, key, { value, writable: true, enumerable: true, configurable: true })
  return Object.keys(record).some((key, i) => key !== before[i])
}

const hasParts = (x: unknown): x is object => x !== null && typeof x === "object"

/** Makes every two equal objects in `args` ONE object, and says whether there were any. `args` is changed in place: it holds no
 * object twice yet and belongs to the call. `apart`: the parameters the declaration writes, whose arguments stay as they are,
 * since the caller owes them unshared (R-UniqueParam, EL-COMP-007). An object of two types is shared too: it is a value of both. */
export function shareEqual(args: unknown[], apart: readonly number[]): boolean {
  let shared = false
  /** The first object of each content; a content names the parts by their numbers, so it stays short. */
  const firsts = new Map<string, object>()
  /** One number for each leaf and for each first object. */
  const numbers = new Map<unknown, number>()
  const numberOf = (x: unknown): number => {
    const key = Object.is(x, -0) ? firsts : x
    const known = numbers.get(key)
    if (known !== undefined) return known
    numbers.set(key, numbers.size)
    return numbers.size - 1
  }
  /** The first object equal to `x`, once this holds for the parts of `x`. */
  const firstOf = function* (x: object): Walk<object> {
    const parts: string[] = []
    const part = function* (value: unknown, put: (first: object) => void): Walk<void> {
      if (!hasParts(value)) return void parts.push(String(numberOf(value)))
      const first = yield* deeper(firstOf(value))
      if (first !== value) put(first)
      parts.push(String(numberOf(first)))
    }
    let kind: string
    if (Array.isArray(x)) {
      kind = "list"
      for (const [i, value] of x.entries()) yield* part(value, (first) => { x[i] = first })
    } else if (x instanceof Map) {
      kind = "map"
      for (const [key, value] of [...x]) {
        parts.push(String(numberOf(key)))
        yield* part(value, (first) => { x.set(key, first) })
      }
    } else if (x instanceof Set) {
      kind = "set"
      for (const value of x) parts.push(String(numberOf(value)))
    } else if (isDate(x)) {
      // It has no own keys: its time value is its content.
      kind = `date ${encodeDate(x).time}`
    } else {
      kind = "object"
      for (const [key, value] of Object.entries(x)) {
        parts.push(String(numberOf(key)))
        // The key is there, `__proto__` too, so this writes the own member.
        yield* part(value, (first) => { (x as Record<string, unknown>)[key] = first })
      }
    }
    const content = `${kind} ${parts.join()}`
    const first = firsts.get(content)
    if (first === undefined) {
      firsts.set(content, x)
      return x
    }
    shared = true
    return first
  }
  args.forEach((arg, i) => { if (!apart.includes(i) && hasParts(arg)) args[i] = walked(firstOf(arg)) })
  return shared
}
