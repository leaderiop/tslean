import { Context, Effect } from "effect"

/** T-P6-249: a static accessor of a service class that takes a rest parameter is a function of the program: its calls pack. */
export interface B {
  readonly v: number
}
export interface X {
  readonly v: number
  readonly z: number
}
export interface Port {
  readonly after: (b: B, ...ns: readonly number[]) => Effect.Effect<string>
}
export class Svc extends Context.Service<Svc, Port>()("t/Accessors") {
  static readonly after = (b: B, ...ns: readonly number[]) => Svc.use((p) => p.after(b, ...ns))
}

export function accessorSpread(x: X, ns: readonly number[]): Effect.Effect<string, never, Svc> {
  return Svc.after(x, ...ns, 1)
}
export function accessorItems(x: X): Effect.Effect<string, never, Svc> {
  return Svc.after(x, 1, 2)
}
export function accessorEmpty(x: X): Effect.Effect<string, never, Svc> {
  return Svc.after(x)
}
