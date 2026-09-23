// expect-reject: E020
export const total = (xs: ReadonlyArray<number>): number => xs.reduce((acc, x) => acc + x, 0)
