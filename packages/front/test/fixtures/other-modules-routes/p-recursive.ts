import { one } from "./o-holder.ts"
export interface R { readonly n: number; readonly in: readonly R[] }
export const more = (n: number): number => n + one
