import { b0, bFn } from "./p046-cycle-b.ts"
export const a0 = 1
export function aFn(): number { return a0 + 10 }
export const a1 = b0 + 1
export function useB(): number { return bFn() + b0 }
