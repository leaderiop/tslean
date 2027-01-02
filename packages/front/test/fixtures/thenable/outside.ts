// T-P6-844: an async function gives back an object that a caller made. `assumed…` has the entry on a hidden `then`, `known…` has none, and
// `wider…` has it although the program makes the object: the list of what is in sight does not name the form.
import { Effect, type Option } from "effect"
export interface Rec { readonly id: number }
export class Cls { readonly id: number; constructor(id: number) { this.id = id } }
export type Tag = { readonly k: "a"; readonly x: number } | { readonly k: "b" }
export type Nums = { readonly [k: string]: number }
export type Recs = { readonly [k: string]: Rec }
type Call = (give: (v: unknown) => void) => void
export type Calls = { readonly [k: string]: Call }

export async function assumedRecord(o: Rec): Promise<Rec> { return o }
export async function assumedClass(o: Cls): Promise<Cls> { return o }
export async function assumedTag(o: Tag): Promise<Tag> { return o }
export async function assumedDictionary(o: Nums): Promise<Nums> { return o }
export async function assumedCalls(o: Calls): Promise<Calls> { return o }
export async function assumedList(o: readonly number[]): Promise<readonly number[]> { return o }
export async function assumedTuple(o: readonly [number, string]): Promise<readonly [number, string]> { return o }
export async function assumedMap(o: ReadonlyMap<string, number>): Promise<ReadonlyMap<string, number>> { return o }
export async function assumedSet(o: ReadonlySet<number>): Promise<ReadonlySet<number>> { return o }
export async function assumedDate(o: Date): Promise<Date> { return o }
export async function assumedFunction(o: (n: number) => number): Promise<(n: number) => number> { return o }
export async function assumedOptional(o: Rec | undefined): Promise<Rec | undefined> { return o }
export async function assumedOrNumber(o: Rec | number): Promise<Rec | number> { return o }
export async function assumedUnknown(o: unknown): Promise<unknown> { return o }
export async function assumedOption(o: Option.Option<number>): Promise<Option.Option<number>> { return o }
export async function knownNumber(o: number): Promise<number> { return o }
export async function knownText(o: string): Promise<string> { return o }
export async function knownTexts(o: "a" | "b"): Promise<"a" | "b"> { return o }
export async function knownText1(o: "a"): Promise<"a"> { return o }
export async function knownNull(o: null): Promise<null> { return o }
export async function knownUndefined(o: undefined): Promise<undefined> { return o }
export async function knownBoolean(o: boolean): Promise<boolean> { return o }
export async function knownBigint(o: bigint): Promise<bigint> { return o }
export async function knownNothing(): Promise<void> { return }
const noop = (n: number): void => { if (n > 0) return }
export async function widerNoop(n: number): Promise<void> { return noop(n) }
// A caller's function that gives nothing back by its type gives back what it likes.
export async function assumedVoid(g: () => void): Promise<void> { return g() }
export async function assumedVoidHeld(g: () => void): Promise<void> { const v = g(); return v }
/** Made here, and a value of a library all the same. */
export async function widerEffect(n: number): Promise<Effect.Effect<number>> { return Effect.succeed(n) }
export async function knownNumberOrText(o: number | string | undefined): Promise<number | string | undefined> { return o }

// The places of a `return`.
export const assumedArrow = async (o: Rec): Promise<Rec> => o
export async function assumedTry(o: Rec): Promise<Rec> {
  try {
    return o
  } catch {
    return { id: 0 }
  }
}
export async function assumedAwait(o: Rec): Promise<Rec> { return await assumedRecord(o) }
export async function assumedAwaited(o: Rec): Promise<Rec> { const r = await assumedRecord(o); return r }
export async function knownAll(o: Rec): Promise<number> { const [a, b] = await Promise.all([assumedRecord(o), assumedRecord(o)]); return a.id + b.id }
export async function knownRead(o: Rec): Promise<number> { const r = await assumedRecord(o); return r.id }

// What the program makes, with what a caller gives in it.
export async function assumedCopy(o: Rec): Promise<Rec> { return { ...o } }
export async function assumedMerge(o: Rec, b: boolean): Promise<Rec> { return { ...o, ...(b ? { id: 7 } : {}) } }
export async function assumedCopyOver(o: Rec): Promise<Rec> { const c = { ...o, id: 7 }; return c }
export async function assumedFrozen(o: Rec): Promise<Rec> { return Object.freeze({ ...o }) }
export async function assumedByKey(keys: readonly string[], o: Rec): Promise<Recs> { const r: Recs = Object.fromEntries(keys.map((k): [string, Rec] => [k, o])); return r }
export async function assumedThenRecord(o: Rec): Promise<object> { const r: { readonly then: Rec } = { then: o }; return r }
export async function assumedEither(b: boolean, o: Rec): Promise<Rec> { return b ? { id: 1 } : o }
export async function assumedAssigned(b: boolean, o: Rec): Promise<Rec> { let r: Rec = { id: 1 }; if (b) r = o; return r }
export async function assumedElement(xs: readonly Rec[]): Promise<Rec> { for (const x of xs) return x; return { id: 0 } }
export async function assumedField(o: { readonly of: Rec }): Promise<Rec> { return o.of }
export async function assumedGiven(f: (n: number) => Rec): Promise<Rec> { return f(1) }
const same = (o: Rec): Rec => o
export async function assumedThrough(o: Rec): Promise<Rec> { return same(o) }

// What the program makes, and then gives to others.
export async function assumedShown(f: (o: Rec) => void): Promise<Rec> { const r = { id: 1 }; f(r); return r }
export async function assumedShownAs(f: (o: Rec) => void): Promise<Rec> { const r = { id: 1 }; const s: Rec = r; f(s); return r }
export async function assumedShownInside(f: (o: { readonly of: Rec }) => void): Promise<Rec> { const r = { id: 1 }; f({ of: r }); return r }
export async function assumedShownBack(f: (g: () => Rec) => void): Promise<Rec> { const r = { id: 1 }; f(() => r); return r }
export async function assumedShownList(xs: readonly number[], f: (x: number, i: number, all: readonly number[]) => number): Promise<readonly number[]> { const r = [...xs]; const n = r.map(f); return n.length > 99 ? n : r }
// The type of the callback does not say so, and Node gives it the list all the same.
export async function assumedShownUnsaid(n: number, f: (x: number) => number): Promise<readonly number[]> { const r = [n]; const c = r.map(f); return c.length > 3 ? [c.length] : r }
export async function assumedGeneric<T>(o: T): Promise<T> { return o }
export async function useGeneric(o: Rec): Promise<number> { const r = await assumedGeneric(o); return r.id }
export async function assumedSecond(n: number, o: Rec): Promise<Rec> { if (n === 0) return { id: 0 }; if (n === 1) return o; return { id: n } }
export async function assumedByKeyOf(d: Recs, k: string): Promise<Rec | undefined> { return d[k] }
export async function assumedAt(xs: readonly Rec[]): Promise<Rec | undefined> { return xs[0] }
export async function assumedShownWalked(n: number, f: (all: readonly number[]) => number): Promise<readonly number[]> { const r = [n]; const c = r.map((_x, _i, all) => f(all)); return c.length > 3 ? [c.length] : r }
export async function assumedShownInList(f: (all: readonly Rec[]) => void): Promise<Rec> { const r = { id: 1 }; f([r]); return r }
export async function assumedShownTwice(f: (o: Rec) => void): Promise<Rec> { const r = { id: 1 }; const s: Rec = r; const t: Rec = s; f(t); return r }
export async function assumedShownAssigned(f: (o: Rec) => void): Promise<Rec> { const r = { id: 1 }; let s: Rec = { id: 2 }; s = r; f(s); return r }
export async function assumedFound(xs: readonly Rec[]): Promise<Rec | undefined> { return xs.find((x) => x.id === 1) }
export async function assumedThenEither(b: boolean, o: Rec): Promise<object> { const r: { readonly then: Rec } = { then: b ? { id: 1 } : o }; return r }
class Holder { readonly then: Rec; constructor(then: Rec) { this.then = then } }
export async function assumedNewThen(o: Rec): Promise<object> { const r: { readonly then: Rec } = new Holder(o); return r }
export const shared: Rec = { id: 3 }
export async function assumedConstant(): Promise<Rec> { return shared }

export async function knownMade(n: number): Promise<Rec> { return { id: n } }
export async function knownLocal(n: number): Promise<Rec> { const r = { id: n }; const s: Rec = r; return s.id > 1 ? s : r }
// Each way to read a local that is given back: none hands it to anybody.
export async function knownAsked(n: number): Promise<Rec> { const r: Rec | undefined = n > 1 ? { id: n } : undefined; return r ? r : { id: 0 } }
export async function knownNot(n: number): Promise<Rec> { const r: Rec | undefined = n > 1 ? { id: n } : undefined; return !r ? { id: 0 } : r }
export async function knownCompared(n: number): Promise<Rec> { const r: Rec | undefined = n > 1 ? { id: n } : undefined; return r === undefined ? { id: 0 } : r }
export async function widerTested(n: number): Promise<Rec> { const r: Rec | number = n > 1 ? { id: n } : n; return typeof r === "number" ? { id: r } : r }
export async function knownAtPlace(n: number): Promise<readonly number[]> { const r = [n]; return r[0] === 9 ? [] : r }
export async function knownSpread(n: number): Promise<readonly number[]> { const r = [n]; const c = [...r]; return c.length > 3 ? [c.length] : r }
export async function knownUpdated(n: number): Promise<Rec> { const r = { id: n }; const c = { ...r, id: 2 }; return c.id > 3 ? { id: 0 } : r }
export async function knownWalked(n: number): Promise<readonly number[]> { const r = [n]; const c = r.map((x, i) => x + i); return c.length > 3 ? [c.length] : r }
export async function knownMergedFrom(n: number): Promise<Rec> { const r = { id: n }; const c = { ...r, ...(n > 1 ? { id: 2 } : {}) }; return c.id > 9 ? { id: c.id } : r }
export async function knownInField(o: Rec): Promise<{ readonly of: Rec }> { return { of: o } }
export async function knownInList(o: Rec): Promise<readonly Rec[]> { return [o] }
export async function widerReduced(n: number): Promise<readonly number[]> { const r = [n]; const c = r.reduce((sum, x, i) => sum + x + i, 0); return c > 99 ? [c] : r }
export async function widerOwnCopy(n: number): Promise<Rec> { const r = { id: n }; return { ...r } }
export async function knownCopiedFields(o: Rec): Promise<Rec> { return { id: o.id } }
export async function knownMapped(xs: readonly Rec[]): Promise<readonly number[]> { const ids = xs.map((x) => x.id); return ids }
const made = (n: number): Rec => ({ id: n })
export async function widerByCall(n: number): Promise<Rec> { return made(n) }
export async function knownByNew(n: number): Promise<Rec> { return new Cls(n) }
export async function widerByAwait(n: number): Promise<Rec> { return await knownMade(n) }
export async function knownLambda(n: number): Promise<(m: number) => number> { return (m) => m + n }
export async function knownNumbers(keys: readonly string[]): Promise<Nums> { const r: Nums = Object.fromEntries(keys.map((k): [string, number] => [k, 1])); return r }
export async function knownThenRecord(n: number): Promise<object> { const r: { readonly then: Rec } = { then: { id: n } }; return r }
