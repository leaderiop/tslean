// No constant names a function: the constants keep their place first, in source order, then the functions callee-first.
export const A = 1
export const f = (n: number): number => n + A
export const B = 2
export const g = (n: number): number => f(n) + B
export const C: ReadonlyArray<number> = [A, B]
