export class C { readonly v: number; constructor(v: number) { this.v = v } }
export const read = (): number => new C(1).v
