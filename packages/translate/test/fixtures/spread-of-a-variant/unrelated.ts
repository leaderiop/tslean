// Nothing imports this file, and it says nothing about the types of input.ts (T-P6-341).
export type Unrelated = { readonly _tag: "A"; readonly v: string } | { readonly _tag: "q" }
