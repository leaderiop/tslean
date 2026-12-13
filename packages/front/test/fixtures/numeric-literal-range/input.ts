// T-CHK-35 fixture: a numeric literal past the double range.
//
// JavaScript reads `1e999` as `Infinity`, but the native checker cannot hand out the type of such a literal (its value is
// +Inf, which the JSON response cannot carry), so every query that returns the type panics. The front end refuses the
// declaration that spells the literal, TSL-E218, located at the literal; a declaration that merely depends on one (a constant,
// alias, parameter or member typed by it) is refused TSL-E218 too. Nothing else in the project is lost.
//
// One declaration per line. A function named `refused*` / a type named `Refused*` spells the literal itself (the literal is
// the first non-finite one on its line); `dependent*` / `Dependent*` only names something that does. Every other
// declaration is extracted. `older*` / `Older*` spells the literal too, but is refused for an older cause that decides it
// whichever literal it holds (T-CHK-39): that code, alone, never TSL-E218.

import { Option } from "effect"

// --- extracted: the controls ----------------------------------------------------------------------------------------

export const finiteBig = (): number => 1e308
export const largestDouble = (): number => 1.7976931348623157e308
// 2^1024 - 2^970 is the tie that rounds up to Infinity; just below it is still the largest double
export const belowTheTie = (): number => 1.797693134862315807e308
export const underflow = (): number => 1e-999
export const spelledInfinity = (): number => Infinity
export const spelledNegInfinity = (): number => -Infinity
export const compareInfinity = (x: number): boolean => x === Infinity
export const hugeSum = (): number => 1e308 + 1e308
// a property NAME is a key, never a value: `{ 1e999: 3 }` has the key "Infinity"
export const keyed = (): number => ({ 1e999: 3 }).Infinity
export interface InfinityKey { 1e999: number }
export const readKey = (k: InfinityKey): number => k.Infinity
export const untouched = (x: number): number => x + 1

// --- refused: the declaration spells the literal --------------------------------------------------------------------

export const refusedReturn = (): number => 1e999
export const refusedTwoE308 = (): number => 2e308
export const refusedNegative = (): number => -1e999
export const refusedPlus = (): number => +1e999
export const refusedUpperE = (): number => 1E999
export const refusedFraction = (): number => 0.1e1000
export const refusedSeparator = (): number => 1_0e999
export const refusedHex = (): number => 0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff
export const refusedTie = (): number => 1.797693134862315808e308
export const refusedCompare = (x: number): boolean => x === 1e999
export const refusedNotEqual = (x: number): boolean => x !== -1e999
export const refusedLess = (x: number): boolean => x < 2e308
export const refusedLabel = (x: number): number => { switch (x) { case 1e999: return 1; default: return 0 } }
export const refusedNegativeLabel = (x: number): number => { switch (x) { case -1e999: return 1; default: return 0 } }
export const refusedLocal = (): number => { const k = 1e999; return k }
export const refusedMutable = (): number => { let k = 1e999; k += 1; return k }
export const refusedObject = (): number => { const o = { a: 1e999 }; return o.a }
export const refusedAsConst = (): number => { const o = { a: 1e999 } as const; return o.a }
export const refusedArray = (): number => [1e999, 1][1]!
export const refusedTemplate = (): string => `${1e999}`
export const refusedArgument = (): number => Math.max(1e999, 1)
export const refusedComputedKey = (): number => ({ [1e999]: 3 }).Infinity
export const refusedLambda = (xs: number[]): number[] => xs.map((x) => x + 1e999)
export const refusedParameterType = (x: 1e999): number => 1
export const refusedReturnType = (): 1e999 => 1e999
export function refusedFunction(): number { return 1e999 }
export const refusedModuleConst = 1e999
export const refusedFirst = 1e999, afterTheLiteral = 2
export type RefusedAlias = 1e999
export interface RefusedInterface { a: 1e999; b: number }
export enum RefusedEnum { A = 1e999 }
export class RefusedClass { m(): number { return 1e999 } }
// T-CHK-39: the method before the literal is lowered first; the refusal takes it back with the class
export class RefusedSecondMethod { a(): number { return 1 } b(): number { return 1e999 } }
// T-CHK-39: the checker cannot answer for these either (`Record<1e999, X>` used to end the extraction of the project)
export type RefusedRecord = Record<1e999, number>
export async function refusedAsync() { return 1e999 }

// --- refused: the declaration depends on one ------------------------------------------------------------------------

export type DependentUnion = RefusedAlias | string
export interface DependentRecord { a: RefusedAlias }
export const dependentConstant = (): number => refusedModuleConst
export const dependentSum = (): number => refusedModuleConst + 1
export const dependentCopy = refusedModuleConst
export const dependentParameter = (x: RefusedAlias): number => 1
export const dependentReturn = (): RefusedAlias => refusedModuleConst
export const dependentRecordUse = (r: DependentRecord): number => 1
export type DependentDirect = RefusedAlias
export type DependentArray = RefusedAlias[]
export const dependentArray = (xs: DependentArray): number => 1
// T-CHK-39: the use spells no literal; the refusal names the declaration that carries it (`keyedObject`)
export type DependentKeys = keyof typeof keyedObject

// --- extracted: a literal in a key position the checker reads does not refuse the declaration (T-CHK-39) -------------

export interface KeyBase { a: number; b: string }
export type KeyedOmit = Omit<KeyBase, 1e999>
export type KeyedMapped = { [k in 1e999]: number }
export const keyedObject = { 1e999: 1 }

// --- refused for an older cause: that cause alone, never TSL-E218 (T-CHK-39) -----------------------------------------

export const olderBitwiseNot = (): number => ~1e999
// T-P6-31: a parameter default is lowered, so a default spelling the literal is refused for the literal alone.
export const refusedDefault = (x: number = 1e999): number => x
export function olderGeneric<T>(x: T): number { return 1e999 }
export type OlderIndexed = KeyBase[1e999]
export type OlderPick = Pick<KeyBase, 1e999>
export class OlderClass { x = 1e999 }
export function* olderGenerator() { yield 1e999 }
export const olderEffect = Option.some(1e999)
export declare function olderAmbient(x: 1e999): number

// --- extracted: declarations AFTER the refused ones are not collateral -----------------------------------------------

export interface TypeAfter { a: number; b: string }
export type AliasAfter = TypeAfter | undefined
export const usesTypeAfter = (t: TypeAfter, u: AliasAfter): number => (u === undefined ? t.a : u.a)
