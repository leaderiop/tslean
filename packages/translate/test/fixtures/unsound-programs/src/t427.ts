// T-P6-427, row narrowing-find: a predicate given to find, filter or every that claims what is false. The model holds no claim: it
// keeps the value and checks it wherever the claimed type is needed, so each form gives Node's value, or stops, or is refused. A new
// rule that takes the claim for true turns a row of these red.
const ls: readonly ("a" | "b")[] = ["b", "a"]
export function found(): "a" | undefined { return ls.find((x): x is "a" => x === "b") }
export function sw(): number { const r = found(); if (r === undefined) return 0; switch (r) { case "a": return 1 } }
export function swThrough(): number { const r = found(); let n = 0; if (r !== undefined) { switch (r) { case "a": n = 1 } } return n }
export function swDefault(): number { const r = found(); if (r === undefined) return 0; switch (r) { case "a": return 1; default: return 2 } }
export function isA(): boolean { const r = found(); return r === "a" }
export function isDefinedA(): boolean { const r = found(); return r !== undefined && r === "a" }
export function eqSelf(): boolean { const r = found(); return r === undefined || r === "a" }
export function tern(): number { const r = found(); return r === undefined ? 0 : r === "a" ? 1 : 2 }
export function rec(): number { const m: { readonly a: number } = { a: 1 }; const r = found(); return r === undefined ? 0 : m[r] }
export function tpl(): string { const r = found(); return `${r}` }
export function cast(): number { const r = found() as "a"; return r.length }
export function viaFilter(): readonly "a"[] { return ls.filter((x): x is "a" => x === "b") }
export function firstOfFilter(): boolean { const r = viaFilter()[0]; return r === "a" }
type K = { readonly k: "a"; readonly v: number } | { readonly k: "b"; readonly w: number }
const ks: readonly K[] = [{ k: "b", w: 5 }, { k: "a", v: 7 }]
export function rec2(): number { const r = ks.find((x): x is Extract<K, { k: "a" }> => x.k === "b"); return r === undefined ? 0 : r.v }
export function rec2k(): boolean { const r = ks.find((x): x is Extract<K, { k: "a" }> => x.k === "b"); return r !== undefined && r.k === "a" }
export function direct(): number { const x = ls[0]; const p = (y: "a" | "b"): y is "a" => y === "b"; if (x !== undefined && p(x)) { switch (x) { case "a": return 1 } } return 9 }
const mix: readonly (string | number)[] = [5, "s"]
export function kind(): number { const r = mix.find((x): x is string => x === 5); return r === undefined ? 0 : r.length }
export function kindT(): string { const r = mix.find((x): x is string => x === 5); return typeof r }
export function kindEq(): boolean { const r = mix.find((x): x is string => x === 5); return r !== undefined && typeof r === "string" }
const opt: readonly (string | undefined)[] = [undefined, "s"]
export function undef(): number { const r = opt.filter((x): x is string => x === undefined); return r.length }
export function undefEq(): boolean { const r = opt.filter((x): x is string => x === undefined)[0]; return r === undefined }
export function undefJoin(): boolean { const r = opt.filter((x): x is string => x === undefined); return r.some((x) => x === "s") }
export function nonNull(): boolean { const n: readonly (string | null)[] = [null, "s"]; const r = n.filter((x): x is string => x === null); return r.every((x) => x !== "s") }
export function nullFind(): boolean { const n: readonly (string | null)[] = [null, "s"]; const r = n.find((x): x is string => x === null); return r === undefined }
type R = { readonly n?: number | undefined; readonly k: number }
const rs: readonly R[] = [{ n: undefined, k: 1 }]
type Nk = { readonly n?: number; readonly k: number }
export function key(): boolean { const r = rs.find((x): x is Nk => x.k === 1); if (r === undefined) return false; const m = { n: 0, ...r }; return m.n === 0 }
type OnlyK = { readonly k: number }
const rn: readonly { readonly n?: number; readonly k: number }[] = [{ n: 5, k: 1 }]
export function keyGone(): number { const r = rn.find((x): x is OnlyK & { readonly n?: never } => x.k === 1); if (r === undefined) return -1; const m = { n: 0, ...r }; return m.n }
export function keyText(): string { const r = rn.find((x): x is OnlyK & { readonly n: number } => x.k === 1); return r === undefined ? "" : String(r.n) }
const nums: readonly (1 | 2)[] = [2, 1]
export function num(): number { const r = nums.find((x): x is 1 => x === 2); return r === undefined ? 0 : r + 1 }
export function numIdx(): number { const t = [10, 20, 30] as const; const r = nums.find((x): x is 1 => x === 2); return r === undefined ? 0 : t[r] }
export function numTuple(): boolean { const t = [10, 20, 30] as const; const r = nums.find((x): x is 1 => x === 2); return r !== undefined && t[r] === 20 }
export function boolT(): boolean { const b: readonly boolean[] = [false, true]; const r = b.find((x): x is true => x === false); return r === undefined ? true : r }
export function never(): number { const r = nums.find((x): x is 1 => x === 2); if (r === undefined) return 0; switch (r) { case 1: return 1; default: { const z: never = r; return z } } }
export function mapKey(): number { const m = new Map<"a" | "b", number>([["a", 1], ["b", 2]]); const l: ("a" | "b")[] = ["b"]; const r = l.find((x): x is "a" => x === "b"); return r === undefined ? 0 : m.get(r) ?? 0 }
export function recKey(): number { const l: ("a" | "b")[] = ["b"]; const o: Record<"a" | "b", number> = { a: 1, b: 2 }; const r = l.find((x): x is "a" => x === "b"); return r === undefined ? 0 : o[r] }
export function part(): number { const l: ("a" | "b")[] = ["b"]; const r = l.filter((x): x is "a" => x === "b"); let s = 0; for (const x of r) { switch (x) { case "a": s = 1 } } return s }
export function every(): number { const l: ("a" | "b")[] = ["b"]; if (l.every((x): x is "a" => x === "b")) { const f = l[0]; if (f !== undefined) { switch (f) { case "a": return 1 } } } return 3 }
export function condExh(): number { const l: ("a" | "b")[] = ["b"]; const r = l.find((x): x is "a" => x === "b"); return r === undefined ? 0 : r === "a" ? 1 : 2 }
export function tagOf(): string { type K = { readonly k: "a"; readonly v: number } | { readonly k: "b"; readonly v: number }; const ks: readonly K[] = [{ k: "b", v: 5 }]; const r = ks.find((x): x is Extract<K, { k: "a" }> => x.k === "b"); return r === undefined ? "" : r.k }
export function tagV(): string { type K = { readonly k: "a"; readonly v: number } | { readonly k: "b"; readonly v: number }; const ks: readonly K[] = [{ k: "b", v: 5 }]; const r = ks.filter((x): x is Extract<K, { k: "a" }> => x.k === "b"); return r.map((x) => x.k).join("") }
