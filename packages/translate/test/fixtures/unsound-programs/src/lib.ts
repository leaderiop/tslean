export interface N { readonly a: number }
export interface MV { v: number }
export interface RV { readonly v: number }
export const takeAny = (x: any): number => x
export const asA = (o: object): N => o as N
export const typeofA = (o: N): string => typeof o.a
export const idNum = (n: number): number => n
export const isNumLie = (x: unknown): x is number => typeof x === "string"
export function assertNumLie(x: unknown): asserts x is number {}
export function pushAny(ys: (string | number)[]): number { return ys.push(1) }
export function writeWide(b: { v: number | string }): void { b.v = "s" }
export function bump(w: MV): void { w.v = 2 }
export const widen = (p: { readonly a: number }): Record<string, number> => ({ ...p })
export const optB = (o: { readonly a: number; readonly b?: number }): number | undefined => o.b
export const narrowA = (o: { readonly a: number }): { readonly a: number; readonly b?: number } => o
export enum E { A, B }
export function nameE(e: E): string { switch (e) { case E.A: return "a"; case E.B: return "b" } }
export const look = (d: Record<string, number>, k: string): number | undefined => d[k]
export const parseN = (s: string): N => JSON.parse(s) as N
export const parseImplicit = (s: string): N => JSON.parse(s)
export function setWide<T extends { v: string | number }>(o: T): T { o.v = "s"; return o }
export class S { readonly v: number; constructor(v: number) { this.v = v } }
export const isS = (x: S): boolean => x instanceof S
export const keysOf = <T extends object>(o: T): (keyof T)[] => Object.keys(o) as (keyof T)[]
export const call2 = (h: (a: number, b: number) => string): string => h(1, 2)
export const mergeWide = (a: { readonly v: number }, b: { readonly v: number; readonly w?: number }): { readonly v: number; readonly w?: number } => ({ ...a, ...b })
export async function tick(): Promise<number> { return 1 }
