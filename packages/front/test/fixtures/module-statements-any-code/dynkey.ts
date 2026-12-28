// A mutating member under a key that nobody knows. It could also be Function, which refuses the module state of its whole program, so it has one
// of its own (T-P6-461).
const YS: number[] = [1]
const KEY: string = ["pu", "sh"].join("")
;(YS as unknown as Record<string, (x: number) => number>)[KEY]!(4)
export const ysVal = (n: number): number => YS.length + n
