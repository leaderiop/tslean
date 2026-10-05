// T-CHK-04: a call to a package the Effect adapter does not own (the external's receiver is decided by its qualifier).
import * as NodeRuntime from "@effect/platform-node/NodeRuntime"
import type { Option } from "effect/Option"
import { Schema } from "effect/Schema"
import { Context, Effect } from "effect"

export const runIt = (e: Option<number>): void => NodeRuntime.runMain(e as never)

// Union members the checker hides behind a schema wrapper: their tag is read from the const text.
export const SA = Schema.Struct({ _tag: Schema.Literal("SA"), path: Schema.String })
export type SA = typeof SA
export const SB = Schema.Struct({ _tag: Schema.Literal("SB"), path: Schema.String })
export type SB = typeof SB
export type Wrapped = SA | SB
export const useWrapped = (w: Wrapped): number => (w ? 1 : 0)

// T-CHK-05: two ports of one identity under different keys (the requirement names several ports: the key, not the type, is the runtime identity).
export interface Twin {
  readonly n: number
}
export const TwinA = Context.Service<Twin>("app/TwinA")
export const TwinB = Context.Service<Twin>("app/TwinB")
export const needsTwin = (): Effect.Effect<number, never, Twin> => Effect.succeed(1)
