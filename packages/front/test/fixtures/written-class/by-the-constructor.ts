export class C { readonly v: number; constructor(v: number) { this.v = C.id(v) } static id(n: number): number { return n } }
export const read = (): number => new C(1).v
