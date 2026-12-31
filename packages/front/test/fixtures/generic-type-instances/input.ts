interface Box<T> { readonly held: T }
type Pair<T> = { readonly a: T; readonly b: T }
interface Chain<T> { readonly v: T; readonly next?: Chain<T> }

export const box = <T>(held: T): Box<T> => ({ held })
export const open = <T>(b: Box<T>): T => b.held
export const twice = <T>(v: T): Pair<T> => ({ a: v, b: v })
export const both = <T>(b: Box<T>): Pair<T> => ({ a: b.held, b: b.held })
export const nest = <T>(v: T): Box<Box<T>> => ({ held: { held: v } })
export const chain = <T>(v: T): Chain<T> => ({ v })

export function uses(d: Readonly<Record<string, number>>, m: ReadonlyMap<string, number>, k: ReadonlyMap<number, number>, s: ReadonlySet<number>, n: number): number {
  open(box(d))
  open(box(m))
  open(box(k))
  open(box(s))
  open(box(n))
  twice(d)
  twice(m)
  both(box(d))
  both(box(m))
  nest(d)
  nest(m)
  chain(d)
  chain(m)
  return n
}
