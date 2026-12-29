export interface Named { readonly name?: string | undefined; readonly size: number }
// What Node runs of `keys.ts`.
export const isNamed = (x: Named): boolean => "name" in x
/** Agrees with and without the key. */
export const nameOf = (x: Named): string => x.name ?? ""
