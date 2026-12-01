// T-P0-68: the probe of the task (measured on the T-P2-56 branch), plus the reads of built-in function properties
// and the controls that stay extracted. Node runs this file; every row is refused (located) or agrees in real Lean.
const f = (): number => 1
f.v = 1
f.v = 5
export const fVal = (n: number): number => f.v + n

export function h(): number { return 1 }
h.v = 1
h.v = 5
export const hVal = (n: number): number => h.v + n
export const callH = (n: number): number => h() + n

export function plain(a: number, b: number): number { return a + b }
export const plainLen = (n: number): number => plain.length + n
export const plainName = (): string => plain.name
export const callPlain = (n: number): number => plain(n, 1)
