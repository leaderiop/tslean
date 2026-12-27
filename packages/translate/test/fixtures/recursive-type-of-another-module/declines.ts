/** T-P6-413: types that their module refuses. */
export interface MapTree { readonly n: number; readonly kids: ReadonlyMap<string, MapTree> }
export type BadU = { readonly k: "a"; readonly n: symbol } | { readonly k: "b"; readonly b: BadU }
export interface Bad { readonly b: Bad | null; readonly s: symbol }
export interface HoldsBad { readonly b: Bad }
export interface Plain { readonly s: symbol }
