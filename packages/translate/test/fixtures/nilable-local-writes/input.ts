// T-P6-127: a write through `?.` to an owned local whose type holds a nil. A present value is updated; a nil stays the nil
// it is and the call, its arguments included, is skipped (ECMA-262 §13.3.9). `x?.slice()` is the owned local that is absent
// for a nil `x`; `const xs: T | null | undefined = …` narrows the local by its initialiser, `… as T | null | undefined`
// does not.

export type MaybeDate = Date | null | undefined

// The three probes of the task.
export function setTime(): number | undefined {
  const d: Date | undefined = new Date(0) as Date | undefined
  d?.setTime(4)
  return d?.getTime()
}
export function push(ys: number[]): number[] | undefined {
  const xs: number[] | undefined = [...ys] as number[] | undefined
  xs?.push(3)
  return xs
}
export function add(): Set<string> | null | undefined {
  const s: Set<string> | null | undefined = new Set<string>() as Set<string> | null | undefined
  s?.add("a")
  return s
}

// The local is nil when the argument is.
export function absentPush(x: number[] | undefined, n: number): number[] | undefined {
  const xs = x?.slice()
  xs?.push(n)
  return xs
}
export function absentFallible(x: number[] | undefined, n: number): number[] | undefined {
  const xs = x?.slice()
  xs?.splice(n, 1, 9)
  return xs
}
/** The argument throws, in the model, only when the local is present. */
export function lazy(x: number[] | undefined, ys: number[], n: number): number[] | undefined {
  const xs = x?.slice()
  xs?.push(ys.indexOf(n + 0.5))
  return xs
}
export function absentTaken(x: number[] | undefined): (number | undefined)[] {
  const xs = x?.slice()
  const last = xs?.pop()
  const first = xs?.shift()
  return [last, first, xs?.length]
}
export function absentBoth(x: number[] | null | undefined, n: number): number[] | null | undefined {
  const xs = x?.slice() as number[] | null | undefined
  xs?.push(n)
  xs?.unshift(n + 1)
  return xs
}
export function absentTakenBoth(x: number[] | null | undefined): (number | undefined)[] {
  const xs = x?.slice() as number[] | null | undefined
  const first = xs?.shift()
  const last = xs?.pop()
  return [last, first, xs?.length]
}
/** The checker narrowed `null` away: the local is still declared with both nils. */
export function narrowedToOne(x: number[] | null | undefined, n: number): number[] | null | undefined {
  const xs: number[] | null | undefined = x?.slice()
  xs?.push(n)
  xs?.push(n + 1)
  const last = xs?.pop()
  xs?.push(last ?? 0)
  return xs
}

// The checker narrowed every nil away, with and without `?.`.
export function narrowedChain(t: number): number {
  const d: Date | null | undefined = new Date(t)
  d?.setTime(t + 1)
  return d.getTime()
}
export function narrowedPlain(ys: number[], n: number): number[] | null | undefined {
  const xs: number[] | null | undefined = [...ys]
  xs.push(n)
  return xs
}
export function narrowedOneNil(ys: number[], n: number): number[] | undefined {
  const xs: number[] | undefined = [...ys]
  xs?.push(n)
  return xs
}

// Each other row: a fallible key, a value-typed `clear`, a setter with arguments, an argument that reads the local.
export function numberKey(k: number): boolean[] {
  const s = new Set<number>() as Set<number> | null | undefined
  s?.add(k)
  s?.add(k + 1)
  s?.delete(k)
  return [s?.has(k) ?? false, s?.has(k + 1) ?? false]
}
export function put(k: string): (number | undefined)[] {
  const m = new Map<string, number>() as Map<string, number> | null
  m?.set("a", 1)
  m?.set(k, 2)
  m?.delete("b")
  return [m?.get("a"), m?.get("b"), m?.size]
}
export function cleared(k: string): number | undefined {
  const m = new Map<string, number>() as Map<string, number> | null | undefined
  m?.set(k, 2)
  m?.clear()
  return m?.size
}
export function clearedSet(k: string): Set<string> | null {
  const s = new Set<string>() as Set<string> | null
  s?.add(k)
  s?.clear()
  return s
}
export function aliased(t: number, h: number): number | undefined {
  const d = new Date(t) as MaybeDate
  d?.setUTCHours(h, 30)
  return d?.getTime()
}
export function ownLength(ys: number[]): number[] | undefined {
  const xs = [...ys] as number[] | undefined
  xs?.push(xs.length)
  return xs
}
export function converted(ys: number[], s: string): (number | string)[] | null | undefined {
  const xs = [...ys] as (number | string)[] | null | undefined
  xs?.push(s)
  return xs
}

// The local is carried by a loop, and owned by a lambda.
export function looped(x: number[] | undefined, ys: number[]): number[] | undefined {
  const xs = x?.slice()
  for (const y of ys) {
    xs?.push(y + 1)
  }
  return xs
}
export function inLambda(ts: number[]): (number | undefined)[] {
  return ts.map((t) => {
    const d = new Date(t) as Date | null | undefined
    d?.setTime(t + 1)
    return d?.getTime()
  })
}

// The test gives these two the argument itself as the local, for the `null` no admitted initialiser has today.
export function nullBoth(x: number[] | null | undefined, n: number): number[] | null | undefined {
  const xs = x?.slice() as number[] | null | undefined
  xs?.push(n)
  xs?.splice(0, 1)
  const last = xs?.pop()
  xs?.push(last ?? 0, n)
  return xs
}
export function nullOne(x: number[] | null, n: number): number[] | null {
  const xs = [...(x ?? [])] as number[] | null
  xs?.push(n)
  xs?.push(n + 1)
  return xs
}
