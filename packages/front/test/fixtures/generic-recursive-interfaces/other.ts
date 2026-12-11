// T-P0-31: a second module's recursive generic named like input.ts's `Chain`.
export interface Chain<T> {
  readonly item: T
  readonly link: Chain<T> | undefined
}

// A NON-generic recursive interface of another module: not an instantiation,
// so it keeps the T-P0-29 path (no declaration in the importing module).
export interface Link {
  readonly n: number
  readonly next: Link | undefined
}
