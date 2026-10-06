import { Context, Effect } from "effect"

// Two ports under one key whose shapes differ only inside a nested anonymous record.
export interface NestedNum {
  readonly cfg: { readonly xs: number[] }
}
export interface NestedStr {
  readonly cfg: { readonly xs: string[] }
}
export const TagNum = Context.Service<NestedNum>("app/Cfg")
export const TagStr = Context.Service<NestedStr>("app/Cfg")
export interface OtherShape {
  readonly k: number
}
export const Other = Context.Service<OtherShape>("app/Other")

export const useNum = (): Effect.Effect<number, never, NestedNum> =>
  Effect.gen(function* () {
    const c = yield* TagNum
    return c.cfg.xs.length
  })
export const useStr = (): Effect.Effect<number, never, NestedStr> =>
  Effect.gen(function* () {
    const c = yield* TagStr
    return c.cfg.xs.length
  })
// A two-port block: its record nests the per-key records and is itself distinct per combination.
export const useNumAndOther = (): Effect.Effect<number, never, NestedNum | OtherShape> =>
  Effect.gen(function* () {
    const c = yield* TagNum
    const o = yield* Other
    return c.cfg.xs.length + o.k
  })
export const useStrAndOther = (): Effect.Effect<number, never, NestedStr | OtherShape> =>
  Effect.gen(function* () {
    const c = yield* TagStr
    const o = yield* Other
    return c.cfg.xs.length + o.k
  })
