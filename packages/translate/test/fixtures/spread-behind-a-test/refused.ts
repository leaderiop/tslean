// T-P6-790: what stays refused beside `...(a && b)`.
interface S { readonly s?: string }
const mk = (k: number): S => ({ s: `s${k}` })
// The spread is no `a && b` as it is written, and its value may be `false`: Lean rejected the module.
export const behindSatisfies = (k: number): string => { const o = { ...((k > 1 && { s: "t" }) satisfies false | S), n: k }; return o.s ?? "-" }
// The test is never falsy, and it calls: it would have to be evaluated and thrown away.
export const neverFalsyCall = (k: number): string => { const o = { n: k, ...(mk(k) && { s: "always" }) }; return o.s }
// The record is spread as `...o` is: the key may hold `undefined`.
export const explicitUndefined = (k: number, o: { readonly s?: string | undefined }): string => { const r = { s: "d", ...(k > 1 && o) }; return r.s ?? "-" }
// The checker says that these literals have `m`: it leaves the falsy part of a type parameter and of a template type out. Without the
// refusal each had `m` where `t` is falsy.
interface JM { readonly j?: string; readonly m?: number }
function gen<T>(t: T, m: number): JM { return { j: "j", ...(t && { m }) } }
function genFirst<T>(t: T, m: number): JM { return { ...(t && { m }), j: "j" } }
function genText<T extends string>(t: T, m: number): JM { return { j: "j", ...(t && { m }) } }
function genObject<T extends {}>(t: T, m: number): JM { return { j: "j", ...(t && { m }) } }
export const falsyBoolean = (k: number): JM => gen<boolean>(k > 1, k)
export const falsyString = (k: number): JM => gen<string>(k > 1 ? "t" : "", k)
export const falsyNumber = (k: number): JM => gen<number>(k, k)
export const falsyOptional = (k: number): JM => gen(k > 2 ? "t" : k > 1 ? "" : undefined, k)
export const falsyUnion = (k: number): JM => gen<false | string>(k > 2 ? "t" : k > 1 ? "" : false, k)
export const falsyFirst = (k: number): JM => genFirst<boolean>(k > 1, k)
export const falsyWritten = (k: number): JM => gen<"">("", k)
export const falsyBoundText = (k: number): JM => genText<string>(k > 1 ? "t" : "", k)
export const falsyBoundString = (k: number): JM => genObject<string>(k > 1 ? "t" : "", k)
export const falsyBoundNumber = (k: number): JM => genObject<number>(k, k)
export const falsyTemplate = (k: number): JM => { const n = (k > 1 ? "B" : "") as `${string}${Uppercase<string>}`; return { j: "j", ...(n && { m: k }) } }
// A `{}` may be `""`, and its type does not say whether it is truthy.
export const anything = (n: {}, m: number): JM => ({ j: "j", ...(n && { m }) })
