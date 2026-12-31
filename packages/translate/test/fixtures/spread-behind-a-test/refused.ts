// T-P6-790: what stays refused beside `...(a && b)`.
interface S { readonly s?: string }
const mk = (k: number): S => ({ s: `s${k}` })
// The spread is no `a && b` as it is written, and its value may be `false`: Lean rejected the module.
export const behindSatisfies = (k: number): string => { const o = { ...((k > 1 && { s: "t" }) satisfies false | S), n: k }; return o.s ?? "-" }
// The test is never falsy, and it calls: it would have to be evaluated and thrown away.
export const neverFalsyCall = (k: number): string => { const o = { n: k, ...(mk(k) && { s: "always" }) }; return o.s }
// The record is spread as `...o` is: the key may hold `undefined`.
export const explicitUndefined = (k: number, o: { readonly s?: string | undefined }): string => { const r = { s: "d", ...(k > 1 && o) }; return r.s ?? "-" }
