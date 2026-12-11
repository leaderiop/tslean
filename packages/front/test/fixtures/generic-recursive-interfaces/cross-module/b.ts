// T-P0-31 review: the module that declares a recursive generic. Its own uses of `Chain<number>` map to the one
// declaration `t:…/b.ts#Chain__num`.
export interface Chain<T> {
  readonly value: T
  readonly next: Chain<T> | undefined
}

export const head = (c: Chain<number>): number => c.value

export const mk = (n: number): Chain<number> => ({ value: n, next: undefined })

export const second = (c: Chain<number>): number | undefined => c.next?.value
