import size from "./other.ts"
import { here } from "./other.ts"

export const far = (s: string): number => size(s) * 1000 + size(s.length)
export const both = (s: string): number => here(s) + size(s)
