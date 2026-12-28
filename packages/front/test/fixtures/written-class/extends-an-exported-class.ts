export class B { static make(): number { return 2 } }
class C extends B { static make(): number { return 1 } }
export const read = (): number => C.make()
