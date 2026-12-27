import type { I } from "./a.ts"
export class C { readonly n: number; readonly i: I | null; constructor(n: number, i: I | null) { this.n = n; this.i = i } }
export const mk = (n: number): I => ({ n, c: new C(n, null) })
export const mks = (n: number): readonly I[] => [mk(n), mk(1)]
export const nest = (n: number): C => new C(n, mk(n))
