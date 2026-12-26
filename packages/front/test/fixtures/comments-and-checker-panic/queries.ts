/** Places where the checker panics on the type of an empty array literal that is an empty tuple (T-P6-326). */
declare const pair: [string] | null
declare const flag: boolean

export const declared: [] = []
export const constant = [] as const
export const inUnion = pair ?? []
export const nested: [[], [number]] = [[], [1]]
export const field: { readonly none: [] } = { none: [] }
export const context = (flag ? ([] as const) : null) ?? []
export const sameContext = (0 as unknown as boolean, [] as const) || []
