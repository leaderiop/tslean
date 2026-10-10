// T-CHK-14: generic type declarations (class, interface) with defaults. The lowering admits no generic type declaration (v0 scope), defaults or not.
export class Box<T = number> {
  constructor(readonly v: T) {}
}
export const useBox = (): number => new Box(1).v
export interface Pair<A = string, B = A> {
  readonly a: A
  readonly b: B
}
export const usePair = (p: Pair): string => p.a
