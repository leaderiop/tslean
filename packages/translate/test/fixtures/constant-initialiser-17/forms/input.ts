type Fn = (n: number) => number
type Point = { readonly x: number; readonly y: number }
type Box = { readonly label: string; readonly tags: ReadonlyArray<string>; readonly n?: number }
type Shape = { readonly kind: "c"; readonly r: number } | { readonly kind: "s"; readonly w: number }

export const inc = (n: number): number => n + 1
export const apply = (f: Fn, n: number): number => f(n)
export function dbl(n: number): number {
  return n * 2
}
export function half(n: number): number {
  return n / 2
}
export function mulBig(a: number, b: number): number {
  return a * b
}
export function safeDiv(a: number, b: number): number {
  return b === 0 ? 0 : a / b
}
export function sumList(xs: ReadonlyArray<number>): number {
  let total = 0
  for (const x of xs) {
    total = total + x
  }
  return total
}
export function firstAbove(xs: ReadonlyArray<number>, floor: number): number {
  for (const x of xs) {
    if (x > floor) {
      return x
    }
  }
  return -1
}
export function countEvens(xs: ReadonlyArray<number>): number {
  let n = 0
  for (const x of xs) {
    if (x % 2 !== 0) {
      continue
    }
    n = n + 1
  }
  return n
}
export function upTo(xs: ReadonlyArray<number>, stop: number): number {
  let total = 0
  for (const x of xs) {
    if (x === stop) {
      break
    }
    total = total + x
  }
  return total
}
export function nested(xs: ReadonlyArray<number>): number {
  let total = 0
  for (const x of xs) {
    for (const y of xs) {
      total = total + x * y
    }
  }
  return total
}
export function labelled(xs: ReadonlyArray<number>): number {
  let total = 0
  outer: for (const x of xs) {
    for (const y of xs) {
      if (y > 2) {
        continue outer
      }
      total = total + x * y
    }
  }
  return total
}
export function pick(n: number): string {
  switch (n) {
    case 1:
      return "one"
    case 2:
      return "two"
    default:
      return "many"
  }
}
export function grade(n: number): number {
  switch (n) {
    case 1:
    case 2:
      return n * 10
    case 3:
      return n / 2
    default:
      return 0
  }
}
export function guarded(n: number): number {
  try {
    return n + 1
  } catch (e) {
    return 0
  }
}
export function area(s: Shape): number {
  return s.kind === "c" ? s.r * s.r * 3 : s.w * s.w
}
export function maybe(on: boolean, n: number): number | undefined {
  return on ? n : undefined
}
export function label(n: number): string {
  return "n=" + n
}
export function tpl(n: number): string {
  return `${n}!`
}
export function offset(p: Point, k: number): Point {
  return { ...p, x: p.x + k }
}
export function lastOf(xs: ReadonlyArray<number>): number | undefined {
  return xs.at(-1)
}

// ---- calls
export const CALLED: number = dbl(21)
export const APPLIED: number = apply(inc, 41)
export const APPLIED_LAMBDA: number = apply((n) => n * 3, 7)
export const CHAINED: number = dbl(CALLED) + 1
export const SAFE_ZERO: number = safeDiv(7, 0)
export const SAFE_FRAC: number = safeDiv(7, 2)
export const HALF_OK: number = half(8)
export const HALF_FRAC: number = half(7)
export const HALF_THEN_ADD: number = half(7) + 1
export const HALF_OK_THEN_ADD: number = half(8) + 1
export const BIG_PRODUCT: number = mulBig(3037000500, 3037000500)
export const SMALL_PRODUCT: number = mulBig(3037000499, 3037000499)
export const PRODUCT_CHAIN: number = mulBig(mulBig(1000000, 1000000), 10)
// ---- constants reading constants
export const BASE: number = 1 / 2
export const BASE_PLUS: number = BASE + 1
export const BASE_PLUS_PLUS: number = BASE_PLUS + 1
export const ONE: number = 2 / 2
export const ONE_PLUS: number = ONE + 1
// ---- strings
export const LABEL: string = label(5)
export const LABEL_FRAC: string = label(0.5)
export const TPL: string = tpl(3)
export const TPL_FRAC: string = tpl(1 / 2)
export const TPL_HALF_OK: string = tpl(4 / 2)
export const CONCAT_BIG: string = "n" + 9007199254740992
export const CONCAT_SAFE: string = "n" + 9007199254740991
// ---- arrays
export const MAPPED: ReadonlyArray<number> = [1, 2, 3].map((x) => x * 2)
export const MAPPED_FRAC: ReadonlyArray<number> = [0.5, 1].map((x) => x * 2)
export const MAPPED_IDX: ReadonlyArray<number> = [5, 6, 7].map((x, i) => x + i)
export const FILTERED: ReadonlyArray<number> = [1, 2, 3, 4].filter((x) => x > 2)
export const FILTERED_FRAC: ReadonlyArray<number> = [0.5, 1].filter((x) => x > 0)
export const REDUCED: number = [1, 2, 3].reduce((a, b) => a + b, 0)
export const REDUCED_FRAC: number = [1, 2].reduce((a, b) => a + b / 2, 0)
export const SOME_YES: boolean = [1, 2, 3].some((x) => x > 2)
export const EVERY_NO: boolean = [1, 2, 3].every((x) => x > 2)
export const FOUND: number | undefined = [1, 2, 3].find((x) => x > 1)
export const NOT_FOUND: number | undefined = [1, 2, 3].find((x) => x > 5)
export const AT_LAST: number | undefined = [1, 2, 3].at(-1)
export const AT_FRAC: number | undefined = [1, 2, 3].at(0.5)
export const AT_OUT: number | undefined = [1, 2, 3].at(10)
export const SLICED: ReadonlyArray<number> = [1, 2, 3, 4].slice(1, 3)
export const SLICED_FRAC: ReadonlyArray<number> = [1, 2, 3, 4].slice(0.5, 3)
export const CONCATED: ReadonlyArray<number> = [1, 2].concat([3])
export const FLATTENED: ReadonlyArray<number> = [[1], [2, 3]].flat()
export const INCLUDES_YES: boolean = [1, 2, 3].includes(2)
export const INCLUDES_FRAC_HIT: boolean = [0.5, 1].includes(1)
export const INCLUDES_FRAC_BOTH: boolean = [0.5, 1].includes(0.5)
export const INCLUDES_FRAC_ONE: boolean = [1, 2].includes(0.5)
export const INDEX_OF: number = [4, 5, 6].indexOf(6)
export const INDEX_OF_FRAC: number = [0.5, 6].indexOf(0.7)
export const LENGTH: number = [1, 2, 3].length
export const SPREAD: ReadonlyArray<number> = [...[1, 2], 3]
export const FIRST: number = [1, 2, 3][0]!
export const OUT_OF_RANGE: number = [1, 2, 3][7]!
export const OPT_INDEX: number | undefined = [1, 2, 3][7]
// ---- callees with loops
export const SUM_LIST: number = sumList([1, 2, 3])
export const SUM_LIST_FRAC: number = sumList([1, 0.5])
export const SUM_SET: number = sumList([...new Set([1, 2, 2])])
export const FIRST_ABOVE: number = firstAbove([1, 2, 3], 1)
export const FIRST_ABOVE_NONE: number = firstAbove([1, 2, 3], 5)
export const FIRST_ABOVE_FRAC: number = firstAbove([1, 2, 3], 0.5)
export const EVENS: number = countEvens([1, 2, 3, 4])
export const EVENS_FRAC: number = countEvens([1.5, 2])
export const UP_TO: number = upTo([1, 2, 3, 4], 3)
export const NESTED: number = nested([1, 2, 3])
export const LABELLED: number = labelled([1, 2, 3])
export const PICK_ONE: string = pick(1)
export const PICK_FRAC: string = pick(0.5)
export const PICK_MANY: string = pick(9)
export const GRADE_3: number = grade(3)
export const GRADE_2: number = grade(2)
export const GUARDED: number = guarded(1)
export const GUARDED_FRAC: number = guarded(0.5) + 1
// ---- records
export const ORIGIN: Point = { x: 1, y: 2 }
export const MOVED: Point = offset(ORIGIN, 3)
export const MOVED_FRAC: Point = offset(ORIGIN, 0.5)
export const MOVED_CHAIN: Point = offset(offset(ORIGIN, 1), 0.5)
export const BOX: Box = { label: "b", tags: ["x", "y"] }
export const BOX_N: Box = { label: "b", tags: [], n: 3 }
export const BOX_N_USE: number = (BOX_N.n ?? 0) + 1
export const BOX_NONE_USE: number = (BOX.n ?? 0.5) + 1
export const CIRCLE: number = area({ kind: "c", r: 2 })
export const SQUARE: number = area({ kind: "s", w: 0.5 })
export const SUM_POINT: number = ORIGIN.x + ORIGIN.y
// ---- optionals
export const SOME: number | undefined = maybe(true, 9)
export const NONE: number | undefined = maybe(false, 9)
export const NONE_BANG: number = maybe(false, 9)!
export const SOME_BANG: number = maybe(true, 9)!
export const LAST_OF: number | undefined = lastOf([1, 2, 3])
export const NULLISH: number = maybe(false, 1) ?? 7
export const NULLISH_FRAC: number = (maybe(false, 1) ?? 0.5) + 1
export const OR_TAKEN: number = 0 || 5
export const OR_NAN: number = NaN || 3
export const AND_TAKEN: number = 2 && 5
export const COND_LAZY: number = true ? 1 : 0.5 + 1
export const COND_TAKEN: number = false ? 1 : 0.5 + 1
export const COND_FRAC: number = (1 > 0 ? 0.5 : 2) + 1
// ---- sets and maps
export const SET_INTS: ReadonlySet<number> = new Set([1, 2, 2])
export const SET_ONE_FRAC: ReadonlySet<number> = new Set([0.5])
export const SET_TWO_FRAC: ReadonlySet<number> = new Set([0.5, 0.7])
export const SET_STR: ReadonlySet<string> = new Set(["a", "b", "a"])
export const SET_HAS: boolean = new Set([1, 2]).has(2)
export const SET_HAS_FRAC: boolean = new Set([0.5]).has(0.7)
export const SET_HAS_MISS: boolean = new Set([1, 2]).has(0.5)
export const MAP_STR: ReadonlyMap<string, number> = new Map([["a", 1], ["b", 2]])
export const MAP_FRAC_KEYS: ReadonlyMap<number, number> = new Map([[0.5, 1], [0.7, 2]])
// ---- sorting (a merge sort Lean may not reduce)
export const SORTED_DEFAULT: ReadonlyArray<number> = [3, 1, 2].sort()
export const SORTED_CMP: ReadonlyArray<number> = [3, 1, 2].sort((a, b) => a - b)
