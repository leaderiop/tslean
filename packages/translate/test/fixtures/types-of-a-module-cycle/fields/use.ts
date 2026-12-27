import type { M } from "./m.ts"
export const helper = (n: number): number => n + 1
export const valueOf = (m: M): number => m.n
export interface Ha { readonly m: M; readonly w: number }
