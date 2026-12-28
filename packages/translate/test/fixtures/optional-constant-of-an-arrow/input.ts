/** T-P6-353: a constant whose initialiser is a function written in place is a function, also at a type wider than one, and has the
 * declared result. */
import { farOff } from "./elsewhere.ts"

type F = (n: number) => number
type Maybe = F | undefined
interface Opt { readonly v: number; readonly z?: number }

const direct: F | undefined = (n) => n + 1
const orNull: F | null = (n) => n + 2
const either: F | null | undefined = (n) => n + 3
const written: F | undefined = function (n) { return n + 4 }
const inParentheses: F | undefined = ((n) => n + 5)
const block: F | undefined = (n) => { const m = n * 2; return m < 0 ? 0 : m }
const aliased: Maybe = (n) => n + 6
const satisfied: F | undefined = ((n) => n + 9) satisfies F
const plain: F = (n) => n + 7
const unannotated = (n: number): number => n + 8
const use = (f: F | undefined): number => (f === undefined ? 0 : f(1))

const mk: (n: number) => Opt = (n) => ({ v: n })
const mkBlock: (n: number) => Opt = (n) => { if (n < 0) return { v: 0, z: n }; return { v: n } }
type Mk = (n: number) => Opt
const mkAliased: Mk = (n) => ({ v: n })
const mkMaybe: Mk | undefined = (n) => ({ v: n })
const mkParen: (n: number) => Opt = ((n) => ({ v: n }))
const counted: (n: number) => void = (n) => n + 1
const half: (n: number) => number | undefined = (n) => n / 2
const own: (n: number) => number | undefined = (n): number => n / 4
const nothing: (n: number) => void = () => {}

export function tested(n: number): number { return direct === undefined ? 0 : direct(n) }
export function handed(n: number): number { return use(direct) + n }
export function listed(n: number): number { const fs: readonly (F | undefined)[] = [direct]; return fs.length + n }
export function chained(n: number): number { return direct?.(n) ?? 0 }
export function truthy(n: number): number { return direct ? n : 0 }
export function nulled(n: number): number { return orNull === null ? 0 : orNull(n) }
export function both(n: number): number { return either === null || either === undefined ? 0 : either(n) }
export function expression(n: number): number { return written === undefined ? 0 : written(n) }
export function parenthesised(n: number): number { return inParentheses === undefined ? 0 : inParentheses(n) }
export function named(n: number): number { return aliased === undefined ? 0 : aliased(n) }
export function satisfying(n: number): number { return satisfied === undefined ? 0 : satisfied(n) }
export function blocked(n: number): number { return block === undefined ? 0 : block(n) }
export function far(n: number): number { return farOff === undefined ? 0 : farOff(n) }
export function plainly(n: number): number { return plain(n) + unannotated(n) }
export function read(n: number): number { return (mk(n).z ?? n) + (mkAliased(n).z ?? 1) + (mkParen(n).z ?? 2) }
export function readMaybe(n: number): number { return mkMaybe === undefined ? 0 : (mkMaybe(n).z ?? n) }
export function readBlock(n: number): number { return mkBlock(n).z ?? 5 }
export function halved(n: number): number { return half(n) ?? 0 }
export function owned(n: number): number { return own(n) ?? 0 }
export function voided(n: number): number { nothing(n); counted(n); return n }
