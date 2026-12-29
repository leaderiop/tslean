// T-P6-610: functions that take a function. `callbacks.node.ts` has the defects that each comment names.

export interface Item {
  readonly name: string
  readonly size: number
}
export interface Counter {
  count: number
}

/** Both sides agree on these. */
export const twice = (f: (x: number) => number, x: number): number => f(f(x))
export const named = (items: readonly Item[], f: (item: Item) => string): readonly string[] => items.map((item) => f(item))
export const once = (f: () => string): string => f()
export const perhaps = (x: number, f?: (x: number) => number): number => (f === undefined ? x : f(x))
export const both = (f: (a: boolean, b: string) => Item, b: string): readonly Item[] => [f(true, b), f(false, b)]
export const ofList = (xs: readonly number[], f: (xs: readonly number[]) => boolean): boolean => !f(xs)
export class Scale {
  readonly by: (x: number) => number
  readonly base: number
  constructor(base: number, by: (x: number) => number) {
    this.base = base
    this.by = by
  }
  apply(f: (x: number, y: number) => number): number {
    return f(this.base, 1)
  }
}
export class Step {
  readonly base: number
  constructor(base: number) {
    this.base = base
  }
  apply(f: (x: number) => number): number {
    return f(this.base)
  }
}

/** Node hands the arguments the wrong way round. */
export const joined = (f: (a: string, b: string) => string, a: string, b: string): string => f(a, b)
/** Node hands the function to `map`, which gives it the place and the list too. */
export const mapped = (xs: readonly number[], f: (x: number) => string): readonly string[] => xs.map((x) => f(x))
/** Node looks at what comes back from a function that gives nothing. */
export const given = (f: (x: number) => void, x: number): boolean => {
  f(x)
  return true
}
/** The report assumes that the function does not write what it is given; one that does shows here. */
export const after = (f: (c: Counter) => boolean, count: number): number => {
  const c: Counter = { count }
  const kept = f(c)
  return kept ? c.count : 0
}
/** Through a function of its own: the entry stands at `after`. */
export const through = (f: (c: Counter) => boolean, count: number): number => after(f, count)
