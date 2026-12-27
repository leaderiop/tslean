import { run, wrap } from "./c.ts"
import { open, viaC } from "./b.ts"
export const all = (n: number): number => run(n) + viaC(n)
