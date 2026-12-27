/** T-P6-344: records with no tag, what reads the presence of their keys, and lists with values that are absent. */
export type U = { readonly a: number } | { readonly b: string }
export type Texts = readonly (string | undefined)[]
export type Holder = { readonly a: number; readonly b?: string | undefined }

export const text = (n: number): string | undefined => (n === 0 ? undefined : n === 1 ? "" : "xy")
export const texts = (n: number): Texts => [text(n), text(0), text(2)]
export const read = (u: U): number => ("b" in u ? u.b.length + 1 : 0)
export const readAll = (us: readonly U[]): number => us.reduce((sum, u) => sum * 5 + read(u), 1)
