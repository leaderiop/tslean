export { MOST_DEFECTS } from "../../src/defects.ts"
import { emissionLog } from "../../src/translation.ts"

/** Makes the emission of one declaration throw at a chosen depth, without a hook in the translator (T-P6-464): the emission reads and fills
 * tables from its first step to its last, so the nth of those operations is a place in it, and the throw comes when the table is filled
 * already. An emission begins when `emissionLog` receives its declaration and ends when its result is kept. */

const OPERATIONS = [
  [Map.prototype, "get"],
  [Map.prototype, "set"],
  [WeakMap.prototype, "set"],
  [Set.prototype, "add"],
] as const

/** The tables `emitModule` reads for a declaration before it tries to emit it. */
const LOOKUPS = 2

type Method = (this: unknown, ...args: unknown[]) => unknown

const isResult = (value: unknown): boolean => typeof value === "object" && value !== null && ("emitted" in value || "refusal" in value)

export interface Plant {
  /** The operation that throws, from 1; `"named"`: the one that says that the declaration has its names, before anything is emitted. */
  readonly at: number | "named"
  readonly error: () => unknown
}

/** Puts the plants, by declaration id, each of which throws once, and counts the operations of each declaration of `count`. They stand
 * until `stop`. */
export function plant(plants: ReadonlyMap<string, Plant>, count: ReadonlySet<string> = new Set()): { readonly operations: ReadonlyMap<string, number>; readonly stop: () => void } {
  const operations = new Map<string, number>()
  // Lists, and no set or map: these read no table that is watched.
  const thrown: string[] = []
  let id: string | undefined
  let planted: Plant | undefined
  let done = 0
  const push = emissionLog.push
  emissionLog.push = (...ids) => {
    id = ids[0]!
    planted = thrown.includes(id) ? undefined : plants.get(id)
    done = -LOOKUPS
    if (planted === undefined && !count.has(id)) id = undefined
    return push.apply(emissionLog, ids)
  }
  const methods = OPERATIONS.map(([proto, name]) => ({ proto: proto as unknown as Record<string, Method>, name, own: (proto as unknown as Record<string, Method>)[name]! }))
  for (const { proto, name, own } of methods) {
    proto[name] = function (...args) {
      const answer = own.apply(this, args)
      if (id === undefined) return answer
      if (name === "set" && args[0] === id && isResult(args[1])) {
        const ended = id
        id = undefined
        operations.set(ended, done)
        return answer
      }
      done += 1
      if (planted !== undefined && (planted.at === "named" ? name === "add" && args[0] === id : planted.at === done)) {
        const { error } = planted
        thrown.push(id)
        id = undefined
        throw error()
      }
      return answer
    }
  }
  return {
    operations,
    stop: () => {
      for (const { proto, name, own } of methods) proto[name] = own
      // The log inherits its `push`: put back by assignment, it would be a member of its own, and `toEqual([])` counts that one (T-P6-581).
      Reflect.deleteProperty(emissionLog, "push")
    },
  }
}

/** Makes the first translation throw outside every emission, when the emissions of a module are kept. */
export function plantOutside(error: () => unknown): { readonly stop: () => void } {
  const own = Map.prototype.set
  const stop = (): void => void (Map.prototype.set = own)
  Map.prototype.set = function (key, value) {
    if (typeof value === "object" && value !== null && "constants" in value && "functions" in value && "order" in value) {
      stop()
      throw error()
    }
    return own.call(this, key, value) as Map<unknown, unknown>
  }
  return { stop }
}

/** What `run` gives with the plants of {@link plant}. */
export function planting<T>(plants: ReadonlyMap<string, Plant>, run: () => T, count?: ReadonlySet<string>): { readonly result: T; readonly operations: ReadonlyMap<string, number> } {
  const { operations, stop } = plant(plants, count)
  try {
    return { result: run(), operations }
  } finally {
    stop()
  }
}
