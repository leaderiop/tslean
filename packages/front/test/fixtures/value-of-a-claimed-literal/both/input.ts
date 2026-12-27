// T-P6-407: `knownValues` on the source and `writtenValues` on its TSIR are asked about the same expression, `v` below.
import { IMPORTED, NEGATIVE } from "./other.ts"
const f = (n: number): number => n
const ONE = 1
const AGAIN = ONE
const CLAIMED = f(1) as 1
const CHOICE = f(1) > 0 ? "a" : "b"
const NOTHING = undefined
const LEVELS = { one: 1, two: 2 } as const

// --- both know the value
export const literal = () => { const v = 3; return v }
export const text = () => { const v = "a"; return v }
export const negative = () => { const v = -3; return v }
export const zero = () => { const v = 0; return v }
export const minusZero = () => { const v = -0; return v }
export const nothing = () => { const v = undefined; return v }
export const constOfConst = () => { const v = AGAIN; return v }
export const imported = () => { const v = IMPORTED; return v }
export const importedZero = () => { const v = NEGATIVE; return v }
export const cast = () => { const v = 1 as number as 1; return v }
export const asConst = () => { const v = 1 as const; return v }
export const satisfied = () => { const v = 1 satisfies number; return v }
export const conditional = (b: boolean) => { const v = b ? ONE : IMPORTED; return v }
export const or = () => { const v = 0 || 1; return v }
export const and = () => { const v = ONE && "x"; return v }
export const nullish = () => { const v = NOTHING ?? "x"; return v }
export const oneAsks = (b: boolean) => { const v = (b ? 0 : 2) || 3; return v }
export const twoZeros = (b: boolean) => { const v = b ? 0 : -0; return v }
export const notAsked = () => { const v = ONE || f(2); return v }
export const flag = () => { const v = true; return v }
export const nil = () => { const v = null; return v }
export const negatedName = () => { const v = -ONE; return v }
export const twiceNegated = () => { const v = -(-1); return v }
export const variable = () => { let d: 1 = 1; const v = d; return v }
export const named = () => { const v = CHOICE; return v }
export const local = (b: boolean) => { const d = b ? 1 : undefined; const v = d; return v }
export const shadowed = () => { const undefined = 2; const v = undefined; return v }

// --- neither
export const claimed = () => { const v = CLAIMED; return v }
export const parameter = (d: 1) => { const v = d; return v }
export const writtenLater = () => { let d = 1; const v = d; d = 2; return v + d }
export const called = () => { const v = f(1) as 1; return v }
export const oneSide = (b: boolean) => { const v = b ? 1 : CLAIMED; return v }
export const field = (o: { readonly d: 1 }) => { const v = o.d; return v }
export const notANumber = () => { const v = NaN as 1; return v }

// --- one of them: it says less, never another value
export const memberByKey = () => { const v = LEVELS["two"]; return v }
export const member = () => { const v = LEVELS.two; return v }

// --- asked of the source only: the front end refuses the function for another reason
export const writtenInClosure = () => { let d = 1; const set = (): void => { d = 2 }; set(); const v = d; return v }
export const writtenByPattern = () => { let d = 1; ({ d } = { d: 2 }); const v = d; return v }
export const writtenByList = () => { let d = 1; [d] = [2]; const v = d; return v }
export const countedUp = () => { let d = 1; const v = d; d++; return v }
export const signedText = () => { const v = -"1"; return v }
