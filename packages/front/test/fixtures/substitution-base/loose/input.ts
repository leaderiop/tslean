// T-P6-65: with `exactOptionalPropertyTypes` off, the key presence of a value whose type is a substitution over a union with an optional property.
export type Shape = { readonly t: "a"; readonly n?: number } | { readonly t: "b"; readonly m: number }
export function make(): NoInfer<Shape> {
  return { t: "b", m: 1 }
}
/** Refused TSL-E246: `n` may be present with the value `undefined`. */
export function keysOf(): readonly string[] {
  return Object.keys(make())
}
