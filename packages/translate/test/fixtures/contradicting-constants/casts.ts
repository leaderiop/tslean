// Casts that claim a part of a union, or a constant of a wider property (T-P6-576). `…E`: the claim is true of the value, `…D`: it is false.
type Circle = { readonly kind: "circle"; readonly r: number }
type Square = { readonly kind: "square"; readonly s: number }
type Line = { readonly kind: "line"; readonly l: number }
type Shape = Circle | Square | Line
type Flat = Circle | Square
const area = (f: Flat): number => (f.kind === "circle" ? f.r * 3 : f.s * f.s)
const isFlat = (s: Shape): s is Flat => s.kind !== "line"
export function pred(s: Shape): number { return isFlat(s) ? area(s) : 0 }
export function plain(s: Shape): number { return area(s as Flat) }
export function local(s: Shape): number { const f = s as Flat; return area(f) }
export function listed(xs: readonly Shape[]): number { return (xs as readonly Flat[]).map((x) => area(x)).length }
export function field(o: { readonly v: Shape }): number { return area((o as { readonly v: Flat }).v) }
export function opt(s: Shape | undefined): number { const f = s as Flat | undefined; return f === undefined ? 0 : area(f) }
export function excluded(s: Shape): number { return area(s as Exclude<Shape, Line>) }
export function returned(s: Shape): Flat { return s as Flat }
export function mapped(m: ReadonlyMap<string, Shape>): number { const f = (m as ReadonlyMap<string, Flat>).get("a"); return f === undefined ? 0 : area(f) }
export function tupled(t: readonly [Shape, number]): number { return area((t as readonly [Flat, number])[0]) }
type E2 = { readonly type: "add"; readonly level: "info" | "warn" } | { readonly type: "del"; readonly level: "info" }
type E1 = { readonly type: "add"; readonly level: "info" } | { readonly type: "del"; readonly level: "info" }
export function wider(e: E2): string { return (e as E1).level }
const C: Shape = { kind: "circle", r: 2 }
const L: Shape = { kind: "line", l: 5 }
const SQ: Shape = { kind: "square", s: 3 }
export function plainE(): number { return plain(C) + plain(SQ) }
export function plainD(): number { return plain(L) }
export function localE(): number { return local(C) }
export function localD(): number { return local(L) }
export function listedE(): number { return listed([C, SQ]) }
export function listedD(): number { return listed([C, L]) }
export function fieldE(): number { return field({ v: SQ }) }
export function fieldD(): number { return field({ v: L }) }
export function optE(): number { return opt(undefined) + opt(C) }
export function optD(): number { return opt(L) }
export function excludedE(): number { return excluded(C) }
export function excludedD(): number { return excluded(L) }
export function returnedE(): string { return returned(C).kind }
export function returnedD(): string { return returned(L).kind }
export function mappedD(): number { return mapped(new Map([["a", L]])) }
export function tupledE(): number { return tupled([SQ, 1]) }
export function tupledD(): number { return tupled([L, 1]) }
export function widerE(): string { return wider({ type: "add", level: "info" }) + wider({ type: "del", level: "info" }) }
export function widerD(): string { return wider({ type: "add", level: "warn" }) }
export function presentE(): number { const s: Shape | undefined = [C, L][0]; return area(s as Flat) }
export function presentD(): number { const s: Shape | undefined = [C, L][1]; return area(s as Flat) }
export function fnE(): number { const g = ((s: Shape): Shape => s) as (s: Shape) => Flat; return area(g(C)) }
const K = C as Flat
export function constE(): number { return area(K) }
const KL = [C, SQ] as readonly Shape[] as readonly Flat[]
export function constListE(): number { return KL.length }
export function nestedE(): number { const xs: readonly { readonly s: Shape | null }[] = [{ s: C }, { s: null }]; const f = xs as readonly { readonly s: Flat | null }[]; let n = 0; for (const x of f) if (x.s !== null) n = n + area(x.s); return n }
export function widerDelE(): string { return wider({ type: "del", level: "info" }) }
export function widerListE(): number { const xs: readonly E2[] = [{ type: "add", level: "info" }]; return (xs as readonly E1[]).length }
export function widerListD(): number { const xs: readonly E2[] = [{ type: "add", level: "warn" }]; return (xs as readonly E1[]).length }
type E3 = E2 | { readonly type: "nop"; readonly n: number }
export function widerPartE(): string { const e: E3 = { type: "add", level: "info" }; const h = (x: E3): string => (x as E1).level; return h(e) }
export function widerPartD(): string { const e: E3 = { type: "nop", n: 1 }; const h = (x: E3): string => (x as E1).type; return h(e) }
type Deep2 = { readonly t: "a"; readonly in: { readonly on: boolean; readonly m: number | null } } | { readonly t: "b" }
type Deep1 = { readonly t: "a"; readonly in: { readonly on: true; readonly m: number } } | { readonly t: "b" }
const deepIn = (d: Deep2): number => { const x = d as Deep1; return x.t === "a" ? x.in.m : 0 }
export function deepE(): number { return deepIn({ t: "a", in: { on: true, m: 4 } }) + deepIn({ t: "b" }) }
export function deepD(): number { return deepIn({ t: "a", in: { on: false, m: 4 } }) }
export function deepNilD(): number | null { return deepIn({ t: "a", in: { on: true, m: null } }) }
export function oneE(): string { const e: E2 = { type: "add", level: "info" }; const h = (x: E2): string => (x as { readonly type: "add"; readonly level: "info" }).level; return h(e) }
export function oneD(): string { const e: E2 = { type: "add", level: "warn" }; const h = (x: E2): string => (x as { readonly type: "add"; readonly level: "info" }).level; return h(e) }
type Said = { readonly t: "a"; readonly p: "1" } | { readonly t: "b"; readonly p: "1" }
type RecW = { readonly t: "a"; readonly p: "1" | "2"; readonly x: number }
const recP = (h: RecW): string => { const f = h as Said; return f.p }
export function recPE(): string { return recP({ t: "a", p: "1", x: 2 }) }
export function recPD(): string { return recP({ t: "a", p: "2", x: 2 }) }
type OptW = { readonly t: "a"; readonly p?: "1" | "2" } | { readonly t: "b" }
type OptN = { readonly t: "a"; readonly p?: "1" } | { readonly t: "b" }
const optN = (h: OptW): string => { const f = h as OptN; return f.t === "a" ? f.p ?? "none" : "b" }
export function optNE(): string { return optN({ t: "a", p: "1" }) + optN({ t: "a" }) + optN({ t: "b" }) }
export function optND(): string { return optN({ t: "a", p: "2" }) }
type OptR = { readonly t: "a"; readonly p: "1" } | { readonly t: "b" }
const optR = (h: OptW): string => { const f = h as OptR; return f.t === "a" ? f.p : "b" }
export function optRE(): string { return optR({ t: "a", p: "1" }) + optR({ t: "b" }) }
export function optRD(): string { return String(optR({ t: "a" })) }
const mappedTwo = (m: ReadonlyMap<string, Shape>, k: string): number => { const f = (m as ReadonlyMap<string, Flat>).get(k); return f === undefined ? 0 : area(f) }
export function mappedE(): number { const m: ReadonlyMap<string, Shape> = new Map([["a", C]]); return mappedTwo(m, "a") + mappedTwo(m, "b") }
export function predE(): number { return pred(C) + pred(SQ) + pred(L) }
const eitherL = (e: E2): string => { const { level } = e as E1; return level }
export function takenApartE(): string { return eitherL({ type: "add", level: "info" }) }
export function takenApartD(): string { return eitherL({ type: "add", level: "warn" }) }
const fieldW = (o: { readonly e: E2 }): string => (o as { readonly e: E1 }).e.level
export function widerFieldE(): string { return fieldW({ e: { type: "add", level: "info" } }) }
export function widerFieldD(): string { return fieldW({ e: { type: "add", level: "warn" } }) }
const mapW = (m: ReadonlyMap<string, E2>): string => (m as ReadonlyMap<string, E1>).get("a")?.level ?? "none"
export function widerMapE(): string { return mapW(new Map<string, E2>([["a", { type: "add", level: "info" }]])) }
export function widerMapD(): string { return mapW(new Map<string, E2>([["a", { type: "add", level: "warn" }]])) }
const optW = (e: E2 | undefined): string => (e as E1 | undefined)?.level ?? "none"
export function widerOptE(): string { return optW({ type: "del", level: "info" }) + optW(undefined) }
export function widerOptD(): string { return optW({ type: "add", level: "warn" }) }
const tupleW = (t: readonly [E2, number]): string => (t as readonly [E1, number])[0].level
export function widerTupleE(): string { return tupleW([{ type: "add", level: "info" }, 1]) }
export function widerTupleD(): string { return tupleW([{ type: "add", level: "warn" }, 1]) }
const KF = (L as Shape) as Flat
export function constFalseD(): number { return area(KF) }
const KW = ({ type: "add", level: "warn" } as E2) as E1
export function constWiderD(): string { return KW.level }

// The parts that a cast or a predicate claims of other values than a union (each was refused before).
const texts = (xs: readonly (string | number)[]): number => { let n = 0; for (const x of xs as readonly number[]) n = n + x; return n }
export function kindsE(): number { return texts([1, 2]) }
export function kindsD(): number { return texts(["s"]) }
type InA = { readonly g: "a"; readonly z: number }
type In = InA | { readonly g: "b"; readonly z: number }
type OutS = { readonly o: "x"; readonly b: In } | { readonly o: "y"; readonly n: number }
type OutA = { readonly o: "x"; readonly b: InA } | { readonly o: "y"; readonly n: number }
const armOf = (u: OutS): string => (u as { readonly o: "x"; readonly b: InA }).b.g
export function armE(): string { return armOf({ o: "x", b: { g: "a", z: 1 } }) }
export function armD(): string { return armOf({ o: "x", b: { g: "b", z: 1 } }) }
const variantOf = (b: In): string => { const x: { readonly o: "x"; readonly b: In } = { o: "x", b }; const c = x as OutA; return c.o === "x" ? c.b.g : "" }
export function variantE(): string { return variantOf({ g: "a", z: 1 }) }
export function variantD(): string { return variantOf({ g: "b", z: 1 }) }
type Wide = { readonly k: "a"; readonly n: number | string } | { readonly k: "b"; readonly n: number } | { readonly k: "c"; readonly s: string }
type Numbers = { readonly k: "a"; readonly n: number } | { readonly k: "b"; readonly n: number }
const filtered = (us: readonly Wide[]): number => us.filter((u): u is Numbers => u.k !== "c").length
export function filteredE(): number { return filtered([{ k: "a", n: 1 }, { k: "b", n: 2 }, { k: "c", s: "s" }]) }
export function filteredD(): number { return filtered([{ k: "a", n: "1" }]) }

// Constants of a module: a false claim is found when the module loads, and refused.
const W: E2 = { type: "add", level: "warn" }
const KT = (W as E2) as E1
export function constWideTagD(): string { return KT.level }
const G: E2 = { type: "add", level: "info" }
const KG = (G as E2) as E1
export function constWiderE(): string { return KG.level }
const strs: readonly (string | number)[] = ["s"]
const nums = strs as readonly number[]
export function constNumbersD(): number { return nums[0] ?? 0 }
const strs2: readonly (string | number)[] = [4]
const nums2 = strs2 as readonly number[]
export function constNumbersE(): number { return nums2[0] ?? 0 }
const deepS: readonly { readonly e: E2 }[] = [{ e: { type: "add", level: "warn" } }]
const deepK = deepS as readonly { readonly e: E1 }[]
export function constDeepD(): number { return deepK.length }
const mapS: ReadonlyMap<string, E2> = new Map<string, E2>([["a", { type: "add", level: "warn" }]])
const mapK = mapS as ReadonlyMap<string, E1>
export function constMapD(): number { return mapK.size }
const tupS: readonly [string | number, number] = ["s", 1]
const tupK = tupS as readonly [number, number]
export function constTupD(): number { return tupK[1] }
type K3 = { readonly k: "a"; readonly n: number | null } | { readonly k: "b" }
type K4 = { readonly k: "a"; readonly n: number } | { readonly k: "b" }
const nilS: readonly K3[] = [{ k: "a", n: null }]
const nilK = nilS as readonly K4[]
export function constNilD(): number { return nilK.length }

// A target with a variant that no value of the source is, one whose variants the value cannot be told by, and one with a property that the value lacks.
type E4 = E1 | { readonly type: "none"; readonly at: number }
const unmet = (e: E2): string => { const f = e as E4; return f.type === "none" ? "none" : f.type === "add" ? f.level : "del" }
export function unmetE(): string { return unmet({ type: "add", level: "info" }) }
export function unmetD(): string { return unmet({ type: "add", level: "warn" }) }
type Split = { readonly level: "info"; readonly type: "add" | "del" } | { readonly level: "warn"; readonly type: "add" | "del" }
const split = (e: E2): string => { const f = e as Split; return f.level }
export function splitE(): string { return split({ type: "add", level: "warn" }) }
type More1 = { readonly type: "add"; readonly level: "info"; readonly at: number } | { readonly type: "del"; readonly level: "info" }
const lacks = (e: E2): string => { const f = e as More1; return f.type === "add" ? String(f.at === undefined) : f.level }
export function lacksD(): string { return lacks({ type: "add", level: "info" }) }
type One = { readonly type: "add"; readonly level: "info" | "warn" }
const lacksOne = (e: One): string => { const f = e as More1; return f.type === "add" ? String(f.at === undefined) : f.level }
export function lacksOneD(): string { return lacksOne({ type: "add", level: "info" }) }
type Maybe = { readonly type: "add"; readonly at?: number } | { readonly type: "del" }
type Sure = { readonly type: "add"; readonly at: number } | { readonly type: "del" }
const maybeS: readonly Maybe[] = [{ type: "add" }]
const sureK = maybeS as readonly Sure[]
export function constAbsentD(): number { return sureK.length }
const maybeT: readonly Maybe[] = [{ type: "add", at: 1 }, { type: "del" }]
const sureT = maybeT as readonly Sure[]
export function constPresentE(): number { return sureT.length }
const recordS: readonly { readonly at?: number }[] = [{}]
const recordK = recordS as readonly { readonly at: number }[]
export function constRecordD(): number { return recordK.length }
type Levels = { readonly type: "add"; readonly level: "info" } | { readonly type: "add"; readonly level: "warn" }
const levels = (e: E2): string => { const f = e as Levels; return f.level }
export function levelsE(): string { return levels({ type: "add", level: "warn" }) }
// A record that can be two variants of the target: with the first one taken, a true claim about the second fails.
type Either = { readonly type: "add" | "del"; readonly n: number }
type Apart = { readonly type: "add"; readonly n: number } | { readonly type: "del"; readonly n: number }
const apart = (e: Either): string => { const f = e as Apart; return f.type === "add" ? "add" : "del" }
export function apartE(): string { return apart({ type: "del", n: 1 }) }
