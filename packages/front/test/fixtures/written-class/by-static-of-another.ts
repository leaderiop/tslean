class C { readonly v: number; constructor(v: number) { this.v = v } static make(): number { return 1 } }
export class D { static c(): C { return new C(1) } }
export const read = (): number => C.make()
