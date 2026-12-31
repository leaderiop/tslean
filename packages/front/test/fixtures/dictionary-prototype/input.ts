// A dictionary from outside, read by key (T-P6-432, EL-COMP-007 §10). The model reads the own keys; Node goes on to the prototype.
type D = Readonly<Record<string, number>>
type Bag = { readonly tags: D; readonly n: number }

/* One value from outside, one entry. */
export const byLiteral = (d: D): number => d["x"] ?? 0
export const byName = (d: D): number => d.x ?? 0
export const byValue = (d: D, k: string): number => d[k] ?? 0
export const orDefault = (d: D): number => d["x"] || 0
export const absent = (d: D): boolean => d["x"] === undefined
export const kept = (d: D): number => { const v = d["x"]; return v === undefined ? 0 : v }
export const optional = (d: D | undefined): number => d?.["x"] ?? 0
export const ofPartial = (d: Readonly<Partial<Record<string, number>>>): number => d["x"] ?? 0
export const inRecord = (b: Bag): number => b.tags["x"] ?? 0
export const inList = (ds: readonly D[]): number => ds.reduce((n, d) => n + (d["x"] ?? 0), 0)
export const ofCall = (f: () => D): number => f()["x"] ?? 0
const read = (d: D): number => d["x"] ?? 0
export const throughHelper = (d: D): number => read(d)

/* Two reads in one entry, a deep value, and one entry for each of two values. */
export const twice = (d: D): number => {
  const a = d["x"] ?? 0
  return a + (d["y"] ?? 0)
}
export const nested = (d: Readonly<Record<string, D>>): number => d["a"]?.["x"] ?? 0
export const either = (d: D, e: D, first: boolean): number => { const c = first ? d : e; return c["x"] ?? 0 }

/* An `in` and a read by key of one value. */
const hasText = (v: unknown): boolean => typeof v === "object" && v !== null && !Array.isArray(v) && "toString" in v
export const both = (d: D): boolean => d["x"] === undefined && hasText(d)

/* A key of `Object.prototype`: the model stops where Node gives the inherited member, so nothing false is proven. */
export const inheritedText = (d: D): number => d["toString"] ?? 0
export const inheritedMaker = (d: D): boolean => d["constructor"] === undefined
export const inheritedLink = (d: D): boolean => d["__proto__"] === undefined

/* The prototype cannot matter. */
export const madeHere = (): number => { const d: D = { y: 1 }; return d["x"] ?? 0 }
export const grouped = (xs: readonly number[]): number => Object.groupBy(xs, (n) => String(n))["x"]?.length ?? 0
export const copied = (d: D): number => { const c: D = Object.fromEntries(Object.entries(d)); return c["x"] ?? 0 }
export const entriesOnly = (d: D): number => { let n = 0; for (const e of Object.entries(d)) n += e[1]; return n }
export const ownInLoop = (d: D): number => { let n = 0; for (const e of Object.entries(d)) n += d[e[0]] ?? 0; return n }
export const ownInCallback = (d: D): readonly number[] => Object.entries(d).map(([k]) => d[k] ?? 0)
export const ownInTwo = (d: D, e: D): number =>
  Object.entries(d).reduce((n, p) => n + p[1], 0) + Object.entries(d).filter(([k]) => d[k] === 1).length + Object.entries(e).filter(([k]) => e[k] === 1).length
export const ownInSort = (d: D): readonly number[] => Object.entries(d).toSorted((a, b) => (d[a[0]] ?? 0) - b[1]).map((e) => e[1])
export const sizeOf = (m: ReadonlyMap<string, D>): number => m.size
export const firstOf = (ds: readonly D[]): number => (ds[0] === undefined ? 0 : 1)
export const besideOne = (b: Bag): number => b.n
export const ofMap = (m: ReadonlyMap<string, number>): number => m.get("x") ?? 0

/* The key of an entry of another dictionary, or of no entry. */
export const keyOfOther = (d: D, e: D): number => { let n = 0; for (const p of Object.entries(e)) n += d[p[0]] ?? 0; return n }
export const otherAfter = (d: D, e: D): number => { let c = d; let n = 0; for (const p of Object.entries(c)) { c = e; n += c[p[0]] ?? 0 } return n }
export const valueAsKey = (d: Readonly<Record<string, string>>): readonly boolean[] => Object.entries(d).map(([, v]) => d[v] === undefined)

export const keyOfFirst = (d: D, e: D): number => Object.entries(d).filter(([k]) => d[k] === 1).length + Object.entries(e).filter(([k]) => d[k] === undefined).length
export const changedKey = (d: D): number => { let n = 0; for (const p of Object.entries(d)) { let k = p[0]; k = k + "x"; n += d[k] ?? 0 } return n }
export const changedEntry = (d: D): number => { let n = 0; for (let p of Object.entries(d)) { p = ["x", 1]; n += d[p[0]] ?? 0 } return n }
export const folded = (d: D): number =>
  Object.entries(d).reduce((a, p) => [a[0] + "x", a[1] + p[1] + (d[a[0]] ?? 0)] as const, ["", 0] as readonly [string, number])[1]
export const deepOwn = (d: Readonly<Record<string, D>>): readonly number[] => Object.entries(d).map(([k]) => d[k]?.["x"] ?? 0)
/* An own key too, of the second parameter: an entry that is not needed. */
export const ownOfSecond = (d: D): readonly number[] => Object.entries(d).toSorted((a, b) => a[1] - (d[b[0]] ?? 0)).map((e) => e[1])

/* The keys of `Object.keys(d)` (T-P6-786): own keys of `d`, and of no other dictionary. */
export const ownKeys = (d: D): number => { let n = 0; for (const k of Object.keys(d)) n += d[k] ?? 0; return n }
export const ownKeysCallback = (d: D): readonly number[] => Object.keys(d).map((k) => d[k] ?? 0)
export const keysOfOther = (d: D, e: D): number => { let n = 0; for (const k of Object.keys(e)) n += d[k] ?? 0; return n }
export const keysThenOther = (d: D, e: D): number => { let c = d; let n = 0; for (const k of Object.keys(c)) { c = e; n += c[k] ?? 0 } return n }
export const keysOfOtherCallback = (d: D, e: D): readonly number[] => Object.keys(e).map((k) => d[k] ?? 0)
export const keyGivenAnother = (d: D): number => { let n = 0; for (let k of Object.keys(d)) { k = "x"; n += d[k] ?? 0 } return n }
export const keyWithText = (d: D): number => { let n = 0; for (const k of Object.keys(d)) n += d[k + ""] ?? 0; return n }
export const keyLonger = (d: D): number => { let n = 0; for (const k of Object.keys(d)) { const longer = k + "x"; n += d[longer] ?? 0 } return n }
export const keyTrimmed = (d: D): number => { let n = 0; for (const k of Object.keys(d)) n += d[k.trim()] ?? 0; return n }
export const keyRenamed = (d: D): number => { let n = 0; for (const k of Object.keys(d)) { const same = k; n += d[same] ?? 0 } return n }
export const keysInVariable = (d: D): number => { const ks = Object.keys(d); let n = 0; for (const k of ks) n += d[k] ?? 0; return n }
export const keysSorted = (d: D): number => { let n = 0; for (const k of Object.keys(d).toSorted()) n += d[k] ?? 0; return n }
export const keysFiltered = (d: D): number => { let n = 0; for (const k of Object.keys(d).filter((w) => w !== "y")) n += d[k] ?? 0; return n }
export const keysMapped = (d: D): number => { let n = 0; for (const k of Object.keys(d).map((w) => w + "x")) n += d[k] ?? 0; return n }
export const keysJoined = (d: D): number => { let n = 0; for (const k of Object.keys(d).concat(["x"])) n += d[k] ?? 0; return n }
export const keysSpread = (d: D): number => { let n = 0; for (const k of [...Object.keys(d), "x"]) n += d[k] ?? 0; return n }
export const keysFolded = (d: D): string => Object.keys(d).reduce((a, k) => a + k + String(d[a] ?? 0), "")
export const keyOfDeeper = (d: Readonly<Record<string, D>>): readonly number[] => Object.keys(d).map((k) => d["a"]?.[k] ?? 0)
export const valueOfValues = (d: Readonly<Record<string, string>>): readonly boolean[] => Object.values(d).map((v) => d[v] === undefined)
export const keyOutside = (d: D): number => { let last = "x"; for (const k of Object.keys(d)) last = k; return d[last] ?? 0 }
export const deletedByGiven = (d: Record<string, number>, f: (d: Record<string, number>, k: string) => void): number => { let n = 0; for (const k of Object.keys(d)) { f(d, k); n += d[k] ?? 0 } return n }

/* Refused before a prototype is asked. */
export const taken = (d: D): number => { const { x } = d; return x ?? 0 }
export const spread = (d: D): number => { const c: D = { ...d }; return c["x"] ?? 0 }
export const everyKey = (d: D): number => { let n = 0; for (const k in d) n += d[k] ?? 0; return n }
export const inheritedName = (d: D): boolean => d.toString === undefined
export const asked = (d: D): boolean => "x" in d
