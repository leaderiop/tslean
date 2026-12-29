import { deeper, walked } from "@ts-lean/tsir"
import type { ValueCodec, Walk } from "@ts-lean/tsir"
import type { DrtCase, DrtFunction } from "./run.ts"

/* T-P6-313: what a caller of TypeScript may do and a request cannot say. A request is a tree of values, and the model has
 * neither the identity of an object nor anything to say of it, so it answers a request the same way however the caller made
 * the values. The arguments of the Node call are made in several ways here, one by the number of the case, which a
 * confirmation, a replay and the shrinker keep. If Node's answer then differs, the model lost something that matters. */

/** A way to make the arguments of a request, under the name it has in a report. */
export type CallSituation = "aliases"

/** What a report says of a case whose arguments were made so: its input does not show it. */
export const CALL_SITUATIONS: Readonly<Record<CallSituation, string>> = {
  aliases: "equal objects of the input were one object in Node",
}

/** The arguments Node is called with, and how they were made. */
export interface CalledWith {
  readonly args: unknown[]
  readonly situations: readonly CallSituation[]
}

/** The arguments of `c`, read back from its request. In every second case the equal objects among them are one object. */
export function calledWith(fn: Pick<DrtFunction, "params" | "mutatesParams">, c: DrtCase, codec: ValueCodec): CalledWith {
  // An ill-typed case is a harness verdict whatever Node does; its placeholder arguments are not decoded.
  if (c.illTyped) return { args: c.args.map(() => undefined), situations: [] }
  const args = c.args.map((a, i) => codec.decode(a, fn.params[i]!))
  const shared = c.index % 2 === 1 && shareEqual(args, fn.mutatesParams)
  return { args, situations: shared ? ["aliases"] : [] }
}

const isObject = (x: unknown): x is object => x !== null && typeof x === "object"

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
      if (!isObject(value)) return void parts.push(String(numberOf(value)))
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
  args.forEach((arg, i) => { if (!apart.includes(i) && isObject(arg)) args[i] = walked(firstOf(arg)) })
  return shared
}
