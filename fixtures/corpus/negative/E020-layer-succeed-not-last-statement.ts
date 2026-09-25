// expect-reject: E020
// CCR-EL-087: a builder arrow's `Layer.succeed(Tag, value)` is only
// recognized as wiring at its OWN final statement — a Layer.succeed bound
// to an intermediate local and returned by a separate `return` still
// refuses honestly (whatever it would refuse on regardless — here, the
// ordinary "not a supported method call" E020), rather than this guessing
// which local is "the real" Layer.
import * as Context from "effect/Context"
import * as Layer from "effect/Layer"

export interface FooShape {
  readonly value: number
}
export class Foo extends Context.Service<Foo, FooShape>()("Foo") {}

export const makeFoo = (): Layer.Layer<Foo> => {
  const layer = Layer.succeed(Foo, { value: 1 })
  return layer
}
