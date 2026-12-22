/** T-P6-86: default values in destructuring declarations. Every exported function is evaluated by Node and by Lean on
 * the rows of `destructuring-defaults.test.ts`, extracted with `noUncheckedIndexedAccess` on (`tsconfig.json`) and off
 * (`unchecked/tsconfig.json`). Every array read has a default, so no name rests on a type the flag weakens. */

export interface Options {
  readonly k?: number
  readonly nil: number | null
  readonly both: number | null | undefined
  readonly text: string | undefined
}

export interface Nested {
  readonly q?: { readonly r: number }
  readonly l?: readonly number[]
}

export interface Both {
  readonly v: number | null | undefined
}

function boom(n: number): number {
  if (n > 0) throw n
  return n
}

/** A hole advances the index; the second default reads the name bound before it. */
export function arrayPattern(xs: readonly number[]): number {
  const [a = 1, b = a + 10, , c = 100] = xs
  return a * 10000 + b * 100 + c
}

/** An element that is `undefined` selects the default as a missing one does. */
export function undefinedElement(xs: readonly (number | undefined)[]): number {
  const [a = 5, b = 6] = xs
  return a * 10 + b
}

/** `null` never selects a default: `nil` is never `undefined`, `both` may be either. */
export function objectPattern(o: Options): string {
  const { k = 7, nil = 8, both: renamed = 9, text = "none" } = o
  return `${k} ${nil === null ? "null" : `${nil}`} ${renamed === null ? "null" : `${renamed}`} ${text}`
}

/** The default is evaluated only when it is selected: it throws `n` for a positive `n`. */
export function throwingDefault(xs: readonly number[], n: number): number {
  const [a = boom(n)] = xs
  return a
}

/** The defaults run left to right, each only when selected: the first selected one that throws is the one seen. */
export function throwOrder(xs: readonly (number | undefined)[], n: number, m: number): number {
  const [a = boom(n), b = boom(m)] = xs
  return a * 10 + b
}

/** As above over two nils: the throwing default is selected by `undefined`, not by `null`. */
export function throwingBoth(o: Both, n: number): number {
  const { v = boom(n) } = o
  return v ?? 77
}

export function nestedPatterns(o: Nested): number {
  const { q: { r } = { r: 4 }, l: [f = 3] = [] } = o
  return r * 10 + f
}

export function letPattern(xs: readonly number[]): number {
  let [a = 1, b = 2] = xs
  a = a + b
  b = b * 2
  return a * 100 + b
}

export function widened(xs: readonly number[]): number | null {
  const [a = null] = xs
  return a
}

/** A default that is itself `undefined`. */
export function undefinedDefault(xs: readonly number[], y: number | undefined): number {
  const [a = y] = xs
  return a ?? -1
}

export function deadDefault(t: readonly [number, number | null]): number {
  const [a = 5, b = 6] = t
  return a * 10 + (b ?? -1)
}

export function loopHead(xs: readonly number[]): number {
  let s = 0
  for (let [i = 0, n = 3] = xs; i < n; i++) s = s * 10 + i
  return s
}

/** The shape of tempo's `fromISO`: a group that did not participate is `undefined`. */
export function matchGroups(s: string): string {
  const m = s.match(/^(\d+)(?:-(\d+))?(?:T(\d*))?$/)
  if (m === null) return "no match"
  const [, y = "Y", d = "01", h = "00", past = "past"] = m
  return `${y}/${d}/${h}/${past}`
}
