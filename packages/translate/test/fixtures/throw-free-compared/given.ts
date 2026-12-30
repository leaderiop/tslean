/** T-P6-704: functions that take functions. Where Lean reads an 8 for each 7, each calls the functions that it is given in another way. */

type Take = (n: number) => number
interface Dot { readonly x: number; readonly y: number }

export function argument(f: Take): number { return f(7) }
export function inOrder(f: Take): number { const n: number = 7; if (n < 8) { const a = f(1); const b = f(2); return a === b ? 1 : 2 } const b = f(2); const a = f(1); return a === b ? 1 : 2 }
export function ofTwo(f: Take, g: Take): number { const n: number = 7; if (n < 8) { const a = f(1); const b = g(1); return a === b ? 1 : 2 } const b = g(1); const a = f(1); return a === b ? 1 : 2 }
export function oneFewer(f: Take): number { const n: number = 7; if (n >= 8) { const a = f(3); return a === a ? f(1) : 0 } return f(1) }
export function oneMore(f: Take): number { const n: number = 7; if (n < 8) { const a = f(3); return a === a ? f(1) : 0 } return f(1) }
export function thrown(f: Take): number { const n: number = 7; if (n < 8) return f(1); try { return f(1) } catch { return 0 } }
export function caught(f: Take): number { try { return f(1) } catch { return 7 } }
export function given(f: (d: Dot, s: string) => string): string { return f({ x: 1, y: 7 }, "a") }
export function rest(f: (s: string, ...ns: readonly number[]) => boolean): boolean { return f("a", 1, 7) }
export function told(f: (n: number) => void): number { f(7); return 1 }
/** It has no value, so the calls are all that is compared. */
export function toldAlone(f: (n: number) => void): void { f(1); f(7) }
export function inRecord(o: { readonly f: Take; readonly n: number }): number { const f = o.f; return f(7) }
export function inList(fs: readonly Take[]): number { let last = 0; for (const f of fs) last = f(7); return last }
export function absent(f: Take | undefined): number { return f === undefined ? 0 : f(7) }
export function curried(f: (n: number) => Take): number { const g = f(1); return g(7) }
/** What the function gets of a function is not compared, the rest of the call is. */
export function onward(f: (g: () => number, n: number) => number): number { return f(() => 1, 7) }
/** Lean cannot be asked, and what `f` throws is no throw of its own. */
export function toLibrary(f: Take): number { return Math.atan2(f(7), 1) }
/** What it hands over is not of the type that it says: the model has no such value. */
export function notOfItsType(f: (k: "a") => number, s: string): number { return f(s as "a") }
export class Kept {
  readonly f: Take
  constructor(f: Take) { this.f = f }
  asked(n: number): number { const f = this.f; return n === 0 ? 0 : f(7) }
}
/** Its constructor calls the functions too, and what one throws there ends the call of the member. The first and the third are handed in as ones
 * that throw in the same runs. */
export class Made {
  readonly n: number
  constructor(f: Take, g: Take, h: Take) {
    const n: number = 7
    let a = 0
    if (n < 8) {
      try { a = f(1) } catch { a = 1 }
    } else a = f(1)
    this.n = a + g(2) + h(3)
  }
  asked(m: number): number { return this.n === m ? 1 : 2 }
}
