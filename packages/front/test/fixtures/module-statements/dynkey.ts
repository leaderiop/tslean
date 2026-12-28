// A mutating member reached through a computed key.
const XS: number[] = [1]
const PUSH = "push" as const
XS[PUSH](4)
export const xsVal = (n: number): number => XS.length + n
// The key of `../module-statements-any-code`.
const KEY: string = ["pu", "sh"].join("")
export const keyLength = (): number => KEY.length
