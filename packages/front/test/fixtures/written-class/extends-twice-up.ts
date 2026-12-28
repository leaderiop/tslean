export class A { static make(): number { return 3 } }
class B extends A {}
class C extends B { static make(): number { return 1 } }
export const read = (): number => C.make()
