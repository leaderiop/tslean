// T-P6-38: declarations TypeScript merges, and statements that share an outcome id.
var v = 1; var v = 2
export interface I { p: number }
export interface I { q: number }
export enum E { A = 0 }
export enum E { B = 1 }
export function f(n: number): number { return n }
export namespace f { export const k = 1 }
export function useF(n: number): number { return f(n) }
export class C { x = 1 }
export interface C { y: number }
export namespace N { export const a = 1 }
export namespace N { export const b = 2 }
export namespace T { export type X = number }
export namespace T { export type Y = number }
const a = 1, b = 2
export { a }
export { b }
a + b; b + a
export function useI(i: I): number { return i.p + i.q }
export interface J { p: number }
export interface J { [k: string]: number }
