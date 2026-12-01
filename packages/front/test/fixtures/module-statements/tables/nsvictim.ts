// T-P0-69: tables read through a namespace object in another module (ns.ts).
export const T_NS: { a: number } = { a: 1 }
export const nsVal = (n: number): number => T_NS.a + n
