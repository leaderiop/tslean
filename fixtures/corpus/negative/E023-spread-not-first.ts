// expect-reject: E023
export interface Point { readonly x: number }
export const bad = (p: Point): Point => ({ x: 1, ...p })
