// T-P1-21 probes: `includes`/`indexOf` over numbers with erased fractional
// values, and a `Set` of numbers. Node results are recorded in
// packages/translate/test/frac-search.test.ts.
export const incFrac = (): boolean => [0.5].includes(0.7)
export const idxFrac = (): number => [0.5].indexOf(0.7)
export const incFracArg = (xs: number[], x: number): boolean => xs.includes(x)
export const idxFracArg = (xs: number[], x: number): number => xs.indexOf(x)
export const setNums = (a: number, b: number): number[] => [...new Set([a, b])]
export const setOne = (a: number): number[] => [...new Set([a])]
