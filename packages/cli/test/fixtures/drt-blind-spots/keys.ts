export interface Named { readonly name?: string | undefined; readonly size: number }
/** What the model says: a key that holds `undefined` is not there. */
export const isNamed = (x: Named): boolean => x.name !== undefined
/** Agrees with and without the key. */
export const nameOf = (x: Named): string => x.name ?? ""
