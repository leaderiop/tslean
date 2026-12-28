import { Context, Effect } from "effect"
interface PortShape { readonly get: (n: number) => Effect.Effect<number> }
class Port extends Context.Service<Port, PortShape>()("Port") {
  static readonly get = (n: number) => Port.use((port) => port.get(n))
}
class Alone extends Context.Service<Alone, PortShape>()("Alone") {
  static readonly get = (n: number) => Alone.use((port) => port.get(n))
}
export const given = (n: number): Effect.Effect<number, never, Port> => Effect.gen(function* () { const port = yield* Port; return yield* port.get(n) })
export const read = (n: number): Effect.Effect<number, never, Port> => Port.get(n)
export const alone = (n: number): Effect.Effect<number, never, Alone> => Alone.get(n)
