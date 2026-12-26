// The package `tsl-box` declares types that the package `tsl-aug` and the program add to (T-P6-206).
export interface Sized { readonly size: number }
export interface Box extends Sized { readonly z: number }
export interface Lid extends Sized { readonly z: number }
export interface Crate { readonly z: number }
export type Loose = { readonly z: number }
export interface Hinted { readonly z: number; readonly hint?: number }
export declare class Case implements Hinted { protected constructor(); readonly z: number }
export interface Text extends String { readonly z: number }
export declare class Trunk extends Case { private constructor(); readonly y: number }
