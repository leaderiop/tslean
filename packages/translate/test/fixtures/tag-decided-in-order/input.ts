// T-P6-346: an object literal at a tagged union whose tag a conditional spread decides, beside sources that may fail: each source is
// evaluated once, where JavaScript evaluates it. `k` is three bits: the side `x`, the side `y`, and whether `n` is accepted.
const x = (k: number): boolean => k % 2 === 1
const y = (k: number): boolean => k % 4 > 1
const n = (k: number): number => (k > 3 ? k : 0)
const positive = (v: number, name: string): number => { if (v <= 0) throw new Error(`no ${name}`); return v }
const holds = (v: number, name: string): boolean => { if (v <= 0) throw new Error(`no test ${name}`); return v > 5 }
const counted = (v: number): { readonly n: number } => ({ n: positive(v, "counted") })

type V = { readonly t: "a"; readonly n: number } | { readonly t: "b"; readonly n: number }
const show = (v: V): string => (v.t === "a" ? `a${v.n}` : `b${v.n}`)
const maybe = (v: V | undefined): string => (v === undefined ? "-" : show(v))

// What may fail before the conditional.
export const property = (k: number): string => show({ n: positive(n(k), "n"), ...(x(k) ? { t: "a" } : { t: "b" }) })
export const spreadCall = (k: number): string => show({ ...counted(n(k)), ...(x(k) ? { t: "a" } : { t: "b" }) })
export const earlierTest = (k: number): string => show({ ...(holds(n(k), "first") ? { n: 1 } : { n: 2 }), ...(x(k) ? { t: "a" } : { t: "b" }) })
export const earlierThen = (k: number): string => show({ ...(y(k) ? { n: positive(n(k), "then") } : { n: 2 }), ...(x(k) ? { t: "a" } : { t: "b" }) })
export const earlierElse = (k: number): string => show({ ...(y(k) ? { n: 1 } : { n: positive(n(k), "else") }), ...(x(k) ? { t: "a" } : { t: "b" }) })
// The test itself, before and after a property that may fail with another error.
export const testFirst = (k: number): string => show({ ...(holds(n(k), "tag") ? { t: "a" } : { t: "b" }), n: positive(k - 5, "n") })
export const testLast = (k: number): string => show({ n: positive(k - 5, "n"), ...(holds(n(k), "tag") ? { t: "a" } : { t: "b" }) })
// The side that is not taken is not evaluated.
type S = { readonly t: "a"; readonly n: number; readonly s: number } | { readonly t: "b"; readonly n: number }
const showS = (v: S): string => (v.t === "a" ? `a${v.n}/${v.s}` : `b${v.n}`)
export const ownSide = (k: number): string => showS({ n: k, ...(x(k) ? { t: "a", s: positive(n(k), "side") } : { t: "b" }) })
export const twoErrors = (k: number): string => showS({ n: positive(k - 1, "n"), ...(x(k) ? { t: "a", s: positive(n(k), "side") } : { t: "b" }) })
// Where the tag comes from.
type T3 = { readonly t: "a"; readonly n: number } | { readonly t: "b"; readonly n: number } | { readonly t: "c"; readonly n: number }
const show3 = (v: T3): string => (v.t === "a" ? `a${v.n}` : v.t === "b" ? `b${v.n}` : `c${v.n}`)
export const nested = (k: number): string => show3({ n: positive(n(k), "n"), ...(x(k) ? (y(k) ? { t: "a" } : { t: "b" }) : { t: "c" }) })
export const twice = (k: number): string => show3({ n: positive(n(k), "n"), ...(x(k) ? { t: "a" } : { t: "b" }), ...(y(k) ? { t: "c" } : {}) })
export const behind = (k: number): string => show3({ t: "a", n: positive(n(k), "n"), ...(x(k) && { t: "c" }) })
export const over = (k: number): string => { const a: { readonly t: "a"; readonly n: number } = { t: "a", n: 9 }; return show({ ...a, n: positive(n(k), "n"), ...(x(k) ? { t: "b" } : {}) }) }
export const tagFirst = (k: number): string => show3({ t: "a", ...(y(k) ? { n: 1 } : { n: positive(n(k), "n") }), ...(x(k) && { t: "c" }) })
export const twoValues = (k: number): string => { const a: { readonly t: "a"; readonly n: number } = { t: "a", n: 9 }; const b: { readonly t: "b"; readonly n: number } = { t: "b", n: 8 }; return show3({ ...b, ...a, n: positive(n(k), "n"), ...(x(k) ? { t: "c" } : {}) }) }
// The tag is a value of the program: the record is converted by it (T-P6-338).
export const byValue = (k: number): string => { const t = x(k) ? ("a" as const) : ("b" as const); return show({ t, ...(y(k) ? { n: 1 } : { n: positive(n(k), "n") }) }) }
export const byValueOver = (k: number): string => { const a: { readonly t: "a"; readonly n: number } = { t: "a", n: k }; const t = k > 5 ? ("c" as const) : ("b" as const); return show3({ ...a, ...(x(k) ? { t } : {}) }) }
type B = { readonly ok: true; readonly n: number } | { readonly ok: false; readonly n: number }
const showB = (b: B): string => (b.ok ? `y${b.n}` : `n${b.n}`)
export const byBoolean = (k: number): string => showB({ ok: x(k), ...(y(k) ? { n: 1 } : { n: positive(n(k), "n") }) })

// What the variants have.
type W = { readonly t: "a"; readonly n: number; readonly kind: "w" } | { readonly t: "b"; readonly n: number; readonly m?: string; readonly kind: "w" }
const showW = (w: W): string => (w.t === "a" ? `a${w.n}${w.kind}` : `b${w.n}${w.m ?? "-"}${w.kind}`)
export const constants = (k: number): string => showW({ kind: "w", n: positive(n(k), "n"), ...(x(k) ? { t: "a" } : { t: "b", ...(y(k) ? { m: "m" } : {}) }) })
export const booleanTag = (k: number): string => showB({ n: positive(n(k), "n"), ...(x(k) ? { ok: true } : { ok: false }) })
type O = { readonly t: "a"; readonly n?: number } | { readonly t: "b"; readonly n?: number }
export const optionalField = (k: number): string => { const o: O = { ...(y(k) ? { n: positive(n(k), "n") } : {}), ...(x(k) ? { t: "a" } : { t: "b" }) }; return o.t === "a" ? `a${o.n ?? -1}` : `b${o.n ?? -1}` }

// The variants have the field at two types: the literal is the union the checker gives it, which is converted.
type D = { readonly t: "a"; readonly n: number } | { readonly t: "b"; readonly n: number | string }
export const twoTypes = (k: number): string => { const d: D = { n: positive(n(k), "n"), ...(x(k) ? { t: "a" } : { t: "b" }) }; return d.t === "a" ? `a${d.n}` : typeof d.n === "number" ? `b${d.n}` : d.n }

// Beside the conditional: a function, a call that takes one, an assertion.
type F = { readonly t: "a"; readonly f: (v: number) => number } | { readonly t: "b"; readonly f: (v: number) => number }
export const closure = (k: number): string => { const v: F = { f: (w) => w + k, ...(x(k) ? { t: "a" } : { t: "b" }) }; if (v.t === "a") { const f = v.f; return `a${f(1)}` } const g = v.f; return `b${g(2)}` }
type L = { readonly t: "a"; readonly n: readonly number[] } | { readonly t: "b"; readonly n: readonly number[] }
const showL = (v: L): string => (v.t === "a" ? `a${v.n.length}${v.n[1] ?? 0}` : `b${v.n.length}${v.n[1] ?? 0}`)
export const mapped = (k: number): string => showL({ ...(x(k) ? { t: "a" } : { t: "b" }), n: [1, 2].map((w) => w + k) })
export const asserted = (k: number): string => { const m: number | undefined = y(k) ? k : 7; return show({ ...(x(k) ? { t: "a" } : { t: "b" }), n: m! }) }

// Where it lands.
export const underNil = (k: number): string => maybe({ n: positive(n(k), "n"), ...(x(k) ? { t: "a" } : { t: "b" }) })
export const inList = (k: number): string => { const vs: readonly V[] = [{ n: positive(n(k), "n"), ...(x(k) ? { t: "a" } : { t: "b" }) }, { t: "b", n: 1 }]; let s = ""; for (const v of vs) s += show(v); return s }
export const inRecord = (k: number): string => { const o: { readonly v: V } = { v: { n: positive(n(k), "n"), ...(x(k) ? { t: "a" } : { t: "b" }) } }; return show(o.v) }
export const inferred = (k: number): string => { const v = { n: positive(n(k), "n"), ...(x(k) ? { t: "a" as const } : { t: "b" as const }) }; return show(v) }
export const spreadAgain = (k: number): string => { const v: V = { n: positive(n(k), "n"), ...(x(k) ? { t: "a" } : { t: "b" }) }; return v.t === "a" ? show({ ...v, n: v.n + 1 }) : show(v) }

// Module constants: the reference run evaluates the merge. A `false…` one claims a tag that its value is not.
const yes: boolean = "yes".length > 0
export const constantTrue: L = { n: [1, 2].map((w) => w + 1), ...(yes ? { t: "b" } : { t: "a" }) }
export const falseConstant: L = { n: [1, 2].map((w) => w + 1), ...(yes ? { t: "b" as string as "a" } : { t: "b" }) }
export const readConstant = (k: number): string => `${showL(constantTrue)}${k}`
// The tag is given twice, and the later one counts.
export const constantTwice: V = { t: "a", n: [1, 2].map((w) => w + 1).length, ...(yes ? { t: "b" } : {}) }
export const readTwice = (k: number): string => `${show(constantTwice)}${k}`
// A claimed tag beside a source that may fail: a failure of the model where it is false.
export const claimed = (k: number): string => show({ n: positive(k + 1, "n"), ...(x(k) ? { t: (y(k) ? "a" : "b") as string as "a" } : { t: "b" }) })

// What the value has: only the keys written, so `m` of the wider union is absent.
type M = { readonly t: "a"; readonly n: number; readonly m?: number } | { readonly t: "b"; readonly n: number; readonly m?: number }
export const exact = (k: number): string => { const o = { n: 1 }; const v: V = { ...o, n: positive(n(k), "n"), ...(x(k) ? { t: "a" } : { t: "b" }) }; const m: M = v; return m.t === "a" ? `a${m.n}${m.m ?? -1}` : `b${m.n}${m.m ?? -1}` }
// A type predicate says a constant that one variant has and the other does not: it is checked, whichever is made.
interface Optional { readonly n: number; readonly c?: string }
const isX = (o: Optional): o is Optional & { readonly c: "x" } => o.c === "x"
type C = { readonly t: "a"; readonly n: number; readonly c: "x" } | { readonly t: "b"; readonly n: number; readonly c: string }
export const claimedConstant = (k: number): string => { const o: Optional = k === 2 ? { n: k } : { n: k, c: "x" }; if (!isX(o)) return "-"; const v: C = { ...o, n: positive(n(k), "n"), ...(x(k) ? { t: "a" } : { t: "b" }) }; return v.t === "a" ? `a${v.n}${v.c}` : `b${v.n}${v.c}` }
// A type predicate adds a field that the record inside does not have, and the variant does not ask for it.
interface Bare { readonly n: number }
interface Named extends Bare { readonly s: number }
const isNamed = (b: Bare): b is Named => b.n !== 2
const isHolder = (h: { readonly r: Bare }): h is { readonly r: Named } => h.r.n !== 2
type R = { readonly t: "a"; readonly n: number; readonly r: Bare } | { readonly t: "b"; readonly n: number; readonly r: Bare }
const showR = (v: R): string => (v.t === "a" ? `a${v.n}${v.r.n}` : `b${v.n}${v.r.n}`)
export const heldInside = (k: number): string => { const h: { readonly r: Bare } = { r: { n: k } }; if (!isHolder(h)) return "-"; return showR({ ...h, n: positive(n(k), "n"), ...(x(k) ? { t: "a" } : { t: "b" }) }) }
export const heldMade = (k: number): string => { const b: Bare = { n: k }; if (!isNamed(b)) return "-"; const h = { r: b }; return showR({ ...h, n: positive(n(k), "n"), ...(x(k) ? { t: "a" } : { t: "b" }) }) }
