export type Issue = { readonly code: "nested"; readonly error: Failure<number> } | { readonly code: "other" }
export class Failure<T> extends Error {
  readonly issues: readonly T[] = []
}
