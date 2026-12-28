export type T2 = { readonly k: "x"; readonly a: T1 | undefined } | { readonly k: "y" }
export type T1 = { readonly k: "x"; readonly m: ReadonlyMap<string, T1> } | { readonly k: "y" }
