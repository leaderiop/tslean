/** T-P6-327: interfaces with an index signature that are no dictionary. */
export interface Numeric { readonly [key: number]: number }
export interface Mixed { readonly [key: string]: number; readonly a: number }
export interface Both { readonly [key: string]: number; readonly [key: number]: number }
interface Base { readonly [key: string]: number }
export interface Extended extends Base { readonly b: number }
export interface Symbols { readonly [key: symbol]: number }
export interface Itself { readonly [key: string]: Itself }
export interface Callable { (n: number): number; readonly [key: string]: unknown }
interface NoRecord { readonly s: symbol }
export interface OfRefused { readonly [key: string]: NoRecord }
export const numeric = (d: Numeric): number => d[1] ?? 0
export const mixed = (d: Mixed): number => d.a
export const ofRefused = (d: OfRefused, key: string): boolean => d[key] === undefined
