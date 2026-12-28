class C { readonly v: number; constructor(v: number) { this.v = v } static make(): number { return 1 } }
class D { readonly n: number; constructor(n: number) { this.n = n } other(): C { return new C(this.n) } }
export const mk = (): D => new D(1)
export const read = (): number => C.make()
