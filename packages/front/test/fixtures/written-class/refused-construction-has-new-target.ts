class C { constructor() { String(new.target) } static make(): number { return 1 } }
export const read = (): number => C.make()
