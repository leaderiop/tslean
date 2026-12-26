/** T-P6-254: ports whose operations and data fields have the name of a constant Lean declares with a structure, and tags
 * whose keys, the fields of the record of services, have one. */
import { Context, Effect } from "effect"

export interface Port {
  readonly rec: (n: number) => Effect.Effect<number, string>
  readonly mk: (s: string) => Effect.Effect<string>
  readonly "rec'": number
  readonly casesOn: number
  readonly _root_: string
  readonly below?: number
}
export const PortTag = Context.Service<Port>("rec")
export interface Second { readonly recOn: number }
export const SecondTag = Context.Service<Second>("mk")

export const calls = (n: number): Effect.Effect<string, string, Port> =>
  Effect.gen(function* () {
    const p = yield* PortTag
    const a = yield* p.rec(n)
    const c = yield* p.mk(p._root_)
    return `${String(a)}/${String(p["rec'"])}/${c}/${String(p.casesOn)}/${String(p.below ?? -1)}`
  })

export const outside = (n: number): Effect.Effect<number, never, Second> => SecondTag.use((s) => Effect.succeed(s.recOn + n))

/** One port of two: the record of the services of `outside` is built from the block's. */
export const both = (n: number): Effect.Effect<number, string, Port | Second> =>
  Effect.gen(function* () {
    const p = yield* PortTag
    const s = yield* SecondTag
    const o = yield* outside(n)
    return p.casesOn + s.recOn * 2 + o
  })
