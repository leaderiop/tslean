import { ENTRY_COST, KEY_COST, READ_DEPTH, SEED_DEPTH, SETTLED, TEST_DEPTH } from "../costs.ts"
import { keyCost } from "../counters.ts"
import type { Answer, ReferenceCall } from "./call.ts"
import type { Run } from "../run.ts"
import { Undecided } from "../stops.ts"
import { arr, canonicalKey, isArr, isMap, isNum, isSet, keyEq, sharedPrefix } from "../values.ts"
import type { MapV, Seeding, Value } from "../values.ts"

/** The rows of `TsLean.JsMap` and `TsLean.JsSet`, and of the plain objects, which share the carrier of a map. */

/** The depth of comparing the key `k`, a text or a boolean, with those of a map or a set. */
const keyDepth = (k: Value): number => (typeof k === "string" ? READ_DEPTH : TEST_DEPTH)

/** The building of a map or a set, key after key. Keys that are numbers are compared by the call; other ones when the map or the set
 * is read ({@link Counters.keyed}). */
class Seeds implements Seeding {
  readonly texts: string[] = []
  compares = 0
  shared = 0
  readonly run: Run
  constructor(run: Run) {
    this.run = run
  }
  /** `key` is the key of the next element of the list. */
  seeds(key: Value): void {
    if (!isNum(key)) this.run.defer(SEED_DEPTH)
  }
  /** `key` is compared with `times` keys. */
  compared(key: Value, times: number): void {
    if (isNum(key)) this.run.spend(times * keyCost(key))
    else this.compares += times * keyCost(key)
  }
  /** Where `key` is among the keys `held`, or -1. */
  find(held: readonly Value[], key: Value): number {
    if (typeof key === "string") this.texts.push(key)
    return held.findIndex((k) => {
      this.compared(key, 1)
      if (typeof k === "string" && typeof key === "string") this.shared += KEY_COST * sharedPrefix(k, key)
      return keyEq(k, key)
    })
  }
}

export function setHasRow(call: ReferenceCall): Value {
  const set = call.receiver
  if (!isSet(set)) throw new Undecided("`has` on a value that is not a set")
  const key = call.args[0]
  call.run.keyed(set, key)
  call.run.defer(isNum(key) ? SETTLED : keyDepth(key))
  return set.a.some((held) => keyEq(held, key))
}

/** `JsSet.ofValues(M)`: seed by `add`, a number key compared with `sameValueZeroM` (two `frac` keys fail). */
export function setOfArrayRow(call: ReferenceCall): Value {
  const src = call.args[0]
  if (!isArr(src)) throw new Undecided("`new Set` of a value that is not an array")
  const out: Value[] = []
  const seeding = new Seeds(call.run)
  for (const key of src.a) {
    seeding.seeds(key)
    if (seeding.find(out, key) < 0) out.push(canonicalKey(key))
  }
  return { k: "set", a: out, seeded: seeding }
}

export function setCopyRow(call: ReferenceCall): Value {
  const src = call.args[0]
  if (!isSet(src)) throw new Undecided("`new Set` of a value that is not a set")
  return src
}

/** `JsMap.has`: whether the map has the key. */
function hasKey(call: ReferenceCall, map: Value, key: Value, what: string): Value {
  if (!isMap(map)) throw new Undecided(what)
  call.run.keyed(map, key)
  call.run.defer(isNum(key) ? SETTLED : keyDepth(key))
  return map.e.some(([held]) => keyEq(held, key))
}

export const mapHasRow = (call: ReferenceCall): Value => hasKey(call, call.receiver, call.args[0], "`has` on a value that is not a map")

/** `Object.hasOwn(o, k)` of a plain object. */
export const hasOwnRow = (call: ReferenceCall): Value => hasKey(call, call.args[0], call.args[1], "`Object.hasOwn` of a value that is not a plain object")

export function mapGetRow(call: ReferenceCall): Value {
  const map = call.receiver
  if (!isMap(map)) throw new Undecided("`get` on a value that is not a map")
  call.run.keyed(map, call.args[0])
  if (!isNum(call.args[0])) call.run.defer(keyDepth(call.args[0]))
  return map.e.find(([key]) => keyEq(key, call.args[0]))?.[1]
}

export function mapCopyRow(call: ReferenceCall): Value {
  const src = call.args[0]
  if (!isMap(src)) throw new Undecided("`new Map` of a value that is not a map")
  return src
}

/** `JsMap.ownEntries`: the pairs in the carrier's order, which is [[OwnPropertyKeys]] order. */
function ownPairs(call: ReferenceCall, member: string): MapV["e"] {
  const o = call.args[0]
  if (!isMap(o)) throw new Undecided(`\`Object.${member}\` of a value that is not a plain object`)
  call.walk(o.e.length)
  call.run.keyed(o, undefined, true)
  return o.e
}

export const ownEntriesRow = (call: ReferenceCall): Value => arr(ownPairs(call, "entries").map(([k, v]) => arr([k, v])))

/** `Object.keys` and `Object.values` of a plain object: a list made of one part of each pair, so the pairs are gone through once more. */
export const partOfPairsRow = (member: "keys" | "values") => (call: ReferenceCall): Value => {
  const pairs = ownPairs(call, member)
  call.walk(pairs.length)
  return arr(pairs.map(([k, v]) => (member === "keys" ? k : v)))
}

/** The number an array-index name stands for (ECMA-262 §6.1.7, `JsMap.arrayIndex?`), or `undefined`. */
function arrayIndex(key: Value): number | undefined {
  return typeof key === "string" && /^(?:0|[1-9]\d{0,9})$/.test(key) && Number(key) <= 4294967294 ? Number(key) : undefined
}

/** `JsMap.fromEntries`: the map of the pairs, its array-index names first, ascending. */
export function fromEntriesRow(call: ReferenceCall): Value {
  const built = mapOfPairs(call, "`Object.fromEntries`")
  if (built.e.some(([k]) => typeof k !== "string")) throw new Undecided("`Object.fromEntries` of an entry whose key is not a string")
  const indices = built.e.filter(([k]) => arrayIndex(k) !== undefined).sort(([a], [b]) => arrayIndex(a)! - arrayIndex(b)!)
  // Each index is inserted before the first that is not below it, from the last on (`sortByIndex`).
  const names = built.e.flatMap(([k]) => arrayIndex(k) ?? [])
  const passed = names.reduce((n, x, i) => n + 1 + names.slice(i + 1).filter((y) => y < x).length, 0)
  call.run.spend(ENTRY_COST * (built.e.length + 2 * passed))
  return { k: "map", e: [...indices, ...built.e.filter(([k]) => arrayIndex(k) === undefined)], ...(built.seeded === undefined ? {} : { seeded: built.seeded }) }
}

export const mapOfEntriesRow: Answer = (call) => mapOfPairs(call, "`new Map`")

/** `JsMap.ofEntries(M)`: the pairs of the argument `set` in order into the empty map. `form`: the call, for a message. */
function mapOfPairs(call: ReferenceCall, form: string): MapV {
  const src = call.args[0]
  if (!isArr(src)) throw new Undecided(`${form} of a value that is not an array`)
  const entries: [Value, Value][] = []
  const seeding = new Seeds(call.run)
  for (const pair of src.a) {
    if (!isArr(pair) || pair.a.length !== 2) throw new Undecided(`${form} of an entry that is not a pair`)
    seeding.seeds(pair.a[0])
    const keys = entries.map(([k]) => k)
    const known = seeding.find(keys, pair.a[0])
    if (known >= 0) {
      // `set` of a key that is there compares it with every key once more.
      seeding.compared(pair.a[0], keys.length)
      entries[known] = [entries[known]![0], pair.a[1]]
    }
    else entries.push([canonicalKey(pair.a[0]), pair.a[1]])
  }
  return { k: "map", e: entries, seeded: seeding }
}
