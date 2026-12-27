import { ownDepth } from "./input.ts"
export interface Own { readonly n: number; readonly in: readonly Own[] }
export const back = (n: number): number => ownDepth({ d: n, in: [] })
