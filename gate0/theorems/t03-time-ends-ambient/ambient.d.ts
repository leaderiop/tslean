declare module "counter" {
  export function next(): number
  export function pure(n: number): number
  export const state: { readonly n: number }
  export function fresh(): { readonly n: number }
  export function nextLater(): Promise<number>
}
declare function tick(): number
declare const LEVEL: number
