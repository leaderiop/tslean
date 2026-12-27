/** T-P6-413: the module that declares the recursive types. */
export interface Name { readonly text: string }
export type M = { readonly _tag: "Eq"; readonly n: number; readonly name: Name } | { readonly _tag: "Not"; readonly m: M } | { readonly _tag: "All"; readonly ms: readonly M[]; readonly opts: { readonly deep: boolean } }
export interface Trace { readonly n: number; readonly children: readonly Trace[] }
export interface Other { readonly m: M; readonly name: Name }
export const depth = (m: M): number => m._tag === "Eq" ? m.n : m._tag === "Not" ? 1 + depth(m.m) : m.ms.reduce((a, x) => a + depth(x), 0)
export const total = (t: Trace): number => t.children.reduce((a, c) => a + total(c), t.n)
export const ofOther = (o: Other): number => depth(o.m) + o.name.text.length
export const both = (os: readonly Other[]): number => os.reduce((a, o) => a + ofOther(o), 0)
