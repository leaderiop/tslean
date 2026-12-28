/** T-P6-458: recursive types that several modules declare alike. */
export interface Lit { readonly k: "l"; readonly n: number }
/** The union has no name here: each module that names it declares it. */
export interface Neg { readonly k: "g"; readonly of: Lit | Neg }
