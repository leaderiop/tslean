import { Undecided } from "../stops.ts"
import type { Value } from "../values.ts"

/** The kinds of expression with no evaluation: they stop the run undecided. */

export function evalExtCall(): Value {
  throw new Undecided("an external library operation")
}

export function evalYieldStar(): Value {
  throw new Undecided("`yield*`")
}
