class C { static make(): number { return 1 } }
class D extends C {}
class E extends D {}
export { E }
export const read = (): number => C.make()
