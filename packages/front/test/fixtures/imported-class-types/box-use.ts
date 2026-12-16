import { Box } from "./box.ts"
export function lenOfImp(p: Box): number { return p.len }
export function litImp(): Box { return { w: 1, len: 1, area() { return 0 } } }
export function sameImp(a: Box, b: Box): boolean { return a === b }
export function newImp(): number { return new Box(2).w }
export function spreadImp(p: Box): number { const c = { ...p }; return c.w }
export interface HasW { readonly w: number }
export function wOf(h: HasW): number { return h.w }
export function flowImp(p: Box): number { return wOf(p) }
export function destImp(p: Box): number { const { w } = p; return w }
export function areaImp(p: Box): number { return p.area() }
