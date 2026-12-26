/** Two unions at a field of one name, and a third with the members of the first. */
export type A = { readonly body: { readonly k: "p"; readonly n: number } | { readonly k: "q" } }
export type B = { readonly body: { readonly k: "p"; readonly t: string } | { readonly k: "q" } }
export type C = { readonly other: { readonly k: "p"; readonly n: number } | { readonly k: "q" } }
export const a = (x: A): number => (x.body.k === "q" ? 0 : x.body.n)
export const b = (x: B): string => (x.body.k === "q" ? "" : x.body.t)
export const c = (x: C): number => a({ body: x.other })
