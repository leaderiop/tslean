// `eval` reached as a property of the global object: code built at run time reaches everything.
export const S: { n: number } = { n: 1 }
export const readS = (k: number): number => S.n + k
globalThis.eval("1 + 1")
