// expect-reject: E048
// SUB-R-128: a trailing object-literal spread whose target is not a call to
// a same-module optional-field helper (SUB-R-127) — here, a plain variable.
export interface Point { readonly x: number }
export const bad = (p: Point): Point => ({ x: 1, ...p })
