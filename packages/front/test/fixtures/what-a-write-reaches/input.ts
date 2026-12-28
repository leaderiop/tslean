import { Context, Effect } from "effect"

export interface Shape { readonly one: (n: number) => Effect.Effect<number> }
export class Port extends Context.Service<Port, Shape>()("t/Port") {}
export const byPort = (n: number): Effect.Effect<number, never, Port> => Port.use((s) => s.one(n))
export class C { readonly v: number; constructor(v: number) { this.v = v } static make(): number { return 1 } }
export const byClass = (): number => C.make()

// Not extracted. `use` is a member of `Port` that the library declares, and `C` has none of that name.
export const evil = (h: object, k: string): void => { const q: any = 1; void q; (h as any)[k].use = 1 }
export const go = (f: (a: object, b: object) => void): void => { const q: any = 1; void q; f(Port, new C(1)) }
