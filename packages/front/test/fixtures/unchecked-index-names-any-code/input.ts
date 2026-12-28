/** The functions of `../unchecked-index-names` that hand on what they read under a key nobody knows. That may be the built-in Function, which makes code out of a
 * text and can write any object, so they refuse the module state of every program that holds them (T-P6-461), and have a program of their own. */
function increment(v: number): number { return v + 1 }
export function returnedElement(xs: number[], i: number): number { const x = xs[i]; return x }
export function elementArgument(xs: number[], i: number): number { const x = xs[i]; return increment(x) }
export function item(xs: number[], i: number): (number | undefined)[] { const x = xs[i]; return [x] }
export function shorthand(xs: number[], i: number): { readonly x?: number } { const x = xs[i]; return { x } }
export function orValue(xs: string[], i: number): string { const x = xs[i]; return x || "d" }
export function rightOfNullish(xs: number[], i: number, d?: number): number { const x = xs[i]; return d ?? x }
export function calledAbsent(fs: ((n: number) => number)[], i: number): number { const f = fs[i]; return f(1) }
export function calledOptional(fs: ((n: number) => number)[], i: number): number { const f = fs[i]; return f?.(1) ?? 0 }
export function forInitializer(xs: string[], i: number): number { const x = xs[i]; let n = 0; for (let k = x.length; x && k < 3; k++) { n = n + 1 } return n }
export function reassigned(xs: number[], i: number): boolean { let x = xs[i]; x = 1; return x === undefined }
export function nullishOther(xs: ("a" | "b")[], i: number): number { const x = xs[i]; const y = x ?? "c"; let r: 0 | 1 = 0; switch (y) { case "a": case "b": r = 1; break } return r ? 1 : 2 }
export function nullishRead(xs: ("a" | "b")[], i: number): number { const y = xs[i] ?? "c"; let r: 0 | 1 = 0; switch (y) { case "a": case "b": r = 1; break } return r ? 1 : 2 }
export function called(fs: ((n: number) => number)[], i: number): number { const f = fs[i]; if (f) return f(1); return -1 }
