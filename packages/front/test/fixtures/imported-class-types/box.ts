export class Box {
  readonly w: number
  constructor(w: number) { this.w = w }
  get len(): number { return this.w * 2 }
  area(): number { return this.w * this.w }
}
export function lenOfOwn(p: Box): number { return p.len }
export function litOwn(): Box { return { w: 1, len: 1, area() { return 0 } } }
export function sameOwn(a: Box, b: Box): boolean { return a === b }
export function newOwn(): number { return new Box(2).w }
export function spreadOwn(p: Box): number { const c = { ...p }; return c.w }
export interface HasWOwn { readonly w: number }
export function wOfOwn(h: HasWOwn): number { return h.w }
export function flowOwn(p: Box): number { return wOfOwn(p) }
export function destOwn(p: Box): number { const { w } = p; return w }
export function areaOwn(p: Box): number { return p.area() }
