// T-P6-844: other ways to a `then` that can be called. Each is refused for a reason of its own. A task that accepts one has to ask about the `then`.
interface Rec { readonly id: number }
type Call = (give: (v: unknown) => void) => void
type Calls = { readonly [k: string]: Call }
const call: Call = (give) => { give("taken") }
export async function byAssign(o: Rec): Promise<Rec> { const r: Rec = Object.assign({}, o); return r }
export async function byWrite(keys: readonly string[], f: Call): Promise<Calls> { const d: Record<string, Call> = {}; for (const k of keys) { d[k] = f } return d }
export async function byComputedKey(k: string, f: Call): Promise<Calls> { return { [k]: f } }
export async function bySpreadDictionary(d: Calls): Promise<Calls> { return { ...d } }
export async function byAccessor(n: number): Promise<Rec> { const o = { id: n, get then() { return call } }; const r: Rec = o; return r }
export async function byObjectMethod(n: number): Promise<Rec> { const o = { id: n, then(take: (v: unknown) => void): void { take("taken") } }; const r: Rec = o; return r }
class Base { readonly id: number; constructor(id: number) { this.id = id } then(take: (v: unknown) => void): void { take("taken") } }
class Derived extends Base {}
export async function byInherited(n: number): Promise<Rec> { const r: Rec = new Derived(n); return r }
class WithField { readonly id: number; readonly then: Call; constructor(id: number) { this.id = id; this.then = call } }
export async function byClassField(n: number): Promise<Rec> { const r: Rec = new WithField(n); return r }
class WithStatic { static then(take: (v: unknown) => void): void { take("taken") } }
export async function byClassItself(): Promise<object> { const r: object = WithStatic; return r }
const withThen = Object.assign((n: number): number => n, { then: call })
export async function byFunction(): Promise<(n: number) => number> { const r: (n: number) => number = withThen; return r }
/** A function of the program has no record type: the excuse for a record under the key `then`. */
const hold = (then: { readonly length: number }): object => ({ then })
export const asRecord = (): object => hold(call)
export async function byLaterWrite(n: number): Promise<Rec> { const r: { id: number; then?: Call } = { id: n }; r.then = call; const s: Rec = r; return s }
export async function byWriteOfField(n: number): Promise<Rec> { const r: { id: number } = { id: n }; r.id = n + 1; return r }
export const asObject = (): object => { const f: object = call; return { then: f } }
