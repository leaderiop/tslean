export class C { readonly v: number; constructor(v: number) { this.v = v } get g(): number { return this.v } }
export const read = (): number => new C(1).g
