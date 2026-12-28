class C { readonly v: number; constructor(v: number) { this.v = v } next(): C { return new C(this.v) } static make(): number { return 1 } }
export const read = (): number => C.make()
