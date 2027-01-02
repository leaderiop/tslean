// T-P6-844: the program makes an object with a member `then` that can be called. Each one is refused where it is made, since `give` is async.
// TypeScript refuses `return { then }` itself, and says nothing once the object has a type without the member.
interface Rec { readonly id: number }
type Call = (give: (v: unknown) => void) => void
type Calls = { readonly [k: string]: Call }
type Kept = { readonly [k: string]: unknown }
const call: Call = (give) => { give("taken") }
export async function give(o: Rec): Promise<Rec> { return o }

const wide = { id: 1, then: (take: (v: Rec) => void): void => { take({ id: 2 }) } }
export async function byConstant(): Promise<Rec> { return await give(wide) }
export async function byLocal(n: number): Promise<Rec> { const o = { id: n, then: call }; const r: Rec = o; return r }
export async function byShorthand(then: Call): Promise<object> { const r: object = { then }; return r }
export async function byQuotes(): Promise<object> { const r: object = { "then": call }; return r }
export async function bySpread(): Promise<Rec> { const o = { id: 1 }; const r: Rec = { ...o, ...{ then: call } }; return r }
export async function byMerge(b: boolean): Promise<Rec> { const r: Rec = { id: 1, ...(b ? { then: call } : {}) }; return r }
export async function byOptional(then: Call | undefined): Promise<object> { const r: object = { then }; return r }
export async function byUnknown(then: unknown): Promise<object> { const r: object = { then }; return r }
const KEY = "then"
export async function byDictionary(): Promise<Calls> { const r: Calls = { then: call }; return r }
export async function byConstantKey(): Promise<Calls> { const r: Calls = { [KEY]: call }; return r }
export async function byKey(k: string, f: Call): Promise<Calls> { const r: Calls = Object.fromEntries([[k, f]]); return r }
export async function byKeys(keys: readonly string[], f: Call): Promise<Calls> { const r: Calls = Object.fromEntries(keys.map((k): [string, Call] => [k, f])); return r }
export async function byKeysUnknown(keys: readonly string[], f: unknown): Promise<Kept> { const r: Kept = Object.fromEntries(keys.map((k): [string, unknown] => [k, f])); return r }
export const plain = (): object => ({ then: call })

class WithMethod { readonly id: number; constructor(id: number) { this.id = id } then(take: (v: unknown) => void): void { take("taken") } }
export async function byMethod(n: number): Promise<Rec> { const r: Rec = new WithMethod(n); return r }
class WithGetter { readonly id: number; constructor(id: number) { this.id = id } get then(): Call { return call } }
export async function byGetter(n: number): Promise<Rec> { const r: Rec = new WithGetter(n); return r }
/** The method is refused by itself, the class is not. */
class WithRefused { readonly id: number; constructor(id: number) { this.id = id } then(take: (v: unknown) => void): void { const q: any = 1; void q; take("taken") } }
export async function byRefusedMethod(n: number): Promise<Rec> { const r: Rec = new WithRefused(n); return r }

/** The type of a caller's value shows the member. */
export async function byType(o: { readonly id: number; readonly then: Call }): Promise<Rec> { const r: Rec = o; return r }
export async function byTypeOfClass(o: WithMethod): Promise<Rec> { const r: Rec = o; return r }
export async function byTypeOptional(o: { readonly id: number; readonly then?: Call }): Promise<Rec> { const r: Rec = o; return r }
export async function byTypeUnknown(o: { readonly id: number; readonly then: unknown }): Promise<Rec> { const r: Rec = o; return r }

type WithThen = { readonly id: number; readonly then: Call }
const first = (xs: readonly Rec[]): Rec => { for (const x of xs) return x; return { id: 0 } }
export async function byTypeInList(xs: readonly WithThen[]): Promise<Rec> { return first(xs) }
export async function byTypeGiven(f: () => WithThen): Promise<Rec> { const r: Rec = f(); return r }
export const readOnly = (o: WithThen): number => o.id

export async function bySpreadElse(b: boolean): Promise<Rec> { const r: Rec = { id: 1, ...(b ? {} : { then: call }) }; return r }
export async function byKeysSpread(ks: readonly string[], then: Call): Promise<Calls> { const r: Calls = Object.fromEntries([...ks.map((k): [string, Call] => [k, then])]); return r }
export async function byPair(pair: readonly [string, Call]): Promise<Calls> { const r: Calls = Object.fromEntries([pair]); return r }
export async function byVoid(g: () => void): Promise<object> { const r: object = { then: g() }; return r }

/** A dictionary with other keys, and the types of a `then` that can never be called: each is accepted. */
export async function otherKeys(): Promise<Calls> { const r: Calls = { once: call, thenable: call }; return r }
export async function thenNumber(then: number): Promise<object> { const r: object = { then }; return r }
export async function thenText(then: string): Promise<object> { const r: object = { then }; return r }
export async function thenBoolean(then: boolean): Promise<object> { const r: object = { then }; return r }
export async function thenBigint(then: bigint): Promise<object> { const r: object = { then }; return r }
export async function thenNull(then: number | null): Promise<object> { const r: object = { then }; return r }
export async function thenUndefined(then: string | undefined): Promise<object> { const r: object = { then }; return r }
export async function thenOnlyNull(then: null): Promise<object> { const r: object = { then }; return r }
export async function thenOnlyUndefined(then: undefined): Promise<object> { const r: object = { then }; return r }
export async function thenLiteral(then: "a"): Promise<object> { const r: object = { then }; return r }
export async function thenLiterals(then: "a" | "b"): Promise<object> { const r: object = { then }; return r }
export async function thenList(then: readonly number[]): Promise<object> { const r: object = { then }; return r }
export async function thenTuple(then: readonly [number, string]): Promise<object> { const r: object = { then }; return r }
export async function thenNumberOrText(then: number | string): Promise<object> { const r: object = { then }; return r }
// No function of the program has one of these types. A caller's has, so the result has the entry.
type Kind = { readonly k: "a"; readonly x: number } | { readonly k: "b" }
export async function thenRecordOrNone(then: Rec | undefined): Promise<object> { const r: object = { then }; return r }
export async function thenRecordOrNumber(then: Rec | number): Promise<object> { const r: object = { then }; return r }
export async function thenKind(then: Kind): Promise<object> { const r: object = { then }; return r }
export async function thenMap(then: ReadonlyMap<string, number>): Promise<object> { const r: object = { then }; return r }
export async function thenSet(then: ReadonlySet<number>): Promise<object> { const r: object = { then }; return r }
export async function thenObject(then: object): Promise<object> { const r: object = { then }; return r }
/** A function under another name. */
export const otherName = (): { readonly once: Call } => ({ once: call })
