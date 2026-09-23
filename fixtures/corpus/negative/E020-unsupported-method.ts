// expect-reject: E020
export const top = (xs: ReadonlyArray<number>): number | undefined => xs.filter((x) => x > 0).length
