// The Function constructor reached as a function's `constructor`: code built at run time reaches everything.
export const S: { n: number } = { n: 1 }
export const readS = (k: number): number => S.n + k
const f = (): number => 0
f.constructor("return 1")
