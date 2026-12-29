// T-P6-639: parameters that no function here reads. The solver says nothing of them, and `x - 1` is no integer for an infinite `x`.
export interface Read { readonly n: number; readonly o?: number; readonly t: readonly [number, string] }
export type Shape = { readonly k: "node"; readonly l: Shape; readonly r: Shape } | { readonly k: "leaf"; readonly v: number }
export interface Loop { readonly next: Loop | null }
export interface Endless { readonly next: Endless }
export const opt = (x: number, y?: number): number => x - 1
export const optRecord = (x: number, y?: Read): number => x - 1
export const optFunction = (x: number, y?: (n: number) => number): number => x - 1
export const absent = (x: number, y: number | null): number => x - 1
export const both = (x: number, y: number | null | undefined): number => x - 1
export const nothing = (x: number, y: undefined): number => x - 1
export const pair = (x: number, y: readonly [number, string]): number => x - 1
export const literals = (x: number, y: "a" | "b"): number => x - 1
export const shape = (x: number, y: Shape): number => x - 1
export const primitive = (x: number, y: string | number): number => x - 1
export const map = (x: number, y: ReadonlyMap<string, number>): number => x - 1
export const dictionary = (x: number, y: Readonly<Record<string, number>>): number => x - 1
export const set = (x: number, y: ReadonlySet<string>): number => x - 1
export const date = (x: number, y: Date): number => x - 1
export const anything = (x: number, y: unknown): number => x - 1
export const record = (x: number, y: Read): number => x - 1
export const within = (x: number, y: { readonly m: ReadonlyMap<string, number>; readonly s: Shape; readonly o: number | undefined }): number => x - 1
export const loop = (x: number, y: Loop): number => x - 1
// No value, or none that ts-lean makes.
export const endless = (x: number, y: Endless): number => x - 1
export const expression = (x: number, y: RegExp): number => x - 1
export const functions = (x: number, y: readonly [(n: number) => number, number]): number => x - 1
