class C { readonly v: number; constructor(v: number) { this.v = v } static make(): number { return 1 } }
export const mk = (): { a: C } => ({ a: new C(1) })
export const read = (): number => C.make()
