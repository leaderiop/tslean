/**
 * WorldLive — fresh World state per Scenario (Layer rebuilt by the framework
 * per scenario), exactly qadi's shape: World.of wraps the service instance.
 */
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Ref from "effect/Ref"
import { World, initialWorldState } from "./SharedWorld.ts"
export const WorldLive = Layer.effect(
  World,
  Effect.gen(function*() {
    return World.of({ state: yield* Ref.make(initialWorldState()) })
  }),
)
