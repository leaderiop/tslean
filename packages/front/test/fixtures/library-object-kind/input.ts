// T-P6-846: a `Map`, a `Set` and a `Date` that a caller gives, judged by `packages/front/test/library-object-kind.test.ts`. A function of `map…`, `set…` or
// `date…` takes the object as its first argument; `own…` has only objects that the program makes.
type M = ReadonlyMap<string, number>
type S = ReadonlySet<string>

// What is asked of it.
export const mapGet = (m: M): number | undefined => m.get("a")
export const mapHas = (m: M): boolean => m.has("a")
export const mapSize = (m: M): number => m.size
export const mapSpread = (m: M): number => [...m].length
export const mapCopied = (m: M): number | undefined => new Map(m).get("a")
export const mapListed = (m: M): number => Array.from(m).length
export const mapToRecord = (m: M): number => Object.keys(Object.fromEntries(m)).length
export const mapWritable = (m: Map<string, number>): boolean => m.has("a") || m.get("a") === undefined
export const mapConcatenated = (m: M): number => ([] as readonly M[]).concat(m).length
export const setHas = (s: S): boolean => s.has("a")
export const setSize = (s: S): number => s.size
export const setLoop = (s: S): number => { let n = 0; for (const _x of s) n += 1; return n }
export const setSpread = (s: S): string => [...s].join()
export const setCopied = (s: S): number => new Set(s).size
export const setListed = (s: S): number => Array.from(s).length
export const setMapped = (s: S): number => Array.from(s, (x) => x).length
export const dateTime = (d: Date): number => d.getTime()
export const datePlus = (d: Date): number => +d
export const dateMinus = (d: Date): number => +d - +new Date(0)
export const dateLess = (d: Date): boolean => d < new Date(5)
export const dateYear = (d: Date): number => d.getUTCFullYear()
export const dateLocal = (d: Date): number => d.getFullYear()
export const dateCopied = (d: Date): number => new Date(d).getTime()
export const dateIs = (d: Date | string): boolean => d instanceof Date
export const dateJoined = (d: Date): string => [d].join()
export const dateSorted = (d: Date): number => [d, new Date(100)].sort()[0]!.getTime()

// Where it comes from: a part of what is given, or what a function gives back.
export const mapOfField = (m: M): number => sizeOfField({ m })
const sizeOfField = (r: { readonly m: M }): number => r.m.size
export const mapOfElement = (m: M): number => sizeOfFirst([m])
const sizeOfFirst = (ms: readonly M[]): number => ms[0]!.size
export const mapOfLoop = (m: M): number => sizes([m])
const sizes = (ms: readonly M[]): number => { let n = 0; for (const m of ms) n += m.size; return n }
export const dateOfMap = (d: Date): number => timeInMap(new Map([["a", d]]))
const timeInMap = (m: ReadonlyMap<string, Date>): number => m.get("a")!.getTime()
export const dateOfDictionary = (d: Date): number => timeInDictionary({ a: d })
const timeInDictionary = (o: Readonly<Record<string, Date>>): number => o["a"]?.getTime() ?? 0
export const dateOfCallback = (d: Date): number => timeOfAnswer(() => d)
const timeOfAnswer = (f: () => Date): number => f().getTime()
export const dateOfParameter = (d: Date): readonly number[] => [d].map((x) => x.getTime())
export const dateOfClass = (d: Date): number => timeHeld(new Held(d))
export class Held { readonly at: Date; constructor(at: Date) { this.at = at } }
const timeHeld = (h: Held): number => h.at.getTime()
export const dateOfUnion = (d: Date | number): number => (typeof d === "number" ? d : d.getTime())
export const dateOrElse = (d: Date | undefined): number => (d ?? new Date(0)).getTime()
export const dateOneWay = (d: Date, isOwn = false): number => (isOwn ? new Date(0) : d).getTime()
export const dateDefault = (d: Date = new Date(0)): number => d.getTime()
export const dateAwaited = async (d: Date): Promise<number> => (await back(d)).getTime()
const back = async (d: Date): Promise<Date> => d
export const mapCalled = (m: M): number => same(m).size
const same = (m: M): M => m

// A name that is written again.
export const mapWritten = (m: M): number | undefined => { let own: M = new Map([["a", 1]]); if (own.size > 0) own = m; return own.get("a") }
export const mapParameterWritten = (m: M, isOwn = false): number | undefined => { if (isOwn) m = new Map([["a", 1]]); return m.get("a") }
export const mapLoopWritten = (m: M): number => lastSize([m])
const lastSize = (ms: readonly M[]): number => { let n = 0; for (let m of ms) { if (n > 3) m = new Map(); n += m.size } return n }

// Made by the program.
export const ownMap = (): number | undefined => { const m = new Map([["a", 1]]); return m.get("a") }
export const ownMapEitherWay = (isFirst = true): number | undefined => { let m = new Map([["a", 1]]); if (!isFirst) m = new Map([["a", 2]]); return m.get("a") }
export const ownSet = (): number => { const s = new Set<string>(); s.add("a"); return s.size }
export const ownChain = (): number => new Map<string, number>().set("a", 1).size
export const ownDate = (n = 3): number => { const d = new Date(n); return d.getTime() }
export const ownDateOfCall = (n = 3): number => made(n).getTime()
const made = (n: number): Date => new Date(n)
export const ownDateAwaited = async (n = 3): Promise<number> => (await later(n)).getTime()
const later = async (n: number): Promise<Date> => new Date(n)
export const ownDateJoined = (n = 3): string => [new Date(n)].join()
const KEPT: M = new Map([["a", 1]])
export const ownConstant = (): number | undefined => KEPT.get("a")
/** It asks nothing of the map. */
export const ownQuestionless = (m: M | undefined = undefined): boolean => (m ? true : false)
/** What is stored is asked nothing. */
export const ownStored = (ds: readonly Date[] = []): number => { const all: Date[] = []; for (const d of ds) all.push(d); return all.length }
export const ownStoredBoth = (d: Date = new Date(1), e: Date = new Date(2)): number => { const all: Date[] = []; all.push(d, e); return all.length }
export const ownStoredOf = (d: Date = new Date(1), e: Date = new Date(2)): number => Array.of(d, e).length
export const ownStoredValue = (d: Date = new Date(1)): number => { const all = new Map<string, Date>(); all.set("a", d); return all.size }

// The dates are made here, and what a sort hands to its function is what the list holds.
export const ownDateSorted = (n = 3): number => [new Date(n), new Date(1)].sort((a, b) => a.getTime() - b.getTime()).length
/** A `Map` of the program that holds a date of the caller, in a built-in without a model. */
export const dateInMapJoined = (d: Date): string => [new Map([["a", d]])].join()

// Not in a body: a condition of a specification, and the value of a constant.
//@ requires given.size > 0
export function specified(given: ReadonlyMap<string, number>): boolean { return true }
const HOLDER: { readonly m: ReadonlyMap<string, number> } = { m: new Map([["a", 1]]) }
export const SIZE_OF_HELD: number = HOLDER.m.size
