// T-P0-31: a second module's recursive generic named like input.ts's `Chain`.
export interface Chain<T> {
  readonly item: T
  readonly link: Chain<T> | undefined
}
