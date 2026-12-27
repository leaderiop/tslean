// T-P6-274: object literals with many conditional spreads, the way optional fields are given in ordinary code. Each conditional is
// emitted once; `n` picks the ones that are taken.

export interface Opts {
  readonly a: number
  readonly b?: number
  readonly c?: string
  readonly d: number | undefined
}
export interface Part {
  readonly b?: number
  readonly d?: number
}

export function checked(n: number): number {
  if (n < 0) throw new Error("negative")
  return n
}

/** 40 conditionals, no value of which can throw. */
export function pure40(n: number, p: boolean, q: boolean, r: boolean): Opts {
  return {
    a: n,
    d: 0,
    ...(p ? { b: 0 } : {}),
    ...(p || r ? { c: "s1" } : {}),
    ...(!p ? { a: 2, d: n } : {}),
    ...(q ? { d: undefined } : {}),
    ...(!r ? { b: 4 } : {}),
    ...(q && !r ? { c: "s5" } : {}),
    ...(r ? { a: 6, d: n } : {}),
    ...(!p && r ? { d: undefined } : {}),
    ...(!q ? { b: 8 } : {}),
    ...(p && q ? { c: "s9" } : {}),
    ...(q ? { a: 10, d: n } : {}),
    ...(!r ? { d: undefined } : {}),
    ...(q && !r ? { b: 12 } : {}),
    ...(r ? { c: "s13" } : {}),
    ...(!p && r ? { a: 14, d: n } : {}),
    ...(!q ? { d: undefined } : {}),
    ...(p && q ? { b: 16 } : {}),
    ...(p ? { c: "s17" } : {}),
    ...(p || r ? { a: 18, d: n } : {}),
    ...(!p ? { d: undefined } : {}),
    ...(r ? { b: 20 } : {}),
    ...(!p && r ? { c: "s21" } : {}),
    ...(!q ? { a: 22, d: n } : {}),
    ...(p && q ? { d: undefined } : {}),
    ...(p ? { b: 24 } : {}),
    ...(p || r ? { c: "s25" } : {}),
    ...(!p ? { a: 26, d: n } : {}),
    ...(q ? { d: undefined } : {}),
    ...(!r ? { b: 28 } : {}),
    ...(q && !r ? { c: "s29" } : {}),
    ...(p && q ? { a: 30, d: n } : {}),
    ...(p ? { d: undefined } : {}),
    ...(p || r ? { b: 32 } : {}),
    ...(!p ? { c: "s33" } : {}),
    ...(q ? { a: 34, d: n } : {}),
    ...(!r ? { d: undefined } : {}),
    ...(q && !r ? { b: 36 } : {}),
    ...(r ? { c: "s37" } : {}),
    ...(!p && r ? { a: 38, d: n } : {}),
    ...(!q ? { d: undefined } : {}),
  }
}

/** 40 conditionals, where a branch that is taken may throw and one that is not does not run. */
export function fallible40(n: number): Opts {
  return {
    a: n,
    d: 0,
    ...(n % 2 === 0 ? { b: checked(n - 0) } : {}),
    ...(n % 3 === 0 ? { c: "s1" } : {}),
    ...(n % 4 === 0 ? { a: checked(22 - n), d: n } : {}),
    ...(n % 5 === 0 ? { d: undefined } : {}),
    ...(n % 6 === 0 ? { b: checked(n - 4) } : {}),
    ...(n % 7 === 0 ? { c: "s5" } : {}),
    ...(n % 8 === 0 ? { a: checked(26 - n), d: n } : {}),
    ...(n % 9 === 0 ? { d: undefined } : {}),
    ...(n % 10 === 0 ? { b: checked(n - 8) } : {}),
    ...(n % 11 === 0 ? { c: "s9" } : {}),
    ...(n % 12 === 0 ? { a: checked(30 - n), d: n } : {}),
    ...(n % 13 === 0 ? { d: undefined } : {}),
    ...(n % 14 === 0 ? { b: checked(n - 12) } : {}),
    ...(n % 15 === 0 ? { c: "s13" } : {}),
    ...(n % 16 === 0 ? { a: checked(34 - n), d: n } : {}),
    ...(n % 17 === 0 ? { d: undefined } : {}),
    ...(n % 18 === 0 ? { b: checked(n - 16) } : {}),
    ...(n % 19 === 0 ? { c: "s17" } : {}),
    ...(n % 20 === 0 ? { a: checked(38 - n), d: n } : {}),
    ...(n % 21 === 0 ? { d: undefined } : {}),
    ...(n % 22 === 0 ? { b: checked(n - 20) } : {}),
    ...(n % 23 === 0 ? { c: "s21" } : {}),
    ...(n % 24 === 0 ? { a: checked(42 - n), d: n } : {}),
    ...(n % 25 === 0 ? { d: undefined } : {}),
    ...(n % 26 === 0 ? { b: checked(n - 24) } : {}),
    ...(n % 27 === 0 ? { c: "s25" } : {}),
    ...(n % 28 === 0 ? { a: checked(46 - n), d: n } : {}),
    ...(n % 29 === 0 ? { d: undefined } : {}),
    ...(n % 30 === 0 ? { b: checked(n - 28) } : {}),
    ...(n % 31 === 0 ? { c: "s29" } : {}),
    ...(n % 32 === 0 ? { a: checked(50 - n), d: n } : {}),
    ...(n % 33 === 0 ? { d: undefined } : {}),
    ...(n % 34 === 0 ? { b: checked(n - 32) } : {}),
    ...(n % 35 === 0 ? { c: "s33" } : {}),
    ...(n % 36 === 0 ? { a: checked(54 - n), d: n } : {}),
    ...(n % 37 === 0 ? { d: undefined } : {}),
    ...(n % 38 === 0 ? { b: checked(n - 36) } : {}),
    ...(n % 39 === 0 ? { c: "s37" } : {}),
    ...(n % 40 === 0 ? { a: checked(58 - n), d: n } : {}),
    ...(n % 41 === 0 ? { d: undefined } : {}),
  }
}

/** The last source that has a key gives it: both branches, a branch that keeps what came before, a conditional in a conditional, and a
 * spread of a record with optional fields in a branch. */
//@ exact p
//@ exact q
export function forms(a: boolean, b: boolean, c: boolean, d: boolean, e: boolean, f: boolean, p: Part, q: Part): Opts {
  return {
    d: 2,
    ...(a ? { b: 10 } : { b: 11 }),
    ...(b ? { ...p } : { ...q }),
    ...(c ? { c: "x", ...(d ? { b: 12, c: "y" } : {}) } : {}),
    ...(e ? { a: 3 } : { a: 4, d: undefined }),
    ...(f ? p : {}),
  }
}

/** A source after the conditionals gives the key whatever they gave. */
//@ exact p
export function overwritten(n: number, p: Part): Opts {
  return {
    ...(n > 1 ? { d: checked(n - 3) } : {}),
    ...(n > 2 ? { b: 1, ...p } : {}),
    ...(n > 3 ? { d: 3 } : {}),
    ...(n > 4 ? { c: "c" } : { c: "e" }),
    ...(n > 5 ? { a: 5, d: 5 } : { a: 6, d: 6 }),
  }
}

export type Shape =
  | { readonly _tag: "A"; readonly b?: number; readonly c?: string }
  | { readonly _tag: "B"; readonly z: number }

/** The record of a variant: its tag is no field of the Lean record. */
export function tagged(n: number): Shape {
  return {
    _tag: "A",
    ...(n > 1 ? { b: 1 } : {}),
    ...(n > 2 ? { b: 2 } : {}),
    ...(n > 3 ? { c: "c" } : {}),
    ...(n > 4 ? { b: checked(5 - n) } : {}),
  }
}

/** Few conditionals: a literal for each way through them, as before. */
export function few(n: number): Opts {
  return { a: n, d: 0, ...(n > 1 ? { b: 1 } : {}), ...(n > 2 ? { b: 2 } : {}), ...(n > 3 ? { c: "c" } : {}) }
}

/** A conditional gives the tag, which is then checked on each way through the literal. */
export function taggedByOne(n: number): Shape {
  return {
    ...(n > 0 ? { _tag: "A" as const, b: 9 } : { _tag: "A" as const }),
    ...(n > 1 ? { b: 1 } : {}),
    ...(n > 2 ? { b: 2 } : {}),
    ...(n > 3 ? { c: "c" } : {}),
  }
}

export type ShapeA = Extract<Shape, { readonly _tag: "A" }>

/** The same, where the tag is in a conditional in a conditional. */
export function taggedInside(n: number): Shape {
  return {
    ...(n > 0 ? { ...(n > 5 ? { _tag: "A" as const, b: 8 } : { _tag: "A" as const, b: 9 }) } : { ...(n > 4 ? { _tag: "A" as const } : { _tag: "A" as const, c: "d" }) }),
    ...(n > 1 ? { b: 1 } : {}),
    ...(n > 2 ? { b: 2 } : {}),
    ...(n > 3 ? { c: "c" } : {}),
  }
}

/** The same, where a record that is spread gives the tag. */
//@ exact v
//@ exact w
export function taggedBySpread(n: number, v: ShapeA, w: ShapeA): Shape {
  return {
    ...(n > 0 ? v : w),
    ...(n > 1 ? { b: 1 } : {}),
    ...(n > 2 ? { b: 2 } : {}),
    ...(n > 3 ? { c: "c" } : {}),
  }
}

/** A tag that only a cast says is compared with the one the type has. */
export function taggedByCast(tag: string, p: boolean, q: boolean): Shape {
  return {
    _tag: tag as "A",
    ...(p ? { b: 1 } : {}),
    ...(q ? { b: 2 } : {}),
    ...(p && q ? { c: "c" } : {}),
    ...(p || q ? { c: "e" } : {}),
  }
}

/** The lines of a branch are those of a conditional in it, those of the other branch, and beside a record that is spread. */
//@ exact v
export function inside(p: boolean, q: boolean, n: number, v: Part): Opts {
  return {
    a: 1,
    d: 2,
    ...(p ? { ...(q ? { b: checked(n) } : {}) } : {}),
    ...(q ? {} : { a: checked(n + 1) }),
    ...(p ? { c: "c" } : {}),
    ...(q ? { b: checked(n + 2), ...v } : {}),
  }
}

export interface Named {
  readonly a: number
  readonly c: string
}
export interface Bare {
  readonly a: number
}
const isNamed = (x: Bare): x is Named => x.a !== 0

/** A field that the spread record is only claimed to have, and that a later source replaces, is not read. */
//@ exact x
export function claimedThenGiven(x: Bare, p: boolean, q: boolean): Named {
  if (!isNamed(x)) return { a: 0, c: "none" }
  return {
    ...x,
    ...(p ? x : {}),
    ...(q ? { a: 1 } : {}),
    ...(p ? { a: 2 } : {}),
    ...(q ? { c: "q" } : { c: "p" }),
  }
}

/** A conditional may replace the tag by one that only a cast says. */
export function taggedLate(tag: string, p: boolean, q: boolean): Shape {
  return {
    _tag: "A",
    ...(p ? { ...(q ? { _tag: tag as "A" } : {}) } : {}),
    ...(p ? { b: 1 } : {}),
    ...(q ? { b: 2 } : {}),
    ...(p ? { c: "c" } : {}),
  }
}
