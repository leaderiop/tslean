class A { static one(): number { return 1 } }
class C extends A { static make(): number { return 1 } static self(): number { return super.one() } }
export const read = (): number => C.make()
