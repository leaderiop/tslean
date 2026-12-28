export class C { static make(): number { return 1 } }
export const evil = (p: { make: () => number }): void => { p.make = () => 2 }
export const read = (): number => C.make()
