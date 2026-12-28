export type T2 = { readonly k: "x"; readonly f0: () => T3; readonly f1: T0 | null } | { readonly k: "y" }
export type T3 = { readonly k: "x"; readonly a: T2 | undefined } | { readonly k: "y" }
export interface T0 { readonly f1: T2 | undefined }
