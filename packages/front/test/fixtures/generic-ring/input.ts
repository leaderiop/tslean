// A ring of three generics, one step of it through a `Map` value.
export interface RingA<T> {
  readonly value: T
  readonly b: RingB<T> | undefined
}
export interface RingB<T> {
  readonly c: ReadonlyMap<string, RingC<T>>
}
export interface RingC<T> {
  readonly a: RingA<T> | undefined
}
export const ringValue = (r: RingA<number>): number => r.value
