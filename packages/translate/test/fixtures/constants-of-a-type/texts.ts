// Constants, tags and names whose text is no identifier. None of it is in the id of a declaration, and each reads as Node has it.
export const theme = { primary: "#ff0000", text: "#000", none: "" } as const
export function table(n: number): number { return (n > 1 ? theme.primary : theme.text).length + theme.none.length }

type Hash = { readonly k: "A#b"; readonly n: number } | { readonly k: "c-d e/f.g"; readonly n: number }
export function unionOfHashes(n: number): number { const u: Hash = n > 1 ? { k: "A#b", n } : { k: "c-d e/f.g", n }; return u.k === "A#b" ? u.k.length : u.n + 100 }
export function unnamedUnion(n: number): number { const u: { readonly k: "#"; readonly n: number } | { readonly k: "'\"`\\"; readonly n: number } = n > 1 ? { k: "#", n } : { k: "'\"`\\", n }; return u.k.length }

const same = (a: string, b: string): boolean => a === b
const quoted = (n: number): { readonly q: "'\"`\\"; readonly n: number } => ({ q: "'\"`\\", n })
export function quotes(n: number): number { return quoted(n).q.length + (same(quoted(n).q, "'\"`\\") ? n : 0) }
const broken = (n: number): { readonly q: "a\nb\r\n\t-/ -- «x»"; readonly n: number } => ({ q: "a\nb\r\n\t-/ -- «x»", n })
export function breaks(n: number): number { return broken(n).q.length + broken(n).n }
const surrogate = (n: number): { readonly q: "\uD800"; readonly n: number } => ({ q: "\uD800", n })
export function lone(n: number): number { return same(surrogate(n).q, "\uD800") ? n + surrogate(n).q.length : -1 }
const other = (n: number): { readonly q: "\uD801"; readonly n: number } => ({ q: "\uD801", n })
export function otherLone(n: number): number { return same(other(n).q, surrogate(n).q) ? -1 : n }
const pair = (n: number): { readonly q: "\u{1F600}"; readonly n: number } => ({ q: "\u{1F600}", n })
export function astral(n: number): number { return pair(n).q.length + pair(n).n }

const empty = (n: number): { readonly q: ""; readonly n: number } => ({ q: "", n })
export function nothing(n: number): number { return empty(n).q === "" ? n : -1 }

// Two records that differ in one constant alone: in its kind, or in the last character of a long one.
const flag = (n: number): { readonly q: true; readonly n: number } => ({ q: true, n })
const word = (n: number): { readonly q: "true"; readonly n: number } => ({ q: "true", n })
export function kinds(n: number): number { return (flag(n).q ? 1 : 0) + word(n).q.length }
const longA = (n: number): { readonly q: "a text that is much longer than the part of a name it may take, and that ends with an A"; readonly n: number } => ({ q: "a text that is much longer than the part of a name it may take, and that ends with an A", n })
const longB = (n: number): { readonly q: "a text that is much longer than the part of a name it may take, and that ends with an B"; readonly n: number } => ({ q: "a text that is much longer than the part of a name it may take, and that ends with an B", n })
export function long(n: number): number { return same(longA(n).q, longB(n).q) ? -1 : longA(n).q.length + n }

// The other places a text of the program names a declaration: the members of an enum, the names of fields, the argument of a generic type.
type Mode = "#a" | "b#"
const mode = (n: number): Mode => (n > 1 ? "#a" : "b#")
export function members(n: number): number { return mode(n) === "#a" ? 1 : 2 }
export function fieldNames(n: number): number { const o = { "a#b": n, "c d": 1 }; return o["a#b"] + o["c d"] }
interface Box<T> { readonly v: T; readonly next: Box<T> | null }
export function argument(n: number): number { const b: Box<"#a"> = { v: "#a", next: null }; return b.v.length + n }
const first = <K extends string>(k: K, n: number): { readonly k: K; readonly n: number } => ({ k, n })
export function instance(n: number): number { return first("#a", n).k.length + first("#b", n).n }
// The words of two records are one text, "ABC": the digest tells them apart.
const early = (n: number): { readonly _tag: "A"; readonly j: "BC"; readonly n: number } => ({ _tag: "A", j: "BC", n })
const late = (n: number): { readonly _tag: "AB"; readonly j: "C"; readonly n: number } => ({ _tag: "AB", j: "C", n })
export function oneText(n: number): number { return early(n)._tag.length * 10 + late(n)._tag.length + (same(early(n).j, late(n).j) ? 100 : 0) }
// The name of a record with the tag "N" says it, and the same words are the name of "N!": that one says its tag in the digest.
const plainTag = (n: number): { readonly _tag: "N"; readonly m: number } => ({ _tag: "N", m: n })
const marked = (n: number): { readonly _tag: "N!"; readonly m: number } => ({ _tag: "N!", m: n })
export function wordTag(n: number): number { return plainTag(n)._tag.length * 10 + marked(n)._tag.length }
