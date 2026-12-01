// T-P0-69: a table read as a member of a namespace object (ns.ts: `tb2.T_NS2`), the namespace never used as a value.
export const T_NS2: { a: number } = { a: 1 }
export const ns2Val = (n: number): number => T_NS2.a + n
