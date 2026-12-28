class C { static make(): number { return 1 } static self(): unknown { return C } }
export const read = (): number => C.make()
