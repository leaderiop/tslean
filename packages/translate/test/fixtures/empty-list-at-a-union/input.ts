/** T-P6-306: `[]` at a union that holds a list is the empty list of that member. */
interface Rec { readonly v: string | readonly string[]; readonly n: number }
type Names = readonly string[]
type Text = string | Names

function show(x: string | readonly string[] | null | undefined): number { return x === undefined ? 900 : x === null ? 800 : typeof x === "string" ? x.length : x.length + 100 }
function made(): string | string[] { return [] }
export function returned(n: number): number { return show(made()) + n }
export function local(n: number): number { const x: string | string[] = []; return show(x) + n }
export function argument(n: number): number { return show([]) + n }
function arm(c: boolean): string | string[] { return c ? [] : ["b"] }
export function arms(n: number): number { return show(arm(n > 1)) }
function textArm(c: boolean): string | string[] { return c ? [] : "z" }
export function textArms(n: number): number { return show(textArm(n > 1)) }
function orElse(x: string[] | undefined): string | string[] { return x ?? [] }
export function absent(n: number): number { return show(orElse(n > 1 ? undefined : ["a", "b"])) }
function maybe(c: boolean): string | string[] | undefined { return c ? [] : undefined }
export function optional(n: number): number { return show(maybe(n > 1)) }
function orNull(c: boolean): string | string[] | null { return c ? [] : null }
export function nullable(n: number): number { return show(orNull(n > 1)) }
function orTuple(): string | string[] | [] { return [] }
export function emptyTuple(n: number): number { return show(orTuple()) + n }
export function member(n: number): number { const r: Rec = { v: [], n }; return show(r.v) + r.n }
export function items(n: number): number { const xs: readonly (string | readonly string[])[] = [[], "a", ["b"]]; return xs.map((x) => show(x)).reduce((a, b) => a * 2 + b, 0) + n }
export function named(n: number): number { const x: Text = []; return show(x) + n }

// A tuple that its place types stays one, also where the place may be absent.
interface P { readonly x?: number; readonly y?: number }
function pair(c: boolean): readonly [P, number] { return [c ? { x: 1 } : { y: 2 }, 1] }
export function tuple(n: number): number { const [p, k] = pair(n > 1); return (p.x ?? 5) * 10 + (p.y ?? 6) + k }
function pairOrNil(c: boolean): readonly [P, number] | undefined { return [c ? { x: 1 } : { y: 2 }, 1] }
export function tupleUnderNil(n: number): number { const p = pairOrNil(n > 1); return p === undefined ? 0 : (p[0].x ?? 5) * 10 + (p[0].y ?? 6) + p[1] }
