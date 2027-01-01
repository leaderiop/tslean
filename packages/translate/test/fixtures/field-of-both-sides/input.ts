// T-P6-347: a field that every way through the literal sets after a spread. The value spread first has an own key `ok` that its type does
// not declare: JavaScript copies it, and the later source replaces it. `k` is two bits, the sides `x` and `y`.
interface N { readonly n: number }
interface P { readonly ok: boolean }
const x = (k: number): boolean => k % 2 === 1
const y = (k: number): boolean => k % 4 > 1
const excess = (k: number): N => { const wide = { n: k, ok: "excess" }; return wide }
const text = (r: { readonly n: number; readonly ok: boolean }): string => `${r.n}${r.ok ? "yes" : "no"}`

// What both sides of a conditional write.
const both = (o: N, a: boolean): string => text({ ...o, ...(a ? { ok: a } : { ok: false }) })
export const bothSides = (k: number): string => both(excess(k), x(k))
const deeper = (o: N, a: boolean, b: boolean): string => text({ ...o, ...(a ? (b ? { ok: true } : { ok: false }) : { ok: b }) })
export const nested = (k: number): string => deeper(excess(k), x(k), y(k))
const inside = (o: N, a: boolean, b: boolean): string => text({ ...o, ...(a ? { ...(b ? { ok: true } : { ok: false }) } : { ok: b }) })
export const nestedInside = (k: number): string => inside(excess(k), x(k), y(k))

// A required field of a value that is spread later. That value is a literal of the function: any other is refused by itself.
const later = (o: N, a: boolean): string => { const p: P = { ok: a }; return text({ ...o, ...p }) }
export const requiredField = (k: number): string => later(excess(k), x(k))
const laterSide = (o: N, a: boolean, b: boolean): string => { const p: P = { ok: b }; return text({ ...o, ...(a ? p : { ok: false }) }) }
export const requiredOnOneSide = (k: number): string => laterSide(excess(k), x(k), y(k))
const laterTwice = (o: N, a: boolean, b: boolean): string => { const [p, q]: readonly [P, P] = [{ ok: true }, { ok: b }]; const r: P = { ok: q.ok }; return text({ ...o, ...(a ? r : { ok: p.ok }) }) }
export const requiredOfAnother = (k: number): string => laterTwice(excess(k), x(k), y(k))
const made = (a: boolean): P => ({ ok: a })
const laterCall = (o: N, a: boolean): string => text({ ...o, ...made(a) })
export const requiredOfAResult = (k: number): string => laterCall(excess(k), x(k))
const laterAnd = (o: N, a: boolean): string => { const p: P = { ok: a }; return text({ ...o, ...(p && p) }) }
export const neverFalsy = (k: number): string => laterAnd(excess(k), x(k))
