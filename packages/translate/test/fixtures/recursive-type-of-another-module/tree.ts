/** T-P6-413: a union of interfaces, an instantiation of a generic, a default export and an alias of an object type. */
export interface Role<T> { readonly id: T; readonly parents: readonly Role<T>[] }
export interface Uses { readonly r: Role<string> }
export const names = (r: Role<string>): number => r.id.length + r.parents.reduce((a, p) => a + names(p), 0)
export interface Leaf { readonly kind: "leaf"; readonly n: number }
export interface Fork { readonly kind: "node"; readonly l: Tree; readonly r: Tree }
export type Tree = Leaf | Fork
export const sum = (t: Tree): number => t.kind === "leaf" ? t.n : sum(t.l) + sum(t.r)
export default interface Dflt { readonly n: number; readonly next?: Dflt }
export type Alias = { readonly t: Tree; readonly tags: readonly { readonly a: number; readonly t: Tree }[] }
export const ofAliases = (xs: readonly Alias[]): number => xs.reduce((a, x) => a + sum(x.t) + x.tags.reduce((b, y) => b + sum(y.t) * y.a, 0), 0)
