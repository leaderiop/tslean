// A mutating member reached through a computed key.
const XS: number[] = [1]
const PUSH = "push" as const
XS[PUSH](4)
export const xsVal = (n: number): number => XS.length + n
const YS: number[] = [1]
const KEY: string = ["pu", "sh"].join("")
;(YS as unknown as Record<string, (x: number) => number>)[KEY]!(4)
export const ysVal = (n: number): number => YS.length + n
