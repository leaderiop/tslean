// expect-reject: E043
// CCR-EL-087: `Layer.succeed(Tag, value)` is only recognized as DI wiring
// when `Tag` is an ALREADY-REGISTERED same-module service (Context.Service
// class-form or Context.GenericTag const-form) — a call that merely shares
// the shape, against an ordinary object literal, still refuses honestly
// rather than being silently swallowed as wiring.
import * as Layer from "effect/Layer"

const NotATag = { name: "not-a-real-tag" }

export const fakeLayer = Layer.succeed(NotATag, { value: 1 })
