/* What stays refused of such a field, each with its reason. */
import type { P } from "./input.ts"
const make = (k: number): P => (k === 0 ? {} : { precision: null })
export const readTwice = (k: number): boolean => make(k).precision == null
export const neverNil = (n: number): boolean => n == null
export const nilWithNil = (): boolean => null == undefined
export const twoFields = (p: P, q: P): boolean => p.precision === q.precision
export const typeOf = (p: P): string => typeof p.precision
export const inText = (p: P): string => `${p.precision}`
