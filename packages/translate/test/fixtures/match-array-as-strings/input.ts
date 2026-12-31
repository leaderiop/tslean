/** T-P6-356: a match array where strings are expected. The library types its elements `string`; a capture that took no part is `undefined`.
 * `(b)?` takes no part where there is no `b`. */

// With `g`: every element is a text.
export function result(s: string): readonly string[] { const m = s.match(/a/g); return m === null ? ["n"] : m }
export function writable(s: string): string[] { const m = s.match(/a/g); return m === null ? ["n"] : m }
export function orNull(s: string): readonly string[] | null { return s.match(/[ab]/g) }
export function orNullLocal(s: string): readonly string[] | null { const m = s.match(/[ab]/g); return m }
export function orEmpty(s: string): readonly string[] { return s.match(/[ab]/g) ?? [] }
export function local(s: string): number { const xs: readonly string[] = s.match(/a+/g) ?? []; return xs.length }
export function localText(s: string): string { const xs: readonly string[] = s.match(/[ab]+/g) ?? ["-"]; return xs[0] ?? "none" }
export function assigned(s: string): readonly string[] { let xs: readonly string[] = []; const m = s.match(/[ab]/g); if (m) xs = m; return xs }
const total = (xs: readonly string[]): number => { let n = 0; for (const x of xs) n += x.length; return n }
export function argument(s: string): number { const m = s.match(/a+/g); return m === null ? -1 : total(m) }
export function argumentOr(s: string): number { return total(s.match(/a+/g) ?? []) }
export function spread(s: string): readonly string[] { return ["x", ...(s.match(/a/g) ?? []), "y"] }
export function spreadFound(s: string): readonly string[] { const m = s.match(/a/g); return m === null ? [] : [...m] }
export function conditional(s: string): readonly string[] { return s.length > 2 ? s.match(/[ab]/g) ?? [] : [s] }
export function wider(s: string): readonly (string | number)[] { const m = s.match(/[ab]/g); return m === null ? [1] : m }
export function widerCaptures(s: string): readonly (string | number)[] { const m = s.match(/(a)(b)?/); return m === null ? [1] : m }
export function listedWider(s: string): readonly (readonly (string | number)[])[] { const m = s.match(/[ab]/g); return m === null ? [] : [m] }

// In a record, a tuple, a list and a dictionary.
interface Found { readonly words: readonly string[]; readonly n: number }
export function field(s: string): Found { const m = s.match(/[ab]+/g); return m === null ? { words: [], n: 0 } : { words: m, n: m.length } }
export function fieldOr(s: string): { readonly words: readonly string[] } { return { words: s.match(/(a)(b)?/) ?? [] } }
export function member(s: string): readonly [readonly string[], number] { const m = s.match(/(a)(b)?/); return m === null ? [[], 0] : [m, 1] }
export function listed(s: string): readonly (readonly string[])[] { const m = s.match(/[ab]/g); return m === null ? [] : [m, m] }
export function inTuples(s: string): readonly (readonly [string, readonly string[]])[] { const m = s.match(/(a)(b)?/); return m === null ? [] : [["k", m]] }
const wordsOf = (words: Readonly<Record<string, readonly string[]>>): number => (words["k"] ?? []).length
export function valueOf(s: string): number { const m = s.match(/[ab]/g); return m === null ? -1 : wordsOf({ k: m }) }
const wordsIn = (words: ReadonlyMap<string, readonly string[]>): number => (words.get("k") ?? []).length
export function valueOfMap(s: string): number { const m = s.match(/[ab]/g); if (m === null) return -1; const held = new Map([["k", m]]); return wordsIn(held) }

// A callback, and the members that give an element.
export function lengths(s: string): readonly number[] { const m = s.match(/a+/g); return m === null ? [] : m.map((x) => x.length) }
export function lengthsOr(s: string): readonly number[] { return (s.match(/a+/g) ?? []).map((x) => x.length) }
export function kept(s: string): readonly string[] { return (s.match(/[ab]/g) ?? []).filter((x) => x !== "b") }
export function some(s: string): boolean { return (s.match(/[ab]/g) ?? []).some((x) => x === "b") }
export function every(s: string): boolean { return (s.match(/[ab]/g) ?? []).every((x) => x === "b") }
export function found(s: string): string | undefined { return (s.match(/[ab]+/g) ?? []).find((x) => x.length > 1) }
export function reduced(s: string): number { return (s.match(/[ab]+/g) ?? []).reduce((n, x) => n + x.length, 0) }
const size = (x: string): number => x.length
export function byName(s: string): readonly number[] { return (s.match(/a+/g) ?? []).map(size) }
const isText = (x: string | number): boolean => typeof x === "string"
export function byWider(s: string): readonly boolean[] { return (s.match(/[ab]/g) ?? []).map(isText) }

// The whole match and its captures: one that took no part is a model failure where a string is asked for.
export function captures(s: string): readonly string[] { const m = s.match(/(a)(b)?/); return m === null ? ["n"] : m }
export function allPart(s: string): readonly string[] { const m = s.match(/(a)(b)/); return m === null ? ["n"] : m }
export function executed(s: string): readonly string[] { return /(a)(b)?/.exec(s) ?? [] }
export function captureLengths(s: string): readonly number[] { const m = s.match(/(a)(b)?/); return m === null ? [] : m.map((x) => x.length) }
export function captureSizes(s: string): readonly number[] { const m = s.match(/(a)(b)?/); return m === null ? [] : m.map(size) }
export function tail(s: string): readonly string[] { const m = s.match(/(a)(b)?/); return m === null ? [] : m.slice(1) }
export function added(s: string): number { const m = s.match(/(a)(b)?/); if (m === null) return 0; let n = 0; for (const x of m) n += x.length; return n }

// And has the value of Node where the program takes `undefined`.
export function mapDefault(s: string): readonly string[] { const m = s.match(/(a)(b)?/); return m === null ? [] : m.map((x) => x ?? "-") }
export function mapIf(s: string): readonly number[] { const m = s.match(/(a)(b)?/); return m === null ? [] : m.map((x) => x === undefined ? 0 : x.length) }
export function mapBlock(s: string): readonly number[] { const m = s.match(/(a)(b)?/); return m === null ? [] : m.map((x) => { if (x === undefined) return -1; return x.length }) }
export function mapTyped(s: string): readonly string[] { const m = s.match(/(a)(b)?/); return m === null ? [] : m.map((x: string | undefined) => x ?? "-") }
export function mapTypeof(s: string): readonly boolean[] { const m = s.match(/(a)(b)?/); return m === null ? [] : m.map((x) => typeof x === "string") }
export function mapSame(s: string): readonly boolean[] { const m = s.match(/(a)(b)?/); return m === null ? [] : m.map((x) => x === s) }
export function mapWritten(s: string): readonly string[] { const m = s.match(/(a)(b)?/); return m === null ? [] : m.map((x) => `<${x}>`) }
export function filterThere(s: string): readonly string[] { const m = s.match(/(a)(b)?/); return m === null ? [] : m.filter((x) => x !== undefined) }
export function filterTold(s: string): readonly string[] { const m = s.match(/(a)(b)?/); return m === null ? [] : m.filter((x: string | undefined): x is string => x !== undefined) }
export function reduceDefault(s: string): string { const m = s.match(/(a)(b)?/); return m === null ? "" : m.reduce((acc, x) => acc + (x ?? "_"), "") }
export function otherName(s: string): readonly number[] { const m = s.match(/(a)(b)?/); return m === null ? [] : m.map((x) => ["p", "qr"].map((x) => x.length).length + (x ?? "").length) }
export function forOfThere(s: string): number { const m = s.match(/(a)(b)?/); if (m === null) return 0; let n = 0; for (const x of m) { if (x === undefined) continue; n += x.length } return n }

// The list that a member gives of its elements holds them as they are.
export function tailLength(s: string): number { const m = s.match(/(a)(b)?/); return m === null ? 0 : m.slice(1).length }
export function rest(s: string): number { const m = s.match(/(a)(b)?/); if (m === null) return 0; const rest = m.slice(1); return rest.length }
export function restText(s: string): string { const m = s.match(/(a)(b)?/); if (m === null) return "n"; const rest = m.slice(1); return rest[1] ?? "none" }
export function restGiven(s: string): readonly string[] { const m = s.match(/(a)(b)/); if (m === null) return []; const rest = m.slice(1); return rest }
export function restMaybe(s: string): number { const rest = s.match(/(a)(b)?/)?.slice(1); return rest === undefined ? -1 : rest.length }
export function restAgain(s: string): number { const m = s.match(/(a)(b)?/); if (m === null) return 0; let rest = m.slice(1); if (s.length > 3) rest = ["x"]; return rest.length }
export function restMapped(s: string): readonly string[] { const m = s.match(/(a)(b)?/); if (m === null) return []; const rest = m.slice(1); return rest.map((x) => x ?? "-") }
export function restHeld(s: string): number { const m = s.match(/(a)(b)?/); if (m === null) return 0; const rest = m.slice(1); const f = (): number => rest.length; return f() }

// A write of the own match array.
export function shifted(s: string): readonly string[] { const m = s.match(/(a)(b)/); if (m === null) return []; m.shift(); return m }
export function shiftedLength(s: string): number { const m = s.match(/(a)(b)?/); if (!m) return -1; m.shift(); return m.length }
export function shiftedText(s: string): string { const m = s.match(/(a)(b)?/); if (m === null) return "n"; const x = m.shift(); return x ?? "u" }
export function shiftedMaybe(s: string): number { const m = s.match(/(a)(b)?/); m?.shift(); return m?.length ?? -1 }
export function executedShift(s: string): number { const m = /(a)(b)?/.exec(s); if (m === null) return -1; m.shift(); return m.length }
function parts(s: string) { const m = s.match(/(a)(b)?/); if (!m) { throw new Error(`no ${s}`) } m.shift(); return m }
export function second(s: string): string { if (s.length === 0) return "e"; if (s === "b" || s === "xyz") return "n"; const [a, b] = parts(s); return `${a}${b ?? "?"}` }
export function pushed(s: string): readonly string[] { const xs: string[] = s.match(/a/g) ?? []; xs.push("z"); return xs }
