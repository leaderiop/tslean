class C { static make(): number { return 1 } }
export default C
export const read = (): number => C.make()
