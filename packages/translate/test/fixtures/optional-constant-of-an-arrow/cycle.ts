/** T-P6-353: an optional constant that is an arrow is a function, so it can stand on a cycle of functions. */
import { farOff } from "./elsewhere.ts"

type F = (n: number) => number

function h(n: number): number { return n <= 0 ? 0 : e(n - 1) }
const d: F | undefined = (n) => h(n)
const e = (n: number): number => [n].map(d).length + h(n)
const down: F | undefined = (n) => (n <= 0 || down === undefined ? 0 : 1 + down(n - 1))
const far: F = farOff!

export const cycle = (n: number): number => e(n)
export const alone = (n: number): number => { const f = down; return f === undefined ? 0 : f(n) }
export const tested = (n: number): number => (farOff === undefined ? 0 : farOff(n)) + far(n)
export const held = (n: number): number => { let f = farOff; f = n > 0 ? f : undefined; return f === undefined ? n : f(n) }
