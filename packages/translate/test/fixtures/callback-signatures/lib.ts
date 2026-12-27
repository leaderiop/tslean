export const far: (a: number) => number = (...a: readonly number[]) => a.length
export const farDefault: (a: number) => number = (a: number, i = 10) => a + i
