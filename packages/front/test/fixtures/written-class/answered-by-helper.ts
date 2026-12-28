class C { readonly v: number; constructor(v: number) { this.v = v } static make(): number { return 1 } }
const helper = (): C => new C(1)
export const mk = (): C => helper()
export const read = (): number => C.make()
