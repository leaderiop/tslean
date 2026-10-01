// The Function constructor reached without calling the name `Function`: code built at run time reaches everything.
export const S: { n: number } = { n: 1 }
export const readS = (k: number): number => S.n + k
export const built = Reflect.construct(Function, ["return 1"]) as () => number
