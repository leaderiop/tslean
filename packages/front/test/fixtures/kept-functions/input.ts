import { Effect } from "effect"

/* `kept-functions.test.ts` makes a program of each function here, with the helpers it names: one function that is used as a value makes
 * the rule refuse others in the same program. So each is on one line, and so is each helper. */

/* Functions that a built-in keeps, and that somebody calls later (T-P6-440, EL-COMP-007 §10). `Object.groupBy` makes an
 * object without a prototype, and `strIn` asks `"toString" in v`: Node answers `false` for each function here that has got one to the other. */
type Groups = Partial<Record<string, readonly number[]>>
type Make = () => Groups
const strIn = (v: unknown): boolean => typeof v === "object" && v !== null && "toString" in v
/** The answer of a function that was kept: `true` where there is none. */
const ask = (f: Make | undefined): boolean => (f === undefined ? true : strIn(f()))
type Xs = readonly number[]

// Kept by a member that writes its receiver.
export const byPush = (xs: Xs): boolean => { const fs: Make[] = []; fs.push(() => Object.groupBy(xs, () => "a")); return ask(fs[0]) }
export const byUnshift = (xs: Xs): boolean => { const fs: Make[] = []; fs.unshift(() => Object.groupBy(xs, () => "a")); return ask(fs[0]) }
export const bySplice = (xs: Xs): boolean => { const fs: Make[] = []; fs.splice(0, 0, () => Object.groupBy(xs, () => "a")); return ask(fs[0]) }
export const byFill = (xs: Xs): boolean => { const fs: Make[] = [() => ({})]; fs.fill(() => Object.groupBy(xs, () => "a")); return ask(fs[0]) }
export const byMapSet = (xs: Xs): boolean => { const m = new Map<string, Make>(); m.set("a", () => Object.groupBy(xs, () => "a")); return ask(m.get("a")) }
export const bySetAdd = (xs: Xs): boolean => { const s = new Set<Make>(); s.add(() => Object.groupBy(xs, () => "a")); for (const f of s) return ask(f); return true }

// Kept by the value a member answers.
export const byWith = (xs: Xs): boolean => { const fs: readonly Make[] = [() => ({})]; return ask(fs.with(0, () => Object.groupBy(xs, () => "a"))[0]) }
export const byConcat = (xs: Xs): boolean => { const none: readonly Make[] = []; return ask(none.concat((): Groups => Object.groupBy(xs, () => "a"))[0]) }
export const byToSpliced = (xs: Xs): boolean => { const none: readonly Make[] = []; return ask(none.toSpliced(0, 0, (): Groups => Object.groupBy(xs, () => "a"))[0]) }
export const byArrayOf = (xs: Xs): boolean => ask(Array.of((): Groups => Object.groupBy(xs, () => "a"))[0])
export const byArrayFrom = (xs: Xs): boolean => ask(Array.from([(): Groups => Object.groupBy(xs, () => "a")])[0])
export const byNewMap = (xs: Xs): boolean => ask(new Map<string, Make>([["a", (): Groups => Object.groupBy(xs, () => "a")]]).get("a"))
export const byNewSet = (xs: Xs): boolean => { for (const f of new Set<Make>([(): Groups => Object.groupBy(xs, () => "a")])) return ask(f); return true }
export const byAssign = (xs: Xs): boolean => ask(Object.assign({}, { f: (): Groups => Object.groupBy(xs, () => "a") }).f)
export const byFromEntries = (xs: Xs): boolean => ask(Object.fromEntries([["f", (): Groups => Object.groupBy(xs, () => "a")]])["f"])
export const bySeed = (xs: Xs): boolean => { const none: Xs = []; return ask(none.reduce<Make>((f) => f, (): Groups => Object.groupBy(xs, () => "a"))) }

// Read back in another way than by index.
export const byPop = (xs: Xs): boolean => { const fs: Make[] = []; fs.push(() => Object.groupBy(xs, () => "a")); const f = fs.pop(); return ask(f) }
export const byShift = (xs: Xs): boolean => { const fs: Make[] = []; fs.push(() => Object.groupBy(xs, () => "a")); const f = fs.shift(); return ask(f) }
export const bySlice = (xs: Xs): boolean => { const fs: Make[] = []; fs.push(() => Object.groupBy(xs, () => "a")); return ask(fs.slice()[0]) }
export const byToReversed = (xs: Xs): boolean => { const fs: Make[] = []; fs.push(() => Object.groupBy(xs, () => "a")); return ask(fs.toReversed()[0]) }
export const byLoop = (xs: Xs): boolean => { const fs: Make[] = []; fs.push(() => Object.groupBy(xs, () => "a")); for (const f of fs) return ask(f); return true }

// The elements a callback gets are functions.
export const byEveryOfFunctions = (xs: Xs): boolean => { const fs: Make[] = []; fs.push(() => Object.groupBy(xs, () => "a")); return fs.every((f) => ask(f)) }
export const byReduceOfFunctions = (xs: Xs): boolean => { const fs: Make[] = []; fs.push(() => Object.groupBy(xs, () => "a")); return fs.reduce((all, f) => all && ask(f), true) }

// In what a callback answers.
export const byMapResult = (xs: Xs): boolean => ask([1].map(() => (): Groups => Object.groupBy(xs, () => "a"))[0])
export const byFromResult = (xs: Xs): boolean => ask(Array.from([1], () => (): Groups => Object.groupBy(xs, () => "a"))[0])
export const byReduceResult = (xs: Xs): boolean => ask([1].reduce<Make>(() => (): Groups => Object.groupBy(xs, () => "a"), () => ({})))
export const byFlatMapResult = (xs: Xs): boolean => ask([1].flatMap(() => [(): Groups => Object.groupBy(xs, () => "a")])[0])

// By the language.
export const byList = (xs: Xs): boolean => ask([(): Groups => Object.groupBy(xs, () => "a")][0])
export const byRecord = (xs: Xs): boolean => { const r: { readonly f: Make } = { f: () => Object.groupBy(xs, () => "a") }; return ask(r.f) }
export const byListSpread = (xs: Xs): boolean => ask([...[(): Groups => Object.groupBy(xs, () => "a")]][0])
export const byRecordSpread = (xs: Xs): boolean => { const r: { readonly f: Make } = { f: () => Object.groupBy(xs, () => "a") }; const s: { readonly f: Make } = { ...r }; return ask(s.f) }
export const byClosure = (xs: Xs): boolean => { const outer = (): Make => () => Object.groupBy(xs, () => "a"); return ask(outer()) }
const orDefault = (xs: Xs, f: Make = () => Object.groupBy(xs, () => "a")): boolean => ask(f)
export const byDefault = (xs: Xs): boolean => orDefault(xs)
export const byBind = (xs: Xs): boolean => { const f = (n: Xs): Groups => Object.groupBy(n, () => "a"); return ask(f.bind(undefined, xs)) }
class Holder { readonly f: Make; constructor(f: Make) { this.f = f } }
export const byField = (xs: Xs): boolean => ask(new Holder(() => Object.groupBy(xs, () => "a")).f)
export const byThen = (xs: Xs): Promise<boolean> => Promise.resolve(1).then(() => Object.groupBy(xs, () => "a")).then((g) => strIn(g))
export const byThenKept = (xs: Xs): Promise<boolean> => Promise.resolve(1).then(() => (): Groups => Object.groupBy(xs, () => "a")).then((f) => ask(f))
export const bySucceed = (xs: Xs): Effect.Effect<boolean> => Effect.map(Effect.succeed((): Groups => Object.groupBy(xs, () => "a")), (f) => ask(f))
export const bySync = (xs: Xs): Effect.Effect<boolean> => Effect.map(Effect.sync(() => (): Groups => Object.groupBy(xs, () => "a")), (f) => ask(f))
export const byEffectMap = (xs: Xs): Effect.Effect<boolean> => Effect.map(Effect.map(Effect.succeed(1), () => (): Groups => Object.groupBy(xs, () => "a")), (f) => ask(f))

// A function with a name.
const groups = (): Groups => Object.groupBy([1], () => "a")
export const byName = (): boolean => { const fs: Make[] = []; fs.push(groups); return ask(fs[0]) }
/* The question is in the kept function, and it is given the object. */
type Ask = (g: Groups) => boolean
export const askedByPush = (xs: Xs): boolean => { const fs: Ask[] = []; fs.push((g) => strIn(g)); const f = fs[0]; return f === undefined ? true : f(Object.groupBy(xs, () => "a")) }
export const askedByConcat = (xs: Xs): boolean => { const none: readonly Ask[] = []; const f = none.concat((g: Groups) => strIn(g))[0]; return f === undefined ? true : f(Object.groupBy(xs, () => "a")) }

// Only called, by a member that does not keep it: accepted. The object gets to no question.
export const inMap = (xs: Xs): readonly number[] => [{ a: 1 }].map((d: Readonly<Record<string, number>>) => (strIn(d) ? (Object.groupBy(xs, () => "a")["a"]?.length ?? 0) : 0))
export const inFilter = (xs: Xs): number => [{ a: 1 }].filter((d: Readonly<Record<string, number>>) => strIn(d)).length + (Object.groupBy(xs, () => "a")["a"]?.length ?? 0)
export const inSome = (xs: Xs): boolean => [{ a: 1 }].some((d: Readonly<Record<string, number>>) => strIn(d)) && Object.groupBy(xs, () => "a")["a"] === undefined
export const inEvery = (xs: Xs): boolean => [{ a: 1 }].every((d: Readonly<Record<string, number>>) => strIn(d)) && Object.groupBy(xs, () => "a")["a"] === undefined
export const inReduce = (xs: Xs): number => [{ a: 1 }].reduce((n, d: Readonly<Record<string, number>>) => (strIn(d) ? n : 0), 1) + (Object.groupBy(xs, () => "a")["a"]?.length ?? 0)
type Dict = Readonly<Record<string, number>>
/* `f` has the object, and can be any function that is used as a value: the callback of the other call is none. */
export const inFrom = (xs: Xs, ds: readonly Dict[], f: (g: Groups) => number): readonly number[] => { const n = f(Object.groupBy(xs, () => "a")); return Array.from(ds, (d) => (strIn(d) ? n : 0)) }
export const inMapBeside = (xs: Xs, ds: readonly Dict[], f: (g: Groups) => number): readonly number[] => { const n = f(Object.groupBy(xs, () => "a")); return ds.map((d) => (strIn(d) ? n : 0)) }
/* Both in one callback: what the built-in gives to it is no result of another call. */
export const groupsOnly = (xss: readonly Xs[]): readonly number[] => xss.map((xs) => Object.groupBy(xs, () => "a")).map((g) => g["a"]?.length ?? 0)

/* The function that is kept asks (T-P6-421): whoever gets it back can hand it any object. */
type AskDict = (d: Dict) => boolean
const asks = (d: Dict): boolean => strIn(d)
export const askPush = (): readonly AskDict[] => { const fs: AskDict[] = []; fs.push((d) => strIn(d)); return fs }
export const askUnshift = (): readonly AskDict[] => { const fs: AskDict[] = []; fs.unshift((d) => strIn(d)); return fs }
export const askSplice = (): readonly AskDict[] => { const fs: AskDict[] = []; fs.splice(0, 0, (d) => strIn(d)); return fs }
export const askMapSet = (): ReadonlyMap<string, AskDict> => { const m = new Map<string, AskDict>(); m.set("a", (d) => strIn(d)); return m }
export const askConcat = (fs: readonly AskDict[]): readonly AskDict[] => fs.concat((d: Dict) => strIn(d))
export const askWith = (fs: readonly AskDict[]): readonly AskDict[] => fs.with(0, (d) => strIn(d))
export const askArrayOf = (): readonly AskDict[] => Array.of<AskDict>((d) => strIn(d))
export const askSeed = (xs: readonly number[]): AskDict => xs.reduce<AskDict>((f) => f, (d) => strIn(d))
export const askNamed = (): readonly AskDict[] => { const fs: AskDict[] = []; fs.push(asks); return fs }
export const askMapResult = (xs: readonly number[]): readonly AskDict[] => xs.map((): AskDict => (d) => strIn(d))
export const onlyMap = (xs: readonly string[]): readonly boolean[] => xs.map((x) => strIn(x))
export const onlyFilter = (xs: readonly number[]): readonly number[] => xs.filter((x) => strIn(x))
export const onlySome = (xs: readonly number[]): boolean => xs.some((x) => strIn(x))
export const keptBeside = (xs: readonly number[]): readonly (() => number)[] => { const fs: (() => number)[] = []; fs.push(() => xs.length); return fs }

/* The function that is kept reads by key (T-P6-432). */
type Read = (d: Dict) => number
const reads = (d: Dict): number => d["x"] ?? 0
export const readPush = (): readonly Read[] => { const fs: Read[] = []; fs.push((d) => d["x"] ?? 0); return fs }
export const readUnshift = (): readonly Read[] => { const fs: Read[] = []; fs.unshift((d) => d["x"] ?? 0); return fs }
export const readSplice = (): readonly Read[] => { const fs: Read[] = []; fs.splice(0, 0, (d) => d["x"] ?? 0); return fs }
export const readMapSet = (): ReadonlyMap<string, Read> => { const m = new Map<string, Read>(); m.set("a", (d) => d["x"] ?? 0); return m }
export const readConcat = (fs: readonly Read[]): readonly Read[] => fs.concat((d: Dict) => d["x"] ?? 0)
export const readWith = (fs: readonly Read[]): readonly Read[] => fs.with(0, (d) => d["x"] ?? 0)
export const readArrayOf = (): readonly Read[] => Array.of<Read>((d) => d["x"] ?? 0)
export const readSeed = (xs: readonly number[]): Read => xs.reduce<Read>((f) => f, (d) => d["x"] ?? 0)
export const readNamed = (): readonly Read[] => { const fs: Read[] = []; fs.push(reads); return fs }
export const readSucceed = (): Effect.Effect<Read> => Effect.succeed((d: Dict) => d["x"] ?? 0)
export const readFail = (): Effect.Effect<never, Read> => Effect.fail((d: Dict) => d["x"] ?? 0)
export const readSucceedNamed = (): Effect.Effect<Read> => Effect.succeed(reads)
export const readFailNamed = (): Effect.Effect<never, Read> => Effect.fail(reads)
export const readSyncResult = (): Effect.Effect<Read> => Effect.sync((): Read => (d) => d["x"] ?? 0)
export const readEffectMapResult = (): Effect.Effect<Read> => Effect.map(Effect.succeed(1), (): Read => (d) => d["x"] ?? 0)
export const onlyEffectMap = (n: number): Effect.Effect<number> => Effect.map(Effect.succeed<Dict>({ y: n }), (d) => d["x"] ?? 0)
export const onlyEffectMapNamed = (n: number): Effect.Effect<number> => Effect.map(Effect.succeed<Dict>({ y: n }), reads)
export const onlyFlatMap = (n: number): Effect.Effect<number> => Effect.flatMap(Effect.succeed<Dict>({ y: n }), (d) => Effect.succeed(d["x"] ?? 0))
const failing = (d: Dict): Effect.Effect<number, Dict> => Effect.fail(d)
export const onlyCatch = (n: number): Effect.Effect<number> => Effect.catch(failing({ y: n }), (d) => Effect.succeed(d["x"] ?? 0))
/* `d` goes into one computation, and another that has nothing of it is read: what a computation only runs is not called from anywhere. */
export const onlySync = (d: Dict, n: number): Effect.Effect<number> => Effect.flatMap(Effect.sync(() => d), () => Effect.map(Effect.sync((): Dict => ({ y: n })), (r) => r["x"] ?? 0))
export const onlyGen = (d: Dict, n: number): Effect.Effect<number> => Effect.flatMap(Effect.gen(function* () { yield* Effect.succeed(1); return d }), () => Effect.map(Effect.gen(function* () { yield* Effect.succeed(1); const made: Dict = { y: n }; return made }), (r) => r["x"] ?? 0))
