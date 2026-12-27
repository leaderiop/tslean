/** T-P6-262: functions of another module, called where a type predicate or the type of a constant says more of them. */
export const farNumber = (n: number): number | undefined => (n === 1 ? undefined : n)
export type Two = (a: number, b: number) => number
export const farOne: Two = (a) => a + 1
export type Maybe = (n: number) => number | undefined
export const farPlain: Maybe = (n): number => n * 2
/** It gives a value where its type says none. */
export const farLog: (n: number) => void = (n) => n + 1
