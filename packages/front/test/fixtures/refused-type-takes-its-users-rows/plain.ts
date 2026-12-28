export interface Bad { readonly m: ReadonlyMap<string, Bad> }
export type Union = { readonly k: "x"; readonly b: Bad } | { readonly k: "y" }
export interface Plain { readonly b: Bad }
export type Alias = readonly Bad[]
