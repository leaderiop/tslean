/** T-P6-232: module constants that call a function of a declared result `void`, whose value JavaScript drops. Nothing is claimed of the
 * result. `dropped…`: the function gives a value, which the translator refuses where the function lands (`TSL-E512`), and the constant
 * for that. `void…`: it gives none.
 * `unread…`: a claim of the result the translator has no check for, refused where the call is (`TSL-E500`). */

interface V { readonly v: number }
const givesV = (f: () => unknown): f is () => V => true
const five = (): number => 5
const text = (n: number): string => `${n}`
const callIt = (g: () => void): number => { g(); return 3 }
const callMaybe = (g?: () => void): number => { g?.(); return 3 }
const callWith = (g: (n: number) => void): number => { g(1); return 3 }
const callAll = (gs: readonly (() => void)[]): number => { for (const g of gs) g(); return 3 }

function ofLambda(s: number): number { return callIt(() => s) + 1 }
function ofFunction(s: number): number { return callIt(five) + s }
function ofMaybe(s: number): number { return callMaybe(() => s) + 1 }
function ofParameter(s: number): number { return callWith(text) + s }
function ofList(s: number): number { return callAll([() => s]) + 1 }
function ofCast(s: number): number { return callIt(five as () => void) + s }
function ofNamed(s: number): number {
  const g: () => void = () => s
  g()
  return s + 1
}
function ofNone(s: number): number { return callIt(() => {}) + s }
function ofNoneMaybe(s: number): number { return callMaybe(() => {}) + s }
function ofClaim(x: unknown): number {
  const f = (): unknown => x
  if (givesV(f)) f()
  return 1 + 1
}

export const droppedLambda: number = ofLambda(1)
export const droppedFunction: number = ofFunction(1)
export const droppedMaybe: number = ofMaybe(1)
export const droppedParameter: number = ofParameter(1)
export const droppedList: number = ofList(1)
export const droppedCast: number = ofCast(1)
export const droppedNamed: number = ofNamed(1)
export const voidLambda: number = ofNone(1)
export const voidMaybe: number = ofNoneMaybe(1)
export const unreadClaim: number = ofClaim("x")
