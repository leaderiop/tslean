import type { T } from "./h-class.ts"
export interface S { readonly n: number; readonly t: T; readonly in: readonly S[] }
export const size = (n: number): number => n
