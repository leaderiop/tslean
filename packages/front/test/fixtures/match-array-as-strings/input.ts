/** T-P6-356: the program's own match array. A test for its absence gives it no second name; every other bare use does. */
export function shifted(s: string): number { const m = s.match(/(a)(b)?/); if (m === null) return -1; m.shift(); return m.length }
export function thrown(s: string) { const m = s.match(/(a)(b)?/); if (!m) { throw new Error("none") } m.shift(); return m }
export function chained(s: string): number { const m = /(a)(b)?/.exec(s); m?.shift(); return m?.length ?? -1 }
export function both(s: string): number { const m = s.match(/(a)(b)?/); if (!m || s.length > 9) return -1; m.shift(); return m.length }
export function chosen(s: string): number { const m = s.match(/(a)(b)?/); if (undefined === s.at(0) || m == null) return -1; m.push("z"); return m === null ? 0 : m.length }

export function alias(s: string): number { const m = s.match(/(a)(b)?/); if (m === null) return 0; const n = m; m.shift(); return n.length }
export function aliasOr(s: string): number { const m = s.match(/(a)(b)?/); const n = m || []; m?.shift(); return n.length }
export function aliasNullish(s: string): number { const m = s.match(/(a)(b)?/); const n = m ?? []; m?.shift(); return n.length }
export function aliasAnd(s: string): number { const m = s.match(/(a)(b)?/); const n = m && m; m?.shift(); return n?.length ?? -1 }
export function aliasChosen(s: string): number { const m = s.match(/(a)(b)?/); if (m === null) return 0; const n = s === "a" ? m : ["x"]; m.shift(); return n.length }
export function aliasHeld(s: string): number { const m = s.match(/(a)(b)?/); if (m === null) return 0; const n = [m]; m.shift(); return n.length }
export function later(s: string): number { const m = s.match(/(a)(b)?/); if (m === null) return 0; const f = (): number => m.length; m.shift(); return f() }
export function given(m: RegExpMatchArray): number { m.shift(); return m.length }
export function other(s: string, o: { [Symbol.match](s: string): RegExpMatchArray | null }): number { const m = s.match(o); if (m === null) return 0; m.shift(); return m.length }

// What a member gives of the elements, with a model or without.
export function sliced(m: RegExpMatchArray): number { return m.slice(1).length }
export function filtered(m: RegExpMatchArray): number { return m.filter((x) => x !== "a").length }
export function concatenated(m: RegExpMatchArray): number { return m.concat(["x"]).length }
export function copied(m: RegExpMatchArray): number { return Array.from(m).length }
export function mapped(m: RegExpMatchArray): number { return m.map((x) => x.length).length }
export function ownTexts(xs: readonly string[]): number { return xs.slice(1).filter((x) => x !== "a").length }
export function ownMapped(xs: readonly string[]): number { return xs.map((x) => x.length).length }
export function declared(m: RegExpMatchArray): number { const rest: readonly string[] = m.slice(1); return rest.length }

// A list that the program itself declares so: a type predicate about it is a claim of the program, and keeps its own rule.
export function claimed(xs: readonly (string | undefined)[]): number { return xs.filter((x): x is string => x !== undefined).length }
export function claimedMapped(xs: readonly (string | undefined)[]): number { return xs.filter((x): x is string => x !== undefined).map((x) => x.length).length }

// How a name of an element is read: as it is where the program takes `undefined`, as a string elsewhere.
export function readInCallback(m: RegExpMatchArray): number { return m.map((x) => (x ?? "").length + x.length).length }
export function readInLoop(m: RegExpMatchArray): number { let n = 0; for (const x of m) n += (x ?? "").length + x.length; return n }
export function folded(m: RegExpMatchArray): string { return m.reduce((acc, x) => acc + (x ?? "_"), "") }
export function sorted(m: RegExpMatchArray): number { return m.slice(1).sort((a, b) => (a ?? "").length - (b ?? "").length).length }
export function flattened(m: RegExpMatchArray): number { return m.slice(1).map((x) => x.length).length }
export function joined(m: RegExpMatchArray): string { return m.slice(1).join("-") }
export function andTested(s: string): number { const m = s.match(/(a)(b)?/); if (m && s.length < 9) { m.shift(); return m.length } return -1 }
export function nullFirst(s: string): number { const m = s.match(/(a)(b)?/); if (null === m) return -1; m.shift(); return m.length }
export function named(m: RegExpMatchArray): number { const xs = m.slice(1); return xs.map((y) => (y ?? "").length).length }
export function namedRead(m: RegExpMatchArray): number { const xs = m.slice(1); return xs.length }
export function declaredMapped(m: RegExpMatchArray): number { const xs: readonly string[] = m.slice(1); return xs.map((y) => y.length).length }

const joinTwo = (a: string, x: string): string => a + x
export function unseeded(s: string): string { const m = s.match(/a/g); return m === null ? "n" : m.reduce((a, x) => a + x) }
export function unseededTail(s: string): string { const m = s.match(/(b)?(a)/); return m === null ? "n" : m.slice(1).reduce((a, x) => (a === undefined ? "W" : a + (x ?? "U"))) }
export function unseededByName(s: string): string { const m = s.match(/a/g); return m === null ? "n" : m.reduce(joinTwo) }
export function unseededRight(s: string): string { const m = s.match(/(b)?(a)/); return m === null ? "n" : m.slice(1).reduceRight((a, x) => a + (x ?? "U")) }
export function unseededFirst(m: RegExpMatchArray): string { const rest = m.slice(1); return rest.reduce((a) => a) }
export function unseededMaybe(s: string): string { return (s.match(/a/g) ?? []).reduce((a, x) => a + x) }
/** A list of strings, or one that says itself what it holds, is folded from its first element. */
export function ownFold(xs: readonly (string | undefined)[]): string | undefined { return xs.reduce((a, x) => a ?? x) }
export function stringsFold(m: RegExpMatchArray): string { const xs: readonly string[] = m; return xs.reduce((a, x) => a + x) }
export function foldedRight(m: RegExpMatchArray): string { return m.slice(1).reduceRight((a, x) => a + (x ?? "_"), "") }
