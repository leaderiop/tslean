class C { static make(): number { return 1 } }
class D extends C {}
export const read = (): number => D.make()
