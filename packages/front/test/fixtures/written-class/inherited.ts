export class B { static make(): number { return 1 } }
export class C extends B {}
export const read = (): number => C.make()
