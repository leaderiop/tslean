// T-CHK-14: generic type declarations (class, interface, alias) with defaults. A generic class is refused whole (v0 scope), defaults or not;
// a generic interface or type alias maps by named instantiation at each use, its defaults applied (T-P6-13).
export class Box<T = number> {
  constructor(readonly v: T) {}
}
export const useBox = (): number => new Box(1).v
export interface Pair<A = string, B = A> {
  readonly a: A
  readonly b: B
}
export const usePair = (p: Pair): string => p.a
export type Duo<A, B = A> = {
  readonly x: A
  readonly y: B
}
export const useDuo = (d: Duo<number>): number => d.x + d.y
