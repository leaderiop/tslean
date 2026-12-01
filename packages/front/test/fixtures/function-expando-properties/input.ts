// T-P0-68: properties of a function value (TypeScript expando assignments, ES `length`/`name`).

// The probe of the task: a const arrow and a function declaration with expando properties written at load.
const f = (): number => 1
f.v = 1
f.v = 5
export const fVal = (n: number): number => f.v + n

export function h(): number { return 1 }
h.v = 1
h.v = 5
export const hVal = (n: number): number => h.v + n

// A caller of a function with expando properties: the function holds module state, so its readers are refused.
export const callH = (n: number): number => h() + n
export const hElem = (n: number): number => h["v"] + n

// A function whose own body reads its expando property.
export function self(): number { return self.w }
self.w = 3

// An expando property written by a function body (unmodelled: refused) and at load.
export function setter(): void { k.u = 9 }
export function k(): number { return 0 }
k.u = 1
export const kCall = (): number => k()

// Built-in properties of a function value without expando properties: `length` and `name` are not modelled.
export function plain(a: number, b: number): number { return a + b }
export const plainLen = (n: number): number => plain.length + n
export const plainName = (): string => plain.name
export const plainElem = (): number => plain["length"]
const arrow = (a: number): number => a
export const arrowLen = (): number => arrow.length
export const maybeLen = (g: ((a: number) => number) | undefined): number | undefined => g?.length

// Controls: a function without expando properties and its callers stay extracted.
export const callPlain = (n: number): number => plain(n, 1)
export const callArrow = (n: number): number => arrow(n)

// Unmodelled code that writes and reaches the functions without expando properties: they hold no state, so they and
// their callers stay extracted (the writes taint `calls` only).
const calls: number[] = []
calls.push(plain(1, 2), arrow(3))
