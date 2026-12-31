import type { Walk } from "@ts-lean/tsir"
import { BUILD_DEPTH, DIGIT_COST, NUMBER_KEY_COST, SORT_NUMBER_COST, SORT_PAIR_COST, SORT_TEXT_COST, SORT_UNIT_COST } from "../costs.ts"
import type { Answer, Calling, ReferenceCall } from "./call.ts"
import { int, toJsString } from "../numbers.ts"
import type { Num } from "../numbers.ts"
import type { Run } from "../run.ts"
import { fail, Undecided } from "../stops.ts"
import { arr, isArr, isNum, sharedPrefix, Thrown } from "../values.ts"
import type { Arr, Value } from "../values.ts"

/** The rows of `TsLean.Array`. */

// A `:idx` form is its plain form with the index passed to the callback: one builder, two rows.

export const mapRow = (withIndex: boolean): Calling => function* (call) {
  const out: Value[] = []
  yield* call.each(call.callback(), call.list(), BUILD_DEPTH, withIndex, (x) => [x], (r) => { out.push(r); return false })
  return arr(out)
}

export const filterRow = (withIndex: boolean): Calling => function* (call) {
  const out: Value[] = []
  yield* call.each(call.callback(), call.list(), BUILD_DEPTH, withIndex, (x) => [x], (r, x) => { if (call.run.test(r)) out.push(x); return false })
  const type = call.run.types.resolve(call.type)
  const list = type.k === "option" ? call.run.types.resolve(type.some) : type
  // A discarded `o?.xs.filter(p)` is no list.
  if (list.k === "array") for (const x of out) call.claimed(x, list.elem)
  return arr(out)
}

export const findRow = (withIndex: boolean): Calling => function* (call) {
  let found: Value = undefined
  yield* call.each(call.callback(), call.list(), 0, withIndex, (x) => [x], (r, x) => { if (call.run.test(r)) { found = call.claimed(x, call.type); return true } return false })
  return found
}

export const someRow = (withIndex: boolean): Calling => function* (call) {
  let hit = false
  yield* call.each(call.callback(), call.list(), 0, withIndex, (x) => [x], (r) => { if (call.run.test(r)) { hit = true; return true } return false })
  return hit
}

export const everyRow = (withIndex: boolean): Calling => function* (call) {
  let all = true
  yield* call.each(call.callback(), call.list(), 0, withIndex, (x) => [x], (r) => { if (!call.run.test(r)) { all = false; return true } return false })
  return all
}

export const reduceRow = (withIndex: boolean): Calling => function* (call) {
  let acc: Value = call.args[1]
  yield* call.each(call.callback(), call.list(), 0, withIndex, (x) => [acc, x], (r) => { acc = r; return false })
  return acc
}

/** `flat` (one level) and `concat`: an array contributes its members, any other value itself. */
export function spliced(run: Run, into: Value[], xs: readonly Value[]): Arr {
  for (const x of xs) {
    run.walk(into.length)
    if (isArr(x)) for (const member of x.a) into.push(member)
    else into.push(x)
  }
  return arr(into)
}

export function sliceRow(call: ReferenceCall): Value {
  const xs = call.list()
  call.run.sized(call.receiver as Arr)
  const bound = (v: Value | undefined, dflt: Num): bigint => {
    const n = v === undefined ? dflt : v
    if (!isNum(n)) throw new Undecided("a slice bound that is not a number")
    const len = BigInt(xs.length)
    switch (n.k) {
      case "int": return n.v < 0n ? (len + n.v > 0n ? len + n.v : 0n) : (n.v < len ? n.v : len)
      case "nan": return 0n
      case "frac": return fail("nonIntegral", `\`slice(<a non-integral number>)\` at ${call.where}`)
      case "pinf": return len
      case "ninf": return 0n
    }
  }
  const s = bound(call.args[0], int(0n))
  const t = bound(call.args[1], int(BigInt(xs.length)))
  call.run.walk(Number(t > s ? t : s))
  return arr(xs.slice(Number(s), Number(t > s ? t : s)))
}

export function arrayAtRow(call: ReferenceCall): Value {
  const xs = call.list()
  call.run.sized(call.receiver as Arr)
  call.run.walk(xs.length)
  const i = call.args[0]
  if (!isNum(i)) throw new Undecided("an `at` index that is not a number")
  switch (i.k) {
    case "int": {
      const j = i.v < 0n ? BigInt(xs.length) + i.v : i.v
      return j >= 0n && j < BigInt(xs.length) ? xs[Number(j)] : undefined
    }
    case "nan": return xs[0]
    case "frac": return fail("nonIntegral", `\`at(<a non-integral number>)\` at ${call.where}`)
    default: return undefined
  }
}

/** `includes` / `indexOf` of a number: the first index whose element is the `same` number, or `-1`. */
export function searchNumber(call: ReferenceCall, same: (y: Num, x: Num) => boolean): number {
  const x = call.args[0]
  if (!isNum(x)) throw new Undecided("a search for a value that is not a number")
  const xs = call.list()
  for (let i = 0; i < xs.length; i++) {
    const y = xs[i]
    if (!isNum(y)) throw new Undecided("a search over a list that is not of numbers")
    call.run.spend(NUMBER_KEY_COST)
    if (same(y, x)) return i
  }
  return -1
}

/** The order `keys` are read in when they are sorted, stably, and how often each pair of positions is compared: the merge sort of
 * `Array.lean` (`mergeSortWith`, which compares the other way round as well before it takes from the right; `stableSort`). */
function merged<K>(keys: readonly K[], le: (a: K, b: K) => boolean, compare: (a: K, b: K) => void, both: boolean): readonly number[] {
  const sort = (xs: readonly number[]): readonly number[] => {
    if (xs.length < 2) return xs
    const half = both ? Math.floor(xs.length / 2) : Math.ceil(xs.length / 2)
    const [left, right] = [sort(xs.slice(0, half)), sort(xs.slice(half))]
    const out: number[] = []
    let [i, j] = [0, 0]
    while (i < left.length && j < right.length) {
      const [a, b] = [keys[left[i]!]!, keys[right[j]!]!]
      compare(a, b)
      if (le(a, b)) out.push(left[i++]!)
      else {
        if (both) compare(b, a)
        out.push(right[j++]!)
      }
    }
    return [...out, ...left.slice(i), ...right.slice(j)]
  }
  return sort(keys.map((_, i) => i))
}

/** `sort()` / `toSorted()` (`sortDefault`, `sortDefaultStr`): by the text of each element, in code units. A list of one is never
 * compared; of two or more, each number is written, and one outside the model fails. */
export const sortDefaultRow: Answer = (call) => {
  const xs = call.list()
  call.walk(xs.length, BUILD_DEPTH)
  if (xs.length < 2) return arr(xs)
  const written = xs.map((x) => {
    if (typeof x === "string") {
      call.run.read(x)
      return x
    }
    if (isNum(x)) return toJsString(x, `\`${call.form.replace(/^Array\.|:.*$/g, "")}()\` at ${call.where}`)
    throw new Undecided(`\`${call.form}\` over a value that is neither a number nor a string`)
  })
  const texts = typeof xs[0] === "string"
  const compare = (a: string, b: string): void => {
    if (texts) call.run.reads(SORT_UNIT_COST * sharedPrefix(a, b))
    call.run.spend(texts ? SORT_TEXT_COST : SORT_NUMBER_COST + DIGIT_COST * (a.length + b.length))
  }
  return arr(merged(written, (a, b) => a <= b, compare, !texts).map((i) => xs[i]!))
}

/** `sort(compare)` / `toSorted(compare)` (`TsLean.Array.toSorted`): the comparator is called on every ordered pair, an element with
 * itself included, and its signs must be those of an order. */
export const sortCompareRow: Calling = function* (call) {
  const xs = call.list()
  if (xs.length < 2) return arr(xs)
  const f = call.callback()
  // A rest parameter takes the list of what is left of the two.
  const fixed = f.params.at(-1)?.rest === true ? f.params.length - 1 : undefined
  const handed = (pair: readonly Value[]): readonly Value[] => (fixed === undefined ? pair : [...pair.slice(0, fixed), arr(pair.slice(fixed))])
  const what = `\`${call.form.replace(/^Array\.|:.*$/g, "")}(compare)\` at ${call.where}`
  const listed = call.run.held()
  const signOf = function* (a: Value, b: Value): Walk<number> {
    call.run.spend(SORT_PAIR_COST + xs.length)
    let sign: Value
    try {
      sign = yield* call.run.call(f, handed([a, b]), call.fr, [listed, listed])
    } catch (error) {
      if (error instanceof Thrown) return fail("unsupported", `${what}, whose comparator throws`)
      throw error
    }
    if (!isNum(sign)) throw new Undecided(`\`${call.form}\` with a comparator that answers no number`)
    if (sign.k === "frac") return fail("nonIntegral", `${what}, whose comparator answers <a non-integral number>`)
    return sign.k === "pinf" ? 1 : sign.k === "ninf" ? -1 : sign.k === "nan" || sign.v === 0n ? 0 : sign.v > 0n ? 1 : -1
  }
  const signs: number[][] = []
  for (const a of xs) {
    const row: number[] = []
    for (const b of xs) row.push(yield* signOf(a, b))
    signs.push(row)
  }
  call.run.hold(listed)
  const order = merged(xs.map((_, i) => i), (i, j) => signs[i]![j]! <= 0, () => {}, false)
  // The rank of each element grows where the comparator puts one strictly before the next (`denseRanks`).
  const ranks: number[] = []
  order.forEach((i, at) => { ranks[i] = at === 0 ? 0 : ranks[order[at - 1]!]! + (signs[order[at - 1]!]![i]! < 0 ? 1 : 0) })
  if (!signs.every((row, i) => row.every((sign, j) => sign === Math.sign(ranks[i]! - ranks[j]!)))) {
    return fail("unsupported", `${what}, whose comparator is no consistent order of the elements`)
  }
  return arr(order.map((i) => xs[i]!))
}
