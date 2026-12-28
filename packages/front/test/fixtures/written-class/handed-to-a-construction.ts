class C { static make(): number { return 1 } }
export class Holder { readonly c: unknown; constructor(c: unknown) { this.c = c } }
export const hold = (): Holder => new Holder(C)
export const read = (): number => C.make()
