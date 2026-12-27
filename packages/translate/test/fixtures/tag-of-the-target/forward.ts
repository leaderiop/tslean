// A union told apart by `kind` where one told apart by `code` is expected, and back. `backward.ts` has the same declarations in the other order.
type One = { readonly code: "1"; readonly kind: "2"; readonly n: number; readonly m?: string }
type Two = { readonly code: "2"; readonly kind: "1"; readonly xs: readonly number[] }
type Three = { readonly code: "3"; readonly kind: "1" }
type All = One | Two | Three
type Pair = One | Two
const pair = (n: number): Pair => (n > 1 ? { code: "1", kind: "2", n } : n > 0 ? { code: "1", kind: "2", n, m: "abc" } : { code: "2", kind: "1", xs: [n, 1] })
const byCode = (a: All): number => (a.code === "1" ? a.n + (a.m?.length ?? 40) : a.code === "2" ? a.xs.length : 9)
export function param(n: number): number { return byCode(pair(n)) }
export function callback(n: number): number { return [n, 1, 0].map(pair).map(byCode).reduce((x, y) => x + y, 0) }
const apply = (f: (p: Pair) => number, n: number): number => f(pair(n))
export function contra(n: number): number { return apply(byCode, n) }
const make = (f: (n: number) => All, n: number): number => byCode(f(n))
export function co(n: number): number { return make(pair, n) }
export function map(n: number): number { const m: Record<string, All> = { a: pair(n) }; const g = m["a"]; return g === undefined ? 0 : byCode(g) }
export function opt(n: number): number { const p: Pair | undefined = n > 3 ? undefined : pair(n); const a: All | undefined = p; return a === undefined ? 0 : byCode(a) }
export function nul(n: number): number { const p: Pair | null = n > 3 ? null : pair(n); const a: All | null | undefined = p; return a === undefined || a === null ? 0 : byCode(a) }
export function hold(n: number): number { const p: { readonly p: Pair } = { p: pair(n) }; const a: { readonly p: All } = p; return byCode(a.p) }
export function tuple(n: number): number { const p: readonly [Pair, number] = [pair(n), n]; const a: readonly [All, number] = p; return byCode(a[0]) + a[1] }
const isPair = (a: All): a is Pair => a.code !== "3"
const kinds = (p: Pair): number => (p.kind === "2" ? p.n : p.xs.length + p.code.length)
export function pred(n: number): number { const a: All = n > 5 ? { code: "3", kind: "1" } : pair(n); return isPair(a) ? kinds(a) : 77 }
export function preds(n: number): number { const xs: readonly All[] = [pair(n), { code: "3", kind: "1" }]; return xs.filter(isPair).map(kinds).reduce((x, y) => x + y, 0) }
export function cast(n: number): number { const a: All = pair(n); return kinds(a as Pair) }
export function castOne(n: number): number { const a: All = pair(n); return a.code === "1" ? kinds(a as One) : 0 }
export function tern(n: number): number { return byCode(n > 5 ? { code: "3", kind: "1" } : pair(n)) }
type Last = { readonly code: "1"; readonly kind: "1" | "2"; readonly n: number } | { readonly code: "2"; readonly kind: "1" }
const last = (n: number): Last => (n > 2 ? { code: "1", kind: "2", n } : { code: "2", kind: "1" })
export function alone(n: number): number { const t = last(n); return t.code === "1" ? t.n + t.kind.length : 7 }
const all = (n: number): All => (n > 2 ? { code: "3", kind: "1" } : n > 1 ? { code: "2", kind: "1", xs: [n] } : { code: "1", kind: "2", n })
export function nested(n: number): number { const c = all(n); if (c.code === "3") return 33; const d = c; return d.kind === "2" ? d.n : byCode(d) + kinds(d) }
type Narrow = { readonly k: "a"; readonly n: number } | { readonly k: "c"; readonly n: number }
type Wide = { readonly k: "a"; readonly n: number | string } | { readonly k: "b" } | { readonly k: "c"; readonly n: number }
const narrow = (n: number): Narrow => (n > 1 ? { k: "a", n } : { k: "c", n })
export function widerField(n: number): number { const w = widen(narrow(n)); return w.k === "b" ? 0 : w.k === "c" ? w.n + 50 : typeof w.n === "string" ? w.n.length : w.n }
const widen = (n: Narrow): Wide => n
type Tree = { readonly k: "leaf"; readonly n: number } | { readonly k: "node"; readonly l: Tree } | { readonly k: "nil" }
type Inner = Extract<Tree, { k: "node" | "nil" }>
const inner = (n: number): Inner => (n > 1 ? { k: "node", l: { k: "leaf", n } } : { k: "nil" })
const whole = (t: Inner): Tree => t
export function holdsItself(n: number): number { const t = whole(inner(n)); return t.k === "node" ? (t.l.k === "leaf" ? t.l.n : 1) : t.k === "nil" ? 2 : 3 }
const tree = (n: number): Tree => (n > 1 ? { k: "leaf", n } : n > 0 ? { k: "nil" } : { k: "node", l: { k: "leaf", n: 4 } })
const size = (t: Inner | null): number => (t === null ? 0 : t.k === "nil" ? 1 : t.l.k === "leaf" ? t.l.n : 9)
const local = (t: Tree): Inner | null => (t.k !== "leaf" ? t : null)
const ofField = (h: { readonly t: Tree }): Inner | null => (h.t.k !== "leaf" ? h.t : null)
const ofList = (ts: readonly Tree[]): Inner | null => (ts[0] !== undefined && ts[0].k !== "leaf" ? ts[0] : null)
const ofOption = (t: Tree | undefined): Inner | null => (t !== undefined && t.k !== "leaf" ? t : null)
export function someOfItself(n: number): number { const t = tree(n); return size(local(t)) + 10 * size(ofField({ t })) + 100 * size(ofList([t])) + 1000 * size(ofOption(t)) }
export function listedOfItself(n: number): number { return [tree(n), tree(n - 1)].filter((t): t is Inner => t.k !== "leaf").map(size).reduce((x, y) => x + y, 0) }
