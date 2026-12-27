// Nothing imports this file, and it says nothing about the types of the other files (T-P6-279).
export type Unrelated = { readonly k: "a"; readonly n: string } | { readonly k: "q" }
