export interface Fields {
  readonly required: number
  readonly eNumber?: number
  readonly uNumber?: number | undefined
}
export function read(x: Fields): number { return x.eNumber ?? x.uNumber ?? x.required }
export function inline(x: { readonly n?: number }): number { return x.n ?? 0 }
