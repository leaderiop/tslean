export class Lit { readonly tag: "lit" = "lit"; readonly n: number = 0 }
export class Neg { readonly tag: "neg" = "neg"; readonly of: Expr | null = null }
export type Expr = Lit | Neg
export class P { readonly k: "p" = "p"; readonly n: number = 0 }
export class Q { readonly k: "q" = "q" }
export interface Keeps { readonly e: P | Q; readonly in: Keeps | null }
