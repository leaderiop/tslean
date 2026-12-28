export class C { static make(): number { return C.one() } static one(): number { return 1 } }
export const read = (): number => C.make()
