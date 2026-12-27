import { next } from "./b.ts"

export interface List { readonly n: number; readonly tail: List | undefined }

export function step(n: number): number {
  return next(n) + 1
}
