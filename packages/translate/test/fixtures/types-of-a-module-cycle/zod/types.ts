import { type Ctx, size } from "./parse.ts"
export const describe = (at: number): number => at + 1
export const depth = (c: Ctx): number => size(c) * 2
