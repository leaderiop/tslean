/** A claim about the key `m`, made in another module than the flow of it. */
export type LooseM = { readonly a: number; readonly m?: string | undefined }
export type TightM = { readonly a: number; readonly m?: string }
export function tightened(x: LooseM): TightM { return x as TightM }
