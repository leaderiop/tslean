class C { readonly v: number; constructor(v: number) { this.v = v } static make(): number { return 1 } }
export const give = (f: (c: C) => number): number => f(new C(1))
export const read = (): number => C.make()
