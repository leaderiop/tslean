class C { static make(): number { return 1 } }
export const inner = (): any => { class D extends C {} return D }
export const read = (): number => C.make()
