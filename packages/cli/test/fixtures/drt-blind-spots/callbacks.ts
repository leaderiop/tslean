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
/** A record whose first field may be absent: the table goes by the other. */
export interface Sized {
  readonly at?: number
  readonly size: number
}
export const sizes = (items: readonly Sized[], f: (item: Sized) => string): readonly string[] => items.map((item) => f(item))
/** One function takes any number of arguments, and gets more than one; the other is never given more than it shows. */
export const mixed = (f: (x: number) => number, g: (x: number, ...more: readonly number[]) => number, x: number): number => f(x) - g(x, 1, 2)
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
/** The function goes to `map` in Node and in the model: the report assumes that it reads no argument past the one that its type shows. */
export const passed = (xs: readonly number[], f: (x: number) => string): readonly string[] => xs.map(f)
export const afterList = (f: (xs: number[]) => boolean, x: number): number => {
  const xs = [x]
  const kept = f(xs)
  return kept ? xs.length : 0
}
/** Through a function of its own: the entry stands at `after`. */
export const through = (f: (c: Counter) => boolean, count: number): number => after(f, count)

// Each gives the function something else in Node.
export interface Boxed {
  readonly item: Item
}
/** The second argument. */
export const second = (f: (a: string, b: string) => string, a: string, b: string): string => f(a, b)
/** The place in a list. */
export const place = (xs: readonly number[], f: (x: number, i: number) => string): readonly string[] => xs.map((x, i) => f(x, i))
/** The second field. */
export const otherField = (f: (item: Item) => string, item: Item): string => f(item)
/** The contents of a list. */
export const list = (f: (xs: readonly number[]) => string, xs: readonly number[]): string => f(xs)
/** The order of a list. */
export const order = (f: (xs: readonly number[]) => string, xs: readonly number[]): string => f(xs)
/** A number beside the right one. */
export const shifted = (f: (x: number) => number, x: number): number => f(x)
/** The same in a list, where the answer is a boolean. */
export const listed = (xs: readonly number[], f: (x: number) => boolean): readonly number[] => xs.filter((x) => f(x))
/** A field that may be absent is lost. */
export const optional = (f: (item: Sized) => string, item: Sized): string => f(item)
/** A field of an inner record. */
export const inner = (f: (box: Boxed) => string, box: Boxed): string => f(box)
/** The arguments of a function that takes any number of them. */
export const restOf = (f: (...xs: readonly number[]) => string, a: number, b: number): string => f(a, b)
/** One of two texts, for the other. */
export const sorted = (f: (d: "asc" | "desc") => string, d: "asc" | "desc"): string => f(d)
/** One of two numbers, for the other. */
export const orTwo = (f: (x: number) => string, x: number): string => f(x > 1 ? 2 : 0)

// Node does something else, and the function cannot tell: both sides agree.
/** The sign of zero, which the model has not. */
export const zero = (f: (x: number) => string, x: number): string => f(x)
/** The order of the keys, which the model has not. */
export const turned = (f: (item: Item) => string, item: Item): string => f(item)
/** A property more than the type shows. */
export const wider = (f: (item: Item) => string, item: Item): string => f(item)

// No case can show the difference, and the report says so beside each.
/** How often the function is called. */
export const calledTwice = (f: (x: number) => number, x: number): number => f(x) + f(x)
/** What a function that gives nothing gets. */
export const voidGets = (f: (x: number) => void, x: number): number => {
  f(x)
  return x
}
/** A function that throws. */
export const throwing = (f: (x: number) => number, x: number): number => {
  try {
    return f(x)
  } catch {
    return 0
  }
}

/** What a function gives decides what the constructor keeps: the report assumes that it writes nothing, and `value` rests on that too. */
export class Made {
  readonly v: number
  constructor(f: (c: Counter) => number, n: number) {
    const c: Counter = { count: n }
    const a = f(c)
    this.v = a > 0 ? c.count : 0
  }
  get value(): number {
    return this.v
  }
}
