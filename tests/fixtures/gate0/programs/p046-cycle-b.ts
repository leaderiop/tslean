import { aFn } from "./p045-cycle-a.ts"
export const b0 = 5
export function bFn(): number { return aFn() * 2 }
export class Late { static readonly size: number = 3; readonly n = b0 }
export function late(): number { return new Late().n + Late.size }
