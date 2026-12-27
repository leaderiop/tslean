/** T-P6-413: recursive types, and two that their module refuses. */
export interface Tree { readonly n: number; readonly kids: readonly Tree[] }
export type Shape = { readonly kind: "dot"; readonly at: { readonly x: number } } | { readonly kind: "group"; readonly of: readonly Shape[] }
export default interface Chain { readonly n: number; readonly next?: Chain }
export interface Odd { readonly s: symbol; readonly next: Odd | null }
export type OddShape = { readonly kind: "a"; readonly s: symbol } | { readonly kind: "b"; readonly of: OddShape }
export const seed = { n: 1, kids: [] as readonly Tree[] }
export type Left = { readonly side: "l"; readonly in: Left | null } | { readonly side: "r"; readonly in: Left | null }
export interface Plain { readonly n: number }
export type Also = { readonly kind: "dot"; readonly at: { readonly x: number } } | { readonly kind: "ring"; readonly of: Also }
/** The checker cannot give this type: the others of the module are known all the same. */
export type Endless = 1e999
/** `Flat` does not reach itself, `HoldsFlat` does. */
export type Flat = { readonly k: "a"; readonly x: number } | { readonly k: "b"; readonly y: string }
export interface HoldsFlat { readonly flat: Flat; readonly in: HoldsFlat | null }
