class C { static make(): number { return 1 } }
export const named = (o: { readonly C: number }): number => o.C
export const read = (): number => C.make()
