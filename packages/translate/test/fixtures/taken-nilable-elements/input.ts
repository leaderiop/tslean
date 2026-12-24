// T-P6-138: `const x = xs.pop()` and `shift()` on an owned local whose elements may be nil. JavaScript hands out the
// element itself: an element `undefined` and an empty array are one value, `null` is another.
type Maybe = number | undefined
type OrNull = string | null

interface Item {
  readonly n: number
}

export function popUndef(ys: (number | undefined)[]): number | undefined {
  const xs = [...ys]
  const x = xs.pop()
  return x
}

export function shiftUndef(ys: (number | undefined)[]): number | undefined {
  const xs = [...ys]
  const x = xs.shift()
  return x
}

export function popNull(ys: (number | null)[]): number | null | undefined {
  const xs = [...ys]
  const x = xs.pop()
  return x
}

export function shiftNull(ys: (number | null)[]): number | null | undefined {
  const xs = [...ys]
  const x = xs.shift()
  return x
}

export function popBoth(ys: (number | null | undefined)[]): number | null | undefined {
  const xs = [...ys]
  const x = xs.pop()
  return x
}

export function shiftBoth(ys: (number | null | undefined)[]): number | null | undefined {
  const xs = [...ys]
  const x = xs.shift()
  return x
}

// The local itself through `?.` (T-P6-127): a local that is absent hands out `undefined`.
export function chainUndef(ys: (number | undefined)[]): number | undefined {
  const xs = [...ys] as (number | undefined)[] | undefined
  const x = xs?.pop()
  return x
}

export function chainNull(ys: (number | null)[] | undefined): number | null | undefined {
  const xs = ys?.slice()
  const x = xs?.shift()
  return x
}

export function chainBoth(ys: (number | null | undefined)[] | null | undefined): number | null | undefined {
  const xs = ys?.slice() as (number | null | undefined)[] | null | undefined
  const x = xs?.pop()
  return x
}

// Named element types.
export function aliasUndef(ys: Maybe[]): Maybe {
  const xs = [...ys]
  const x = xs.pop()
  return x
}

export function aliasNull(ys: OrNull[]): string {
  const xs = [...ys]
  const x = xs.shift()
  return x === undefined ? "empty" : x === null ? "null" : x
}

// The element is taken out of the array too, and is read where the checker narrowed it.
export function record(ys: (Item | null)[]): number {
  const xs = [...ys]
  const x = xs.pop()
  const y = xs.shift()
  return (x === null ? 100 : x === undefined ? 200 : x.n) + (y?.n ?? 1000) + xs.length
}

// Elements that are only ever `undefined`: the element taken is `undefined`, there or not.
export function onlyUndef(ys: undefined[]): number {
  const xs = [...ys]
  const x = xs.pop()
  return x === undefined ? xs.length : -1
}

// The builder of a lambda's own frame.
export function inLambda(yss: (number | null)[][]): (number | null | undefined)[] {
  return yss.map((ys) => {
    const xs = [...ys]
    const x = xs.pop()
    return x
  })
}

// A declared type that is wider than the element's: the element is converted, the builder's update is not.
export function widenedPlain(ys: number[]): number | null | undefined {
  const xs = [...ys]
  const x: number | null | undefined = xs.shift()
  xs.push(7)
  return xs.length === 1 ? x : xs[0]
}

export function widened(ys: (number | undefined)[]): number | null | undefined {
  const xs = [...ys]
  const x: number | null | undefined = xs.pop()
  return x
}

// Control: elements that are never nil.
export function plain(ys: number[]): number | undefined {
  const xs = [...ys]
  const x = xs.pop()
  return x
}
