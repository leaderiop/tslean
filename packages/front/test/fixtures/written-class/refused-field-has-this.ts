class C { readonly v: number = 1; readonly w: number = this.v; static make(): number { return 1 } }
export const read = (): number => C.make()
