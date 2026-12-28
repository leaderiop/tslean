class C { static make(): number { return 1 } }
export class D extends (C) {}
export const read = (): number => C.make()
