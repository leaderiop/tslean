import { Effect } from "effect"
import * as p from "./index.ts"
const r = (e: Effect.Effect<unknown, unknown>): string => JSON.stringify(Effect.runSync(Effect.result(e)))
console.log(r(p.two(1, 2)), r(p.two(-1, -2)), r(p.caught(-3)), r(p.unused(5)), r(p.again(4)), r(p.tagOf(4)), r(p.stops()), r(p.stops2()))
