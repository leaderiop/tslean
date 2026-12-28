import { type Lit, type Neg } from "./base.ts"
export type G = Lit | Neg
export const gv = (g: G): number => (g.k === "l" ? 7 : 10 + gv(g.of))
