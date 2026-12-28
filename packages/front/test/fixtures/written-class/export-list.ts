class C { static make(): number { return 1 } }
export { C as Other }
export const read = (): number => C.make()
