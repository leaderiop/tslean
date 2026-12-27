import type { Expr, Keeps } from "./i-classes.ts"
interface Wider { readonly tag: "lit"; readonly n: number; readonly extra: number }
export const direct = (w: Wider): Expr => w
export const held = (o: { readonly h: Wider }): { readonly h: Expr } => o
export const list = (o: readonly Wider[]): readonly Expr[] => o
export const listNil = (o: readonly Wider[]): readonly (Expr | undefined)[] => o
interface WiderP { readonly k: "p"; readonly n: number; readonly extra: number }
export const below = (o: { readonly e: WiderP; readonly in: null }): Keeps => o
