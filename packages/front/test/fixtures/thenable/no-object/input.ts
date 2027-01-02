// T-P6-844: no async function gives back an object here but one that is made for it, so nobody asks the objects of the program for their `then`.
type Call = (give: (v: unknown) => void) => void
type Rec = { readonly id: number }
const call: Call = (give) => { give("taken") }

export const build = (): object => ({ then: call })
export const byKey = (k: string, v: unknown): Readonly<Record<string, unknown>> => Object.fromEntries([[k, v]])
export async function size(o: Rec): Promise<number> { return Object.keys(byKey("then", o)).length }
export async function text(o: Rec | undefined): Promise<string | undefined> { return o === undefined ? o : "a" }
export async function list(o: Rec): Promise<readonly Rec[]> { return [o] }
export async function pair(o: Rec): Promise<readonly [Rec, boolean | null]> { return [o, null] }
export async function nothing(): Promise<void> { return }
const recOf = (id: number): Rec => ({ id })
export async function made(o: Rec): Promise<Rec> { const r = recOf(o.id); return r.id > 0 ? r : { id: 0 } }
export async function counts(): Promise<Readonly<Record<string, number>>> { return Object.fromEntries([["then", 1]]) }
