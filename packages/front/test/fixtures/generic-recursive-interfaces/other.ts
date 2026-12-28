// T-P0-31: a second module's recursive generic named like input.ts's `Chain`.
export interface Chain<T> {
  readonly item: T
  readonly link: Chain<T> | undefined
}

// A NON-generic recursive interface of another module: a use elsewhere refers
// to this declaration (T-P6-413).
export interface Link {
  readonly n: number
  readonly next: Link | undefined
}
