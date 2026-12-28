class C { static make(): number { return 1 } }
export type T = typeof C
export const one = (c: C | null): number => 1
export const read = (): number => C.make()
