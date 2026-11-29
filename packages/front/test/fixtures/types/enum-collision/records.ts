// T-CHK-26 (review finding 2): an interface named like a refused enum of
// another file (`enums.ts` `Shared`). Its `ids` entry survives the enum's
// refusal, so a record field of this type stays a ref to it.
export interface Shared {
  readonly v: number
}
export interface SharedHolder {
  readonly s: Shared
}
