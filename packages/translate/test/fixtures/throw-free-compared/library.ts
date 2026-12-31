/** T-P6-705: functions that call a library function without a body in Lean. Where Lean reads an 8 for each 7, each calls it in another way. */

export function argument(s: string): string { return s.padEnd(7, "-") }
export function receiver(s: string): string { const n: number = 7; return (n < 8 ? s : "b").padEnd(3, "-") }
/** Its value is the same whether it makes the call or not. */
export function onlyNode(s: string): number { const n: number = 7; if (n < 8) { const t = s.padEnd(3, "-"); return t === t ? 1 : 2 } return 1 }
export function onlyLean(s: string): number { const n: number = 7; if (n >= 8) { const t = s.padEnd(3, "-"); return t === t ? 1 : 2 } return 1 }
export function inOrder(s: string): number { const n: number = 7; const some = n < 8 ? [1, 2] : [2, 1]; let sum = 0; for (const size of some) sum += s.padEnd(size, "-") === s ? 1 : 1; return sum }
/** What the library does with the callback is Node's; what the callback does is compared. */
export function callback(ns: readonly number[]): number { return ns.findIndex((n) => n > 7 ? false : true) >= -1 ? ns.flatMap((n) => [n, 7]).length : 0 }
export function withoutResult(ns: readonly number[]): number { ns.forEach((n) => { n + 7 }); return ns.length }
const each = (ns: readonly number[]): void => ns.forEach((n) => { if (n > 7) return })
export function givenBack(ns: readonly number[]): boolean { return each(ns) === undefined }
/** The model runs a callback before the call, and takes one without a result for a failure of its own. */
export function inCallback(ss: readonly string[]): number { return ss.flatMap((s) => { const t = s.padEnd(7, "-"); return t === t ? [1] : [] }).length }
/** It says that it throws a `RangeError`, so it is compared only where a row takes that from it. */
export function throwing(n: number): string { return String.fromCodePoint(n) }
export function given(f: (s: string) => string, s: string): string { const a = f("a"); return f(s.padEnd(7, "-") + a) }
export function viaOther(s: string): string { return argument(s) + argument("a") }
export function calls(s: string): number { const t = s.padEnd(3, "-"); return t === t ? 1 : 2 }
export function silent(s: string): number { return s === s ? 1 : 2 }
export function via(s: string): string { return calls(s) === 1 ? s.padEnd(5, "+") : s }
export function chained(s: string | undefined): string | undefined { return s?.padEnd(7, "-") }
export function chainedAlone(s: string | undefined): string | undefined { return s?.normalize() }
/** A receiver that holds functions is not compared. */
export function ofFunctions(fs: readonly ((n: number) => number)[]): number { return [...fs].copyWithin(0, 1).length }
const angle = (n: number): number => Math.atan2(n, 1)
export function ofZero(): number { const z: number = 0; return angle(z) }
export function ofMinusZero(): number { const z: number = 0; return angle(-z) }
