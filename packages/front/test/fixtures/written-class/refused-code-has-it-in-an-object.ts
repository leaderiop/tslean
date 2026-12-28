class C { static make(): number { return 1 } }
export const get = (): any => ({ C })
export const read = (): number => C.make()
